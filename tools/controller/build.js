// Puts the controller scripts into Combat_Shared, right after the debug-key switch at the top: pad.js (the controller plays as
// the keyboard) and prompts.js (key hints show the controller's buttons while it is in use). Registers the button icons
// (assets/buttons) as project resources so they are exported with the game. Safe to run again: it replaces its own events.
// Close GDevelop first. Usage: node tools/controller/build.js
const fs = require("fs");
const path = require("path");
const L = require("../bosses/lib.js");

const PAD_COMMENT = "Controller: a gamepad plays as the keyboard (R1 attack, L1 deflect, Circle roll, R2 lunge, Cross and Triangle deathblow and confirm, L2 next power and mercy, Square use power, D-pad left/right previous/next power, Start Esc, stick to move; see the table in pad.js). Installed once for every scene. Generated from tools/controller/pad.js by tools/controller/build.js: edit that and rebuild.";
const PROMPTS_COMMENT = "Controller prompts: while the controller is in use, the key hints on screen ([F] Rest, R  Blood pact, the mercy E, the tutorial and altar texts) show its button icons (assets/buttons) instead; a key or the mouse brings the text back. Generated from tools/controller/prompts.js by tools/controller/build.js: edit that and rebuild.";
const read = f => fs.readFileSync(path.join(__dirname, f), "utf8").replace(/\r\n/g, "\n").replace(/\n+$/, "");

const cs = L.readJson("externalEvents/combat_shared.json");
// Drop earlier copies (each comment and the script after it).
for (let i = cs.events.length - 1; i >= 0; i--) {
  const e = cs.events[i];
  if (e.type === "BuiltinCommonInstructions::Comment" && /^Controller( prompts)?:/.test(String(e.comment))) cs.events.splice(i, 2);
}
const at = cs.events.findIndex(e => e.type === "BuiltinCommonInstructions::JsCode" && Array.isArray(e.inlineCode) && e.inlineCode.some(l => /const DEBUG_KEYS = /.test(l)));
if (at < 0) throw new Error("the debug-key switch is not in Combat_Shared");
cs.events.splice(at + 1, 0, L.comment(PAD_COMMENT), L.jsEvent(read("pad.js")), L.comment(PROMPTS_COMMENT), L.jsEvent(read("prompts.js")));
L.writeJson("externalEvents/combat_shared.json", cs);

// The icons: every image prompts.js names must exist; register them (smoothed: they are drawn at a fraction of their size).
const icons = Object.values(new Function("return " + read("prompts.js").match(/const ICONS = (\{[\s\S]*?\});/)[1])());
for (const f of icons) if (!fs.existsSync(path.join(L.ROOT, f))) throw new Error("missing button icon " + f);
const project = L.readJson("Soul Rush.json");
L.registerImages(project, icons);
for (const r of project.resources.resources) if (icons.includes(r.name)) r.smoothed = true;
L.writeJson("Soul Rush.json", project);
console.log("Controller events written after event " + at + " of Combat_Shared; " + icons.length + " button icons registered");
