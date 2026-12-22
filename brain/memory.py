import csv
import json
import os
import time
from collections import Counter, defaultdict
from datetime import datetime

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_DIR = os.environ.get("SYSPET_DATA_DIR", BASE_DIR)
LOG_DIR = os.environ.get("SYSPET_LOG_DIR", os.path.join(BASE_DIR, "logs"))

METRICS_CSV = os.path.join(LOG_DIR, "metrics.csv")
MOOD_HISTORY_FILE = os.path.join(LOG_DIR, "mood_history.jsonl")
ALERTS_LOG_FILE = os.path.join(LOG_DIR, "alerts.log")
ACHIEVEMENTS_STATE_FILE = os.path.join(LOG_DIR, "achievements_state.json")

MEMORY_JSON = os.path.join(DATA_DIR, "memory-data.json")
ACHIEVEMENTS_JSON = os.path.join(DATA_DIR, "achievements-data.json")

ACHIEVEMENT_DEFS = [
    {
        "id": "healthy_day",
        "title": "Healthy Day",
        "description": "Computer stayed healthy with no warnings for 24 continuous hours.",
        "target_seconds": 86400,
    },
    {
        "id": "no_fever",
        "title": "No Fever",
        "description": "No CPU temperature warnings recorded for 24 continuous hours.",
        "target_seconds": 86400,
    },
    {
        "id": "cpu_champion",
        "title": "CPU Champion",
        "description": "CPU usage stayed below 80% for 1 continuous hour.",
        "target_seconds": 3600,
    },
    {
        "id": "peaceful_night",
        "title": "Peaceful Night",
        "description": "Computer remained idle (CPU < 10%) for 30 continuous minutes.",
        "target_seconds": 1800,
    },
    {
        "id": "security_guardian",
        "title": "Security Guardian",
        "description": "No security events detected across at least 15 minutes of monitoring.",
        "target_seconds": 900,
    },
    {
        "id": "back_to_normal",
        "title": "Back to Normal",
        "description": "Computer successfully recovered from a warning mood back to Happy.",
        "target_seconds": 1,
    },
    {
        "id": "consistency",
        "title": "Consistency",
        "description": "Maintained >= 80% healthy samples across at least 3 distinct days.",
        "target_seconds": 3,
    },
]


def write_json_atomic(path, payload):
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


def read_metrics_rows():
    if not os.path.exists(METRICS_CSV):
        return []
    rows = []
    try:
        with open(METRICS_CSV, "r", encoding="utf-8") as file:
            for row in csv.DictReader(file):
                ts = row.get("timestamp", "")
                try:
                    dt = datetime.fromisoformat(ts)
                    cpu = float(row.get("cpu_usage_percent") or 0.0)
                    mem = float(row.get("memory_usage_percent") or 0.0)
                    disk = float(row.get("disk_usage_percent") or 0.0)
                    temp_raw = row.get("temperature_c", "")
                    temp = float(temp_raw) if temp_raw not in ("", None) else None
                    rows.append({
                        "dt": dt,
                        "timestamp": ts,
                        "cpu": cpu,
                        "memory": mem,
                        "disk": disk,
                        "temp": temp,
                    })
                except ValueError:
                    continue
    except OSError:
        return []
    return rows


def read_mood_transitions():
    if not os.path.exists(MOOD_HISTORY_FILE):
        return []
    events = []
    try:
        with open(MOOD_HISTORY_FILE, "r", encoding="utf-8") as file:
            for line in file:
                line = line.strip()
                if not line:
                    continue
                try:
                    events.append(json.loads(line))
                except ValueError:
                    continue
    except OSError:
        return []
    return events


def read_alerts_log(limit=30):
    if not os.path.exists(ALERTS_LOG_FILE):
        return []
    security_events = []
    all_alerts = []
    try:
        with open(ALERTS_LOG_FILE, "r", encoding="utf-8", errors="ignore") as file:
            for line in file:
                line = line.strip()
                if not line:
                    continue
                all_alerts.append(line)
                if "[GUARD]" in line:
                    security_events.append(line)
    except OSError:
        return []
    return security_events[-limit:], all_alerts[-limit:]


def compute_mood_durations(transitions):
    durations = defaultdict(int)
    if not transitions:
        return dict(durations)
    for i, ev in enumerate(transitions):
        try:
            start = datetime.fromisoformat(ev["timestamp"])
            end = (
                datetime.fromisoformat(transitions[i + 1]["timestamp"])
                if i + 1 < len(transitions)
                else datetime.now()
            )
            sec = max(0, int((end - start).total_seconds()))
            durations[ev.get("mood", "happy")] += sec
        except (ValueError, KeyError):
            continue
    return dict(durations)


