// Lays out the Necromancer's graveyard arena in Boss_Necromancer (safe to run again; close GDevelop first):
//   1. draws the art (tools/fx/necro_graveyard.js) and registers it in Soul Rush.json;
//   2. replaces the old scattered graveyard props with the new layers: sky, clouds, the far hills, the haunted church (its windows glow),
//      the graveyard behind the fight (mid), the open graves the skeletons climb out of, the ritual dais in the middle with its
//      pentagram and braziers, the floor with its glowing cracks; the pack's moon, its halo and the fog stay;
//   3. points the ambience script (the ARENA line in the scene), the Phase colours script (his sheet) and the mercy's farewell
//      (tools/mercy/mercy.js) at the new pieces: Grave_* take the arena tint, Grave_Glow_* his spells' colour.
// Usage: node tools/fx/necro_graveyard_install.js
const fs = require("fs");
const path = require("path");
const L = require("../bosses/lib.js");
const art = require("./necro_graveyard.js");

const LAYOUT = "layouts/boss_necromancer.json", SHEET = "externalEvents/necromancer_boss.json", PROJECT = "Soul Rush.json", MERCY = "tools/mercy/mercy.js";
const S = 3;                                                                                  // the art is drawn at 1x
const F = art.files;
// Where the pieces go (screen px, top left) and in what order (z, Background layer).
const GRAVES = [170, 380, 900, 1110];                                                        // the open graves' middles (the skeletons rise here)
const DAIS_X = 640 - art.DAIS.w * S / 2, DAIS_Y = 570, MID_Y = 657 - art.BASE * S;
const PIECES = [
  // name, frames, frame time, z, [[x, y], ...]
  ["Grave_Sky", [F.sky], 0, 101, [[0, 0]]],
  ["Grave_Moon_Glow", [F.moonHalo], 0, 102, [[936 - 70 * S, 198 - 70 * S]]],
  ["Grave_Moon", [F.moon], 0, 103, [[936 - 42 * S, 198 - 42 * S]]],
  ["Grave_Clouds", [F.clouds], 0, 104, [[0, 0]]],
  ["Grave_Far", [F.far], 0, 105, [[0, 300]]],
  ["Grave_Fog_Back", null, 0, 108, null],
  ["Grave_Mid", [F.mid], 0, 109, [[0, MID_Y]]],
  ["Grave_Glow_Flame", F.flame, 0.09, 110, art.TORCHES.map(([x, y]) => [x * S - 15, MID_Y + y * S - 45]).concat(art.BRAZIERS.map(([x, y]) => [DAIS_X + x * S - 15, DAIS_Y + y * S - 45]))],
  ["Grave_Fog_Front", null, 0, 117, null],
  ["Grave_Ground", [F.ground], 0, 1001, [[-32, 642]]],
  ["Grave_Glow_Ground", [F.groundGlow], 0, 1002, [[-32, 642]]],
  ["Grave_Open", [F.graveOpen], 0, 1003, GRAVES.map(x => [x - art.GRAVE.w * S / 2, 657 - art.GRAVE.floor * S])],
  ["Grave_Glow_Grave", F.graveGlow, 0.1, 1004, GRAVES.map(x => [x - art.GRAVE.w * S / 2, 657 - art.GRAVE.floor * S + art.GRAVE.lip * S - (60 - (art.GRAVE.h - art.GRAVE.lip)) * S])],
  ["Grave_Dais", [F.dais], 0, 1005, [[DAIS_X, DAIS_Y]]],
  ["Grave_Glow_Dais", [F.daisGlow], 0, 1006, [[DAIS_X, DAIS_Y]]]
];
// The brazier flames on the dais sit in front of it.
const FLAME_FRONT = 1007;
// Old props this replaces (objects and their instances go).
const OLD = ["Grave_Mountains", "Grave_Arch_Wall", "Grave_Pillar", "Grave_Tree", "Grave_Tree_B", "Grave_Fence", "Grave_Angel", "Grave_Obelisk", "Grave_Tombstone",
  "Grave_Knight", "Grave_Lamp", "Grave_Round", "Grave_Cross", "Grave_Plaque", "Grave_Small", "Grave_Mound",
  "Grave_Church", "Grave_Glow_Church"];                                                     // the church (2026-12-07: the hills of graves took its place)
// Art files this no longer uses: unregistered and deleted.
const GONE = ["church.png", "church_glow.png"].map(f => "assets/Enemies/Necromancer/arena/" + f);
const ALL = PIECES.map(p => p[0]).concat(["Grave_Crow"]);
const GLOWS = ALL.filter(n => n.startsWith("Grave_Glow_")), TINTED = ALL.filter(n => !n.startsWith("Grave_Glow_"));

