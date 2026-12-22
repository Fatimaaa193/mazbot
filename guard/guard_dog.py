import hashlib
import json
import os
import time
from datetime import datetime

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_DIR = os.environ.get("SYSPET_DATA_DIR", BASE_DIR)
LOG_DIR = os.environ.get("SYSPET_LOG_DIR", os.path.join(BASE_DIR, "logs"))
ALERTS_JSON = os.path.join(DATA_DIR, "alerts-data.json")
ALERTS_LOG = os.path.join(LOG_DIR, "alerts.log")
AUTH_LOG_PATH = os.environ.get("SYSPET_AUTH_LOG", "/var/log/auth.log")
INTERVAL = int(os.environ.get("SYSPET_GUARD_INTERVAL", "10"))

# Files monitored for unexpected modification (sha256sum integrity check)
WATCHED_FILES = [
    os.path.join(BASE_DIR, "index.html"),
    os.path.join(BASE_DIR, "script.js"),
    os.path.join(BASE_DIR, "senses", "collector.py"),
    os.path.join(BASE_DIR, "senses", "logger.py"),
    os.path.join(BASE_DIR, "brain", "brain.py"),
]

# Known safe process names that may legitimately use CPU
PROCESS_ALLOWLIST = {
    "python", "python3", "nginx", "node", "stress", "stress-ng",
    "yes", "systemd", "dockerd", "containerd", "bash", "sh",
}

MAX_RECENT_ALERTS = 10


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


def append_alert_log(message):
    os.makedirs(LOG_DIR, exist_ok=True)
    ts = datetime.now().isoformat(timespec="seconds")
    try:
        with open(ALERTS_LOG, "a", encoding="utf-8") as file:
            file.write(f"[{ts}] [GUARD] {message}\n")
    except OSError as error:
        print("Warning: Could not write to alerts.log:", error)


