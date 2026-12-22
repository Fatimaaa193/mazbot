// =====================================
// SYSPET - INTELLIGENT SYSTEM REPORT
// =====================================

let cachedSystem = null;
let cachedHistory = [];
let cachedMemory = null;
let cachedAlerts = [];
let cachedAchievements = [];

async function fetchJsonSafe(url) {
    try {
        const res = await fetch(url, { cache: "no-store" });
        if (!res.ok) return null;
        return await res.json();
    } catch (_) {
        return null;
    }
}

function getSelectedWindow() {
    const mode = document.getElementById("period-select").value;
    const now = Date.now();
    if (mode === "1h") return { label: "Last Hour", startMs: now - 3600 * 1000, endMs: now };
    if (mode === "24h") return { label: "Last 24 Hours", startMs: now - 24 * 3600 * 1000, endMs: now };
    if (mode === "7d") return { label: "Last 7 Days", startMs: now - 7 * 24 * 3600 * 1000, endMs: now };

    const sVal = document.getElementById("custom-start").value;
    const eVal = document.getElementById("custom-end").value;
    const startMs = sVal ? new Date(sVal).getTime() : now - 3600 * 1000;
    const endMs = eVal ? new Date(eVal).getTime() : now;
    return {
        label: `Custom (${sVal || "start"} to ${eVal || "now"})`,
        startMs: isNaN(startMs) ? now - 3600 * 1000 : startMs,
        endMs: isNaN(endMs) ? now : endMs
    };
}

function parseRecordTime(record) {
    if (record.timestamp) {
        const t = new Date(record.timestamp).getTime();
        if (!isNaN(t)) return t;
    }
    return null;
}

function filterHistory(records, startMs, endMs) {
    const withTs = records.filter((r) => parseRecordTime(r) !== null);
    if (withTs.length === 0) return records;
    return withTs.filter((r) => {
        const t = parseRecordTime(r);
        return t >= startMs && t <= endMs;
    });
}

function formatDuration(sec) {
    const s = Math.max(0, Math.round(sec));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const rem = s % 60;
    if (h > 0) return `${h}h ${m}m`;
    if (m > 0) return `${m}m ${rem}s`;
    return `${rem}s`;
}

function buildSmartAnalysis(records, transitions, alerts, periodLabel) {
    if (!records.length) {
        return `No recorded samples were found for ${periodLabel}. Start the Senses collector or select a wider reporting period.`;
    }

    const cpus = records.map((r) => Number(r.cpu));
    const mems = records.map((r) => Number(r.memory));
    const disks = records.map((r) => Number(r.disk));
    const avgCpu = cpus.reduce((a, b) => a + b, 0) / cpus.length;
    const maxCpu = Math.max(...cpus);
    const avgMem = mems.reduce((a, b) => a + b, 0) / mems.length;
    const maxDisk = Math.max(...disks);

    const highCpuCount = records.filter((r) => Number(r.cpu) >= 80).length;
    const highMemCount = records.filter((r) => Number(r.memory) >= 90).length;
    const secCount = alerts.length;

    const parts = [];
    if (highCpuCount === 0 && highMemCount === 0 && maxDisk < 90 && secCount === 0) {
        parts.push(`Your computer had a healthy ${periodLabel.toLowerCase()} across ${records.length} recorded sample(s).`);
    } else {
        parts.push(`During ${periodLabel.toLowerCase()} (${records.length} samples), your computer experienced some pressure.`);
    }

    if (highCpuCount > 0) {
        parts.push(`CPU usage reached a peak of ${maxCpu.toFixed(1)}% (${highCpuCount} high-CPU sample(s)), making the pet tired.`);
    } else {
        parts.push(`CPU remained within normal limits (average ${avgCpu.toFixed(1)}%, peak ${maxCpu.toFixed(1)}%).`);
    }

    if (highMemCount > 0) {
        parts.push(`Memory usage crossed 90% in ${highMemCount} sample(s).`);
    } else {
        parts.push(`Memory usage stayed stable around ${avgMem.toFixed(1)}%.`);
    }

    if (maxDisk >= 90) {
        parts.push(`Disk usage reached ${maxDisk.toFixed(1)}%, triggering low-space warnings.`);
    } else {
        parts.push(`Disk space was sufficient (max ${maxDisk.toFixed(1)}% used).`);
    }

    if (secCount > 0) {
        parts.push(`${secCount} security alert(s) were recorded by Guard Dog.`);
    } else {
        parts.push(`No security events were detected.`);
    }

    if (transitions.length > 0) {
        const counts = {};
        transitions.forEach((t) => { counts[t.mood] = (counts[t.mood] || 0) + 1; });
        const topMood = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
        parts.push(`The most frequent mood transition was "${topMood}".`);
    }

    return parts.join(" ");
}