// ---- The scene ----------------------------------------------------------------------------------------------------------------
const scene = L.readJson(LAYOUT);
const size = (f, s) => L.pngSize(f).map(v => v * (s || S));
scene.objects = scene.objects.filter(o => !OLD.includes(o.name));
scene.instances = scene.instances.filter(i => !OLD.includes(i.name));
const prune = f => { if (f.children) { f.children = f.children.filter(ch => !OLD.includes(ch.objectName)); f.children.forEach(prune); } };
if (scene.objectsFolderStructure) prune(scene.objectsFolderStructure);
for (const [name, frames, dt, z, at, scale] of PIECES) {
  if (!frames) { for (const i of scene.instances) if (i.name === name) i.zOrder = z; continue; }    // a piece that stays: only its place in the order
  const anim = L.animation("", frames.map(image => ({ image, origin: [0, 0] })), dt || 0.08, frames.length > 1);
  const old = scene.objects.find(o => o.name === name);
  if (old) { old.animations = [anim]; old.adaptCollisionMaskAutomatically = false; }
  else scene.objects.push(L.spriteObject(name, {}, [anim]));
  // its instances: put back where the layout says (an instance's id is kept when one is already at that place)
  const before = scene.instances.filter(i => i.name === name);
  scene.instances = scene.instances.filter(i => i.name !== name);
  const [w, h] = size(frames[0], scale);
  at.forEach(([x, y], k) => {
    const inst = L.instance(name, Math.round(x), Math.round(y), w, h, name === "Grave_Glow_Flame" && k >= art.TORCHES.length ? FLAME_FRONT : z, "Background");
    if (before[k]) inst.persistentUuid = before[k].persistentUuid;
    scene.instances.push(inst);
  });
}
// Crows in the two dead trees (the torii crow of the hub's pack, at the arena's 3x): perches are found on the tops of the branches in
// mid.png, at least 12 px apart (1x), alternating between the trees. Wave 1 (every other one) sits there from the start; wave 2 is hidden
// until the Rekindle, then flies in (its appear animation), so the trees are full in phase 2. tools/fx/necro_crows.js runs them.
{
  const png = require("../bosses/png.js"), m = png.decode(path.join(L.ROOT, F.mid));
  const A = (x, y) => x < 0 || y < 0 || x >= m.w || y >= m.h ? 0 : m.data[(y * m.w + x) * 4 + 3];
  const BARKS = [[62, 60, 64], [44, 42, 46], [30, 29, 33]];
  const isBark = (x, y) => A(x, y) > 0 && BARKS.some(b => b.every((v, i) => Math.abs(v - m.data[(y * m.w + x) * 4 + i]) < 3));
  const top = (x, y) => isBark(x, y) && !isBark(x, y - 1) && !A(x, y - 2) && !A(x, y - 3);
  const left = [], right = [];
  for (let y = 12; y < 104; y++) for (let x = 2; x < m.w - 2; x++) if (top(x, y) && top(x - 1, y) && top(x + 1, y)) (x < 125 ? left : x > 300 ? right : []).push([x, y - 1]);
  const pick = list => { const out = []; for (const p of list.sort((a, b) => a[1] - b[1] || a[0] - b[0])) if (out.every(q => Math.hypot(q[0] - p[0], q[1] - p[1]) >= 12)) out.push(p); return out.slice(0, 8); };
  const L1 = pick(left), R1 = pick(right), perches = [];
  for (let k = 0; k < Math.max(L1.length, R1.length); k++) { if (L1[k]) perches.push([...L1[k], "right", k % 2 ? 2 : 1]); if (R1[k]) perches.push([...R1[k], "left", k % 2 ? 1 : 2]); }   // each tree: every other crow is wave 2
  const CROW = "assets/Enemies/Necromancer/arena/crow/", seq = (a, n, keep) => Array.from({ length: n }, (_, k) => CROW + a + "_" + String(k).padStart(2, "0") + ".png").filter((_, k) => !keep || keep(k));
  const idleOnly = k => k < 14 || k >= 24;                                                     // the hub's cut: frames 14-23 are the caw
  const anims = [
    L.animation("idle_right", seq("idle_right", 48, idleOnly).map(image => ({ image, origin: [7, 12] })), 0.1, true),
    L.animation("idle_left", seq("idle_left", 48, idleOnly).map(image => ({ image, origin: [8, 12] })), 0.1, true),
    L.animation("appear_right", seq("appear_right", 16).map(image => ({ image, origin: [8, 37] })), 0.07, false),
    L.animation("appear_left", seq("appear_left", 16).map(image => ({ image, origin: [31, 37] })), 0.07, false)
  ];
  const old = scene.objects.find(o => o.name === "Grave_Crow");
  if (old) old.animations = anims; else scene.objects.push(L.spriteObject("Grave_Crow", {}, anims));
  const crow = scene.objects.find(o => o.name === "Grave_Crow");
  const keepVarIds = (fresh, old) => fresh.map(v => { const o = (old || []).find(x => x.name === v.name); if (o) v.persistentUuid = o.persistentUuid; return v; });
  crow.variables = keepVarIds(L.variables({ Wave: 1, Face: "right" }), crow.variables);
  const before = scene.instances.filter(i => i.name === "Grave_Crow");
  scene.instances = scene.instances.filter(i => i.name !== "Grave_Crow");
  perches.forEach(([x, y, face, wave], k) => {
    const inst = L.instance("Grave_Crow", x * S, MID_Y + y * S, 16 * S, 14 * S, 1009, "Background");
    inst.customSize = false; inst.width = 0; inst.height = 0;                                        // its own size; the script scales it 3x
    inst.initialVariables = keepVarIds(L.variables({ Wave: wave, Face: face }), before[k] && before[k].initialVariables);
    if (before[k]) inst.persistentUuid = before[k].persistentUuid;
    scene.instances.push(inst);
  });
  module.exports.CROWS = perches.length;
}
if (scene.objectsFolderStructure) L.addToFolder(scene.objectsFolderStructure, "Arena Gothic Graveyard", ALL);
// The ambience script's ARENA line: which pieces breathe, drift or flicker, and the list of pieces (F3's debug view hides their boxes).
const AMB = { items: [
  { name: "Grave_Moon_Glow", alpha: 0.8, anim: { type: "pulse", min: 0.55, max: 1, period: 7 } },
  { name: "Grave_Moon", alpha: 0.9, anim: { type: "pulse", min: 0.75, max: 0.95, period: 7 } },
  { name: "Grave_Fog_Back", alpha: 0.12, anim: { type: "drift", speed: 9 } },
  { name: "Grave_Glow_Ground", alpha: 0.8, anim: { type: "pulse", min: 0.45, max: 0.9, period: 3.5 } },
  { name: "Grave_Glow_Dais", anim: { type: "pulse", min: 0.6, max: 1, period: 3 } },
  { name: "Grave_Glow_Grave", alpha: 0.85 },
  { name: "Grave_Fog_Front", alpha: 0.14, anim: { type: "drift", speed: -12 } }
] };
let replaced = 0;
for (const e of scene.events) {
  if (e.type !== "BuiltinCommonInstructions::JsCode") continue;
  const lines = Array.isArray(e.inlineCode) ? e.inlineCode : String(e.inlineCode).split("\n");
  const k = lines.findIndex(l => l.startsWith("const ARENA = {"));
  if (k < 0) continue;
  const arena = JSON.parse(lines[k].slice("const ARENA = ".length).replace(/;\s*$/, ""));
  arena.items = AMB.items; arena.pieces = ALL;
  lines[k] = "const ARENA = " + JSON.stringify(arena) + ";";
  const head = lines.findIndex(l => l.startsWith("// Gothic Graveyard ambience."));
  if (head >= 0) lines[head] = "// Gothic Graveyard ambience. First generated by tools/arenas/build.js (Template_Graveyard); this scene's arena is now laid out by tools/fx/necro_graveyard_install.js (art: tools/fx/necro_graveyard.js), which writes the ARENA line here.";
  e.inlineCode = Array.isArray(e.inlineCode) ? lines : lines.join("\n"); replaced++;
}
if (replaced !== 1) throw new Error("necro_graveyard_install: the ambience script's ARENA line is not in " + LAYOUT);
L.writeJson(LAYOUT, scene);

