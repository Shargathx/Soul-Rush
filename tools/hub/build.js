// Writes the hub from hub.js into layouts/hub_area.json and registers its images. Close GDevelop first.
// Usage: node tools/hub/build.js [project folder] [--force]. Safe to run again after editing hub.js: it removes what
// it added last time (Hub_* objects, Ruins_Tiles instances, the parallax layers, its own events) and rebuilds.
// It also puts the Player (and Player_Hitbox, keeping its offset) at hub.js's spawn point.
const fs = require("fs");
const path = require("path");
const L = require("../bosses/lib.js");
const HUB = require("./hub.js");
const PW = require("../powers/powers.js");
const MENU = require("../loadout/menu.js");
const TT = require("../loadout/tree.js");
// The source of some functions as lines, to copy into a generated script (the line endings made plain first).
const fnLines = fns => fns.flatMap(f => f.toString().split(String.fromCharCode(13) + String.fromCharCode(10)).join(String.fromCharCode(10)).split(String.fromCharCode(10)));
const menuSnippet = fs.readFileSync(path.join(__dirname, "..", "loadout", "hubmenu.js"), "utf8").split(String.fromCharCode(13) + String.fromCharCode(10)).join(String.fromCharCode(10)).split(String.fromCharCode(10)).filter(l => l !== "");
const treeSnippet = fs.readFileSync(path.join(__dirname, "..", "loadout", "hubtree.js"), "utf8").split(String.fromCharCode(13) + String.fromCharCode(10)).join(String.fromCharCode(10)).split(String.fromCharCode(10)).filter(l => l !== "");
const root = process.argv.slice(2).find(a => !a.startsWith("--")) || path.join(__dirname, "..", "..");
const P = f => path.join(root, f);
const load = f => JSON.parse(fs.readFileSync(P(f), "utf8"));
const save = (f, d) => { try { L.keepIds(load(f), d); } catch (e) { /* a new file */ } fs.writeFileSync(P(f), JSON.stringify(d, null, 2) + "\n"); };
const uuid = L.uuid;
const pngSize = f => { const b = fs.readFileSync(P(f)); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
const comment = L.comment;
const jsEvent = lines => ({ type: "BuiltinCommonInstructions::JsCode", inlineCode: lines, parameterObjects: "", useStrict: true, eventsSheetExpanded: false });
const ambientSource = fs.readFileSync(path.join(__dirname, "..", "arenas", "ambient.js"), "utf8").replace(/\r\n/g, "\n").replace(/\nif \(typeof module[^\n]*\n?$/, "\n");
const ATLAS = "assets/tilemaps/ruins/ruins_hub.png";
const OLD_ATLAS = "assets/tilemaps/ruins/ruins_night.png";
const OURS = /^Hub_/;
const OUR_COMMENT = /^(Camera follow:|Hub ambience:|Hub gates:|Hub music:|Hub lights:|Hub crow:|Hub interactions:|Hub sounds:|Hub cat:|Hub strays:|Hub spared:|Cat tree extras:)/;

const F = "layouts/hub_area.json";
const d = load(F);
// Guard: Hub_* pieces are rebuilt from hub.js, so edits made to them in the editor (and not yet put into hub.js)
// would be lost. If the scene's Hub_* instances differ from the last commit, stop and list them.
// Run with --force to rebuild anyway.
if (!process.argv.includes("--force")) {
  try {
    const { execSync } = require("child_process");
    const head = JSON.parse(execSync("git show HEAD:" + F, { cwd: root, maxBuffer: 1e9 }).toString());
    const sig = list => list.filter(i => i.name.startsWith("Hub_")).map(i => i.name + " " + i.layer + " " + i.x + "," + i.y + " " + i.width + "x" + i.height).sort();
    const before = new Set(sig(head.instances)), now = sig(d.instances).filter(x => !before.has(x));
    const gone = [...before].filter(x => !sig(d.instances).includes(x));
    if (now.length || gone.length) {
      console.error("HUB_Area has Hub_* changes made outside build.js (moved, added or deleted in the editor?):");
      for (const x of gone) console.error("  was: " + x);
      for (const x of now) console.error("  now: " + x);
      console.error("Put them into tools/hub/hub.js (or commit them first if they came from a build), or run with --force to discard them.");
      process.exit(1);
    }
  } catch (e) { if (e.status === 1) throw e; /* no git or no commit: nothing to compare */ }
}
const before = JSON.parse(JSON.stringify(d));

// 1. Clean out the previous build.
// Animations made by hand in the editor (hub.js: handmade) are taken first and put back after the objects are rebuilt.
const handmade = {};
for (const [objName, animNames] of Object.entries(HUB.handmade || {})) {
  const old = d.objects.find(o => o.name === objName);
  if (old) handmade[objName] = { uuid: old.persistentUuid, anims: animNames.map(n => (old.animations || []).find(a => a.name === n)).filter(Boolean) };
}
d.objects = d.objects.filter(o => !OURS.test(o.name));
// Ruins_Tiles instances are the user's once they exist (painted and resized by hand in the editor): kept as they are.
const userTiles = d.instances.some(i => i.name === "Ruins_Tiles");
d.instances = d.instances.filter(i => !OURS.test(i.name));
const PARALLAX_LAYERS = Object.keys(HUB.parallax); // Back to front.
d.layers = d.layers.filter(l => !PARALLAX_LAYERS.includes(l.name) && l.name !== "Far" && l.name !== "Mid");
for (let k = d.events.length - 1; k >= 0; k--) if (d.events[k].comment && OUR_COMMENT.test(d.events[k].comment)) d.events.splice(k, 2);
const prune = f => { f.children = (f.children || []).filter(ch => {
  if (ch.objectName !== undefined) return !OURS.test(ch.objectName);
  prune(ch); return ch.children.length > 0 || ch.folderName === "Hub - Ruins"; }); };
prune(d.objectsFolderStructure);
let folder = d.objectsFolderStructure.children.find(ch => ch.folderName === "Hub - Ruins");
if (!folder) { folder = { folderName: "Hub - Ruins", children: [] }; d.objectsFolderStructure.children.push(folder); }
if (!folder.children.some(ch => ch.objectName === "Ruins_Tiles")) folder.children.push({ objectName: "Ruins_Tiles" });

// 2. The parallax layers, back to front, behind Background. The camera event scrolls each at its HUB.parallax share.
const bg = d.layers.find(l => l.name === "Background");
for (const name of PARALLAX_LAYERS)
  d.layers.splice(d.layers.indexOf(bg), 0, Object.assign(JSON.parse(JSON.stringify(bg)), { name, cameras: [], effects: [] }));

// 3. Tiles: the hub's tinted atlas, one Ruins_Tiles instance per piece, in front of the backdrop.
const tilesObj = d.objects.find(o => o.name === "Ruins_Tiles");
tilesObj.content.atlasImage = ATLAS;
const TILE_Z = 1000;
for (const t of userTiles ? [] : HUB.tiles) {
  const dimX = t.rows[0].length, dimY = t.rows.length;
  const tilemap = { tileWidth: 16, tileHeight: 16, dimX, dimY, layers: [{ id: 0, alpha: 1, tiles: t.rows }] };
  d.instances.push({ angle: 0, customSize: true, depth: 1, height: dimY * 32, keepRatio: true, layer: "Background", name: "Ruins_Tiles",
    persistentUuid: uuid(), width: dimX * 32, x: t.x, y: t.y, zOrder: TILE_Z, numberProperties: [],
    stringProperties: [{ name: "tilemap", value: JSON.stringify(tilemap) }], initialVariables: [] });
}

// 3b. Spawn: the Player at HUB.spawn, and Player_Hitbox moved by the same amount.
const playerInst = d.instances.find(i => i.name === "Player");
const dx = HUB.spawn[0] - playerInst.x, dy = HUB.spawn[1] - playerInst.y;
for (const i of d.instances) if (i.name === "Player" || i.name === "Player_Hitbox") { i.x += dx; i.y += dy; }

// 4. Sprites. Ledges get a jump-through Platform behaviour and a mask over their standing band.
const subfolder = { folderName: "Hub pieces", children: [] };
let z = 100;
for (const it of HUB.items) {
  // Animations: either a list ({ name, frames, time, loop, origin }) or one unnamed animation from img / frames.
  const anims = it.animations || [{ name: "", frames: it.frames || [it.img], time: it.frameTime || 0.08, loop: !!it.frames }];
  const [w, h] = it.size || pngSize(anims[0].frames[0]);
  const sx = it.size ? 1 : it.sx || it.scale || 1, sy = it.size ? 1 : it.sy || it.scale || 1;
  if (it.tiled) {
    // A Tiled Sprite: its image repeats sideways across the instance's width.
    d.objects.push({ assetStoreId: "", height: h, name: it.name, persistentUuid: uuid(), texture: it.img, type: "TiledSpriteObject::TiledSprite",
      width: w, variables: [], effects: [], behaviors: [] });
    subfolder.children.push({ objectName: it.name });
    z++;
    for (const [x, y] of it.at) d.instances.push({ angle: 0, customSize: true, depth: 1, height: h, layer: it.layer || "Background",
      name: it.name, persistentUuid: uuid(), width: it.width, x, y, zOrder: z, numberProperties: [], stringProperties: [], initialVariables: [] });
    continue;
  }
  const mask = it.mask ? [[{ x: it.mask[0], y: it.mask[1] }, { x: it.mask[2], y: it.mask[1] }, { x: it.mask[2], y: it.mask[3] }, { x: it.mask[0], y: it.mask[3] }]] : [];
  // vars: one object of string variables per instance; the object declares the same names, empty.
  const varNames = it.vars && it.vars.length ? Object.keys(it.vars[0]) : [];
  d.objects.push({
    adaptCollisionMaskAutomatically: false, assetStoreId: "", name: it.name, persistentUuid: uuid(), type: "Sprite", updateIfNotVisible: false,
    variables: varNames.map(n => ({ name: n, persistentUuid: uuid(), type: "string", value: "" })),
    effects: [],
    behaviors: it.platform ? [{ name: "Platform", type: "PlatformBehavior::PlatformBehavior", canBeGrabbed: false, platformType: "Jumpthru", yGrabOffset: 0 }] : [],
    animations: anims.map(a => ({ name: a.name, useMultipleDirections: false, directions: [{ looping: !!a.loop, timeBetweenFrames: a.time || 0.08,
      sprites: a.frames.map(image => ({ hasCustomCollisionMask: !!it.mask, image, points: [],
        originPoint: { name: "origine", x: a.origin ? a.origin[0] : 0, y: a.origin ? a.origin[1] : 0 },
        centerPoint: { automatic: true, name: "centre", x: 0, y: 0 }, customCollisionMask: mask })) }] }))
  });
  subfolder.children.push({ objectName: it.name });
  z++;
  it.at.forEach(([x, y, aw, ah], k) => d.instances.push({   // an entry may carry its own size: [x, y, width, height] (a piece resized in the editor)
    angle: 0, customSize: true, depth: 1, height: ah || Math.round(h * sy), layer: it.layer || "Background", name: it.name,
    persistentUuid: uuid(), width: aw || Math.round(w * sx), x, y, zOrder: it.z || z, numberProperties: [], stringProperties: [],
    initialVariables: varNames.map(n => ({ name: n, persistentUuid: uuid(), type: "string", value: it.vars[k][n] }))
  }));
}
// The light glow: no instances; the lights event creates one per light at scene start.
const GLOW = "assets/backgrounds/hub/light_glow.png";
d.objects.push({ adaptCollisionMaskAutomatically: false, assetStoreId: "", name: "Hub_Light_Glow", persistentUuid: uuid(), type: "Sprite", updateIfNotVisible: false,
  variables: [], effects: [], behaviors: [],
  animations: [{ name: "", useMultipleDirections: false, directions: [{ looping: false, timeBetweenFrames: 0.08, sprites: [{ hasCustomCollisionMask: false,
    image: GLOW, points: [], originPoint: { name: "origine", x: 0, y: 0 }, centerPoint: { automatic: true, name: "centre", x: 0, y: 0 }, customCollisionMask: [] }] }] }] });
subfolder.children.push({ objectName: "Hub_Light_Glow" });
// The dialog line: the keeper's words and the lectern's pages, hung above whoever (or whatever) speaks.
// On the base layer, so it stays with the speaker as the camera moves; drawn above the glows (1500).
d.objects.push({ assetStoreId: "", bold: false, italic: true, name: "Hub_Dialog", persistentUuid: uuid(), smoothed: true, type: "TextObject::Text",
  underlined: false, variables: [], effects: [], behaviors: [], string: "", font: "", textAlignment: "center", characterSize: 22,
  color: { b: 220, g: 232, r: 240 },
  content: { bold: false, isOutlineEnabled: true, isShadowEnabled: true, italic: true, outlineColor: "0;0;0", outlineThickness: 3, shadowAngle: 90,
    shadowBlurRadius: 2, shadowColor: "0;0;0", shadowDistance: 3, shadowOpacity: 127, smoothed: true, underlined: false, text: "", font: "",
    textAlignment: "center", verticalTextAlignment: "top", characterSize: 22, lineHeight: 0, color: "240;232;220" } });
subfolder.children.push({ objectName: "Hub_Dialog" });
d.instances.push({ angle: 0, customSize: false, depth: 1, height: 0, keepRatio: true, layer: "", name: "Hub_Dialog", persistentUuid: uuid(),
  width: 0, x: 0, y: 0, zOrder: 5000, numberProperties: [], stringProperties: [], initialVariables: [] });
// The gate prompt: same look as the tutorial prompt, smaller.
d.objects.push({ assetStoreId: "", bold: false, italic: false, name: "Hub_Prompt", persistentUuid: uuid(), smoothed: true, type: "TextObject::Text",
  underlined: false, variables: [], effects: [], behaviors: [], string: "", font: "", textAlignment: "center", characterSize: 24,
  color: { b: 255, g: 255, r: 255 },
  content: { bold: false, isOutlineEnabled: true, isShadowEnabled: true, italic: false, outlineColor: "0;0;0", outlineThickness: 3, shadowAngle: 90,
    shadowBlurRadius: 2, shadowColor: "0;0;0", shadowDistance: 4, shadowOpacity: 127, smoothed: true, underlined: false, text: "", font: "",
    textAlignment: "center", verticalTextAlignment: "top", characterSize: 24, lineHeight: 0, color: "255;255;255" } });
subfolder.children.push({ objectName: "Hub_Prompt" });
d.instances.push({ angle: 0, customSize: false, depth: 1, height: 0, keepRatio: true, layer: "", name: "Hub_Prompt", persistentUuid: uuid(),
  width: 0, x: 0, y: 0, zOrder: 50, numberProperties: [], stringProperties: [], initialVariables: [] });
// The spared bosses (hub.js: SPARED): each one's animations copied from its own fight sheet (the same images, no hitboxes or points), and the Leaf
// Ranger's arrow. No instances: tools/hub/spared.runtime.js makes them once the boss has been shown mercy.
const SP = HUB.spared, spareLengths = {}, H_SPARED = "assets/backgrounds/hub/spared/";
const sheetAnims = (layout, object, names) => {
  const src = load("layouts/" + layout).objects.find(o => o.name === object);
  if (!src) throw new Error(object + " is not in " + layout);
  return names.map(n => {
    const a = src.animations.find(x => x.name === n); if (!a) throw new Error(object + " has no animation " + n);
    const c = JSON.parse(JSON.stringify(a)); delete c.persistentUuid;
    for (const dir of c.directions) for (const sp of dir.sprites) { sp.hasCustomCollisionMask = false; sp.customCollisionMask = []; sp.points = []; }
    return c;
  });
};
const spareObject = (name, anims) => {
  d.objects.push({ adaptCollisionMaskAutomatically: false, assetStoreId: "", name, persistentUuid: uuid(), type: "Sprite", updateIfNotVisible: false,
    variables: [], effects: [], behaviors: [], animations: anims });
  subfolder.children.push({ objectName: name });
};
for (const b of SP.bosses) {
  const names = [...new Set([b.idle, b.walk, ...b.moves, b.drill && b.drill.shoot].filter(Boolean))], anims = sheetAnims(b.layout, b.object, names);
  // The drill's stab: Ranger_1_atk's timing and origin, with the frames tools/hub/spared_art.js drew without the arrow in his hand.
  if (b.drill) {
    const [src] = sheetAnims(b.layout, b.object, ["Ranger_1_atk"]);
    src.name = b.drill.stab; src.directions[0].sprites.forEach((sp, i) => { sp.image = H_SPARED + "ranger_stab_" + (i + 1) + ".png"; });
    anims.push(src);
  }
  // Every move's length (s): its frames times its frame time. The runtime goes back to idle after it (some of the Gunslinger's loop).
  spareLengths[b.id] = Object.fromEntries(anims.map(a => [a.name, a.directions[0].sprites.length * a.directions[0].timeBetweenFrames]));
  spareObject("Hub_Spared_" + b.id, anims);
}
spareObject("Hub_Spared_Arrow", sheetAnims("leaf_ranger_fight.json", "Ranger_Arrow", ["FlyR", "FlyL"]));
folder.children.push(subfolder);
// Put the hand-made animations back, and the object's id so nothing that refers to it breaks.
for (const [objName, k] of Object.entries(handmade)) {
  const o = d.objects.find(x => x.name === objName); if (!o) continue;
  o.persistentUuid = k.uuid;
  for (const a of k.anims) { const i = (o.animations || []).findIndex(x => x.name === a.name); if (i >= 0) o.animations[i] = a; else (o.animations = o.animations || []).push(a); }
}

// 5. Events, after the Player_Movement link: camera follow, then (after Combat_Shared) ambience and gates.
const pm = d.events.findIndex(e => e.type === "BuiltinCommonInstructions::Link" && e.target === "Player_Movement");
const camera = [
  "// Camera follow. Keeps the player in the middle of the screen, but stops before the screen edge passes an off-limits wall.",
  "// So once the player is about mid-screen from a wall, the camera is touching it and stops; the player walks on alone.",
  "// The walls are the tall Invisible_Wall instances, so moving them in the editor moves the limits too.",
  "// Runs before Combat_Shared, whose screen shake shakes around runtimeScene.__cameraBase.",
  "// Generated by tools/hub/build.js: edit there and rebuild.",
  "const FOLLOW_LAYERS = [\"\", \"Background\"]; // The floor is on Background. The UI layer stays still.",
  "const PARALLAX = " + JSON.stringify(HUB.parallax) + "; // Each backdrop layer scrolls this share of the camera's movement.",
  "// The endless backdrops (Tiled Sprites) and their image widths. Each frame they are moved and sized to cover the screen,",
  "// in whole image widths so the pattern never jumps. However wide the hub gets, they never run out.",
  "const BACKDROPS = " + JSON.stringify(HUB.items.filter(i => i.tiled).map(i => ({ name: i.name, tile: pngSize(i.img)[0] }))) + ";",
  "const players = runtimeScene.getObjects(\"Player\");",
  "if (players.length === 0) return;",
  "const player = players[0];",
  "const game = runtimeScene.getGame();",
  "const halfW = game.getGameResolutionWidth() / 2;",
  "// The off-limits line on each side: the inner edge of the tall walls. Which side a wall is on comes from the walls themselves (left or right of the middle between the",
  "// outermost two), never from where the player stands: a dash can carry him past a wall for a frame (the dodge clamp puts him back only after the events), and a wall",
  "// judged from his side then swapped sides and threw the camera across the map for that frame.",
  "const walls = runtimeScene.getObjects(\"Invisible_Wall\").filter(wall => wall.getHeight() > wall.getWidth()); // (not the floor and ceiling strips)",
  "let wallsMiddle = 0;",
  "if (walls.length) wallsMiddle = (Math.min.apply(null, walls.map(wall => wall.getX())) + Math.max.apply(null, walls.map(wall => wall.getX() + wall.getWidth()))) / 2;",
  "let left = -Infinity, right = Infinity;",
  "for (const wall of walls) {",
  "  const x = wall.getX(), w = wall.getWidth();",
  "  if (x + w / 2 < wallsMiddle) left = Math.max(left, x + w);",
  "  else right = Math.min(right, x);",
  "}",
  "// The image centre, not the body: the body sits a little off-centre and flips with the player, which would jolt the camera on every turn.",
  "let camX = player.getCenterXInScene();",
  "if (right - left <= halfW * 2) camX = (left + right) / 2; // Room narrower than the screen: just centre it.",
  "else camX = Math.min(Math.max(camX, left + halfW), right - halfW);",
  "let camY = game.getGameResolutionHeight() / 2;",
  "// A cutscene (the gates event) can take the camera: runtimeScene.__cameraOverride = { x, y, zoom }. The follow spot is",
  "// kept in runtimeScene.__cameraFollow, so the cutscene can glide back to it.",
  "runtimeScene.__cameraFollow = { x: camX, y: camY };",
  "const ov = runtimeScene.__cameraOverride;",
  "const zoom = ov ? ov.zoom : 1;",
  "if (ov) { camX = ov.x; camY = ov.y; }",
  "runtimeScene.__cameraBase = { x: camX, y: camY };",
  "for (const name of FOLLOW_LAYERS) {",
  "  if (!runtimeScene.hasLayer(name)) continue;",
  "  const layer = runtimeScene.getLayer(name);",
  "  layer.setCameraX(camX);",
  "  layer.setCameraY(camY);",
  "  layer.setCameraZoom(zoom);",
  "}",
  "for (const name in PARALLAX) {",
  "  if (!runtimeScene.hasLayer(name)) continue;",
  "  const layer = runtimeScene.getLayer(name);",
  "  layer.setCameraX(halfW + (camX - halfW) * PARALLAX[name]);",
  "  layer.setCameraY(camY);",
  "  layer.setCameraZoom(zoom);",
  "}",
  "const cover = runtimeScene.__backdropOrigin || (runtimeScene.__backdropOrigin = {});",
  "for (const b of BACKDROPS) for (const o of runtimeScene.getObjects(b.name)) {",
  "  const id = o.id;",
  "  if (cover[id] === undefined) cover[id] = o.getX(); // Where the editor put it: the pattern stays aligned to this.",
  "  const viewLeft = runtimeScene.getLayer(o.getLayer()).getCameraX() - halfW;",
  "  o.setX(cover[id] + Math.floor((viewLeft - cover[id]) / b.tile) * b.tile);",
  "  o.setWidth(halfW * 2 + b.tile * 2);",
  "}"
];
d.events.splice(pm + 1, 0,
  comment("Camera follow: keep the player mid-screen, stopping when the screen edge reaches an off-limits wall (the tall Invisible_Wall instances). The backdrop layers scroll slower, for depth, and the endless cathedral backdrops are kept covering the screen. Runs before Combat_Shared so its screen shake shakes around this spot."),
  jsEvent(camera));

const spec = { id: "Hub", name: "Hub", ambient: HUB.ambient,
  items: HUB.items.filter(it => it.anim || it.alpha !== undefined).map(it => ({ name: it.name, alpha: it.alpha, anim: it.anim })) };
const ambience = [
  "// Hub ambience. Generated by tools/hub/build.js from tools/hub/hub.js: edit there and rebuild.",
  "// The moving parts work as in the arenas (tools/arenas/ambient.js): drifting fog and dust motes in the candlelight.",
  "const ARENA = " + JSON.stringify(spec) + ";",
  ...ambientSource.split("\n"),
  "if (!runtimeScene.__hubAmbience) runtimeScene.__hubAmbience = {};",
  "arenaAmbience({",
  "  dt: runtimeScene.getElapsedTime() / 1000,",
  "  getObjects: function (name) { return runtimeScene.getObjects(name); },",
  "  pixiLayer: runtimeScene.getLayer(\"Background\").getRenderer().getRendererObject(),",
  "  renderer: runtimeScene.getGame().getRenderer().getPIXIRenderer()",
  "}, ARENA, runtimeScene.__hubAmbience);"
];
const gatesJs = [
  "// Hub gates. Generated by tools/hub/build.js from tools/hub/hub.js: edit there and rebuild.",
  "// Every gate (a Hub_Gate_Glow or a gate-art sprite) has Scene, Label, State, Order and Note variables, set on the instance.",
  "// Glow gates (no Order) are open unless State is \"locked\". Art gates are woken with gate shards (hub.js: SHARDS), in any order:",
  "//   locked    - State is \"locked\" (or there's no scene): inert art,",
  "//               \"<Label> - sealed\" (or \"<Label> - <Note>\" when the gate has a Note, such as \"under construction\").",
  "//   ready     - not awakened yet: inert art, a faint glow, \"[F] Awaken - <Label>\" with the shards he has, or with none \"<Label> - out of",
  "//               gate shards...\" (F does nothing).",
  "//   active    - awakened: the gate's live loop, \"[F] <Label>\" enters.",
  "//   completed - its boss is beaten: the completed art, still enterable for a rematch.",
  "// Awakening plays a short cutscene: the player freezes, the camera glides and zooms to the gate, the gate wakes",
  "// with a shake, holds, and the camera glides back. F or Esc skips it.",
  "// Back from a win (the global JustBeaten, set by Combat_Shared), the player starts in front of that boss's gate, or",
  "// at the training dummy after the tutorial. A newly beaten boss's gate plays the defeat cutscene, the mirror of the",
  "// awakening: the camera moves in, and with a low gong the gate's live loop cuts to its completed art.",
  "// Progress (awakened gates, beaten bosses) is saved in local storage under SAVE_KEY, and merged with BossesBeaten,",
  "// the global structure Combat_Shared fills in when a boss falls. Starting over at the bench (interactions) wipes both.",
  "// Each gate's shown state goes in its Shown variable, which the lights event reads.",
  "const KEY = \"f\";",
  "const SAVE_KEY = \"SoulRush.progress\";",
  "const ART = " + JSON.stringify(HUB.items.filter(it => it.gate).map(it => it.name)) + "; // The art gates' objects (gate: true in hub.js).",
  "const ART_REACH = 70; // How far from an art gate's centre the player still counts as standing in its doorway.",
  "const CUT = { glideIn: 1.2, wait: 0.5, hold: 1.8, glideOut: 1.0, zoom: 1.45 }; // Cutscene timings (seconds) and zoom.",
  "const LEAVE_FADE = 0.45; // Seconds of the fade to black when stepping into a gate.",
  "// The hidden skills (the bonus powers in tools/powers/powers.js): progress flag -> the names it unlocks. A flag new to the save shows a card.",
  "const HIDDEN = " + JSON.stringify(PW.POWERS.filter(p => p.source.bonus).reduce((m, p) => { (m[p.source.bonus] = m[p.source.bonus] || []).push(p.name); return m; }, {})) + ";",
  "const CARD = { fadeIn: 0.6, hold: 4.5, fadeOut: 0.9 }; // The card's timings (seconds).",
  "const GONG = " + JSON.stringify(HUB.sounds.gong.file) + ";",
  "const DUMMY_SCENE = " + JSON.stringify(HUB.dummy.scene) + "; // Back from this scene, the player starts at the training dummy.",
  "const st = runtimeScene.__hubGates || (runtimeScene.__hubGates = { t: 0, ready: false, fronts: [], cut: null });",
  "const time = runtimeScene.getTimeManager();",
  "const dt = time.getElapsedTime() / 1000 / time.getTimeScale();",
  "st.t += dt;",
  "const game = runtimeScene.getGame();",
  "const input = gdjs.evtTools.input;",
  "// Stepping into a gate: a smooth, fast fade to black (LEAVE_FADE seconds, eased), then the scene changes. Controls stay locked meanwhile.",
  "if (st.leaving) {",
  "  const l = st.leaving; l.t += dt;",
  "  const k = Math.min(1, l.t / LEAVE_FADE);",
  "  l.overlay.alpha = k * k * (3 - 2 * k);",
  "  if (l.t >= LEAVE_FADE) gdjs.evtTools.runtimeScene.replaceScene(runtimeScene, l.scene, false);",
  "  return;",
  "}",
  "const beaten = game.getVariables().get(\"BossesBeaten\");",
  "// Saved progress: { awakened: { scene: true }, beaten: { scene: true }, attempts: { scene: lost fights } } (the death menu adds to attempts).",
  "const save = function () { try { localStorage.setItem(SAVE_KEY, JSON.stringify(st.progress)); } catch (e) {} };",
  "if (!st.progress) {",
  "  let p = null;",
  "  try { p = JSON.parse(localStorage.getItem(SAVE_KEY) || \"null\"); } catch (e) {}",
  "  // Everything saved is kept (the capstones, shadeDefeated, metalCoatUsed...): this object is saved back whole, so a key left out here was lost on the next save.",
  "  st.progress = Object.assign({}, p || {}, { awakened: (p && p.awakened) || {}, beaten: (p && p.beaten) || {}, attempts: (p && p.attempts) || {}, loadout: (p && p.loadout) || null, mode: p && p.mode === \"tailored\" ? \"tailored\" : \"free\", kept: (p && p.kept) || [] });",
  "  // The win we just came back from, if any, and whether it's new (not in the save yet): only a new one gets the cutscene.",
  "  const jb = game.getVariables().get(\"JustBeaten\");",
  "  st.returnFrom = jb.getAsString(); jb.setString(\"\");",
  "  st.freshWin = !!st.returnFrom && !st.progress.beaten[st.returnFrom];",
  "  st.hidden = [];",
  "  for (const scene in st.progress.beaten) beaten.getChild(scene).setBoolean(true);",
  "}",
  "for (const scene of Object.keys(beaten.getAllChildren())) {",
  "  if (beaten.getChild(scene).getAsBoolean() && !st.progress.beaten[scene]) { st.progress.beaten[scene] = true; save(); for (const name of HIDDEN[scene] || []) st.hidden.push(name); }",
  "}",
  "const isBeaten = function (scene) { return !!scene && !!st.progress.beaten[scene]; };",
  "// Brand and Mercy counts (docs/design-brand-mercy.md, phase 1), worked out from the saved progress every frame and written into",
  "// the globals the fights read. A beaten boss with <scene>_Spared is a mercy; a beaten boss with neither that nor its NEUTRAL flag",
  "// (the Cat's pet ending) was killed, so it is a brand. BOSSES is every gate with a scene that is not sealed: N, the boss count.",
  "const BOSSES = " + JSON.stringify(HUB.gates.filter(g => g.scene && g.state !== "locked").map(g => g.scene)) + ";",
  "const SHARDS = " + JSON.stringify(HUB.shards) + ";",
  "// Game mode (chosen at New Game, saved as progress.mode; a save without one is free). Free: any gate, any order. Tailored: the gates open one at a time, in hub.js's order (ORDER):",
  "// every gate that is not the next unbeaten one stays sealed, and says which boss comes first.",
  "const ORDER = " + JSON.stringify(Object.fromEntries(HUB.gates.filter(g => g.scene && g.state !== "locked" && g.order).map(g => [g.scene, g.order]))) + ";",
  "const LABELS = " + JSON.stringify(Object.fromEntries(HUB.gates.filter(g => g.scene).map(g => [g.scene, g.label]))) + ";",
  "const nextGate = function () { const left = BOSSES.filter(function (s) { return ORDER[s] && !isBeaten(s); }).sort(function (a, b) { return ORDER[a] - ORDER[b]; }); return left.length ? left[0] : null; };",
  "const heldBack = function (scene) { return st.progress.mode === \"tailored\" && !!ORDER[scene] && !isBeaten(scene) && scene !== nextGate(); };",
  "const NEUTRAL = " + JSON.stringify(Object.fromEntries(HUB.gates.filter(g => g.scene && g.neutral).map(g => [g.scene, g.neutral]))) + ";",
  "const MERCY_LIVES = " + JSON.stringify(Object.fromEntries(HUB.gates.filter(g => g.scene && g.mercyLives).map(g => [g.scene, g.mercyLives]))) + ";",
  "let brand = 0, mercy = 0, bonusLives = 0;",
  "for (const scene of BOSSES) {",
  "  if (!isBeaten(scene)) continue;",
  "  if (st.progress.beaten[scene + \"_Spared\"]) { mercy++; bonusLives += MERCY_LIVES[scene] || 0; }",
  "  else if (!(NEUTRAL[scene] && st.progress.beaten[NEUTRAL[scene]])) brand++;",
  "}",
  "// Debug keys B and O (tools/debugcounts) set an override that wins over the saved progress, so the hub follows them at once.",
  "const countOverride = gdjs.__soulRushCountOverride || {};",
  "if (countOverride.brand !== undefined) brand = countOverride.brand;",
  "if (countOverride.mercy !== undefined) mercy = countOverride.mercy;",
  "const counts = game.getVariables();",
  "// Powers (tools/powers/powers.js): the ones the player owns, and the saved loadout with anything not owned (or not built) taken out. Written into globals for the fights:",
  "// PowersOwned (ids, comma separated), LoadoutSlot1 to LoadoutSlot3 (the actives on R) and LoadoutDodge (roll, flash_step or wraith_dash).",
  "const POWERS = " + JSON.stringify(PW.POWERS) + ";",
  "const ownedPowers = " + PW.owned.toString().split("\r").join("").replace("function owned(", "function (") + ";",   // (no CRs: a Windows checkout of powers.js would bake them in)
  "const tidyLoadout = " + PW.tidy.toString().split("\r").join("").replace("function tidy(", "function (") + ";",
  "const ownedIds = ownedPowers(POWERS, st.progress.beaten, { brand: brand, mercy: mercy });",
  "for (const id of st.progress.kept || []) if (ownedIds.indexOf(id) < 0) ownedIds.push(id);   // New Game+ (tools/ngplus): the actives and dodges carried over from the last run",
  "st.progress.loadout = tidyLoadout(POWERS, st.progress.loadout, ownedIds);",
  "counts.get(\"PowersOwned\").setString(ownedIds.join(\",\"));",
  "for (let i = 0; i < 3; i++) counts.get(\"LoadoutSlot\" + (i + 1)).setString(st.progress.loadout.slots[i]);",
  "counts.get(\"LoadoutDodge\").setString(gdjs.__soulRushDebugDodge || st.progress.loadout.dodge);   // (debug key C sets the override; the altar clears it)",
  "counts.get(\"MercyCapstone\").setString(mercy >= 6 ? (st.progress.mercyCapstone || \"\") : \"\");   // the Mercy tree's tier VI (Halo: tools/composure)",
  "counts.get(\"BrandCapstone\").setString(brand >= 6 ? (st.progress.capstone || \"\") : \"\");   // the Brand tree's tier VI (Soul Rush: tools/soulrush)",
  "counts.get(\"BrandTier1\").setString(brand >= 1 ? ((st.progress.treePicks || {}).brand_tier1 === \"riposte\" ? \"riposte\" : \"shadow_echo\") : \"\");   // the Brand tree's tier I choice (tools/brand: Shadow echo until Riposte is taken)",
  "counts.get(\"BrandCount\").setNumber(brand); counts.get(\"MercyCount\").setNumber(mercy); counts.get(\"BossCount\").setNumber(BOSSES.length); counts.get(\"BonusLives\").setNumber(bonusLives);",
  "const glows = runtimeScene.getObjects(\"Hub_Gate_Glow\");",
  "const arts = [];",
  "for (const name of ART) for (const o of runtimeScene.getObjects(name)) arts.push(o);",
  "if (!st.ready) {",
  "  st.ready = true;",
  "  for (const g of glows) { g.setColor(g.getVariables().get(\"Color\").getAsString()); g.setBlendMode(1); } // Additive: it reads as light.",
  "  // Each torii gets its front layer (spirits, petals), drawn over the crow, kept on the torii's spot and frame.",
  "  for (const t of runtimeScene.getObjects(\"Hub_Gate_Torii\")) {",
  "    const f = runtimeScene.createObject(\"Hub_Gate_Torii_Front\");",
  "    f.setLayer(t.getLayer()); f.setZOrder(t.getZOrder() + 2);",
  "    st.fronts.push({ t: t, f: f });",
  "  }",
  "}",
  "// Gate shards: SHARDS.start, one more for every boss beaten, one spent on every gate awakened (never below 0).",
  "st.shards = Math.max(0, SHARDS.start + BOSSES.filter(isBeaten).length - BOSSES.filter(function (s) { return !!st.progress.awakened[s]; }).length);",
  "if (gdjs.evtTools.input.wasKeyJustPressed(runtimeScene, \"g\")) st.debugOpen = !st.debugOpen;   // Debug key G (behind the DEBUG_KEYS gate): every gate with a scene is awake, saved progress untouched. Press again to undo.",
  "const artState = function (o) {",
  "  const v = o.getVariables(), scene = v.get(\"Scene\").getAsString();",
  "  if (isBeaten(scene)) return \"completed\";",
  "  if (st.debugOpen && v.get(\"State\").getAsString() !== \"locked\" && scene) return \"active\"; // st.debugOpen: debug key G.",
  "  if (v.get(\"State\").getAsString() === \"locked\" || !scene || heldBack(scene)) return \"locked\";",
  "  return st.progress.awakened[scene] ? \"active\" : \"ready\";",
  "};",
  "const players = runtimeScene.getObjects(\"Player\");",
  "const player = players.length ? players[0] : null;",
  "// Back from a win: put the player in front of that boss's gate (the training dummy after the tutorial). A new win",
  "// starts the defeat cutscene a moment later, once the camera has caught up with the player's new spot.",
  "if (!st.returned && player) {",
  "  st.returned = true;",
  "  const scene = st.returnFrom;",
  "  let spot = null;",
  "  if (scene) for (const o of arts.concat(glows)) if (o.getVariables().get(\"Scene\").getAsString() === scene) spot = o;",
  "  if (!spot && scene === DUMMY_SCENE) spot = runtimeScene.getObjects(\"Hub_Dummy\")[0] || null;",
  "  if (spot) {",
  "    player.setX(player.getX() + spot.getCenterXInScene() - player.getCenterXInScene());",
  "    if (st.freshWin && arts.indexOf(spot) >= 0) {",
  "      player.getVariables().get(\"ControlsLocked\").setBoolean(true);",
  "      st.cut = { kind: \"defeat\", gate: spot, scene: scene, phase: \"start\", t: 0, woke: false, from: null, cam: null };",
  "    }",
  "  }",
  "}",
  "const feet = player ? player.getY() + player.getHeight() : 0;",
  "let near = null;",
  "glows.forEach(function (g, i) {",
  "  g.getVariables().get(\"Shown\").setString(\"active\");",
  "  const inFront = player && Math.abs(player.getCenterXInScene() - g.getCenterXInScene()) < g.getWidth() / 2 - 20 && feet > g.getY() + g.getHeight() / 2;",
  "  const locked = g.getVariables().get(\"State\").getAsString() === \"locked\";",
  "  if (inFront) near = { o: g, state: locked ? \"locked\" : \"active\", promptY: g.getY() - 140 };",
  "  // A slow breathing glow, brighter while the player stands in front of it.",
  "  const k = 0.5 + 0.5 * Math.sin(st.t * 1.6 + i * 1.3);",
  "  g.setOpacity(inFront ? 235 + 20 * k : 150 + 50 * k);",
  "});",
  "for (const o of arts) {",
  "  const state = artState(o);",
  "  // While a cutscene is turning this gate, it keeps its old look until the moment it turns, then cuts to the new one:",
  "  // inert before it wakes, the live loop before its defeat.",
  "  const cutHere = st.cut && st.cut.gate === o;",
  "  const shown = cutHere && !st.cut.woke ? (st.cut.kind === \"defeat\" ? \"active\" : \"ready\") : state;",
  "  o.getVariables().get(\"Shown\").setString(shown);",
  "  // The Cat is gone once its fight is over, so its gate keeps the live loop with an empty perch until it turns.",
  "  const emptied = cutHere && !st.cut.woke && st.cut.kind === \"defeat\" && o.getVariables().get(\"Scene\").getAsString() === \"Cat_Fight\";",
  "  const anim = emptied ? \"emptied\" : shown === \"locked\" || shown === \"ready\" ? \"inactive\" : shown;",
  "  if (o.getAnimationName() !== anim) { o.setAnimationName(anim); o.setAnimationFrame(0); }",
  "  const inFront = player && Math.abs(player.getCenterXInScene() - o.getCenterXInScene()) < ART_REACH && feet > o.getY() + o.getHeight() / 2;",
  "  if (inFront) near = { o: o, state: state, promptY: o.getY() - 30 };",
  "}",
  "for (const p of st.fronts) {",
  "  p.f.setX(p.t.getX()); p.f.setY(p.t.getY()); p.f.setWidth(p.t.getWidth()); p.f.setHeight(p.t.getHeight());",
  "  const on = p.t.getAnimationName() === \"active\";",
  "  p.f.hide(!on);",
  "  if (on && p.f.getAnimationFrame() !== p.t.getAnimationFrame()) p.f.setAnimationFrame(p.t.getAnimationFrame());",
  "}",
  "// Stop the player dead: no speed left, and the idle pose (Player_Movement keeps the last pose while controls are locked).",
  "const stopPlayer = function (pl) {",
  "  const pb = pl.getBehavior(\"PlatformerObject\"); if (pb) pb.setCurrentSpeed(0);",
  "  if (pl.getAnimationName() !== \"Player_Idle\") pl.setAnimationName(\"Player_Idle\");",
  "};",
  "// The cutscenes: awakening (kind \"wake\") and defeat (kind \"defeat\"). Same camera move; `wake` is the moment the gate turns.",
  "const ease = function (k) { k = Math.max(0, Math.min(1, k)); return k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; };",
  "const wake = function (c) {",
  "  if (c.woke) return;",
  "  c.woke = true; c.wokeAt = c.t;",
  "  if (c.kind === \"defeat\") {",
  "    // A lower, softer gong as the gate goes quiet, and a lighter shake.",
  "    game.getSoundManager().playSound(" + JSON.stringify(HUB.sounds.gong.file) + ", false, " + Math.round(HUB.sounds.gong.volume * 0.75) + ", 0.8);",
  "    if (player) { const pv = player.getVariables(); pv.get(\"ShakeLeft\").setNumber(0.3); pv.get(\"ShakeStrength\").setNumber(4); }",
  "    return;",
  "  }",
  "  st.progress.awakened[c.scene] = true; save();",
  "  game.getSoundManager().playSound(" + JSON.stringify(HUB.sounds.gong.file) + ", false, " + HUB.sounds.gong.volume + ", 1); // A deep gong.",
  "  if (player) { const pv = player.getVariables(); pv.get(\"ShakeLeft\").setNumber(0.45); pv.get(\"ShakeStrength\").setNumber(7); }",
  "};",
  "if (st.cut) {",
  "  const c = st.cut;",
  "  if (player && c.phase !== \"out\") stopPlayer(player);",
  "  c.t += dt;",
  "  // The defeat cutscene starts a moment after arriving, so the camera has settled on the player at the gate first.",
  "  if (c.phase === \"start\" && c.t >= 0.25 && runtimeScene.__cameraFollow) {",
  "    c.from = { x: runtimeScene.__cameraFollow.x, y: runtimeScene.__cameraFollow.y };",
  "    c.cam = { x: c.from.x, y: c.from.y, zoom: 1 }; c.phase = \"in\"; c.t = 0;",
  "  }",
  "  const follow = runtimeScene.__cameraFollow || c.from;",
  "  // Aim at the gate, but keep the bottom of the zoomed view on the screen's bottom edge (nothing is drawn below it).",
  "  const viewH = game.getGameResolutionHeight();",
  "  const target = { x: c.gate.getCenterXInScene(), y: Math.min(c.gate.getY() + c.gate.getHeight() * 0.5, viewH - viewH / 2 / CUT.zoom) };",
  "  const skip = input.wasKeyJustPressed(runtimeScene, KEY) || input.wasKeyJustPressed(runtimeScene, \"Escape\");",
  "  if (skip && c.phase !== \"out\") {",
  "    wake(c);",
  "    if (!c.cam) { st.cut = null; runtimeScene.__cameraOverride = null; if (player) player.getVariables().get(\"ControlsLocked\").setBoolean(false); }",
  "    else { c.phase = \"out\"; c.t = 0; c.outFrom = { x: c.cam.x, y: c.cam.y, zoom: c.cam.zoom }; }",
  "  }",
  "  if (c.phase === \"in\") {",
  "    const k = ease(c.t / CUT.glideIn);",
  "    c.cam = { x: c.from.x + (target.x - c.from.x) * k, y: c.from.y + (target.y - c.from.y) * k, zoom: 1 + (CUT.zoom - 1) * k };",
  "    if (c.t >= CUT.glideIn) { c.phase = \"hold\"; c.t = 0; }",
  "  } else if (c.phase === \"hold\") {",
  "    c.cam = { x: target.x, y: target.y, zoom: CUT.zoom };",
  "    if (c.t >= CUT.wait) wake(c);",
  "    if (c.t >= CUT.wait + CUT.hold) { c.phase = \"out\"; c.t = 0; c.outFrom = { x: c.cam.x, y: c.cam.y, zoom: c.cam.zoom }; }",
  "  } else if (c.phase === \"out\") {",
  "    const k = ease(c.t / CUT.glideOut);",
  "    c.cam = { x: c.outFrom.x + (follow.x - c.outFrom.x) * k, y: c.outFrom.y + (follow.y - c.outFrom.y) * k, zoom: c.outFrom.zoom + (1 - c.outFrom.zoom) * k };",
  "    if (c.t >= CUT.glideOut) {",
  "      st.cut = null; runtimeScene.__cameraOverride = null;",
  "      if (player) player.getVariables().get(\"ControlsLocked\").setBoolean(false);",
  "    }",
  "  }",
  "  if (st.cut) runtimeScene.__cameraOverride = c.cam;",
  "}",
  "// The HIDDEN SKILL OBTAINED card: after a hidden unlock (st.hidden), once any cutscene is over. It takes no input and locks nothing (F stays free for the gate",
  "// he stands at): it fades in, holds and fades out by itself.",
  "if (st.hidden.length && st.returned && !st.cut) {",
  "  const c = st.card || (st.card = { t: 0, box: null, lines: null });",
  "  if (c.t === 0) {",
  "    game.getSoundManager().playSound(GONG, false, 55, 1.35);",
  "    if (typeof PIXI !== \"undefined\" && PIXI.Graphics && PIXI.Container) {",
  "      try {",
  "        const W = game.getGameResolutionWidth(), box = new PIXI.Container(), band = new PIXI.Graphics(), lines = new PIXI.Graphics();",
  "        // A dark band, faded at its ends.",
  "        for (let i = 0; i < 24; i++) { band.beginFill(0x05030a, 0.075); band.drawRect(-410 + i * 8, -78, 820 - i * 16, 156); band.endFill(); }",
  "        box.addChild(band); box.addChild(lines);",
  "        const text = function (str, y, style) { const t = new PIXI.Text(str, Object.assign({ fontFamily: \"Georgia, serif\", stroke: 0x000000, strokeThickness: 4 }, style)); if (t.anchor) t.anchor.set(0.5); t.y = y; box.addChild(t); };",
  "        text(\"HIDDEN SKILL OBTAINED\", -38, { fontSize: 32, fill: 0xf2d27a, letterSpacing: 5 });",
  "        text(st.hidden.join(\"   \\u00b7   \"), 14, { fontSize: 27, fill: 0xfff1f5 });",
  "        text(\"Equip it at the altar\", 52, { fontSize: 16, fontStyle: \"italic\", fill: 0xb9b2c8 });",
  "        box.x = W / 2; box.y = 200; box.zIndex = 800000; box.alpha = 0;",
  "        runtimeScene.getLayer(\"UI\").getRenderer().getRendererObject().addChild(box);",
  "        c.box = box; c.lines = lines;",
  "      } catch (e) { c.box = null; }",
  "    }",
  "  }",
  "  c.t += dt;",
  "  if (c.box) {",
  "    c.box.alpha = Math.max(0, Math.min(1, c.t / CARD.fadeIn, (CARD.fadeIn + CARD.hold + CARD.fadeOut - c.t) / CARD.fadeOut));",
  "    // Two gold rules drawing out from the middle, each with a diamond on it.",
  "    const w = 300 * (1 - Math.pow(1 - Math.min(1, c.t / 0.9), 3)), g = c.lines; g.clear();",
  "    for (const y of [-72, 72]) { g.beginFill(0xf2d27a, 0.9); g.drawRect(-w, y - 1, w * 2, 2); g.drawPolygon([0, y - 7, 7, y, 0, y + 7, -7, y]); g.endFill(); }",
  "  }",
  "  if (c.t >= CARD.fadeIn + CARD.hold + CARD.fadeOut) { if (c.box && c.box.destroy) c.box.destroy({ children: true }); st.card = null; st.hidden = []; }",
  "}",
  "// Prompt and the F key.",
  "const prompts = runtimeScene.getObjects(\"Hub_Prompt\");",
  "const prompt = prompts.length ? prompts[0] : null;",
  "if (prompt) {",
  "  if (near && !st.cut) {",
  "    const label = near.o.getVariables().get(\"Label\").getAsString();",
  "    const gateScene = near.o.getVariables().get(\"Scene\").getAsString();",
  "    const note = (heldBack(gateScene) ? \"not yet: defeat \" + LABELS[nextGate()] + \" first\" : near.o.getVariables().get(\"Note\").getAsString()) || \"sealed\";",
  "    prompt.setText(near.state === \"locked\" ? label + \" - \" + note : near.state === \"ready\" ? (st.shards > 0 ? \"[F] Awaken - \" + label + \"  (\" + SHARDS.count + \": \" + st.shards + \")\" : label + \" - \" + SHARDS.out) : \"[F] \" + label);",
  "    prompt.setX(near.o.getCenterXInScene() - prompt.getWidth() / 2);",
  "    prompt.setY(near.promptY);",
  "    prompt.hide(false);",
  "  } else prompt.hide(true);",
  "}",
  "if (near && !st.cut && input.wasKeyJustPressed(runtimeScene, KEY)) {",
  "  const scene = near.o.getVariables().get(\"Scene\").getAsString();",
  "  if (near.state === \"ready\" && st.shards <= 0) { /* out of shards: the prompt says so */ }",
  "  else if (near.state === \"ready\") {",
  "    if (player) { player.getVariables().get(\"ControlsLocked\").setBoolean(true); stopPlayer(player); }",
  "    const from = runtimeScene.__cameraFollow || { x: runtimeScene.getLayer(\"\").getCameraX(), y: runtimeScene.getLayer(\"\").getCameraY() };",
  "    st.cut = { kind: \"wake\", gate: near.o, scene: scene, phase: \"in\", t: 0, woke: false, from: from, cam: { x: from.x, y: from.y, zoom: 1 } };",
  "  } else if (near.state !== \"locked\" && scene) {",
  "    if (player) { player.getVariables().get(\"ControlsLocked\").setBoolean(true); stopPlayer(player); }",
  "    const fade = new PIXI.Graphics(); fade.beginFill(0x000000, 1); fade.drawRect(0, 0, game.getGameResolutionWidth(), game.getGameResolutionHeight()); fade.endFill();",
  "    fade.alpha = 0; fade.zIndex = 900000; runtimeScene.getLayer(\"UI\").getRenderer().getRendererObject().addChild(fade);",
  "    st.leaving = { scene: scene, t: 0, overlay: fade };",
  "  }",
  "}"
];
const crowJs = [
  "// The torii crow, as the gates pack's HANDOFF.md describes it. Generated by tools/hub/build.js: edit tools/hub/hub.js and rebuild.",
  "// Each torii gets two crows, drawn between the torii's back (portal, gate, lanterns) and front (spirits, petals).",
  "// Cycle: appear (dust gathers) -> idle on a perch (15-40 s; every 4-10 s it hops 1-3 times along the beam) ->",
  "// vanish (dusts away) -> gone (6-15 s) -> appear again at a random perch, facing a random way.",
  "// The two crows on a torii keep C.gap px apart: a crow only appears on a perch that far from the other, and turns",
  "// round rather than hop closer. Roughly every 15 s a perched crow caws (quieter the further the player is).",
  "// The animations' origins are the feet anchors, so the crow's X/Y is where its feet are: gate X/Y + perch * gate scale.",
  "const C = " + JSON.stringify(HUB.crow) + ", CAW = " + JSON.stringify(HUB.sounds.caw) + ";",
  "const st = runtimeScene.__hubCrows || (runtimeScene.__hubCrows = { birds: null, nextCaw: 5 + Math.random() * 5, cawer: null });",
  "const dt = runtimeScene.getElapsedTime() / 1000;",
  "const rnd = function (r) { return r[0] + Math.random() * (r[1] - r[0]); };",
  "const perchAt = function (px) { const i = C.perchX.indexOf(px); return i < 0 ? null : C.perchY[i]; };",
  "// Is perch px far enough from every other crow on the same torii (where it stands, and where it is hopping to)?",
  "const clear = function (b, px) {",
  "  for (const o of b.mates) {",
  "    if (o.mode === \"gone\") continue;",
  "    if (Math.abs(px - o.px) < C.gap) return false;",
  "    if (o.mode === \"hop\" && Math.abs(px - o.to) < C.gap) return false;",
  "  }",
  "  return true;",
  "};",
  "if (!st.birds) {",
  "  st.birds = [];",
  "  for (const t of runtimeScene.getObjects(\"Hub_Gate_Torii\")) {",
  "    const flock = [];",
  "    for (let k = 0; k < C.birds; k++) {",
  "      const o = runtimeScene.createObject(\"Hub_Crow\");",
  "      o.setLayer(t.getLayer()); o.setZOrder(t.getZOrder() + 1);",
  "      o.hide(true);",
  "      flock.push({ o: o, t: t, mode: \"gone\", timer: rnd(C.firstAppear[Math.min(k, C.firstAppear.length - 1)]), px: 0, dir: 1 });",
  "    }",
  "    for (const b of flock) { b.mates = flock.filter(function (x) { return x !== b; }); st.birds.push(b); }",
  "  }",
  "}",
  "// Caw timer: roughly every C.caw.every seconds, one perched crow (not about to leave) is picked to caw this frame.",
  "// With none perched the timer waits, and the next crow to settle is picked.",
  "st.cawer = null;",
  "st.nextCaw -= dt;",
  "if (st.nextCaw <= 0) {",
  "  const ready = st.birds.filter(function (b) { return b.mode === \"idle\" && b.stay > 1.5; });",
  "  if (ready.length) { st.cawer = ready[Math.floor(Math.random() * ready.length)]; st.nextCaw = rnd(C.caw.every); }",
  "}",
  "const players = runtimeScene.getObjects(\"Player\");",
  "// Plays a random caw clip and returns how long to hold the caw pose.",
  "const caw = function (b) {",
  "  const d = players.length ? Math.abs(players[0].getCenterXInScene() - b.o.getX()) : 0;",
  "  const k = Math.max(C.caw.minVolume, 1 - d / C.caw.far);",
  "  const i = Math.floor(Math.random() * CAW.files.length), pitch = 0.94 + Math.random() * 0.12;",
  "  runtimeScene.getGame().getSoundManager().playSound(CAW.files[i], false, CAW.volume * k, pitch);",
  "  return CAW.hold[i] / pitch; // A higher pitch plays faster.",
  "};",
  "for (const b of st.birds) {",
  "  const t = b.t, o = b.o, scale = t.getWidth() / 128;",
  "  o.setScale(scale);",
  "  const place = function (px, py) { o.setX(t.getX() + px * scale); o.setY(t.getY() + py * scale); };",
  "  const play = function (name) { o.setAnimationName(name + (b.dir > 0 ? \"_right\" : \"_left\")); o.setAnimationFrame(0); };",
  "  b.timer -= dt;",
  "  if (b.mode === \"gone\") {",
  "    if (b.timer <= 0) {",
  "      const free = C.perchX.filter(function (px) { return clear(b, px); });",
  "      if (!free.length) b.timer = 2; // No room next to the other crow: try again shortly.",
  "      else {",
  "        b.px = free[Math.floor(Math.random() * free.length)];",
  "        b.dir = Math.random() < 0.5 ? 1 : -1;",
  "        b.mode = \"appear\"; o.hide(false); play(\"appear\");",
  "        place(b.px, perchAt(b.px));",
  "      }",
  "    }",
  "  } else if (b.mode === \"appear\") {",
  "    if (o.hasAnimationEnded()) {",
  "      b.mode = \"idle\"; b.stay = rnd(C.stay); b.timer = rnd(C.hopEvery); b.hopsLeft = 0; play(\"idle\");",
  "    }",
  "  } else if (b.mode === \"idle\") {",
  "    b.stay -= dt;",
  "    if (st.cawer === b) { b.mode = \"caw\"; b.cawLeft = caw(b); play(\"caw\"); }",
  "    else if (b.stay <= 0) { b.mode = \"vanish\"; play(\"vanish\"); }",
  "    else if (b.timer <= 0) {",
  "      if (b.hopsLeft <= 0) b.hopsLeft = Math.round(rnd(C.hops));",
  "      const to = b.px + C.hopBy * b.dir;",
  "      // End of a beam, or the other crow is in the way: turn round.",
  "      if (perchAt(to) === null || !clear(b, to)) { b.dir = -b.dir; play(\"idle\"); b.timer = rnd([0.8, 2]); b.hopsLeft = 0; }",
  "      else { b.mode = \"hop\"; b.from = b.px; b.to = to; b.hopT = 0; play(\"hop\"); }",
  "    }",
  "  } else if (b.mode === \"hop\") {",
  "    // The hop animation carries the bird 10 px; the feet stay on the start perch's X while the Y follows the beam's curve.",
  "    b.hopT += dt;",
  "    const k = Math.min(1, b.hopT / (C.hopFrames * C.hopTime));",
  "    place(b.from, perchAt(b.from) + (perchAt(b.to) - perchAt(b.from)) * k);",
  "    if (o.hasAnimationEnded()) {",
  "      b.px = b.to; b.mode = \"idle\"; play(\"idle\");",
  "      b.hopsLeft--; b.timer = b.hopsLeft > 0 ? 0.35 : rnd(C.hopEvery);",
  "    }",
  "  } else if (b.mode === \"caw\") {",
  "    // Holds the caw pose (neck out, beak open) while the clip's two caws sound, then back to idle.",
  "    b.cawLeft -= dt;",
  "    if (b.cawLeft <= 0) { b.mode = \"idle\"; play(\"idle\"); }",
  "  } else if (b.mode === \"vanish\") {",
  "    if (o.hasAnimationEnded()) { b.mode = \"gone\"; o.hide(true); b.timer = rnd(C.gone); }",
  "  }",
  "  if (b.mode === \"idle\" || b.mode === \"caw\" || b.mode === \"vanish\" || b.mode === \"appear\") place(b.px, perchAt(b.px));",
  "}"
];
const interactJs = [
  "// Hub interactions. Generated by tools/hub/build.js from tools/hub/hub.js: edit there and rebuild.",
  "// Furniture with an Action variable answers to F when the player stands at it (and no gate is in reach):",
  "//   rest  - the bench: asks Rest or Start over. Rest: a warm fade, and the player's HP, stamina and posture are",
  "//           restored. Start over asks again (No picked); Yes fades to black and wipes all progress (the hub resets in place).",
  "//   speak - the keeper: a line for how far the player has come (the next line on each press).",
  "//   train - the training dummy: asks whether to practise (A/D choose, F answers, Esc means no). Yes loads the",
  "//           training scene; no gets a short line.",
  "//   read  - the lectern: the next page.",
  "//   loadout - the altar: opens the loadout screen (tools/loadout: choose the powers on R and the dodge).",
  "// Lines show in Hub_Dialog above the speaker (over the [F] prompt) and fade after 2.5 to 4.5 seconds, by length;",
  "// until a line has faded, that speaker's prompt stays hidden and F does nothing there (other things still work).",
  "// Also shows each trophy relic once its boss is beaten (the relic's Scene variable).",
  "const DATA = " + JSON.stringify({ decay: { perBrands: HUB.decay.perBrands, max: HUB.decay.max }, keeper: HUB.keeper, lectern: HUB.lectern, dummy: HUB.dummy, bench: HUB.bench, ng: HUB.ng }) + ";",
  "const KEY = \"f\", REACH = 60, SHOW_MIN = 2.5, SHOW_MAX = 4.5, REST = 2.6, DIALOG_W = 460;",
  "const st = runtimeScene.__hubTalk || (runtimeScene.__hubTalk = { t: 0, talk: 0, read: 0, dialogLeft: 0, rest: null });",
  "const time = runtimeScene.getTimeManager();",
  "const dt = time.getElapsedTime() / 1000 / time.getTimeScale();",
  "st.t += dt;",
  "const input = gdjs.evtTools.input;",
  "const gates = runtimeScene.__hubGates || {};",
  "const progress = gates.progress || { awakened: {}, beaten: {} };",
  "// Relics.",
  "for (const name of [\"Hub_Relic_Katana\", \"Hub_Relic_Bow\", \"Hub_Relic_Fire_Sword\", \"Hub_Relic_Staff\"]) for (const o of runtimeScene.getObjects(name))",
  "  o.hide(!progress.beaten[o.getVariables().get(\"Scene\").getAsString()]);",
  "// The dialog line fades out on its own.",
  "const dialogs = runtimeScene.getObjects(\"Hub_Dialog\"), dialog = dialogs.length ? dialogs[0] : null;",
  "// say(text, from): the line is centred over `from` with its bottom edge just above the [F] prompt (which sits 50 px above it).",
  "// A new text is hidden the moment it is set and stays hidden for its first frames: this frame's placement has",
  "// already run (at the old text's height), and the text object measures its new size a frame late, so showing it",
  "// straight away made it jump. `same`: the new text has the old one's size (the yes/no marker moving), so it shows at once.",
  "// How long a line stays: longer lines get longer to read, between SHOW_MIN and SHOW_MAX seconds (the fade included).",
  "const showFor = function (text) { return Math.max(SHOW_MIN, Math.min(SHOW_MAX, 1.5 + 0.03 * text.length)); };",
  "const say = function (text, from, same) {",
  "  if (!dialog || !from) return;",
  "  if (dialog.getText() !== text) {",
  "    dialog.setWrapping(true); dialog.setWrappingWidth(DIALOG_W); dialog.setText(text);",
  "    if (!same) { st.dialogFresh = 2; dialog.setOpacity(0); }",
  "  }",
  "  st.dialogFrom = from; st.dialogLeft = showFor(text);",
  "};",
  "if (dialog) {",
  "  st.dialogLeft = Math.max(0, st.dialogLeft - dt);",
  "  dialog.setOpacity(st.dialogFresh > 0 ? 0 : 255 * Math.min(1, st.dialogLeft / 0.6));",
  "  if (st.dialogFresh > 0) st.dialogFresh--;",
  "  if (st.dialogFrom) { dialog.setX(st.dialogFrom.getCenterXInScene() - dialog.getWidth() / 2); dialog.setY(st.dialogFrom.getY() - 58 - dialog.getHeight()); }",
  "}",
  "const players = runtimeScene.getObjects(\"Player\");",
  "if (!players.length) return;",
  "const player = players[0], pv = player.getVariables();",
  "// The rest: a warm fade out and back in; the player is restored at its darkest.",
  "// Starting over uses the same fade, but to full black, and at its darkest wipes all progress in place (no reload, so the music plays on). The gates, relics and keeper read the progress every frame and follow.",
  "if (st.rest) {",
  "  const r = st.rest; r.t += dt;",
  "  const k = r.t < REST / 2 ? r.t / (REST / 2) : Math.max(0, 1 - (r.t - REST / 2) / (REST / 2));",
  "  r.overlay.alpha = (r.reset ? 1 : 0.7) * k;",
  "  if (r.ng && !r.wiped && r.t >= REST / 2) {   // New Game+ (tools/ngplus): the screen is black. New save, then the hub loads again and reads it.",
  "    r.wiped = true;",
  "    if (typeof gdjs.__soulRushNewGamePlus === \"function\") gdjs.__soulRushNewGamePlus(runtimeScene.getGame());",
  "    gdjs.evtTools.runtimeScene.replaceScene(runtimeScene, \"HUB_Area\", false);",
  "    return;",
  "  }",
  "  if (r.reset && !r.wiped && r.t >= REST / 2) {",
  "    r.wiped = true;",
  "    try { localStorage.setItem(\"SoulRush.progress\", JSON.stringify({ awakened: {}, beaten: {}, mode: progress.mode })); } catch (e) {}",
  "    const g = runtimeScene.getGame().getVariables(), bb = g.get(\"BossesBeaten\");",
  "    for (const scene of Object.keys(bb.getAllChildren())) bb.removeChild(scene);",
  "    g.get(\"JustBeaten\").setString(\"\");",
  "    if (runtimeScene.__hubGates) { runtimeScene.__hubGates.progress = { awakened: {}, beaten: {}, mode: progress.mode }; runtimeScene.__hubGates.hidden = []; }",
  "    gdjs.__soulRushCountOverride = {};   // (the debug counts go too)",
  "    st.talk = 0; st.read = 0;",
  "  }",
  "  if (!r.restored && r.t >= REST / 2) {",
  "    r.restored = true;",
  "    pv.get(\"Health\").setNumber(pv.get(\"MaxHealth\").getAsNumber());",
  "    pv.get(\"Stamina\").setNumber(pv.get(\"MaxStamina\").getAsNumber());",
  "    pv.get(\"Posture\").setNumber(0);",
  "  }",
  "  if (r.t >= REST) {",
  "    r.overlay.parent && r.overlay.parent.removeChild(r.overlay); r.overlay.destroy(); st.rest = null;",
  "    pv.get(\"ControlsLocked\").setBoolean(false);",
  "    say(r.reset ? DATA.bench.forgotten : \"The fire's warmth settles into your bones.\", r.from);",
  "  }",
  "  return;",
  "}",
  "// The altar's loadout screen (tools/loadout): the power rules and text, then the screen itself.",
  "const POWERS = " + JSON.stringify(PW.POWERS) + ";",
  "const GATE_LABELS = " + JSON.stringify(Object.fromEntries(HUB.gates.filter(g => g.scene && g.label).map(g => [g.scene, g.label.replace(/^The /, "the ")]))) + ";",
  ...fnLines([PW.tidy, PW.equip, MENU.candidates, MENU.pickList, MENU.choose, MENU.initials, MENU.sourceLine]),
  "// The talent trees (tools/loadout/tree.js: their rules; hubtree.js: the screen), opened with T from the loadout screen.",
  "const TREE = " + JSON.stringify(TT.TREE) + ";",
  "const TREE_TOP = 5;",
  ...fnLines([TT.treeWidth, TT.treeMove, TT.treePicked, TT.treeState, TT.treeCanTake, TT.treeInfo]),
  ...treeSnippet,
  ...menuSnippet,
  "// Questions (the dummy's, the bench's): the player stands still while one is open, and it stays up until answered.",
  "const progressLine = function () {",
  "  const stage = progress.beaten.Cat_Friend ? \"catFriend\" : progress.beaten.Cat_Fight ? \"catBeaten\" : progress.beaten.Bladekeeper_Fight ? \"bladeBeaten\" : progress.beaten.Leaf_Ranger_Fight ? \"leafBeaten\" : progress.beaten.Samurai_Fight ? \"samuraiBeaten\" : progress.awakened.Samurai_Fight ? \"samuraiAwake\" : \"start\";",
  "  if (st.stage !== stage) { st.stage = stage; st.talk = 0; }",
  "  const decayLines = DATA.keeper.decay[Math.min(DATA.decay.max, Math.floor(runtimeScene.getGame().getVariables().get(\"BrandCount\").getAsNumber() / DATA.decay.perBrands))] || [];",
  "  const list = DATA.keeper[stage].concat(decayLines); // (once the hall has decayed, its lines join the stage's own)",
  "  const line = list[st.talk % list.length]; st.talk++;",
  "  return line;",
  "};",
  "// A question: c.ask, two answers c.opts, c.pick the marked one. answer(c, pick, or -1 for Esc) acts on it.",
  "const ask = function (c) { say(c.ask + \"\\n\\n\" + c.opts.map(function (o, i) { return i === c.pick ? \"> \" + o + \" <\" : o; }).join(\"        \"), c.from, !c.fresh); c.fresh = false; };",
  "const open = function (kind, from, pick) {",
  "  const B = DATA.bench, D = DATA.dummy, N = DATA.ng;",
  "  st.choice = kind === \"dummy\" ? { kind: kind, from: from, pick: pick, ask: D.ask, opts: [D.yes, D.no] }",
  "    : kind === \"bench\" ? { kind: kind, from: from, pick: pick, ask: B.ask, opts: progress.shadeDefeated ? [B.rest, B.reset, N.label] : [B.rest, B.reset] }",
  "    : kind === \"keeperng\" ? { kind: kind, from: from, pick: pick, ask: N.keeperAsk, opts: [N.label, N.notNow] }",
  "    : kind === \"ngconfirm\" ? { kind: kind, from: from, pick: pick, ask: N.confirm, opts: [B.no, B.yes] }",
  "    : { kind: kind, from: from, pick: pick, ask: B.confirm, opts: [B.no, B.yes] };",
  "  st.choice.fresh = true; ask(st.choice);",
  "};",
  "const close = function (line, from) { st.choice = null; pv.get(\"ControlsLocked\").setBoolean(false); if (line) say(line, from); else st.dialogLeft = 0; };",
  "// The rest's fade (warm; to black for starting over). Controls stay locked until it is done (or the hub reloads).",
  "const startRest = function (from, reset, ng) {",
  "  const ui = runtimeScene.getLayer(\"UI\"), game = runtimeScene.getGame();",
  "  const g = new PIXI.Graphics(); g.beginFill(reset ? 0x000000 : 0x1a0c04, 1); g.drawRect(0, 0, game.getGameResolutionWidth(), game.getGameResolutionHeight()); g.endFill();",
  "  g.alpha = 0; g.zIndex = 900000; ui.getRenderer().getRendererObject().addChild(g);",
  "  st.rest = { t: 0, overlay: g, restored: false, from: from, reset: reset, ng: !!ng };",
  "  if (dialog) { st.dialogLeft = 0; dialog.setOpacity(0); }",
  "};",
  "const answer = function (c, pick) {",
  "  if (c.kind === \"dummy\") {",
  "    if (pick === 0) gdjs.evtTools.runtimeScene.replaceScene(runtimeScene, DATA.dummy.scene, false);",
  "    else close(DATA.dummy.declined, c.from);",
  "  } else if (c.kind === \"bench\") {",
  "    if (pick === 0) { st.choice = null; startRest(c.from, false); }",
  "    else if (pick === 1) open(\"confirm\", c.from, 0);",
  "    else if (pick === 2) open(\"ngconfirm\", c.from, 0);",
  "    else close(null);",
  "  } else if (c.kind === \"keeperng\") {",
  "    if (pick === 0) open(\"ngconfirm\", c.from, 0);",
  "    else close(DATA.ng.declined, c.from);",
  "  } else if (c.kind === \"ngconfirm\") {",
  "    if (pick === 1) { st.choice = null; startRest(c.from, true, true); }",
  "    else close(DATA.bench.kept, c.from);",
  "  } else {",
  "    if (pick === 1) { st.choice = null; startRest(c.from, true); }",
  "    else close(DATA.bench.kept, c.from);",
  "  }",
  "};",
  "if (st.choice) {",
  "  const c = st.choice;",
  "  const pressed = function (keys) { return keys.some(function (k) { return input.wasKeyJustPressed(runtimeScene, k); }); };",
  "  if (pressed([\"a\", \"Left\"])) c.pick = (c.pick + c.opts.length - 1) % c.opts.length;",
  "  if (pressed([\"d\", \"Right\"])) c.pick = (c.pick + 1) % c.opts.length;",
  "  const answered = pressed([KEY, \"Return\"]), declined = pressed([\"Escape\"]);",
  "  if (answered) answer(c, c.pick);",
  "  else if (declined) answer(c, -1);",
  "  if (st.choice) ask(st.choice);",
  "  const prompts = runtimeScene.getObjects(\"Hub_Prompt\"); if (prompts.length) prompts[0].hide(true);",
  "  return;",
  "}",
  "if (gates.cut) return; // A gate is waking: leave the prompt and F to it.",
  "// Find the furniture the player stands at (only when no gate prompt is showing).",
  "const prompts = runtimeScene.getObjects(\"Hub_Prompt\"), prompt = prompts.length ? prompts[0] : null;",
  "if (prompt && !prompt.isHidden()) return;",
  "let near = null;",
  "for (const name of [\"Hub_Bench\", \"Hub_Keeper\", \"Hub_Lectern\", \"Hub_Dummy\", \"Hub_Altar\"]) for (const o of runtimeScene.getObjects(name))",
  "  if (Math.abs(player.getCenterXInScene() - o.getCenterXInScene()) < o.getWidth() / 2 + REACH / 2) near = o;",
  "if (!near) return;",
  "// While this speaker's line is still showing, no prompt and no F here: pressing again can't swap the text mid-read.",
  "// Anything else can still be used (its line replaces this one).",
  "if (st.dialogLeft > 0 && st.dialogFrom === near) { if (prompt) prompt.hide(true); return; }",
  "const action = near.getVariables().get(\"Action\").getAsString();",
  "if (prompt) {",
  "  prompt.setText(action === \"rest\" ? \"[F] Rest\" : action === \"speak\" ? \"[F] Speak\" : action === \"train\" ? \"[F] Practise\" : action === \"loadout\" ? \"[F] Altar\" : \"[F] Read\");",
  "  prompt.setX(near.getCenterXInScene() - prompt.getWidth() / 2);",
  "  prompt.setY(near.getY() - 50);",
  "  prompt.hide(false);",
  "}",
  "if (!input.wasKeyJustPressed(runtimeScene, KEY)) return;",
  "if (action === \"rest\" || action === \"train\" || (action === \"speak\" && progress.shadeDefeated)) {   // (the keeper offers New Game+ once the Shade is beaten)",
  "  // Ask first (the choice block above takes it from the next frame). The first answer is picked to start with.",
  "  pv.get(\"ControlsLocked\").setBoolean(true);",
  "  const pb = player.getBehavior(\"PlatformerObject\"); if (pb) pb.setCurrentSpeed(0);",
  "  player.setAnimationName(\"Player_Idle\");",
  "  open(action === \"rest\" ? \"bench\" : action === \"train\" ? \"dummy\" : \"keeperng\", near, 0);",
  "  if (prompt) prompt.hide(true);",
  "} else if (action === \"speak\") {",
  "  say(progressLine(), near);",
  "} else if (action === \"read\") {",
  "  say(DATA.lectern[st.read % DATA.lectern.length], near); st.read++;",
  "} else if (action === \"loadout\") {",
  "  openMenu();",
  "  if (prompt) prompt.hide(true);",
  "}"
];
const soundsJs = [
  "// Hub sounds. Generated by tools/hub/build.js from tools/hub/hub.js (sounds.js makes the files).",
  "// The hearth crackles on its own channel, louder the nearer the player is;",
  "// a distant bell rings now and then. The next scene stops them all.",
  "const S = " + JSON.stringify(HUB.sounds) + ", DECAY = " + JSON.stringify({ perBrands: HUB.decay.perBrands, max: HUB.decay.max, fire: HUB.decay.fire }) + ";",
  "const st = runtimeScene.__hubSounds || (runtimeScene.__hubSounds = { started: false, bell: S.bell.every[0] * Math.random() + 10 });",
  "const sm = runtimeScene.getGame().getSoundManager();",
  "const dt = runtimeScene.getElapsedTime() / 1000;",
  "if (!st.started) {",
  "  st.started = true;",
  "  sm.playSoundOnChannel(S.hearth.file, S.hearth.channel, true, 0, 1);",
  "}",
  "const players = runtimeScene.getObjects(\"Player\"), hearths = runtimeScene.getObjects(\"Hub_Hearth\");",
  "const crackle = sm.getSoundOnChannel(S.hearth.channel);",
  "if (crackle && players.length && hearths.length) {",
  "  const d = Math.abs(players[0].getCenterXInScene() - hearths[0].getCenterXInScene());",
  "  const k = Math.max(0, Math.min(1, (S.hearth.far - d) / (S.hearth.far - S.hearth.near)));",
  "  const out = Math.min(DECAY.max, Math.floor(runtimeScene.getGame().getVariables().get(\"BrandCount\").getAsNumber() / DECAY.perBrands));",
  "  crackle.setVolume(S.hearth.volume / 100 * (0.08 + 0.92 * k * k) * DECAY.fire[out]); // (a dying hearth crackles less, and none once it is out)",
  "}",
  "st.bell -= dt;",
  "if (st.bell <= 0) { sm.playSound(S.bell.file, false, S.bell.volume, 0.97 + Math.random() * 0.06); st.bell = S.bell.every[0] + Math.random() * (S.bell.every[1] - S.bell.every[0]); }"
];
const M = HUB.music;
const musicJs = [
  "// Hub music: " + M.title + ". One long file (about 4 minutes) that loops.",
  "// It plays as a sound, not music: sounds are decoded up front and start at once, while music streams.",
  "// The next scene stops it (Stop sounds on startup). Generated by tools/hub/build.js from tools/hub/hub.js: edit there and rebuild.",
  "const FILE = " + JSON.stringify(M.file) + ";",
  "const VOLUME = " + M.volume + "; // 0 to 100, like the fight music.",
  "const CHANNEL = " + M.channel + ";",
  "if (runtimeScene.__hubMusicStarted) return;",
  "runtimeScene.__hubMusicStarted = true;",
  "runtimeScene.getGame().getSoundManager().playSoundOnChannel(FILE, CHANNEL, true, VOLUME, 1);"
];
// The cat tree gate's extras (scratches, yarn ball, purr): the runtime text with a CFG line in front, comment lines dropped.
const catGateCfg = { saveKey: "SoulRush.progress", scene: "Cat_Fight", ground: HUB.gates.find(g => g.label === "Ferocious Beast").ground, purrs: [1, 2].map(k => "assets/Sfx/cat/purr_" + k + ".wav") };
const catGateJs = ("const CFG = " + JSON.stringify(catGateCfg) + ";\n" + fs.readFileSync(P("tools/hub/cat_gate.runtime.js"), "utf8").split(/\r?\n/).filter(l => !/^\/\//.test(l)).join("\n")).split("\n");
d.events.push(
  comment("Hub music: " + M.title + " (" + M.credit + "). It loops."),
  jsEvent(musicJs),
  comment("Hub ambience: fog drifts and dust motes float in the candlelight. The pieces are in the \"Hub pieces\" folder; their layout is in tools/hub/hub.js."),
  jsEvent(ambience),
  comment("Hub gates: the boss gates open one at a time (Order). Walk up to the next one and press F to awaken it (a short camera move shows it waking); F at an awakened gate enters it. A beaten boss's gate shows its completed art. Back from a win, the player starts at that gate, and a newly beaten boss's gate plays a defeat cutscene (with a low gong it cuts to its completed art). Progress is saved in local storage; starting over at the bench wipes it."),
  jsEvent(gatesJs),
  comment("Hub crow: two crows live on each torii gate, never closer than a set gap. They perch, hop along the beam, vanish and reappear as dust, and one caws roughly every 15 s."),
  jsEvent(crowJs),
  comment("Cat tree extras: claw scratch marks on the posts, one group for every lost attempt at the cat fight (progress.attempts, written by the death menu); a ball of yarn that rolls away when the player runs past it; a placeholder purr when the player is near the gate while it is awake. Source: tools/hub/cat_gate.runtime.js."),
  jsEvent(catGateJs));

const LIGHTS = {};
for (const it of HUB.items) if (it.light) LIGHTS[it.name] = it.light;
const lightsJs = [
  "// Hub lights. Generated by tools/hub/build.js from the light entries in tools/hub/hub.js: edit there and rebuild.",
  "// At scene start every light source instance gets its glows (Hub_Light_Glow, additive, tinted). Each frame the glows",
  "// follow their source and flicker, and embers rise from the fires. Moving or copying a light in the editor moves its glow.",
  "const LIGHTS = " + JSON.stringify(LIGHTS) + ";",
  "// The hall decays with the player's brands (hub.js, DECAY): darker tints, a weaker hearth, lights going out, dimmer moonbeams.",
  "const DECAY = " + JSON.stringify(HUB.decay) + ";",
  "const level = Math.min(DECAY.max, Math.floor(runtimeScene.getGame().getVariables().get(\"BrandCount\").getAsNumber() / DECAY.perBrands));",
  "const GLOW_Z = 1500; // Above the floor tiles (1000), so the light falls on them too.",
  "const st = runtimeScene.__hubLights || (runtimeScene.__hubLights = { t: 0, glows: [], embers: [], sources: [] });",
  "const dt = Math.min(0.05, runtimeScene.getElapsedTime() / 1000);",
  "st.t += dt;",
  "if (!st.ready) {",
  "  st.ready = true;",
  "  for (const name in LIGHTS) for (const [rank, o] of runtimeScene.getObjects(name).slice().sort((a, b) => a.getX() - b.getX()).entries()) {",
  "    // Which ordinary lights go out first: a fixed scatter by place along the hall, so the same ones stay out as the decay rises.",
  "    o.__out = ((rank + 1) * 0.6180339) % 1;",
  "    if (name === \"Hub_Hearth_Fire\") o.__base = { x: o.getX(), y: o.getY(), w: o.getWidth(), h: o.getHeight() };",
  "    // Animated fires start on a random frame, so they don't all flicker in step.",
  "    if (o.getAnimationFrameCount && o.getAnimationFrameCount() > 1) o.setAnimationFrame(Math.floor(Math.random() * o.getAnimationFrameCount()));",
  "    for (const L of LIGHTS[name]) {",
  "      const g = runtimeScene.createObject(\"Hub_Light_Glow\");",
  "      if (!g) continue;",
  "      g.setLayer(o.getLayer());",
  "      g.setZOrder(GLOW_Z);",
  "      g.setBlendMode(1); // Additive.",
  "      g.setColor(L.color.join(\";\"));",
  "      const e = { g: g, o: o, L: L, name: name, phase: Math.random() * 100, sc: 1, dead: false };",
  "      st.glows.push(e);",
  "      if (L.embers) st.sources.push({ o: o, L: L, carry: 0, e: e });",
  "    }",
  "  }",
  "  // Embers are tiny PIXI sprites on the Background layer, drawn above the glows.",
  "  const layer = runtimeScene.getLayer(\"Background\");",
  "  st.container = new PIXI.Container();",
  "  st.container.zIndex = GLOW_Z + 10;",
  "  layer.getRenderer().getRendererObject().addChild(st.container);",
  "  const dot = new PIXI.Graphics();",
  "  dot.beginFill(0xffffff, 1); dot.drawRect(0, 0, 2, 2); dot.endFill();",
  "  st.texture = runtimeScene.getGame().getRenderer().getPIXIRenderer().generateTexture(dot);",
  "}",
  "// Flicker: two quick waves and a slow breath, different for every glow.",
  "for (const e of st.glows) {",
  "  const k = 0.84 + 0.07 * Math.sin(st.t * 9.3 + e.phase) + 0.05 * Math.sin(st.t * 23.1 + e.phase * 1.7) + 0.04 * Math.sin(st.t * 1.3 + e.phase);",
  "  // Decay: the hearth burns smaller (its flame shrinks onto its logs); the other ordinary lights dim and, scattered along the hall, go out.",
  "  // Gate art (a light with states) is not touched: the gates keep their own light.",
  "  let decayK = 1;",
  "  e.sc = 1; e.dead = false;",
  "  if (e.name === \"Hub_Hearth_Fire\") {",
  "    e.sc = decayK = DECAY.fire[level];",
  "    e.dead = e.sc <= 0; e.o.hide(e.dead); // At the last level the hearth is out: no flame, no glow, no embers, no crackle.",
  "    if (!e.dead) { const b = e.o.__base; e.o.setScale(e.sc); e.o.setPosition(b.x + b.w * (1 - e.sc) / 2, b.y + b.h * (1 - e.sc)); }",
  "  } else if (!e.L.states) {",
  "    decayK = DECAY.glow[level]; e.dead = e.o.__out < DECAY.out[level];",
  "    if (e.name.indexOf(\"_Fire\") > 0) e.o.hide(e.dead); // A torch's flame goes out with its light.",
  "  }",
  "  const r = e.L.r * e.sc * (0.96 + 0.05 * k);",
  "  e.g.setWidth(r * 2); e.g.setHeight(r * 2);",
  "  e.g.setX(e.o.getX() + e.L.x * e.sc - r); e.g.setY(e.o.getY() + e.L.y * e.sc - r);",
  "  // A light with states (gate art) shines only as much as the gate's shown state allows (set by the gates event).",
  "  const stateK = e.L.states ? e.L.states[e.o.getVariables().get(\"Shown\").getAsString()] || 0 : 1;",
  "  e.g.setOpacity(e.dead ? 0 : 255 * e.L.strength * k * stateK * decayK);",
  "}",
  "// Decay: the backdrop and the furniture darken and cool with each level (set once per level, and again after Start over).",
  "// Tile maps (Ruins_Tiles, the floor) have no setColor, so they get the same tint as a colour filter (rgb 255;255;255 removes it).",
  "const tint = function (o, rgb) {",
  "  if (typeof o.setColor === \"function\") { o.setColor(rgb.join(\";\")); return; }",
  "  try {",
  "    const ro = o.getRendererObject && o.getRendererObject();",
  "    if (!ro || typeof PIXI === \"undefined\" || !PIXI.ColorMatrixFilter) return;",
  "    const keep = (ro.filters || []).filter(function (f) { return !f.__decayTint; });",
  "    if (rgb[0] >= 255 && rgb[1] >= 255 && rgb[2] >= 255) { ro.filters = keep.length ? keep : null; return; }",
  "    const f = new PIXI.ColorMatrixFilter(); f.__decayTint = true;",
  "    f.matrix = [rgb[0] / 255, 0, 0, 0, 0, 0, rgb[1] / 255, 0, 0, 0, 0, 0, rgb[2] / 255, 0, 0, 0, 0, 0, 1, 0];",
  "    ro.filters = keep.concat([f]);",
  "  } catch (e) { /* no tint rather than a crash */ }",
  "};",
  "if (st.tintLevel !== level) {",
  "  st.tintLevel = level;",
  "  for (const name of DECAY.farObjects) for (const o of runtimeScene.getObjects(name)) tint(o, DECAY.far[level]);",
  "  for (const name in DECAY.show) for (const o of runtimeScene.getObjects(name)) o.hide(level < DECAY.show[name][0] || level > DECAY.show[name][1]); // Banners, ruin props and damage appear as the hall decays (some give way to a worse look).",
  "  for (let v = 0; v < 3; v++) for (const o of runtimeScene.getObjects(\"Hub_Window_Dirt_\" + v)) o.setOpacity(255 * DECAY.dirt[level]); // The glass gets dirtier.",
  "  for (const name of DECAY.nearObjects) for (const o of runtimeScene.getObjects(name)) tint(o, DECAY.near[level]);",
  "  if (DECAY.fire[level] <= 0) for (const o of runtimeScene.getObjects(\"Hub_Hearth\")) tint(o, DECAY.hearthOut); // The logs go cold and dark.",
  "}",
  "// God rays: moonlight through the windows, additive and pale blue, slowly breathing.",
  "runtimeScene.getObjects(\"Hub_God_Ray\").forEach(function (o, i) {",
  "  if (!o.__rayReady) { o.__rayReady = true; o.setBlendMode(1); o.setColor(\"170;195;240\"); }",
  "  o.setOpacity(255 * DECAY.rays[level] * (0.11 + 0.05 * Math.sin(st.t * 0.35 + i * 1.9) + 0.02 * Math.sin(st.t * 1.1 + i)));",
  "});",
  "// Embers: a few per second per fire, rising, drifting and cooling from yellow to red before they fade.",
  "for (const s of st.sources) {",
  "  if (!s.e.dead) s.carry += dt * 5 * s.L.embers * (s.e.name === \"Hub_Hearth_Fire\" ? DECAY.fire[level] : 1); // (a weaker hearth throws fewer embers)",
  "  while (s.carry >= 1) {",
  "    s.carry -= 1;",
  "    const p = new PIXI.Sprite(st.texture);",
  "    st.container.addChild(p);",
  "    st.embers.push({ p: p, x: s.o.getX() + s.L.x * s.e.sc + (Math.random() - 0.5) * 18, y: s.o.getY() + s.L.y * s.e.sc + (Math.random() - 0.5) * 10,",
  "      vx: (Math.random() - 0.5) * 24, vy: -40 - Math.random() * 45, life: 0, max: 1.4 + Math.random() * 1.8, ph: Math.random() * 6 });",
  "  }",
  "}",
  "for (let i = st.embers.length - 1; i >= 0; i--) {",
  "  const e = st.embers[i];",
  "  e.life += dt;",
  "  if (e.life >= e.max) { st.container.removeChild(e.p); e.p.destroy(); st.embers.splice(i, 1); continue; }",
  "  const t = e.life / e.max;",
  "  e.vx += Math.sin(st.t * 3 + e.ph) * 14 * dt;",
  "  e.x += e.vx * dt; e.y += e.vy * dt;",
  "  e.p.x = Math.round(e.x); e.p.y = Math.round(e.y);",
  "  e.p.tint = t < 0.35 ? 0xffd27a : t < 0.7 ? 0xff8a3c : 0xc8401c;",
  "  e.p.alpha = (1 - t) * (0.6 + 0.4 * Math.sin(e.life * 20 + e.ph));",
  "}"
];
// The spared bosses: tools/hub/spared.runtime.js after its CFG (HUB.spared, the floor and each move's length); its heading comments stay out of the scene.
const sparedJs = ("const CFG = " + JSON.stringify(Object.assign({}, SP, { floor: HUB.floor, lengths: spareLengths })) + ";\n// Generated by tools/hub/build.js from tools/hub/spared.runtime.js. Edit that and rebuild.\n" +
  fs.readFileSync(path.join(__dirname, "spared.runtime.js"), "utf8").split(/\r?\n/).filter(l => !/^\/\//.test(l)).join("\n")).split("\n");
// The hall's other cats: tools/hub/strays.runtime.js after its CFG (HUB.strays); its heading comments stay out of the scene.
const straysJs = ("const CFG = " + JSON.stringify(Object.assign({}, HUB.strays, { decayKeep: HUB.decay.strays, perBrands: HUB.decay.perBrands })) + ";\n// Generated by tools/hub/build.js from tools/hub/strays.runtime.js. Edit that and rebuild.\n" +
  fs.readFileSync(path.join(__dirname, "strays.runtime.js"), "utf8").split(/\r?\n/).filter(l => !/^\/\//.test(l)).join("\n")).split("\n");
const catJs = [
  "// Generated by tools/hub/build.js from hub.js (CAT). The befriended Cat sits at one of its spots, chosen at random when the hub loads (never the same twice in a row).",
  "const CAT = " + JSON.stringify(HUB.cat) + ";",
  "const progress = (runtimeScene.__hubGates || {}).progress;",
  "const st = runtimeScene.__hubCat || (runtimeScene.__hubCat = { o: null });",
  "const friend = !!(progress && progress.beaten && (progress.beaten.Cat_Friend || progress.beaten.Cat_Fight_Spared));",
  "if (!friend) { if (st.o) { st.o.hide(true); } return; }",
  "if (!st.o) {",
  "  const game = runtimeScene.getGame();",
  "  let i = Math.floor(Math.random() * CAT.spots.length);",
  "  if (CAT.spots.length > 1 && i === game.__hubCatSpot) i = (i + 1 + Math.floor(Math.random() * (CAT.spots.length - 1))) % CAT.spots.length;",
  "  game.__hubCatSpot = i;",
  "  const s = CAT.spots[i], o = runtimeScene.createObject(\"Hub_Cat\");",
  "  if (o) {",
  "    o.setAnimationName(s.anim); o.setScale(CAT.scale); o.flipX(!!s.flip); o.setPosition(s.x, s.y); o.setLayer(\"Background\"); o.setZOrder(s.z || CAT.z); // On the furniture's layer, just behind it (the player is in front of all of it).",
  "    st.o = o;",
  "  }",
  "}",
  "if (st.o) st.o.hide(false);"
];
d.events.push(
  comment("Hub lights: the hearth, torches, candles, candelabras, chandeliers and gate art glow and flicker, embers rise from the fires, and the god rays breathe. Each light source object brings its own glow, so lights can be moved or copied in the editor."),
  jsEvent(lightsJs),
  comment("Hub interactions: F at the bench rests, at the keeper speaks, at the lectern reads, at the training dummy offers practice. Trophy relics appear once their boss is beaten."),
  jsEvent(interactJs),
  comment("Hub cat: once the Cat has become the player's friend (the hidden ending of its fight; progress.beaten.Cat_Friend), it sits in the hall, at a different one of its spots (hub.js, CAT) each time the hub loads."),
  jsEvent(catJs),
  comment("Hub spared: a boss shown mercy (progress.beaten.<scene>_Spared) comes to the hall and practises by its gate with its own fight sheet: it idles, walks about and goes through its moves; the Leaf Ranger's bow shot looses an arrow. Scenery only. Source: tools/hub/spared.runtime.js and hub.js (SPARED)."),
  jsEvent(sparedJs),
  comment("Hub strays: the hall's other cats, scenery only. A couple sit about the cat tree and one or two wander the hall; which coats, where and doing what is drawn afresh each time the hub loads. Source: tools/hub/strays.runtime.js and hub.js (STRAYS)."),
  jsEvent(straysJs),
  comment("Hub sounds: the hearth crackles louder as the player nears it, and a distant bell rings now and then."),
  jsEvent(soundsJs));

// 6. Keep the IDs of anything unchanged since the last build, so a rebuild only shows real changes in git.
const signature = node => JSON.stringify(node, (k, v) => (k === "persistentUuid" ? undefined : v));
const pool = new Map();
const collect = n => { if (Array.isArray(n)) n.forEach(collect); else if (n && typeof n === "object") {
  if (n.persistentUuid) { const s = signature(n); if (!pool.has(s)) pool.set(s, []); pool.get(s).push(n.persistentUuid); }
  for (const k of Object.keys(n)) collect(n[k]); } };
collect(before);
const reuse = n => { if (Array.isArray(n)) n.forEach(reuse); else if (n && typeof n === "object") {
  if (n.persistentUuid) { const list = pool.get(signature(n)); if (list && list.length) n.persistentUuid = list.shift(); }
  for (const k of Object.keys(n)) reuse(n[k]); } };
reuse(d);
save(F, d);

// 7. Project resources: the hub images and atlas in, the untinted atlas out.
const p = load("Soul Rush.json");
const images = new Set([ATLAS, GLOW, ...Array.from({ length: 10 }, (_, i) => H_SPARED + "ranger_stab_" + (i + 1) + ".png"), ...HUB.items.flatMap(i => i.animations ? i.animations.flatMap(a => a.frames) : i.frames || [i.img])]);
p.resources.resources = p.resources.resources.filter(r => r.name !== OLD_ATLAS && !(r.name.startsWith("assets/backgrounds/hub/") && !images.has(r.name)));
for (const img of images) if (!p.resources.resources.some(r => r.name === img))
  p.resources.resources.push({ file: img, kind: "image", metadata: "", name: img, smoothed: false, userAdded: true });
// The music, preloaded as sounds so it starts at once.
// Hub sounds no longer in hub.js are dropped.
const soundFiles = new Set(Object.values(HUB.sounds).flatMap(x => x.files || [x.file]));
// Hub music files no longer in use (earlier tracks) are dropped too, so they aren't preloaded. The main menu's own track
// (Cathedral of Ashes, tools/menu/build.js) shares the name prefix and is kept.
const KEEP_MUSIC = new Set([M.file, "assets/Music/cathedral_of_ashes.ogg"]);
p.resources.resources = p.resources.resources.filter(r => !r.name.startsWith("assets/Music/cathedral_") || KEEP_MUSIC.has(r.name));
p.resources.resources = p.resources.resources.filter(r => !r.name.startsWith("assets/Sfx/hub/") || soundFiles.has(r.name));
for (const f of [M.file, ...soundFiles]) {
  const have = p.resources.resources.find(r => r.name === f), want = { file: f, kind: "audio", metadata: "", name: f, preloadAsMusic: false, preloadAsSound: true, preloadInCache: false, userAdded: true };
  if (have) Object.assign(have, want); else p.resources.resources.push(want);   // in place: moving it would reorder the list in git
}
// BossesBeaten: the global structure Combat_Shared fills in when a boss falls, read by the hub gates.
if (!p.variables.some(v => v.name === "BossesBeaten")) p.variables.push({ name: "BossesBeaten", persistentUuid: uuid(), type: "structure", children: [] });
// BrandCount, MercyCount, BossCount: worked out by the hub gates script from the saved progress, read by the fights (docs/design-brand-mercy.md).
for (const name of ["BrandCount", "MercyCount", "BossCount", "BonusLives"]) if (!p.variables.some(v => v.name === name)) p.variables.push({ name, persistentUuid: uuid(), type: "number", value: 0 });
// PowersOwned, LoadoutSlot1 to 3 and LoadoutDodge: the powers the player owns and has equipped, worked out by the hub gates script (tools/powers/powers.js).
for (const [name, value] of [["MercyCapstone", ""], ["BrandCapstone", ""], ["BrandTier1", ""], ["PowersOwned", ""], ["LoadoutSlot1", ""], ["LoadoutSlot2", ""], ["LoadoutSlot3", ""], ["LoadoutDodge", "roll"]]) if (!p.variables.some(v => v.name === name)) p.variables.push({ name, persistentUuid: uuid(), type: "string", value });
save("Soul Rush.json", p);
console.log("HUB_Area:", HUB.items.length, "piece types,", HUB.tiles.length, "tile pieces,", HUB.gates.length, "gates | images:", images.size);
