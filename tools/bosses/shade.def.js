// The Shade: what tools/bosses/build.js needs to make the fight (docs/design-shade.md). It is the player's own silhouette: every frame is a
// frame of the Player object, recoloured by tools/fx/shade_look.js (black with a violet rim and red eyes) and moved into a 140x80 canvas so the
// body sits on the middle line (the player's body is off-centre in his 120x80 frames, and a mirrored sprite turns round its centre).
// The fight is in HUB_Shade, a copy of the decayed hub (tools/bosses/shade.scene.js).
const fs = require("fs");
const path = require("path");
const L = require("./lib.js");
const { readPng, writePng } = require("../fx/gunslinger_png.js");
const { shade } = require("../fx/shade_look.js");
const spearKit = require("../fx/shade_throw.js");   // the spear that forms above its head (Shade_Spear: frames and timings)
const png = require("./png.js");
const slashKit = require("../fx/cat_slash.js");   // the Cat's red claw streaks, for its ghost's claws
const glint = require("../fx/cat_glint.js");   // the Cat's own eye glint (Yellow), reused for the Shade's tell: same pictures, from the Cat's folder

const DIR = "assets/Enemies/Shade/";
// Copy some animations of an object of another scene as a new object: the same pictures and origin points, no collision mask. wanted: [animation name in the source, name here].
// The ghosts are purple (they are shades of the bosses, not the bosses): every frame is recoloured here, its brightness mapped onto a violet ramp (dark to light), the alpha kept, and the
// pure reds of the Gunslinger and the Samurai (eyes, the blade's glint: tells) left alone. Written to assets/Enemies/Shade/ghost/<source object>/.
const KEEP_RED = ["Gunslinger_NPC", "Samurai_NPC"];   // (their red glints are tells)
const RAMP = [[0, [40, 20, 90]], [0.5, [150, 100, 225]], [1, [250, 240, 255]]];
function violet(im, keepRed) {
  const out = { w: im.w, h: im.h, data: Buffer.from(im.data) };
  for (let i = 0; i < out.data.length; i += 4) {
    const r = out.data[i], g = out.data[i + 1], b = out.data[i + 2]; if (out.data[i + 3] === 0) continue;
    if (keepRed && r > 200 && g < 90 && b < 90) continue;
    const t = (0.299 * r + 0.587 * g + 0.114 * b) / 255, hi = t < 0.5 ? 1 : 2, a = RAMP[hi - 1], c = RAMP[hi], u = (t - a[0]) / (c[0] - a[0]);
    for (let q = 0; q < 3; q++) out.data[i + q] = Math.round(a[1][q] + (c[1][q] - a[1][q]) * u);
  }
  return out;
}
let RES = null;
function resFile(name) { if (!RES) { RES = {}; for (const r of L.readJson("Soul Rush.json").resources.resources) RES[r.name] = r.file; } return RES[name] || name; }
function copyAnimations(layoutFile, objectName, wanted) {
  const src = JSON.parse(fs.readFileSync(path.join(L.ROOT, "layouts", layoutFile), "utf8")).objects.find(o => o.name === objectName);
  if (!src) throw new Error(objectName + " is not in " + layoutFile);
  return wanted.map(([from, to, loop]) => {
    const a = src.animations.find(x => x.name === from); if (!a) throw new Error(objectName + " has no animation " + from);
    const dir = a.directions[0];
    const folder = DIR + "ghost/" + objectName + "/"; fs.mkdirSync(path.join(L.ROOT, folder), { recursive: true });
    return L.animation(to, dir.sprites.map((s, i) => {
      const file = folder + to + "_" + (i + 1) + ".png";
      png.encode(violet(png.decode(path.join(L.ROOT, resFile(s.image))), KEEP_RED.includes(objectName)), path.join(L.ROOT, file));
      return { image: file, origin: [s.originPoint.x, s.originPoint.y], mask: null, points: {} };
    }), dir.timeBetweenFrames, !!loop);
  });
}
// The pellet is the pistol parry's tracer (tools/powers/runtime.js) as a picture: a white-hot streak (orange glow, gold, white core) that thins to a tail behind a bright head, flying to the right.
function tracerFrame() {
  const W = 40, H = 11, img = { w: W, h: H, data: Buffer.alloc(W * H * 4) }, cy = 5;
  const put = (x, y, c, a) => { if (y < 0 || y >= H) return; const p = (y * W + x) * 4; img.data[p] = c[0]; img.data[p + 1] = c[1]; img.data[p + 2] = c[2]; img.data[p + 3] = Math.max(img.data[p + 3], Math.round(255 * a)); };
  for (let x = 0; x < W; x++) {
    const t = x / (W - 1), fade = 0.15 + 0.85 * t;
    for (const [half, col, al] of [[1 + 3.6 * t, [240, 128, 40], 0.45], [0.6 + 1.7 * t, [255, 214, 90], 0.85], [0.5 + 0.5 * t, [255, 252, 230], 1]])
      for (let y = Math.ceil(cy - half); y <= Math.floor(cy + half); y++) put(x, y, col, al * fade);
  }
  const file = DIR + "ghost/Ghost_Pellet.png"; fs.mkdirSync(path.join(L.ROOT, DIR + "ghost"), { recursive: true }); png.encode(img, path.join(L.ROOT, file));
  return { image: file, origin: [W / 2, cy], mask: null, points: {} };
}
function ghostObjects(hitVars) {
  const ranger = L.spriteObject("Ghost_Ranger", {}, copyAnimations("leaf_ranger_fight.json", "Leaf_Ranger", [["Ranger_idle", "idle", true], ["Ranger_2_atk", "shot"]]));
  const arrow = L.spriteObject("Ghost_Arrow", Object.assign({}, hitVars, { IsMelee: false }), copyAnimations("leaf_ranger_fight.json", "Ranger_Arrow", [["FlyR", "FlyR"], ["FlyL", "FlyL"]]));
  // The other four (docs/design-shade.md): each is the boss's own sheet from its fight scene, and shade.js (GHOSTS) knows how big it is drawn and where its body sits in the frame.
  const samurai = L.spriteObject("Ghost_Samurai", {}, copyAnimations("samurai_fight.json", "Samurai_NPC", [["Idle", "idle", true], ["Samurai_Dash_QuickDraw", "draw"], ["Samurai_Passing_Dash_Attack", "pass"]]));
  const knight = L.spriteObject("Ghost_FireKnight", {}, copyAnimations("fire_knight_fight.json", "Fire_Knight", [["FK_idle", "idle", true], ["FK_sp_atk", "blast"]]));
  const gunslinger = L.spriteObject("Ghost_Gunslinger", {}, copyAnimations("gunslinger.json", "Gunslinger_NPC", [["idle", "idle", true], ["attack_shotgun", "shotgun"]]));
  const pellet = L.spriteObject("Ghost_Pellet", Object.assign({}, hitVars, { IsMelee: false }), [L.animation("Fly", [tracerFrame()], 1, true)]);
  const cat = L.spriteObject("Ghost_Cat", {}, copyAnimations("cat_fight.json", "Cat", [["idle", "idle", true], ["pounce", "pounce"], ["atk1", "atk1"], ["atk2", "atk2"], ["atk3", "atk3"]]));
  // The red warning (the Samurai's grab warning, 20x20, four frames): above the one whose attack cannot be deflected.
  const warnFrames = [1, 2, 3, 2].map(n => ({ image: "assets/Enemies/Samurai/Grab/Grab_Warning" + n + ".png", origin: [0, 0], mask: null, points: {} }));
  const warning = L.spriteObject("Shade_Warning", {}, [L.animation("Warning", warnFrames, 0.08, true)]);
  const keeper = L.spriteObject("Ghost_Bladekeeper", {}, copyAnimations("bladekeeper_fight.json", "Bladekeeper", [["idle", "idle", true], ["jump", "jump"], ["airAtk", "dive"]]));
  // the Cat's slash pictures (already cut for the Cat, see tools/fx/cat_slash.js): visual only
  const slashFrames = kind => Array.from({ length: slashKit.FRAMES }, (_, i) => ({ image: "assets/Enemies/Cat/fx/slash_" + kind.toLowerCase() + "/Cat_slash_" + kind.toLowerCase() + "_" + (i + 1) + ".png", origin: [slashKit.W / 2, slashKit.H / 2], mask: null, points: {} }));
  const slashObj = L.spriteObject("Shade_Slash", {}, slashKit.kinds.map(kind => L.animation(kind, slashFrames(kind), slashKit.DT, false)));
  return [[warning, null], [slashObj, null], [ranger, null], [arrow, "EnemyHitbox"], [samurai, null], [knight, null], [gunslinger, null], [pellet, "EnemyHitbox"], [cat, null], [keeper, null]];
}
const CW = 140, CH = 80, SHIFT = 15, SCALE = 2.2;     // canvas, how far the frame moves right (body centre 54.5 -> 69.5), drawn size
// [our name, the Player animation it comes from, seconds per frame (or a list), loop, which of its frames (default all)]
const ANIMS = [
  ["idle", "Player_Idle", 0.09, true],
  ["run", "Player_Run", 0.07, true],
  ["roll", "Player_Roll", 0.045],
  ["atk1", "Player_Attack_One", 0.07],
  ["atk2", "Player_Attack_Two", 0.07],
  ["lunge", "Player_Lunge_Right", 0.05],
  ["deflect", "Player_Deflect_1", 0.07],
  ["raise", "Player_Deflect_1", 0.08],                 // the blade held up: berserk's roar, the blood pact, the drain
  ["special", "Player_Deathblow", 0.06],               // the big overhead cut
  ["hit", "Player_Death", [0.07, 0.09], false, [0, 1]],
  ["kneel", "Player_Pet", [0.08, 0.1, 0.12], false],
  ["rise", "Player_Pet", [0.1, 0.1, 0.1], false, [2, 1, 0]],
  ["death", "Player_Death", [0.08, 0.08, 0.08, 0.09, 0.1, 0.12, 0.14, 0.18, 0.24, 0.4], false]     // the last frames slow, so the fall settles instead of stopping
];
const VARS = {
  JustHitByPlayer: false, AIState: "Intro", Health: 220, MaxHealth: 220, Lives: 3, Posture: 0, MaxPosture: 90, PostureDamage: 20, StunDuration: 2.5,
  DeathblowOrbDrop: 40, IsPostureBroken: false, JustPostureBroken: false, JustRecovered: false, JustHitPlayer: false, JustDodgedHit: false,
  JustLostLife: false, JustDied: false, JustDeflected: false, JustStaggered: false, Invulnerable: false, WillDodgeHit: false, HasDeathAnimation: true,
  MeleeDamagesPosture: true, DeflectAnySide: 0, AimX: -1, PostureRegenDelay: 1, PostureRegenFull: 3, PostureRegenEmpty: 1.5, DeathHold: 0, LifeHold: 0, StateT: 0, Spared: 0,
  // The fakeout (the Samurai's: tools Combat_Shared "fake"): after life 2 the bar goes empty under an ENEMY DEFEATED card, then the shadow within takes over.
  BarMode: 0, CardState: 0, NoMercy: 1, TrueForm: 0,
  // Tuning (shade.js): damage per hit, speeds in px/s, cooldowns in seconds.
  SlashDamage: 12, FinisherDamage: 18, LungeDamage: 18, CounterDamage: 14,
  // The parry (the Sekiro way): how often its reaction to a swing is a parry and not a wraith dash, and the posture it costs the player.
  ParryChance: 0.7, ParryPosture: 10,
  // The borrowed powers: cinder's ember bursts, the requiem cut, the poison gloom bolt (and how long it locks the player's posture), the pact's price in its own HP, berserk's length.
  CinderDamage: 14, RequiemDamage: 35, GloomDamage: 12, PhantomDamage: 14, GloomSpeed: 980, GardenDamage: 16, GhostArrowDamage: 10, GhostArrowSpeed: 1100, QuickdrawDamage: 16, GhostFlameDamage: 12, GhostPelletDamage: 9, GhostPelletSpeed: 1100, GhostClawDamage: 9, GhostDiveDamage: 15, PoisonLock: 5, PactCost: 14, BerserkTime: 7,
  RunSpeed: 460, LungeSpeed: 1500, DodgeCooldown: 1.6
};

