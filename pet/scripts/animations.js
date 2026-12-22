/* =====================================================================
   SysPet · animations.js
   ---------------------------------------------------------------------
   Small, dependency-free animation helpers used by pet.js:
     • tween / morph   – smooth shape changes between expressions
     • blinker         – natural random blinking
     • reactions       – one-shot CSS reactions (jump, startle, squish)
     • confetti        – a tiny particle burst for "back to normal"
     • typewriter      – speech-bubble typing effect
   Continuous idle motion (breathing, floating, steam, Zzz...) is pure
   CSS in pet.css, so it costs almost nothing.
   ===================================================================== */

window.SysPet = window.SysPet || {};

(function (SysPet) {
    "use strict";

    const reducedMotion = !!(window.matchMedia &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches);

    const easeInOut = function (t) {
        return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    };

    /**
     * Interpolate between two equal-length number arrays.
     * Returns a cancel() function.
     */
    function tween(from, to, duration, onUpdate, onDone) {
        if (reducedMotion || duration <= 0) {
            onUpdate(to.slice());
            if (onDone) onDone();
            return function () {};
        }
        const start = performance.now();
        let frame = 0;
        let cancelled = false;
        function step(now) {
            if (cancelled) return;
            const t = Math.min(1, (now - start) / duration);
            const k = easeInOut(t);
            const out = new Array(to.length);
            for (let i = 0; i < to.length; i++) {
                out[i] = from[i] + (to[i] - from[i]) * k;
            }
            onUpdate(out);
            if (t < 1) frame = requestAnimationFrame(step);
            else if (onDone) onDone();
        }
        frame = requestAnimationFrame(step);
        return function () { cancelled = true; cancelAnimationFrame(frame); };
    }

    /** Path builders matching the number layouts in expressions.js */
    const PATH = {
        closed: function (a) {
            return "M" + a[0] + " " + a[1] +
                " C" + a[2] + " " + a[3] + " " + a[4] + " " + a[5] + " " + a[6] + " " + a[7] +
                " C" + a[8] + " " + a[9] + " " + a[10] + " " + a[11] + " " + a[0] + " " + a[1] + "Z";
        },
        brow: function (a) {
            return "M" + a[0] + " " + a[1] + " Q" + a[2] + " " + a[3] + " " + a[4] + " " + a[5];
        }
    };

    /**
     * Morph one or more <path> elements to a new shape.
     * Each element remembers its current numbers, so a new morph that
     * starts mid-way continues smoothly from wherever it is.
     */
    function morph(elements, target, builder, duration) {
        const list = Array.isArray(elements) ? elements : [elements];
        const lead = list[0];
        if (lead._syspetCancel) lead._syspetCancel();
        const from = lead._syspetShape || target;
        lead._syspetCancel = tween(from, target, duration, function (values) {
            lead._syspetShape = values;
            const d = builder(values);
            for (let i = 0; i < list.length; i++) list[i].setAttribute("d", d);
        });
    }

    /**
     * Random natural blinking. `canBlink()` is asked before every blink
     * so closed-eye moods (sleeping, feverish...) skip it.
     */
    function startBlinking(eyeGroups, canBlink) {
        let timer = 0;
        function schedule() {
            // Mostly 2.5–6 s apart, occasionally a quick double blink.
            const wait = Math.random() < 0.15 ? 260 : 2500 + Math.random() * 3500;
            timer = setTimeout(blink, wait);
        }
        function blink() {
            if (!document.hidden && canBlink()) {
                eyeGroups.forEach(function (g) { g.classList.add("is-blinking"); });
                setTimeout(function () {
                    eyeGroups.forEach(function (g) { g.classList.remove("is-blinking"); });
                }, 130);
            }
            schedule();
        }
        schedule();
        return function stop() { clearTimeout(timer); };
    }

    /** Play a one-shot CSS animation class on an element. */
    function react(el, className, duration) {
        if (reducedMotion) return;
        el.classList.remove(className);
        void el.getBoundingClientRect(); // restart the animation if it is already running
        el.classList.add(className);
        clearTimeout(el["_syspet_" + className]);
        el["_syspet_" + className] = setTimeout(function () {
            el.classList.remove(className);
        }, duration);
    }

    /** Small celebratory burst of particles inside `container`. */
    function confetti(container, colors, count) {
        if (reducedMotion) return;
        const n = count || 18;
        for (let i = 0; i < n; i++) {
            const p = document.createElement("span");
            p.className = "syspet-confetti";
            const angle = (Math.PI * 2 * i) / n + Math.random() * 0.4;
            const dist = 70 + Math.random() * 70;
            p.style.setProperty("--dx", Math.cos(angle) * dist + "px");
            p.style.setProperty("--dy", (Math.sin(angle) * dist - 40) + "px");
            p.style.setProperty("--rot", (Math.random() * 720 - 360) + "deg");
            p.style.background = colors[i % colors.length];
            p.style.animationDelay = (Math.random() * 80) + "ms";
            container.appendChild(p);
            setTimeout(function () { p.remove(); }, 1400);
        }
    }

    /**
     * Type `text` into `el` one character at a time.
     * Returns a cancel() function.
     */
    function typewriter(el, text, speed) {
        if (reducedMotion) { el.textContent = text; return function () {}; }
        let i = 0;
        let timer = 0;
        el.textContent = "";
        function next() {
            i++;
            el.textContent = text.slice(0, i);
            if (i < text.length) timer = setTimeout(next, speed || 24);
        }
        next();
        return function () { clearTimeout(timer); el.textContent = text; };
    }

    SysPet.anim = {
        reducedMotion: reducedMotion,
        tween: tween,
        morph: morph,
        PATH: PATH,
        startBlinking: startBlinking,
        react: react,
        confetti: confetti,
        typewriter: typewriter
    };
})(window.SysPet);
