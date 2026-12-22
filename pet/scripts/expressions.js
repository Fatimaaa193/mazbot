/* =====================================================================
   SysPet · expressions.js
   ---------------------------------------------------------------------
   Pure data: what each of the seven moods LOOKS and SOUNDS like.
   No logic about *when* a mood happens lives here (see mood-bridge.js).

   Face shapes are arrays of numbers so they can be morphed smoothly
   from one mood to the next (animations.js interpolates them).

   EYE   (12 numbers, local coords, eye centre = 0,0, +x = towards nose)
         [x0,y0, c1x,c1y, c2x,c2y, x1,y1, c3x,c3y, c4x,c4y]
         -> "M x0 y0 C c1 c2 x1 y1 C c3 c4 x0 y0 Z"
   BROW  (6 numbers)  [x0,y0, cx,cy, x1,y1]  -> "M x0 y0 Q c x1 y1"
   MOUTH (12 numbers, same layout as the eye, centred on the mouth)
   ===================================================================== */

window.SysPet = window.SysPet || {};

(function (SysPet) {
    "use strict";

    // Shared eye shapes (re-used by several moods / reactions)
    const EYE = {
        open:     [-11, 0,  -11, -19,  11, -19,  11, 0,   11, 19,  -11, 19],
        big:      [-12, -1, -12, -21,  12, -21,  12, -1,  12, 20,  -12, 20],
        joy:      [-12, 4,  -8, -13,   8, -13,   12, 4,   7, -3,   -7, -3],
        heavy:    [-11, 1,  -5, 4.5,   5, 4.5,   11, 1,   5, 6,    -5, 6],
        squeeze:  [-11, 4,  -5, -6,    5, -6,    11, 4,   5, -3,   -5, -3],
        pupil:    [-5, 0,   -5, -6.7,  5, -6.7,  5, 0,    5, 6.7,  -5, 6.7],
        anxious:  [-9, 1,   -9, -15,   9, -15,   9, 1,    9, 16,   -9, 16],
        closed:   [-11, -1, -5, 7,     5, 7,     11, -1,  5, 8,    -5, 8]
    };

    /**
     * Each mood:
     *   label      – shown in the UI
     *   icon       – small glyph for chips / history
     *   problem    – true if this mood means "something needs attention"
     *                (used to trigger the excited "back to normal" reaction)
     *   eye, brow, mouth – face shapes (see header)
     *   browOpacity, highlight (eye shine 0..1), sclera (0..1),
     *   tongue (0..1), blush (0..1), liquid (cup fill 0..1)
     *   blink      – whether idle blinking makes sense for this face
     *   messages   – personality lines; {placeholders} are filled with
     *                live data by pet.js (see fillTemplate()).
     *   pets       – replies when the user clicks / taps the pet
     *   Colours live in pet.css under  .syspet[data-mood="..."]
     */
    const MOODS = {
        happy: {
            label: "Happy", icon: "☀", problem: false,
            eye: EYE.open, brow: [-10, -25, 0, -30, 10, -26], browOpacity: 0,
            mouth: [-14, -2, -6, 1, 6, 1, 14, -2, 10, 17, -10, 17],
            highlight: 1, sclera: 0, tongue: 1, blush: 0.55, liquid: 1, blink: true,
            messages: [
                "Everything looks great! I'm feeling amazing!",
                "CPU at {cpu}%, memory at {memory}%. Purring along nicely.",
                "All systems cosy. {free}% of the disk is still free for snacks.",
                "No alerts, no worries. Best day ever!"
            ],
            pets: ["Hehe, that tickles!", "Aww, thanks! You're a great sysadmin.", "*happy steam noises*"]
        },

        tired: {
            label: "Tired", icon: "◐", problem: true,
            eye: EYE.heavy, brow: [-13, -8, -2, -14, 9, -13], browOpacity: 0.8,
            mouth: [-10, 2, -4, -1, 4, 4, 10, 2, 4, 6, -4, 1],
            highlight: 0, sclera: 0, tongue: 0, blush: 0.2, liquid: 0.85, blink: true,
            messages: [
                "Whoa! The CPU is working really hard. I need a break!",
                "CPU at {cpu}%... my legs are getting heavy.",
                "So... much... processing. Can we close something?",
                "{loadText}"
            ],
            pets: ["Thanks... I needed that.", "Five-second break accepted.", "*yawns in binary*"]
        },

        hungry: {
            label: "Hungry", icon: "◌", problem: true,
            eye: EYE.big, brow: [-11, -25, 0, -30, 10, -33], browOpacity: 1,
            mouth: [-6, 0, -6, -8, 6, -8, 6, 0, 6, 9, -6, 9],
            highlight: 1, sclera: 0, tongue: 0, blush: 0.4, liquid: 0.12, blink: true,
            messages: [
                "I'm running low on disk space. Can we clean things up?",
                "Only {free}% of the disk left... my cup is almost empty!",
                "Disk is {disk}% full. Old logs look delicious right now.",
                "Feed me free space, please! *tummy rumbles*"
            ],
            pets: ["Is that... free space? No? Oh.", "Pats are nice, but gigabytes are nicer.", "*rumble*"]
        },

        feverish: {
            label: "Feverish", icon: "♨", problem: true,
            eye: EYE.squeeze, brow: [-11, -13, 0, -17, 10, -23], browOpacity: 1,
            mouth: [-12, 3, -5, -3, 4, 7, 12, 3, 4, 10, -5, 1],
            highlight: 0, sclera: 0, tongue: 0, blush: 1, liquid: 1, blink: false,
            messages: [
                "It's getting hot in here!",
                "My temperature is {temp}°C. Is the fan even on?",
                "Too hot! Too hot! Somebody check the cooling!",
                "{temp}°C... I'm basically a boiling kettle now."
            ],
            pets: ["Ow, careful, I'm hot!", "Got any ice cubes?", "*sizzles*"]
        },

        scared: {
            label: "Scared", icon: "!", problem: true,
            eye: EYE.pupil, brow: [-12, -25, 0, -33, 10, -29], browOpacity: 1,
            mouth: [-8, 1, -8, -10, 8, -10, 8, 1, 9, 15, -9, 15],
            highlight: 0, sclera: 1, tongue: 0.6, blush: 0.1, liquid: 1, blink: false,
            messages: [
                "Something unusual just happened. Security alert!",
                "Guard Dog barked: \"{alert}\"",
                "Eek! {alertCount} security alert(s). Please take a look!",
                "I'm not panicking, YOU'RE panicking! Check the alerts!"
            ],
            pets: ["Okay... I trust you. Back on watch.", "Phew, thanks for checking on me."]
        },

        worried: {
            label: "Worried", icon: "?", problem: true,
            eye: EYE.anxious, brow: [-10, -19, 0, -24, 10, -29], browOpacity: 1,
            mouth: [-10, 5, -4, -3, 4, -3, 10, 5, 4, -0.5, -4, -0.5],
            highlight: 0.9, sclera: 0, tongue: 0, blush: 0.2, liquid: 1, blink: true,
            messages: [
                "I think something might go wrong soon. Keep an eye on the system.",
                "The Brain says: {prediction} within {window}.",
                "{reason}",
                "I have a funny feeling about the next {window}..."
            ],
            pets: ["Thanks. Let's watch it together.", "Hold my handle, okay?"]
        },

        sleeping: {
            label: "Sleeping", icon: "☾", problem: false,
            eye: EYE.closed, brow: [-10, -12, 0, -14, 10, -12], browOpacity: 0.6,
            mouth: [-4, 1, -4, -4, 4, -4, 4, 1, 4, 6, -4, 6],
            highlight: 0, sclera: 0, tongue: 0, blush: 0.35, liquid: 1, blink: false,
            messages: [
                "Zzz... Wake me up when the computer needs me!",
                "Zzz... CPU at {cpu}%... so quiet... zzz",
                "*snore* ...dreaming of empty process tables..."
            ],
            pets: ["Mmh? Five more minutes...", "*snore*... huh? I'm awake! Zzz..."]
        }
    };

    /** Shapes used by one-shot reactions (not moods). */
    const REACTION_FACES = {
        joy: {
            eye: EYE.joy,
            mouth: [-18, -4, -6, 0, 6, 0, 18, -4, 14, 24, -14, 24]
        }
    };

    /** Order of importance when several moods apply at once (first wins). */
    const PRIORITY = ["scared", "feverish", "tired", "hungry", "worried", "sleeping", "happy"];

    /** Replace {placeholders} in a message with live values. */
    function fillTemplate(text, values) {
        return text.replace(/\{(\w+)\}/g, function (_, key) {
            const v = values[key];
            return (v === undefined || v === null || v === "") ? "?" : String(v);
        });
    }

    SysPet.expressions = {
        MOODS: MOODS,
        EYE: EYE,
        REACTION_FACES: REACTION_FACES,
        PRIORITY: PRIORITY,
        fillTemplate: fillTemplate,
        isMood: function (name) { return Object.prototype.hasOwnProperty.call(MOODS, name); }
    };
})(window.SysPet);
