# AI Usage Log

This file records how AI tools were used as learning and development aids during the SysPet project, in accordance with course guidelines.

| Date | Component | What Was Asked | What Was Kept | What Was Changed / Verified |
|---|---|---|---|---|
| 2026-12-17 | Senses | How to read `/proc/stat` and `/proc/meminfo` in Python without external packages | Idle/total delta formula for CPU usage and `MemAvailable` calculation | Adjusted interval to 5s and added error handling for missing `/proc` fields |
| 2026-12-19 | Face (`pet/`) | How to build a drop-in animated SVG mascot that hooks into `script.js` | `pet-loader.js`, `mood-bridge.js` wrapper around `changeMood()` | Verified fallback to ASCII cup when `pet-loader.js` is removed |
| 2026-12-20 | Brain, Guard Dog, Docker & Achievements | Completing the Brain predictor, Guard Dog security checks, hardened Docker Compose, and Achievements bonus | Moving-average + linear slope predictor, 4 Guard Dog checks, non-root `read_only` containers, 4 achievement cards | Configured shared `syspet_data` / `syspet_logs` volumes and `nginx.conf` so all services run read-only |
