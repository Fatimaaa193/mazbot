/* =====================================================================
   SysPet · pet.js
   ---------------------------------------------------------------------
   Draws "Mazbot", the animated system mascot, into the existing
   "Meet Your Pet" panel and keeps it in sync with SysPet.bridge.

   The original ASCII pet elements (#pet-face, #pet-mood, #pet-message)
   are NOT removed: they are only hidden with a CSS class while this
   module is active, and core script.js keeps updating them as before.
   ===================================================================== */

window.SysPet = window.SysPet || {};

(function (SysPet) {
    "use strict";

    const X = SysPet.expressions;
    const A = SysPet.anim;
    const MORPH_MS = 480;
    const ROTATE_MESSAGE_MS = 15000;

    // ------------------------------------------------------------------
    // Markup
    // ------------------------------------------------------------------
    const BODY_D = "M47 92 Q47 82 57 82 L183 82 Q193 82 193 92 L183 204 Q181 222 162 222 L78 222 Q59 222 57 204 Z";
    const SPARKLE_D = "M0 -8 C1 -2 2 -1 8 0 C2 1 1 2 0 8 C-1 2 -2 1 -8 0 C-2 -1 -1 -2 0 -8Z";

    function eyeMarkup(transform) {
        return '' +
            '<g transform="' + transform + '">' +
            '  <path class="sp-brow"/>' +
            '  <path class="sp-bags" d="M-11 13 Q0 20 11 13"/>' +
            '  <g class="sp-look">' +
            '    <g class="sp-glance">' +
            '      <g class="sp-blink">' +
            '        <ellipse class="sp-sclera" rx="13" ry="15"/>' +
            '        <path class="sp-eye"/>' +
            '        <circle class="sp-hl" cx="-4" cy="-6" r="3.6"/>' +
            '        <circle class="sp-hl sp-hl-small" cx="4" cy="5" r="1.7"/>' +
            '      </g>' +
            '    </g>' +
            '  </g>' +
            '</g>';
    }

    const SVG = '' +
        '<svg class="syspet-svg" viewBox="0 0 240 270" aria-hidden="true" focusable="false">' +
        '<defs>' +
        '  <linearGradient id="sp-body-grad" x1="0" y1="0" x2="1" y2="1">' +
        '    <stop offset="0" class="sp-stop-1"/><stop offset="1" class="sp-stop-2"/>' +
        '  </linearGradient>' +
        '  <clipPath id="sp-body-clip"><path d="' + BODY_D + '"/></clipPath>' +
        '  <clipPath id="sp-mouth-clip"><path class="sp-mouth-clip"/></clipPath>' +
        '</defs>' +

        '<ellipse class="sp-shadow" cx="120" cy="254" rx="58" ry="8"/>' +

        '<g class="sp-float">' +
        // steam above the cup
        '  <g class="sp-steam">' +
        '    <path d="M98 66 C90 56 104 48 97 38 C91 30 100 24 97 16"/>' +
        '    <path d="M120 64 C112 52 128 44 120 32 C114 24 124 16 120 8"/>' +
        '    <path d="M142 66 C134 56 148 48 141 38 C135 30 144 24 141 16"/>' +
        '  </g>' +

        '  <g class="sp-react">' +
        '  <g class="sp-moodmove">' +
        '  <g class="sp-breathe">' +
        '    <ellipse class="sp-foot" cx="92" cy="231" rx="16" ry="8"/>' +
        '    <ellipse class="sp-foot" cx="148" cy="231" rx="16" ry="8"/>' +
        '    <path class="sp-handle" d="M188 108 C230 102 232 184 181 184"/>' +
        '    <path class="sp-handle-inner" d="M188 108 C230 102 232 184 181 184"/>' +
        '    <path class="sp-body" d="' + BODY_D + '"/>' +
        '    <g clip-path="url(#sp-body-clip)">' +
        '      <path class="sp-shine" d="M64 102 C60 140 63 176 72 204"/>' +
        '      <rect class="sp-band" x="40" y="180" width="160" height="26"/>' +
        '      <rect class="sp-band-line" x="40" y="180" width="160" height="2.5"/>' +
        '      <rect class="sp-band-line" x="40" y="203.5" width="160" height="2.5"/>' +
        '    </g>' +
        '    <rect class="sp-screen" x="82" y="184.5" width="76" height="17" rx="5"/>' +
        '    <text class="sp-readout" x="120" y="196.6" text-anchor="middle">ALL OK</text>' +

        '    <ellipse class="sp-rim" cx="120" cy="84" rx="73" ry="13"/>' +
        '    <ellipse class="sp-inside" cx="120" cy="85" rx="64" ry="9"/>' +
        '    <ellipse class="sp-liquid" cx="120" cy="86" rx="60" ry="7.5"/>' +
        '    <ellipse class="sp-liquid-shine" cx="100" cy="84.5" rx="14" ry="2"/>' +

        // nightcap (sleeping)
        '    <g class="sp-cap">' +
        '      <path class="sp-cap-body" d="M54 86 C58 50 108 28 158 34 C190 38 206 54 199 72 C190 60 172 56 160 62 C152 67 150 72 152 76 C118 72 84 76 54 86Z"/>' +
        '      <path class="sp-cap-band" d="M52 88 C84 77 120 72 154 76"/>' +
        '      <circle class="sp-cap-pom" cx="200" cy="72" r="8"/>' +
        '    </g>' +

        '    <ellipse class="sp-cheek" cx="73" cy="152" rx="11" ry="6"/>' +
        '    <ellipse class="sp-cheek" cx="167" cy="152" rx="11" ry="6"/>' +

        eyeMarkup("translate(95 128)") +
        eyeMarkup("translate(145 128) scale(-1 1)") +

        '    <g transform="translate(120 161)">' +
        '      <path class="sp-mouth"/>' +
        '      <ellipse class="sp-tongue" clip-path="url(#sp-mouth-clip)" cx="0" cy="13" rx="9" ry="6"/>' +
        '    </g>' +

        // mood props attached to the body
        '    <path class="sp-sweat" d="M63 100 C56 111 56 118 63 119 C70 118 70 111 63 100Z"/>' +
        '    <g class="sp-thermo" transform="translate(129 165) rotate(28)">' +
        '      <rect class="sp-thermo-glass" x="0" y="-3.5" width="34" height="7" rx="3.5"/>' +
        '      <rect class="sp-thermo-mercury" x="3" y="-1.5" width="24" height="3" rx="1.5"/>' +
        '      <circle class="sp-thermo-bulb" cx="35" cy="0" r="5.5"/>' +
        '    </g>' +
        '    <path class="sp-drool" d="M112 166 C110 174 110 178 112.5 179 C115 178 115 174 112 166Z"/>' +
        '    <g class="sp-grumble">' +
        '      <path d="M40 150 q-7 8 0 16"/><path d="M31 144 q-10 14 0 28"/>' +
        '    </g>' +
        '  </g>' + // breathe
        '  </g>' + // moodmove
        '  </g>' + // react

        // floating effects
        '  <g class="sp-sparkles">' +
        '    <g transform="translate(36 70)"><path d="' + SPARKLE_D + '"/></g>' +
        '    <g transform="translate(212 56) scale(.7)"><path d="' + SPARKLE_D + '"/></g>' +
        '    <g transform="translate(26 196) scale(.55)"><path d="' + SPARKLE_D + '"/></g>' +
        '  </g>' +
        '  <g class="sp-heat">' +
        '    <path d="M30 120 q7 -9 0 -18 q-7 -9 0 -18"/>' +
        '    <path d="M212 112 q7 -9 0 -18 q-7 -9 0 -18"/>' +
        '    <path d="M120 58 q7 -9 0 -18 q-7 -9 0 -18"/>' +
        '  </g>' +
        '  <text class="sp-excl" x="120" y="44" text-anchor="middle">!</text>' +
        '  <text class="sp-question" x="196" y="58" text-anchor="middle">?</text>' +
        '  <g class="sp-zzz">' +
        '    <text x="178" y="64">z</text><text x="192" y="46">z</text><text x="208" y="24">Z</text>' +
        '  </g>' +
        '</g>' +
        '</svg>';

    const ROOT_HTML = '' +
        '<div class="syspet-stage">' +
        '  <div class="syspet-aura"></div>' +
        '  <div class="syspet-bubble"><span class="syspet-bubble-text"></span></div>' +
        '  <button type="button" class="syspet-pet" title="Pet Mazbot" aria-label="Pet Mazbot">' + SVG + '</button>' +
        '  <div class="syspet-fx" aria-hidden="true"></div>' +
        '</div>' +
        '<div class="syspet-info">' +
        '  <div class="syspet-head">' +
        '    <span class="syspet-chip"><i class="syspet-chip-dot"></i><span class="syspet-mood-label">Happy</span></span>' +
        '    <span class="syspet-preview" hidden>Preview</span>' +
        '    <span class="syspet-live"><i></i><span class="syspet-live-text">Connecting...</span></span>' +
        '  </div>' +
        '  <div class="syspet-why">' +
        '    <div class="syspet-why-label">Why I feel this way</div>' +
        '    <div class="syspet-why-title"></div>' +
        '    <div class="syspet-why-detail"></div>' +
        '    <div class="syspet-why-source"></div>' +
        '  </div>' +
        '  <ul class="syspet-signals"></ul>' +
        '  <div class="syspet-history"><span>Recent moods</span><div class="syspet-history-dots"></div></div>' +
        '  <p class="syspet-sr" aria-live="polite"></p>' +
        '</div>';

    // ------------------------------------------------------------------
    // Mounting
    // ------------------------------------------------------------------
    function mount() {
        const legacyFace = document.getElementById("pet-face");
        const panel = (legacyFace && legacyFace.closest(".pet-panel")) ||
            document.querySelector(".pet-panel");
        if (!panel) {
            console.warn("[SysPet] .pet-panel not found - pet not mounted.");
            return null;
        }
        const root = document.createElement("div");
        root.className = "syspet";
        root.id = "syspet";
        root.innerHTML = ROOT_HTML;

        const anchor = panel.querySelector(".cup-container");
        if (anchor) anchor.insertAdjacentElement("afterend", root);
        else panel.appendChild(root);

        panel.classList.add("syspet-enabled"); // hides the legacy ASCII pet
        return root;
    }

    // ------------------------------------------------------------------
    // Pet controller
    // ------------------------------------------------------------------
    function createPet(root) {
        const $ = function (s) { return root.querySelector(s); };
        const $$ = function (s) { return Array.prototype.slice.call(root.querySelectorAll(s)); };

        const el = {
            svg: $(".syspet-svg"),
            petBtn: $(".syspet-pet"),
            react: $(".sp-react"),
            eyes: $$(".sp-eye"),
            brows: $$(".sp-brow"),
            looks: $$(".sp-look"),
            blinks: $$(".sp-blink"),
            hls: $$(".sp-hl"),
            scleras: $$(".sp-sclera"),
            mouth: $(".sp-mouth"),
            mouthClip: $(".sp-mouth-clip"),
            tongue: $(".sp-tongue"),
            cheeks: $$(".sp-cheek"),
            liquid: $(".sp-liquid"),
            liquidShine: $(".sp-liquid-shine"),
            readout: $(".sp-readout"),
            bubble: $(".syspet-bubble"),
            bubbleText: $(".syspet-bubble-text"),
            fx: $(".syspet-fx"),
            moodLabel: $(".syspet-mood-label"),
            preview: $(".syspet-preview"),
            live: $(".syspet-live"),
            liveText: $(".syspet-live-text"),
            whyTitle: $(".syspet-why-title"),
            whyDetail: $(".syspet-why-detail"),
            whySource: $(".syspet-why-source"),
            signals: $(".syspet-signals"),
            history: $(".syspet-history-dots"),
            sr: $(".syspet-sr")
        };

        let mood = null;
        let last = null;           // last bridge result
        let messageIndex = -1;
        let messageTemplate = "";
        let cancelTyping = function () {};
        let overrideUntil = 0;     // a temporary line (pet click / celebration) is showing
        let reacting = false;      // a face reaction is playing
        let rotateTimer = 0;
        const history = [];

        // ---------------- face ----------------
        function setFace(face, duration) {
            A.morph(el.eyes, face.eye, A.PATH.closed, duration);
            A.morph(el.mouth, face.mouth, A.PATH.closed, duration);
            A.morph(el.mouthClip, face.mouth, A.PATH.closed, duration);
            if (face.brow) A.morph(el.brows, face.brow, A.PATH.brow, duration);
        }

        function applyMoodStyle(def) {
            el.brows.forEach(function (b) { b.style.opacity = def.browOpacity; });
            el.hls.forEach(function (h) { h.style.opacity = def.highlight; });
            el.scleras.forEach(function (s) { s.style.opacity = def.sclera; });
            el.cheeks.forEach(function (c) { c.style.opacity = def.blush; });
            el.tongue.style.opacity = def.tongue;
            el.liquid.style.transform = "scale(" + def.liquid + ")";
            el.liquidShine.style.opacity = def.liquid > 0.5 ? 0.7 : 0;
        }

        // ---------------- speech bubble ----------------
        function valuesFor(data) {
            return {
                cpu: data.cpu, memory: data.memory, disk: data.disk, free: data.free,
                temp: data.temp, alert: data.alert, alertCount: data.alertCount,
                prediction: data.prediction, reason: data.reason, window: data.window,
                loadText: data.loadText
            };
        }

        /** Only use messages whose placeholders all have real data. */
        function usableMessages(def, values) {
            return def.messages.map(function (t, i) { return { t: t, i: i }; })
                .filter(function (m) {
                    const keys = m.t.match(/\{(\w+)\}/g) || [];
                    return keys.every(function (k) {
                        const v = values[k.slice(1, -1)];
                        return v !== null && v !== undefined && v !== "";
                    });
                });
        }

        function say(text, typed) {
            cancelTyping();
            el.bubble.classList.remove("is-popping");
            void el.bubble.offsetWidth;
            el.bubble.classList.add("is-popping");
            if (typed === false) {
                el.bubbleText.textContent = text;
                cancelTyping = function () {};
            } else {
                cancelTyping = A.typewriter(el.bubbleText, text, 22);
            }
            el.sr.textContent = "Mazbot: " + text;
        }

        function sayTemporary(text, holdMs) {
            overrideUntil = Date.now() + holdMs;
            say(text);
            setTimeout(function () {
                if (Date.now() >= overrideUntil) speakMood(true);
            }, holdMs + 20);
        }

        /** Pick (or refresh) the mood message using live data. */
        function speakMood(pickNew) {
            if (!last || Date.now() < overrideUntil) return;
            const def = X.MOODS[mood];
            const values = valuesFor(last.data);
            const options = usableMessages(def, values);
            if (!options.length) return;

            if (pickNew || !options.some(function (o) { return o.i === messageIndex; })) {
                let choice = options[0];
                if (options.length > 1) {
                    const others = options.filter(function (o) { return o.i !== messageIndex; });
                    // The first message is the "headline" line for a fresh mood.
                    choice = (messageIndex === -1) ? options[0]
                        : others[Math.floor(Math.random() * others.length)];
                }
                messageIndex = choice.i;
                messageTemplate = choice.t;
                say(X.fillTemplate(messageTemplate, values));
            } else {
                // Same line, new numbers: update quietly, no re-typing.
                const text = X.fillTemplate(messageTemplate, values);
                if (text !== el.bubbleText.textContent) {
                    cancelTyping();
                    el.bubbleText.textContent = text;
                }
            }
        }

        function restartRotation() {
            clearInterval(rotateTimer);
            rotateTimer = setInterval(function () { speakMood(true); }, ROTATE_MESSAGE_MS);
        }

        // ---------------- reactions ----------------
        function celebrate() {
            reacting = true;
            const joy = X.REACTION_FACES.joy;
            setFace({ eye: joy.eye, mouth: joy.mouth }, 260);
            A.react(el.react, "is-jumping", 1000);
            A.confetti(el.fx, ["#38bdf8", "#34d399", "#facc15", "#f472b6", "#a78bfa"]);
            sayTemporary("Yay! Everything is back to normal! I feel amazing!", 4200);
            setTimeout(function () {
                reacting = false;
                if (mood === "happy") setFace(X.MOODS.happy, MORPH_MS);
            }, 1700);
        }

        function onMoodChange(next, prev, result) {
            const def = X.MOODS[next];
            mood = next;
            root.dataset.mood = next;
            applyMoodStyle(def);
            messageIndex = -1;

            const backToNormal = prev && X.MOODS[prev].problem && next === "happy" && !result.preview;
            if (backToNormal && !A.reducedMotion) {
                celebrate();
            } else {
                setFace(def, prev ? MORPH_MS : 0);
                if (prev) {
                    if (next === "scared") A.react(el.react, "is-startled", 700);
                    else A.react(el.react, "is-switching", 520);
                }
                overrideUntil = 0;
                speakMood(true);
            }
            restartRotation();

            history.unshift({ mood: next, at: new Date(), preview: result.preview });
            if (history.length > 14) history.pop();
            renderHistory();
        }

        // ---------------- info panel ----------------
        function setText(node, text) {
            if (node.textContent !== text) node.textContent = text;
        }

        function pct(v) { return v === null || v === undefined ? "n/a" : v + "%"; }

        function renderSignals(result) {
            const d = result.data;
            const active = result.active;
            const brainText = d.sources.brain === "offline" ? "Offline" :
                d.brainActive ? d.prediction : "No issues predicted";
            const guardText = d.sources.guard === "offline" ? "Offline" :
                d.alertCount ? d.alertCount + " alert" + (d.alertCount === 1 ? "" : "s") : "All quiet";

            const rows = [
                ["CPU", pct(d.cpu), active.indexOf("tired") !== -1 || active.indexOf("sleeping") !== -1, d.cpu === null],
                ["Memory", pct(d.memory), last.mood === "worried" && last.reason.source === "Core health check", d.memory === null],
                ["Disk", pct(d.disk), active.indexOf("hungry") !== -1, d.disk === null],
                ["Temp", d.temp === null ? "not reported" : d.temp + "°C", active.indexOf("feverish") !== -1, d.temp === null],
                ["Brain", brainText, d.brainActive, d.sources.brain === "offline"],
                ["Guard Dog", guardText, active.indexOf("scared") !== -1, d.sources.guard === "offline"]
            ];

            const html = rows.map(function (r) {
                const cls = r[3] ? "is-off" : r[2] ? "is-warn" : "is-ok";
                return '<li class="' + cls + '"><i></i><span class="k">' + r[0] +
                    '</span><span class="v">' + escapeHTML(String(r[1])) + "</span></li>";
            }).join("");
            if (el.signals._html !== html) { el.signals.innerHTML = html; el.signals._html = html; }
        }

        function renderHistory() {
            el.history.innerHTML = history.slice().reverse().map(function (h) {
                const t = h.at.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
                return '<span class="syspet-hdot" data-mood="' + h.mood + '" title="' +
                    X.MOODS[h.mood].label + (h.preview ? " (preview)" : "") + " · " + t + '"></span>';
            }).join("");
        }

        function escapeHTML(s) {
            return s.replace(/[&<>"']/g, function (c) {
                return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
            });
        }

        // ---------------- main update ----------------
        function update(result) {
            const prev = mood;
            last = result;
            if (result.mood !== prev) onMoodChange(result.mood, prev, result);
            else speakMood(false);

            const r = result.reason;
            setText(el.moodLabel, X.MOODS[result.mood].label);
            el.preview.hidden = !result.preview;
            setText(el.readout, r.readout);
            setText(el.whyTitle, r.title);
            setText(el.whyDetail, r.detail);
            setText(el.whySource, "Source: " + r.source);

            const offline = result.data.sources.collector === "offline";
            el.live.classList.toggle("is-offline", offline);
            setText(el.liveText, offline ? "Collector offline" :
                result.lastUpdate ? "Live · " + result.lastUpdate.toLocaleTimeString() : "Connecting...");

            renderSignals(result);
        }

        // ---------------- interactions ----------------
        function onPet() {
            if (!mood) return;
            const def = X.MOODS[mood];
            A.react(el.react, "is-squished", 450);
            if (mood === "scared" && last && !last.preview) {
                sayTemporary(def.pets[0], 3500);
                SysPet.bridge.acknowledgeAlerts();
                return;
            }
            if (mood === "sleeping") {
                reacting = true;
                setFace({ eye: X.EYE.heavy, mouth: def.mouth }, 200);
                setTimeout(function () {
                    reacting = false;
                    if (mood === "sleeping") setFace(def, 600);
                }, 1500);
            }
            sayTemporary(def.pets[Math.floor(Math.random() * def.pets.length)], 3000);
        }
        el.petBtn.addEventListener("click", onPet);

        // Eyes follow the pointer (subtle), relax after a few seconds.
        const gaze = { x: 0, y: 0, tx: 0, ty: 0, raf: 0, lastMove: 0 };
        function gazeLoop() {
            if (Date.now() - gaze.lastMove > 4000) { gaze.tx = 0; gaze.ty = 0; }
            gaze.x += (gaze.tx - gaze.x) * 0.15;
            gaze.y += (gaze.ty - gaze.y) * 0.15;
            el.looks[0].setAttribute("transform", "translate(" + gaze.x.toFixed(2) + " " + gaze.y.toFixed(2) + ")");
            el.looks[1].setAttribute("transform", "translate(" + (-gaze.x).toFixed(2) + " " + gaze.y.toFixed(2) + ")");
            if (Math.abs(gaze.tx - gaze.x) > 0.02 || Math.abs(gaze.ty - gaze.y) > 0.02) {
                gaze.raf = requestAnimationFrame(gazeLoop);
            } else {
                gaze.raf = 0;
                if (gaze.tx !== 0 || gaze.ty !== 0) setTimeout(kickGaze, 4100);
            }
        }
        function kickGaze() { if (!gaze.raf) gaze.raf = requestAnimationFrame(gazeLoop); }
        if (!A.reducedMotion) {
            window.addEventListener("pointermove", function (e) {
                const box = el.svg.getBoundingClientRect();
                const cx = box.left + box.width / 2, cy = box.top + box.height * 0.47;
                const dx = e.clientX - cx, dy = e.clientY - cy;
                const dist = Math.max(1, Math.hypot(dx, dy));
                const pull = Math.min(1, dist / 300);
                gaze.tx = (dx / dist) * 3.5 * pull;
                gaze.ty = (dy / dist) * 2.5 * pull;
                gaze.lastMove = Date.now();
                kickGaze();
            }, { passive: true });
        }

        A.startBlinking(el.blinks, function () {
            return mood && X.MOODS[mood].blink && !reacting;
        });

        return { update: update };
    }

    // ------------------------------------------------------------------
    // Boot
    // ------------------------------------------------------------------
    function boot() {
        if (!SysPet.bridge || !SysPet.expressions || !SysPet.anim) {
            console.error("[SysPet] missing module - check pet-loader.js order.");
            return;
        }
        const root = mount();
        if (!root) return;
        const pet = createPet(root);
        SysPet.bridge.subscribe(pet.update);
        console.log("[SysPet] virtual pet ready");
    }

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
    else boot();
})(window.SysPet);
