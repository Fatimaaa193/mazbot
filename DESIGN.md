# SysPet Design Document (`Mazbot`)

## A. Log Format
- **Historical Log (`logs/metrics.csv`)**: Standard CSV with a header row, comma-separated, appended every `5` seconds by Senses (`senses/logger.py`):
  `timestamp,load_1min,load_5min,load_15min,cpu_usage_percent,memory_used_mb,memory_usage_percent,disk_used_gb,disk_usage_percent,network_received_bytes,network_transmitted_bytes,temperature_c,zombie_processes`
- **Live State (`system-data.json`)**: Atomic JSON snapshot for the web dashboard and virtual pet module (`cpu`, `memory`, `disk`, `temperature`, `load_avg`, `cpu_count`, `zombie_processes`, `timestamp`).
- **Threshold & Security Log (`logs/alerts.log`)**: Timestamped lines `[ISO-TIMESTAMP] [SENSES|GUARD] <message>`.

## B. Thresholds (Grounded in Our Stress Diary)
Based on our stress-diary measurements (`evidence/stress-diary.md`), our VM idles near `0–8%` CPU and spikes during `stress` runs:
- **Happy**: All metrics below warning thresholds and no active security alerts.
- **Tired**: `CPU >= 80%` (or `load_1min / cpu_count >= 1.0`).
- **Hungry**: `Disk >= 90%` used.
- **Feverish**: `CPU temperature >= 80°C` (from `/sys/class/thermal/thermal_zone*/temp`).
- **Worried**: `Memory >= 90%` used, **or** Brain predicts a threshold crossing in the next 30 minutes.
- **Scared**: Any active security alert from Guard Dog (`alerts-data.json`).
- **Sleeping**: Sustained low activity (`CPU < 10%` continuously for 3 minutes).

## C. Personality
- **Creature Name**: **Mazbot** — an expressive coffee cup mascot with ASCII art fallback and an animated inline SVG face (`pet/`).
- **Voice**: Friendly, concise status sentences with live metric values (e.g., *"I feel great! Everything is running smoothly."*).
- **Habit**: Emits gentle steam when happy, shows eye bags when tired, shivers with `"!"` when scared, and wears a nightcap with `"Zzz"` when sleeping.

## D. Extra Metric
- **Zombie Processes (`zombie_processes`)**: Counted from `/proc/[pid]/stat` (`Z` state) in `senses/collector.py`. Useful inside VMs/containers where hardware thermal sensors may not be exposed; `>= 5` zombie processes triggers a threshold alert in `logs/alerts.log`.

## E. Report Style
- **`report.html` + `report.js`**: Dark-slate (`#101827` / `#1e293b`) layout matching the main dashboard, featuring:
  1. Report summary & generation timestamp
  2. Current system performance table
  3. Last-hour history table (`history-data.json`)
  4. Multi-series SVG line chart (CPU, Memory, Disk)
  5. Security alerts list and Achievements summary
