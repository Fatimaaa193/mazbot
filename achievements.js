// =====================================
// SYSPET - REAL ACHIEVEMENTS UI
// =====================================

(function () {
    const ICONS = {
        healthy_day: `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M14 10h20v11c0 6-4.5 11-10 11s-10-5-10-11V10z" fill="#fbbf24" opacity="0.25" stroke="#fbbf24" stroke-width="2.5"/><path d="M14 14H9c0 5 2.5 8 5 9M34 14h5c0 5-2.5 8-5 9" fill="none" stroke="#fbbf24" stroke-width="2.2" stroke-linecap="round"/><path d="M24 32v6M17 41h14" stroke="#fbbf24" stroke-width="2.5" stroke-linecap="round"/></svg>`,
        no_fever: `<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="17" fill="#34d399" opacity="0.2" stroke="#34d399" stroke-width="2.5"/><path d="M17 29c0-8 7-14 15-14 0 8-6 15-14 15h-1v-1z" fill="#34d399" opacity="0.75"/><path d="M17 30c3-4 7-7 12-10" fill="none" stroke="#ecfdf5" stroke-width="2" stroke-linecap="round"/></svg>`,
        cpu_champion: `<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="12" y="12" width="24" height="24" rx="4" fill="#38bdf8" opacity="0.2" stroke="#38bdf8" stroke-width="2.5"/><rect x="19" y="19" width="10" height="10" rx="2" fill="#38bdf8"/></svg>`,
        peaceful_night: `<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="16" fill="#a78bfa" opacity="0.22" stroke="#a78bfa" stroke-width="2.5"/><path d="M24 13l3.2 6.5 7.2 1-5.2 5 1.2 7.1L24 29.2l-6.4 3.4 1.2-7.1-5.2-5 7.2-1z" fill="#c4b5fd"/></svg>`,
        security_guardian: `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 4L8 10v12c0 10.5 6.8 20.1 16 23 9.2-2.9 16-12.5 16-23V10L24 4z" fill="#38bdf8" opacity="0.22" stroke="#38bdf8" stroke-width="2.5"/><path d="M17 24l5 5 10-10" fill="none" stroke="#6ee7b7" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
        back_to_normal: `<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="16" fill="#fb923c" opacity="0.2" stroke="#fb923c" stroke-width="2.5"/><path d="M16 25l5 5 11-12" fill="none" stroke="#fdba74" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
        consistency: `<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="10" y="12" width="28" height="26" rx="4" fill="#2dd4bf" opacity="0.2" stroke="#2dd4bf" stroke-width="2.5"/><path d="M16 26l5 5 11-11" fill="none" stroke="#5eead4" stroke-width="2.8" stroke-linecap="round"/></svg>`,
    };

    const FALLBACK_LIST = [
        { id: "healthy_day", title: "Healthy Day", description: "Computer stayed healthy with no warnings for 24 continuous hours.", unlocked: false, progress_percent: 0, progress_value: 0, target_value: 86400 },
        { id: "no_fever", title: "No Fever", description: "No CPU temperature warnings recorded for 24 continuous hours.", unlocked: false, progress_percent: 0, progress_value: 0, target_value: 86400 },
        { id: "cpu_champion", title: "CPU Champion", description: "CPU usage stayed below 80% for 1 continuous hour.", unlocked: false, progress_percent: 0, progress_value: 0, target_value: 3600 },
        { id: "peaceful_night", title: "Peaceful Night", description: "Computer remained idle (CPU < 10%) for 30 continuous minutes.", unlocked: false, progress_percent: 0, progress_value: 0, target_value: 1800 },
        { id: "security_guardian", title: "Security Guardian", description: "No security events detected across at least 15 minutes of monitoring.", unlocked: false, progress_percent: 0, progress_value: 0, target_value: 900 },
        { id: "back_to_normal", title: "Back to Normal", description: "Computer successfully recovered from a warning mood back to Happy.", unlocked: false, progress_percent: 0, progress_value: 0, target_value: 1 },
        { id: "consistency", title: "Consistency", description: "Maintained >= 80% healthy samples across at least 3 distinct days.", unlocked: false, progress_percent: 0, progress_value: 0, target_value: 3 },
    ];

    let knownUnlockedIds = null;

    function formatProgress(item) {
        if (item.unlocked && item.unlocked_at) {
            return `Unlocked on ${item.unlocked_at.replace("T", " ")}`;
        }
        if (item.id === "consistency") {
            return `${Math.floor(item.progress_value || 0)} / ${item.target_value} days`;
        }
        if (item.id === "back_to_normal") {
            return "Waiting for recovery from a warning";
        }
        const s = Math.floor(item.progress_value || 0);
        const t = Math.floor(item.target_value || 1);
        const fmt = (sec) => {
            const h = Math.floor(sec / 3600);
            const m = Math.floor((sec % 3600) / 60);
            const r = sec % 60;
            if (h > 0) return `${h}h ${m}m`;
            if (m > 0) return `${m}m ${r}s`;
            return `${r}s`;
        };
        return `${fmt(s)} / ${fmt(t)}`;
    }

    function celebrateUnlock(item) {
        const toast = document.getElementById("achievement-toast");
        if (toast) {
            toast.innerHTML = `<strong>Achievement Unlocked!</strong><br>${item.title}: ${item.description}`;
            toast.classList.remove("hidden");
            setTimeout(() => toast.classList.add("hidden"), 6500);
        }
        if (window.SysPet && window.SysPet.animations && typeof window.SysPet.animations.celebrate === "function") {
            try {
                window.SysPet.animations.celebrate();
            } catch (_) {}
        }
    }

    function render(data) {
        const grid = document.getElementById("achievements-grid");
        const countEl = document.getElementById("achievements-count");
        if (!grid) return;

        const list = Array.isArray(data.achievements) ? data.achievements : FALLBACK_LIST;
        const unlockedNow = new Set(list.filter((a) => a.unlocked).map((a) => a.id));

        if (knownUnlockedIds !== null) {
            list.forEach((item) => {
                if (item.unlocked && !knownUnlockedIds.has(item.id)) {
                    celebrateUnlock(item);
                }
            });
        }
        knownUnlockedIds = unlockedNow;

        grid.innerHTML = list.map((item) => {
            const icon = ICONS[item.id] || ICONS.security_guardian;
            const pct = Number(item.progress_percent || 0).toFixed(1);
            const badgeClass = item.unlocked ? "badge-unlocked" : "badge-locked";
            const badgeText = item.unlocked ? "Unlocked" : "Locked";
            return `
                <article class="achievement-card ${item.unlocked ? "unlocked" : "locked"}">
                    <div class="achievement-icon">${icon}</div>
                    <div class="achievement-body">
                        <div class="achievement-top">
                            <h3>${item.title}</h3>
                            <span class="achievement-badge ${badgeClass}">${badgeText}</span>
                        </div>
                        <p class="achievement-desc">${item.description}</p>
                        <div class="progress achievement-progress">
                            <div class="progress-fill" style="width: ${pct}%"></div>
                        </div>
                        <span class="achievement-meta">${formatProgress(item)}</span>
                    </div>
                </article>
            `;
        }).join("");

        if (countEl) {
            countEl.textContent = `${unlockedNow.size} / ${list.length} Unlocked`;
        }
    }

    async function pollAchievements() {
        try {
            const res = await fetch("achievements-data.json", { cache: "no-store" });
            if (!res.ok) throw new Error("HTTP " + res.status);
            const data = await res.json();
            render(data);
        } catch (_) {
            render({ achievements: FALLBACK_LIST });
        }
    }

    document.addEventListener("DOMContentLoaded", () => {
        pollAchievements();
        setInterval(pollAchievements, 5000);
    });
})();
