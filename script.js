// =====================================
// 1. MAZBOT: THE SEVEN ASCII EXPRESSIONS
// =====================================

const moods = {
    happy: {
        face: String.raw`
          (       )
       .-===========-.
      /               \__
     |     ^     ^     | )
     |         v       |/
      \_______________/
          |  CPU  |
          |_______|
        `,
        name: "Happy",
        message: "Everything looks great!"
    },

    tired: {
        face: String.raw`
          (       )
       .-===========-.
      /               \__
     |     -     -     | )
     |         _       |/
      \_______________/
          |  CPU  |
          |_______|
            z  z
        `,
        name: "Tired",
        message: "I'm exhausted! Your CPU is working too hard."
    },

    hungry: {
        face: String.raw`
          (       )
       .-===========-.
      /               \__
     |     o     o     | )
     |         O       |/
      \_______________/
          |  CPU  |
          |_______|
          [ 0% ]
        `,
        name: "Hungry",
        message: "I'm running out of disk space!"
    },

    feverish: {
        face: String.raw`
            ~  ~  ~
       .-===========-.
      /               \__
     |     >     <     | )
     |         ^       |/
      \_______________/
          |  CPU  |
          |_______|
           !  !  !
        `,
        name: "Feverish",
        message: "It's getting too hot in here!"
    },

    scared: {
        face: String.raw`
          (       )
       .-===========-.
      /               \__
     |     O     O     | )
     |         o       |/
      \_______________/
          |  CPU  |
          |_______|
          !  !  !
        `,
        name: "Scared",
        message: "Something suspicious is happening!"
    },

    worried: {
        face: String.raw`
          (       )
       .-===========-.
      /               \__
     |     o     o     | )
     |         ~       |/
      \_______________/
          |  CPU  |
          |_______|
          ?  ?  ?
        `,
        name: "Worried",
        message: "I think something might go wrong soon."
    },

    sleeping: {
        face: String.raw`
          (       )
       .-===========-.
      /               \__
     |     -     -     | )
     |         _       |/
      \_______________/
          |  CPU  |
          |_______|
          z  z  z
        `,
        name: "Sleeping",
        message: "Zzz... Everything is quiet."
    }
};

// =====================================
// 2. CONFIGURATION & LIVE STATE
// =====================================

let syspetConfig = {
    stale_after_seconds: 30,
    thresholds: {
        cpu_tired_enter: 80,
        cpu_tired_exit: 74,
        disk_hungry_enter: 90,
        disk_hungry_exit: 87,
        memory_worried_enter: 90,
        memory_worried_exit: 85,
        temp_feverish_enter: 80,
        temp_feverish_exit: 76,
        zombie_alert: 5
    }
};

let systemMetrics = {
    cpu: null,
    memory: null,
    disk: null,
    temperature: null,
    timestamp: null
};

let currentMoodState = "happy";
let currentMoodSinceMs = 0;
let activeAlerts = [];
let activeBrain = null;
let metricHistoryBuffer = []; // Last ~12 real samples for sudden/gradual change detection
let idleSinceMs = null;
let temporaryAwarenessMsg = null;
let temporaryAwarenessUntil = 0;

const MIN_MOOD_HOLD_MS = 10000; // Prevent flickering around thresholds for non-critical moods
const CRITICAL_MOODS = new Set(["scared", "feverish"]);
const PROBLEM_MOODS = new Set(["scared", "feverish", "tired", "hungry", "worried"]);

function recordAwarenessEvent(text, holdMs = 12000) {
    temporaryAwarenessMsg = text;
    temporaryAwarenessUntil = Date.now() + holdMs;
    const el = document.getElementById("awareness-event");
    if (el) el.textContent = text;
}

function triggerPetRelief() {
    const panel = document.querySelector(".pet-panel");
    if (panel) {
        panel.classList.remove("pet-relief");
        void panel.offsetWidth;
        panel.classList.add("pet-relief");
    }
    if (window.SysPet && window.SysPet.animations && typeof window.SysPet.animations.celebrate === "function") {
        try { window.SysPet.animations.celebrate(); } catch (_) {}
    }
}

