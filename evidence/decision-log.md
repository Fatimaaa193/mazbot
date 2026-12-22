
# SysPet Decision Log

## Decision 1: Use Linux system files for CPU and memory data
- Choice: Read `/proc/loadavg`, `/proc/stat`, and `/proc/meminfo`.
- Reason: These files provide system information directly in Linux without requiring additional monitoring software.
- Benefit: Lightweight and suitable for periodic monitoring.

## Decision 2: Use Python for disk and network collection
- Choice: Use Python's `shutil.disk_usage()` for disk information and `/proc/net/dev` for network counters.
- Reason: These provide the required information using simple, built-in tools.
- Benefit: Keeps the collector straightforward.

## Decision 3: Store metrics in CSV format
- Choice: Save collected metrics in `logs/metrics.csv`.
- Reason: CSV is easy to read, inspect, and process with Python.
- Benefit: The Brain component can use historical measurements.

## Decision 4: Collect metrics every 5 seconds
- Choice: Set the logger interval to 5 seconds.
- Reason: Provides frequent updates without collecting data continuously.
- Benefit: Gives the project a useful history of system activity.

## Decision 5: Keep generated CSV logs out of Git
- Choice: Add `logs/*.csv` to `.gitignore`.
- Reason: Generated logs can grow and change every time the collector runs.
- Benefit: Keeps Git focused on source code and documentation.

## Decision 6: Moving average + linear trend for the Brain
- Choice: Compute historical mean ("normal") plus a 12-sample moving average and least-squares slope to project 30 minutes ahead in `brain/brain.py`.
- Reason: Smooths out brief 5-second spikes while still catching sustained upward ramps seen in our stress diary.
- Benefit: Produces explainable predictions with concrete numbers in `brain-data.json`.

## Decision 7: Four defensive Guard Dog checks with zero external dependencies
- Choice: Implement file integrity (`sha256sum`), listening TCP ports (`/proc/net/tcp*`), failed logins (`/var/log/auth.log`), and unknown high-CPU processes (`/proc/[pid]/stat`) in pure Python.
- Reason: Works inside minimal `python:3.12-slim` containers without extra packages.
- Benefit: Directly feeds `alerts-data.json` and `logs/alerts.log`.

## Decision 8: Non-root, read-only containers with named volumes
- Choice: Run `collector`, `brain`, and `guard` as non-root user `syspet` with `read_only: true`, `cap_drop: ["ALL"]`, and `no-new-privileges:true`, sharing `syspet_data` and `syspet_logs` volumes served by `nginx`.
- Reason: Meets container-hardening requirements and prevents permission issues on clean hosts.
- Benefit: `docker compose up --build` works cleanly out of the box.

## Decision 9: Live Achievements bonus module
- Choice: Track 4 achievements (`Security Guardian`, `Hours Happy 24`, `Deep Sleep`, `Cool System`) in `achievements.js` using live JSON data and `localStorage`.
- Reason: Rewards healthy, secure, and cool system operation with visual progress bars.
- Benefit: Enhances the dashboard and report without adding backend complexity.

## Decision 10: Run without Docker (replaces Decision 8)
- Choice: Remove Docker and start all parts with `python run.py`.
- Reason: `[Fill reason]`
- Result: Only Python 3 is needed. The non-root, read-only containers from Decision 8 are no longer used.