def load_persisted_achievements():
    if os.path.exists(ACHIEVEMENTS_STATE_FILE):
        try:
            with open(ACHIEVEMENTS_STATE_FILE, "r", encoding="utf-8") as file:
                data = json.load(file)
                if isinstance(data, dict) and "unlocked" in data:
                    return data
        except (OSError, ValueError):
            pass
    return {"unlocked": {}}


def save_persisted_achievements(state):
    os.makedirs(LOG_DIR, exist_ok=True)
    write_json_atomic(ACHIEVEMENTS_STATE_FILE, state)


def evaluate_achievements(rows, transitions, security_events):
    persisted = load_persisted_achievements()
    unlocked = persisted.get("unlocked", {})
    now_iso = datetime.now().isoformat(timespec="seconds")

    # Compute continuous streaks ending at the latest sample
    healthy_sec = 0.0
    no_fever_sec = 0.0
    cpu_ok_sec = 0.0
    idle_sec = 0.0
    clean_sec = 0.0

    for i in range(len(rows) - 1, 0, -1):
        curr = rows[i]
        prev = rows[i - 1]
        dt_sec = min(60.0, max(1.0, (curr["dt"] - prev["dt"]).total_seconds()))

        is_fever = curr["temp"] is not None and curr["temp"] >= 80.0
        is_healthy = curr["cpu"] < 80.0 and curr["memory"] < 90.0 and curr["disk"] < 90.0 and not is_fever

        if is_healthy:
            healthy_sec += dt_sec
        else:
            break

    for i in range(len(rows) - 1, 0, -1):
        curr = rows[i]
        prev = rows[i - 1]
        dt_sec = min(60.0, max(1.0, (curr["dt"] - prev["dt"]).total_seconds()))
        if curr["temp"] is None or curr["temp"] < 80.0:
            no_fever_sec += dt_sec
        else:
            break

    for i in range(len(rows) - 1, 0, -1):
        curr = rows[i]
        prev = rows[i - 1]
        dt_sec = min(60.0, max(1.0, (curr["dt"] - prev["dt"]).total_seconds()))
        if curr["cpu"] < 80.0:
            cpu_ok_sec += dt_sec
        else:
            break

    for i in range(len(rows) - 1, 0, -1):
        curr = rows[i]
        prev = rows[i - 1]
        dt_sec = min(60.0, max(1.0, (curr["dt"] - prev["dt"]).total_seconds()))
        if curr["cpu"] < 10.0:
            idle_sec += dt_sec
        else:
            break

    # Security Guardian: total monitored span with zero [GUARD] events
    if rows and not security_events:
        clean_sec = max(0.0, (rows[-1]["dt"] - rows[0]["dt"]).total_seconds())

    # Back to Normal: warning mood followed by happy
    recovered = False
    seen_warning = False
    for ev in transitions:
        m = ev.get("mood")
        if m in ("tired", "hungry", "feverish", "worried", "scared"):
            seen_warning = True
        elif m == "happy" and seen_warning:
            recovered = True
            break

    # Consistency: >= 3 distinct days with >= 80% healthy samples
    distinct_days = len({r["dt"].date() for r in rows})
    healthy_total = sum(
        1 for r in rows
        if r["cpu"] < 80.0 and r["memory"] < 90.0 and r["disk"] < 90.0 and (r["temp"] is None or r["temp"] < 80.0)
    )
    healthy_ratio = (healthy_total / len(rows)) if rows else 0.0

    progress_values = {
        "healthy_day": healthy_sec,
        "no_fever": no_fever_sec,
        "cpu_champion": cpu_ok_sec,
        "peaceful_night": idle_sec,
        "security_guardian": clean_sec,
        "back_to_normal": 1 if recovered else 0,
        "consistency": distinct_days if healthy_ratio >= 0.8 else 0,
    }

    achievements_out = []
    newly_unlocked = False

    for item in ACHIEVEMENT_DEFS:
        aid = item["id"]
        target = item["target_seconds"]
        val = progress_values.get(aid, 0)

        # Permanent unlock: never duplicate, never revoke once earned
        if aid not in unlocked and val >= target:
            unlocked[aid] = now_iso
            newly_unlocked = True

        is_unlocked = aid in unlocked
        pct = 100.0 if is_unlocked else min(99.9, (val / target) * 100.0) if target > 0 else 0.0

        achievements_out.append({
            "id": aid,
            "title": item["title"],
            "description": item["description"],
            "unlocked": is_unlocked,
            "unlocked_at": unlocked.get(aid),
            "progress_value": round(val, 1),
            "target_value": target,
            "progress_percent": round(pct, 1),
        })

    if newly_unlocked:
        persisted["unlocked"] = unlocked
        save_persisted_achievements(persisted)

    return {
        "achievements": achievements_out,
        "unlocked_count": sum(1 for a in achievements_out if a["unlocked"]),
        "total_count": len(achievements_out),
        "updated_at": now_iso,
    }


