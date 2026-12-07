// The Leaf Ranger's illusion intermission (tools/ranger/illusion.js). Close GDevelop first. Usage: node tools/ranger/build.js
// Last in the generator order (after tools/debugkeys/build.js). Safe to run again: what it adds is replaced.
//   1. her numbers, as variables on Leaf_Ranger;
//   2. the copies' objects: Ranger_Copy (her own art, no events act on it) and the copies' harmless arrows;
//   3. the script at the END of her sheet, and the debug key (Numpad *) that starts the illusion of the phase she is in.
//   4. the laser return (tools/ranger/laser_return.js) just before the illusion's blocks, its LaserShotSpeed, and the two laser events it needs (the ground beam marks its hitbox
//      Kind "laser"; the perch's own deflect event is replaced by a pointer to it).
const fs = require("fs");
const path = require("path");
const L = require("../bosses/lib.js");

const SCRIPT = "Illusion: her own decoys, a phase intermission (after her first life, and once in phase 2). Source: tools/ranger/illusion.js.";
const KEY = "Illusion debug: Numpad * starts the one for the phase she is in, from Neutral, idle or between the phases (DEBUG_KEYS.md; tools/ranger/build.js).";
const NUMBERS = { IllusionNow: 0, IllusionHP: 50, IllusionWrongDamage: 15, IllusionPosture: 35, IllusionHitPosture: 10, IllusionOpen: 2.5 };
const COPIES = { Ranger_Copy: "Leaf_Ranger", Ranger_Copy_Arrow: "Ranger_Arrow", Ranger_Copy_Diag: "Ranger_Diag" };
// The laser return (tools/ranger/laser_return.js): a deflected laser sends a bolt back at him that knocks him down. LaserShotSpeed: the bolt's px/s.
const LASER = "Laser return: a deflected laser (the ground beam or the perch's) sends a bolt of green light from the player's blade at him, and it knocks him down when it lands. Source: tools/ranger/laser_return.js.";
NUMBERS.LaserShotSpeed = 2400;
const PERCH_OLD = "Sniper perch: the laser was deflected. He is knocked off the branch: he can be hit again, takes PerchPostureDamage posture, and falls toward the middle.";
const PERCH_NOW = "Sniper perch: a deflected laser is handled by the laser return script at the end of this sheet (tools/ranger/laser_return.js): a bolt flies back at him, and when it lands he is knocked off the branch (PerchFall), can be hit again and takes PerchPostureDamage posture.";
const BEAM = "Beam: the crouch and the growing green star on frames 3 to 9 are the tell.";

const file = "layouts/leaf_ranger_fight.json", scene = L.readJson(file);
const find = n => { const o = scene.objects.find(x => x.name === n); if (!o) throw new Error(file + ": no object " + n); return o; };
const ranger = find("Leaf_Ranger");
for (const v of L.variables(NUMBERS)) if (!ranger.variables.some(x => x.name === v.name)) ranger.variables.push(v);
for (const [name, from] of Object.entries(COPIES)) {
  const o = JSON.parse(JSON.stringify(find(from)));
  o.name = name; o.persistentUuid = L.uuid(); o.variables = []; o.behaviors = []; o.effects = [];
  const at = scene.objects.findIndex(x => x.name === name);
  if (at < 0) scene.objects.push(o); else scene.objects[at] = o;
}
L.addToFolder(scene.objectsFolderStructure, "Illusion", Object.keys(COPIES));
L.writeJson(file, scene);

const sheetFile = "externalEvents/leaf_ranger_boss.json", sheet = L.readJson(sheetFile);
for (let i = sheet.events.length - 1; i >= 0; i--) {
  const e = sheet.events[i];
  if (e.type === "BuiltinCommonInstructions::Comment" && [SCRIPT, KEY, LASER].includes(e.comment)) sheet.events.splice(i, 2);
}
// The laser return takes over the perch's own deflect event (it knocked him off at once; now the bolt does, when it lands) ...
{
  const i = sheet.events.findIndex(e => e.type === "BuiltinCommonInstructions::Comment" && e.comment === PERCH_OLD);
  if (i >= 0) sheet.events.splice(i, 2, L.comment(PERCH_NOW));
}
// ... and the ground beam's hitbox says it is the laser (Kind "laser"), and DeflectBlocked is cleared as it fires (as the perch's laser does), so a deflect of it is told apart.
{
  const i = sheet.events.findIndex(e => e.type === "BuiltinCommonInstructions::Comment" && e.comment.startsWith(BEAM));
  if (i < 0) throw new Error(sheetFile + ": no Beam event (" + BEAM + ")");
  const c = sheet.events[i], ev = sheet.events[i + 1], has = (type, p0, p1) => ev.actions.some(a => a.type.value === type && a.parameters[0] === p0 && a.parameters[1] === p1);
  if (!has("SetBooleanObjectVariable", "Player", "DeflectBlocked")) ev.actions.unshift(L.act("SetBooleanObjectVariable", ["Player", "DeflectBlocked", "False", ""]));
  if (!has("SetStringObjectVariable", "Ranger_Hitbox", "Kind")) {
    const at = ev.actions.findIndex(a => a.type.value === "SetNumberObjectVariable" && a.parameters[0] === "Ranger_Hitbox" && a.parameters[1] === "Life");
    if (at < 0) throw new Error(sheetFile + ": the Beam event sets no Ranger_Hitbox Life");
    ev.actions.splice(at + 1, 0, L.act("SetStringObjectVariable", ["Ranger_Hitbox", "Kind", "=", "\"laser\""]));
  }
  const note = " Its hitbox is Kind \"laser\" and DeflectBlocked is cleared first: a deflect sends a bolt back that knocks him down (tools/ranger/laser_return.js).";
  if (!c.comment.includes(note)) c.comment += note;
}
const code = fs.readFileSync(path.join(__dirname, "illusion.js"), "utf8").replace(/\r\n/g, "\n").split("\n").filter(l => !/^\/\//.test(l)).join("\n");
const pressed = name => L.cond("KeyFromTextJustPressed", ["", "\"" + name + "\""]);
// The laser return goes just before the illusion's blocks (the illusion's script stays the very last event).
const laser = fs.readFileSync(path.join(__dirname, "laser_return.js"), "utf8").replace(/\r\n/g, "\n").split("\n").filter(l => !/^\/\//.test(l)).join("\n");
sheet.events.push(L.comment(LASER), L.jsEvent("// Generated by tools/ranger/build.js from tools/ranger/laser_return.js. Edit that and rebuild.\n" + laser));
sheet.events.push(
  L.comment(KEY), L.standard([{ type: { value: "BuiltinCommonInstructions::Or" }, parameters: [], subInstructions: [pressed("Multiply"), pressed("NumpadMultiply")] }],
    [L.act("SetNumberObjectVariable", ["Leaf_Ranger", "IllusionNow", "=", "1"])], []),
  L.comment(SCRIPT), L.jsEvent("// Generated by tools/ranger/build.js from tools/ranger/illusion.js. Edit that and rebuild.\n" + code));
L.writeJson(sheetFile, sheet);
console.log("Illusion written (script, copies, debug key Numpad *); laser return written.");
