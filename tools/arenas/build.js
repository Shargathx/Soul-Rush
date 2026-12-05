// Applies the arenas from arenas.js to the project. Close GDevelop first.
// - Leaf_Ranger_Fight gets the Deep Forest backdrop permanently.
// - Each arena also becomes a fight-ready template scene: Template_<Id>, a copy of the Leaf Ranger
//   fight without the boss (player, HUD, floor, walls, shared combat and movement events).
// Usage: node tools/arenas/build.js [project folder]. Safe to run again after editing arenas.js.
// What the editor owns is kept: a template that exists keeps its own instances (floor, walls, player, HUD) and editor settings, and the
// arena's folder, objects and the scene list keep their places. Only the arena pieces and the events are rebuilt.
const fs = require("fs");
const path = require("path");
const L = require("../bosses/lib.js");
const ARENAS = require("./arenas.js");
const ambientSource = fs.readFileSync(path.join(__dirname, "ambient.js"), "utf8").replace(/\r\n/g, "\n").replace(/\nif \(typeof module[^\n]*\n?$/, "\n");
const root = process.argv[2] || path.join(__dirname, "..", "..");
const P = f => path.join(root, f);
const load = f => JSON.parse(fs.readFileSync(P(f), "utf8"));
const save = (f, d) => fs.writeFileSync(P(f), JSON.stringify(d, null, 2).replace(/\n/g, "\r\n") + "\r\n");
const uuid = L.uuid;
const pngSize = f => { const b = fs.readFileSync(P(f)); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
const comment = L.comment, c = L.act;
const FLOOR_Z = 1000;
const ARENA_PREFIX = /^(Forest|Ruins|Cliffs|Grave)_/; // Cliffs stays here so its old objects get cleaned up.
const OUR_COMMENT = /^(Arena test:|Arena:|Template:|Scene start: hide the red Invisible_Wall)/;
const FLOOR_NOTE = "Scene start: hide the red Invisible_Wall colliders. The Samurai sheet does this in his scenes, but this scene does not include it.";
const mangle = name => name.replace(/[^A-Za-z0-9]/g, ch => "_" + ch.charCodeAt(0));
const freshUuids = node => { if (Array.isArray(node)) node.forEach(freshUuids); else if (node && typeof node === "object") for (const k of Object.keys(node)) { if (k === "persistentUuid") node[k] = uuid(); else freshUuids(node[k]); } };
const pruneFolders = (folder, keep) => { folder.children = (folder.children || []).filter(ch => {
  if (ch.objectName !== undefined) return keep(ch.objectName);
  pruneFolders(ch, keep); return ch.children.length > 0; }); };

// Removes everything a previous run of this script added (all arenas, any version). Returns where its objects and folder were, so the new ones go back there.
function cleanScene(d) {
  const at = { object: d.objects.findIndex(o => ARENA_PREFIX.test(o.name)), folder: d.objectsFolderStructure.children.findIndex(ch => /^Arena /.test(ch.folderName || "")) };
  d.objects = d.objects.filter(o => !ARENA_PREFIX.test(o.name));
  d.instances = d.instances.filter(i => !ARENA_PREFIX.test(i.name));
  d.objectsGroups = d.objectsGroups.filter(g => !g.name.startsWith("Arena_"));
  for (let k = d.events.length - 1; k >= 0; k--) {
    const e = d.events[k];
    if (e.comment && OUR_COMMENT.test(e.comment)) d.events.splice(k, 2);
  }
  pruneFolders(d.objectsFolderStructure, n => !ARENA_PREFIX.test(n));
  return at;
}

// Adds one arena: its objects (in a folder), instances behind the floor, and its ambience event. `at` (from cleanScene): where the objects and folder were.
function addArena(d, arena, insertAt, at) {
  const folder = { folderName: "Arena " + arena.name, children: [] }, objects = [];
  let z = 100;
  for (const it of arena.items) {
    const [w, h] = pngSize(it.img);
    const sx = it.sx || it.scale || 1, sy = it.sy || it.scale || 1;
    objects.push({
      adaptCollisionMaskAutomatically: true, assetStoreId: "", name: it.name, persistentUuid: uuid(), type: "Sprite", updateIfNotVisible: false,
      variables: [], effects: [], behaviors: [],
      animations: [{ name: "", useMultipleDirections: false, directions: [{ looping: false, timeBetweenFrames: 0.08, sprites: [{
        hasCustomCollisionMask: false, image: it.img, points: [], originPoint: { name: "origine", x: 0, y: 0 },
        centerPoint: { automatic: true, name: "centre", x: 0, y: 0 }, customCollisionMask: [] }] }] }]
    });
    folder.children.push({ objectName: it.name });
    z++;
    for (const [x, y] of it.at) d.instances.push({
      angle: 0, customSize: true, depth: 1, height: Math.round(h * sy), layer: "Background", name: it.name,   // (no keepRatio: GDevelop leaves false out)
      persistentUuid: uuid(), width: Math.round(w * sx), x, y, zOrder: z, numberProperties: [], stringProperties: [], initialVariables: []
    });
  }
  const place = (list, i, items) => list.splice(i >= 0 && i <= list.length ? i : list.length, 0, ...items);
  place(d.objects, at ? at.object : -1, objects);
  place(d.objectsFolderStructure.children, at ? at.folder : -1, [folder]);
  for (const i of d.instances) if (i.name === "Ground_Stuff") i.zOrder = FLOOR_Z;
  const spec = { id: arena.id, name: arena.name, ambient: arena.ambient,
    items: arena.items.filter(it => it.anim || it.alpha !== undefined).map(it => ({ name: it.name, alpha: it.alpha, anim: it.anim })),
    pieces: arena.items.map(it => it.name) };
  const js = [
    "// " + arena.name + " ambience. Generated by tools/arenas/build.js from tools/arenas/arenas.js: edit there and rebuild.",
    "const ARENA = " + JSON.stringify(spec) + ";",
    ...ambientSource.split("\n"),
    "if (!runtimeScene.__arena) runtimeScene.__arena = {};",
    "arenaAmbience({",
    "  dt: runtimeScene.getElapsedTime() / 1000,",
    "  getObjects: function (name) { return runtimeScene.getObjects(name); },",
    "  pixiLayer: runtimeScene.getLayer(\"Background\").getRenderer().getRendererObject(),",
    "  renderer: runtimeScene.getGame().getRenderer().getPIXIRenderer()",
    "}, ARENA, runtimeScene.__arena);",
    "// Debug view (F3 and the like): the backdrop pieces report an empty bounding box while it is on,",
    "// so GDevelop does not cover the screen in their blue boxes. Drawing still uses the real box (getVisibilityAABB),",
    "// and the pieces have no collisions, so nothing else changes.",
    "const debugOn = !!runtimeScene._debugDrawEnabled;",
    "if (runtimeScene.__arena.debugSkip !== debugOn) {",
    "  runtimeScene.__arena.debugSkip = debugOn;",
    "  const nowhere = { min: [-100000, -100000], max: [-100000, -100000] };",
    "  for (const name of ARENA.pieces) for (const o of runtimeScene.getObjects(name)) {",
    "    if (debugOn) {",
    "      const realAABB = Object.getPrototypeOf(o).getAABB;",
    "      o.getVisibilityAABB = function () { return realAABB.call(o); };",
    "      o.getAABB = function () { return nowhere; };",
    "    } else { delete o.getAABB; delete o.getVisibilityAABB; }",
    "  }",
    "}"
  ];
  const moving = { Forest: "light shafts and fireflies", Ruins: "moon glow, drifting clouds and fog, fireflies", Graveyard: "lamp flicker, moon glow, low fog, fireflies" }[arena.id] || "moving parts";
  d.events.splice(insertAt, 0,
    comment(FLOOR_NOTE),
    { type: "BuiltinCommonInstructions::Standard", conditions: [c("SceneJustBegins", [""])], actions: [c("Hide", ["Invisible_Wall"])] },
    comment("Arena: " + arena.name + " ambience (" + moving + "). Its objects are in the \"Arena " + arena.name + "\" folder, on the Background layer behind the floor."),
    { type: "BuiltinCommonInstructions::JsCode", inlineCode: js, parameterObjects: "", useStrict: true, eventsSheetExpanded: false });
}

// Keeps the IDs (persistentUuid) of anything that did not change since the last build,
// so a rebuild only shows real changes in git.
const signature = node => JSON.stringify(node, (k, v) => (k === "persistentUuid" ? undefined : v));
function keepUuids(fresh, old) {
  if (!old) return;
  const pool = new Map();
  const collect = n => { if (Array.isArray(n)) n.forEach(collect); else if (n && typeof n === "object") {
    if (n.persistentUuid) { const s = signature(n); if (!pool.has(s)) pool.set(s, []); pool.get(s).push(n.persistentUuid); }
    for (const k of Object.keys(n)) collect(n[k]); } };
  collect(old);
  const reuse = n => { if (Array.isArray(n)) n.forEach(reuse); else if (n && typeof n === "object") {
    if (n.persistentUuid) { const list = pool.get(signature(n)); if (list && list.length) n.persistentUuid = list.shift(); }
    for (const k of Object.keys(n)) reuse(n[k]); } };
  reuse(fresh);
}
const loadIfExists = f => (fs.existsSync(P(f)) ? load(f) : null);

const arena = id => ARENAS.find(a => a.id === id);
const p = load("Soul Rush.json");

// 1. Leaf_Ranger_Fight: Deep Forest for good. The old green background goes.
const LEAF = "layouts/leaf_ranger_fight.json";
const leaf = load(LEAF);
const leafBefore = JSON.parse(JSON.stringify(leaf));
const leafAt = cleanScene(leaf);
const oldBg = ["BG_1", "BG_2", "BG_3", "BG_4"];
leaf.objects = leaf.objects.filter(o => !oldBg.includes(o.name));
leaf.instances = leaf.instances.filter(i => !oldBg.includes(i.name));
pruneFolders(leaf.objectsFolderStructure, n => !oldBg.includes(n));
const bossLink = leaf.events.findIndex(e => e.type === "BuiltinCommonInstructions::Link" && e.target === "Leaf_Ranger_Boss");
const bossComment = bossLink - 1;
if (bossLink < 0) throw new Error("Leaf_Ranger_Boss link not found");

// 2. The template base: the Leaf Ranger fight without its boss or its music.
const base = JSON.parse(JSON.stringify(leaf));
const bossObjects = new Set(base.objects.filter(o => o.name === "Leaf_Ranger" || o.name.startsWith("Ranger_")).map(o => o.name));
base.objects = base.objects.filter(o => !bossObjects.has(o.name));
base.instances = base.instances.filter(i => !bossObjects.has(i.name));
for (const g of base.objectsGroups) g.objects = g.objects.filter(o => !bossObjects.has(o.name));
pruneFolders(base.objectsFolderStructure, n => !bossObjects.has(n));
// Any event that uses a boss object (his death and life holds, the thorn bush guard, ...) goes with him: the template has no such objects,
// and an event on a missing object is an invalid parameter in GDevelop. A comment right above a dropped event goes too. This is generic,
// so new Leaf Ranger events added to the fight scene later do not leak into the templates.
const bossRef = new RegExp("(^|[^A-Za-z0-9_])(" + [...bossObjects].join("|") + ")([^A-Za-z0-9_]|$)");
const usesBoss = e => e.type !== "BuiltinCommonInstructions::Comment" && e.type !== "BuiltinCommonInstructions::Link" && bossRef.test(JSON.stringify(e));
base.events = base.events.filter((e, k, all) => {
  const next = all[k + 1];
  if (usesBoss(e) || (e.type === "BuiltinCommonInstructions::Comment" && next && usesBoss(next))) return false;
  if (e.type === "BuiltinCommonInstructions::Link" && e.target === "Leaf_Ranger_Boss") return false;
  if (e.comment && next && next.type === "BuiltinCommonInstructions::Link" && next.target === "Leaf_Ranger_Boss") return false;
  // Leaf Ranger only: his music and the thorn bush guard (each a comment plus the event under it).
  const bossOnly = /^(Scene start: play this scene's own music|Leaf Ranger thorn bushes:)/;
  if (e.comment && bossOnly.test(e.comment)) return false;
  const prev = all[k - 1];
  if (prev && prev.comment && bossOnly.test(prev.comment)) return false;
  return true;
});

addArena(leaf, arena("Forest"), bossComment, leafAt);
keepUuids(leaf, leafBefore);
save(LEAF, leaf);

// 3. One template scene per arena.
const templates = [];
for (const a of ARENAS) {
  const name = "Template_" + a.id;
  const t = JSON.parse(JSON.stringify(base));
  freshUuids(t);
  t.name = name; t.mangledName = mangle(name); t.title = "";
  t.events.unshift(comment("Template: a fight-ready " + a.name + " arena with no boss. To make a new fight, duplicate this scene, add the boss objects, put them in the Enemy and EnemyHitbox groups, and link the boss's events sheet at the end."));
  const file = "layouts/" + name.toLowerCase() + ".json", old = loadIfExists(file);
  // The editor owns a template once it exists: its own instances (floor, walls, player, HUD) and editor settings stay; the arena pieces are rebuilt.
  if (old) { t.instances = old.instances.filter(i => !ARENA_PREFIX.test(i.name)); t.uiSettings = old.uiSettings; }
  addArena(t, a, t.events.length, old ? { object: old.objects.findIndex(o => ARENA_PREFIX.test(o.name)), folder: old.objectsFolderStructure.children.findIndex(ch => /^Arena /.test(ch.folderName || "")) } : null);
  keepUuids(t, old);
  save(file, t);
  templates.push(name);
}

// 4. Project: scene list, Templates folder, resources, and no more ArenaChoice.
const ref = n => "/layouts/" + n.toLowerCase();
// The templates keep their places in the scene list (new ones go at the end).
for (const n of templates) if (!p.layouts.some(l => l.referenceTo === ref(n))) p.layouts.push({ __REFERENCE_TO_SPLIT_OBJECT: true, referenceTo: ref(n) });
p.layouts = p.layouts.filter(l => !(l.referenceTo || "").startsWith("/layouts/template_") || templates.some(n => l.referenceTo === ref(n)));
const lf = p.layoutsFolderStructure;
const tf = lf.children.findIndex(ch => ch.folderName === "Templates");
lf.children = lf.children.filter(ch => ch.folderName !== "Templates" && !(ch.itemName || "").startsWith("Template_"));
lf.children.splice(tf >= 0 ? tf : lf.children.length, 0, { folderName: "Templates", children: templates.map(n => ({ itemName: n })) });
const images = new Set(ARENAS.flatMap(a => a.items.map(i => i.img)));
const arenaImage = n => /^assets\/(arenas|backgrounds\/(forest|ruins|graveyard))\//.test(n);
p.resources.resources = p.resources.resources.filter(r => !arenaImage(r.name) || images.has(r.name));
for (const img of images) if (!p.resources.resources.some(r => r.name === img))
  p.resources.resources.push({ file: img, kind: "image", metadata: "", name: img, smoothed: false, userAdded: true });
p.variables = p.variables.filter(v => v.name !== "ArenaChoice");
save("Soul Rush.json", p);
console.log("Leaf_Ranger_Fight: Deep Forest. Templates:", templates.join(", "), "| images:", images.size);
