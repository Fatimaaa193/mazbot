/* =====================================================================
   SysPet · pet-loader.js
   ---------------------------------------------------------------------
   The ONLY file the dashboard references. It loads the pet's stylesheet
   and scripts in the right order, relative to its own location, so the
   whole pet/ folder can be added or removed as one unit.

   index.html (after script.js):
       <script src="pet/pet-loader.js"></script>
   ===================================================================== */
(function () {
    "use strict";

    const self = document.currentScript;
    const base = self ? self.src.replace(/pet-loader\.js(\?.*)?$/, "") : "pet/";

    const css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = base + "styles/pet.css";
    document.head.appendChild(css);

    // Order matters: data -> helpers -> bridge to core -> UI.
    ["expressions.js", "animations.js", "mood-bridge.js", "pet.js"].forEach(function (file) {
        const s = document.createElement("script");
        s.src = base + "scripts/" + file;
        s.async = false; // execute in the order listed
        s.onerror = function () { console.error("[SysPet] could not load " + file); };
        document.head.appendChild(s);
    });
})();