function detectChangeEvents(curr) {
    if (curr.cpu === null) return;
    metricHistoryBuffer.push({
        ts: Date.now(),
        cpu: curr.cpu,
        memory: curr.memory,
        disk: curr.disk,
        temperature: curr.temperature
    });
    if (metricHistoryBuffer.length > 12) metricHistoryBuffer.shift();

    if (metricHistoryBuffer.length < 2) return;
    const prev = metricHistoryBuffer[metricHistoryBuffer.length - 2];
    const deltaCpu = curr.cpu - prev.cpu;
    const deltaMem = (curr.memory !== null && prev.memory !== null) ? curr.memory - prev.memory : 0;

    // 1. Sudden spike detection
    if (deltaCpu >= 25) {
        recordAwarenessEvent(
            `Sudden CPU spike detected (${prev.cpu.toFixed(1)}% -> ${curr.cpu.toFixed(1)}%)! Staying alert.`
        );
        return;
    }
    if (deltaMem >= 12) {
        recordAwarenessEvent(
            `Memory usage jumped sharply (${prev.memory.toFixed(1)}% -> ${curr.memory.toFixed(1)}%).`
        );
        return;
    }
    if (deltaCpu <= -25) {
        recordAwarenessEvent(
            `CPU load dropped sharply (${prev.cpu.toFixed(1)}% -> ${curr.cpu.toFixed(1)}%). Relaxing...`
        );
        return;
    }

    // 2. Gradual trend detection across the rolling buffer
    if (metricHistoryBuffer.length >= 6) {
        const oldest = metricHistoryBuffer[0];
        const totalCpuRise = curr.cpu - oldest.cpu;
        if (totalCpuRise >= 18) {
            recordAwarenessEvent(
                `CPU has been rising steadily (${oldest.cpu.toFixed(1)}% -> ${curr.cpu.toFixed(1)}%). Watching closely.`
            );
            return;
        }
        if (totalCpuRise <= -18) {
            recordAwarenessEvent(
                `CPU has been easing down (${oldest.cpu.toFixed(1)}% -> ${curr.cpu.toFixed(1)}%).`
            );
        }
    }
}

async function loadConfig() {
    try {
        const res = await fetch("config.json", { cache: "no-store" });
        if (res.ok) {
            const cfg = await res.json();
            syspetConfig = Object.assign({}, syspetConfig, cfg);
        }
    } catch (_) {
        // Keep defaults
    }
}

// =====================================
// 3. DISPLAY THE PET'S MOOD
// =====================================

function changeMood(moodName, reasonText, customMessage) {
    const mood = moods[moodName];
    if (!mood) {
        console.error("Unknown mood:", moodName);
        return;
    }

    const prevMood = currentMoodState;
    if (moodName !== prevMood) {
        currentMoodState = moodName;
        currentMoodSinceMs = Date.now();
    }

    document.getElementById("pet-face").textContent = mood.face;
    document.getElementById("pet-mood").textContent = mood.name;
    document.getElementById("pet-message").textContent = customMessage || mood.message;

    const reasonEl = document.getElementById("mood-reason");
    if (reasonEl && reasonText) {
        reasonEl.textContent = "Reason: " + reasonText;
    }
}

// =====================================
// 4. UPDATE METRIC VALUES AND BARS
// =====================================

