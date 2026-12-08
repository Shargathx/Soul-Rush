// Kindred, the Mercy tree's tier VI (docs/design-brand-mercy.md): a spirit of a spared boss strikes the boss. Close GDevelop first.
// Usage: node tools/kindred/build.js (after tools/composure/build.js). Safe to run again; it only adds and replaces its own parts. It
//   1. declares the Player's variables (KindredNeed, KindredMaxUses, KindredFrac and the flags the script and events share);
//   2. makes a global object per spirit (Kindred_<boss>): the boss's strike animation from its fight scene, recoloured gold, into assets/Kindred/;
//   3. puts the script (kindred.js, with the spirits' sizes filled in) and its events into Combat_Shared after the Composure script.
const fs = require("fs");
const path = require("path");
const L = require("../bosses/lib.js");
const png = require("../bosses/png.js");
const { hitEffects } = require("../brand/hitfx.js");

const P = "Player.Variable";
// [spared flag, object made here, source scene file, source object, source animation, strike frame, scale in its fight, which way the sheet faces, first frame played (default 0)]
// The strike frames are a first guess (where the blow or the shot leaves): tune them in a playtest.
const SPIRITS = [
  ["Samurai_Fight_Spared", "Kindred_Samurai", "samurai_fight.json", "Samurai_NPC", "Samurai_Attack", 3, 8 / 3, 1],
  ["Leaf_Ranger_Fight_Spared", "Kindred_Ranger", "leaf_ranger_fight.json", "Leaf_Ranger", "Ranger_2_atk", 8, 2, 1],
  ["Fire_Knight_Fight_Spared", "Kindred_FireKnight", "fire_knight_fight.json", "Fire_Knight", "FK_sp_atk", 11, 2, 1],
  ["Gunslinger_Spared", "Kindred_Gunslinger", "gunslinger.json", "Gunslinger_NPC", "attack_shotgun", 14, 0.543, -1, 8],   // (fires on 14, as the Shade's ghost does; the start of the raise is skipped)
  ["Bladekeeper_Fight_Spared", "Kindred_Bladekeeper", "bladekeeper_fight.json", "Bladekeeper", "atk1", 3, 2, 1],
  ["Cat_Fight_Spared", "Kindred_Cat", "cat_fight.json", "Cat", "pounce", 5, 7, 1],
  ["Boss_Necromancer_Spared", "Kindred_Necromancer", "boss_necromancer.json", "Necromancer", "Cast", 8, 3, 1]
];
const DIR = "assets/Kindred/";
// Gold, not the Shade's violet: every frame's brightness is mapped onto a warm ramp (dark amber to near white), the alpha kept.
const RAMP = [[0, [70, 40, 10]], [0.5, [225, 165, 70]], [1, [255, 250, 228]]];
function gold(im) {
  const out = { w: im.w, h: im.h, data: Buffer.from(im.data) };
  for (let i = 0; i < out.data.length; i += 4) {
    if (out.data[i + 3] === 0) continue;
    const t = (0.299 * out.data[i] + 0.587 * out.data[i + 1] + 0.114 * out.data[i + 2]) / 255, hi = t < 0.5 ? 1 : 2, a = RAMP[hi - 1], c = RAMP[hi], u = (t - a[0]) / (c[0] - a[0]);
    for (let q = 0; q < 3; q++) out.data[i + q] = Math.round(a[1][q] + (c[1][q] - a[1][q]) * u);
  }
  return out;
}

const project = L.readJson("Soul Rush.json");
const RES = {}; for (const r of project.resources.resources) RES[r.name] = r.file;

// 1. The Player's variables.
const player = project.objects.find(o => o.name === "Player");
for (const v of L.variables({ KindredNeed: 4, KindredMaxUses: 3, KindredFrac: 0.08, KindredFire: 0, KindredX: 0, KindredY: 0, KindredStrike: 0, KindredSrcX: 0 }))
  if (!player.variables.some(x => x.name === v.name)) player.variables.push(v);

