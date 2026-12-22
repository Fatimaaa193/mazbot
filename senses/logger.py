import csv
import json
import os
import time
from datetime import datetime, timedelta

from collector import (
    get_cpu_count,
    get_cpu_info,
    get_cpu_usage,
    get_disk_info,
    get_memory_info,
    get_network_info,
    get_source_label,
    get_temperature,
    get_uptime_seconds,
    get_zombie_count,
)

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_DIR = os.environ.get("SYSPET_DATA_DIR", BASE_DIR)
LOG_DIR = os.environ.get("SYSPET_LOG_DIR", os.path.join(BASE_DIR, "logs"))
CONFIG_PATH = os.environ.get("SYSPET_CONFIG_PATH", os.path.join(BASE_DIR, "config.json"))

LOG_FILE = os.path.join(LOG_DIR, "metrics.csv")
ALERTS_LOG_FILE = os.path.join(LOG_DIR, "alerts.log")
MOOD_HISTORY_FILE = os.path.join(LOG_DIR, "mood_history.jsonl")

SYSTEM_JSON_FILE = os.path.join(DATA_DIR, "system-data.json")
HISTORY_JSON_FILE = os.path.join(DATA_DIR, "history-data.json")
ALERTS_JSON_FILE = os.path.join(DATA_DIR, "alerts-data.json")
BRAIN_JSON_FILE = os.path.join(DATA_DIR, "brain-data.json")

DEFAULT_THRESHOLDS = {
    "cpu_tired_enter": 80.0,
    "cpu_tired_exit": 74.0,
    "load_per_core_tired": 1.0,
    "disk_hungry_enter": 90.0,
    "disk_hungry_exit": 87.0,
    "memory_worried_enter": 90.0,
    "memory_worried_exit": 85.0,
    "temp_feverish_enter": 80.0,
    "temp_feverish_exit": 76.0,
    "zombie_alert": 5,
    "sleep_cpu_below": 10.0,
    "sleep_after_seconds": 180,
}


def load_config():
    cfg = {"collection_interval_seconds": 5, "thresholds": dict(DEFAULT_THRESHOLDS)}
    if os.path.exists(CONFIG_PATH):
        try:
            with open(CONFIG_PATH, "r", encoding="utf-8") as f:
                raw = json.load(f)
            if "collection_interval_seconds" in raw:
                cfg["collection_interval_seconds"] = int(raw["collection_interval_seconds"])
            if isinstance(raw.get("thresholds"), dict):
                cfg["thresholds"].update(raw["thresholds"])
        except (OSError, ValueError):
            pass
    if os.environ.get("SYSPET_INTERVAL"):
        cfg["collection_interval_seconds"] = int(os.environ["SYSPET_INTERVAL"])
    return cfg


def write_json_atomic(path, payload):
    """Write JSON atomically so readers never see a half-written file."""
    tmp_path = f"{path}.tmp"
    with open(tmp_path, "w", encoding="utf-8") as file:
        json.dump(payload, file, indent=4)
    # On Windows the replace fails while another program (the dashboard,
    # PyCharm) has the file open, so try again for a moment instead of crashing.
    for _ in range(40):
        try:
            os.replace(tmp_path, path)
            return
        except PermissionError:
            time.sleep(0.05)
    print("Warning: Could not save", os.path.basename(path), "(file busy); will retry next cycle.")


def read_json_safe(path):
    if not os.path.exists(path):
        return {}
    try:
        with open(path, "r", encoding="utf-8") as file:
            return json.load(file)
    except (OSError, ValueError):
        return {}


def append_alert_log(message):
    """Append a timestamped threshold alert to logs/alerts.log."""
    os.makedirs(LOG_DIR, exist_ok=True)
    ts = datetime.now().isoformat(timespec="seconds")
    try:
        with open(ALERTS_LOG_FILE, "a", encoding="utf-8") as file:
            file.write(f"[{ts}] [SENSES] {message}\n")
    except OSError as error:
        print("Warning: Could not write to alerts.log:", error)


def append_mood_history(entry):
    """Append a mood transition record to logs/mood_history.jsonl."""
    os.makedirs(LOG_DIR, exist_ok=True)
    try:
        with open(MOOD_HISTORY_FILE, "a", encoding="utf-8") as file:
            file.write(json.dumps(entry) + "\n")
    except OSError as error:
        print("Warning: Could not write mood_history.jsonl:", error)