function updateMetrics() {
    const cpu = systemMetrics.cpu;
    const mem = systemMetrics.memory;
    const disk = systemMetrics.disk;
    const temp = systemMetrics.temperature;

    document.getElementById("cpu").textContent = cpu !== null ? cpu + "%" : "N/A";
    document.getElementById("memory").textContent = mem !== null ? mem + "%" : "N/A";
    document.getElementById("disk").textContent = disk !== null ? disk + "%" : "N/A";

    document.getElementById("cpu-bar").style.width = (cpu !== null ? Math.min(100, cpu) : 0) + "%";
    document.getElementById("memory-bar").style.width = (mem !== null ? Math.min(100, mem) : 0) + "%";
    document.getElementById("disk-bar").style.width = (disk !== null ? Math.min(100, disk) : 0) + "%";

    const tempEl = document.getElementById("temperature");
    const tempBar = document.getElementById("temp-bar");
    if (tempEl && tempBar) {
        if (temp !== null && temp !== undefined && !isNaN(temp)) {
            tempEl.textContent = temp + "°C";
            tempBar.style.width = Math.min(100, temp) + "%";
        } else {
            tempEl.textContent = "N/A";
            tempBar.style.width = "0%";
        }
    }

    const updatedEl = document.getElementById("last-updated");
    if (updatedEl) {
        if (systemMetrics.timestamp) {
            const src = systemMetrics.source ? ` (${systemMetrics.source})` : "";
            updatedEl.textContent = `Last measured: ${systemMetrics.timestamp.replace("T", " ")}${src}`;
        } else {
            updatedEl.textContent = "Last measured: N/A";
        }
    }
}

function setConnectionStatus(online, message) {
    const statusEl = document.getElementById("system-status");
    const banner = document.getElementById("connection-banner");
    const bannerText = document.getElementById("connection-banner-text");
    const healthEl = document.getElementById("system-health");

    if (online) {
        statusEl.textContent = "Monitoring Online";
        statusEl.classList.remove("status-offline");
        if (banner) banner.classList.add("hidden");
    } else {
        statusEl.textContent = "Monitoring Offline";
        statusEl.classList.add("status-offline");
        if (banner && bannerText) {
            bannerText.textContent = message;
            banner.classList.remove("hidden");
        }
        if (healthEl) {
            healthEl.textContent = "Offline";
            healthEl.className = "health-badge health-offline";
        }
    }
}

// =====================================
// 5. AUTOMATIC MOOD WITH HYSTERESIS
// =====================================

