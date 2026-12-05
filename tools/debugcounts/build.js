// Puts the debug counts script (debugcounts.js) into Combat_Shared after the Composure script. Close GDevelop first.
// Usage: node tools/debugcounts/build.js (after tools/composure/build.js). Safe to run again: it replaces its own event.
const fs = require("fs");
const path = require("path");
const L = require("../bosses/lib.js");

const COMMENT = "Debug counts: a line \"Brand: x / N | Mercy: y / N\" is added to the Debug_UI text in every scene that has one (after the scene's own events, so it adds to what they wrote). With DEBUG_KEYS off the Debug_UI text is hidden. Remove before release (DEBUG_KEYS).";
const cs = L.readJson("externalEvents/combat_shared.json");
L.removeBlocks(cs.events, "Debug counts:");
const at = L.insertAfter(cs.events, "Composure:", [L.comment(COMMENT), L.jsEvent(fs.readFileSync(path.join(__dirname, "debugcounts.js"), "utf8"))], "run tools/composure/build.js first");
L.writeJson("externalEvents/combat_shared.json", cs);
console.log("Debug counts written after event " + (at + 1) + " of Combat_Shared");