class MoodTracker:
    """Evaluates pet mood from real metrics with hysteresis to prevent flickering."""

    def __init__(self):
        self.current_mood = None
        self.idle_since = None
        self.last_alert_ts = None

    def evaluate(self, metrics, thresholds):
        now = time.time()
        cpu = metrics["cpu"]
        mem = metrics["memory"]
        disk = metrics["disk"]
        temp = metrics.get("temperature")
        load_1m = metrics.get("load_1min", 0.0)
        cores = metrics.get("cpu_count", 1)

        alerts_data = read_json_safe(ALERTS_JSON_FILE)
        brain_data = read_json_safe(BRAIN_JSON_FILE)

        active_alerts = alerts_data.get("alerts") or []
        pred_mood = str(brain_data.get("predicted_mood") or "").lower().strip()
        brain_warn = pred_mood not in ("", "happy", "none", "normal", "ok", "stable", "sleeping")

        if cpu is not None and cpu < thresholds["sleep_cpu_below"]:
            if self.idle_since is None:
                self.idle_since = now
        else:
            self.idle_since = None

        # Hysteresis-aware checks in priority order
        if active_alerts:
            mood = "scared"
            reason = f"Security alert: {active_alerts[0]}"
        elif temp is not None and (
            temp >= thresholds["temp_feverish_enter"]
            or (self.current_mood == "feverish" and temp >= thresholds["temp_feverish_exit"])
        ):
            mood = "feverish"
            reason = f"CPU temperature is {temp}°C"
        elif cpu is not None and (
            cpu >= thresholds["cpu_tired_enter"]
            or (self.current_mood == "tired" and cpu >= thresholds["cpu_tired_exit"])
            or (load_1m is not None and cores > 0 and (load_1m / cores) >= thresholds["load_per_core_tired"])
        ):
            mood = "tired"
            reason = f"CPU usage at {cpu}%" + (f" (1m load {load_1m:.2f})" if load_1m is not None else "")
        elif disk is not None and (
            disk >= thresholds["disk_hungry_enter"]
            or (self.current_mood == "hungry" and disk >= thresholds["disk_hungry_exit"])
        ):
            mood = "hungry"
            reason = f"Disk space is {disk}% used"
        elif (
            (mem is not None and (mem >= thresholds["memory_worried_enter"] or (self.current_mood == "worried" and mem >= thresholds["memory_worried_exit"])))
            or brain_warn
        ):
            mood = "worried"
            reason = (
                f"Memory usage is {mem}%"
                if mem is not None and mem >= thresholds["memory_worried_exit"]
                else f"Brain predicts {pred_mood}: {brain_data.get('prediction', 'upward trend')}"
            )
        elif self.idle_since is not None and (now - self.idle_since) >= thresholds["sleep_after_seconds"]:
            mood = "sleeping"
            idle_mins = int((now - self.idle_since) / 60)
            reason = f"Low CPU activity ({cpu}%) for {idle_mins}m"
        else:
            mood = "happy"
            reason = (
                f"All metrics normal (CPU {cpu if cpu is not None else 'N/A'}%, "
                f"RAM {mem if mem is not None else 'N/A'}%, "
                f"Disk {disk if disk is not None else 'N/A'}%)"
            )

        if mood != self.current_mood:
            self.current_mood = mood
            append_mood_history({
                "timestamp": metrics["timestamp"],
                "mood": mood,
                "reason": reason,
                "cpu": cpu,
                "memory": mem,
                "disk": disk,
                "temperature": temp,
            })

        return mood, reason


def update_history_json(csv_path, json_path, max_points=360):
    """Build history-data.json from real rows in metrics.csv (up to 7 days, downsampled cleanly)."""
    if not os.path.exists(csv_path):
        return
    try:
        cutoff = datetime.now() - timedelta(days=7)
        rows = []
        with open(csv_path, "r", encoding="utf-8") as file:
            for row in csv.DictReader(file):
                ts = row.get("timestamp", "")
                try:
                    dt = datetime.fromisoformat(ts)
                    if dt >= cutoff:
                        rows.append(row)
                except ValueError:
                    continue

        if not rows:
            return

        if len(rows) > max_points:
            step = len(rows) / max_points
            sampled = [rows[int(i * step)] for i in range(max_points - 1)] + [rows[-1]]
        else:
            sampled = rows

        history = []
        for row in sampled:
            ts = row.get("timestamp", "")
            time_label = ts[11:16] if len(ts) >= 16 else ts
            temp_raw = row.get("temperature_c", "")
            try:
                entry = {
                    "timestamp": ts,
                    "time": time_label,
                    "cpu": round(float(row.get("cpu_usage_percent") or 0), 1),
                    "memory": round(float(row.get("memory_usage_percent") or 0), 1),
                    "disk": round(float(row.get("disk_usage_percent") or 0), 1),
                }
                if temp_raw not in ("", None):
                    entry["temperature"] = round(float(temp_raw), 1)
                history.append(entry)
            except ValueError:
                continue

        if history:
            write_json_atomic(json_path, {"history": history, "total_samples": len(rows)})
    except OSError as error:
        print("Warning: Could not update history-data.json:", error)


