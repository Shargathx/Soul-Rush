// Puts the Necromancer's powers into the project (see powers.js here for what they do). Close GDevelop first. Safe to run again.
// Run it AFTER the generator order of docs/design-brand-mercy.md (it needs the powers script of tools/powers/build.js in Combat_Shared), then
// node tools/hub/build.js so the hub's altar knows the two new powers. Usage: node tools/necro_powers/build.js
//   1. The Player's variables (RaiseFire, RaiseCost, RaiseFloor, RaiseTime, RaiseDamageMult, WardTime); values changed in GDevelop are kept.
//   2. The global object Player_Skeleton: the violet-eyed skeleton frames of tools/fx/necro_skeleton.js (Rise, Walk, Windup, Swing, Crumble), feet at its origin.
//   3. The registry (tools/powers/powers.js): raise_dead { kill: Boss_Necromancer }, spirit_ward { spare: Boss_Necromancer }.
//   4. The hook in tools/powers/runtime.js (one line after its POWER table: runtimeScene.__extraPowers), then the script event of powers.js just before
//      the powers script in Combat_Shared, and Raise dead's hit at the end of Combat_Shared (Player.RaiseFire: HP only, never posture, never a kneeling boss).
const fs = require("fs");
const path = require("path");
const L = require("../bosses/lib.js");
const ROOT = path.join(__dirname, "..", "..");

const VARS = { RaiseFire: 0, RaiseCost: 0.1, RaiseFloor: 0.2, RaiseTime: 8, RaiseDamageMult: 0.5, WardTime: 8 };
const DIR = "assets/Enemies/Necromancer/skeleton/";
const ANIMS = { Rise: 0.1, Walk: 0.11, Windup: 0.12, Swing: 0.07, Crumble: 0.08 };

// 1 and 2: the project.
const project = L.readJson("Soul Rush.json");
const player = project.objects.find(o => o.name === "Player");
for (const v of L.variables(VARS)) if (!player.variables.some(x => x.name === v.name)) player.variables.push(v);
const files = fs.readdirSync(path.join(ROOT, DIR)).filter(f => f.endsWith(".png"));
const anims = Object.keys(ANIMS).map(a => {
  const pre = a.toLowerCase() + "_ally_";
  const frames = files.filter(f => f.startsWith(pre)).sort();
  if (!frames.length) throw new Error("no " + pre + "* frames: run node tools/fx/necro_skeleton.js first");
  return L.animation(a, frames.map(f => ({ image: DIR + f, origin: [22, 42] })), ANIMS[a], a === "Walk");
});
const old = project.objects.find(o => o.name === "Player_Skeleton");
const obj = L.spriteObject("Player_Skeleton", {}, anims);
if (old) { obj.persistentUuid = old.persistentUuid; project.objects[project.objects.indexOf(old)] = obj; }
else {
  project.objects.splice(project.objects.findIndex(o => o.name === "Player_Decoy") + 1 || project.objects.length, 0, obj);
  const folder = (project.objectsFolderStructure.children || []).find(f => f.folderName === "Player");
  (folder ? folder.children : project.objectsFolderStructure.children).push({ objectName: "Player_Skeleton" });
}
const sample = project.resources.resources.find(r => r.kind === "image");
for (const a of anims) for (const s of a.directions[0].sprites) if (!project.resources.resources.some(r => r.name === s.image)) {
  const r = JSON.parse(JSON.stringify(sample)); r.name = s.image; r.file = s.image; project.resources.resources.push(r);
}
L.writeJson("Soul Rush.json", project);

