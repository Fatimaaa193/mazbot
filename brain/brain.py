import csv
import json
import os
import time
from datetime import datetime

from memory import analyze_memory_and_achievements

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_DIR = os.environ.get("SYSPET_DATA_DIR", BASE_DIR)
LOG_DIR = os.environ.get("SYSPET_LOG_DIR", os.path.join(BASE_DIR, "logs"))
METRICS_CSV = os.path.join(LOG_DIR, "metrics.csv")
BRAIN_JSON = os.path.join(DATA_DIR, "brain-data.json")
INTERVAL = int(os.environ.get("SYSPET_BRAIN_INTERVAL", "10"))

# Thresholds matching Senses and Dashboard
THRESHOLDS = {
    "cpu": (80.0, "tired", "High CPU usage expected"),
    "disk": (90.0, "hungry", "Disk space running low"),
    "memory": (90.0, "worried", "High memory usage expected"),
    "temp": (80.0, "feverish", "High CPU temperature expected"),
}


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


def linear_slope(values):
    """Compute simple least-squares slope per sample index."""
    n = len(values)
    if n < 2:
        return 0.0
    x_mean = (n - 1) / 2.0
    y_mean = sum(values) / n
    num = sum((i - x_mean) * (v - y_mean) for i, v in enumerate(values))
    den = sum((i - x_mean) ** 2 for i in range(n))
    return num / den if den != 0 else 0.0


def load_history(csv_path, max_rows=360):
    """Load recent metric series from logs/metrics.csv."""
    if not os.path.exists(csv_path):
        return []
    rows = []
    try:
        with open(csv_path, "r", encoding="utf-8") as file:
            for row in csv.DictReader(file):
                rows.append(row)
    except OSError as error:
        print("Warning: Could not read metrics.csv:", error)
        return []
    return rows[-max_rows:]


def extract_series(rows, key):
    vals = []
    for row in rows:
        raw = row.get(key, "")
        if raw != "" and raw is not None:
            try:
                vals.append(float(raw))
            except ValueError:
                continue
    return vals


def analyze_and_predict():
    rows = load_history(METRICS_CSV)

    if len(rows) < 3:
        result = {
            "prediction": "Learning normal baseline",
            "reason": f"Collected {len(rows)} sample(s) so far; waiting for more history.",
            "predicted_mood": "happy",
            "time_window": "30 minutes",
            "updated_at": datetime.now().isoformat(timespec="seconds"),
        }
        return result

    cpu_series = extract_series(rows, "cpu_usage_percent")
    mem_series = extract_series(rows, "memory_usage_percent")
    disk_series = extract_series(rows, "disk_usage_percent")
    temp_series = extract_series(rows, "temperature_c")

    # Learn "normal" from recorded history (overall mean) and recent trend (last 12 samples)
    recent_window = 12
    # Approximate number of 5s samples in 30 minutes = 360, damped by 0.25 to avoid wild extrapolation
    projection_steps = 30

    metrics_info = {
        "cpu": cpu_series,
        "memory": mem_series,
        "disk": disk_series,
        "temp": temp_series,
    }

    baseline = {}
    warnings = []

    for name, series in metrics_info.items():
        if not series:
            continue
        normal_avg = sum(series) / len(series)
        recent = series[-recent_window:]
        recent_avg = sum(recent) / len(recent)
        slope = linear_slope(recent)
        projected = max(0.0, min(100.0 if name != "temp" else 130.0, recent_avg + slope * projection_steps))

        baseline[name] = {
            "normal_avg": round(normal_avg, 1),
            "recent_avg": round(recent_avg, 1),
            "slope_per_step": round(slope, 3),
            "projected_30m": round(projected, 1),
        }

        threshold, mood, title = THRESHOLDS[name]
        if projected >= threshold and (slope > 0.05 or recent_avg >= threshold * 0.9):
            warnings.append((
                projected - threshold,
                mood,
                title,
                f"{name.upper()} recent average is {recent_avg:.1f}% (baseline {normal_avg:.1f}%) "
                f"with an upward trend (+{slope:.2f}/sample), projected to reach {projected:.1f} within 30 minutes."
                if name != "temp"
                else f"Temperature recent average is {recent_avg:.1f}°C (baseline {normal_avg:.1f}°C) "
                f"and rising (+{slope:.2f}°C/sample), projected to reach {projected:.1f}°C."
            ))

    if warnings:
        # Pick the most severe projected crossing
        warnings.sort(key=lambda item: item[0], reverse=True)
        _, mood, title, reason = warnings[0]
        prediction_text = title
    else:
        mood = "happy"
        prediction_text = "System looks stable"
        cpu_b = baseline.get("cpu", {}).get("normal_avg", 0)
        mem_b = baseline.get("memory", {}).get("normal_avg", 0)
        disk_b = baseline.get("disk", {}).get("normal_avg", 0)
        reason = (
            f"Learned baseline: CPU {cpu_b}%, Memory {mem_b}%, Disk {disk_b}%. "
            f"No metric is trending toward warning thresholds in the next 30 minutes."
        )

    return {
        "prediction": prediction_text,
        "reason": reason,
        "predicted_mood": mood,
        "time_window": "30 minutes",
        "baseline": baseline,
        "samples_analyzed": len(rows),
        "updated_at": datetime.now().isoformat(timespec="seconds"),
    }


def run_once():
    result = analyze_and_predict()
    os.makedirs(DATA_DIR, exist_ok=True)
    write_json_atomic(BRAIN_JSON, result)
    print(f"[Brain] {result['prediction']} ({result['predicted_mood']}): {result['reason']}")
    memory_data, ach_data = analyze_memory_and_achievements()
    print(f"[Memory] {memory_data['summary']} | Achievements: {ach_data['unlocked_count']}/{ach_data['total_count']}")


if __name__ == "__main__":
    print("Mazbot Brain prediction service started!")
    while True:
        run_once()
        time.sleep(INTERVAL)