function checkSystemHealth() {
    if (systemMetrics.cpu === null) return;

    const now = Date.now();
    const t = syspetConfig.thresholds;
    const cpu = systemMetrics.cpu;
    const mem = systemMetrics.memory;
    const disk = systemMetrics.disk;
    const temp = systemMetrics.temperature;
    const zombies = systemMetrics.zombies || 0;
    const healthEl = document.getElementById("system-health");

    detectChangeEvents(systemMetrics);

    // Track continuous idle time locally so sleep/wake-up works immediately
    if (cpu < (t.sleep_cpu_below ?? 10)) {
        if (idleSinceMs === null) idleSinceMs = now;
    } else {
        idleSinceMs = null;
    }
    const sleepAfterMs = (t.sleep_after_seconds ?? 180) * 1000;

    let mood = "happy";
    let reason = `All metrics normal (CPU ${cpu}%, RAM ${mem !== null ? mem + "%" : "N/A"}, Disk ${disk !== null ? disk + "%" : "N/A"})`;

    if (activeAlerts.length > 0) {
        mood = "scared";
        reason = `Security alert: ${activeAlerts[0]}`;
    } else if (
        temp !== null &&
        (temp >= t.temp_feverish_enter || (currentMoodState === "feverish" && temp >= t.temp_feverish_exit))
    ) {
        mood = "feverish";
        reason = `CPU temperature is ${temp}°C (threshold ${t.temp_feverish_enter}°C)`;
    } else if (zombies >= (t.zombie_alert ?? 5)) {
        mood = "feverish";
        reason = `${zombies} zombie processes (threshold ${t.zombie_alert ?? 5})`;
    } else if (
        cpu >= t.cpu_tired_enter ||
        (currentMoodState === "tired" && cpu >= t.cpu_tired_exit)
    ) {
        mood = "tired";
        reason = `CPU usage is ${cpu}% (threshold ${t.cpu_tired_enter}%)`;
    } else if (
        disk !== null &&
        (disk >= t.disk_hungry_enter || (currentMoodState === "hungry" && disk >= t.disk_hungry_exit))
    ) {
        mood = "hungry";
        reason = `Disk space used is ${disk}% (threshold ${t.disk_hungry_enter}%)`;
    } else if (
        mem !== null &&
        (mem >= t.memory_worried_enter || (currentMoodState === "worried" && mem >= t.memory_worried_exit))
    ) {
        mood = "worried";
        reason = `Memory usage is ${mem}% (threshold ${t.memory_worried_enter}%)`;
    } else if (
        activeBrain &&
        activeBrain.predicted_mood &&
        !["happy", "none", "normal", "ok", "stable", "sleeping", ""].includes(
            String(activeBrain.predicted_mood).toLowerCase()
        )
    ) {
        mood = "worried";
        reason = activeBrain.prediction + " — " + activeBrain.reason;
    } else if (
        (idleSinceMs !== null && (now - idleSinceMs) >= sleepAfterMs) ||
        systemMetrics.mood === "sleeping"
    ) {
        mood = "sleeping";
        const mins = idleSinceMs ? Math.max(1, Math.floor((now - idleSinceMs) / 60000)) : 3;
        reason = `System idle (CPU ${cpu}%) for ~${mins}m`;
    }

    // Anti-flicker hold for non-critical transitions
    const elapsedHold = now - currentMoodSinceMs;
    if (
        mood !== currentMoodState &&
        !CRITICAL_MOODS.has(mood) &&
        elapsedHold < MIN_MOOD_HOLD_MS &&
        currentMoodSinceMs > 0
    ) {
        // Keep current mood momentarily to prevent flapping
        mood = currentMoodState;
    }

    // Context-aware dialogue for transitions (recovery relief & waking up)
    let customMsg = null;
    if (mood !== currentMoodState) {
        if (PROBLEM_MOODS.has(currentMoodState) && mood === "happy") {
            customMsg = `Phew! Everything recovered (CPU ${cpu}%, RAM ${mem ?? "N/A"}%). Feeling relieved!`;
            recordAwarenessEvent(`Recovered from ${currentMoodState} back to happy!`);
            triggerPetRelief();
        } else if (currentMoodState === "sleeping" && mood !== "sleeping") {
            customMsg = `Good morning! Activity resumed (CPU ${cpu}%). I'm awake!`;
            recordAwarenessEvent(`Woke up as CPU activity resumed (${cpu}%).`);
        } else if (mood === "sleeping") {
            customMsg = `Zzz... Everything has been quiet (CPU ${cpu}%). Time for a nap.`;
            recordAwarenessEvent(`Fell asleep after sustained low activity.`);
        } else {
            recordAwarenessEvent(`Mood shifted: ${currentMoodState} -> ${mood}.`);
        }
    } else if (now > temporaryAwarenessUntil) {
        const el = document.getElementById("awareness-event");
        if (el) {
            el.textContent = mood === "happy"
                ? `Steady and healthy (CPU ${cpu}%, RAM ${mem ?? "N/A"}%, Disk ${disk ?? "N/A"}%).`
                : `Monitoring ${mood} state (${reason}).`;
        }
    }

    changeMood(mood, reason, customMsg);

    if (healthEl) {
        if (mood === "happy" || mood === "sleeping") {
            healthEl.textContent = "Healthy";
            healthEl.className = "health-badge health-good";
        } else if (mood === "scared" || mood === "feverish") {
            healthEl.textContent = "Critical";
            healthEl.className = "health-badge health-critical";
        } else {
            healthEl.textContent = "Warning";
            healthEl.className = "health-badge health-warn";
        }
    }
}

// =====================================
// 6. LOAD LIVE DATA FROM SERVICES
// =====================================

function parseMetric(value) {
    if (value === null || value === undefined || value === "") return null;
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
}