def analyze_memory_and_achievements():
    rows = read_metrics_rows()
    transitions = read_mood_transitions()
    alert_res = read_alerts_log()
    security_events, all_alerts = alert_res if isinstance(alert_res, tuple) else ([], [])

    mood_durations = compute_mood_durations(transitions)
    most_common_mood = (
        max(mood_durations.items(), key=lambda kv: kv[1])[0]
        if mood_durations
        else (Counter(t.get("mood", "happy") for t in transitions).most_common(1)[0][0] if transitions else "happy")
    )

    if rows:
        peak_cpu_row = max(rows, key=lambda r: r["cpu"])
        peak_mem_row = max(rows, key=lambda r: r["memory"])
        lowest_disk_row = max(rows, key=lambda r: r["disk"])

        hourly_cpu = defaultdict(list)
        warning_samples = 0
        for r in rows:
            hourly_cpu[r["dt"].hour].append(r["cpu"])
            if r["cpu"] >= 80.0 or r["memory"] >= 90.0 or r["disk"] >= 90.0 or (r["temp"] is not None and r["temp"] >= 80.0):
                warning_samples += 1

        hour_avgs = {h: sum(vals) / len(vals) for h, vals in hourly_cpu.items()}
        worst_h = max(hour_avgs, key=hour_avgs.get)
        best_h = min(hour_avgs, key=hour_avgs.get)
        worst_period = f"{worst_h:02d}:00–{(worst_h + 1) % 24:02d}:00 (avg CPU {hour_avgs[worst_h]:.1f}%)"
        best_period = f"{best_h:02d}:00–{(best_h + 1) % 24:02d}:00 (avg CPU {hour_avgs[best_h]:.1f}%)"

        # Trend: compare first half vs second half of CPU samples
        if len(rows) >= 6:
            mid = len(rows) // 2
            first_avg = sum(r["cpu"] for r in rows[:mid]) / mid
            second_avg = sum(r["cpu"] for r in rows[mid:]) / (len(rows) - mid)
            diff = second_avg - first_avg
            if diff > 5.0:
                trend = "worsening"
            elif diff < -5.0:
                trend = "improving"
            else:
                trend = "stable"
        else:
            trend = "stable"

        warning_rate = round((warning_samples / len(rows)) * 100.0, 1)
        summary = (
            f"Analyzed {len(rows)} samples. Most common mood: {most_common_mood}. "
            f"Peak CPU {peak_cpu_row['cpu']:.1f}% at {peak_cpu_row['timestamp'][11:19]}; "
            f"overall performance trend is {trend}."
        )
    else:
        peak_cpu_row = {"cpu": None, "timestamp": None}
        peak_mem_row = {"memory": None, "timestamp": None}
        lowest_disk_row = {"disk": None, "timestamp": None}
        worst_period = "Not enough data yet"
        best_period = "Not enough data yet"
        warning_samples = 0
        warning_rate = 0.0
        trend = "stable"
        summary = "Waiting for collector history to build pet memory."

    achievements_payload = evaluate_achievements(rows, transitions, security_events)
    unlocked_names = [a["title"] for a in achievements_payload["achievements"] if a["unlocked"]]

    memory_payload = {
        "samples_count": len(rows),
        "most_common_mood": most_common_mood,
        "mood_durations_seconds": mood_durations,
        "worst_period": worst_period,
        "best_period": best_period,
        "peak_cpu": {"value": peak_cpu_row["cpu"], "timestamp": peak_cpu_row["timestamp"]},
        "peak_memory": {"value": peak_mem_row["memory"], "timestamp": peak_mem_row["timestamp"]},
        "lowest_disk_free": {"used_percent": lowest_disk_row["disk"], "timestamp": lowest_disk_row["timestamp"]},
        "warning_count": warning_samples,
        "warning_rate_percent": warning_rate,
        "performance_trend": trend,
        "recent_mood_transitions": transitions[-25:],
        "recent_security_events": security_events[-10:],
        "recent_alerts_log": all_alerts[-15:],
        "previous_achievements": unlocked_names,
        "summary": summary,
        "updated_at": datetime.now().isoformat(timespec="seconds"),
    }

    os.makedirs(DATA_DIR, exist_ok=True)
    write_json_atomic(MEMORY_JSON, memory_payload)
    write_json_atomic(ACHIEVEMENTS_JSON, achievements_payload)
    return memory_payload, achievements_payload