function cut() {
  const project = L.readJson("Soul Rush.json");
  const player = project.objects.find(o => o.name === "Player");
  const out = [];
  for (const [name, from, dt, loop, pick] of ANIMS) {
    const anim = player.animations.find(a => a.name === from);
    if (!anim) throw new Error("the Player has no animation " + from);
    const sprites = anim.directions[0].sprites, idx = pick || sprites.map((_, i) => i);
    fs.mkdirSync(path.join(L.ROOT, DIR + name), { recursive: true });
    const frames = idx.map((si, i) => {
      const s = sprites[si];
      const m0 = s.customCollisionMask && s.customCollisionMask[0] && s.customCollisionMask[0].length === 4 ? s.customCollisionMask[0] : null;
      const src = readPng(path.join(L.ROOT, s.image)), dark = shade(src, m0 ? [m0[0].x, m0[0].y, m0[2].x, m0[2].y] : null);
      const img = { w: CW, h: CH, data: Buffer.alloc(CW * CH * 4) };
      for (let y = 0; y < CH; y++) for (let x = 0; x < src.w; x++) dark.data.copy(img.data, (y * CW + x + SHIFT) * 4, (y * src.w + x) * 4, (y * src.w + x) * 4 + 4);
      const file = DIR + name + "/Shade_" + name + "_" + (i + 1) + ".png";
      writePng(img, path.join(L.ROOT, file));
      // The hurtbox is the player's own for this frame, moved with the picture.
      const m = s.customCollisionMask && s.customCollisionMask[0] && s.customCollisionMask[0].length === 4 ? s.customCollisionMask[0] : null;
      const mask = m ? [m[0].x + SHIFT, m[0].y, m[2].x + SHIFT, m[2].y] : [45 + SHIFT, 43, 64 + SHIFT, 80];
      const points = { BloodPoint: [Math.round((mask[0] + mask[2]) / 2), Math.round(mask[1] + (mask[3] - mask[1]) * 0.4)] };
      // The Eye point: the middle of the two red pixels the recolour puts on the head (the glint that announces an attack is drawn there).
      let ex = 0, ey = 0, en = 0;
      for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) { const q = (y * CW + x) * 4; if (img.data[q] === 255 && img.data[q + 1] === 40 && img.data[q + 2] === 40 && img.data[q + 3] === 255) { ex += x; ey += y; en++; } }
      points.Eye = en ? [Math.round(ex / en), Math.round(ey / en)] : [Math.round((mask[0] + mask[2]) / 2), mask[1] + 4];
      return { image: file, origin: [CW / 2, CH - 1], mask, points };
    });
    out.push({ name, dt, loop: !!loop, frames });
  }
  return out;
}

