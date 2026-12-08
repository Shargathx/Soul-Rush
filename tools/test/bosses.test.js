// The Cat and Bladekeeper fights (tools/bosses): their scenes are wired to Combat_Shared the way the older bosses are, every
// move of their script runs to its end in every phase, and a whole fight against a scripted player (tools/test/sim.js, a stand-in
// for GDevelop and Combat_Shared) never throws, never leaks hitboxes and ends with the boss's death.
const fs = require("fs");
const path = require("path");
const { load, ROOT, exists, walk, codeOf, scriptFn, FRAME, layerOf } = require("./lib");
const { simulate, runMove, arenaOffset } = require("./sim");

// What each boss must have. moves: every move the script names; states: what a full fight must pass through.
const BOSSES = [
  { scene: "Cat_Fight", boss: "Cat", sheet: "Cat_Boss", lives: 3, label: "Ferocious Beast",
    moves: ["swipeA", "swipeB", "swipeC", "pounce", "zoom", "burrow", "flurry", "maul", "hiss", "dodge", "stagger", "lifeLost"],
    attacks: ["swipeA", "swipeB", "swipeC", "pounce", "zoom", "burrow", "flurry", "maul"],
    states: ["Intro", "Neutral", "Swipe", "Stunned", "LifeLost", "Dead"] },
  { scene: "Bladekeeper_Fight", boss: "Bladekeeper", sheet: "Bladekeeper_Boss", lives: 2, label: "The Bladekeeper",
    moves: ["combo", "throw", "roll", "guard", "air", "trap", "garden", "dodge", "stagger", "lifeLost"],
    attacks: ["combo", "throw", "roll", "guard", "air", "trap", "garden"],
    states: ["Intro", "Neutral", "Stunned", "LifeLost", "Dead"] },
  { scene: "HUB_Shade", boss: "Shade", sheet: "Shade_Boss", lives: 3, label: "The Shade", noGround: true,
    moves: ["combo", "lunge", "wraith", "cinder", "requiem", "gloom", "phantoms", "berserk", "pact", "ghostVolley", "ghostQuickdraw", "ghostFlame", "ghostShotgun", "ghostClaws", "ghostLeap", "garden", "summon", "dodge", "stagger", "lifeLost"],
    attacks: ["combo", "lunge", "cinder", "requiem", "gloom", "phantoms", "pact"], dodgeEvery: [1, 3],   // (the Shade reacts to the 1st to 3rd swing: it parries)
    states: ["Bow", "Neutral", "Stunned", "LifeLost", "Dead"] }
].filter(b => load().scenes.some(s => s.name === b.scene)).map(b => Object.assign(b, { ox: arenaOffset(load().scenes.find(s => s.name === b.scene)) }));   // ox: where the arena's window starts (0, or the middle of the hub)

// Combat_Shared's contract for a boss, from its header and the Leaf Ranger: the Enemy group, and these variables on the object.
const CONTRACT = ["JustHitByPlayer", "AIState", "Health", "MaxHealth", "Lives", "Posture", "MaxPosture", "PostureDamage", "StunDuration", "DeathblowOrbDrop", "IsPostureBroken",
  "JustPostureBroken", "JustRecovered", "JustHitPlayer", "JustDodgedHit", "JustLostLife", "JustDied", "JustDeflected", "JustStaggered", "Invulnerable", "WillDodgeHit", "HasDeathAnimation",
  "MeleeDamagesPosture", "DeflectAnySide", "AimX", "PostureRegenDelay", "PostureRegenFull", "PostureRegenEmpty", "DeathHold", "LifeHold", "StateT"];

const tests = [];
if (!BOSSES.length) tests.push(["boss fights: none built yet (node tools/bosses/build.js)", () => []]);

