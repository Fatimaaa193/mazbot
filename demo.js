/* =====================================================================
   Mazbot · demo.js  —  "Mood" / "Live" buttons for the discussion
   ---------------------------------------------------------------------
   Mood: every click switches the monitor to the next demo situation.
         The dashboard is fed demo readings (CPU, memory, disk,
         temperature, Guard Dog alerts, Brain prediction) and the normal
         mood logic in script.js and pet/ decides the mood from them,
         exactly as it does with real data.
   Live: back to the real readings from Senses, Brain and Guard Dog.

   Nothing is written to disk: the Python services keep logging the real
   system the whole time. Only what this browser tab displays changes.
   ===================================================================== */
(function () {
    "use strict";

    const CALM_BRAIN = {
        prediction: "System looks stable",
        predicted_mood: "happy",
        reason: "No metric is trending toward warning thresholds in the next 30 minutes.",
        time_window: "30 minutes"
    };

    // One entry per mood, in the order the Mood button goes through them.
    const SCENARIOS = [
        {
            mood: "tired", label: "Tired",
            system: { cpu: 93.4, memory: 52.1, disk: 15.2, temperature: 67.0, load_1min: 9.6 },
            alerts: [],
            brain: CALM_BRAIN
        },
        {
            mood: "hungry", label: "Hungry",
            system: { cpu: 18.7, memory: 44.3, disk: 96.2, temperature: 49.0, load_1min: 0.8 },
            alerts: [],
            brain: CALM_BRAIN
        },
        {
            mood: "worried", label: "Worried",
            system: { cpu: 34.5, memory: 93.8, disk: 15.2, temperature: 55.0, load_1min: 1.6 },
            alerts: [],
            brain: {
                prediction: "High memory usage expected",
                predicted_mood: "worried",
                reason: "MEMORY recent average is 91.2% with an upward trend, projected to reach 100% within 30 minutes.",
                time_window: "30 minutes"
            }
        },
        {
            mood: "feverish", label: "Feverish",
            system: { cpu: 71.0, memory: 50.6, disk: 15.2, temperature: 88.5, load_1min: 4.2 },
            alerts: [],
            brain: CALM_BRAIN
        },
        {
            mood: "scared", label: "Scared",
            system: { cpu: 28.9, memory: 46.0, disk: 15.2, temperature: 52.0, load_1min: 1.1 },
            alerts: [
                "Failed login attempt detected (6 event(s))",
                "New listening port detected: 4444"
            ],
            brain: CALM_BRAIN
        },
        {
            mood: "sleeping", label: "Sleeping",
            system: { cpu: 1.8, memory: 31.2, disk: 15.2, temperature: 39.0, load_1min: 0.05, mood: "sleeping" },
            alerts: [],
            brain: CALM_BRAIN
        },
        {
            mood: "happy", label: "Happy",
            system: { cpu: 22.6, memory: 41.0, disk: 15.2, temperature: 47.0, load_1min: 0.9 },
            alerts: [],
            brain: CALM_BRAIN
        }
    ];

    let active = null;   // the scenario being shown, or null for live data
    let nextIndex = 0;

    // Local time without a zone, the same format the collector writes.
    function nowStamp() {
        const d = new Date();
        const p = function (n) { return String(n).padStart(2, "0"); };
        return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) +
            "T" + p(d.getHours()) + ":" + p(d.getMinutes()) + ":" + p(d.getSeconds());
    }

    function demoFile(name) {
        const s = active;
        if (name === "system-data.json") {
            const cores = navigator.hardwareConcurrency || 8;
            const load = s.system.load_1min;
            return Object.assign({
                source: "demo",
                cpu_count: cores,
                load_avg: [load, load * 0.8, load * 0.6],
                timestamp: nowStamp(),
                mood: s.mood
            }, s.system);
        }
        if (name === "alerts-data.json") {
            return {
                alerts: s.alerts.slice(),
                checks_passed: 1,
                status: s.alerts.length ? "alert" : "ok",
                last_scan: nowStamp()
            };
        }
        if (name === "brain-data.json") return Object.assign({}, s.brain);
        return null;
    }

    // Answer the dashboard's data requests with demo readings while a
    // scenario is active. Every other request goes to the real server.
    const realFetch = window.fetch.bind(window);
    window.fetch = function (input, init) {
        if (active) {
            const url = typeof input === "string" ? input : (input && input.url) || "";
            const name = url.split("?")[0].split("/").pop();
            const body = demoFile(name);
            if (body) {
                return Promise.resolve(new Response(JSON.stringify(body), {
                    status: 200,
                    headers: { "Content-Type": "application/json" }
                }));
            }
        }
        return realFetch(input, init);
    };

    // Make the dashboard and the pet re-read the data right away.
    function refreshNow() {
        try { currentMoodSinceMs = 0; } catch (_) { /* script.js not loaded */ }     // skip the 10 s anti-flicker hold
        const bridge = window.SysPet && window.SysPet.bridge;
        if (bridge && bridge.acknowledgeAlerts) bridge.acknowledgeAlerts();         // leave Scared straight away
        if (typeof refreshDashboard === "function") refreshDashboard();
        if (bridge && bridge.refresh) bridge.refresh();
    }

    function showStatus() {
        const el = document.getElementById("demo-status");
        if (el) {
            el.textContent = (active
                ? "Showing: " + active.label + " (demo readings)"
                : "Showing: live readings") +
                " · next Mood: " + SCENARIOS[nextIndex].label;
            el.classList.toggle("demo-on", !!active);
        }
    }

    function nextMood() {
        active = SCENARIOS[nextIndex];
        nextIndex = (nextIndex + 1) % SCENARIOS.length;
        showStatus();
        refreshNow();
    }

    function goLive() {
        active = null;
        nextIndex = 0;
        showStatus();
        refreshNow();
    }

    document.addEventListener("DOMContentLoaded", function () {
        const moodBtn = document.getElementById("demo-mood-btn");
        const liveBtn = document.getElementById("demo-live-btn");
        if (moodBtn) moodBtn.addEventListener("click", nextMood);
        if (liveBtn) liveBtn.addEventListener("click", goLive);
        showStatus();
    });

    window.MazbotDemo = { next: nextMood, live: goLive };
})();
