# SysPet — Mazbot (Your System Companion)

SysPet is an Operating Systems monitoring project that turns live Linux system metrics, trend predictions, and defensive security checks into an expressive virtual pet (**Mazbot**) on a web dashboard.

## Team & Part Ownership
| Part | Branch | Owner | Responsibilities |
|---|---|---|---|
| **Senses** (Collect & Log) | `senses` | Omar ([@omar1000sfb](https://github.com/omar1000sfb)) | `senses/collector.sh`, `senses/logger.sh`, `/proc` & `/sys` metrics, `logs/metrics.csv`, `system-data.json` |
| **Face & Skeleton** (Web & Start) | `face` | Hamdy ([@hamdyadelh-commits](https://github.com/hamdyadelh-commits)) | `index.html`, `report.html`, `style.css`, `script.js`, `report.js`, `pet/`, `achievements.js`, `demo.js`, `run.sh`, `config.json` |
| **Brain** (Predict) | `brain` | [@Fatimaaa193](https://github.com/Fatimaaa193) | `brain/brain.sh`, `brain/brain.awk`, `brain/memory.awk`, moving average + linear trend prediction, memory and achievements, `brain-data.json` |
| **Guard Dog** (Protect) | `guard-dog` | Abdelrahman ([@Momen175](https://github.com/Momen175)) | `guard/guard_dog.sh`, `sha256sum` integrity, listening ports, failed logins, unknown high-CPU checks |

### Mood Faces Ownership
- **Happy, Tired**: `[Fill Name]`
- **Hungry, Feverish**: `[Fill Name]`
- **Scared, Worried**: `[Fill Name]`
- **Sleeping + Animated SVG (`pet/`)**: `[Fill Name]`

## Quick Start
You need Linux or WSL. The project is written in Bash and awk; the only other tool is the web server that comes with Python 3 (`python3 -m http.server`).
```bash
bash run.sh
```
Then open:
- **Dashboard**: [http://localhost:8080](http://localhost:8080)
- **System Report**: [http://localhost:8080/report.html](http://localhost:8080/report.html)

To stop: press `Ctrl+C` in the terminal.

## Demo: Mood / Live buttons
Under the pet there are two buttons for showing every mood during the discussion:
- **🎭 Mood**: each click switches the monitor to the next situation (Tired, Hungry, Worried, Feverish, Scared, Sleeping, Happy). The CPU, memory, disk and temperature cards, the alerts list and the Brain prediction all show demo readings, and the normal mood rules decide the mood from them.
- **📡 Live**: back to the real readings.

Demo readings exist only in the browser (`demo.js`); nothing is written to the data files or logs.

## Project Structure
```text
├── senses/           # Collector & CSV/JSON logger
├── brain/            # 30-minute trend predictor
├── guard/            # Defensive security checks
├── pet/              # Optional animated SVG Mazbot module
├── evidence/         # Stress diary, bug stories, decision log
├── index.html        # Live dashboard
├── report.html       # 60-minute HTML report + SVG chart
├── achievements.js   # Bonus: 7 live system achievements
├── run.sh            # Starts all parts
├── DESIGN.md
├── AI_LOG.md
└── README.md
```

## Bonus Feature: Achievements
The dashboard includes an **Achievements** panel (`achievements.js`) that tracks live streaks and system health:
- **Healthy Day**: no warnings for 24 continuous hours.
- **No Fever**: no temperature warnings for 24 continuous hours.
- **CPU Champion**: CPU below 80% for 1 continuous hour.
- **Peaceful Night**: CPU below 10% for 30 continuous minutes.
- **Security Guardian**: no security events in at least 15 minutes of monitoring.
- **Back to Normal**: recovered from a warning mood to Happy.
- **Consistency**: at least 80% healthy samples over 3 different days.

They are calculated from the recorded history in `brain/memory.awk` and shown by `achievements.js`.