// 2. The spirits.
const specs = [], files = [];
for (const [flag, name, scene, from, anim, strike, scale, native, first] of SPIRITS) {
  const src = L.readJson("layouts/" + scene).objects.find(o => o.name === from);
  if (!src) throw new Error(from + " is not in " + scene);
  const a = src.animations.find(x => x.name === anim); if (!a) throw new Error(from + " has no animation " + anim);
  const dir = a.directions[0], folder = DIR + name.replace("Kindred_", "") + "/";
  fs.mkdirSync(path.join(L.ROOT, folder), { recursive: true });
  let W = 0, H = 0, feet = 0, l = Infinity, r = -Infinity;
  const frames = dir.sprites.map((s, i) => {
    const im = png.decode(path.join(L.ROOT, RES[s.image] || s.image)), file = folder + "strike_" + (i + 1) + ".png";
    W = im.w; H = im.h;
    for (let y = 0; y < im.h; y++) for (let x = 0; x < im.w; x++) if (im.data[(y * im.w + x) * 4 + 3] > 40) {
      feet = Math.max(feet, y);
      if (i === 0) { l = Math.min(l, x); r = Math.max(r, x); }            // The body's columns in the first (wind-up) frame.
    }
    png.encode(gold(im), path.join(L.ROOT, file)); files.push(file);
    return { image: file, origin: [s.originPoint.x, s.originPoint.y], mask: null, points: {} };
  });
  if (strike >= frames.length) throw new Error(name + ": strike frame " + strike + " is past its " + frames.length + " frames");
  const obj = L.spriteObject(name, {}, [L.animation("strike", frames, dir.timeBetweenFrames, false)]);
  const at = project.objects.findIndex(o => o.name === name);
  if (at >= 0) { obj.persistentUuid = project.objects[at].persistentUuid; project.objects[at] = obj; } else project.objects.push(obj);
  specs.push({ flag, obj: name, frames: frames.length, first: first || 0, dt: dir.timeBetweenFrames, strike, native, scale, W, H, cc: (l + r) / 2, feet });
}
L.registerImages(project, files);
L.addToFolder(project.objectsFolderStructure, "Kindred", SPIRITS.map(s => s[1]));
L.writeJson("Soul Rush.json", project);

// 3. The script and its events in Combat_Shared.
const code = fs.readFileSync(path.join(__dirname, "kindred.js"), "utf8").replace("/*SPIRITS*/[]", JSON.stringify(specs));
const cs = L.readJson("externalEvents/combat_shared.json");
const flag = (name, v) => L.cond("NumberObjectVariable", ["Player", name, "=", String(v)]);
const open = () => [L.cond("BooleanObjectVariable", ["Enemy", "Invulnerable", "False", ""]), L.cond("BooleanObjectVariable", ["Enemy", "IsPostureBroken", "False", ""])];
L.removeBlocks(cs.events, "Kindred");
L.insertAfter(cs.events, "Composure:", [
  L.comment("Kindred (the Mercy tree's tier VI): with 6 spared and Kindred taken at the altar, perfect deflects fill a gauge (KindredNeed); once it is full the next perfect deflect sends a gold spirit of a spared boss (a shuffled bag) to strike the boss. Up to KindredMaxUses a fight. The script (tools/kindred/kindred.js) keeps the gauge and the spirit; the events below find the boss and do the strike. Not in the tutorial or the hub."),
  L.jsEvent(code),
  L.comment("Kindred: the full gauge asks for a spirit (KindredFire 1). If the boss can be struck (not invulnerable, not posture-broken), tell the script where it is and let the spirit come (KindredFire 2)."),
  L.standard([flag("KindredFire", 1), ...open()], [
    L.act("SetNumberObjectVariable", ["Player", "KindredX", "=", "Enemy.CenterX()"]),
    L.act("SetNumberObjectVariable", ["Player", "KindredY", "=", "Enemy.CenterY()"]),
    L.act("SetNumberObjectVariable", ["Player", "KindredFire", "=", "2"])], []),
  L.comment("Kindred: no boss could be struck: the request lapses and the gauge stays full for the next perfect deflect."),
  L.standard([flag("KindredFire", 1)], [L.act("SetNumberObjectVariable", ["Player", "KindredFire", "=", "0"])], []),
  L.comment("Kindred: the spirit's blow lands. KindredFrac of the boss's max HP for the life, never the last point (a spirit never takes a life), no posture; the boss flinches (JustStaggered), the free punish. A hit's hit-stop and shake, and the player's hit sound and blood from the spirit's side."),
  L.standard([flag("KindredStrike", 1), ...open()], [
    L.act("SetNumberObjectVariable", ["Enemy", "Health", "=", `max(min(Enemy.Variable(Health), 1), Enemy.Variable(Health) - Enemy.Variable(MaxHealth) * ${P}(KindredFrac))`]),
    L.act("SetBooleanObjectVariable", ["Enemy", "JustStaggered", "True", ""]),
    L.act("SetNumberObjectVariable", ["Player", "HitStopLeft", "=", `max(${P}(HitStopLeft), ${P}(HitStopHit))`]),
    L.act("SetNumberObjectVariable", ["Player", "ShakeLeft", "=", `${P}(ShakeTime)`]),
    L.act("SetNumberObjectVariable", ["Player", "ShakeStrength", "=", `max(${P}(ShakeStrength), ${P}(ShakeHit))`])], hitEffects(cs, `${P}(KindredSrcX)`)),
  L.comment("Kindred: clear the strike flag (also when the boss could not be struck any more)."),
  L.standard([flag("KindredStrike", 1)], [L.act("SetNumberObjectVariable", ["Player", "KindredStrike", "=", "0"])], [])
], "run tools/composure/build.js first");
L.writeJson("externalEvents/combat_shared.json", cs);
console.log("Kindred written (" + specs.length + " spirits).");