def sha256_file(path):
    h = hashlib.sha256()
    with open(path, "rb") as file:
        for chunk in iter(lambda: file.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def get_listening_ports():
    """Read listening TCP ports from /proc/net/tcp and /proc/net/tcp6."""
    ports = set()
    for proc_file in ("/proc/net/tcp", "/proc/net/tcp6"):
        if not os.path.exists(proc_file):
            continue
        try:
            with open(proc_file, "r", encoding="utf-8") as file:
                lines = file.readlines()[1:]
            for line in lines:
                parts = line.split()
                if len(parts) < 4:
                    continue
                state = parts[3]
                # 0A in hex == TCP_LISTEN
                if state == "0A":
                    local_addr = parts[1]
                    port_hex = local_addr.split(":")[1]
                    ports.add(int(port_hex, 16))
        except (OSError, ValueError, IndexError):
            continue
    return ports


def read_proc_cpu_ticks():
    """Return {pid: (comm, total_ticks)} for running processes."""
    snapshot = {}
    try:
        for entry in os.listdir("/proc"):
            if not entry.isdigit():
                continue
            pid = int(entry)
            try:
                with open(f"/proc/{pid}/stat", "r", encoding="utf-8") as file:
                    content = file.read()
                lparen = content.find("(")
                rparen = content.rfind(")")
                if lparen == -1 or rparen == -1:
                    continue
                comm = content[lparen + 1 : rparen]
                rest = content[rparen + 2 :].split()
                utime = int(rest[11])
                stime = int(rest[12])
                snapshot[pid] = (comm, utime + stime)
            except (OSError, ValueError, IndexError):
                continue
    except OSError:
        pass
    return snapshot


def read_total_cpu_ticks():
    try:
        with open("/proc/stat", "r", encoding="utf-8") as file:
            values = [int(v) for v in file.readline().split()[1:]]
        return sum(values)
    except (OSError, ValueError):
        return 0


class GuardDog:
    def __init__(self):
        self.baseline_hashes = {}
        for path in WATCHED_FILES:
            if os.path.exists(path):
                try:
                    self.baseline_hashes[path] = sha256_file(path)
                except OSError:
                    pass

        self.baseline_ports = get_listening_ports()
        self.auth_offset = self._initial_auth_offset()
        self.prev_proc_ticks = read_proc_cpu_ticks()
        self.prev_total_ticks = read_total_cpu_ticks()
        self.cpu_count = os.cpu_count() or 1
        self.recent_alerts = []
        self.scans_completed = 0

    def _initial_auth_offset(self):
        if os.path.exists(AUTH_LOG_PATH):
            try:
                return os.path.getsize(AUTH_LOG_PATH)
            except OSError:
                return 0
        return 0

    def check_file_integrity(self):
        alerts = []
        for path, expected_hash in list(self.baseline_hashes.items()):
            if not os.path.exists(path):
                alerts.append(f"Monitored file missing: {os.path.basename(path)}")
                continue
            try:
                current_hash = sha256_file(path)
                if current_hash != expected_hash:
                    alerts.append(f"File modification detected (sha256): {os.path.basename(path)}")
                    self.baseline_hashes[path] = current_hash
            except OSError:
                continue
        return alerts

    def check_listening_ports(self):
        alerts = []
        current_ports = get_listening_ports()
        new_ports = sorted(current_ports - self.baseline_ports)
        if new_ports:
            for port in new_ports:
                alerts.append(f"New listening port detected: {port}")
            self.baseline_ports.update(new_ports)
        return alerts

    def check_failed_logins(self):
        alerts = []
        if not os.path.exists(AUTH_LOG_PATH):
            return alerts
        try:
            size = os.path.getsize(AUTH_LOG_PATH)
            if size < self.auth_offset:
                self.auth_offset = 0
            with open(AUTH_LOG_PATH, "r", encoding="utf-8", errors="ignore") as file:
                file.seek(self.auth_offset)
                new_lines = file.readlines()
                self.auth_offset = file.tell()

            failed = [
                line for line in new_lines
                if any(k in line for k in ("Failed password", "authentication failure", "Invalid user"))
            ]
            if failed:
                alerts.append(f"Failed login attempt detected ({len(failed)} event(s))")
        except OSError:
            pass
        return alerts

    def check_unknown_high_cpu(self):
        alerts = []
        curr_proc = read_proc_cpu_ticks()
        curr_total = read_total_cpu_ticks()
        total_delta = curr_total - self.prev_total_ticks

        if total_delta > 0:
            for pid, (comm, ticks) in curr_proc.items():
                if pid in self.prev_proc_ticks:
                    prev_ticks = self.prev_proc_ticks[pid][1]
                    proc_delta = ticks - prev_ticks
                    cpu_pct = (proc_delta / total_delta) * 100.0 * self.cpu_count
                    if cpu_pct >= 75.0 and comm.lower() not in PROCESS_ALLOWLIST:
                        alerts.append(f"Unknown high-CPU process detected: {comm} (PID {pid}, {cpu_pct:.1f}%)")

        self.prev_proc_ticks = curr_proc
        self.prev_total_ticks = curr_total
        return alerts

    def run_scan(self):
        new_alerts = []
        new_alerts.extend(self.check_file_integrity())
        new_alerts.extend(self.check_listening_ports())
        new_alerts.extend(self.check_failed_logins())
        new_alerts.extend(self.check_unknown_high_cpu())

        self.scans_completed += 1

        for msg in new_alerts:
            append_alert_log(msg)
            self.recent_alerts.insert(0, msg)
            print(f"[GuardDog] ALERT: {msg}")

        self.recent_alerts = self.recent_alerts[:MAX_RECENT_ALERTS]

        payload = {
            "alerts": self.recent_alerts,
            "checks_passed": self.scans_completed,
            "status": "alert" if self.recent_alerts else "ok",
            "last_scan": datetime.now().isoformat(timespec="seconds"),
        }

        os.makedirs(DATA_DIR, exist_ok=True)
        write_json_atomic(ALERTS_JSON, payload)
        if not new_alerts:
            print(f"[GuardDog] Scan #{self.scans_completed} clean (4/4 checks passed).")


if __name__ == "__main__":
    print("Mazbot Guard Dog service started!")
    guard = GuardDog()
    while True:
        guard.run_scan()
        time.sleep(INTERVAL)