module.exports = {
  id: "shade", object: "Shade", scene: "HUB_Shade", sheet: "Shade_Boss", template: "hub_area", folder: "Shade",
  name: "The Shade", scale: SCALE, cell: CW, cellH: CH, ground: 657, minX: 1736, maxX: 2776, arenaLeft: 1616, prune: "assets/Enemies/Shade/",   // arenaLeft: where its 1280 px window starts in the hub (shade.scene.js)
  fx: { Shade_Glint: { Yellow: { n: glint.FRAMES, dt: glint.DT }, Red: { n: glint.FRAMES, dt: glint.DT } }, Shade_Slash: Object.fromEntries(slashKit.kinds.map(kind => [kind, { n: slashKit.FRAMES, dt: slashKit.DT }])) },
  start: [2556, 657], projectile: "Gloom_Bolt", points: { Eye: [74, 42] },
  // The fight UI's table (Combat_Shared): the Samurai's fakeout, two marks and then a true form with its own name.
  ui: { fake: true, trueName: "The Shadow Within" },
  music: { file: "assets/Music/cathedral_full.ogg", volume: 22 },   // (the hub's own theme, louder: a placeholder until the fight has its own)
  vars: VARS, cut, sfx: {},
  ai: "shade.js", aiFn: "shadeAI",
  makeScene: (...a) => require("./shade.scene.js").makeScene(...a),
  // Combat_Shared: no mercy on the Shade (the hold-E spare needs NoMercy not 1), and no automatic fade back to the hub when it dies (it has its own ending).
  patches: [
    // The arena lift sets the camera to the middle of a 1280 px screen (x 640), right for the arena scenes but not for HUB_Shade, a window in the middle of the hub whose own
    // camera script already centres it (and whose floor ends at the screen's bottom edge, so there is nothing to lift into): HUB_Shade is left alone, like the hub.
    { find: 'if (runtimeScene.getName() === "HUB_Area") return;', replace: 'if (runtimeScene.getName() === "HUB_Area" || runtimeScene.getName() === "HUB_Shade") return;', has: "HUB_Shade" },
    { find: 'const can = Math.round(num(bv, "Lives")) <= 1 &&', replace: 'const can = Math.round(num(bv, "Lives")) <= 1 && !(bv.has("NoMercy") && num(bv, "NoMercy") === 1) &&', has: "NoMercy" },
    { find: 'if (runtimeScene.getName() === HUB) return;', replace: 'if (runtimeScene.getName() === HUB || runtimeScene.getName() === "HUB_Shade") return; // (the Shade has its own ending, tools/bosses/shade.js)', has: "HUB_Shade" }
  ],
  debugKeys: { Numpad1: "combo", Numpad2: "lunge", Numpad3: "wraith", Numpad4: "cinder", Numpad5: "requiem", Numpad6: "gloom", Numpad7: "phantoms", Numpad8: "berserk", Numpad9: "pact", NumpadAdd: "dodge", Add: "dodge", Numpad0: "toggleIdle", NumpadMultiply: "ghostVolley", Multiply: "ghostVolley", NumpadDivide: "summon", Divide: "summon", Home: "ghostQuickdraw", End: "ghostFlame", Insert: "ghostShotgun", Delete: "ghostClaws", PageUp: "ghostLeap", PageDown: "garden",
    // TEMPORARY laptop keys (the number row, no Home/PageDown/numpad): remove when the user has a full keyboard
    Num1: "ghostVolley", Num2: "ghostQuickdraw", Num3: "ghostFlame", Num4: "ghostShotgun", Num5: "ghostClaws", Num6: "ghostLeap", Num7: "garden", Num8: "summon", Num9: "toggleIdle" },
  summary: "The Shade: the player's own shadow, three lives. Slash combos, a lunge and a roll through; its attacks borrow the powers the player has equipped. After the second life it fakes its defeat, takes every power from the player and fights on as the shadow within.",
  extras(anims) {
    const hitVars = { Damage: 0, HasHit: false, IsMelee: true, Life: 0, Kind: "", SharedDeflect: 0, Directional: 1, PostureScale: 1 };
    const img = "assets/Enemies/Leaf_Ranger/fx/hitbox/Ranger_Hitbox.png", b = png.bbox(png.decode(path.join(L.ROOT, img)));   // a frame's hit area is its drawn pixels
    const box = L.spriteObject("Shade_Hitbox", hitVars, [L.animation("Box", [{ image: img, origin: [0, 0], mask: b ? [b.x0, b.y0, b.x1 + 1, b.y1 + 1] : null }], 1, false)]);
    // The gloom bolt (tools/fx/gloom_bolt.js): a returnable projectile, so Projectile return works on it like on the Bladekeeper's knives.
    const bolt = "assets/Enemies/Shade/fx/bolt.png", bb = png.bbox(png.decode(path.join(L.ROOT, bolt)));
    const gloomBolt = L.spriteObject("Gloom_Bolt", Object.assign({}, hitVars, { IsMelee: false }), [L.animation("Fly", [{ image: bolt, origin: [26, 7], mask: bb ? [bb.x0, bb.y0, bb.x1 + 1, bb.y1 + 1] : null }], 1, false)]);
    // The afterimages (its Decoy): the Shade's own frames (idle, run, the slashes and the lunge) on an object of their own, so they are not in the Enemy group and cannot be hurt.
    const keep = ["idle", "run", "atk1", "atk2", "lunge", "roll"];
    const image = L.spriteObject("Shade_Image", {}, anims.filter(a => keep.includes(a.name)).map(a => L.animation(a.name, a.frames, a.dt, a.loop)));
    // The tell's eye glint: the Cat's Yellow one (tools/fx/cat_glint.js, its pictures in assets/Enemies/Cat/fx/glint_yellow), visual only.
    const frames = Array.from({ length: glint.FRAMES }, (_, i) => ({ image: "assets/Enemies/Cat/fx/glint_yellow/Cat_glint_yellow_" + (i + 1) + ".png", origin: [glint.W / 2, glint.H / 2], mask: null, points: {} }));
    const redFrames = frames.map(f => Object.assign({}, f, { image: f.image.replace("glint_yellow/Cat_glint_yellow_", "glint_red/Cat_glint_red_") }));   // (the Cat's red one: a danger)
    const gl = L.spriteObject("Shade_Glint", {}, [L.animation("Yellow", frames, glint.DT, false), L.animation("Red", redFrames, glint.DT, false)]);
    // The spear that forms above its head (tools/fx/shade_throw.js): visual only, turned by shade.js to face the player until the bolt takes over.
    const sdir = "assets/Enemies/Shade/fx/spear/", sf = spearKit.frames();
    fs.mkdirSync(path.join(L.ROOT, sdir), { recursive: true });
    const sprites = sf.map((im, i) => { const file = sdir + "Shade_spear_" + (i + 1) + ".png"; writePng(im, path.join(L.ROOT, file)); return { image: file, origin: [spearKit.W / 2, spearKit.H / 2], mask: null, points: {} }; });
    const spear = L.spriteObject("Shade_Spear", {}, [L.animation("Form", sprites, spearKit.DRAW, false)]);
    // The ghosts of the slain bosses (docs/design-shade.md, "ghost summons"): the boss's own frames on an object of their own (visual only, not in the Enemy group), copied from the boss's fight scene,
    // and the projectile they shoot. Built one boss at a time; so far the Leaf Ranger (Ghost_Ranger: his idle and his shot, Ranger_2_atk, whose arrow leaves on frame 8; Ghost_Arrow: his arrow).
    const ghosts = ghostObjects(hitVars);
    return [[box, "EnemyHitbox"], [gloomBolt, "EnemyHitbox"], [image, null], [gl, null], [spear, null]].concat(ghosts);
  }
};
