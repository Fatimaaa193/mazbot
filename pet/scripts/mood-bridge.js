/* =====================================================================
   SysPet · mood-bridge.js
   ---------------------------------------------------------------------
   Connects the pet to the EXISTING SysPet system. It does not collect
   any metrics of its own.

   1. Existing mood logic (script.js) stays the source of truth.
      checkSystemHealth() and changeMood() are wrapped, not rewritten:
      every mood the core decides (tired / hungry / worried / happy) is
      passed straight to the pet, and the core thresholds are NOT
      duplicated here.

   2. Signals the core already receives but never turns into a mood are
      added on top, using the SAME data files the dashboard already polls:
        • Guard Dog  (alerts-data.json)  -> scared   (new alert appears)
        • Brain      (brain-data.json)   -> worried  (active prediction)
        • Collector  (system-data.json)  -> feverish (optional temperature)
                                          -> tired    (optional load average)
        • core systemMetrics.cpu over time -> sleeping (quiet for minutes)

   3. When several moods apply, the most important one wins
      (see expressions.PRIORITY).

   Public API:  SysPet.bridge.subscribe(fn), .acknowledgeAlerts(),
                .getState(), .config
   ===================================================================== */

window.SysPet = window.SysPet || {};

(function (SysPet) {
    "use strict";

    const X = SysPet.expressions;

    // ------------------------------------------------------------------
    // Configuration (override any value with window.SYSPET_CONFIG = {...}
    // placed before pet-loader.js, e.g. for testing).
    // ------------------------------------------------------------------
    const CONFIG = Object.assign({
        pollMs: 5000,                 // same cadence as script.js
        feverTempC: 80,               // °C  -> feverish
        feverZombies: 5,              // zombie processes -> feverish (no sensor in a VM)
        tiredLoadPerCore: 1.0,        // 1-min load ÷ cores -> tired
        sleepCpuBelow: 10,            // %   CPU considered "idle"
        sleepAfterMs: 3 * 60 * 1000,  // idle this long -> sleeping
        scaredHoldMs: 45 * 1000,      // stay scared after a new alert
        previewHoldMs: 20 * 1000,     // mood-test buttons preview length
        files: {
            system: "system-data.json",
            brain: "brain-data.json",
            alerts: "alerts-data.json"
        }
    }, window.SYSPET_CONFIG || {});

    // Brain "predicted_mood" values that mean "no problem expected".
    const CALM_PREDICTIONS = ["", "happy", "none", "normal", "ok", "stable", "sleeping"];

    // ------------------------------------------------------------------
    // State
    // ------------------------------------------------------------------
    const state = {
        coreMood: "happy",     // last mood decided by checkSystemHealth()
        raw: null,             // full system-data.json (for optional fields)
        brain: null,
        alerts: [],
        sources: { collector: "waiting", brain: "waiting", guard: "waiting" },
        seenAlerts: null,      // Set, null until the first alerts load
        latestAlert: "",
        scaredUntil: 0,
        idleSince: null,
        preview: null,         // { mood, until }
        lastUpdate: null,
        current: null          // last published result
    };

    const listeners = [];

    // ------------------------------------------------------------------
    // Helpers to read data that already exists in the dashboard
    // ------------------------------------------------------------------

    /** The core's live metrics object (declared with `let` in script.js). */
    function coreMetrics() {
        try {
            // eslint-disable-next-line no-undef
            if (typeof systemMetrics !== "undefined" && systemMetrics) return systemMetrics;
        } catch (e) { /* not available */ }
        return state.raw || { cpu: null, memory: null, disk: null };
    }

    function num(v) {
        const n = Number(v);
        return (v === null || v === undefined || v === "" || isNaN(n)) ? null : n;
    }

    /** Optional collector fields. Several common names are accepted. */
    function temperature() {
        const r = state.raw || {};
        return num(r.temperature !== undefined ? r.temperature :
            r.cpu_temp !== undefined ? r.cpu_temp : r.temp);
    }

    function loadAverage() {
        const r = state.raw || {};
        let v = r.load_avg !== undefined ? r.load_avg :
            r.load_average !== undefined ? r.load_average : r.load;
        if (Array.isArray(v)) v = v[0];
        return num(v);
    }

    function cpuCount() {
        const r = state.raw || {};
        return num(r.cpu_count !== undefined ? r.cpu_count : r.cores) ||
            navigator.hardwareConcurrency || 1;
    }

    function brainActive() {
        const b = state.brain;
        if (!b || !b.prediction) return false;
        const pm = String(b.predicted_mood || "").toLowerCase().trim();
        return CALM_PREDICTIONS.indexOf(pm) === -1;
    }

    async function getJSON(url) {
        const res = await fetch(url, { cache: "no-store" });
        if (!res.ok) throw new Error(url + " -> HTTP " + res.status);
        return res.json();
    }

    // ------------------------------------------------------------------
    // Polling the existing data files
    // ------------------------------------------------------------------
    async function poll() {
        const f = CONFIG.files;
        const results = await Promise.allSettled([
            getJSON(f.system), getJSON(f.brain), getJSON(f.alerts)
        ]);

        if (results[0].status === "fulfilled") {
            state.raw = results[0].value || {};
            state.sources.collector = "online";
        } else state.sources.collector = "offline";

        if (results[1].status === "fulfilled") {
            state.brain = results[1].value || null;
            state.sources.brain = "online";
        } else state.sources.brain = "offline";

        if (results[2].status === "fulfilled") {
            const list = (results[2].value && Array.isArray(results[2].value.alerts))
                ? results[2].value.alerts.map(String) : [];
            handleAlerts(list);
            state.sources.guard = "online";
        } else state.sources.guard = "offline";

        state.lastUpdate = new Date();
        trackIdle();
        publish();
    }

    /** A Guard Dog alert we have not seen before makes the pet scared. */
    function handleAlerts(list) {
        // On the first load every listed alert counts as unacknowledged.
        const seen = state.seenAlerts || new Set();
        const fresh = list.filter(function (a) { return !seen.has(a); });

        if (fresh.length) {
            state.latestAlert = fresh[0];
            state.scaredUntil = Date.now() + CONFIG.scaredHoldMs;
        }
        state.alerts = list;
        state.seenAlerts = new Set(list);
    }

    /** Sleeping = CPU below the idle threshold for several minutes. */
    function trackIdle() {
        const cpu = num(coreMetrics().cpu);
        if (cpu !== null && cpu < CONFIG.sleepCpuBelow) {
            if (state.idleSince === null) state.idleSince = Date.now();
        } else {
            state.idleSince = null;
        }
    }

    // ------------------------------------------------------------------
    // Hooking into the existing mood logic (script.js)
    // ------------------------------------------------------------------
    let insideHealthCheck = false;

    function installHooks() {
        const coreChangeMood = window.changeMood;
        const coreCheckHealth = window.checkSystemHealth;

        if (typeof coreChangeMood !== "function" || typeof coreCheckHealth !== "function") {
            console.warn("[SysPet] changeMood/checkSystemHealth not found - pet uses data files only.");
            return;
        }

        // checkSystemHealth(): mark that any changeMood() inside it is a
        // real health decision, then let the pet react.
        window.checkSystemHealth = function () {
            insideHealthCheck = true;
            try {
                return coreCheckHealth.apply(this, arguments);
            } finally {
                insideHealthCheck = false;
                trackIdle();
                publish();
            }
        };

        // changeMood(): keep the original behaviour, then tell the pet.
        // Calls from outside a health check come from the "Test Mazbot
        // Moods" buttons and are shown as a short preview.
        window.changeMood = function (name) {
            const result = coreChangeMood.apply(this, arguments);
            if (X.isMood(name)) {
                if (insideHealthCheck) {
                    state.coreMood = name;
                } else {
                    state.preview = { mood: name, until: Date.now() + CONFIG.previewHoldMs };
                    publish();
                    setTimeout(publish, CONFIG.previewHoldMs + 50);
                }
            }
            return result;
        };

        // The core may already have decided a mood before we loaded:
        // read it from the existing #pet-mood element.
        const label = document.getElementById("pet-mood");
        const initial = label ? label.textContent.trim().toLowerCase() : "";
        if (X.isMood(initial)) state.coreMood = initial;
    }

    // ------------------------------------------------------------------
    // Deciding the mood
    // ------------------------------------------------------------------
    function evaluate() {
        const now = Date.now();
        const m = coreMetrics();
        const cpu = num(m.cpu), memory = num(m.memory), disk = num(m.disk);
        const temp = temperature();
        const zombies = num((state.raw || {}).zombie_processes);
        const load = loadAverage();
        const cores = cpuCount();
        const b = state.brain || {};

        const data = {
            cpu: cpu, memory: memory, disk: disk,
            free: disk === null ? null : Math.max(0, Math.round(100 - disk)),
            temp: temp, load: load, cores: cores,
            alerts: state.alerts.slice(), alertCount: state.alerts.length,
            alert: state.latestAlert,
            brain: state.brain, brainActive: brainActive(),
            prediction: b.prediction || "", reason: b.reason || "",
            window: b.time_window || "30 minutes",
            sources: Object.assign({}, state.sources)
        };
        data.loadText = load === null ? "" :
            "Load average is " + load.toFixed(2) + " on " + cores + " cores. Heavy lifting!";

        // Every mood that currently applies, with the reason why.
        const candidates = {};

        if (now < state.scaredUntil) {
            candidates.scared = {
                source: "Guard Dog",
                title: "New security alert",
                detail: state.latestAlert || "Security event detected",
                readout: "ALERT!"
            };
        }

        if (temp !== null && temp >= CONFIG.feverTempC) {
            candidates.feverish = {
                source: "Collector",
                title: "CPU temperature is high",
                detail: "CPU at " + temp + "°C (fever from " + CONFIG.feverTempC + "°C)",
                readout: Math.round(temp) + "°C"
            };
        } else if (zombies !== null && zombies >= CONFIG.feverZombies) {
            candidates.feverish = {
                source: "Collector",
                title: "Too many zombie processes",
                detail: zombies + " zombie processes (fever from " + CONFIG.feverZombies + ")",
                readout: "ZOMBIE " + zombies
            };
        }

        // Mood decided by the existing core logic in script.js
        const core = state.coreMood;
        if (core === "tired") {
            candidates.tired = {
                source: "Core health check",
                title: "CPU is under heavy load",
                detail: "CPU usage is " + cpu + "%",
                readout: "CPU " + cpu + "%"
            };
        } else if (core === "hungry") {
            candidates.hungry = {
                source: "Core health check",
                title: "Disk space is running low",
                detail: "Disk " + disk + "% full, " + data.free + "% free",
                readout: "DISK " + disk + "%"
            };
        } else if (core === "worried") {
            candidates.worried = {
                source: "Core health check",
                title: "Memory pressure",
                detail: "Memory usage is " + memory + "%",
                readout: "MEM " + memory + "%"
            };
        } else if (core !== "happy" && X.isMood(core)) {
            // Future-proof: any other mood the core starts producing.
            candidates[core] = {
                source: "Core health check",
                title: X.MOODS[core].label,
                detail: "Reported by the existing mood logic",
                readout: X.MOODS[core].label.toUpperCase()
            };
        }

        if (!candidates.tired && load !== null && load / cores >= CONFIG.tiredLoadPerCore) {
            candidates.tired = {
                source: "Collector",
                title: "Load average is high",
                detail: "1-min load " + load.toFixed(2) + " on " + cores + " cores",
                readout: "LOAD " + load.toFixed(1)
            };
        }

        if (!candidates.worried && data.brainActive) {
            candidates.worried = {
                source: "Brain",
                title: "Problem predicted within " + data.window,
                detail: data.prediction + (data.reason ? ": " + data.reason : ""),
                readout: "T-" + shortWindow(data.window)
            };
        }

        if (state.idleSince !== null && now - state.idleSince >= CONFIG.sleepAfterMs) {
            const secs = Math.floor((now - state.idleSince) / 1000);
            const span = secs < 60 ? secs + " s" : Math.floor(secs / 60) + " min";
            candidates.sleeping = {
                source: "Core metrics",
                title: "System is quiet",
                detail: "CPU below " + CONFIG.sleepCpuBelow + "% for " + span,
                readout: "zzz"
            };
        }

        candidates.happy = {
            source: "Core health check",
            title: "Everything is normal",
            detail: "CPU " + cpu + "% · Memory " + memory + "% · Disk " + disk + "%",
            readout: "ALL OK"
        };

        let mood = X.PRIORITY.find(function (k) { return candidates[k]; });
        let preview = false;

        if (state.preview && now < state.preview.until) {
            mood = state.preview.mood;
            preview = true;
            candidates[mood] = candidates[mood] || {
                source: "Mood test button",
                title: "Previewing the " + X.MOODS[mood].label + " mood",
                detail: "Live mood resumes in a few seconds",
                readout: "PREVIEW"
            };
        } else {
            state.preview = null;
        }

        return {
            mood: mood,
            reason: candidates[mood],
            active: Object.keys(candidates).filter(function (k) { return k !== "happy"; }),
            preview: preview,
            data: data,
            lastUpdate: state.lastUpdate
        };
    }

    function shortWindow(w) {
        const m = String(w).match(/(\d+)\s*(min|hour|h|m)/i);
        if (!m) return "SOON";
        return m[1] + (/^h/i.test(m[2]) ? "h" : "m");
    }

    function publish() {
        const result = evaluate();
        state.current = result;
        listeners.forEach(function (fn) {
            try { fn(result); } catch (e) { console.error("[SysPet] listener error", e); }
        });
    }

    // ------------------------------------------------------------------
    // Public API
    // ------------------------------------------------------------------
    SysPet.bridge = {
        config: CONFIG,
        subscribe: function (fn) {
            listeners.push(fn);
            if (state.current) fn(state.current);
        },
        /** Clicking the pet while scared = "I've seen the alert". */
        acknowledgeAlerts: function () {
            state.scaredUntil = 0;
            publish();
        },
        /** "Try Mazbot's Moods" buttons: show a mood for a while (no effect on live data). */
        preview: function (name, ms) {
            if (!X.isMood(name)) return;
            state.preview = { mood: name, until: Date.now() + (ms || CONFIG.previewHoldMs) };
            publish();
        },
        /** End any preview and go straight back to the live mood. */
        endPreview: function () {
            state.preview = null;
            publish();
        },
        getState: function () { return state.current; },
        refresh: poll
    };

    installHooks();
    publish();
    poll();
    setInterval(poll, CONFIG.pollMs);
    // Re-evaluate between polls so time-based moods (scared timeout,
    // falling asleep, preview end) change on time.
    setInterval(publish, 1000);
})(window.SysPet);
