# SysPet — Mazbot (Your System Companion)

SysPet is an Operating Systems monitoring project that turns live Linux system metrics, trend predictions, and defensive security checks into an expressive virtual pet (**Mazbot**) on a web dashboard.

## Team & Part Ownership
| Part | Branch | Owner | Responsibilities |
|---|---|---|---|
| **Senses** (Collect & Log) | `senses` | Omar ([@omar1000sfb](https://github.com/omar1000sfb)) | `senses/collector.py`, `senses/logger.py`, `/proc` & `/sys` metrics, `logs/metrics.csv`, `system-data.json` |
| **Face & Skeleton** (Web & Start) | `face` | Hamdy ([@hamdyadelh-commits](https://github.com/hamdyadelh-commits)) | `index.html`, `report.html`, `style.css`, `script.js`, `report.js`, `pet/`, `achievements.js`, `demo.js`, `run.py`, `config.json` |
| **Brain** (Predict) | `brain` | [@Fatimaaa193](https://github.com/Fatimaaa193) | `brain/brain.py`, `brain/memory.py`, moving average + linear trend prediction, memory and achievements, `brain-data.json` |
| **Guard Dog** (Protect) | `guard-dog` | Abdelrahman ([@Momen175](https://github.com/Momen175)) | `guard/guard_dog.py`, `sha256sum` integrity, listening ports, failed logins, unknown high-CPU checks |

### Mood Faces Ownership
- **Happy, Tired**: `[Fill Name]`
- **Hungry, Feverish**: `[Fill Name]`
- **Scared, Worried**: `[Fill Name]`
- **Sleeping + Animated SVG (`pet/`)**: `[Fill Name]`

## Quick Start
You need Python 3 and no extra packages.
```bash
python run.py      # Linux / WSL: python3 run.py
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
├── achievements.js   # Bonus: 4 live system achievements
├── run.py            # Starts all parts
├── DESIGN.md
├── AI_LOG.md
└── README.md
```

## Bonus Feature: Achievements
The dashboard includes an **Achievements** panel (`achievements.js`) that tracks live streaks and system health:
- **Security Guardian**: Guard Dog scans completed with no active threats.
- **Hours Happy 24**: Continuous healthy operation without a fever toward 24 hours.
- **Deep Sleep**: Extended low-activity / sleeping state detected.
- **Cool System**: Sustained normal CPU temperatures without overheating.