for (const B of BOSSES) {
  tests.push([B.label + ": scene, groups, sheet and variables fit Combat_Shared", () => {
    const bad = [], { scenes, sheets } = load(), sc = scenes.find(s => s.name === B.scene), obj = sc.objects.find(o => o.name === B.boss);
    const grp = n => (sc.objectsGroups.find(g => g.name === n) || { objects: [] }).objects.map(o => o.name);
    if (!grp("Enemy").includes(B.boss)) bad.push(B.boss + " is not in the Enemy group");
    const boxes = grp("EnemyHitbox"); if (!boxes.includes(B.boss + "_Hitbox")) bad.push(B.boss + "_Hitbox is not in the EnemyHitbox group");
    for (const n of boxes) { const o = sc.objects.find(x => x.name === n); for (const v of ["Damage", "HasHit", "IsMelee"]) if (!o.variables.some(x => x.name === v)) bad.push(n + " has no " + v + " variable (Combat_Shared needs it)"); }
    const have = new Set(obj.variables.map(v => v.name)); for (const v of CONTRACT) if (!have.has(v)) bad.push(B.boss + " lacks the variable " + v);
    const val = n => (obj.variables.find(v => v.name === n) || {}).value;
    if (val("Lives") !== B.lives) bad.push("expected " + B.lives + " lives, has " + val("Lives"));
    if (val("Health") !== val("MaxHealth")) bad.push("Health must start at MaxHealth");
    if (val("AimX") !== -1) bad.push("AimX must start at -1 (directional deflects use the boss's own position)");
    const sh = sheets.find(s => s.name === B.sheet); if (!sh || sh.associatedLayout !== B.scene) bad.push("sheet " + B.sheet + " must be associated with " + B.scene);
    let linked = false, order = [];
    walk(sc.events, e => { if (e.type === "BuiltinCommonInstructions::Link") order.push(e.target); });
    if (order.join(",") !== "Player_Movement,Combat_Shared," + B.sheet) bad.push("the scene must link Player_Movement, Combat_Shared, then " + B.sheet + " (so the flags are fresh when the boss reads them), got " + order.join(","));
    const cs = sheets.find(s => s.name === "Combat_Shared"); if (!cs || !JSON.stringify(cs.events).includes(B.scene + ": { obj: \\\"" + B.boss + "\\\"")) bad.push("the fight UI's BOSSES table in Combat_Shared has no entry for " + B.scene);
    // The boss's first frame is on its feet: instance at floor level, scaled to its frame.
    const inst = sc.instances.find(i => i.name === B.boss); if (!inst) bad.push("no " + B.boss + " instance in the scene"); else if (inst.y !== 657) bad.push(B.boss + " should start with its feet on the floor (y 657), is at " + inst.y);
    const need = ["Player", "Player_Hitbox", "Enemy_HP_Bar", "Enemy_Posture_Bar", "Deathblow_Prompt"].concat(B.noGround ? [] : ["Ground_Stuff"]); for (const n of need) if (!sc.instances.some(i => i.name === n)) bad.push("the scene has no " + n);
    return bad;
  }]);

  tests.push([B.label + ": every animation the script plays exists, every hurtbox is a real rectangle, balance numbers are in range (docs/balance.md)", () => {
    const bad = [], sc = load().scenes.find(s => s.name === B.scene), obj = sc.objects.find(o => o.name === B.boss), names = new Set(obj.animations.map(a => a.name));
    const code = codeOf(load().sheets.find(s => s.name === B.sheet).events.find(e => e.type === "BuiltinCommonInstructions::JsCode"));
    const used = new Set([...code.matchAll(/\b(?:play|hold|show)\("([A-Za-z_0-9]+)"/g)].map(m => m[1])); for (const m of code.matchAll(/setAnimationName\("([A-Za-z_0-9]+)"/g)) used.add(m[1]);
    for (const u of used) if (!names.has(u) && !sc.objects.concat(load().project.objects).some(o => (o.animations || []).some(a => a.name === u))) bad.push("the script plays \"" + u + "\", which no object has");
    const cfg = JSON.parse(code.match(/const CFG = (\{.*\});/)[1]);
    for (const a of obj.animations) {
      const n = a.directions[0].sprites.length; if (!cfg.anims[a.name] || cfg.anims[a.name].n !== n) bad.push(a.name + ": the script's table says " + (cfg.anims[a.name] || {}).n + " frames, the object has " + n);
      if (Array.isArray(cfg.anims[a.name].dt) && cfg.anims[a.name].dt.length !== n) bad.push(a.name + ": " + cfg.anims[a.name].dt.length + " frame times for " + n + " frames");
      a.directions[0].sprites.forEach((s, i) => { const m = s.customCollisionMask[0]; if (!exists(s.image)) bad.push(s.image + " is missing"); if (!m || m.length !== 4) bad.push(a.name + " frame " + i + " has no hurtbox"); else if (!(m[2].x > m[0].x && m[2].y > m[0].y)) bad.push(a.name + " frame " + i + " has an empty hurtbox"); });
    }
    const o = n => (obj.variables.find(v => v.name === n) || {}).value;
    for (const [k, v] of Object.entries({ PostureDamage: o("PostureDamage") })) if (!(v >= 15 && v <= 25)) bad.push(k + " " + v + ": the player should break in 4 to 6 hits (100 posture)");
    const P = JSON.parse(fs.readFileSync(path.join(ROOT, "Soul Rush.json"), "utf8")).objects.find(x => x.name === "Player"), pv = n => (P.variables.find(x => x.name === n) || {}).value;
    const bossBreak = o("MaxPosture") / pv("DeflectPostureDamage"), chip = o("MaxHealth") / pv("AttackDamage");
    if (!(bossBreak >= 4 && bossBreak <= 8)) bad.push("his posture should break in 4 to 8 deflects, got " + bossBreak.toFixed(1));
    if (!(chip > bossBreak)) bad.push("chipping his HP (" + chip.toFixed(1) + " hits a life) must be slower than breaking his posture with deflects (" + bossBreak.toFixed(1) + ")");
    for (const v of obj.variables) if (/Damage$/.test(v.name) && v.name !== "PostureDamage" && !(v.value >= 8 && v.value <= 35)) bad.push(v.name + " is " + v.value + ": between 8 and 35");
    for (const n of ["PostureRegenDelay", "PostureRegenFull", "PostureRegenEmpty"]) if (o(n) === undefined) bad.push("needs " + n);
    return bad;
  }]);

  tests.push([B.label + ": every move runs to its end in every phase, stays in the arena, and the attacks make hitboxes that can hit the player", () => {
    const bad = [];
    for (const lives of Array.from({ length: B.lives }, (_, i) => i + 1)) for (const m of B.moves) {
      const R = runMove(B.scene, B.boss, B.sheet, m, lives, 600, { after: m === "trap" ? 600 : 0 });
      const tag = B.boss + " " + m + " (" + lives + " lives left): ";
      if (R.errors.length) { bad.push(tag + R.errors[0]); continue; }
      if (!R.ended) { bad.push(tag + "didn't end in 25 s (state " + R.state + ")"); continue; }
      if (R.minX < B.ox + 60 || R.maxX > B.ox + 1230) bad.push(tag + "left the arena: x " + Math.round(R.minX - B.ox) + " to " + Math.round(R.maxX - B.ox));
      if (Math.abs(R.boss.y - 657) > 1) bad.push(tag + "ended off the floor (y " + R.boss.y + ")");
      if (R.scene.list("EnemyHitbox").length) bad.push(tag + R.scene.list("EnemyHitbox").length + " hitboxes still alive at the end");
      if (B.boss === "Cat" && m === "pounce" && lives < 3) { if (!R.scene.created.BloodSprite) bad.push(tag + "the grab never caught a player standing 400 px away"); }
      else if (B.attacks.includes(m)) { if (!R.hitboxes && !R.shots) bad.push(tag + "made no hitbox or projectile"); else if (!R.touched && !R.shots) bad.push(tag + "no hitbox reached a player standing 400 px away (it should close in)"); }
    }
    return bad;
  }]);

  tests.push([B.label + ": a whole fight against a scripted player (3 seeds, 2 skill levels): no errors, no leaks, the boss goes through its states and dies", () => {
    const bad = [], seen = new Set();
    for (const [seed, skill] of [[1, 0.2], [2, 0.6], [3, 0.9]]) {
      const S = simulate(B.scene, B.boss, B.sheet, { seed, skill, frames: 60 * 60 * 8 });
      const tag = "seed " + seed + " skill " + skill + ": ";
      if (S.errors.length) { bad.push(tag + S.errors[0]); continue; }
      if (!S.died) bad.push(tag + "the boss never died in 8 minutes (lives left " + S.finalLives + ", state " + [...S.states].pop() + ")");
      S.states.forEach(s => seen.add(s));
      if (S.scene.maxLive[B.boss + "_Hitbox"] > 10) bad.push(tag + "too many hitboxes at once");
    }
    for (const s of B.states) if (!seen.has(s)) bad.push("never reached the state " + s);
    return bad;
  }]);
}

for (const B of BOSSES) tests.push([B.label + ": the debug keys start its moves (Numpad1 and up), Numpad0 toggles idle, and they go through the DEBUG_KEYS gate", () => {
  const bad = [], code = codeOf(load().sheets.find(s => s.name === B.sheet).events.find(e => e.type === "BuiltinCommonInstructions::JsCode")), keys = JSON.parse(code.match(/const KEYS = (\{.*\});/)[1]);
  if (!/wasKeyJustPressed/.test(code)) bad.push("no debug keys in the script");
  for (const [key, move] of Object.entries(keys)) {
    if (!/^(Numpad[0-9]|NumpadAdd|Add|NumpadMultiply|Multiply|NumpadDivide|Divide|Home|End|Insert|Delete|PageUp|PageDown)$/.test(key)) bad.push(key + " is not a key the DEBUG_KEYS gate in Combat_Shared switches off");
    if (move !== "loseLife" && move !== "toggleIdle" && !B.moves.includes(move)) bad.push(key + " starts " + move + ", which is not a move");
  }
  if (keys.Numpad0 !== "toggleIdle") bad.push("Numpad0 should toggle idle");
  if (keys.NumpadAdd !== "dodge" || keys.Add !== "dodge") bad.push("Numpad + should be the dodge");
  if (Object.values(keys).includes("loseLife")) bad.push("taking a life is Numpad - in Combat_Shared, not a boss key");
  // Press each key in a running fight: the move starts (or the boss's HP goes to 0).
  const { Scene, Obj, Vars, bossScript } = require("./sim"); const sc0 = load().scenes.find(s => s.name === B.scene);
  for (const [key, move] of Object.entries(keys)) {
    const sc = new Scene(sc0, B.scene), boss = sc.spawn(B.boss, B.ox + 1000, 657); const player = sc.spawn("Player", B.ox + 300, 457);
    const fn = new Function("runtimeScene", "gdjs", bossScript(B.sheet)); let pressed = null;
    const gd = { evtTools: { input: { wasKeyJustPressed: (s, k) => k === pressed } } };
    for (let f = 0; f < 5; f++) { sc.time += 1 / 60; fn(sc, gd); }
    pressed = key; sc.time += 1 / 60; fn(sc, gd); pressed = null;
    if (move === "toggleIdle") { if (!sc.__bossKit.debugIdle) bad.push(key + " should turn force idle on"); }   // (covered in detail by the force idle test)
    else if (move === "loseLife") { if (boss.vars.get("Health").getAsNumber() !== 0) bad.push(key + " didn't take the boss's HP to 0"); }
    else if (sc.__bossKit.state !== move) bad.push(key + " should start " + move + ", the boss is in state " + sc.__bossKit.state);
  }
  return bad;
}]);

for (const B of BOSSES) tests.push([B.label + ": it dodges every " + (B.dodgeEvery ? "1st to 3rd" : "2nd to 4th") + " swing made near it (not the others), and the dodge starts when Combat_Shared flags it", () => {
  const bad = [], { Scene, Obj, Vars, bossScript } = require("./sim"), sc = new Scene(load().scenes.find(s => s.name === B.scene), B.scene);
  const boss = sc.spawn(B.boss, B.ox + 1000, 657); const player = sc.spawn("Player", B.ox + 900, 457);
  const fn = new Function("runtimeScene", "gdjs", bossScript(B.sheet)), bv = boss.vars, clear = () => { for (const n of ["JustPostureBroken", "JustRecovered", "JustHitPlayer", "JustDodgedHit", "JustLostLife", "JustDied", "JustDeflected", "JustStaggered", "JustHitByPlayer"]) bv.get(n).setBoolean(false); };
  const frame = () => { sc.time += 1 / 60; clear(); fn(sc, {}); };
  const swing = player.vars.get("AttackPressed"); swing.setBoolean(true); frame(); swing.setBoolean(false); // a first swing: the cat turns hostile (see the hidden ending test)
  for (let i = 0; i < 60 * 12 && !(sc.__bossKit && sc.__bossKit.state === "Neutral"); i++) frame();   // past the intro, standing near the player
  if (!sc.__bossKit || sc.__bossKit.state !== "Neutral") return ["never reached Neutral"];
  let presses = 0, armedAt = 0;
  for (let n = 1; n <= 6 && !armedAt; n++) {
    sc.__bossKit.setState("Neutral"); sc.__bossKit.script = (function* () { while (true) yield; })(); // hold it in a neutral pause
    player.vars.get("AttackPressed").setBoolean(true); sc.time += 3; frame(); player.vars.get("AttackPressed").setBoolean(false); presses++;
    if (bv.get("WillDodgeHit").getAsBoolean()) armedAt = presses;
  }
  if (!armedAt) return ["it never decided to dodge in 6 swings"];
  const [lo, hi] = B.dodgeEvery || [2, 4]; if (armedAt < lo || armedAt > hi) bad.push("it dodged on swing " + armedAt + " (expected swing " + lo + " to " + hi + ")");
  bv.get("WillDodgeHit").setBoolean(false); bv.get("JustDodgedHit").setBoolean(true); fn(sc, {});
  if (sc.__bossKit.state !== "Dodge") bad.push("a dodged swing should start the dodge, the boss is in " + sc.__bossKit.state);
  for (let i = 0; i < 90; i++) frame();
  if (bv.get("Invulnerable").getAsBoolean()) bad.push("still invulnerable 1.5 s after the dodge");
  return bad;
}]);

tests.push(["The Cat's hidden ending: it hisses and walks over; if the player never attacks it sits and F kneels him to pet it, the fight ends in peace (BossesBeaten.Cat_Fight and Cat_Friend, back to the hub); any attack turns it hostile for good", () => {
  const bad = [], { Scene, bossScript } = require("./sim"), sc0 = load().scenes.find(s => s.name === "Cat_Fight"), code = bossScript("Cat_Boss");
  const start = (px) => {
    const sc = new Scene(sc0, "Cat_Fight"), boss = sc.spawn("Cat", 1000, 657), player = sc.spawn("Player", px, 457), fn = scriptFn(code);
    const env = { replaced: null, keys: new Set() }, gd = { evtTools: { input: { wasKeyJustPressed: (s, k) => env.keys.has(k) }, runtimeScene: { replaceScene: (s, n) => { env.replaced = n; } } } };
    const frame = (...keys) => { sc.time += 1 / 60; for (const n of ["JustPostureBroken", "JustRecovered", "JustHitPlayer", "JustDodgedHit", "JustLostLife", "JustDied", "JustDeflected", "JustStaggered", "JustHitByPlayer"]) boss.vars.get(n).setBoolean(false); env.keys = new Set(keys); fn(sc, gd); env.keys = new Set(); };
    return { sc, boss, player, frame, env, state: () => sc.__bossKit && sc.__bossKit.state };
  };
  // 1. Peaceful: the player stands still.
  let g = start(300);
  for (let i = 0; i < 60 * 14 && g.state() !== "Befriend"; i++) g.frame();
  if (g.state() !== "Befriend") return ["the cat never sat down in front of a player who stood still (state " + g.state() + ")"];
  if (Math.abs(g.boss.x - g.player.x) > 260) bad.push("it sat " + Math.round(Math.abs(g.boss.x - g.player.x)) + " px away");
  if (!g.boss.vars.get("Invulnerable").getAsBoolean()) bad.push("it should be unhurtable while it is friendly");
  for (let i = 0; i < 60 * 2.5; i++) g.frame("f"); if (g.state() === "Petting") bad.push("F worked before the prompt (it shows 3 s after the cat sits down)");
  for (let i = 0; i < 60 * 0.8; i++) g.frame();
  g.frame("f"); if (g.state() !== "Petting") bad.push("F should start the petting once the prompt shows (3 s after it sat), the state is " + g.state());
  for (let i = 0; i < 60 * 10 && !g.env.replaced; i++) g.frame();
  if (g.env.replaced !== "HUB_Area") bad.push("the fight should end by going to the hub, replaced with " + g.env.replaced);
  const bb = g.sc.globals.get("BossesBeaten"); if (!bb.getChild("Cat_Fight").getAsBoolean() || !bb.getChild("Cat_Friend").getAsBoolean()) bad.push("BossesBeaten needs Cat_Fight and Cat_Friend");
  if (g.sc.globals.get("JustBeaten").getAsString() !== "Cat_Fight") bad.push("JustBeaten should be Cat_Fight");
  if (!g.player.vars.get("ControlsLocked").getAsBoolean()) bad.push("the player should be locked while he pets it");
  if (!/^Player_Pet/.test(g.player.anim)) bad.push("the player should be kneeling (Player_Pet / Player_PetStroke), is in " + g.player.anim);
  if (g.sc.created.Cat_Hitbox) bad.push("a friendly cat must not make hitboxes");
  if (g.boss.vars.get("Health").getAsNumber() !== g.boss.vars.get("MaxHealth").getAsNumber()) bad.push("the cat was hurt");
  // 2. Hostile: a swing while it walks over.
  g = start(300);
  for (let i = 0; i < 60 * 3; i++) g.frame();
  g.player.vars.get("AttackPressed").setBoolean(true); g.frame(); g.player.vars.get("AttackPressed").setBoolean(false);
  for (let i = 0; i < 60 * 8 && g.state() !== "Neutral"; i++) g.frame();
  if (g.state() !== "Neutral") bad.push("a swing should start the fight, the state is " + g.state());
  if (g.boss.vars.get("Invulnerable").getAsBoolean()) bad.push("the cat should be hurtable once the fight begins");
  for (let i = 0; i < 60 * 5; i++) g.frame("f");
  if (g.state() === "Petting" || g.env.replaced) bad.push("F must not pet a hostile cat");
  // 3. A hit on it (not just a swing) also counts.
  g = start(300); for (let i = 0; i < 60 * 2; i++) g.frame(); g.boss.vars.get("Health").setNumber(100);
  for (let i = 0; i < 60 * 8 && g.state() !== "Neutral"; i++) g.frame();
  if (g.state() !== "Neutral") bad.push("damage should start the fight");
  return bad;
}]);

tests.push(["hub strays: there are none until the Cat is spared or befriended (killing it is not enough), as for the befriended Cat; once so, each load draws 2 cats about the cat tree and 1 or 2 wandering cats, no coat twice, in different places from load to load; the gate cats stay put, the wanderers keep between the staircases, on the floor or resting on the hall's furniture (hopping up and down, never one the befriended Cat is on); poses change only through the laying frames; every animation gets used; a meow is only heard near the player; no other scene has them", () => {
  const bad = [], { Scene } = require("./sim"), HUB = require("../hub/hub.js"), CFG = HUB.strays;
  const hub = load().scenes.find(s => s.name === "HUB_Area");
  let code = null; walk(hub.events, e => { const c = codeOf(e); if (e.type === "BuiltinCommonInstructions::JsCode" && c.includes("tools/hub/strays.runtime.js")) code = c; });
  if (!code) return ["the hub has no strays script (node tools/hub/build.js)"];
  for (const coat of CFG.coats) {
    const obj = hub.objects.find(o => o.name === "Hub_Stray_" + coat);
    if (!obj) return ["no Hub_Stray_" + coat + " object"];
    for (const [n, a] of Object.entries(CFG.anims)) {
      const have = obj.animations.find(x => x.name === n);
      if (!have || have.directions[0].sprites.length !== a.frames) bad.push("coat " + coat + ": " + n + " should have " + a.frames + " frames");
      else for (const sp of have.directions[0].sprites) if (!exists(sp.image)) bad.push(sp.image + " is missing");
    }
  }
  for (const other of load().scenes) if (other.name !== "HUB_Area" && (other.objects || []).some(o => /^Hub_Stray/.test(o.name))) bad.push(other.name + " has the hub's cats");
  const fn = scriptFn(code), saved = Math.random;
  let seed = 7; Math.random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  try {
    const open = (playerX, beaten) => { const sc = new Scene(hub, "HUB_Area"); sc.__hubGates = { progress: { beaten: beaten || { Cat_Friend: true } } }; if (playerX !== undefined) sc.spawn("Player", playerX, 481); fn(sc, {}); return sc; };
    // The condition: mercy or the pet ending, nothing else.
    for (const [label, beaten, want] of [["a fresh game", {}, false], ["the Cat killed", { Cat_Fight: true }, false], ["another boss spared", { Samurai_Fight: true, Samurai_Fight_Spared: true }, false], ["the Cat spared", { Cat_Fight: true, Cat_Fight_Spared: true }, true], ["the Cat befriended", { Cat_Fight: true, Cat_Friend: true }, true]]) {
      const sc = open(undefined, beaten), n = sc.objs.filter(o => /^Hub_Stray/.test(o.name)).length;
      if (want ? n < 3 : n !== 0) bad.push(label + ": there should be " + (want ? "3 or 4 cats" : "no cats") + ", got " + n);
    }
    { const sc = open(); delete sc.__hubGates.progress.beaten.Cat_Friend; sc.time += 1 / 60; fn(sc, {}); if (sc.objs.some(o => /^Hub_Stray/.test(o.name))) bad.push("after Start over the cats must go"); }
    { const sc = new Scene(hub, "HUB_Area"); fn(sc, {}); if (sc.objs.length) bad.push("before the progress is loaded there are no cats"); sc.__hubGates = { progress: { beaten: { Cat_Friend: true } } }; fn(sc, {}); if (!sc.objs.length) bad.push("they appear once the progress says so"); }
    const coatsSeen = new Set(), spotsSeen = new Set(), counts = new Set(), starts = new Set();
    for (let i = 0; i < 200; i++) {
      const cats = open().__strays.cats, gate = cats.filter(c => c.kind === "gate"), roam = cats.filter(c => c.kind === "roam");
      counts.add(roam.length);
      if (gate.length !== 2 || roam.length < 1 || roam.length > 2) { bad.push("a load has " + gate.length + " gate cats and " + roam.length + " wanderers"); break; }
      if (new Set(cats.map(c => c.coat)).size !== cats.length) { bad.push("two cats with one coat"); break; }
      if (gate[0].spot.name === gate[1].spot.name) { bad.push("two cats on one spot"); break; }
      if (roam.length === 2 && !roam.some(c => c.spot) && Math.abs(roam[0].x - roam[1].x) < 500) bad.push("the two wanderers start " + Math.round(Math.abs(roam[0].x - roam[1].x)) + " px apart");
      for (const c of cats) coatsSeen.add(c.coat); for (const c of gate) spotsSeen.add(c.spot.name); for (const c of roam) starts.add(Math.round(c.x / 400));
    }
    if (counts.size !== 2) bad.push("loads should have sometimes 1 and sometimes 2 wanderers");
    if (coatsSeen.size !== 6) bad.push("all six coats should turn up, saw " + coatsSeen.size);
    if (spotsSeen.size !== CFG.gate.spots.length) bad.push("every gate spot should get used, saw " + [...spotsSeen].join(", "));
    if (starts.size < 6) bad.push("the wanderers should start all over the hall");
    // The wanderers' furniture: some loads start one resting on it, never two on one piece, never where the befriended Cat sits.
    let startedOn = 0;
    for (let i = 0; i < 300; i++) {
      const on = open().__strays.cats.filter(c => c.kind === "roam" && c.spot);
      startedOn += on.length;
      if (on.length === 2 && on[0].spot === on[1].spot) bad.push("two wanderers on one spot");
      for (const c of on) if (c.x !== c.spot.x || c.y !== c.spot.y || !["sit", "lick_sit", "itch", "loaf", "flat", "lick_lie"].includes(c.anim)) bad.push("a cat starting on " + c.spot.name + " should rest there, is " + c.anim + " at " + c.x + ", " + c.y);
    }
    if (startedOn < 40) bad.push("loads should often start a wanderer on furniture, did " + startedOn + " times in 300");
    for (let i = 0; i < 200; i++) {
      const taken = CFG.roam.spots[i % CFG.roam.spots.length], sc = new Scene(hub, "HUB_Area");
      sc.__hubGates = { progress: { beaten: { Cat_Friend: true } } }; sc.__hubCat = { o: { getX: () => taken.x, getY: () => taken.y } }; fn(sc, {});
      if (sc.__strays.cats.some(c => c.spot && c.spot.name === taken.name)) { bad.push("a wanderer took " + taken.name + " from the befriended Cat"); break; }
    }
    const visited = new Set(); let ups = 0, downs = 0;
    // A long stay, a few times over.
    const used = new Set(), group = a => (["idle", "walk", "run", "meow", "stretch"].includes(a) ? "stand" : ["sit", "lick_sit", "itch"].includes(a) ? "sit" : a === "laying" ? null : "lie");
    let walked = 0;
    for (let round = 0; round < 14; round++) {
      const sc = open(), cats = sc.__strays.cats, was = cats.map(c => { c.startX = c.x; return { x: c.x, y: c.y, px: c.x, anim: c.anim, spot: c.spot, doing: c.doing }; });
      for (let i = 0; i < 60 * 60 * 6 && bad.length < 6; i++) {
        sc.time += 1 / 60; fn(sc, {});
        cats.forEach((c, k) => {
          used.add(c.anim);
          if (c.kind === "gate" && (c.x !== was[k].x || c.y !== was[k].y)) bad.push("a gate cat left its spot (" + c.spot.name + ")");
          if (c.kind === "gate" && group(c.anim) && !c.spot.poses.includes(group(c.anim))) bad.push(c.spot.name + " has no room for " + c.anim);
          if (c.kind === "gate" && c.spot.narrow && (c.anim === "flat" || c.anim === "stretch")) bad.push(c.spot.name + " is too narrow for " + c.anim);
          if (c.kind === "roam") {
            if (c.x < CFG.roam.range[0] - 0.5 || c.x > CFG.roam.range[1] + 0.5) bad.push("a wanderer left its range: " + Math.round(c.x));
            if (c.doing !== "hop" && c.spot && (c.x !== c.spot.x || c.y !== c.spot.y)) bad.push("resting off " + c.spot.name + ": " + c.x + ", " + c.y);
            if (c.doing !== "hop" && !c.spot && c.y !== 657) bad.push("a wanderer off the floor with no spot: " + c.y);
            if (c.spot && c.doing !== "hop" && ["walk", "run", "idle", "stretch", "meow"].includes(c.anim)) bad.push(c.anim + " on " + c.spot.name);
            if (c.spot && c.spot.narrow && c.anim === "flat") bad.push("flat on the narrow " + c.spot.name);
            if (c.spot && !was[k].spot) { ups++; visited.add(c.spot.name); if (was[k].doing !== "hop") bad.push("it got onto " + c.spot.name + " without a hop"); }
            if (!c.spot && was[k].spot) { downs++; if (c.doing !== "hop") bad.push("it left " + was[k].spot.name + " without a hop"); }
            if (Math.abs(c.x - was[k].px) > 9) bad.push("a wanderer teleported " + Math.round(Math.abs(c.x - was[k].px)) + " px");
            walked = Math.max(walked, Math.abs(c.x - cats[k].startX));
          }
          if (Math.abs(c.x - was[k].x) > 1 && c.kind === "roam" && !["walk", "run"].includes(c.anim) && Math.abs(c.o.x - c.x) > 5) bad.push("it slid while " + c.anim);
          const a = group(was[k].anim), b = group(c.anim), hopping = c.doing === "hop" || was[k].doing === "hop";
          if (!hopping && a && b && a !== b) bad.push("it jumped from " + was[k].anim + " to " + c.anim + " without the laying frames");
          Object.assign(was[k], { anim: c.anim, spot: c.spot, doing: c.doing, px: c.x });
        });
      }
      if (sc.list("Hub_Meow").length > cats.length) bad.push("meow puffs pile up");
    }
    if (ups < 5 || downs < 5) bad.push("wanderers should hop up and down in a long stay, did " + ups + " up and " + downs + " down");
    if (visited.size < 5) bad.push("wanderers should get to most of the furniture, only " + [...visited].join(", "));
    if (walked < 800) bad.push("a wanderer should get around the hall, got " + Math.round(walked) + " px from where it started");
    const never = Object.keys(CFG.anims).filter(a => !used.has(a));
    if (never.length) bad.push("never used: " + never.join(", "));
    // Meows: heard (with the puff) only near the player.
    for (const [px, want] of [[-5000, false], [400, true]]) {
      const sc = open(px);
      for (let i = 0; i < 60 * 60 * 10; i++) { sc.time += 1 / 60; if (want) { const m = sc.__strays.cats[sc.__strays.cats.length - 1]; sc.list("Player")[0].x = m.x; } fn(sc, {}); }
      if (want !== !!sc.sounds.length || want !== !!sc.created.Hub_Meow) bad.push(want ? "no meow was heard beside a cat in 10 minutes" : "a meow was heard from the other end of the world");
    }
  } finally { Math.random = saved; }
  return [...new Set(bad)].slice(0, 8);
}]);

tests.push(["hub: the befriended Cat sits in the hall (not before), at a different spot each load, on real furniture, and the cat-tree gate's completed art has no painted cat", () => {
  const bad = [], { Obj, Scene } = require("./sim"), hub = load().scenes.find(s => s.name === "HUB_Area"), HUB = require(path.join(ROOT, "tools", "hub", "hub.js"));
  let code = null; walk(hub.events, e => { if (e.type === "BuiltinCommonInstructions::JsCode" && /Hub_Cat/.test(codeOf(e)) && codeOf(e).includes("Generated by tools"+String.fromCharCode(47)+"hub")) code = codeOf(e); });
  if (!code) return ["the hub has no Hub_Cat script (node tools/hub/build.js)"];
  const obj = hub.objects.find(o => o.name === "Hub_Cat"); if (!obj) return ["no Hub_Cat object"];
  for (const s of HUB.cat.spots) { if (!obj.animations.some(a => a.name === s.anim)) bad.push(s.name + " uses the animation " + s.anim + ", which Hub_Cat lacks"); if (s.x < 0 || s.x > 4512 || s.y > 660 || s.y < 300) bad.push(s.name + " is off: " + s.x + ", " + s.y); }
  const fn = scriptFn(code), game = {}, seen = []; let last = -1;
  const load1 = friend => {
    const sc = new Scene(hub, "HUB_Area"); sc.getGame = () => game; sc.__hubGates = { progress: { beaten: friend ? { Cat_Friend: true } : {} } };
    const made = []; sc.createObject = n => { const o = new Obj(sc, hub.objects.find(x => x.name === n), 0, 0); o.setZOrder = z => { o.z = z; }; made.push(o); return o; };
    for (let i = 0; i < 3; i++) fn(sc, {});
    return made;
  };
  if (load1(false).length) bad.push("the cat is in the hall before it is a friend");
  for (let n = 0; n < 40; n++) { const made = load1(true); if (made.length !== 1) { bad.push("expected one cat in the hall, got " + made.length); break; } const i = HUB.cat.spots.findIndex(s => s.x === made[0].x && s.y === made[0].y); if (i < 0) { bad.push("the cat is not at one of its spots"); break; } if (i === last) bad.push("the same spot twice in a row"); last = i; seen.push(i); }
  if (new Set(seen).size < HUB.cat.spots.length) bad.push("over 40 loads the cat only used " + new Set(seen).size + " of " + HUB.cat.spots.length + " spots");
  // The cat tree's completed art: no painted tabby (an orange pixel cluster on the perch).
  const png = require("../bosses/png.js"), im = png.decode(path.join(ROOT, "assets/backgrounds/hub/cat_gate/completed_00.png"));
  let orange = 0; for (let y = 0; y < 22; y++) for (let x = 14; x < 50; x++) { const p = (y * im.w + x) * 4; if (im.data[p + 3] && im.data[p] > 200 && im.data[p + 1] > 100 && im.data[p + 1] < 150 && im.data[p + 2] < 70) orange++; }
  if (orange > 4) bad.push("the cat tree's completed art still has a painted cat on the perch");
  return bad;
}]);

tests.push(["hub: the Bladekeeper's and the Cat's gates (inactive, active, completed), in order after the Gunslinger, clear of the furniture, with their scenes and keeper lines", () => {
  const bad = [], hub = load().scenes.find(s => s.name === "HUB_Area"), scenes = new Set(load().scenes.map(s => s.name)), HUB = require(path.join(ROOT, "tools", "hub", "hub.js"));
  const gates = [["The Bladekeeper", "Bladekeeper_Fight", "Hub_Gate_Blades", 5], ["Ferocious Beast", "Cat_Fight", "Hub_Gate_Cat", 6]];
  for (const [label, scene, obj, order] of gates) {
    if (!scenes.has(scene)) { bad.push(scene + " doesn't exist"); continue; }
    const g = HUB.gates.find(x => x.label === label); if (!g) { bad.push(label + " has no gate in hub.js"); continue; }
    if (g.scene !== scene || g.order !== order) bad.push(label + ": scene " + g.scene + ", order " + g.order + " (expected " + scene + ", " + order + ")");
    if (g.state === "locked") bad.push(label + " is locked");
    const o = hub.objects.find(x => x.name === obj); if (!o) { bad.push(obj + " isn't in the hub"); continue; }
    for (const a of ["inactive", "active", "completed"]) if (!o.animations.some(x => x.name === a && x.directions[0].sprites.length)) bad.push(obj + " has no " + a + " animation");
    const act = o.animations.find(x => x.name === "active"); if (act && (act.directions[0].sprites.length !== 12 || !act.directions[0].looping)) bad.push(obj + ": active should loop 12 frames");
    const inst = hub.instances.find(i => i.name === obj); if (!inst) { bad.push("no " + obj + " instance"); continue; }
    const vars = Object.fromEntries(inst.initialVariables.map(v => [v.name, v.value])); if (vars.Scene !== scene || vars.Label !== label) bad.push(obj + " instance has Scene " + vars.Scene + " / Label " + vars.Label);
    // The gate's footprint must not overlap other hub furniture (a gate is 256 wide).
    for (const other of hub.instances.filter(i => /^Hub_(Pew|Dummy|Lectern|Candelabra|Bench|Keeper|Gate_)/.test(i.name) && i !== inst && i.y + i.height > 500)) {
      const l = Math.max(inst.x, other.x), r = Math.min(inst.x + inst.width, other.x + other.width);
      if (r - l > 8) bad.push(obj + " overlaps " + other.name + " at x " + other.x);
    }
    if (inst.x < 0 || inst.x + inst.width > 4512) bad.push(obj + " is outside the hub's walls");
  }
  if (!(HUB.gates.find(x => x.label === "The Gunslinger").order < 5)) bad.push("the new gates should come after the Gunslinger");
  for (const stage of ["bladeBeaten", "catBeaten"]) if (!(HUB.keeper[stage] && HUB.keeper[stage].length)) bad.push("the keeper has no " + stage + " lines");
  if (!JSON.stringify(hub.events).includes("catBeaten")) bad.push("the hub's keeper script doesn't read catBeaten");
  return bad;
}]);

tests.push(["blood: every frame of the Leaf Ranger has a BloodPoint inside its hurtbox (tools/fx/blood_points.js)", () => {
  const bad = [], { scenes } = load();
  for (const [sc, name] of [["Leaf_Ranger_Fight", "Leaf_Ranger"]]) for (const a of scenes.find(s => s.name === sc).objects.find(o => o.name === name).animations) a.directions[0].sprites.forEach((sp, i) => {
    const p = sp.points.find(q => q.name === "BloodPoint"), m = sp.customCollisionMask[0]; if (!p) { bad.push(name + " " + a.name + " frame " + i + " has no BloodPoint"); return; }
    const xs = m.map(v => v.x), ys = m.map(v => v.y); if (p.x < Math.min(...xs) || p.x > Math.max(...xs) || p.y < Math.min(...ys) || p.y > Math.max(...ys)) bad.push(name + " " + a.name + " frame " + i + ": BloodPoint outside the hurtbox");
  });
  return bad.slice(0, 10);
}]);

tests.push(["hub: every gate starts closed (no Open start-awake flag, no gate script rule for one; only the order, the saved progress and debug key G wake a gate); the boss shows as Ferocious Beast in the fight UI and the hub", () => {
  const bad = [], hub = load().scenes.find(s => s.name === "HUB_Area"), { sheets } = load(), cs = sheets.find(s => s.name === "Combat_Shared");
  for (const i of hub.instances) { const v = (i.initialVariables || []).find(x => x.name === "Open"), l = (i.initialVariables || []).find(x => x.name === "Label"); if (v) bad.push((l ? l.value : i.name) + "'s gate has an Open variable (starts awake)"); }
  for (const o of hub.objects) if ((o.variables || []).some(x => x.name === "Open")) bad.push(o.name + " has an Open variable");
  walk(hub.events, e => { if (e.type === "BuiltinCommonInstructions::JsCode" && /get\("Open"\)/.test(codeOf(e))) bad.push("the hub's gate script still reads an Open variable"); });
  if (!JSON.stringify(cs.events).includes('Cat_Fight: { obj: \\"Cat\\", name: \\"Ferocious Beast\\" }')) bad.push("the fight UI table must name the Cat fight's boss Ferocious Beast");
  if (JSON.stringify(hub.instances).includes('"The Cat"')) bad.push("the hub still labels a gate The Cat");
  return bad;
}]);

tests.push(["Cat hind kick (swipe B): every kick hitbox is BEHIND the cat; with the player in front it leaps over him first and lands facing away; with him already behind it just kicks; with him in front it never kicks forward", () => {
  const bad = [], { Scene, bossScript } = require("./sim"), sc0 = load().scenes.find(s => s.name === "Cat_Fight"), code = bossScript("Cat_Boss");
  for (const [label, px, bossFacesLeft] of [["player in front", 500, false], ["player behind", 880, true]]) {
    const sc = new Scene(sc0, "Cat_Fight"), boss = sc.spawn("Cat", 1000, 657), player = sc.spawn("Player", px, 457), fn = scriptFn(code);
    // The boss starts facing left (toward a player at 500); "player behind" turns it to face right, away from him.
    fn(sc, {}); const kit = sc.__bossKit; kit.force("swipeB");
    if (bossFacesLeft) { kit.face(1); }
    const seen = new Set(); let leapt = false, kicks = 0, touched = false;
    for (let i = 0; i < 60 * 20 && kit.script; i++) {
      sc.time += 1 / 60; for (const n of ["JustPostureBroken", "JustRecovered", "JustHitPlayer", "JustDodgedHit", "JustLostLife", "JustDied", "JustDeflected", "JustStaggered", "JustHitByPlayer"]) boss.vars.get(n).setBoolean(false);
      fn(sc, {}); if (boss.y < 640) leapt = true;
      for (const h of sc.list("EnemyHitbox")) if (!seen.has(h)) { seen.add(h); kicks++; const cx = h.x + h.w / 2, facing = boss.flipped ? -1 : 1; if ((cx - boss.x) * facing >= 0) bad.push(label + ": a kick hitbox was in FRONT of the cat (x " + Math.round(cx) + ", cat " + Math.round(boss.x) + ", facing " + facing + ")"); if (Math.abs(cx - player.x) < 150) touched = true; }
    }
    if (!kicks) bad.push(label + ": no kick at all"); else if (!touched) bad.push(label + ": the kick never reached the player behind it");
    if (label === "player in front" && !leapt) bad.push("with the player in front it should leap over him first");
    if (label === "player behind" && leapt) bad.push("with the player already behind it should not leap");
  }
  return bad;
}]);

tests.push(["Cat strike zones (off in the game, on here): every zone drawn for a wind-up or a hitbox is removed again (all moves, all phases, and an interrupted move); the tell zones exist before the hitbox does", () => {
  const bad = [], { Scene, bossScript } = require("./sim"), sc0 = load().scenes.find(s => s.name === "Cat_Fight"), code = bossScript("Cat_Boss").replace('"zones":false', '"zones":true');   // the Cat ships with zones off (cat.def.js); turned on here so the drawing code stays tested
  const saved = global.PIXI; let made = 0, destroyed = 0;
  global.PIXI = { Graphics: function () { this.alpha = 1; this.x = 0; this.y = 0; this.beginFill = () => {}; this.drawRect = () => {}; this.endFill = () => {}; made++; this.destroy = () => { destroyed++; }; } };
  try {
    for (const lives of [3, 2, 1]) for (const m of ["swipeA", "swipeB", "swipeC", "pounce", "zoom", "burrow", "flurry", "maul"]) {
      made = 0; destroyed = 0;
      const sc = new Scene(sc0, "Cat_Fight"), boss = sc.spawn("Cat", 1000, 657); sc.spawn("Player", 500, 457);
      boss.vars.get("Lives").setNumber(lives);
      sc.__hideBars = true;      // no bleed meter: only the zones' drawings are counted here
      const fn = scriptFn(code); fn(sc, {}); const kit = sc.__bossKit; kit.force(m);
      let firstZone = -1, firstHit = -1;
      for (let i = 0; i < 60 * 20 && kit.script; i++) {
        sc.time += 1 / 60; fn(sc, {});
        if (firstZone < 0 && made > 0) firstZone = i; if (firstHit < 0 && sc.created.Cat_Hitbox) firstHit = i;
      }
      if (!made) bad.push(m + " (" + lives + "): drew no zone at all");
      if (firstZone >= 0 && firstHit >= 0 && firstZone > firstHit) bad.push(m + ": the zone appeared after the hitbox");
      if (m !== "burrow" || true) { kit.interrupt((function* () { yield; })(), "Neutral"); }
      if (made !== destroyed) bad.push(m + " (" + lives + " lives): " + made + " zones made, " + destroyed + " removed");
    }
  } finally { global.PIXI = saved; }
  return bad;
}]);

tests.push(["Cat claw slash: each high claw swipe draws a red Cat_Slash in front of the cat (mirrored when it faces left), at the moment the hitbox appears, and removes it again", () => {
  const bad = [], { Scene, bossScript } = require("./sim"), sc0 = load().scenes.find(s => s.name === "Cat_Fight"), code = bossScript("Cat_Boss");
  for (const [label, px, expectFlip] of [["player on the right", 1200, false], ["player on the left", 100, true]]) {
    const sc = new Scene(sc0, "Cat_Fight"), boss = sc.spawn("Cat", 640, 657); sc.spawn("Player", px, 457);
    const fn = scriptFn(code); fn(sc, {}); const kit = sc.__bossKit; kit.force("swipeA");
    let seen = null, hitAt = -1, slashAt = -1;
    for (let i = 0; i < 60 * 8 && kit.script; i++) {
      sc.time += 1 / 60; fn(sc, {});
      if (hitAt < 0 && sc.created.Cat_Hitbox) hitAt = i; if (slashAt < 0 && sc.created.Cat_Slash) { slashAt = i; seen = sc.list("Cat_Slash")[0]; }
      if (seen && !seen.checked) { seen.checked = true; seen.snap = { cx: seen.x, cy: seen.y, flipped: seen.flipped, anim: seen.anim, cat: boss.x }; }
    }
    if (!sc.created.Cat_Slash) { bad.push(label + ": no Cat_Slash was drawn for a swipe"); continue; }
    if (sc.created.Cat_Slash < 2) bad.push(label + ": a two claw combo should draw two slashes, drew " + sc.created.Cat_Slash);
    if (slashAt !== hitAt) bad.push(label + ": the slash (frame " + slashAt + ") should appear with the hitbox (frame " + hitAt + ")");
    if (seen.snap.flipped !== expectFlip) bad.push(label + ": slash mirrored " + seen.snap.flipped + ", expected " + expectFlip);
    if (seen.snap.anim !== "Horizontal") bad.push(label + ": expected the Horizontal slash, got " + seen.snap.anim);
    const dir = expectFlip ? -1 : 1; if (Math.abs((seen.snap.cx - seen.snap.cat) * dir - 94.5) > 3) bad.push(label + ": the slash should be centred on the cat's front point (94.5 px in front), centre " + Math.round(seen.snap.cx) + ", cat " + Math.round(seen.snap.cat) + ")");
    if (Math.abs(seen.snap.cy - (657 - 35 - 25)) > 3) bad.push(label + ": the slash should sit 25 px above the front point (y " + (657 - 35 - 25) + "), is at " + Math.round(seen.snap.cy));
    for (let i = 0; i < 20; i++) { sc.time += 1 / 60; fn(sc, {}); }   // 0.33 s: past the slash's life, before the director starts another move
    if (sc.list("Cat_Slash").length) bad.push(label + ": a slash was left in the scene");
  }
  return bad;
}]);

tests.push(["Cat landing dust: each pounce (two in the last life) puffs a Cat_Dust where it lands, on the floor, and removes it again", () => {
  const bad = [], { Scene, bossScript } = require("./sim"), sc0 = load().scenes.find(s => s.name === "Cat_Fight"), code = bossScript("Cat_Boss");
  for (const [lives, want] of [[3, 1], [1, 2]]) {
    const sc = new Scene(sc0, "Cat_Fight"), boss = sc.spawn("Cat", 1000, 657), player = sc.spawn("Player", 500, 457); boss.vars.get("Lives").setNumber(lives);
    player.vars.get("Iframe").setBoolean(true);     // (he rolls through them: a catch has its own dust, as the cat hops off)
    const fn = scriptFn(code); fn(sc, {}); const kit = sc.__bossKit; kit.force("pounce");
    const spots = []; let airborne = false;
    for (let i = 0; i < 60 * 8 && kit.script; i++) {
      sc.time += 1 / 60; fn(sc, {}); if (boss.y < 645) airborne = true;
      for (const d of sc.list("Cat_Dust")) if (!d.seen) { d.seen = true; spots.push({ cx: d.x, midY: d.y, cat: boss.x, y: boss.y, wasAirborne: airborne }); }
    }
    if (spots.length !== want) bad.push(lives + " lives: expected " + want + " dust cloud(s), got " + spots.length);
    for (const p of spots) {
      if (Math.abs(p.cx - p.cat) > 2) bad.push("the dust is not centred under the cat (dust " + Math.round(p.cx) + ", cat " + Math.round(p.cat) + ")");
      if (p.y < 655) bad.push("the dust came before the cat landed (cat y " + Math.round(p.y) + ")");
      if (Math.abs(p.midY - 657) > 3) bad.push("the dust belongs at the cat's origin on the floor (y 657), is at " + Math.round(p.midY));
    }
    for (let i = 0; i < 30; i++) { sc.time += 1 / 60; fn(sc, {}); }
    if (sc.list("Cat_Dust").length) bad.push(lives + " lives: a dust cloud was left in the scene");
  }
  return bad;
}]);

for (const C of [{ boss: "Cat", scene: "Cat_Fight", sheet: "Cat_Boss", first: "swipeA", key: "Numpad4", move: /^pounce$/i, box: "Cat_Hitbox" }, { boss: "Bladekeeper", scene: "Bladekeeper_Fight", sheet: "Bladekeeper_Boss", first: "combo", key: "Numpad1", move: /combo/i, box: "Bladekeeper_Hitbox" }]) tests.push([C.boss + " debug idle (Numpad 0): it cancels the move it is in and makes none of its own; a move key starts that one move, after which it idles again; toggling off brings the director back", () => {
  const bad = [], { Scene, bossScript } = require("./sim"), sc0 = load().scenes.find(s => s.name === C.scene), code = bossScript(C.sheet);
  const sc = new Scene(sc0, C.scene), boss = sc.spawn(C.boss, 1000, 657); sc.spawn("Player", 500, 457);
  const fn = scriptFn(code); let keys = new Set();
  const gd = { evtTools: { input: { wasKeyJustPressed: (s, k) => keys.has(k) } } };
  const frame = (...k) => { sc.time += 1 / 60; keys = new Set(k); fn(sc, gd); keys = new Set(); };
  const kit = () => sc.__bossKit, moved = () => sc.created[C.box] || 0;
  frame(); kit().force(C.first);                                       // out of the opening, as the debug keys do
  for (let i = 0; i < 60 * 8 && kit().script; i++) frame();
  for (let i = 0; i < 40; i++) frame();                                 // the director has taken over
  frame("Numpad0");
  if (!kit().debugIdle) bad.push("Numpad0 should turn force idle on");
  if (kit().state !== "DebugIdle") bad.push("the state should be DebugIdle right after the toggle, is " + kit().state);
  const hb = moved(); for (let i = 0; i < 60 * 12; i++) frame();
  if (moved() !== hb) bad.push("it made a move by itself while force idle was on");
  if (kit().state !== "DebugIdle") bad.push("it should stay in DebugIdle, is " + kit().state);
  // One move on request, then idle again.
  frame(C.key);
  let ran = false; for (let i = 0; i < 60 * 8 && !(ran && kit().state === "DebugIdle"); i++) { frame(); if (C.move.test(kit().state)) ran = true; }
  if (!ran) bad.push(C.key + " should have started its move");
  if (kit().state !== "DebugIdle") bad.push("after the one move it should be idle again, is " + kit().state);
  const hb2 = moved(); for (let i = 0; i < 60 * 8; i++) frame(); if (moved() !== hb2) bad.push("it made another move after the forced one");
  // Toggling off brings the moves back.
  frame("Numpad0"); if (kit().debugIdle) bad.push("a second press should turn it off");
  const hb3 = moved(); for (let i = 0; i < 60 * 12; i++) frame(); if (moved() === hb3 && !Object.keys(sc.created).some(n => n === "Cat_Dust" || n === "Cat_Slash" || n === "Bladekeeper_Blade")) bad.push("after turning force idle off it never moved again");
  return bad;
}]);

// Helper for the Cat tests below: a running fight with the player standing still.
function catRun(move, px, lives) {
  const { Scene, bossScript } = require("./sim"), sc0 = load().scenes.find(s => s.name === "Cat_Fight"), code = bossScript("Cat_Boss");
  const sc = new Scene(sc0, "Cat_Fight"), boss = sc.spawn("Cat", 1000, 657), player = sc.spawn("Player", px === undefined ? 500 : px, 457); if (lives) boss.vars.get("Lives").setNumber(lives);
  const fn = scriptFn(code); fn(sc, {}); const kit = sc.__bossKit; kit.force(move);
  return { sc, boss, player, kit, frame() { sc.time += 1 / 60; fn(sc, {}); } };
}

// The Cat's pounce grab: a running pounce against a standing player, with what he has up (`set`: player variables; `since`: seconds on his DeflectTimer).
function pounceRun(opt) {
  opt = opt || {};
  const r = catRun(opt.move || "pounce", 500, opt.lives || (opt.move ? undefined : 2)), pv = r.player.getVariables();
  r.player.getTimerElapsedTimeInSeconds = () => (opt.since === undefined ? 99 : opt.since);
  r.player.playing = true; r.player.pauseAnimation = () => { r.player.playing = false; }; r.player.playAnimation = () => { r.player.playing = true; };
  pv.get("Health").setNumber(100); pv.get("FacingOk").setNumber(1);
  for (const [n, v] of Object.entries(opt.set || {})) pv.get(n).setNumber(v);
  r.pv = pv; r.n = n => pv.get(n).getAsNumber(); r.b = n => pv.get(n).getAsBoolean();
  r.run = (until, max) => { for (let i = 0; i < (max || 600) && r.kit.script; i++) { r.frame(); if (until && until()) return true; } return false; };
  return r;
}

tests.push(["Decoy spawns from a dodge: only with it in a slot, the cooldown ready (6 s) and a boss that can be fooled fighting (the Cat or the Bladekeeper); it stands where the dodge began; no HP cost; R does not use it; it puffs when hit or after 2 s", () => {
  const bad = [], { Scene } = require("./sim"), saved = global.PIXI;
  const cs = load().sheets.find(x => x.name === "Combat_Shared"); let code = null; walk(cs.events, e => { const c = e.type === "BuiltinCommonInstructions::JsCode" ? codeOf(e) : ""; if (c.includes("const POWER = {")) code = c; });
  const make = (opt) => {
    opt = opt || {};
    const name = opt.scene || "Cat_Fight", sc = new Scene(load().scenes.find(x => x.name === name), name), player = sc.spawn("Player", 400, 481), boss = name === "HUB_Area" ? null : sc.spawn(opt.boss || "Cat", 900, 657), pv = player.vars;
    if (boss) boss.vars.get("AIState").setString(opt.state || "Neutral");
    const slot = n => sc.globals.get(n); slot("LoadoutSlot1").setString(opt.slot === undefined ? "decoy" : opt.slot); slot("LoadoutSlot2").setString(""); slot("LoadoutSlot3").setString("");
    pv.get("Health").setNumber(100);
    let keys = new Set();
    const gd = { evtTools: { input: { wasKeyJustPressed: (x, k) => keys.has(k), isKeyPressed: () => false } } }, fn = scriptFn(code);
    const frame = (...k) => { sc.time += 1 / 60; keys = new Set(k); fn(sc, gd); keys = new Set(); };
    const dodge = () => { frame(); pv.get("IsRolling").setBoolean(true); player.x += 7; frame(); for (let i = 0; i < 20; i++) { player.x += 7; frame(); } pv.get("IsRolling").setBoolean(false); frame(); };
    return { sc, player, boss, pv, frame, dodge, made: () => sc.created.Player_Decoy || 0, up: () => sc.list("Player_Decoy").length };
  };
  let r = make(); r.frame(); r.dodge();
  if (r.made() !== 1 || !r.sc.__decoy) return ["a dodge with Decoy in a slot should leave an afterimage"];
  const o = r.sc.list("Player_Decoy")[0];
  if (o.x !== 400 || r.sc.__decoy.x !== 400) bad.push("it stands where the dodge began (400), got " + o.x + " and aim " + r.sc.__decoy.x);
  if (r.pv.get("Health").getAsNumber() !== 100 || r.pv.get("SacrificeHP").getAsNumber() !== 0) bad.push("no HP cost");
  r.dodge(); if (r.made() !== 1) bad.push("a dodge during the cooldown leaves nothing");
  for (let i = 0; i < 60 * 2; i++) r.frame(); if (r.up() !== 0 || r.sc.__decoy.left > 0) bad.push("it is gone after 2 s");
  for (let i = 0; i < 60 * 2.8; i++) r.frame(); r.dodge(); if (r.made() !== 1) bad.push("still cooling down at about 5.6 s");
  for (let i = 0; i < 60 * 1; i++) r.frame(); r.dodge(); if (r.made() !== 2) bad.push("ready again after 6 s");
  r.sc.__decoy.hit = true; r.frame(); if (r.up() !== 0) bad.push("a struck decoy puffs away at once");
  for (const [label, opt] of [["without Decoy equipped", { slot: "bloom" }], ["before the fight (Intro)", { state: "Intro" }], ["while the Cat is down", { state: "Stunned" }], ["against the Samurai in his intermission", { scene: "Samurai_Fight", boss: "Samurai_NPC", state: "Intermission" }], ["against the Fire Knight in his intro", { scene: "Fire_Knight_Fight", boss: "Fire_Knight", state: "Intro" }], ["in the hub", { scene: "HUB_Area" }]]) {
    const x = make(opt); x.frame(); x.dodge(); if (x.made() !== 0) bad.push(label + ": no afterimage");
  }
  const b = make({ scene: "Bladekeeper_Fight", boss: "Bladekeeper" }); b.frame(); b.dodge(); if (b.made() !== 1) bad.push("the Bladekeeper can be fooled too");
  const sh = make({ scene: "HUB_Shade", boss: "Shade" }); sh.frame(); sh.dodge(); if (sh.made() !== 1) bad.push("the Shade can be fooled too");
  const lr = make({ scene: "Leaf_Ranger_Fight", boss: "Leaf_Ranger" }); lr.frame(); lr.dodge(); if (lr.made() !== 1) bad.push("the Leaf Ranger can be fooled too");
  for (const [scene, boss, state] of [["Samurai_Fight", "Samurai_NPC", "AggroReady"], ["Fire_Knight_Fight", "Fire_Knight", "Neutral"]]) { const x = make({ scene, boss, state }); x.frame(); x.dodge(); if (x.made() !== 1) bad.push("the " + boss + " can be fooled too"); }
  for (const state of ["Overgrowth", "PerchStun", "Rally"]) { const x = make({ scene: "Leaf_Ranger_Fight", boss: "Leaf_Ranger", state }); x.frame(); x.dodge(); if (x.made() !== 0) bad.push("the Ranger in " + state + ": no afterimage"); }
  // A melee strike (decoy.hit) confuses a boss that can be hurt: the "?" shows over it, and the Ranger gets Petal step's flinch (the kit bosses flinch themselves).
  for (const [boss, scene, ranger, vulnerable] of [["Cat", "Cat_Fight", 0, 1], ["Bladekeeper", "Bladekeeper_Fight", 0, 1], ["Leaf_Ranger", "Leaf_Ranger_Fight", 1, 1], ["Leaf_Ranger", "Leaf_Ranger_Fight", 0, 0], ["Samurai_NPC", "Samurai_Fight", 1, 1], ["Fire_Knight", "Fire_Knight_Fight", 1, 1]]) {
    const marks = [];
    global.PIXI = { Text: function (t) { const o = { text: t, anchor: { set() {} }, destroyed: false, destroy() { this.destroyed = true; } }; marks.push(o); return o; } };
    const x = make({ boss, scene }); x.sc.getLayer = () => ({ getRenderer: () => ({ getRendererObject: () => ({ addChild() {} }) }) });
    x.pv.get("BossVulnerable").setNumber(vulnerable); x.frame(); x.dodge();
    const asked = () => x.pv.get("PetalFire").getAsNumber();
    if (marks.some(m => m.text === "?") || asked()) bad.push(boss + ": nothing is confused before a strike");
    x.sc.__decoy.hit = true; x.frame();
    const q = marks.filter(m => m.text === "?");
    if (q.length !== vulnerable) bad.push(boss + (vulnerable ? ": one ? over it, got " : " (cannot be hurt): no ?, got ") + q.length);
    if (asked() !== ranger) bad.push(boss + ": PetalFire should be " + ranger + ", is " + asked());
    for (let i = 0; i < 60; i++) x.frame();
    if (q.some(m => !m.destroyed)) bad.push(boss + ": the ? goes after 0.9 s");
  }
  global.PIXI = saved;
  // R does nothing and spends nothing.
  r = make(); r.frame(); r.frame("r"); r.dodge(); if (r.made() !== 1) bad.push("pressing R with Decoy selected must not spend its cooldown");
  global.PIXI = saved;
  return bad;
}]);

// A fight with a decoy: the player has moved away to playerX, the afterimage stands at decoyX.
// (`stands`: how long the decoy lasts. In the game it is 2 s, which a slow wind-up can outlast; the aim is tested with one that stays.)
function lureRun(boss, move, lives, decoyX, playerX, stands) {
  const { Scene, bossScript } = require("./sim"), sheet = boss + "_Boss", sc = new Scene(load().scenes.find(x => x.name === boss + "_Fight"), boss + "_Fight");
  const o = sc.spawn(boss, 900, 657), player = sc.spawn("Player", playerX, 457); o.vars.get("Lives").setNumber(lives);
  const fn = new Function("runtimeScene", "gdjs", bossScript(sheet)); fn(sc, {}); const kit = sc.__bossKit; kit.force(move); o.vars.get("Invulnerable").setBoolean(false);   // (after the intro: an active fight, he can be hurt)
  const d = { x: decoyX, left: stands || 2, hit: false }; sc.__decoy = d;
  const seen = new Set(), hits = [];
  const frame = () => { sc.time += 1 / 60; d.left -= 1 / 60; fn(sc, {}); for (const h of sc.list("EnemyHitbox")) if (!seen.has(h)) { seen.add(h); hits.push({ l: h.x, r: h.x + h.w }); } };
  return { sc, boss: o, player, kit, d, frame, hits };
}

tests.push(["Decoy fools the Cat: it faces and attacks the afterimage, not the player; its swipes, pounce and grab land there (the grab catches nobody); the melee strike on it confuses the Cat at once (the move is cut off with the flinch, its hitboxes gone, and it aims at the player again, with no quiet opening after)", () => {
  const bad = [];
  for (const [move, lives] of [["swipeA", 3], ["pounce", 3], ["pounce", 2], ["burrow", 2], ["maul", 1]]) {
    const tag = move + " (" + lives + "): ", r = lureRun("Cat", move, lives, 400, 1150, 6);
    let near = 1e9, struck = false, grabbed = false, after = 0;
    for (let i = 0; i < 60 * 14 && after < 2; i++) {
      r.frame(); near = Math.min(near, Math.abs(r.boss.x - 400));
      if (r.player.vars.get("IsGrabbed").getAsBoolean()) grabbed = true;
      if (r.d.hit) { struck = true; after++; }
    }
    if (near > 260) bad.push(tag + "it should go for the decoy at 400, came no nearer than " + Math.round(near));
    if (!struck) { bad.push(tag + "no attack ever struck the decoy"); continue; }
    if (grabbed) bad.push(tag + "the player, 750 px away, must not be grabbed");
    if (r.hits.some(h => h.l <= 1150 && h.r >= 1150)) bad.push(tag + "a hit landed on the player's spot");
    if (r.kit.state !== "Stagger" || r.boss.anim !== "hurt") bad.push(tag + "struck, it should flinch at once, is " + r.kit.state + " " + r.boss.anim);
    if (r.sc.list("EnemyHitbox").length) bad.push(tag + "the move's hitboxes should be gone");
    if (r.kit.lure || r.kit.px() !== 1150) bad.push(tag + "confused, it aims at the player again");
  }
  // Time out without a strike: back to the player, no lingering.
  const t = lureRun("Cat", "hiss", 3, 400, 1150); for (let i = 0; i < 60 * 2 + 5; i++) t.frame();
  if (t.kit.lure || t.kit.px() !== 1150) bad.push("an unstruck decoy stops mattering when its 2 s are up");
  // What touches him still uses where he really is: standing beside the grab's real target gets him caught.
  const g = lureRun("Cat", "pounce", 2, 480, 560); let caught = false; for (let i = 0; i < 60 * 8 && g.kit.script; i++) { g.frame(); if (g.player.vars.get("IsGrabbed").getAsBoolean()) caught = true; }
  if (!caught) bad.push("a player still within reach of where the grab lands is caught");
  return bad;
}]);

tests.push(["Decoy fools the Bladekeeper: her combo, roll cut and garden go for the afterimage and strike it, which confuses her at once; her thrown knife and her dive (aimed at it) pass through it and do nothing", () => {
  const bad = [];
  for (const [move, lives] of [["combo", 2], ["roll", 2], ["garden", 1]]) {
    const r = lureRun("Bladekeeper", move, lives, 400, 1150, 6); let first = null, before = [];
    for (let i = 0; i < 60 * 14 && !r.d.hit; i++) { r.frame(); if (first === null && r.kit.lure) first = r.kit.px(); before = r.hits.slice(); }
    if (first !== 400) bad.push(move + ": she should aim at 400, aimed at " + first);
    if (!r.d.hit) { bad.push(move + ": nothing of hers ever struck the decoy"); continue; }
    if (before.some(h => h.l <= 1150 && h.r >= 1150) && move !== "roll") bad.push(move + ": a hit landed on the player's spot");
    r.frame(); if (r.kit.state !== "Stagger" || r.boss.anim !== "hit" || r.kit.lure) bad.push(move + ": struck, she should flinch at once, is " + r.kit.state + " " + r.boss.anim);
  }
  const t = lureRun("Bladekeeper", "throw", 2, 400, 1150, 6); let passed = false, flinched = false;
  for (let i = 0; i < 70; i++) { t.frame(); if (t.kit.shots.some(s => s.o.getX() < 380)) passed = true; if (t.kit.state === "Stagger") flinched = true; }
  if (t.d.hit || flinched) bad.push("a thrown knife must do nothing to the decoy");
  if (!passed) bad.push("no knife flew past the decoy (the check proves nothing)");
  // The dive: aimed at the decoy and landing on it, played through to the end; it stands, and she is not cut off.
  const a = lureRun("Bladekeeper", "air", 1, 400, 1150, 6); let over = false, cut = false, landed = false;
  for (let i = 0; i < 60 * 6 && !over; i++) { a.frame(); if (a.kit.state === "Stagger") cut = true; if (a.sc.list("EnemyHitbox").some(h => h.x <= 400 && h.x + h.w >= 400)) landed = true; if (a.kit.state === "Neutral") over = true; }
  if (!landed) bad.push("the dive should come down on the decoy");
  if (a.d.hit || cut || !over) bad.push("the dive must not strike the decoy or be cut off");
  return bad;
}]);

tests.push(["Decoy fools the Leaf Ranger: Player.SeenX points at the afterimage while he is fooled (not in his intermissions); only his melee stab strikes it (arrows, rain, beams and the bramble pass through), and then he looks at the player again at once; his aiming events read SeenX and only what touches the player reads him", () => {
  const bad = [], { Scene } = require("./sim"), sc0 = load().scenes.find(x => x.name === "Leaf_Ranger_Fight"), sheet = load().sheets.find(x => x.name === "Leaf_Ranger_Boss");
  const at = sheet.events.findIndex(e => e.type === "BuiltinCommonInstructions::JsCode" && codeOf(e).includes("tools/powers/rangerlure.js"));
  if (at < 0) return ["the Ranger sheet needs the lure script (node tools/powers/build.js)"];
  if (/SeenX|Player.CenterX/.test(JSON.stringify(sheet.events.slice(0, at).filter(e => e.type !== "BuiltinCommonInstructions::Comment")))) bad.push("the lure script must run before any event that reads where the player is");
  const fn = new Function("runtimeScene", "gdjs", codeOf(sheet.events[at]));
  const make = state => {
    const sc = new Scene(sc0, "Leaf_Ranger_Fight"), player = sc.spawn("Player", 1000, 481), ranger = sc.spawn("Leaf_Ranger", 600, 600);
    ranger.vars.get("AIState").setString(state || "Neutral");
    const r = { sc, player, ranger, seen: () => player.vars.get("SeenX").getAsNumber(), state: () => ranger.vars.get("AIState").getAsString(), set: x => ranger.vars.get("AIState").setString(x),
      frame: n => { for (let i = 0; i < (n || 1); i++) { sc.time += 1 / 60; if (sc.__decoy) sc.__decoy.left -= 1 / 60; fn(sc, {}); } },
      decoy: (x, left) => (sc.__decoy = { x: x, left: left || 2, hit: false }),
      thing: (name, x, y, w, h) => { const o = sc.spawn(name, x, y); o.w = w || 40; o.h = h || 40; o.setWidth(o.w); return o; } };
    return r;
  };
  let r = make(); r.frame(); if (r.seen() !== 1000) bad.push("without a decoy SeenX is the player (1000), got " + r.seen());
  const d = r.decoy(300); r.frame(); if (r.seen() !== 300) bad.push("fooled: SeenX should be the decoy's 300, got " + r.seen());
  r.player.x = 1100; r.frame(); if (r.seen() !== 300) bad.push("it stays on the decoy while the player moves");
  r.frame(60 * 2); if (r.seen() !== 1100 || r.state() !== "Neutral") bad.push("unstruck and out of time: back to the player, no opening, got " + r.seen() + " " + r.state());
  for (const state of ["Intro", "Overgrowth", "PerchStun"]) { const x = make(state); x.decoy(300); x.frame(); if (x.seen() !== 1000) bad.push("in " + state + " he is not fooled"); }
  // Struck: only by his melee stab. Arrows, rain, beams and the bramble pass through.
  const feet = 481 + 80;
  for (const [label, name, melee, x, spent, want] of [["his stab", "Ranger_Hitbox", true, 290, false, true], ["a stab far away", "Ranger_Hitbox", true, 700, false, false], ["a spent stab", "Ranger_Hitbox", true, 290, true, false], ["the rain or a beam", "Ranger_Hitbox", false, 290, false, false], ["an arrow through it", "Ranger_Arrow", false, 285, false, false], ["the rising bramble", "Ranger_Bramble", false, 280, false, false]]) {
    const q = make("Stab"), dd = q.decoy(300); q.frame();
    const o = q.thing(name, x, feet - 60); if (spent) o.vars.get("HasHit").setBoolean(true); if (name === "Ranger_Hitbox") o.vars.get("IsMelee").setBoolean(melee); if (name === "Ranger_Bramble") { o.getAnimationFrame = () => 4; }
    q.frame(); if (dd.hit !== want) bad.push(label + (want ? " should strike the decoy" : " must not strike it"));
    if (q.seen() !== (want ? 1000 : 300)) bad.push(label + ": SeenX should be " + (want ? "the player again at once" : "still the decoy") + ", got " + q.seen());
  }
  // The events: who reads the real player.
  const real = ["It hit: an entangle arrow", "It hit: a poison arrow", "Thorn wall trap", "Debug, page 2, Numpad 6"]; let aimed = 0;
  (function check(list) { let note = ""; for (const e of list) { if (e.type === "BuiltinCommonInstructions::Comment") { note = String(e.comment); continue; }
    const own = JSON.stringify([e.conditions, e.actions]); if (own.includes("Player.Variable(SeenX)")) aimed++;
    if (own.includes("Player.CenterX()") && !real.some(x => note.startsWith(x))) bad.push("an aiming event still reads the real player: " + note.slice(0, 80));
    if (own.includes("SeenX") && real.some(x => note.startsWith(x))) bad.push("a contact event reads SeenX: " + note.slice(0, 80));
    if (own.includes('\\"Fooled\\"')) bad.push("no event may act in the Fooled state");
    if (e.events) check(e.events); } })(sheet.events);
  if (aimed < 60) bad.push("expected the Ranger's aiming to read SeenX, only " + aimed + " events do");
  return [...new Set(bad)].slice(0, 8);
}]);

tests.push(["Decoy fools the Fire Knight, the Samurai and the Gunslinger: Player.SeenX (and SeenY) points at the afterimage while the boss is fooled, not in his protected states; his melee hitbox striking it confuses him at once (the Gunslinger has no melee: the decoy only stands); every aiming event reads SeenX and only what touches the player reads the player",
  () => {
    const bad = [], { Scene } = require("./sim"), project = load();
    const CASES = [
      { name: "Fire Knight", sheet: "Fire_Knight_Boss", scene: "Fire_Knight_Fight", boss: "Fire_Knight", state: "AIState", ok: "Neutral", no: ["Intro", "Stagger", "Rekindle"], hit: "FK_Hitbox", real: [], min: 20 },
      { name: "Samurai", sheet: "Samurai_Boss", scene: "Samurai_Fight", boss: "Samurai_NPC", state: "AIState", ok: "AggroReady", no: ["Intermission", "Ultimate", "GrabTell", "GrabHold"], hit: "Samurai_Hitbox", min: 60,
        real: ["Metal coat", "Debug", "Grab", "Back stab", "Every second grab", "Roll deflect", "Petal counter", "Turn the player", "Ultimate", "Intermission", "Boss: at 75%"] },
      { name: "Gunslinger", scene: "Gunslinger", boss: "Gunslinger_NPC", state: "", ok: "", no: [], hit: "", real: [], min: 8 }
    ];
    for (const c of CASES) {
      const sc0 = project.scenes.find(x => x.name === c.scene), holder = c.sheet ? project.sheets.find(x => x.name === c.sheet) : sc0, events = holder.events;
      const at = events.findIndex(e => e.type === "BuiltinCommonInstructions::JsCode" && codeOf(e).includes("tools/powers/bosslure.js"));
      if (at < 0) { bad.push(c.name + ": needs the lure script (node tools/powers/build.js)"); continue; }
      if (/SeenX|Player.CenterX/.test(JSON.stringify(events.slice(0, at).filter(e => e.type !== "BuiltinCommonInstructions::Comment" && e.type !== "BuiltinCommonInstructions::Link")))) bad.push(c.name + ": the lure script must run before any event that reads where the player is");
      const fn = new Function("runtimeScene", "gdjs", codeOf(events[at]));
      const make = state => {
        const sc = new Scene(sc0, c.scene), player = sc.spawn("Player", 1000, 481), boss = sc.spawn(c.boss, 600, 600);
        if (c.state) boss.vars.get(c.state).setString(state || c.ok);
        return { sc, player, boss, seen: () => player.vars.get("SeenX").getAsNumber(),
          frame: n => { for (let i = 0; i < (n || 1); i++) { sc.time += 1 / 60; if (sc.__decoy) sc.__decoy.left -= 1 / 60; fn(sc, {}); } },
          decoy: x => (sc.__decoy = { x: x, cy: 470, left: 2, hit: false }) };
      };
      let r = make(); r.frame(); if (r.seen() !== 1000) bad.push(c.name + ": without a decoy SeenX is the player (1000), got " + r.seen());
      r.decoy(300); r.frame(); if (r.seen() !== 300) bad.push(c.name + ": fooled: SeenX should be the decoy's 300, got " + r.seen());
      if (r.player.vars.get("SeenY").getAsNumber() !== 470) bad.push(c.name + ": SeenY should be the decoy's height (470)");
      r.player.x = 1100; r.frame(); if (r.seen() !== 300) bad.push(c.name + ": it stays on the decoy while the player moves");
      r.frame(60 * 2); if (r.seen() !== 1100) bad.push(c.name + ": out of time: back to the player, got " + r.seen());
      for (const state of c.no) { const x = make(state); x.decoy(300); x.frame(); if (x.seen() !== 1000) bad.push(c.name + " in " + state + " is not fooled"); }
      if (c.hit) {
        const feet = 481 + 80;
        for (const [label, x, melee, spent, want] of [["his melee hitbox", 290, true, false, true], ["a melee hitbox far away", 700, true, false, false], ["a spent hitbox", 290, true, true, false], ["a hitbox that is not melee", 290, false, false, false]]) {
          const q = make(), d = q.decoy(300); q.frame();
          const o = q.sc.spawn(c.hit, x, feet - 60); o.w = 40; o.h = 40; o.setWidth(40); if (spent) o.vars.get("HasHit").setBoolean(true); o.vars.get("IsMelee").setBoolean(melee);
          q.frame(); if (d.hit !== want) bad.push(c.name + ": " + label + (want ? " should strike the decoy" : " must not strike it"));
          if (q.seen() !== (want ? 1000 : 300)) bad.push(c.name + ": after " + label + " SeenX should be " + (want ? "the player again at once" : "still the decoy") + ", got " + q.seen());
        }
      }
      // The events: who reads the real player.
      let aimed = 0;
      (function check(list, realParent) { let note = ""; for (const e of list) { if (e.type === "BuiltinCommonInstructions::Comment") { note = String(e.comment); continue; }
        const real = realParent || c.real.some(x => note.startsWith(x)), own = JSON.stringify([e.conditions, e.actions]);
        if (!(e.type === "BuiltinCommonInstructions::JsCode") && own.includes("Player.Variable(SeenX)")) aimed++;
        if (e.type !== "BuiltinCommonInstructions::JsCode" && own.includes("Player.CenterX()") && !real) bad.push(c.name + ": an aiming event still reads the real player: " + note.slice(0, 80));
        if (own.includes("SeenX") && real) bad.push(c.name + ": a contact event reads SeenX: " + note.slice(0, 80));
        if (e.events) check(e.events, real); } })(events, false);
      if (aimed < c.min) bad.push("expected the " + c.name + "'s aiming to read SeenX in at least " + c.min + " events, only " + aimed + " do");
    }
    return [...new Set(bad)].slice(0, 10);
  }]);

tests.push(["hub decay (brands only, every 2nd brand): level = floor(brands / 2) up to 3; each level tints the backdrop and furniture darker, shrinks the hearth, its glow and its embers, tears the banners (from the 2nd brand), adds cobwebs, rubble and cracked windows (from the 4th; the windows shatter at the 6th), puts more ordinary lights out (the same ones stay out), dims the moonbeams, thins the stray cats (none at the last level) and adds keeper lines", () => {
  const bad = [], { Scene } = require("./sim"), HUB = require("../hub/hub.js"), D = HUB.decay, hub = load().scenes.find(x => x.name === "HUB_Area");
  const codeWith = text => { let c = null; walk(hub.events, e => { const t = codeOf(e); if (e.type === "BuiltinCommonInstructions::JsCode" && t.includes(text)) c = t; }); return c; };
  const lightsCode = codeWith("Hub lights. Generated"), straysCode = codeWith("tools/hub/strays.runtime.js"), talkCode = codeWith("progressLine");
  if (!lightsCode || !straysCode || !talkCode) return ["the hub needs its lights, strays and interactions scripts (node tools/hub/build.js)"];
  for (const k of ["far", "near", "fire", "glow", "out", "rays", "strays"]) if (D[k].length !== D.max + 1) bad.push("DECAY." + k + " needs one entry per level");
  for (const k of ["fire", "glow", "rays", "strays"]) for (let i = 1; i < D[k].length; i++) if (D[k][i] > D[k][i - 1]) bad.push("DECAY." + k + " must not rise with the level");
  for (let i = 1; i < D.out.length; i++) if (D.out[i] < D.out[i - 1]) bad.push("DECAY.out must not fall with the level");
  if (D.perBrands !== 2 || D.max !== 3) bad.push("every 2nd brand, up to level 3");
  for (let lv = 0; lv <= D.max; lv++) { const looks = Object.keys(D.show).filter(n => /^Hub_Banner/.test(n) && lv >= D.show[n][0] && lv <= D.show[n][1]); if (looks.length !== 1) bad.push("exactly one banner look per level (level " + lv + " has " + looks.length + ")"); }
  for (const n of Object.keys(D.show)) if (!hub.objects.some(o => o.name === n)) bad.push(D.show[n] + ": the hub has no object " + n);
  if (D.fire[D.max] !== 0) bad.push("the hearth is out at the last level");
  for (const k of [0, 1, 2]) if (HUB.items.filter(i => /^Hub_Window_Shattered_/.test(i.name)).length !== 5 || HUB.items.filter(i => /^Hub_Window_Cracked_/.test(i.name)).length !== 4) bad.push("four cracked, five shattered and three dirt window looks");
  if (D.keeperLines === undefined && !(HUB.keeper.decay.length === D.max + 1 && HUB.keeper.decay[0].length === 0 && HUB.keeper.decay.slice(1).every(l => l.length >= 2))) bad.push("the keeper needs lines for levels 1 to 3");
  const spoiler = /shade|brand|six|6/i; for (const l of [].concat(...HUB.keeper.decay)) if (spoiler.test(l)) bad.push("a keeper decay line must stay cryptic (no Shade, no counting): " + l);
  // The lights script, at every brand count.
  const lf = scriptFn(lightsCode), savedPixi = global.PIXI;
  global.PIXI = { Container: function () { this.addChild = () => {}; this.removeChild = () => {}; }, Graphics: function () { this.beginFill = () => {}; this.drawRect = () => {}; this.endFill = () => {}; }, Sprite: function () {} };
  const lights = brands => {
    const sc = new Scene(hub, "HUB_Area"), g = sc.getGame(); sc.getGame = () => Object.assign(g, { getRenderer: () => ({ getPIXIRenderer: () => ({ generateTexture: () => ({}) }) }) });
    sc.globals.get("BrandCount").setNumber(brands); sc.getElapsedTime = () => 16; sc.getLayer = () => ({ getRenderer: () => ({ getRendererObject: () => ({ addChild() {} }) }) });
    const make = (n, x) => { const o = sc.spawn(n, x, 300), calls = {};
      for (const m of ["setBlendMode", "setColor", "setOpacity", "setLayer", "setZOrder", "setAnimationFrame", "hide", "setPosition", "setScale", "setWidth", "setHeight", "setX", "setY"]) { const orig = o[m]; o[m] = function (...a) { calls[m] = a; return orig ? orig.apply(this, a) : undefined; }; }
      for (const m of ["getLayer", "getAnimationFrameCount", "getWidth", "getHeight", "getX", "getY"]) if (!o[m]) o[m] = () => m === "getWidth" ? 80 : m === "getHeight" ? 100 : m === "getX" ? o.x : m === "getY" ? o.y : m === "getLayer" ? "" : 1;
      o.calls = calls; return o; };
    const r = { sc, hearth: make("Hub_Hearth_Fire", 2216), torches: [0, 1, 2, 3, 4, 5, 6].map(k => make("Hub_Torch_Fire", k * 512)), ray: make("Hub_God_Ray", 100), far: make("Hub_Cathedral_Far", 0), pew: make("Hub_Pew", 1000), props: Object.keys(D.show).map(n => make(n, 1500)) };
    lf(sc, {}); return r;
  };
  try {
    const rows = [0, 1, 2, 3, 4, 5, 6, 7].map(b => ({ b, level: Math.min(3, Math.floor(b / 2)), r: lights(b) }));
    let prevOut = new Set(), prevRay = Infinity, prevHearth = Infinity, prevFar = Infinity;
    for (const { b, level, r } of rows) {
      const out = new Set(r.torches.map((t, i) => t.calls.hide && t.calls.hide[0] ? i : -1).filter(i => i >= 0)), ray = r.ray.calls.setOpacity[0], hs = r.hearth.calls.setScale ? r.hearth.calls.setScale[0] : 0, far = Number(r.far.calls.setColor[0].split(";")[0]);
      if (hs !== D.fire[level]) bad.push(b + " brands: the hearth flame should be x" + D.fire[level] + ", is x" + hs);
      if (!!r.hearth.calls.hide[0] !== (D.fire[level] <= 0)) bad.push(b + " brands: the hearth should " + (D.fire[level] <= 0 ? "be out (flame hidden)" : "burn"));
      if (far !== D.far[level][0]) bad.push(b + " brands: the backdrop tint should be " + D.far[level].join(";") + ", is " + r.far.calls.setColor[0]);
      Object.keys(D.show).forEach((n, i) => { const there = level >= D.show[n][0] && level <= D.show[n][1]; if (!!r.props[i].calls.hide[0] === there) bad.push(b + " brands: " + n + " should be " + (there ? "there" : "hidden") + " (it is there from level " + D.show[n][0] + " to " + D.show[n][1] + ")"); });
      Object.keys(D.show).forEach((n, i) => { if (/^Hub_Window_Dirt_/.test(n) && level >= D.show[n][0] && r.props[i].calls.setOpacity[0] !== 255 * D.dirt[level]) bad.push(b + " brands: the window dirt should be at opacity " + 255 * D.dirt[level]); });
      if (r.pew.calls.setColor[0] !== D.near[level].join(";")) bad.push(b + " brands: the furniture tint should be " + D.near[level].join(";"));
      if (Math.abs(ray - 255 * D.rays[level] * 0.11) > 255 * D.rays[level] * 0.09) bad.push(b + " brands: the moonbeams are not scaled by " + D.rays[level]);
      if (out.size < Math.floor(7 * D.out[level] - 1) || out.size > Math.ceil(7 * D.out[level] + 1)) bad.push(b + " brands: " + out.size + " of 7 torches out, expected about " + Math.round(7 * D.out[level]));
      for (const i of prevOut) if (!out.has(i)) bad.push(b + " brands: a torch that had gone out is lit again");
      if (hs > prevHearth || ray > prevRay + 1e-9 && false || far > prevFar) bad.push(b + " brands: the hall got brighter");
      prevOut = out; prevHearth = hs; prevFar = far;
    }
  } finally { global.PIXI = savedPixi; }
  // The stray cats: only once the Cat is spared, and fewer with each level.
  const sf = scriptFn(straysCode), saved = Math.random; let seed = 11; Math.random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  try {
    const counts = [0, 2, 4, 6].map(b => { const sc = new Scene(hub, "HUB_Area"); sc.__hubGates = { progress: { beaten: { Cat_Fight_Spared: true } } }; sc.globals.get("BrandCount").setNumber(b); sc.spawn("Player", 481, 481); sf(sc, {}); return sc.objs.filter(o => /^Hub_Stray/.test(o.name)).length; });
    if (counts[0] < 3 || counts[3] !== 0 || counts[1] > counts[0] || counts[2] > counts[1] || counts[1] >= counts[0] && counts[0] > 0 && counts[1] === counts[0]) bad.push("the strays should thin out with each level and be gone at the last (counts at 0, 2, 4, 6 brands: " + counts.join(", ") + ")");
  } finally { Math.random = saved; }
  // The keeper: the decay lines join the stage's own, so the cycle gets longer.
  if (!/decayLines/.test(talkCode) || !/BrandCount/.test(talkCode)) bad.push("the keeper's line cycle should include the decay lines");
  return [...new Set(bad)].slice(0, 10);
}]);

tests.push(["Cat pounce grab: no hitbox (a deflect does nothing); a standing player is pinned on his back, locked, and clawed twice for GrabDamage (18) that can be rallied back, then bleeds at once for 20 that cannot, with blood; the cat is untouchable meanwhile, then hops off and he is free and idle again", () => {
  const bad = [];
  for (const lives of [2, 1]) {
    const tag = lives + " lives: ", r = pounceRun({ lives, set: { IsDeflecting: 1 }, since: 0 });
    r.player.getPointX = n => (n === "Claws" ? 470 : r.player.x); r.player.getPointY = n => (n === "Claws" ? 640 : 560);   // the knight's Claws point
    const marks = [];
    const make = r.sc.createObject.bind(r.sc); r.sc.createObject = n => { const o = make(n); if (n === "Cat_Slash" || n === "BloodSprite") marks.push(o); return o; };
    if (!r.run(() => r.b("IsGrabbed"))) return [tag + "a player who stands (even with his sword up, without Roll deflect) must be caught"];
    if (!r.b("ControlsLocked") || r.b("IsDeflecting")) bad.push(tag + "caught: locked, and the deflect is dropped");
    if (!r.boss.vars.get("Invulnerable").getAsBoolean()) bad.push(tag + "the cat is untouchable while it holds him");
    if (r.n("Health") !== 100) bad.push(tag + "the catch itself does no damage, the claws do");
    const hits = []; let last = 100, flat = false, under = false;
    r.run(() => {
      if (r.n("Health") !== last) { hits.push(last - r.n("Health")); last = r.n("Health"); }
      if (r.b("IsGrabbed") && r.player.anim === "Player_Death" && r.player.frame === 9 && !r.player.playing) { flat = true; if (Math.abs(Math.abs(r.boss.x - 470) - 48) < 2 && Math.abs(r.boss.y - 657) < 1 && r.boss.anim === "dig") under = true; }
      return !r.b("IsGrabbed");
    });
    if (hits.join() !== "9,9,20") bad.push(tag + "two claws of 9, then the bleed's 20, got " + JSON.stringify(hits));
    if (r.n("PendingRally") !== 18 || r.n("MaxRally") !== 18) bad.push(tag + "the damage can be rallied back");
    if (!flat) bad.push(tag + "he lies flat (the death animation's last frame, held) while pinned");
    if (!under) bad.push(tag + "the cat stays low on the floor (dig), 48 px short of the Claws point (its paws on it)");
    for (const o of marks.slice(0, 4)) if (Math.abs(o.x - 470) > 12 || Math.abs(o.y - 640) > 1) { bad.push(tag + o.name + " should be on the Claws point (470, 640), is at " + Math.round(o.x) + ", " + Math.round(o.y)); break; }
    if (marks.length !== 6) bad.push(tag + "a slash and blood for each claw, and the bleed's two splashes, got " + marks.length);
    if (!r.sc.created.BloodSprite) bad.push(tag + "no blood");
    if (r.b("IsGrabbed") || r.b("ControlsLocked") || r.player.anim !== "Player_Idle" || !r.player.playing) bad.push(tag + "released: free, idle and playing again, got " + r.player.anim);
    if (r.boss.vars.get("Invulnerable").getAsBoolean() || Math.abs(r.boss.y - 657) > 1) bad.push(tag + "the cat is back on the floor and can be hurt again");
    if (Math.abs(r.boss.x - r.player.x) < 120) bad.push(tag + "it hops off him, ends " + Math.round(Math.abs(r.boss.x - r.player.x)) + " px away");
    r.run();
    if (r.n("Health") !== 62 || r.sc.created.Cat_Hitbox) bad.push(tag + "a catch ends the move (no second pounce), and no hitbox is ever made");
  }
  return bad;
}]);

tests.push(["Cat pounce grab, avoided: a roll or dash (Iframe), the respawn grace, or being out of reach at the landing; nothing happens to him, and the last life's second pounce still comes", () => {
  const bad = [];
  for (const [label, set] of [["rolling", { Iframe: 1 }], ["just respawned", { RespawnIframe: 1 }]]) {
    const r = pounceRun({ lives: 1, set }); let grabbed = false; r.run(() => { grabbed = grabbed || r.b("IsGrabbed"); });
    if (grabbed || r.n("Health") !== 100) bad.push(label + ": he must not be caught");
    if (r.sc.created.Cat_Dust !== 2) bad.push(label + ": a miss leaves both pounces of the last life, got " + r.sc.created.Cat_Dust);
  }
  const r = pounceRun({}); let grabbed = false;
  for (let i = 0; i < 600 && r.kit.script; i++) { if (r.boss.y < 650) r.player.x = 120; r.frame(); grabbed = grabbed || r.b("IsGrabbed"); }   // he steps away while it is in the air
  if (grabbed) bad.push("out of reach of the landing: no catch");
  return bad;
}]);

tests.push(["Cat pounce grab against the defences: Roll deflect's perfect block stops it (posture on the cat, a perfect count, no damage); a late block, a back turned or no power does not; a standing Petal counter closes it on petals; Metal coat releasing him ends the pin at once, as does a lost life", () => {
  const bad = [], up = { IsDeflecting: 1, RollDeflectOn: 1, DeflectWindow: 0.25, PerfectFractionNow: 0.33, DeflectPostureDamage: 14, PerfectCount: 0 };
  let r = pounceRun({ set: up, since: 0.05 }); let grabbed = false; r.run(() => { grabbed = grabbed || r.b("IsGrabbed"); });
  if (grabbed || r.n("Health") !== 100) bad.push("the perfect block must stop the grab");
  if (r.n("PerfectCount") !== 1 || r.boss.vars.get("Posture").getAsNumber() !== 14 || !r.sc.created.Deflect_Spark) bad.push("a block: one perfect count, 14 posture on the cat and a spark, got " + r.n("PerfectCount") + " and " + r.boss.vars.get("Posture").getAsNumber());
  for (const [label, opt] of [["a late block", { set: up, since: 0.15 }], ["his back turned", { set: Object.assign({}, up, { FacingOk: 0 }), since: 0.05 }], ["no Roll deflect", { set: Object.assign({}, up, { RollDeflectOn: 0 }), since: 0.05 }]]) {
    const x = pounceRun({ set: Object.assign({}, opt.set), since: opt.since }); if (opt.set.FacingOk === 0) x.pv.get("FacingOk").setNumber(0);
    if (!x.run(() => x.b("IsGrabbed"))) bad.push(label + ": he must be caught");
  }
  r = pounceRun({ lives: 1, set: { PetalGuardLeft: 0.4 } });
  if (!r.run(() => r.n("PetalSoak") === 1)) bad.push("a standing Petal counter must catch the pounce");
  if (r.n("PetalShield") !== 1 || r.n("PetalGuardLeft") !== 0 || !r.b("IsGrabbed") || r.n("Health") !== 100) bad.push("petals: shielded, the stance spent, no damage");
  r.run(); if (r.n("Health") !== 100 || r.sc.created.Cat_Dust !== 1) bad.push("petals end the move: no damage and no second pounce");
  // Metal coat: Combat_Shared releases him (IsGrabbed off) after a claw.
  r = pounceRun({}); r.run(() => r.n("Health") < 100);
  r.pv.get("IsGrabbed").setBoolean(false); r.pv.get("ControlsLocked").setBoolean(false); r.frame(); r.run();
  if (r.n("Health") !== 91 || r.player.anim !== "Player_Idle" || !r.player.playing || r.boss.vars.get("Invulnerable").getAsBoolean() || Math.abs(r.boss.y - 657) > 1) bad.push("a broken pin: no second claw, he is idle, the cat is down and can be hurt, got HP " + r.n("Health") + " " + r.player.anim);
  // A life lost to the first claw.
  r = pounceRun({ set: { Lives: 3 } }); r.run(() => r.n("Health") < 100);
  r.pv.get("Lives").setNumber(2); r.pv.get("Health").setNumber(85); r.frame(); r.run();
  if (r.n("Health") !== 85 || r.b("IsGrabbed") || r.b("ControlsLocked")) bad.push("a lost life ends the pin: free, and no second claw on the new life");
  // Dying: never left grabbed-and-paused (the death waits for his animation to end), and the lock stays with death.
  r = pounceRun({}); r.run(() => r.n("Health") < 100);
  r.pv.get("IsDead").setBoolean(true); r.frame(); r.frame();
  if (!r.player.playing || !r.b("ControlsLocked")) bad.push("dead in the pin: his animation plays on and he stays locked");
  // Any interrupt lets him go (here a posture break).
  r = pounceRun({}); r.run(() => r.b("IsGrabbed")); r.boss.vars.get("JustPostureBroken").setBoolean(true); r.frame();
  if (r.b("IsGrabbed") || r.b("ControlsLocked")) bad.push("an interrupted pin must release him");
  return bad;
}]);

tests.push(["Cat grab tell and leap (second and third life): no creeping in; it hisses where it stands, THEN glints red, and the leap is low and flat (well under 80 px high); the knight's fall frames carry a Claws point", () => {
  const bad = [];
  for (const lives of [2, 1]) {
    const r = catRun("pounce", 300, lives); r.player.vars.get("Iframe").setBoolean(true);
    let hiss = -1, glintAt = -1, crept = 0, high = 0, movedBeforeGlint = 0; const airAnims = new Set();
    for (let i = 0; i < 60 * 8 && r.kit.script; i++) {
      r.frame();
      if (hiss < 0 && r.boss.anim === "aggress") hiss = i;
      if (glintAt < 0 && r.sc.created.Cat_Glint) glintAt = i;
      if (glintAt < 0) movedBeforeGlint = Math.max(movedBeforeGlint, Math.abs(r.boss.x - 1000));
      if (r.boss.anim === "creep") crept++;
      high = Math.max(high, 657 - r.boss.y);
      if (r.boss.y < 656) airAnims.add(r.boss.anim);
    }
    if ([...airAnims].join() !== "dash") bad.push(lives + " lives: in the air it should show the stretched dash frames only (the pounce row's leap frames shrink the cat and lift it), showed " + [...airAnims].join());
    if (crept) bad.push(lives + " lives: it must not creep before the leap");
    if (hiss < 0 || glintAt - hiss < 20) bad.push(lives + " lives: the hiss comes first, then the glare (hiss at frame " + hiss + ", glint at " + glintAt + ")");
    if (movedBeforeGlint > 1) bad.push(lives + " lives: it moved " + Math.round(movedBeforeGlint) + " px before the glare");
    if (!(high > 30 && high < 80)) bad.push(lives + " lives: the leap should be low and flat, rose " + Math.round(high) + " px");
  }
  const fall = load().project.objects.find(o => o.name === "Player").animations.find(a => a.name === "Player_Death").directions[0].sprites;
  if (!fall.every(f => f.points.some(p => p.name === "Claws"))) bad.push("every Player_Death frame needs a Claws point");
  return bad;
}]);

tests.push(["Cat pounce (first life): a plain hit again, no hiss and no creep: a yellow glint, a low leap, and a landing hitbox about 260 x 130 (14 damage, deflected from any side, no bleed); it never grabs", () => {
  const bad = [], r = catRun("pounce", 500); let box = null, hiss = false, crept = false, color = null, high = 0, grabbed = false;
  for (let i = 0; i < 60 * 6 && r.kit.script; i++) {
    r.frame(); if (r.boss.anim === "aggress") hiss = true; if (r.boss.anim === "creep") crept = true; high = Math.max(high, 657 - r.boss.y);
    if (r.player.vars.get("IsGrabbed").getAsBoolean()) grabbed = true;
    for (const g of r.sc.list("Cat_Glint")) color = g.anim;
    for (const h of r.sc.list("Cat_Hitbox")) if (!box) box = { w: h.w, h: h.h, d: h.vars.get("Damage").getAsNumber(), dir: h.vars.get("Directional").getAsNumber() };
  }
  if (hiss || crept) bad.push("the first life's pounce neither hisses nor creeps");
  if (color !== "Yellow") bad.push("its glint is yellow, was " + color);
  if (grabbed) bad.push("it must not grab");
  if (!box) bad.push("no landing hitbox"); else { if (box.w < 250 || box.h < 125) bad.push("the landing box is " + box.w + " x " + box.h); if (box.d !== 14 || box.dir !== 0) bad.push("14 damage from any side, got " + box.d + ", Directional " + box.dir); }
  if (!(high > 30 && high < 80)) bad.push("the leap is low and flat, rose " + Math.round(high));
  return bad;
}]);

// A cat fight where each of the Cat's hitboxes meets the player the way Combat_Shared does it: hurt (HasHit and PlayerHits) or deflected (HasHit only).
function bleedRun(move, lives, how, frames) {
  const r = pounceRun({ lives, move }), pv = r.pv; r.taken = 0; r.bursts = 0; r.peak = 0; let last = 100;
  pv.get("Lives").setNumber(5);
  const seen = new Set(); r.boxes = [];
  r.step = () => {
    for (const h of r.sc.list("Cat_Hitbox")) if (!seen.has(h)) { seen.add(h); if (how !== "none") { h.vars.get("HasHit").setBoolean(true); if (how === "hurt") pv.get("PlayerHits").setNumber(r.n("PlayerHits") + 1); } }
    r.frame();
    const hp = r.n("Health"); if (last - hp === 20) r.bursts++; last = hp;
  };
  return r;
}
const catMeter = r => r.sc.__bossKit.AI.bleed();

tests.push(["Cat bleed: only claws that hurt build the meter (swipe and kick 30, the spin 35, each flurry claw 15, the maul 50); deflected claws and body hits add nothing; it drains 4 a second whatever the player does; at 100 it takes 20 flat HP that rally cannot win back and starts over; a lost life empties it", () => {
  const bad = [], one = (move, lives, how) => { const r = bleedRun(move, lives, how); let top = 0; for (let i = 0; i < 60 * 12 && r.kit.script; i++) { r.step(); top = Math.max(top, catMeter(r).meter); } return { r, top }; };
  const near = (a, b, tol) => Math.abs(a - b) <= (tol || 6);
  for (const [move, lives, want] of [["swipeA", 3, 60], ["swipeC", 3, 95], ["flurry", 2, 45], ["maul", 1, 50]]) {
    const hurt = one(move, lives, "hurt"); if (!near(hurt.top, want)) bad.push(move + ": all its claws landing should fill about " + want + ", got " + hurt.top.toFixed(1));
    const parried = one(move, lives, "deflect"); if (parried.top !== 0) bad.push(move + ": deflected claws add nothing, got " + parried.top.toFixed(1));
  }
  for (const [move, lives] of [["pounce", 3], ["zoom", 3], ["burrow", 2]]) { const x = one(move, lives, "hurt"); if (x.top !== 0) bad.push(move + " is a body hit: no bleed, got " + x.top.toFixed(1)); }
  const kick = one("swipeB", 3, "hurt"); if (!(kick.top > 20 && kick.top <= 60)) bad.push("the hind kick builds the meter, got " + kick.top.toFixed(1));
  // The drain: steady, 4 a second, whatever the player is doing.
  const d = bleedRun("maul", 1, "hurt"); for (let i = 0; i < 60 * 12 && d.kit.script; i++) d.step();
  d.kit.debugIdle = true; const from = catMeter(d).meter; for (const n of ["IsAttacking", "IsDeflecting", "IsRolling"]) d.pv.get(n).setBoolean(true);
  for (let i = 0; i < 300; i++) { d.sc.time += 0; d.step(); }
  if (!near(from - catMeter(d).meter, Math.min(from, 20), 0.5)) bad.push("5 s should drain 20, drained " + (from - catMeter(d).meter).toFixed(1));
  // The burst.
  const b = bleedRun("maul", 1, "hurt"); catMeter(b).meter = 80; b.pv.get("PendingRally").setNumber(7);
  for (let i = 0; i < 60 * 12 && b.kit.script; i++) b.step();
  if (b.bursts !== 1 || b.n("Health") !== 80) bad.push("a full meter takes 20 once, got " + b.bursts + " bursts and HP " + b.n("Health"));
  if (catMeter(b).meter !== 0) bad.push("the meter starts over after a burst");
  if (b.n("PendingRally") !== 7) bad.push("bleed damage cannot be rallied back");
  if (!b.sc.created.BloodSprite) bad.push("a burst shows blood");
  // A lost life.
  const l = bleedRun("maul", 1, "hurt"); for (let i = 0; i < 60 * 12 && l.kit.script; i++) l.step();
  l.pv.get("Lives").setNumber(4); l.step(); if (catMeter(l).meter !== 0) bad.push("a lost life empties the meter");
  return bad;
}]);

tests.push(["Cat pounce: nothing catches at the push-off or in the air; the grab and the dust come with the landing", () => {
  const bad = [], r = pounceRun({}); let airborne = false, landed = -1, grabAt = -1, dustAt = -1;
  for (let i = 0; i < 60 * 6 && r.kit.script; i++) {
    r.frame();
    if (r.boss.y < 630) airborne = true;
    if (airborne && landed < 0 && (r.boss.y >= 656 || r.b("IsGrabbed"))) landed = i;
    if (grabAt < 0 && r.b("IsGrabbed")) grabAt = i;
    if (dustAt < 0 && r.sc.created.Cat_Dust) dustAt = i;
  }
  if (!airborne) bad.push("the cat never left the ground");
  if (grabAt < 0) bad.push("the landing caught nobody");
  else if (grabAt < dustAt || grabAt - dustAt > 2) bad.push("the grab (frame " + grabAt + ") should come with the landing's dust (frame " + dustAt + ")");
  return bad;
}]);

tests.push(["Cat hind kick: it leaps over the player and lands close enough that a player who stands still is inside the kick (so he must roll or deflect); the slash is drawn behind the cat", () => {
  const bad = [], r = catRun("swipeB", 500); let touched = false, seen = new Set(), backSlash = null;
  for (let i = 0; i < 60 * 8 && r.kit.script; i++) {
    r.frame();
    for (const h of r.sc.list("EnemyHitbox")) if (!seen.has(h)) { seen.add(h); if (h.x <= r.player.x && r.player.x <= h.x + h.w) touched = true; }
    if (!backSlash && r.sc.list("Cat_Slash").length) backSlash = { flipped: r.sc.list("Cat_Slash")[0].flipped, cat: r.boss.flipped };
  }
  if (!touched) bad.push("a player standing still was never inside the kick: the leap carried too far");
  if (!backSlash) bad.push("the kick drew no slash");
  else if (backSlash.flipped === backSlash.cat) bad.push("the kick's slash should point backwards (mirrored against the cat's facing)");
  return bad;
}]);

tests.push(["Cat tells: an eye glint starts a move (yellow for the combo, kick and charge; RED for the pounce grab, the flurry and the maul; the first life's pounce is yellow), once per move and never on follow-up swings; no body flash", () => {
  const bad = [];
  for (const [move, color, lives] of [["swipeA", "Yellow", 3], ["swipeC", "Yellow", 3], ["swipeB", "Yellow", 3], ["pounce", "Yellow", 3], ["pounce", "Red", 2], ["zoom", "Yellow", 3], ["flurry", "Red", 2], ["maul", "Red", 1]]) {
    const r = catRun(move, 500, lives), glints = [];
    for (let i = 0; i < 60 * 12 && r.kit.script; i++) { r.frame(); for (const g of r.sc.list("Cat_Glint")) if (!g.noted) { g.noted = true; glints.push({ anim: g.anim, x: g.x, y: g.y, cat: r.boss.x, pose: r.boss.anim, frame: r.boss.frame }); } }
    if (glints.length !== 1) bad.push(move + ": expected exactly one glint, got " + glints.length);
    else {
      if (glints[0].anim !== color) bad.push(move + ": the glint should be " + color + ", is " + glints[0].anim);
      if (move === "flurry" && !(glints[0].pose === "rear" && glints[0].frame >= 5)) bad.push("flurry: the glint comes AFTER he stands up (rear frame 5 or later), was in " + glints[0].pose + " " + glints[0].frame);
      if (move === "maul" && !(glints[0].pose === "rear" && glints[0].frame >= 7)) bad.push("maul: the glint comes AFTER he stands up (rear frame 7), was in " + glints[0].pose + " " + glints[0].frame);
      if (Math.abs(glints[0].x - glints[0].cat) > 120 || glints[0].y > 657 || glints[0].y < 657 - 230) bad.push(move + ": the glint is not at the cat's head (" + Math.round(glints[0].x - glints[0].cat) + " px sideways, y " + Math.round(glints[0].y) + ")");
    }
    if ((r.boss.colorLog || []).some(c => c !== "255;255;255")) bad.push(move + ": the body flashed a colour (" + r.boss.colorLog.join(" ") + "); the tell is the eye glint now");
  }
  return bad;
}]);

tests.push(["Cat combos: the cat stays where it is between the claws of a combo (no step forward)", () => {
  const bad = [];
  for (const move of ["swipeA", "swipeC"]) {
    const r = catRun(move, 500); let arrived = -1, x0 = null, moved = 0;
    for (let i = 0; i < 60 * 10 && r.kit.script; i++) {
      r.frame();
      if (arrived < 0 && r.sc.created.Cat_Hitbox) { arrived = i; x0 = r.boss.x; }   // the first claw is out: the chase is over
      else if (arrived >= 0) moved = Math.max(moved, Math.abs(r.boss.x - x0));
    }
    if (arrived < 0) bad.push(move + ": no hit at all");
    else if (moved > 1) bad.push(move + ": the cat moved " + Math.round(moved) + " px during the combo after its first claw");
  }
  return bad;
}]);

tests.push(["Cat charge (zoomies): the direction is locked when the bow starts; dodging behind him during the bow or the run does not turn him", () => {
  const bad = [];
  for (const lives of [3, 1]) {
    const r = catRun("zoom", 300, lives), dir0 = r.boss.x > 300 ? -1 : 1; let x = r.boss.x, moves = [], swapped = false;
    for (let i = 0; i < 60 * 14 && r.kit.script; i++) {
      r.frame();
      if (i === 5) { r.player.x = r.boss.x + 400; swapped = true; }                  // he rolls behind the cat during the bow
      if (i > 5 && Math.abs(r.player.x - r.boss.x) < 700 && i % 40 === 0) r.player.x = r.boss.x > 640 ? 100 : 1180;   // and keeps switching sides
      const dx = r.boss.x - x; if (Math.abs(dx) > 5) moves.push(Math.sign(dx)); x = r.boss.x;
    }
    if (!swapped) bad.push("test setup");
    if (!moves.length) { bad.push(lives + " lives: it never charged"); continue; }
    if (moves[0] !== dir0) bad.push(lives + " lives: it charged " + (moves[0] > 0 ? "right" : "left") + " but was facing " + (dir0 > 0 ? "right" : "left") + " when the bow started");
    let flips = 0; for (let i = 1; i < moves.length; i++) if (moves[i] !== moves[i - 1]) flips++;
    if (flips > (lives === 1 ? 1 : 0)) bad.push(lives + " lives: it changed direction " + flips + " times during the run (only the second pass of the last life may come back)");
  }
  return bad;
}]);

tests.push(["Cat flurry (Numpad7) reaches the player: each of its three claw rounds covers a player who stands still, wherever he stood when it began", () => {
  const bad = [];
  for (const px of [150, 300, 560, 900, 1150]) {
    const r = catRun("flurry", px, 2), boxes = [], seen = new Set();
    for (let i = 0; i < 60 * 12 && r.kit.script; i++) { r.frame(); for (const h of r.sc.list("Cat_Hitbox")) if (!seen.has(h)) { seen.add(h); boxes.push({ l: h.x, r: h.x + h.w, y0: h.y, y1: h.y + h.h }); } }
    if (boxes.length !== 3) { bad.push("player at " + px + ": expected 3 claw rounds, got " + boxes.length); continue; }
    boxes.forEach((b, n) => { if (!(b.l <= r.player.x && r.player.x <= b.r)) bad.push("player at " + px + ": round " + (n + 1) + " covered x " + Math.round(b.l) + " to " + Math.round(b.r) + ", he stood at " + r.player.x + " (cat at " + Math.round(r.boss.x) + ")"); });
  }
  return bad;
}]);

tests.push(["Cat deflect facing: the first life's pounce and the burrow eruption can be deflected from any side (Directional 0); the claws keep the facing rule", () => {
  const bad = [];
  for (const [move, lives, expect] of [["pounce", 3, 0], ["burrow", 2, 0], ["swipeA", 3, 1]]) {
    const r = catRun(move, 500, lives); let got = null;
    for (let i = 0; i < 60 * 8 && r.kit.script; i++) { r.frame(); for (const h of r.sc.list("Cat_Hitbox")) if (got === null) got = h.vars.get("Directional").getAsNumber(); }
    if (got === null) bad.push(move + ": made no hitbox");
    else if (got !== expect) bad.push(move + ": the hitbox has Directional " + got + ", expected " + expect);
  }
  return bad;
}]);

tests.push(["Cat pounce landing: a bigger dust cloud, and the grab reaches 150 px each side of the spot", () => {
  const bad = [], r = catRun("pounce", 500, 2); let dust = null;
  for (let i = 0; i < 60 * 6 && r.kit.script; i++) { r.frame(); for (const d of r.sc.list("Cat_Dust")) if (!dust) dust = d.scale; }
  if (!(dust > 1.2)) bad.push("the landing dust should be scaled up (1.3), is " + dust);
  for (const [off, want] of [[140, true], [175, false]]) {
    const x = pounceRun({}); let grabbed = false, moved = false;
    for (let i = 0; i < 60 * 6 && x.kit.script; i++) { if (!moved && x.boss.y < 630) { moved = true; x.player.x = 520 + off; } x.frame(); grabbed = grabbed || x.b("IsGrabbed"); }   // (the spot it leaps at is x 520: 20 px short of where he stood, from a cat on his right)
    if (grabbed !== want) bad.push("a player " + off + " px past x 520 should " + (want ? "" : "not ") + "be caught");
  }
  return bad;
}]);

tests.push(["Cat slashes: the spin and the flurry draw them on both sides (front and back points), the maul draws one big one", () => {
  const bad = [];
  let r = catRun("swipeC", 500); for (let i = 0; i < 60 * 12 && r.kit.script; i++) r.frame();
  const spin = r.sc.list("Cat_Slash").length; if ((r.sc.created.Cat_Slash || 0) < 4) bad.push("swipe C: the crossed claws and then the spin should draw 4 slashes (1 + 1 + front and back of the spin), drew " + (r.sc.created.Cat_Slash || 0)); void spin;
  r = catRun("flurry", 500, 2); for (let i = 0; i < 60 * 12 && r.kit.script; i++) r.frame();
  if ((r.sc.created.Cat_Slash || 0) !== 6) bad.push("flurry: 3 rounds on both sides is 6 slashes, drew " + (r.sc.created.Cat_Slash || 0));
  r = catRun("maul", 500, 1); let big = 0; for (let i = 0; i < 60 * 12 && r.kit.script; i++) { r.frame(); for (const sl of r.sc.list("Cat_Slash")) if (sl.scale > 1.5) big = sl.scale; }
  if ((r.sc.created.Cat_Slash || 0) !== 1) bad.push("maul: one big slash, drew " + (r.sc.created.Cat_Slash || 0));
  if (!big) bad.push("maul: the slash should be scaled up (about 1.9)");
  return bad;
}]);

tests.push(["Cat burrow: the mound always reaches a player who stands still (near or far, up to the arena edge the cat can reach), he comes up exactly there, puffs dust and settles instead of freezing", () => {
  const bad = [];
  for (const px of [150, 520, 1150, 1170, 110]) {
    const r = catRun("burrow", px, 2); let anims = new Set(), after = false;
    for (let i = 0; i < 60 * 8 && r.kit.script; i++) { r.frame(); if (r.sc.created.Cat_Dust) { after = true; } if (after) anims.add(r.boss.anim); }
    if (Math.abs(r.boss.x - px) > 8) bad.push("player at " + px + ": it came up at " + Math.round(r.boss.x) + " (" + Math.round(Math.abs(r.boss.x - px)) + " px away)");
    if (!r.sc.created.Cat_Dust) bad.push("player at " + px + ": no dust when it landed");
    if (!anims.has("stop") && !anims.has("idle")) bad.push("player at " + px + ": after landing it never settled (stuck in " + [...anims].join(",") + ")");
  }
  return bad;
}]);

// ---- Generators keep IDs: a rebuild must not change the persistentUuid of anything that did not change (so git shows real changes only) ----
tests.push(["Generators keep the IDs of unchanged nodes (tools/bosses/lib.js keepIds): same content keeps its ID, changed content gets a new one", () => {
  const { keepIds } = require("../bosses/lib.js"), bad = [];
  const mk = (a, b) => ({ objects: [{ name: "A", persistentUuid: a, variables: [{ name: "v", persistentUuid: "v-" + a, value: 1 }] }, { name: "B", persistentUuid: b, variables: [] }] });
  const before = mk("old-a", "old-b"), now = mk("new-a", "new-b");
  now.objects[1].name = "B2";                                   // B changed, A did not
  keepIds(before, now);
  if (now.objects[0].persistentUuid !== "old-a" || now.objects[0].variables[0].persistentUuid !== "v-old-a") bad.push("an unchanged object and its variable should keep their IDs");
  if (now.objects[1].persistentUuid !== "new-b") bad.push("a changed object should keep its new ID");
  return bad;
}]);

// ---- Generators keep GDevelop's own shape of an event: a rebuild after a save in GDevelop must not add its empty defaults back ----
tests.push(["Generators keep the file's copy of an unchanged event (tools/bosses/lib.js keepEvents): empty defaults and key order are ignored, a real change is kept, an exact copy wins", () => {
  const { keepEvents, standard, cond, act } = require("../bosses/lib.js"), bad = [];
  const saved = (n, sub) => Object.assign({ type: "BuiltinCommonInstructions::Standard", conditions: [{ type: { value: "NumberObjectVariable" }, parameters: ["Player", "A", "=", String(n)] }], actions: [] }, sub ? { events: sub } : {});
  const blood = saved(9), written = JSON.parse(JSON.stringify(blood)); written.conditions[0].type.inverted = false; written.events = [];
  const before = { events: [saved(1), saved(2, [written]), blood] };
  const built = { events: [standard([cond("NumberObjectVariable", ["Player", "A", "=", "1"])], []), standard([cond("NumberObjectVariable", ["Player", "A", "=", "3"])], []),
    saved(2, [JSON.parse(JSON.stringify(blood))]), JSON.parse(JSON.stringify(blood))] };
  const out = keepEvents(before, built), json = e => JSON.stringify(e);
  if (out.events[0] !== before.events[0]) bad.push("an event that only gained inverted:false and events:[] should be the file's copy");
  if (json(out.events[1]).includes('"=","3"') === false || !("events" in out.events[1])) bad.push("a changed event should stay as built");
  if (out.events[2] !== before.events[1] || out.events[2].events[0] !== written) bad.push("a kept event should be kept whole, its sub-events as the file has them");
  if (out.events[3] !== blood) bad.push("when the file has the event in two shapes, the exact copy should win");
  return bad;
}]);

// ---- Mercy (tools/mercy/mercy.js, the "Mercy:" script in Combat_Shared): hold E at a kneeling boss's last stun ----
function mercyRun(sceneName, bossName, kitSheet, setup) {
  const { Scene, bossScript } = require("./sim"), data = load(), sc0 = data.scenes.find(s => s.name === sceneName);
  const sheet = data.sheets.find(s => s.name === "Combat_Shared"); let mercyCode = null;
  (function walk(l) { for (const e of l) { if (e.type === "BuiltinCommonInstructions::JsCode" && /^\/\/ Mercy:/.test(codeOf(e))) mercyCode = codeOf(e); if (e.events) walk(e.events); } })(sheet.events);
  if (!mercyCode) throw new Error("no Mercy script in Combat_Shared");
  const sc = new Scene(sc0, sceneName), boss = sc.spawn(bossName, 1000, 657), player = sc.spawn("Player", 900, 657);
  const bv = boss.vars; setup(bv, player, boss);
  const texts = [], hist = []; let held = false, cb = null, jp = null;
  const saved = global.PIXI;
  global.PIXI = {
    Container: function () { this.addChild = () => {}; this.destroy = () => {}; this.x = 0; this.y = 0; },
    Graphics: function () { for (const m of ["clear", "beginFill", "endFill", "drawRoundedRect", "drawCircle", "drawPolygon", "drawRect", "lineStyle", "arc"]) this[m] = () => this; this.destroy = () => {}; },
    Text: function (t) { let v = t; Object.defineProperty(this, "text", { get: () => v, set: x => { v = x; hist.push(x); } }); this.anchor = { set() {} }; texts.push(this); }
  };
  const gd = { registerRuntimeScenePostEventsCallback: f => { cb = f; }, evtTools: { input: { isKeyPressed: (s, k) => held && k === "e", wasKeyJustPressed: (s, k) => jp === k } } };
  const kitFn = kitSheet ? new Function("runtimeScene", "gdjs", bossScript(kitSheet)) : null, ev = scriptFn(mercyCode);
  if (kitFn) kitFn(sc, gd);
  const flagsOff = ["JustPostureBroken", "JustRecovered", "JustHitPlayer", "JustDodgedHit", "JustLostLife", "JustDied", "JustDeflected", "JustStaggered", "JustHitByPlayer"];
  return {
    sc, boss, player, bv, texts, hist, restore: () => { global.PIXI = saved; },
    frame(e) { held = !!e; sc.time += 1 / 60; for (const n of flagsOff) if (bv.has(n)) bv.get(n).setBoolean(false); if (kitFn) kitFn(sc, gd); ev(sc, gd); if (cb) cb(sc); },
    press(k) { jp = k; this.frame(false); jp = null; },
    spared: () => sc.globals.getChild("BossesBeaten").getChild(sceneName + "_Spared").v === true
  };
}
const kneelLast = (bv, player) => { bv.get("Lives").setNumber(1); bv.get("IsPostureBroken").setBoolean(true); };

tests.push(["Mercy (Samurai): choosing the deathblow gives the death kneel its own length back, so he does not wait out the 7 s mercy window before his seppuku", () => {
  const bad = [], r = mercyRun("Samurai_Fight", "Samurai_NPC", null, kneelLast);
  try {
    const own = r.bv.get("DeathKneelHold").getAsNumber();
    for (let i = 0; i < 5; i++) r.frame(false);
    if (r.bv.get("DeathKneelHold").getAsNumber() < 7) bad.push("while the choice is open the death kneel should be held for 7 s");
    r.player.vars.get("IsDeathblow").setBoolean(true); r.frame(false);
    const now = r.bv.get("DeathKneelHold").getAsNumber();
    if (now !== own) bad.push("after the deathblow starts DeathKneelHold is " + now + " s, not his own " + own + " s: he would wait that long before the seppuku");
  } finally { r.restore(); }
  return bad;
}]);

tests.push(["Mercy prompt: the E sits just above the deathblow orb, centred on it, the same size (the user, 2026-12-08; it was beside the orb)", () => {
  const bad = [], saved = global.PIXI, r = mercyRun("Leaf_Ranger_Fight", "Leaf_Ranger", null, kneelLast);
  const made = []; const G = global.PIXI.Graphics, C = global.PIXI.Container;
  global.PIXI.Container = function () { C.call(this); made.push(this); };
  global.PIXI.Graphics = function () { G.call(this); const g = this; g.circles = []; g.drawCircle = (x, y, rad) => { g.circles.push(rad); return g; }; g.clear = () => { g.circles = []; return g; }; made.push(g); };
  try {
    const orb = r.sc.spawn("Deathblow_Prompt", 0, 0); orb.w = 38; orb.h = 38; orb.x = 980; orb.y = 400; orb.getX = () => orb.x; orb.getY = () => orb.y; orb.getWidth = () => 38; orb.getHeight = () => 38; orb.isHidden = () => false;
    for (let i = 0; i < 3; i++) r.frame(false);
    const box = made.find(o => o.circles === undefined && typeof o.x === "number"), g = made.find(o => o.circles);
    if (!box || !g) return ["no prompt was drawn"];
    if (Math.abs(box.x - (orb.x + 19)) > 1) bad.push("the E should be centred on the orb (x " + (orb.x + 19) + "), it is at " + box.x);
    if (!(box.y + 19 <= orb.y && box.y + 19 >= orb.y - 16)) bad.push("the E should sit just above the orb (its bottom at most 16 px over the orb's top " + orb.y + "), its centre is at " + box.y);
    const rad = Math.max(...g.circles); if (Math.abs(rad * 2 - 38) > 3) bad.push("the E should be the orb's size (38 px), its circle is " + rad * 2);
  } finally { r.restore(); global.PIXI = saved; }
  return bad;
}]);

tests.push(["Mercy (Leaf Ranger): a last-life stun he gets up from (no deathblow, no mercy) gives StunDuration back its own length, so the next break is not 7 s long too; the next break opens its own window", () => {
  const bad = [], r = mercyRun("Leaf_Ranger_Fight", "Leaf_Ranger", null, kneelLast);
  try {
    const own = r.bv.get("StunDuration").getAsNumber(), sd = () => r.bv.get("StunDuration").getAsNumber();
    for (let i = 0; i < 5; i++) r.frame(false);
    if (sd() < 7) bad.push("while the choice is open the stun should last 7 s, it is " + sd());
    r.bv.get("IsPostureBroken").setBoolean(false); r.frame(false);
    if (sd() !== own) bad.push("after he got up StunDuration is " + sd() + " s, not his own " + own + " s");
    r.bv.get("IsPostureBroken").setBoolean(true); for (let i = 0; i < 5; i++) r.frame(false);
    if (sd() < 7) bad.push("the next last-life break should open its own window, StunDuration " + sd());
  } finally { r.restore(); }
  return bad;
}]);

for (const [label, scene, boss, kit] of [["Bladekeeper", "Bladekeeper_Fight", "Bladekeeper", "Bladekeeper_Boss"], ["Samurai", "Samurai_Fight", "Samurai_NPC", null], ["Gunslinger", "Gunslinger", "Gunslinger_NPC", null], ["Leaf Ranger", "Leaf_Ranger_Fight", "Leaf_Ranger", null], ["Cat", "Cat_Fight", "Cat", "Cat_Boss"]]) {
  tests.push(["Mercy (" + label + "): holding E for a second at the last kneel, in range, spares the boss; it is not hurt and leaves, which ends the fight; E does nothing on an earlier life, out of range, or when only tapped", () => {
    const bad = [];
    // Not allowed: an earlier life, out of range, not kneeling, a tap.
    for (const [why, setup] of [["on an earlier life", (bv, p) => { bv.get("Lives").setNumber(2); bv.get("IsPostureBroken").setBoolean(true); }],
      ["out of range", (bv, p) => { kneelLast(bv, p); p.x = 300; }], ["not kneeling", (bv, p) => { bv.get("Lives").setNumber(1); }]]) {
      const r = mercyRun(scene, boss, kit, setup);
      try { for (let i = 0; i < 60 * 3; i++) r.frame(true); if (r.spared()) bad.push("E spared the boss " + why); } finally { r.restore(); }
    }
    let r = mercyRun(scene, boss, kit, kneelLast);
    try {
      for (let i = 0; i < 40; i++) r.frame(true); r.frame(false);               // a tap of 0.7 s, then let go
      for (let i = 0; i < 90; i++) r.frame(false);
      if (r.spared()) bad.push("a tap of E spared the boss");
    } finally { r.restore(); }
    r = mercyRun(scene, boss, kit, kneelLast);
    try {
      const hp0 = r.bv.get("Health").getAsNumber();
      for (let i = 0; i < 5; i++) r.frame(true);
      const win = Math.max(r.bv.has("StunDuration") ? r.bv.get("StunDuration").getAsNumber() : 0, r.bv.has("DeathKneelHold") ? r.bv.get("DeathKneelHold").getAsNumber() : 0);
      if (win < 7) bad.push("while the choice is open the kneel should last 7 s (it is " + win + ")");
      for (let i = 0; i < 45; i++) r.frame(true);
      if (r.spared()) bad.push("0.8 s of E is not enough");
      for (let i = 0; i < 20; i++) r.frame(true);
      if (!r.spared()) bad.push("E held for over a second did not spare the boss");
      if (r.sc.__hideBars !== true) bad.push("once the E check goes through the boss's bars must be told to go at once (scene.__hideBars)");
      if (!r.player.vars.get("ControlsLocked").getAsBoolean()) bad.push("the player should be locked during the farewell");
      for (let i = 0; i < 60 * 2; i++) r.frame(false);                          // the camera closes in on the two of them
      const lay = r.sc.getLayer(""); if (lay.zoom < 1.4) bad.push("the camera should zoom in for the farewell (zoom " + lay.zoom.toFixed(2) + ")");
      const hx = 640 * (1 - 1 / 1.55), mid = Math.min(Math.max((r.boss.x + r.player.x) / 2, 640 - hx), 640 + hx); if (Math.abs(lay.cx - mid) > 150) bad.push("the camera should centre between the player and the boss");
      const feet = r.player.y + r.player.h / 2, hy = 360 * (1 - 1 / 1.55), want = Math.min(Math.max(feet - 80, 360 - hy), 360 + hy); if (Math.abs(lay.cy - want) > 40) bad.push("the camera should look at body height above the player's feet, kept inside the screen (" + Math.round(want) + ", it is at " + Math.round(lay.cy) + ")");
      let gone = -1; for (let i = 0; i < 60 * 40 && gone < 0; i++) { r.frame(false); if (r.boss.deleted) gone = i; }
      const z1 = lay.zoom; for (const n of ["", "Background"]) { const ly = r.sc.getLayer(n); ly.cx = 640; ly.cy = 408; }   // the arena lift script resets the camera every frame
      for (let i = 0; i < 90; i++) { for (const n of ["", "Background"]) { const ly = r.sc.getLayer(n); ly.cx = 640; ly.cy = 408; } r.frame(false); }
      if (gone >= 0 && Math.abs(r.sc.getLayer("").zoom - z1) > 0.01) bad.push("the zoom was dropped after the boss left (the fade would show a camera jump)");
      if (gone >= 0 && Math.abs(r.sc.getLayer("").cy - 408) < 1 && Math.abs(r.sc.getLayer("").cx - 640) < 1) bad.push("the camera snapped back after the boss left");
      if (gone < 0) bad.push("the boss never left (the fight cannot end)");
      if (r.bv.get("Health").getAsNumber() < hp0) bad.push("the boss lost health in the farewell");
      r.sc.list("Cat_Hitbox");
    } finally { r.restore(); }
    return bad;
  }]);
}

tests.push(["Mercy (Cat): the same scene as the pet ending: the knight steps to 96 px of it (stepping back if he is on top of it, and not into a wall), kneels and strokes it, it is not hurt, and it is not counted as a friend", () => {
  const bad = [];
  for (const [why, catX, playerX] of [["on top of it", 600, 610], ["from the edge of deathblow range", 600, 710], ["against the left wall", 110, 112]]) {
    const r = mercyRun("Cat_Fight", "Cat", "Cat_Boss", (bv, p, boss) => { kneelLast(bv, p); boss.x = catX; p.x = playerX; });
    try {
      for (let i = 0; i < 70; i++) r.frame(true);
      let gap = null;
      for (let i = 0; i < 60 * 20 && !r.boss.deleted; i++) { r.frame(false); if (r.player.anim === "Player_PetStroke") gap = Math.abs(r.player.getCenterXInScene() - r.boss.x); }
      if (!r.player.animLog.has("Player_Pet") || !r.player.animLog.has("Player_PetStroke")) bad.push(why + ": he should kneel and stroke the cat");
      if (gap === null || Math.abs(gap - 96) > 6) bad.push(why + ": he should pet from 96 px, was " + gap);
      if (r.player.getCenterXInScene() < 0 || r.player.getCenterXInScene() > 1280) bad.push(why + ": he left the arena");
      if (!r.boss.deleted) bad.push(why + ": the cat is removed after the scene, so the victory fade can run");
      if (r.sc.globals.get("BossesBeaten").getChild("Cat_Friend").v === true) bad.push(why + ": a mercy is not the pet ending");
    } finally { r.restore(); }
  }
  return bad;
}]);

tests.push(["Mercy (Cat), back to the hub: its fade covers the UI (the bars do not show over the black), and the victory event then goes straight to the hub; without that black screen the usual wait and fade still happen", () => {
  const bad = [], cs = load().sheets.find(s => s.name === "Combat_Shared"); let code = null;
  walk(cs.events, e => { const c = e.type === "BuiltinCommonInstructions::JsCode" ? codeOf(e) : ""; if (c.includes("runtimeScene.__victory")) code = c; });
  if (!code) return ["no victory script"];
  // The Cat's farewell, with a UI layer in the scene.
  const r = mercyRun("Cat_Fight", "Cat", "Cat_Boss", (bv, p, boss) => { kneelLast(bv, p); boss.x = 600; p.x = 700; });
  try {
    const added = { "": [], UI: [] }, layerOf = r.sc.getLayer.bind(r.sc);
    r.sc.hasLayer = n => n === "UI";
    r.sc.getLayer = n => Object.assign(layerOf(n), { getRenderer: () => ({ getRendererObject: () => ({ addChild(c) { c.parent = this; (added[n || ""] || (added[n || ""] = [])).push(c); } }) }) });
    for (let i = 0; i < 70; i++) r.frame(true);
    for (let i = 0; i < 60 * 20 && !r.boss.deleted; i++) r.frame(false);
    if (!r.sc.__blackedOut) bad.push("the farewell must say the screen is black");
    if (!added.UI.some(c => c.zIndex === 2000000 && c.alpha >= 1)) bad.push("the black must be on the UI layer, fully opaque");
  } finally { r.restore(); }
  // The victory script: how long from the boss being gone to the hub.
  const { Scene } = require("./sim"), sc0 = load().scenes.find(s => s.name === "Cat_Fight"), saved = global.PIXI;
  for (const [black, least, most] of [[true, 0, 0.1], [false, 3.6, 3.9]]) {
    const sc = new Scene(sc0, "Cat_Fight"); let left = null, t = 0;
    const game = sc.getGame.bind(sc); sc.getGame = () => Object.assign(game(), { getSceneData: () => ({ objectsGroups: [{ name: "Enemy", objects: [{ name: "Cat" }] }] }) });
    sc.getTimeManager = () => ({ getElapsedTime: FRAME, getTimeScale: () => 1 });
    const fn = scriptFn(code), gd = { evtTools: { runtimeScene: { replaceScene: (s, to) => { left = to; } } } };
    const cat = sc.spawn("Cat", 600, 657); cat.vars.get("Lives").setNumber(1); fn(sc, gd);
    sc.remove(cat); if (black) sc.__blackedOut = true;
    while (!left && t < 10) { t += 1 / 60; fn(sc, gd); }
    if (left !== "HUB_Area" || t < least || t > most) bad.push((black ? "already black" : "not black") + ": to the hub after " + t.toFixed(2) + " s, expected " + least + " to " + most);
    if (!sc.globals.get("BossesBeaten").getChild("Cat_Fight").v || sc.globals.get("JustBeaten").getAsString() !== "Cat_Fight") bad.push("the win must still be saved");
  }
  global.PIXI = saved;
  return bad;
}]);

tests.push(["Mercy camera: it does not jump when the boss's hitbox jumps (his petal frames are another size), and the player's own move is followed smoothly", () => {
  const bad = [], r = mercyRun("Samurai_Fight", "Samurai_NPC", null, kneelLast);
  try {
    for (let i = 0; i < 70; i++) r.frame(true);
    for (let i = 0; i < 60 * 3; i++) r.frame(false);
    const l = r.sc.getLayer(""), before = l.cx;
    r.boss.x += 160; r.frame(false);                                           // the boss's hitbox centre jumps 160 px in one frame
    if (Math.abs(l.cx - before) > 3) bad.push("the camera jumped " + Math.round(l.cx - before) + " px when the boss's hitbox moved (it must stay on the spot latched at the start)");
    const b2 = l.cx; r.player.x += 80; r.frame(false);                         // the player steps 80 px: the camera follows, but only a little per frame
    if (Math.abs(l.cx - b2) > 12) bad.push("the camera moved " + Math.round(l.cx - b2) + " px in one frame for a player step (it should glide)");
  } finally { r.restore(); }
  return bad;
}]);

tests.push(["Mercy camera (the hub gates' logic): the zoomed view never shows past the screen the fight started with, even when the player stands at the very bottom or at an edge", () => {
  const bad = [];
  for (const [why, setup] of [["at the floor", (bv, p, boss) => { kneelLast(bv, p); p.y = 660; boss.y = 660; }], ["at the left edge", (bv, p, boss) => { kneelLast(bv, p); p.x = 30; boss.x = 120; }], ["at the right edge", (bv, p, boss) => { kneelLast(bv, p); p.x = 1250; boss.x = 1160; }]]) {
    const r = mercyRun("Bladekeeper_Fight", "Bladekeeper", "Bladekeeper_Boss", setup);
    try {
      for (let i = 0; i < 70; i++) r.frame(true);
      for (let i = 0; i < 60 * 3; i++) r.frame(false);
      const l = r.sc.getLayer(""), hw = 640 / l.zoom, hh = 360 / l.zoom;
      if (l.zoom < 1.4) bad.push(why + ": the camera did not zoom (" + l.zoom.toFixed(2) + ")");
      const bg = r.sc.getLayer("Background"), ui = r.sc.getLayer("UI");
      if (bg.zoom !== l.zoom || bg.cx !== l.cx || bg.cy !== l.cy) bad.push(why + ": the Background layer (ground and sky) must get the same camera, or the characters float off the floor");
      if (ui.zoom !== 1) bad.push(why + ": the UI layer must not be zoomed");
      if (l.cx - hw < -0.5 || l.cx + hw > 1280.5 || l.cy - hh < -0.5 || l.cy + hh > 720.5) bad.push(why + ": the zoomed view shows past the screen (centre " + Math.round(l.cx) + "," + Math.round(l.cy) + ", zoom " + l.zoom.toFixed(2) + ")");
    } finally { r.restore(); }
  }
  return bad;
}]);

for (const [label, scene, boss, kit] of [["Bladekeeper", "Bladekeeper_Fight", "Bladekeeper", "Bladekeeper_Boss"], ["Samurai", "Samurai_Fight", "Samurai_NPC", null], ["Gunslinger", "Gunslinger", "Gunslinger_NPC", null], ["Leaf Ranger", "Leaf_Ranger_Fight", "Leaf_Ranger", null], ["Cat", "Cat_Fight", "Cat", "Cat_Boss"]]) {
  tests.push(["Mercy debug key M (" + label + "): at once, from any state (full lives, not kneeling, far away), it spares the boss and the farewell ends the fight; nothing happens without the key", () => {
    const bad = [];
    let r = mercyRun(scene, boss, kit, (bv, p) => { p.x = 200; });                     // far away, full lives, not kneeling
    try { for (let i = 0; i < 60 * 3; i++) r.frame(false); if (r.spared()) bad.push("the boss was spared without the key"); } finally { r.restore(); }
    r = mercyRun(scene, boss, kit, (bv, p) => { p.x = 200; });
    try {
      r.press("m");
      if (!r.spared()) bad.push("M did not spare the boss");
      if (!r.player.vars.get("ControlsLocked").getAsBoolean()) bad.push("the player should be locked during the farewell");
      let gone = -1; for (let i = 0; i < 60 * 60 && gone < 0; i++) { r.frame(false); if (r.boss.deleted) gone = i; }
      if (gone < 0) bad.push("the boss never left after M (the fight cannot end)");
      if (Math.abs(r.player.x - r.boss.x) > 400) bad.push("the player should have been brought close to the boss (he is " + Math.round(Math.abs(r.player.x - r.boss.x)) + " px away)");
    } finally { r.restore(); }
    return bad;
  }]);
}

tests.push(["Mercy (Samurai): from his death kneel (Samurai_Death) he stands (the first frames backwards), bows with Samurai_Bow while the player nods (Player_Nod), then bursts into petals (Samurai_Petal_Burst) and is gone; his own death script is stopped (DeathStep 99) so it cannot seppuku", () => {
  const bad = [], r = mercyRun("Samurai_Fight", "Samurai_NPC", null, (bv, p, boss) => { kneelLast(bv, p); boss.setAnimationName("Samurai_Death"); bv.get("DeathStep").setNumber(2); }); const order = []; let step = null;
  try {
    for (let i = 0; i < 70; i++) r.frame(true);
    for (let i = 0; i < 60 * 40 && !r.boss.deleted; i++) { r.frame(false); if (order[order.length - 1] !== r.boss.anim) order.push(r.boss.anim); step = r.bv.get("DeathStep").getAsNumber(); if (step !== 99 && !r.boss.deleted) bad.push("his own death script was not stopped (DeathStep " + step + ")"); if (bad.length) break; }
    const want = ["Samurai_Death", "Samurai_Bow", "Samurai_Petal_Burst"], got = order.filter(a => want.includes(a));
    if (JSON.stringify(got) !== JSON.stringify(want)) bad.push("the farewell animations came as " + got.join(" > ") + ", expected " + want.join(" > "));
    if (!r.player.animLog.has("Player_Nod")) bad.push("the player should nod back during his bow (Player_Nod)");
    if (!r.boss.deleted) bad.push("the Samurai was not removed after the petals");
  } finally { r.restore(); }
  return bad;
}]);

tests.push(["Mercy (Samurai): the prompt only shows before his seppuku begins (DeathStep 2 or less); once he draws the blade (DeathStep 3) E does nothing", () => {
  const bad = [], r = mercyRun("Samurai_Fight", "Samurai_NPC", null, (bv, p, boss) => { kneelLast(bv, p); boss.setAnimationName("Samurai_Death"); bv.get("DeathStep").setNumber(3); });
  try { for (let i = 0; i < 60 * 3; i++) r.frame(true); if (r.spared()) bad.push("mercy was possible after the seppuku began"); } finally { r.restore(); }
  return bad;
}]);

tests.push(["Mercy (Leaf Ranger): he kneels, rises and does his volley (Ranger_3_atk); three arrows come down one after another onto spots with room (90 px from the player), each blooms; the player nods; he starts to dissolve into leaves as the last arrow starts to bloom (Ranger_Leaves, removed afterwards); the sprouts stay", () => {
  const bad = [], r = mercyRun("Leaf_Ranger_Fight", "Leaf_Ranger", null, kneelLast);
  try {
    for (let i = 0; i < 70; i++) r.frame(true);
    const land = new Map(), bloom = new Map(), idleFrames = new Set(); let gone = -1, prevAnim = "", prevFrame = -1, lastIdle = -1, dissolveAt = -1;
    for (let i = 0; i < 60 * 40 && gone < 0; i++) {
      r.frame(false);
      if (r.boss.anim === "Ranger_idle") idleFrames.add(r.boss.frame);
      if (r.boss.anim === "Ranger_Dissolve" && prevAnim === "Ranger_idle") { lastIdle = prevFrame; dissolveAt = i; }
      prevAnim = r.boss.anim; prevFrame = r.boss.frame;
      for (const o of r.sc.objs) if (o.name === "Ranger_Sprout") {
        if (!land.has(o) && !o.hidden && o.y >= r.boss.y + r.boss.h / 2 - 0.5) land.set(o, i);
        if (!bloom.has(o) && o.anim === "Grow" && o.frame === 11) bloom.set(o, i);
      }
      if (r.boss.deleted) gone = i;
    }
    const arrows = r.sc.objs.filter(o => o.name === "Ranger_Sprout");
    if (r.sc.created.Ranger_Sprout !== 3) bad.push("three arrows should come down, not " + (r.sc.created.Ranger_Sprout || 0));
    const lands = arrows.map(o => land.get(o)).sort((x, y) => x - y);
    if (lands.some(x => x === undefined)) bad.push("every arrow should land on the floor"); else if (lands.some((x, k) => k && x - lands[k - 1] < 10)) bad.push("the arrows should come one after another, not together (landed at frames " + lands.join(", ") + ")");
    for (const o of arrows) {
      if (Math.abs(o.x - r.player.x) < 90) bad.push("an arrow landed " + Math.round(Math.abs(o.x - r.player.x)) + " px from the player: there must be room (90 px)");
      if (!o.animLog.has("Fly") || !o.animLog.has("Grow")) bad.push("each arrow should be seen falling (Fly) and then bloom (Grow)");
      if (o.frame !== 11) bad.push("each sprout should end fully grown (frame 11, it is " + o.frame + ")");
    }
    const lastBloom = Math.max(...arrows.map(o => bloom.get(o) === undefined ? Infinity : bloom.get(o)));
    if (gone >= 0 && gone <= lastBloom) bad.push("he must disappear only after the last arrow has bloomed (bloomed at frame " + lastBloom + ", he left at " + gone + ")");
    if (!r.boss.animLog.has("Ranger_Dissolve")) bad.push("he should dissolve into leaves with his own animation (Ranger_Dissolve)");
    if (r.sc.sounds.filter(f => /release_/.test(f)).length < 3) bad.push("the volley should be heard when it goes up (his releases)");
    if (!r.player.animLog.has("Player_Nod")) bad.push("the player should nod to him (Player_Nod)");
    if (!r.boss.animLog.has("Ranger_kneel") || !r.boss.animLog.has("Ranger_3_atk")) bad.push("he should kneel, rise and do his volley (Ranger_kneel, Ranger_3_atk)");
    if (idleFrames.size < 8) bad.push("he should idle (breathe) while he waits after the volley: only " + idleFrames.size + " idle frames were shown");
    if (![10, 11, 0, 1].includes(lastIdle)) bad.push("the dissolve must take over from his idle at about the end of a cycle (its first frame is his idle frame 0); the last idle frame before it was " + lastIdle);
    const lastLand = Math.max(...lands); if (dissolveAt < 0 || dissolveAt - lastLand > 24 || dissolveAt < lastLand - 1) bad.push("he must start to disappear when the last arrow starts to bloom (it landed at frame " + lastLand + ", the dissolve began at " + dissolveAt + ")");
    if (!r.boss.animLog.has("Ranger_BowGrab")) bad.push("he should reach down and take the bow (Ranger_BowGrab) before he rises");
    if (!r.boss.animLog.has("Ranger_jump_full") || !r.boss.animLog.has("Ranger_idle")) bad.push("he should get up through his crouch and settle standing (Ranger_jump_full 20-21, Ranger_idle), not his kneel played backwards");
    if (r.sc.sounds.filter(f => /arrows\/land_1/.test(f)).length < 3) bad.push("each arrow should make a sound when it lands");
    if (!r.boss.deleted) bad.push("he never left");
  } finally { r.restore(); }
  return bad;
}]);

tests.push(["Mercy (Gunslinger): the exchange is in binary: the player says friend? (7 bytes), he answers ..., then friend!; his AI is paused and he fades out", () => {
  const bad = [], r = mercyRun("Gunslinger", "Gunslinger_NPC", null, kneelLast);
  try {
    for (let i = 0; i < 70; i++) r.frame(true);
    if (!r.bv.get("AIPaused").getAsBoolean()) bad.push("his AI should be paused during the exchange");
    for (let i = 0; i < 60 * 40 && !r.boss.deleted; i++) r.frame(false);
    const said = r.hist.join("|");
    if (!said.includes("01100110 01110010 01101001 01100101\n01101110 01100100 00111111")) bad.push("the player's friend? in binary never appeared whole (01100110 01110010 01101001 01100101 / 01101110 01100100 00111111)");
    if (!said.includes("01100110 01110010 01101001 01100101\n01101110 01100100 00100001")) bad.push("the Gunslinger's friend! in binary never appeared whole");
    if (!said.includes("...")) bad.push("the Gunslinger's ... never appeared");
    if (said.indexOf("00111111") > said.indexOf("...") || said.indexOf("...") > said.indexOf("00100001")) bad.push("the order should be friend? then ... then friend!");
    if (!r.boss.deleted) bad.push("he never left");
  } finally { r.restore(); }
  return bad;
}]);

tests.push(["Cat opening: about 1.5 s of breathing room standing still, then a hiss, then it RUNS (not walks) toward the player", () => {
  const bad = [], { Scene, bossScript } = require("./sim"), sc0 = load().scenes.find(s => s.name === "Cat_Fight"), code = bossScript("Cat_Boss");
  const sc = new Scene(sc0, "Cat_Fight"), boss = sc.spawn("Cat", 1000, 657); sc.spawn("Player", 300, 457);
  const fn = scriptFn(code); let hissAt = -1, moveAt = -1, x0 = boss.x;
  for (let i = 0; i < 60 * 3; i++) {
    sc.time += 1 / 60; fn(sc, {});
    if (hissAt < 0 && sc.sounds.some(s => /hiss/.test(s))) hissAt = i / 60;
    if (moveAt < 0 && Math.abs(boss.x - x0) > 1) moveAt = i / 60;
  }
  if (!(hissAt >= 1.4 && hissAt <= 2.2)) bad.push("the hiss should come after about 1.5 s of breathing room, it came at " + hissAt);
  if (!(moveAt >= 1.4)) bad.push("the cat moved at " + moveAt + " s, before its breathing room was over");
  // Speed once it runs: more than 400 px/s over half a second.
  const sc2 = new Scene(sc0, "Cat_Fight"), boss2 = sc2.spawn("Cat", 1000, 657); sc2.spawn("Player", 300, 457);
  const fn2 = scriptFn(code); let xs = [];
  for (let i = 0; i < 60 * 4; i++) { sc2.time += 1 / 60; fn2(sc2, {}); xs.push(boss2.x); }
  let best = 0; for (let i = 0; i + 30 < xs.length; i++) best = Math.max(best, Math.abs(xs[i] - xs[i + 30]) * 2);
  if (best < 400) bad.push("it should run over (more than 400 px/s), top speed was " + Math.round(best) + " px/s");
  return bad;
}]);

tests.push(["Bladekeeper guard (the armor): only in answer to hits that connect, 10% after the 1st, 25% after the 2nd, 55% after the 3rd, then more; never part of the rotation", () => {
  const bad = [], { Scene, bossScript } = require("./sim"), sc0 = load().scenes.find(s => s.name === "Bladekeeper_Fight"), code = bossScript("Bladekeeper_Boss");
  const realRandom = Math.random;
  try {
    // Never without a hit: a long fight against a player who never swings.
    { const sc = new Scene(sc0, "Bladekeeper_Fight"), boss = sc.spawn("Bladekeeper", 1000, 657); sc.spawn("Player", 700, 457); const fn = scriptFn(code); let guarded = false;
      for (let i = 0; i < 60 * 150; i++) { sc.time += 1 / 60; fn(sc, {}); if (sc.__bossKit.state === "Guard") guarded = true; if (!sc.list("Player").length) break; }
      if (guarded) bad.push("she raised the guard without being hit"); }
    // The ladder: with Math.random fixed, which hit makes her guard?
    const firstGuard = r => {
      const sc = new Scene(sc0, "Bladekeeper_Fight"), boss = sc.spawn("Bladekeeper", 1000, 657); sc.spawn("Player", 800, 457); const fn = scriptFn(code);
      sc.time += 1 / 60; fn(sc, {}); const kit = sc.__bossKit; Math.random = () => r;
      for (let hit = 1; hit <= 6; hit++) {
        kit.setState("Neutral"); kit.script = (function* () { while (true) yield; })();
        for (const n of ["JustPostureBroken", "JustRecovered", "JustHitPlayer", "JustDodgedHit", "JustLostLife", "JustDied", "JustDeflected", "JustStaggered"]) boss.vars.get(n).setBoolean(false);
        boss.vars.get("JustHitByPlayer").setBoolean(true); sc.time += 0.5; fn(sc, {});
        if (kit.state === "Guard") return hit;
      }
      return 0;
    };
    const want = [[0.05, 1], [0.2, 2], [0.5, 3], [0.8, 4], [0.95, 0]];
    for (const [r, hit] of want) { const got = firstGuard(r); if (got !== hit) bad.push("with a roll of " + r + " she should guard on hit " + (hit || "none") + ", it was " + got); }
  } finally { Math.random = realRandom; }
  return bad;
}]);

tests.push(["Petting: the cat lies down (rest_in) BEFORE the arm comes out (Player_PetStroke), the cat is drawn in front of the knight, and he stops close (96 px) so the hand ends behind its body", () => {
  const bad = [], { Scene, bossScript } = require("./sim"), sc0 = load().scenes.find(s => s.name === "Cat_Fight"), code = bossScript("Cat_Boss");
  const sc = new Scene(sc0, "Cat_Fight"), boss = sc.spawn("Cat", 1000, 657), player = sc.spawn("Player", 300, 457), fn = scriptFn(code);
  let keys = new Set(); const gd = { evtTools: { input: { wasKeyJustPressed: (s, k) => keys.has(k) }, runtimeScene: { replaceScene() {} } } };
  const frame = (...k) => { sc.time += 1 / 60; for (const n of ["JustPostureBroken", "JustRecovered", "JustHitPlayer", "JustDodgedHit", "JustLostLife", "JustDied", "JustDeflected", "JustStaggered", "JustHitByPlayer"]) boss.vars.get(n).setBoolean(false); keys = new Set(k); fn(sc, gd); };
  for (let i = 0; i < 60 * 14 && !(sc.__bossKit && sc.__bossKit.state === "Befriend"); i++) frame();
  if (!sc.__bossKit || sc.__bossKit.state !== "Befriend") return ["the cat never sat down"];
  for (let i = 0; i < 60 * 3.2; i++) frame();   // the F prompt shows 3 s after it sits
  player.getAnimationName = () => player.anim; player.setAnimationName = n => { player.anim = n; }; frame("f");
  let lay = -1, stroke = -1, minGap = 1e9, lastBossAnim = "";
  for (let i = 0; i < 60 * 12; i++) {
    frame(); if (boss.anim === "rest_in" && lay < 0) lay = i; if (player.anim === "Player_PetStroke" && stroke < 0) stroke = i;
    if (stroke < 0) minGap = Math.min(minGap, Math.abs(player.x - boss.x));
    if (stroke >= 0 && i === stroke) lastBossAnim = boss.anim;
  }
  if (lay < 0) bad.push("the cat never lay down (rest_in)");
  if (stroke < 0) bad.push("the arm never came out (Player_PetStroke)");
  if (lay >= 0 && stroke >= 0 && !(lay < stroke)) bad.push("the arm came out (frame " + stroke + ") before the cat lay down (frame " + lay + ")");
  if (!(minGap <= 100)) bad.push("the knight should stop within 96 px of the cat, he stopped " + Math.round(minGap) + " px away");
  if (!(boss.getZOrder() > player.getZOrder())) bad.push("the cat must be drawn in front of the knight while he pets it (cat z " + boss.getZOrder() + ", knight z " + player.getZOrder() + ")");
  return bad;
}]);

for (const B of BOSSES) tests.push([B.label + ": when the player is dead (the object stays while the death plays) it stands down: Idle state, no hitboxes, no new attacks", () => {
  const bad = [], { Scene, bossScript } = require("./sim"), sc0 = load().scenes.find(s => s.name === B.scene), code = bossScript(B.sheet);
  for (const move of B.attacks.slice(0, 4)) {
    const sc = new Scene(sc0, B.scene), boss = sc.spawn(B.boss, B.ox + 1000, 657), player = sc.spawn("Player", B.ox + 800, 457), fn = scriptFn(code);
    fn(sc, {}); const kit = sc.__bossKit; kit.force(move);
    for (let i = 0; i < 25; i++) { sc.time += 1 / 60; fn(sc, {}); }
    player.vars.get("IsDead").setBoolean(true);
    const hitboxesBefore = (sc.created[B.boss + "_Hitbox"] || 0);
    for (let i = 0; i < 60 * 8; i++) { sc.time += 1 / 60; fn(sc, {}); }
    if (kit.state !== "Idle") bad.push(move + ": still in state " + kit.state + " 8 s after the player died");
    if (sc.list("EnemyHitbox").length) bad.push(move + ": " + sc.list("EnemyHitbox").length + " hitboxes still alive after the player died");
    if ((sc.created[B.boss + "_Hitbox"] || 0) > hitboxesBefore + 1) bad.push(move + ": it kept attacking a dead player (" + ((sc.created[B.boss + "_Hitbox"] || 0) - hitboxesBefore) + " new hitboxes)");
  }
  return bad;
}]);

// The Leaf Ranger's illusion: its script alone, on a stand-in scene.
function illusionRun(opt) {
  opt = opt || {};
  const { Scene } = require("./sim"), json = load().scenes.find(x => x.name === "Leaf_Ranger_Fight"), sheet = load().sheets.find(x => x.name === "Leaf_Ranger_Boss");
  const ev = sheet.events.find(e => e.type === "BuiltinCommonInstructions::JsCode" && codeOf(e).includes("tools/ranger/illusion.js"));
  const fn = new Function("runtimeScene", "gdjs", codeOf(ev)), sc = new Scene(json, "Leaf_Ranger_Fight");
  const player = sc.spawn("Player", 5000, 481), ranger = sc.spawn("Leaf_Ranger", 600, 533), swing = sc.spawn("Player_Hitbox", 5000, 500), pv = player.vars, rv = ranger.vars;
  pv.get("Health").setNumber(100); rv.get("Lives").setNumber(1); rv.get("Phase").setNumber(opt.phase || 1); rv.get("AIState").setString(opt.state || "Rally"); rv.get("Invulnerable").setBoolean(true);
  if (opt.health !== undefined) rv.get("Health").setNumber(opt.health);
  const frame = n => { for (let i = 0; i < (n || 1); i++) { sc.time += 1 / 60; fn(sc, {}); } };
  const copies = () => sc.list("Ranger_Copy"), up = () => copies().filter(o => !o.hidden);
  // Waits until everyone stands in new places.
  const placed = () => { for (let i = 0; i < 260; i++) { frame(); if (!ranger.hidden && up().length === copies().length) return true; } return false; };
  // One swing on a body (each its own swing), then it is put away.
  const hit = o => { pv.get("IsAttacking").setBoolean(true); pv.get("HasHitThisSwing").setBoolean(false); swing.x = o.x + 10; swing.y = o.y + 10; swing.w = 20; swing.h = 20; frame(); pv.get("IsAttacking").setBoolean(false); swing.x = 5000; };
  const R = n => rv.get(n).getAsNumber();
  return { sc, player, ranger, pv, rv, frame, copies, up, placed, hit, R, state: () => rv.get("AIState").getAsString(), hp: () => pv.get("Health").getAsNumber() };
}

tests.push(["Leaf Ranger's illusion, first: after her first life (Rally) she and 2 copies appear on the ground, she cannot be hurt, only her arrow is real and the copies' break; a copy hit costs 15 HP and it is back after they change places; hitting her ends it with posture damage only (never a break) and then phase 2 starts from Rally; it happens once", () => {
  const bad = [], saved = global.PIXI;
  const r = illusionRun();
  r.frame();
  if (r.state() !== "Illusion") return ["in Rally after the first life the illusion should start, state " + r.state()];
  if (r.copies().length !== 2) bad.push("2 copies the first time, got " + r.copies().length);
  if (!r.placed()) return bad.concat(["they never appeared"]);
  if (r.up().concat([r.ranger]).some(o => o.y !== r.R("GroundCY"))) bad.push("all three stand on the floor");
  const xs = r.up().concat([r.ranger]).map(o => o.x).sort((a, b) => a - b); if (xs[1] - xs[0] < 200 || xs[2] - xs[1] < 200) bad.push("they stand apart: " + xs.map(Math.round));
  if (!r.rv.get("Invulnerable").getAsBoolean()) bad.push("she cannot be hurt in it");
  // The volley: one real shot asked of the sheet, a harmless arrow for each copy, gone before long.
  let asked = 0, fake = 0, real = 0; for (let i = 0; i < 170; i++) { r.frame(); if (r.R("SpawnArrow") === 1) { asked++; r.rv.get("SpawnArrow").setNumber(0); } fake = Math.max(fake, r.sc.list("Ranger_Copy_Arrow").length); real += r.sc.list("EnemyHitbox").length; }
  if (asked !== 1) bad.push("her one real arrow per volley, asked " + asked);
  if (fake !== 2 || real) bad.push("each copy shoots a harmless arrow (2), got " + fake + ", things that hurt: " + real);
  if (r.sc.list("Ranger_Copy_Arrow").length) bad.push("the copies' arrows should have broken into leaves");
  // A wrong guess.
  r.placed(); const c = r.up()[0]; r.hit(c);
  if (r.hp() !== 85) bad.push("a copy hit costs 15 HP, player at " + r.hp());
  if (!c.hidden || r.R("Posture") !== 0 || r.R("Health") !== 200 || r.state() !== "Illusion") bad.push("the copy bursts and nothing else changes");
  r.frame(); if (r.hp() !== 85) bad.push("it costs HP once");
  let back = false; for (let i = 0; i < 400 && !back; i++) { r.frame(); back = !c.hidden && !r.ranger.hidden; } if (!back) bad.push("the copy is back after they change places");
  r.pv.get("RespawnIframe").setBoolean(true); r.hit(r.up()[0]); if (r.hp() !== 85) bad.push("no damage during respawn protection"); r.pv.get("RespawnIframe").setBoolean(false);
  // The right one.
  r.placed(); r.hit(r.ranger);
  if (r.R("Posture") !== 35 || r.R("Health") !== 200) bad.push("found: 35 posture and no HP, got posture " + r.R("Posture") + " HP " + r.R("Health"));
  if (r.copies().length) bad.push("the copies are gone");
  for (let i = 0; i < 8; i++) { r.hit(r.ranger); r.frame(3); }
  if (r.R("Posture") !== r.R("MaxPosture") - 1 || r.R("Health") !== 200) bad.push("in the opening hits build posture but never break it or hurt her, posture " + r.R("Posture"));
  r.frame(60 * 3);
  if (r.state() !== "Rally" || r.ranger.hidden) bad.push("after the opening the sheet takes over from Rally, state " + r.state());
  r.rv.get("Phase").setNumber(2); r.rv.get("AIState").setString("Neutral"); r.frame(30);
  if (r.state() !== "Neutral") bad.push("at full HP in phase 2 nothing more happens");
  r.rv.get("Phase").setNumber(1); r.rv.get("AIState").setString("Rally"); r.frame(); if (r.state() !== "Rally") bad.push("the first one happens once");
  global.PIXI = saved;
  return bad;
}]);

tests.push(["Leaf Ranger's illusion shot: they all draw her regular shot (Ranger_2_atk, released on frame 8), only her bow glints, and a copy's arrow that reaches the player bursts into leaves without hurting", () => {
  const bad = [], saved = global.PIXI;
  const fills = []; global.PIXI = { Graphics: function () { this.clear = () => {}; this.beginFill = () => {}; this.endFill = () => {}; this.drawCircle = (x, y) => fills.push([x, y]); this.drawPolygon = () => {}; this.destroy = () => {}; } };
  try {
    const r = illusionRun(); r.frame();
    if (!r.placed()) return ["they never appeared"];
    // The player steps up to a copy, in its line of fire.
    const c = r.up()[0]; r.player.x = c.x + 160; r.player.y = c.y;
    let anims = new Set(), fake = 0, glints = 0;
    for (let i = 0; i < 170; i++) {
      fills.length = 0; r.frame(); if (r.R("SpawnArrow") === 1) r.rv.get("SpawnArrow").setNumber(0);
      for (const o of r.up().concat([r.ranger])) if (o.anim) anims.add(o.anim);
      fake = Math.max(fake, r.sc.list("Ranger_Copy_Arrow").length);
      const rx = r.ranger.getCenterXInScene() + r.R("Facing") * 64;
      if (fills.length) { glints++; if (fills.some(([x]) => Math.abs(x - rx) > 1)) { bad.push("a glint away from her bow"); break; } }
    }
    if (anims.has("Ranger_1_atk") || !anims.has("Ranger_2_atk")) bad.push("the shot should be Ranger_2_atk, saw " + [...anims]);
    if (!glints) bad.push("her bow never glinted");
    if (r.hp() !== 100) bad.push("a copy's arrow hurt the player: HP " + r.hp());
    if (!fake) bad.push("the copies never shot");
  } finally { global.PIXI = saved; }
  return bad;
}]);

tests.push(["Leaf Ranger's illusion, second: in phase 2 at half HP from Neutral (once): her and 3 copies on the floor and one copy on each branch, never her up there; found, she goes back to Neutral and can be hurt; her death or the player's clears it; the debug key starts the one for her phase", () => {
  const bad = [];
  let r = illusionRun({ phase: 2, state: "Neutral", health: 101 }); r.frame(5); if (r.state() !== "Neutral") bad.push("above half HP it waits");
  r.rv.get("Health").setNumber(100); r.rv.get("AIState").setString("PerchLeap"); r.frame(5); if (r.state() !== "PerchLeap") bad.push("it never cuts the perch off");
  r.rv.get("AIState").setString("Neutral"); r.frame();
  if (r.state() !== "Illusion" || r.copies().length !== 5) return bad.concat(["at half HP: the illusion with 5 copies, state " + r.state() + ", " + r.copies().length]);
  for (let cycle = 0; cycle < 6; cycle++) {
    if (!r.placed()) return bad.concat(["they never appeared"]);
    const high = r.copies().filter(o => o.y < r.R("GroundCY") - 100);
    if (high.length !== 2 || high.map(o => o.x).sort((a, b) => a - b).join() !== [r.R("PerchLeftX"), r.R("PerchRightX")].join()) { bad.push("one copy on each branch"); break; }
    if (r.ranger.y !== r.R("GroundCY")) { bad.push("she is never on a branch"); break; }
    let diag = 0; for (let i = 0; i < 200 && !r.ranger.hidden; i++) { r.frame(); diag = Math.max(diag, r.sc.list("Ranger_Copy_Diag").length); }
    if (diag !== 2) { bad.push("the branch copies keep shooting, got " + diag); break; }
  }
  r.placed(); r.rv.get("Posture").setNumber(20); r.hit(r.ranger); r.frame(60 * 3);
  if (r.state() !== "Neutral" || r.rv.get("Invulnerable").getAsBoolean() || r.R("Posture") !== 55 || r.R("Health") !== 100) bad.push("afterwards: Neutral, hurtable, 20+35 posture, HP kept: " + r.state() + " " + r.R("Posture") + " " + r.R("Health"));
  r.frame(30); if (r.state() !== "Neutral") bad.push("the second one happens once");
  for (const [label, end] of [["her death", x => x.rv.get("AIState").setString("Dead")], ["the player's death", x => x.pv.get("IsDead").setBoolean(true)]]) {
    const q = illusionRun(); q.placed(); end(q); q.frame(2);
    if (q.copies().length || q.sc.list("Ranger_Copy_Arrow").length || q.ranger.hidden) bad.push(label + " should clear it and leave her visible");
    if (label === "her death" && q.state() !== "Dead") bad.push("her death is not overridden");
  }
  for (const [phase, n] of [[1, 2], [2, 5]]) { const q = illusionRun({ phase, state: "Inactive" }); q.rv.get("IllusionNow").setNumber(1); q.frame(); if (q.copies().length !== n || q.R("IllusionNow") !== 0) bad.push("the debug key in phase " + phase + " should make " + n + " copies, made " + q.copies().length); }
  // It is the last thing on her sheet, and the other powers know about it.
  const sheet = load().sheets.find(x => x.name === "Leaf_Ranger_Boss"), last = sheet.events[sheet.events.length - 1];
  if (!codeOf(last).includes("tools/ranger/illusion.js")) bad.push("the script must stay last on her sheet (node tools/ranger/build.js after the other generators)");
  let all = ""; walk(load().sheets.find(x => x.name === "Combat_Shared").events, e => { if (e.type === "BuiltinCommonInstructions::JsCode") all += codeOf(e); });
  if ((all.match(/if \(illusion\(\)\) return/g) || []).length !== 2) bad.push("Petal step and Petal counter must refuse during it");
  if (!all.includes('"Overgrowth", "OverOpen", "Illusion"')) bad.push("no Decoy during it");
  if (!all.includes("a returned bolt would point her out")) bad.push("no returned bolt during it");
  return bad;
}]);

module.exports = tests;
module.exports.mercyRun = mercyRun;          // behaviour.test.js runs a boss's farewell with it (not a test: run.js only walks the array)
