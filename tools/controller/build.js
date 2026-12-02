// Puts the controller script (tools/controller/pad.js) into Combat_Shared as one script event, right after the debug-key switch
// at the top. Safe to run again: it replaces its own event. Close GDevelop first. Usage: node tools/controller/build.js
const fs = require("fs");
const path = require("path");
const L = require("../bosses/lib.js");

const COMMENT = "Controller: a gamepad plays as the keyboard (R1 attack, L1 deflect, Circle roll, R2 lunge, Cross and Triangle deathblow and confirm, L2 next power and mercy, Square use power, D-pad left/right previous/next power, Start Esc, stick to move; see the table in pad.js). Installed once for every scene. Generated from tools/controller/pad.js by tools/controller/build.js: edit that and rebuild.";
const code = fs.readFileSync(path.join(__dirname, "pad.js"), "utf8").replace(/\r\n/g, "\n").replace(/\n+$/, "");

const cs = L.readJson("externalEvents/combat_shared.json");
// Drop an earlier copy (the comment and the script after it).
for (let i = cs.events.length - 1; i >= 0; i--) {
  const e = cs.events[i];
  if (e.type === "BuiltinCommonInstructions::Comment" && String(e.comment).startsWith("Controller:")) cs.events.splice(i, 2);
}
const at = cs.events.findIndex(e => e.type === "BuiltinCommonInstructions::JsCode" && Array.isArray(e.inlineCode) && e.inlineCode.some(l => /const DEBUG_KEYS = /.test(l)));
if (at < 0) throw new Error("the debug-key switch is not in Combat_Shared");
cs.events.splice(at + 1, 0, L.comment(COMMENT), L.jsEvent(code));
L.writeJson("externalEvents/combat_shared.json", cs);
console.log("Controller event written after event " + at + " of Combat_Shared");