async function loadSystemData() {
    try {
        const response = await fetch("system-data.json", { cache: "no-store" });
        if (!response.ok) {
            throw new Error("HTTP " + response.status);
        }

        const data = await response.json();

        // Check if collector data is stale
        if (data.timestamp) {
            const ageSec = (Date.now() - new Date(data.timestamp).getTime()) / 1000;
            if (!isNaN(ageSec) && ageSec > syspetConfig.stale_after_seconds) {
                setConnectionStatus(
                    false,
                    `Collector data is stale (last update ${Math.round(ageSec)}s ago). Start the project with bash run.sh.`
                );
            } else {
                setConnectionStatus(true);
            }
        } else {
            setConnectionStatus(false, "Waiting for live collector timestamp (start the project with bash run.sh).");
        }

        systemMetrics = {
            cpu: parseMetric(data.cpu),
            memory: parseMetric(data.memory),
            disk: parseMetric(data.disk),
            temperature: parseMetric(data.temperature),
            zombies: parseMetric(data.zombie_processes),
            timestamp: data.timestamp || null,
            source: data.source || null,
            mood: data.mood || null,
            mood_reason: data.mood_reason || null
        };

        updateMetrics();
        checkSystemHealth();
    } catch (error) {
        console.error("Error loading system data:", error);
        setConnectionStatus(false, "Cannot reach system-data.json. Make sure the monitoring service is running.");
    }
}

async function loadSecurityAlerts() {
    try {
        const response = await fetch("alerts-data.json", { cache: "no-store" });
        if (!response.ok) throw new Error("Could not load alerts");

        const data = await response.json();
        const alertsList = document.getElementById("alerts-list");
        alertsList.innerHTML = "";

        activeAlerts = Array.isArray(data.alerts) ? data.alerts : [];
        // Active alerts decide the mood; the list also shows the ones that ended.
        const recentAlerts = Array.isArray(data.recent) ? data.recent : activeAlerts;
        const latestAlerts = recentAlerts.slice(0, 5);

        if (latestAlerts.length === 0) {
            const item = document.createElement("li");
            item.textContent = "No recent security alerts.";
            alertsList.appendChild(item);
        } else {
            latestAlerts.forEach(function (alert) {
                const item = document.createElement("li");
                item.textContent = alert;
                alertsList.appendChild(item);
            });
        }
    } catch (error) {
        console.error("Error loading alerts:", error);
    }
}

async function loadBrainPrediction() {
    try {
        const response = await fetch("brain-data.json", { cache: "no-store" });
        if (!response.ok) throw new Error("Could not load brain data");

        const data = await response.json();
        activeBrain = data;
        document.getElementById("prediction").textContent =
            data.prediction + " — " + data.reason;
    } catch (error) {
        console.error("Error loading brain prediction:", error);
        document.getElementById("prediction").textContent =
            "Brain prediction service unavailable.";
    }
}

async function loadPetMemory() {
    const summaryEl = document.getElementById("memory-summary");
    const gridEl = document.getElementById("memory-highlights");
    if (!summaryEl || !gridEl) return;

    try {
        const response = await fetch("memory-data.json", { cache: "no-store" });
        if (!response.ok) throw new Error("No memory data yet");
        const mem = await response.json();

        summaryEl.textContent = mem.summary || "No historical activity recorded yet.";
        const cards = [
            { label: "Most Common Mood", value: mem.most_common_mood || "happy" },
            { label: "Performance Trend", value: mem.performance_trend || "stable" },
            { label: "Best Period", value: mem.best_period || "--" },
            { label: "Worst Period", value: mem.worst_period || "--" },
            { label: "Worst Day", value: mem.worst_day || "--" },
            {
                label: "Peak CPU",
                value: mem.peak_cpu && mem.peak_cpu.value !== null
                    ? `${mem.peak_cpu.value}%`
                    : "--"
            },
            {
                label: "Warning Rate",
                value: mem.warning_rate_percent !== undefined
                    ? `${mem.warning_rate_percent}%`
                    : "--"
            }
        ];

        gridEl.innerHTML = cards.map(function (c) {
            return `<div class="memory-card"><span>${c.label}</span><strong>${c.value}</strong></div>`;
        }).join("");
    } catch (_) {
        summaryEl.textContent = "Pet Memory will populate once Senses & Brain record historical data.";
        gridEl.innerHTML = "";
    }
}

async function refreshDashboard() {
    await Promise.all([
        loadSecurityAlerts(),
        loadBrainPrediction(),
        loadPetMemory()
    ]);
    await loadSystemData();
}

(async function init() {
    await loadConfig();
    await refreshDashboard();
    setInterval(refreshDashboard, 5000);
})();