// 3. The registry.
const REG = path.join(ROOT, "tools/powers/powers.js");
let reg = fs.readFileSync(REG, "utf8");
if (!reg.includes('id: "raise_dead"')) {
  const anchor = reg.match(/\n  \{ id: "flame_attack"[^\n]*\n/);
  if (!anchor) throw new Error("tools/powers/powers.js: the flame_attack line is not where it was");
  reg = reg.replace(anchor[0], anchor[0] +
    '  { id: "raise_dead", name: "Raise dead", kind: "active", source: { kill: "Boss_Necromancer" }, built: true },      // tools/necro_powers\n' +
    '  { id: "spirit_ward", name: "Spirit ward", kind: "active", source: { spare: "Boss_Necromancer" }, built: true },\n');
  fs.writeFileSync(REG, reg);
}

// 4. The hook, the script and the hit.
const RT = path.join(ROOT, "tools/powers/runtime.js");
let rt = fs.readFileSync(RT, "utf8");
const HOOK = "  for (const add of runtimeScene.__extraPowers || []) add({ POWER: POWER, st: st, pv: pv, pn: pn, pb: pb, player: player, dt: dt });   // More powers from other scripts (the Necromancer's: tools/necro_powers).\n";
if (!rt.includes("runtimeScene.__extraPowers")) {
  const at = rt.indexOf("\n  if (input.wasKeyJustPressed(runtimeScene, \"x\")) {");
  if (at < 0) throw new Error("tools/powers/runtime.js: the debug X line after the POWER table is not where it was");
  rt = rt.slice(0, at + 1) + HOOK + rt.slice(at + 1);
  fs.writeFileSync(RT, rt);
  console.log("necro_powers: the hook is in tools/powers/runtime.js; run node tools/powers/build.js (and the rest of the generator order), then this again");
}
const cs = L.readJson("externalEvents/combat_shared.json"), ce = cs.events;
const isComment = (e, start) => e.type === "BuiltinCommonInstructions::Comment" && String(e.comment).startsWith(start);
const MARK = "Necromancer powers:";
for (let i = ce.length - 1; i >= 0; i--) if (isComment(ce[i], MARK)) ce.splice(i, 2);
const runtimeAt = ce.findIndex(e => e.type === "BuiltinCommonInstructions::JsCode" && String((e.inlineCode || [])[0]).startsWith("// Powers in a fight"));
if (runtimeAt < 0) throw new Error("the powers script is not in Combat_Shared: run node tools/powers/build.js first");
const powersCode = fs.readFileSync(path.join(__dirname, "powers.js"), "utf8").replace(/\r\n/g, "\n").split("\n").filter(l => !/^\/\//.test(l)).join("\n");
const before = runtimeAt > 0 && ce[runtimeAt - 1].type === "BuiltinCommonInstructions::Comment" ? runtimeAt - 1 : runtimeAt;   // above the powers script's own comment: its build finds it by that
ce.splice(before, 0, L.comment(MARK + " Raise dead and Spirit ward, added to the powers script's table through its hook. Source: tools/necro_powers/powers.js (tools/necro_powers/build.js)."),
  L.jsEvent("// Generated by tools/necro_powers/build.js from tools/necro_powers/powers.js. Edit that and rerun it.\n" + powersCode));
const set = (o, n, op, v) => L.act("SetNumberObjectVariable", [o, n, op, v]);
const flagged = n => L.cond("NumberObjectVariable", ["Player", n, "=", "1"]);
ce.push(
  L.comment(MARK + " Raise dead, the hit: the player's skeleton cut a boss that can be hurt and is not on its knees (Player.RaiseFire): RaiseDamageMult times AttackDamage of HP, never posture, with a hit sound."),
  L.standard([flagged("RaiseFire"), L.cond("BooleanObjectVariable", ["Enemy", "Invulnerable", "False", ""]), L.cond("BooleanObjectVariable", ["Enemy", "IsPostureBroken", "False", ""])], [
    set("Enemy", "Health", "-", "Player.Variable(AttackDamage) * Player.Variable(RaiseDamageMult)"),
    L.act("PlaySound", ["", "assets/Sfx/hits/hit_1.mp3", "", "70", ""])], []),
  L.comment(MARK + " Raise dead: clear the request."),
  L.standard([flagged("RaiseFire")], [set("Player", "RaiseFire", "=", "0")], []));
L.writeJson("externalEvents/combat_shared.json", cs);
console.log("necro_powers: Player_Skeleton (" + anims.length + " animations), the registry, the script before the powers script and Raise dead's hit in Combat_Shared");