def collect_and_log(tracker, thresholds):
    cpu = get_cpu_info() or {}
    cpu_usage = get_cpu_usage()
    memory = get_memory_info() or {}
    disk = get_disk_info() or {}
    network = get_network_info() or {}
    temperature = get_temperature()
    zombies = get_zombie_count()
    uptime_sec = get_uptime_seconds()
    cpu_count = get_cpu_count()

    now_iso = datetime.now().isoformat(timespec="seconds")
    rx_bytes = sum(item["received_bytes"] for item in network.values())
    tx_bytes = sum(item["transmitted_bytes"] for item in network.values())

    os.makedirs(LOG_DIR, exist_ok=True)
    os.makedirs(DATA_DIR, exist_ok=True)
    file_exists = os.path.exists(LOG_FILE)

    try:
        with open(LOG_FILE, "a", newline="", encoding="utf-8") as file:
            writer = csv.writer(file)
            if not file_exists:
                writer.writerow([
                    "timestamp",
                    "load_1min",
                    "load_5min",
                    "load_15min",
                    "cpu_usage_percent",
                    "memory_used_mb",
                    "memory_usage_percent",
                    "disk_used_gb",
                    "disk_usage_percent",
                    "network_received_bytes",
                    "network_transmitted_bytes",
                    "temperature_c",
                    "zombie_processes",
                ])

            writer.writerow([
                now_iso,
                cpu.get("load_1min", ""),
                cpu.get("load_5min", ""),
                cpu.get("load_15min", ""),
                cpu_usage if cpu_usage is not None else "",
                memory.get("used_mb", ""),
                memory.get("usage_percent", ""),
                disk.get("used_gb", ""),
                disk.get("usage_percent", ""),
                rx_bytes,
                tx_bytes,
                temperature if temperature is not None else "",
                zombies,
            ])
    except OSError as error:
        print("Warning: Could not write metrics to CSV:", error)

    cpu_val = round(cpu_usage, 1) if cpu_usage is not None else None
    mem_val = round(memory["usage_percent"], 1) if "usage_percent" in memory else None
    disk_val = round(disk["usage_percent"], 1) if "usage_percent" in disk else None

    system_payload = {
        "source": get_source_label(),
        "cpu": cpu_val,
        "memory": mem_val,
        "disk": disk_val,
        "disk_free_gb": disk.get("free_gb"),
        "disk_total_gb": disk.get("total_gb"),
        "memory_used_mb": memory.get("used_mb"),
        "memory_total_mb": memory.get("total_mb"),
        "cpu_count": cpu_count,
        "zombie_processes": zombies,
        "uptime_seconds": uptime_sec,
        "network_rx_bytes": rx_bytes if network else None,
        "network_tx_bytes": tx_bytes if network else None,
        "timestamp": now_iso,
        "load_1min": cpu.get("load_1min") if cpu else None,
    }
    if cpu:
        system_payload["load_avg"] = [
            cpu.get("load_1min", 0.0),
            cpu.get("load_5min", 0.0),
            cpu.get("load_15min", 0.0),
        ]
    if temperature is not None:
        system_payload["temperature"] = temperature

    mood, mood_reason = tracker.evaluate(system_payload, thresholds)
    system_payload["mood"] = mood
    system_payload["mood_reason"] = mood_reason

    try:
        write_json_atomic(SYSTEM_JSON_FILE, system_payload)
    except OSError as error:
        print("Warning: Could not write system-data.json:", error)

    update_history_json(LOG_FILE, HISTORY_JSON_FILE)

    if cpu_val is not None and cpu_val >= thresholds["cpu_tired_enter"]:
        append_alert_log(f"High CPU usage detected ({cpu_val}%)")
    if disk_val is not None and disk_val >= thresholds["disk_hungry_enter"]:
        append_alert_log(f"Disk space almost full ({disk_val}% used)")
    if mem_val is not None and mem_val >= thresholds["memory_worried_enter"]:
        append_alert_log(f"High memory usage detected ({mem_val}%)")
    if temperature is not None and temperature >= thresholds["temp_feverish_enter"]:
        append_alert_log(f"High CPU temperature detected ({temperature} C)")
    if zombies >= thresholds["zombie_alert"]:
        append_alert_log(f"High zombie process count ({zombies})")


if __name__ == "__main__":
    print("Mazbot Senses logger started!")
    tracker = MoodTracker()
    while True:
        cfg = load_config()
        collect_and_log(tracker, cfg["thresholds"])
        print("Metrics saved at", datetime.now().strftime("%H:%M:%S"))
        time.sleep(cfg["collection_interval_seconds"])
