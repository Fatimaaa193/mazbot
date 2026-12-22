# SysPet · Virtual Pet Module

An animated SVG mascot ("Mazbot") for the SysPet dashboard. It reacts in real time to the data
the existing Collector, Brain and Guard Dog already produce. It is a **drop-in module**: one
`<script>` line in `index.html` enables it. Remove that line (or the folder) and the
original ASCII pet comes back exactly as before.

```
pet/
├── pet-loader.js        ← the only file index.html references; loads everything below
├── scripts/
│   ├── expressions.js   ← the 7 moods: face shapes, messages, priority (data only)
│   ├── animations.js    ← morphing, blinking, reactions, confetti, typewriter
│   ├── mood-bridge.js   ← connects to the existing mood logic + data files
│   └── pet.js           ← draws the mascot, speech bubble and info panel
├── styles/pet.css       ← mood colour themes, idle motion, layout (all scoped)
└── README.md
```

No libraries, no build step, no images: the character is inline SVG animated with CSS and a
small requestAnimationFrame tween (about 75 KB total, unminified).

## Enable / disable

```html
<script src="script.js"></script>
<!-- SysPet virtual pet module (optional). Remove this line to restore the ASCII pet. -->
<script src="pet/pet-loader.js"></script>
```

It must come **after** `script.js`, because it wraps functions that `script.js` defines.

## Where the data comes from

The module adds **no new collection**. It uses what the dashboard already has:

| Signal | Existing source | Used for |
|---|---|---|
| `changeMood()` called by `checkSystemHealth()` in `script.js` | core mood logic | tired / hungry / worried (memory) / happy: **core thresholds are reused, not copied** |
| `systemMetrics` (global in `script.js`) | Collector via `system-data.json` | numbers in messages, idle detection |
| `system-data.json` optional fields | Collector | `temperature` → feverish, `load_avg` → tired |
| `brain-data.json` | Brain | worried (active prediction) |
| `alerts-data.json` | Guard Dog | scared (new alert) |

`mood-bridge.js` wraps `window.checkSystemHealth` and `window.changeMood`. The originals still
run unchanged, and the bridge only listens to the result. The same JSON files are re-read on the
same 5-second cadence `script.js` uses.

## How each mood is triggered

When several moods apply, the first in this list wins:

| # | Mood | Trigger | Shown "why" |
|---|---|---|---|
| 1 | **Scared** | an alert appears in `alerts-data.json` that wasn't there before (all listed alerts count as new on page load). Lasts 45 s, or until you click the pet to acknowledge it. | the alert text |
| 2 | **Feverish** | `temperature` (or `cpu_temp` / `temp`) in `system-data.json` ≥ 80 °C | the temperature |
| 3 | **Tired** | core `checkSystemHealth()` says tired (CPU ≥ 80 %), **or** `load_avg ÷ cpu_count` ≥ 1.0 | CPU % or load |
| 4 | **Hungry** | core says hungry (disk ≥ 90 % used) | disk used / free |
| 5 | **Worried** | core says worried (memory ≥ 90 %), **or** `brain-data.json` has a `prediction` whose `predicted_mood` isn't calm (`happy`, `none`, `normal`, `ok`, `stable`) | memory %, or the Brain's prediction and reason |
| 6 | **Sleeping** | core CPU < 10 % continuously for 3 minutes | idle time |
| 7 | **Happy** | none of the above | current CPU/memory/disk |

For the discussion, the dashboard's **Mood** / **Live** buttons (`demo.js`) feed the page demo
readings, so the pet reaches each mood through the rules above. Calling `changeMood()` from the
browser console still shows a mood as a 20-second *preview* (marked with a badge).

### Optional collector fields (for feverish and load-based tired)

The current `system-data.json` only has `cpu`, `memory`, `disk`. To enable the two extra
triggers, have the collector also write:

```json
{ "cpu": 42, "memory": 61, "disk": 70, "temperature": 63.5, "load_avg": [1.2, 0.9, 0.7], "cpu_count": 8 }
```

Without these fields the pet simply never becomes feverish, and tired comes only from the
core CPU rule. The info panel shows "Temp: not reported".

## Configuration

Defaults are at the top of `scripts/mood-bridge.js`. Override them without editing the file
by defining this **before** `pet-loader.js`:

```html
<script>window.SYSPET_CONFIG = { feverTempC: 85, sleepAfterMs: 60000 };</script>
```

Keys: `pollMs`, `feverTempC`, `tiredLoadPerCore`, `sleepCpuBelow`, `sleepAfterMs`,
`scaredHoldMs`, `previewHoldMs`, `files.system|brain|alerts`.

## Personality and animation

* Idle: blinking at random intervals, breathing, floating with a matching shadow, eyes that
  follow the mouse pointer.
* Moods change with a 0.5 s morph of eyes, brows and mouth, plus a colour-theme crossfade.
* For each mood: steam and sparkles (happy), eye bags, slow steam and slumped posture (tired),
  empty cup, drool and tummy rumbles (hungry), thermometer, heat waves and sway (feverish),
  "!", trembling and a startle jump (scared), "?" and glancing eyes (worried), nightcap and
  Zzz with deep breathing (sleeping).
* Problem mood → happy: a celebration jump with confetti and a special line.
* Click or tap the pet: it reacts. Scared → acknowledges the alert. Sleeping → it peeks, then
  dozes off again.
* The speech bubble types out lines filled with live values (CPU %, free disk, temperature,
  alert text, the Brain's prediction) and rotates lines every 15 s.
* `prefers-reduced-motion` is respected: moods still change, movement stops.

## Extending

* **New message:** add a string to `messages` in `expressions.js`. `{cpu}`, `{memory}`,
  `{disk}`, `{free}`, `{temp}`, `{alert}`, `{alertCount}`, `{prediction}`, `{reason}`,
  `{window}` and `{loadText}` are filled automatically. Lines whose values are missing
  are skipped.
* **New trigger:** add a candidate in `evaluate()` in `mood-bridge.js`.
* **Change a look:** edit the shape arrays in `expressions.js` and the theme block in `pet.css`.