// ---- Resources ----------------------------------------------------------------------------------------------------------------
const proj = L.readJson(PROJECT);
L.registerImages(proj, PIECES.filter(p => p[1]).flatMap(p => p[1]).concat(F.crows));
proj.resources.resources = proj.resources.resources.filter(r => !GONE.includes(r.name));
for (const f of GONE) if (fs.existsSync(path.join(L.ROOT, f))) fs.unlinkSync(path.join(L.ROOT, f));
L.writeJson(PROJECT, proj);

// ---- The tints: his Phase colours script and the mercy's farewell -----------------------------------------------------------------
const list = names => "[" + names.map(n => JSON.stringify(n)).join(", ") + "]";
const sheet = L.readJson(SHEET);
let tinted = 0;
const walk = evs => { for (const e of evs) {
  if (e.type === "BuiltinCommonInstructions::JsCode") {
    let code = Array.isArray(e.inlineCode) ? e.inlineCode.join("\n") : String(e.inlineCode);
    if (code.includes("// Phase colours.")) {
      const re = /  for \(const name of \[[^\]]*\]\) for \(const o of runtimeScene\.getObjects\(name\)\) o\.setColor\(arena\);(\n  \/\/ The arena's own lights[^\n]*)?(\n  for \(const name of \[[^\]]*\]\) for \(const o of runtimeScene\.getObjects\(name\)\) o\.setColor\((fxs|str\(lerp\(GLOW_P1, GLOW_P2\)\))\);)?/;
      if (!re.test(code)) throw new Error("necro_graveyard_install: the Phase colours script's list of arena pieces is not where it was");
      code = code.replace(re, "  for (const name of " + list(TINTED) + ") for (const o of runtimeScene.getObjects(name)) o.setColor(arena);\n  for (const name of " + list(GLOWS) + ") for (const o of runtimeScene.getObjects(name)) o.setColor(fxs);");
      code = code.replace(/const GLOW_P1 = [^\n]*\n/, "");                                   // (a colour of their own for the arena's lights: tried and dropped)
      // The warning sigils (the rings on the ground before the rain falls or a pillar erupts): a MUCH darker shade of his colour than
      // everything else, so they stand out from the glowing arena. His other spells keep the bright phase colour. (This also undoes an
      // earlier try that darkened all his spells, SPELL_P1.)
      code = code.replace(/\nconst SPELL_P1 = [^\n]*/, "");
      code = code.replace(/and (the spell effects \(sigils, pillars, the nova\) by FX_P1 -> FX_P2 too\.|his spells \(sigils, pillars, the nova, bolts and skulls on their way\) by SPELL_P1 -> SPELL_P2: a much darker shade, so they stand out\.)/,
        "and the spell effects (pillars, the nova) by FX_P1 -> FX_P2 too; the warning sigils by a much darker shade of it (SIGIL_DARK).");
      if (!/\/\/ New effects appear all the time/.test(code)) throw new Error("necro_graveyard_install: the Phase colours script's spell tint is not where it was");
      code = code.replace(/\/\/ New effects appear all the time[\s\S]*$/, [
        "// New effects appear all the time, so they are tinted every frame. The warning sigils (the rings before the rain falls or a pillar",
        "// erupts) are much darker than his other spells, so they stand out from the glowing arena (tools/fx/necro_graveyard_install.js).",
        "for (const name of [\"Necro_Pillar\", \"Necro_Nova\"]) for (const o of runtimeScene.getObjects(name)) o.setColor(fxs);",
        "const SIGIL_DARK = 0.5;   // the sigils: his phase colour this bright (much lower and they vanish on the dark floor)",
        "for (const o of runtimeScene.getObjects(\"Necro_Sigil\")) o.setColor(str(fx.map(v => Math.round(v * SIGIL_DARK))));"].join("\n"));
      e.inlineCode = Array.isArray(e.inlineCode) ? code.split("\n") : code; tinted++;
    }
  }
  if (e.events) walk(e.events);
} };
walk(sheet.events);
if (tinted !== 1) throw new Error("necro_graveyard_install: no Phase colours script in " + SHEET);
L.writeJson(SHEET, sheet);
const mercyFile = path.join(L.ROOT, MERCY);
let mercy = fs.readFileSync(mercyFile, "utf8");
const mre = /const ARENA = \[[^\]]*"Grave_Sky"[^\]]*\];( *\/\/ tools\/fx\/necro_graveyard_install.js keeps this list)*/;
if (!mre.test(mercy)) throw new Error("necro_graveyard_install: the necromancer farewell's ARENA list is not in " + MERCY);
mercy = mercy.replace(mre, "const ARENA = " + list(ALL) + ";   // tools/fx/necro_graveyard_install.js keeps this list");
fs.writeFileSync(mercyFile, mercy);
console.log("necro_graveyard_install: " + ALL.length + " arena pieces in Boss_Necromancer (" + OLD.length + " old props gone), graves at x " + GRAVES.join(", "));
module.exports = { GRAVES };