function renderReport() {
    const win = getSelectedWindow();
    document.getElementById("report-period-label").textContent = `Reporting Period: ${win.label}`;
    document.getElementById("report-date").textContent = "Generated: " + new Date().toLocaleString();

    const sys = cachedSystem || {};
    document.getElementById("report-cpu").textContent = sys.cpu !== undefined ? sys.cpu + "%" : "--";
    document.getElementById("report-memory").textContent = sys.memory !== undefined ? sys.memory + "%" : "--";
    document.getElementById("report-disk").textContent = sys.disk !== undefined ? sys.disk + "%" : "--";
    document.getElementById("report-temp").textContent =
        sys.temperature !== undefined && sys.temperature !== null ? sys.temperature + "°C" : "Not reported";

    const filtered = filterHistory(cachedHistory, win.startMs, win.endMs);
    const transitions = (cachedMemory && Array.isArray(cachedMemory.recent_mood_transitions)
        ? cachedMemory.recent_mood_transitions
        : []
    ).filter((t) => {
        const ms = new Date(t.timestamp).getTime();
        return isNaN(ms) || (ms >= win.startMs && ms <= win.endMs);
    });

    // B. System Statistics
    if (filtered.length > 0) {
        const avg = (arr) => (arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(1);
        const cpuVals = filtered.map((r) => Number(r.cpu));
        const memVals = filtered.map((r) => Number(r.memory));
        const diskVals = filtered.map((r) => Number(r.disk));

        const maxCpuRec = filtered.reduce((best, r) => (Number(r.cpu) > Number(best.cpu) ? r : best), filtered[0]);
        const maxMemRec = filtered.reduce((best, r) => (Number(r.memory) > Number(best.memory) ? r : best), filtered[0]);

        document.getElementById("stat-cpu-avg").textContent = `${avg(cpuVals)}%`;
        document.getElementById("stat-cpu-max").textContent =
            `${Number(maxCpuRec.cpu).toFixed(1)}% at ${maxCpuRec.timestamp || maxCpuRec.time}`;
        document.getElementById("stat-mem-avg").textContent = `${avg(memVals)}%`;
        document.getElementById("stat-mem-max").textContent =
            `${Number(maxMemRec.memory).toFixed(1)}% at ${maxMemRec.timestamp || maxMemRec.time}`;
        document.getElementById("stat-disk-avg").textContent = `${avg(diskVals)}%`;
        document.getElementById("stat-disk-free").textContent =
            sys.disk_free_gb !== undefined && sys.disk_free_gb !== null
                ? `${sys.disk_free_gb} GB free`
                : `${(100 - Number(diskVals[diskVals.length - 1])).toFixed(1)}% free`;

        const tempRecs = filtered.filter((r) => r.temperature !== undefined && r.temperature !== null);
        if (tempRecs.length > 0) {
            const tVals = tempRecs.map((r) => Number(r.temperature));
            document.getElementById("stat-temp-avg").textContent = `${avg(tVals)}°C`;
            document.getElementById("stat-temp-max").textContent = `${Math.max(...tVals).toFixed(1)}°C`;
        } else {
            document.getElementById("stat-temp-avg").textContent = "Not reported";
            document.getElementById("stat-temp-max").textContent = "Not reported";
        }
    } else {
        ["stat-cpu-avg", "stat-cpu-max", "stat-mem-avg", "stat-mem-max", "stat-disk-avg", "stat-disk-free", "stat-temp-avg", "stat-temp-max"]
            .forEach((id) => { document.getElementById(id).textContent = "No data"; });
    }

    // A & E. Health Badge & Smart Analysis
    const badge = document.getElementById("report-health-badge");
    const unusual = filtered.filter((r) => Number(r.cpu) >= 80 || Number(r.memory) >= 90 || Number(r.disk) >= 90);
    if (!filtered.length) {
        badge.textContent = "No Data";
        badge.className = "health-badge health-offline";
    } else if (cachedAlerts.length > 0) {
        badge.textContent = "Security Alert";
        badge.className = "health-badge health-critical";
    } else if (unusual.length > filtered.length * 0.25) {
        badge.textContent = "Under Load";
        badge.className = "health-badge health-warn";
    } else {
        badge.textContent = "Mostly Healthy";
        badge.className = "health-badge health-good";
    }

    document.getElementById("smart-analysis").textContent =
        buildSmartAnalysis(filtered, transitions, cachedAlerts, win.label);

    // Chart & History Table
    drawPerformanceChart(filtered);
    const historyTable = document.getElementById("history-table");
    if (!filtered.length) {
        historyTable.innerHTML = `<tr><td colspan="5">No recorded samples in this period.</td></tr>`;
    } else {
        historyTable.innerHTML = filtered.slice(-30).reverse().map((r) => `
            <tr>
                <td>${r.timestamp || r.time}</td>
                <td>${r.cpu}%</td>
                <td>${r.memory}%</td>
                <td>${r.disk}%</td>
                <td>${r.temperature !== undefined && r.temperature !== null ? r.temperature + "°C" : "--"}</td>
            </tr>
        `).join("");
    }

    // C. Mood Durations, Transitions & Alerts
    const durBox = document.getElementById("mood-durations-box");
    const durations = (cachedMemory && cachedMemory.mood_durations_seconds) || {};
    const durEntries = Object.entries(durations);
    durBox.innerHTML = durEntries.length
        ? durEntries.map(([m, s]) => `<span class="mood-pill">${m}: ${formatDuration(s)}</span>`).join("")
        : `<span class="mood-pill">No mood duration history yet</span>`;

    const timelineEl = document.getElementById("report-timeline");
    const timelineItems = [];
    transitions.slice(-10).reverse().forEach((t) => {
        timelineItems.push(`[Mood -> ${t.mood}] ${t.timestamp}: ${t.reason}`);
    });
    unusual.slice(-5).forEach((u) => {
        timelineItems.push(`[Unusual Activity] ${u.timestamp || u.time}: CPU ${u.cpu}%, RAM ${u.memory}%, Disk ${u.disk}%`);
    });
    timelineEl.innerHTML = timelineItems.length
        ? timelineItems.map((txt) => `<li>${txt}</li>`).join("")
        : `<li>No mood transitions or unusual activity recorded in this period.</li>`;

    const alertList = document.getElementById("report-alerts");
    const logAlerts = (cachedMemory && Array.isArray(cachedMemory.recent_alerts_log))
        ? cachedMemory.recent_alerts_log
        : [];
    const combinedAlerts = cachedAlerts.length ? cachedAlerts : logAlerts;
    alertList.innerHTML = combinedAlerts.length
        ? combinedAlerts.slice(0, 10).map((a) => `<li>${a}</li>`).join("")
        : `<li>No security or threshold alerts recorded.</li>`;

    // D. Achievements
    const achBox = document.getElementById("report-achievements-list");
    if (!cachedAchievements.length) {
        achBox.textContent = "No achievement data recorded yet.";
    } else {
        achBox.innerHTML = cachedAchievements.map((a) => {
            const status = a.unlocked
                ? `Unlocked (${(a.unlocked_at || "").replace("T", " ")})`
                : `In Progress (${a.progress_percent}%)`;
            return `<div class="report-ach-row"><strong>${a.title}</strong> — <span>${status}</span></div>`;
        }).join("");
    }
}

function drawPerformanceChart(history) {
    const chart = document.getElementById("performance-chart");
    const width = 800;
    const height = 350;
    const left = 60;
    const right = 30;
    const top = 30;
    const bottom = 55;
    const chartWidth = width - left - right;
    const chartHeight = height - top - bottom;

    chart.innerHTML = "";

    for (let value = 0; value <= 100; value += 20) {
        const y = top + chartHeight - (value / 100) * chartHeight;
        chart.innerHTML += `
            <line x1="${left}" y1="${y}" x2="${width - right}" y2="${y}" stroke="#334155" />
            <text x="${left - 12}" y="${y + 5}" fill="#cbd5e1" font-size="12" text-anchor="end">${value}%</text>
        `;
    }

    if (!history.length) {
        chart.innerHTML += `<text x="${width / 2}" y="${height / 2}" fill="#94a3b8" font-size="14" text-anchor="middle">No recorded data for this period</text>`;
        return;
    }

    const metrics = [
        { key: "cpu", color: "#38bdf8" },
        { key: "memory", color: "#a78bfa" },
        { key: "disk", color: "#34d399" }
    ];

    metrics.forEach(function (metric) {
        const points = history.map(function (record, index) {
            const x = history.length === 1
                ? left + chartWidth / 2
                : left + (index / (history.length - 1)) * chartWidth;
            const value = Math.min(100, Math.max(0, Number(record[metric.key] || 0)));
            const y = top + chartHeight - (value / 100) * chartHeight;
            return { x, y };
        });

        const linePoints = points.map((p) => p.x + "," + p.y).join(" ");
        chart.innerHTML += `
            <polyline points="${linePoints}" fill="none" stroke="${metric.color}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" />
        `;
    });

    // Show at most 8 evenly spaced time labels
    const labelStep = Math.max(1, Math.floor(history.length / 8));
    history.forEach(function (record, index) {
        if (index % labelStep !== 0 && index !== history.length - 1) return;
        const x = history.length === 1
            ? left + chartWidth / 2
            : left + (index / (history.length - 1)) * chartWidth;
        chart.innerHTML += `
            <text x="${x}" y="${height - 20}" fill="#cbd5e1" font-size="11" text-anchor="middle">${record.time || ""}</text>
        `;
    });
}

async function loadAllAndRender() {
    const [sys, hist, mem, alerts, ach] = await Promise.all([
        fetchJsonSafe("system-data.json"),
        fetchJsonSafe("history-data.json"),
        fetchJsonSafe("memory-data.json"),
        fetchJsonSafe("alerts-data.json"),
        fetchJsonSafe("achievements-data.json")
    ]);

    cachedSystem = sys;
    cachedHistory = (hist && Array.isArray(hist.history)) ? hist.history : [];
    cachedMemory = mem;
    cachedAlerts = (alerts && Array.isArray(alerts.alerts)) ? alerts.alerts : [];
    cachedAchievements = (ach && Array.isArray(ach.achievements)) ? ach.achievements : [];

    renderReport();
}

document.addEventListener("DOMContentLoaded", () => {
    const select = document.getElementById("period-select");
    const customBox = document.getElementById("custom-range-box");
    const applyBtn = document.getElementById("apply-custom-btn");

    select.addEventListener("change", () => {
        customBox.classList.toggle("hidden", select.value !== "custom");
        renderReport();
    });
    applyBtn.addEventListener("click", renderReport);

    loadAllAndRender();
});
