// The Necromancer's skeletons (tools/fx/necro_skeleton_logic.js, installed as the "Skeletons" script of Necromancer_Boss), run in the
// stand-in scene (tools/test/sim.js) against a stand-in player and the two bits of the rest of the fight they rely on: his sheet's
// "attack boxes last Life seconds", and Combat_Shared's hitbox check (a hit takes health, a deflect does not; both set HasHit).
const { load, walk, codeOf, exists } = require("./lib");
const { Scene } = require("./sim");

function skeletonScript() {
  const sh = load().sheets.find(s => s.name === "Necromancer_Boss");
  let code = null; walk(sh.events, e => { if (!code && e.type === "BuiltinCommonInstructions::JsCode" && codeOf(e).startsWith("// Skeletons:")) code = codeOf(e); });
  if (!code) throw new Error("no Skeletons script in Necromancer_Boss (node tools/fx/necro_skeleton_install.js)");
  return code;
}
// A fight in the stand-in scene. The player stands at playerX and, with `deflect`, deflects every cut.
function fight(opts = {}) {
  const sc = new Scene(load().scenes.find(s => s.name === "Boss_Necromancer"), "Boss_Necromancer");
  sc.__mercy = true;   // as in the game: the mercy script marks every fight scene every frame (it does not mean he was spared)
  const boss = sc.spawn("Necromancer", 1000, 480); boss.w = 160; boss.h = 300;
  const bv = boss.vars; bv.get("AIState").setString(opts.state || "Neutral"); bv.get("Phase").setNumber(opts.phase || 1);
  const player = sc.spawn("Player", opts.playerX || 300, 617); player.w = 42; player.h = 80;
  const pv = player.vars; pv.get("Health").setNumber(100);
  const sword = sc.spawn("Player_Hitbox", -1000, -1000); sword.w = 60; sword.h = 40;
  const keys = new Set(), gd = { evtTools: { input: { isKeyPressed: (s, k) => keys.has(k) } } };
  const fn = new Function("runtimeScene", "gdjs", skeletonScript()), dt = 1 / 60;
  const r = { sc, boss, bv, player, pv, sword, keys, deflect: !!opts.deflect, hits: 0, deflects: 0, cuts: [], t: 0,
    skeletons: () => sc.list("Necro_Skeleton"), standing: () => sc.list("Necro_Skeleton").filter(o => o.__sk && o.__sk.s !== "crumble"),
    swingAt(o) { pv.get("IsAttacking").setBoolean(true); sword.x = o ? o.x : -1000; sword.y = o ? 617 : -1000; },
    stopSwing() { pv.get("IsAttacking").setBoolean(false); sword.x = -1000; sword.y = -1000; },
    step(n = 1) {
      for (let i = 0; i < n; i++) {
        sc.time += dt; r.t += dt;
        // Combat_Shared: a hitbox touching the player lands once (a deflect at `deflect`).
        for (const h of sc.list("Necro_Hitbox")) {
          const hv = h.vars;
          if (!r.cuts.includes(h)) r.cuts.push(h);
          if (hv.get("HasHit").getAsBoolean()) continue;
          if (h.getAABBLeft() < player.getAABBRight() && h.getAABBRight() > player.getAABBLeft() && h.getAABBTop() < player.getAABBBottom() && h.getAABBBottom() > player.getAABBTop()) {
            hv.get("HasHit").setBoolean(true);
            if (r.deflect) r.deflects++; else { r.hits++; pv.get("Health").setNumber(pv.get("Health").getAsNumber() - hv.get("Damage").getAsNumber()); }
          }
        }
        if (!r.lure) pv.get("SeenX").setNumber(player.x);   // the lure script's job when no decoy is out (a test can set r.lure to hold it)
        fn(sc, gd);
        // His sheet: attack boxes last Life seconds.
        for (const h of sc.list("Necro_Hitbox")) { const l = h.vars.get("Life"); l.setNumber(l.getAsNumber() - dt); if (l.getAsNumber() <= 0) h.deleteFromScene(); }
      }
    }
  };
  return r;
}
const T = (r, n) => r.bv.get(n).getAsNumber();

const tests = [];

tests.push(["Necromancer skeletons: the object, its art (every animation, green and red-eyed), the three sounds, the tuning variables and the script are in place", () => {
  const bad = [], { scenes, project } = load(), sc = scenes.find(s => s.name === "Boss_Necromancer");
  const o = sc.objects.find(x => x.name === "Necro_Skeleton");
  if (!o) return ["Boss_Necromancer has no Necro_Skeleton (node tools/fx/necro_skeleton_install.js)"];
  for (const a of ["Rise", "Walk", "Windup", "Swing", "Stagger", "Crumble"]) for (const suf of ["", "_P2"]) {
    const an = o.animations.find(x => x.name === a + suf);
    if (!an) { bad.push("no animation " + a + suf); continue; }
    const n = { Rise: 8, Walk: 6, Windup: 3, Swing: 3, Stagger: 2, Crumble: 8 }[a];
    if (an.directions[0].sprites.length !== n) bad.push(a + suf + " should have " + n + " frames (the script counts on it)");
  }
  for (const f of ["rise", "swing", "break"]) { const file = "assets/Sfx/necro/necro_skel_" + f + ".wav"; if (!exists(file) || !project.resources.resources.some(r => r.name === file)) bad.push(file + " missing or not registered"); }
  const necro = sc.objects.find(x => x.name === "Necromancer");
  for (const v of ["SkelMaxP1", "SkelMaxP2", "SkelDelayP1", "SkelDelayP2", "SkelFirstDelay", "SkelSpeed", "SkelReach", "SkelWindup", "SkelRecover", "SkelDamage"]) if (!necro.variables.some(x => x.name === v)) bad.push("the Necromancer lacks " + v);
  const max = n => (necro.variables.find(x => x.name === n) || {}).value;
  if (max("SkelMaxP1") !== 1 || max("SkelMaxP2") !== 2) bad.push("one skeleton at a time in phase 1, two in phase 2");
  skeletonScript();
  return bad;
}]);

tests.push(["Necromancer skeletons: one at a time in phase 1 and two in phase 2, never more; the first rises after SkelFirstDelay", () => {
  const bad = [];
  for (const phase of [1, 2]) {
    const r = fight({ phase, deflect: true }), cap = phase === 1 ? 1 : 2;
    let most = 0, first = -1;
    for (let i = 0; i < 60 * 25; i++) { r.step(); const n = r.standing().length; most = Math.max(most, n); if (n && first < 0) first = r.t; }
    if (most !== cap) bad.push("phase " + phase + ": " + most + " stood at once, should be " + cap);
    if (first < T(r, "SkelFirstDelay") - 0.05 || first > T(r, "SkelFirstDelay") + 0.1) bad.push("phase " + phase + ": the first rose at " + first.toFixed(2) + " s, not after SkelFirstDelay");
    if (phase === 2 && !r.skeletons().every(o => /_P2$/.test(o.getAnimationName()))) bad.push("phase 2 skeletons should use the red-eyed *_P2 animations");
    if (phase === 1 && r.skeletons().some(o => /_P2$/.test(o.getAnimationName()))) bad.push("phase 1 skeletons should have green eyes");
  }
  return bad;
}]);

tests.push(["Necromancer skeletons: one sword hit kills one (it crumbles and is gone), and a new one rises SkelDelay seconds later: semi-constant", () => {
  const bad = [], r = fight({ phase: 1, deflect: true });
  r.step(60 * 4);
  const s = r.standing()[0]; if (!s) return ["no skeleton rose"];
  r.swingAt(s); r.step(1); r.stopSwing();
  if (s.__sk.s !== "crumble") bad.push("one hit should start its crumble");
  if (!r.sc.sounds.some(f => /necro_skel_break/.test(f))) bad.push("it should break with necro_skel_break");
  r.step(45);
  if (!s.deleted) bad.push("it should be gone once the crumble has played");
  if (!s.animLog.has("Crumble")) bad.push("it should play Crumble");
  let back = -1; const killedAt = r.t - 45 / 60;
  for (let i = 0; i < 60 * 8 && back < 0; i++) { r.step(); if (r.standing().length) back = r.t - killedAt; }
  const d = T(r, "SkelDelayP1");
  if (back < 0) bad.push("no new skeleton after the kill");
  else if (back < d - 0.05 || back > d + 0.2) bad.push("the next one rose " + back.toFixed(2) + " s after the kill, not SkelDelayP1 (" + d + ")");
  return bad;
}]);

tests.push(["Necromancer skeletons: it walks up, raises its sword for SkelWindup (the tell), then cuts: a melee Necro_Hitbox with SkelDamage, deflectable facing it, no posture to the Necromancer; an undeflected cut costs the player health", () => {
  const bad = [], r = fight({ phase: 1, playerX: 300 });
  r.step(60 * 3.5);
  const s = r.standing()[0]; if (!s) return ["no skeleton rose"];
  const startGap = Math.abs(s.x - r.player.x);
  let windupAt = -1, cutAt = -1, cut = null;
  for (let i = 0; i < 60 * 12 && !cut; i++) {
    r.step();
    if (windupAt < 0 && /^Windup/.test(s.getAnimationName())) windupAt = r.t;
    if (r.cuts.length) { cut = r.cuts[0]; cutAt = r.t; }
  }
  if (!cut) return ["it never cut (gap at the start " + Math.round(startGap) + " px)"];
  if (!(Math.abs(s.x - r.player.x) < startGap)) bad.push("it should have walked toward the player");
  if (!s.animLog.has("Walk")) bad.push("it should walk (Walk)");
  if (windupAt < 0) bad.push("no Windup before the cut");
  else if (cutAt - windupAt < T(r, "SkelWindup") - 0.02) bad.push("the cut came " + (cutAt - windupAt).toFixed(2) + " s after the windup, less than SkelWindup");
  const v = n => cut.vars.get(n);
  if (v("Damage").getAsNumber() !== T(r, "SkelDamage")) bad.push("the cut should do SkelDamage");
  if (!v("IsMelee").getAsBoolean() || v("Directional").getAsNumber() !== 1 || v("PostureScale").getAsNumber() !== 0 || v("Kind").getAsString() !== "skeleton") bad.push("the cut: IsMelee, Directional 1, PostureScale 0, Kind skeleton");
  r.step(30);
  if (r.hits !== 1 || r.pv.get("Health").getAsNumber() !== 100 - T(r, "SkelDamage")) bad.push("the undeflected cut should land once for SkelDamage (hits " + r.hits + ", health " + r.pv.get("Health").getAsNumber() + ")");
  if (!r.sc.sounds.some(f => /necro_skel_swing/.test(f)) || !r.sc.sounds.some(f => /necro_skel_rise/.test(f))) bad.push("rise and swing sounds should play");
  return bad;
}]);

tests.push(["Necromancer skeletons: a deflected cut knocks it back (Stagger, pushed away), then it comes again", () => {
  const bad = [], r = fight({ phase: 1, playerX: 300, deflect: true });
  r.step(60 * 3.5);
  const s = r.standing()[0]; if (!s) return ["no skeleton rose"];
  let x0 = null;
  for (let i = 0; i < 60 * 12 && !s.animLog.has("Stagger"); i++) { r.step(); if (r.cuts.length && x0 === null) x0 = s.x; }
  if (!s.animLog.has("Stagger")) return ["a deflected cut should stagger it"];
  r.step(36);
  if (!(Math.abs(s.x - r.player.x) > Math.abs(x0 - r.player.x))) bad.push("the stagger should push it away from the player");
  if (r.pv.get("Health").getAsNumber() !== 100) bad.push("a deflected cut costs no health");
  r.step(60 * 3);
  if (r.cuts.length < 2) bad.push("after the stagger it should come and cut again");
  return bad;
}]);

tests.push(["Necromancer skeletons: the Rekindle, his death and the mercy make them all crumble; none rise while he is stunned or the player is down, and those standing hold still (no cuts); Numpad8 raises one at once", () => {
  const bad = [];
  for (const [what, set] of [["the Rekindle", r => r.bv.get("AIState").setString("Rekindle")], ["his death", r => r.bv.get("AIState").setString("Dead")], ["the mercy", r => { r.sc.__hideBars = true; }]]) {
    const r = fight({ phase: 2, deflect: true }); r.step(60 * 8);
    if (r.standing().length !== 2) { bad.push(what + ": setup should have two standing"); continue; }
    set(r); r.step(60 * 4);
    if (r.skeletons().length) bad.push(what + ": every skeleton should crumble and go");
    if (r.sc.list("Necro_Hitbox").length) bad.push(what + ": no cut may be left behind");
  }
  for (const state of ["Stunned", "Intro", "Idle"]) {
    const r = fight({ phase: 1, state, playerX: 300 }); r.step(60 * 10);
    if (r.skeletons().length) bad.push(state + ": none should rise");
  }
  { const r = fight({ phase: 1, playerX: 300 }); r.step(60 * 3); const s = r.standing()[0];
    if (!s) bad.push("setup: none rose"); else { r.bv.get("AIState").setString("Stunned"); const n = r.cuts.length; r.step(60 * 6); if (r.cuts.length !== n) bad.push("while he is stunned the skeletons should hold still, not cut"); } }
  { const r = fight({ phase: 1 }); r.step(5); r.keys.add("Numpad8"); r.step(2); r.keys.delete("Numpad8"); r.step(2); r.keys.add("Numpad8"); r.step(2);
    if (r.standing().length !== 2) bad.push("Numpad8 should raise one per press (got " + r.standing().length + " from two presses)"); }
  return bad;
}]);

tests.push(["Necromancer debug keys on the shared layout: Numpad 0 debug idle (it stops his drift, nova, blink and rotation, and the skeletons' own rising), Numpad + his blink; Numpad - and F3 are Combat_Shared's, so he has no Numpad 9 or F3 of his own", () => {
  const bad = [], sh = load().sheets.find(s => s.name === "Necromancer_Boss"), all = [];
  walk(sh.events, e => all.push(e));
  const J = x => JSON.stringify(x), keyed = k => all.filter(e => (e.conditions || []).some(c => J(c).includes('"\\"' + k + '\\""')));
  const idleOff = e => (e.conditions || []).some(c => c.type.value === "NumberObjectVariable" && c.parameters[1] === "DebugIdle" && c.parameters[3] === "0");
  const zero = keyed("Numpad0");
  if (zero.length !== 1 || !J(zero[0].actions).includes("1 - Necromancer.Variable(DebugIdle)")) bad.push("Numpad 0 should toggle DebugIdle");
  for (const [what, test] of [["the rotation", e => /ActionTimer/.test(J(e.conditions)) && /"Code"/.test(J(e.conditions))], ["the nova when crowded", e => /CrowdTime/.test(J(e.conditions))], ["the blink when hit", e => /BlinkTimer/.test(J(e.conditions)) && !/KeyFromText/.test(J(e.conditions))], ["the drift", e => /KeepFar|KeepNear/.test(J(e.conditions))]]) {
    const es = all.filter(e => e.type === "BuiltinCommonInstructions::Standard" && test(e));
    if (!es.length) bad.push(what + ": not found"); else if (!es.every(idleOff)) bad.push(what + " should wait while debug idle is on");
  }
  const plus = all.filter(e => (e.conditions || []).some(c => c.type.value === "BuiltinCommonInstructions::Or" && J(c).includes("NumpadAdd")));
  const six = keyed("Numpad6")[0];
  if (plus.length !== 1 || !six || J(plus[0].actions) !== J(six.actions)) bad.push("Numpad + should do what Numpad 6 does (the blink)");
  if (keyed("Numpad9").length || keyed("F3").length) bad.push("his own Numpad 9 and F3 should be gone (Combat_Shared's Numpad - and F3 do it for every fight)");
  { const r = fight({ phase: 1 }); r.bv.get("DebugIdle").setNumber(1); r.step(60 * 10);
    if (r.skeletons().length) bad.push("no skeleton should rise on its own in debug idle");
    r.keys.add("Numpad8"); r.step(2); if (r.standing().length !== 1) bad.push("Numpad 8 should still raise one in debug idle"); }
  return bad;
}]);

// The lure script at the top of his sheet (tools/fx/necro_lure.js), run in the stand-in scene.
function lureRun(state) {
  const sh = load().sheets.find(s => s.name === "Necromancer_Boss");
  let code = null; walk(sh.events, e => { if (!code && e.type === "BuiltinCommonInstructions::JsCode" && codeOf(e).includes("WHERE") === false && codeOf(e).includes("__necroLure")) code = codeOf(e); });
  if (!code) throw new Error("no lure script in Necromancer_Boss (node tools/fx/necro_decoy.js)");
  const sc = new Scene(load().scenes.find(s => s.name === "Boss_Necromancer"), "Boss_Necromancer");
  const boss = sc.spawn("Necromancer", 1000, 480); boss.vars.get("AIState").setString(state || "Neutral");
  const player = sc.spawn("Player", 300, 617); player.w = 42; player.h = 80;
  const fn = new Function("runtimeScene", "gdjs", code);
  return { sc, boss, player, seen: () => player.vars.get("SeenX").getAsNumber(), run: () => fn(sc, {}) };
}

tests.push(["Necromancer and Decoy: a script first in his sheet writes Player.SeenX (the decoy while he is fooled, else the player); every aiming expression of his reads it, the nova's crowding check stays on the real player; the decoy is spawned against him", () => {
  const bad = [], sh = load().sheets.find(s => s.name === "Necromancer_Boss");
  const first = sh.events.find(e => e.type !== "BuiltinCommonInstructions::Comment");
  if (!first || first.type !== "BuiltinCommonInstructions::JsCode" || !codeOf(first).includes("__necroLure")) bad.push("the lure script should be his sheet's first event");
  let real = 0, seenN = 0, crowd = 0;
  walk(sh.events, e => { if (e.type === "BuiltinCommonInstructions::JsCode") return; const t = JSON.stringify([e.conditions, e.actions]); real += t.split("Player.CenterX()").length - 1; seenN += t.split("Player.Variable(SeenX)").length - 1;
    for (const c of e.conditions || []) if (c.type.value === "Distance" && c.parameters[0] === "Player") crowd++; });
  if (real) bad.push(real + " expression(s) still aim at Player.CenterX()");
  if (seenN < 10) bad.push("his aiming should read Player.Variable(SeenX) (found " + seenN + ")");
  if (!crowd) bad.push("the crowding check (Distance to the Player) should still be there, on the real player");
  const cs = JSON.stringify(load().sheets.find(s => s.name === "Combat_Shared").events);
  if (!cs.includes('\\"Fire_Knight\\", \\"Necromancer\\"]')) bad.push("tools/powers/runtime.js should spawn the decoy against the Necromancer");
  return bad;
}]);

tests.push(["Necromancer and Decoy, simulated: fooled he aims at the afterimage; not while stunned, staggered or in the Rekindle; his melee (a skeleton's cut, the nova) striking it marks it hit and delays his next spell; a bolt does not; his skeletons walk to it", () => {
  const bad = [];
  { const r = lureRun("Neutral"); r.run(); if (r.seen() !== r.player.getCenterXInScene()) bad.push("with no decoy SeenX should be the player");
    r.sc.__decoy = { x: 900, left: 2, hit: false }; r.run(); if (r.seen() !== 900) bad.push("a new decoy should lure him (SeenX " + r.seen() + ")");
    r.sc.__decoy.left = 0; r.run(); if (r.seen() !== r.player.getCenterXInScene()) bad.push("an expired decoy lets go"); }
  { const r = lureRun("Neutral"); r.sc.__decoy = { x: 900, left: 2, hit: false }; r.run(); r.boss.vars.get("AIState").setString("Stunned"); r.run();
    if (r.seen() !== r.player.getCenterXInScene()) bad.push("fooled, then stunned: he should let go of the decoy"); }
  for (const state of ["Stunned", "Stagger", "Rekindle", "Intro"]) { const r = lureRun(state); r.sc.__decoy = { x: 900, left: 2, hit: false }; r.run(); if (r.seen() !== r.player.getCenterXInScene()) bad.push(state + ": he should not be lured"); }
  for (const [melee, expect] of [[true, true], [false, false]]) {
    const r = lureRun("Neutral"); r.sc.__decoy = { x: 900, left: 2, hit: false }; r.run();
    let reset = 0; r.boss.resetTimer = n => { if (n === "ActionTimer") reset++; };
    const h = r.sc.spawn("Necro_Hitbox", 905, 590); h.w = 60; h.h = 80; h.vars.get("IsMelee").setBoolean(melee);
    r.run();
    if (r.sc.__decoy.hit !== expect) bad.push((melee ? "a melee box" : "a bolt") + " on the afterimage should " + (expect ? "" : "not ") + "mark it hit");
    if (expect && !reset) bad.push("struck, he should be confused: his ActionTimer starts over");
    if (expect && r.seen() !== r.player.getCenterXInScene()) bad.push("struck, he aims at the player again");
  }
  { const r = fight({ phase: 1, playerX: 300 }); r.lure = true; r.pv.get("SeenX").setNumber(1150); r.step(60 * 3.2);
    const s = r.standing()[0]; if (!s) bad.push("no skeleton for the decoy check");
    else { const x0 = s.x; r.step(60); if (!(s.x > x0)) bad.push("a skeleton should walk toward the decoy (SeenX), not the player"); } }
  return bad;
}]);

// The powers script of Combat_Shared with the Necromancer's script before it (tools/necro_powers), on stand-ins: one boss at bossX, the player at 400.
function powersRun(slot, over, opts = {}) {
  const sh = load().sheets.find(s => s.name === "Combat_Shared");
  let mine = null, runtime = null;
  walk(sh.events, e => { if (e.type !== "BuiltinCommonInstructions::JsCode") return; const c = codeOf(e);
    if (!mine && c.startsWith("// Generated by tools/necro_powers/build.js")) mine = c; if (!runtime && c.includes("const POWER = {")) runtime = c; });
  if (!mine || !runtime) throw new Error("the Necromancer's powers script or the powers script is missing from Combat_Shared");
  const mk = init => { const m = {}; const v = x => ({ x, getAsNumber() { return Number(this.x) || 0; }, setNumber(y) { this.x = y; }, getAsString() { return String(this.x); }, setString(y) { this.x = y; }, getAsBoolean() { return !!this.x; }, setBoolean(y) { this.x = y; } });
    for (const k in init) m[k] = v(init[k]); return { has: k => k in m, get: k => m[k] || (m[k] = v(0)) }; };
  const G = mk({ LoadoutSlot1: slot, LoadoutSlot2: "", LoadoutSlot3: "" });
  const pv = mk(Object.assign({ MaxHealth: 100, Health: 100, SacrificeHP: 0, SacrificedOwed: 0, Lives: 5, BossX: opts.bossX || 600, BossY: 500, BossVulnerable: 1, AttackDamage: 15,
    RaiseFire: 0, RaiseCost: 0.1, RaiseFloor: 0.2, RaiseTime: 8, RaiseDamageMult: 0.5, WardTime: 8, ControlsLocked: 0, IsDead: 0, IsDeathblow: 0, IsGrabbed: 0, IsPostureBroken: 0, IsDeflecting: 0, IsRolling: 0 }, over));
  const box = (o, w, h) => Object.assign(o, { getAABBLeft() { return this.x - w / 2; }, getAABBRight() { return this.x + w / 2; }, getAABBTop() { return this.y - h; }, getAABBBottom() { return this.y; } });
  const player = box({ x: 400, y: 617, getX() { return this.x - 21; }, getVariables: () => pv, getScaleX: () => 2.2, getCenterXInScene() { return this.x; }, getY: () => 440, getZOrder: () => 8, isFlippedX: () => false, setColor() {}, setAnimationName() {}, setAnimationFrame() {}, pauseAnimation() {}, playAnimation() {} }, 42, 80);
  const boss = { x: opts.bossX || 600, getCenterXInScene() { return this.x; }, getVariables: () => mk({ AIState: "Neutral" }) };
  const created = [], objects = { Player: [player], Necromancer: [boss], Necro_Bolt: [] }, sounds = [];
  const make = name => { const o = { name, x: 0, y: 0, anim: "", frame: 0, deleted: false, flipped: false, setScale() {}, setZOrder() {}, setPosition(x, y) { this.x = x; this.y = y; },
    getAnimationName() { return this.anim; }, setAnimationName(a) { this.anim = a; }, pauseAnimation() {}, setAnimationFrame(f) { this.frame = f; }, flipX(f) { this.flipped = f; }, deleteFromScene() { this.deleted = true; const l = objects[name]; if (l) l.splice(l.indexOf(this), 1); } };
    created.push(o); (objects[name] = objects[name] || []).push(o); return o; };
  let pressed = new Set();
  const gd = { evtTools: { input: { wasKeyJustPressed: (sc, k) => pressed.has(k), isKeyPressed: () => false } } };
  const scene = { getName: () => "Boss_Necromancer", getObjects: n => objects[n] || [], createObject: make, getElapsedTime: () => 1000 / 60,
    getLayer: () => ({ getRenderer: () => ({ getRendererObject: () => ({ addChild() {} }) }) }),
    getGame: () => ({ getVariables: () => G, getGameResolutionHeight: () => 720, getGameResolutionWidth: () => 1280, getSoundManager: () => ({ playSound: f => sounds.push(f) }) }) };
  const a = new Function("runtimeScene", "gdjs", mine), b = new Function("runtimeScene", "gdjs", runtime);
  const fires = [];
  const frame = k => { pressed = new Set(k || []); a(scene, gd); b(scene, gd); pressed = new Set(); if (pv.get("RaiseFire").getAsNumber() === 1) { fires.push(1); pv.get("RaiseFire").setNumber(0); } };
  return { frame, run: n => { for (let i = 0; i < n; i++) frame(); }, n: k => pv.get(k).getAsNumber(), set: (k, v) => pv.get(k).setNumber(v), created, objects, sounds, fires, player, boss, box,
    bolt(x) { const o = box({ x, y: 600, op: 255, setOpacity(v) { this.op = v; }, getVariables: () => this.v || (this.v = mk({ HasHit: false })) }, 30, 30); o.v = mk({ HasHit: false }); o.getVariables = () => o.v; objects.Necro_Bolt.push(o); return o; } };
}

tests.push(["Necromancer powers in the registry: Raise dead (kill) and Spirit ward (spare), both built actives; the global Player_Skeleton (violet eyes) and the Player's variables; Raise dead's hit in Combat_Shared takes HP only", () => {
  const bad = [], { POWERS } = require("../powers/powers.js"), { project, sheets } = load();
  const r = POWERS.find(p => p.id === "raise_dead"), w = POWERS.find(p => p.id === "spirit_ward");
  if (!r || !r.built || r.kind !== "active" || r.source.kill !== "Boss_Necromancer") bad.push("raise_dead: a built active from killing the Necromancer");
  if (!w || !w.built || w.kind !== "active" || w.source.spare !== "Boss_Necromancer") bad.push("spirit_ward: a built active from sparing him");
  const sk = project.objects.find(o => o.name === "Player_Skeleton");
  if (!sk) bad.push("no global Player_Skeleton"); else for (const a of ["Rise", "Walk", "Windup", "Swing", "Crumble"]) { const an = sk.animations.find(x => x.name === a); if (!an || !an.directions[0].sprites.every(s => /_ally_/.test(s.image))) bad.push("Player_Skeleton." + a + " should use the _ally_ frames"); }
  const pl = project.objects.find(o => o.name === "Player");
  for (const v of ["RaiseFire", "RaiseCost", "RaiseFloor", "RaiseTime", "RaiseDamageMult", "WardTime"]) if (!pl.variables.some(x => x.name === v)) bad.push("the Player lacks " + v);
  const cs = sheets.find(s => s.name === "Combat_Shared"); let hit = null;
  walk(cs.events, e => { if (!hit && e.type === "BuiltinCommonInstructions::Standard" && JSON.stringify(e.conditions).includes("RaiseFire") && JSON.stringify(e.actions).includes("\"Health\"")) hit = e; });
  if (!hit) bad.push("no Raise dead hit event in Combat_Shared");
  else { const t = JSON.stringify(hit); if (t.includes("Posture\"")) bad.push("Raise dead must never add posture"); if (!t.includes("IsPostureBroken")) bad.push("Raise dead must not hit a kneeling boss"); }
  return bad;
}]);

tests.push(["Raise dead, simulated: R costs 10% of max HP as sacrificed HP (not under the 20% floor), raises the player's skeleton, which walks to the boss and cuts (RaiseFire) again and again, then falls apart after RaiseTime; 22 s cooldown; a lost life ends it", () => {
  const bad = [];
  let s = powersRun("raise_dead", {}, { bossX: 900 }); s.run(2); s.frame(["r"]);
  if (s.n("SacrificeHP") !== 10) bad.push("it should cost 10 of 100 max HP as sacrificed HP, got " + s.n("SacrificeHP"));
  s.run(2); const sk = s.created.find(o => o.name === "Player_Skeleton");
  if (!sk) return bad.concat(["no Player_Skeleton was raised"]);
  if (!(sk.x > 400 && sk.x < 520)) bad.push("it should rise a step ahead of the player (x " + Math.round(sk.x) + ")");
  s.run(60 * 1); if (s.fires.length) bad.push("no cut before it has risen and walked over");
  s.run(60 * 6.5);
  if (!(Math.abs(sk.x - 900) <= 100)) bad.push("it should have walked to the boss (x " + Math.round(sk.x) + ")");
  if (s.fires.length < 3) bad.push("it should cut the boss again and again (" + s.fires.length + " cuts)");
  s.run(60 * 1.5); if (!sk.deleted) bad.push("after RaiseTime (8 s) it should fall apart and go");
  s.frame(["r"]); if (s.n("SacrificeHP") !== 10) bad.push("the 22 s cooldown: it worked again too soon");
  s.run(60 * 13.5); s.frame(["r"]); if (s.n("SacrificeHP") !== 20) bad.push("it should work again after 22 s");
  s.run(60); s.set("Lives", 4); s.run(50); if (!s.created.filter(o => o.name === "Player_Skeleton").every(o => o.deleted)) bad.push("losing a life must end it");
  s = powersRun("raise_dead", { Health: 25 }); s.run(2); s.frame(["r"]); if (s.n("SacrificeHP") !== 0 || s.created.length) bad.push("refused when it would leave less than 20% of max HP");
  s = powersRun("raise_dead", { BossVulnerable: 0 }, { bossX: 600 }); s.run(2); s.frame(["r"]); s.run(60 * 6); if (s.fires.length) bad.push("no cut lands on a boss that cannot be hurt");
  return bad;
}]);

tests.push(["Spirit ward, simulated: R calls a spirit for WardTime (8 s); it catches the FIRST projectile that would reach the player (HasHit, hidden) and is spent; not while he deflects; free, 18 s cooldown", () => {
  const bad = [];
  let s = powersRun("spirit_ward"); s.run(2); s.frame(["r"]); s.run(10);
  const far = s.bolt(900); s.run(3); if (far.v.get("HasHit").getAsBoolean()) bad.push("a bolt far away must be left alone");
  const b1 = s.bolt(420); s.run(1);
  if (!b1.v.get("HasHit").getAsBoolean() || b1.op !== 0) bad.push("the first bolt reaching him should be caught (HasHit, hidden)");
  s.run(10); const b2 = s.bolt(410); s.run(1); if (b2.v.get("HasHit").getAsBoolean()) bad.push("one catch only: the ward is spent");
  if (s.n("SacrificeHP") !== 0) bad.push("it costs nothing");
  s = powersRun("spirit_ward", { IsDeflecting: 1 }); s.run(2); s.frame(["r"]); s.run(5); const b3 = s.bolt(415); s.run(1); if (b3.v.get("HasHit").getAsBoolean()) bad.push("while he deflects, his deflect answers it");
  s = powersRun("spirit_ward"); s.run(2); s.frame(["r"]); s.run(60 * 8.2); const b4 = s.bolt(415); s.run(1); if (b4.v.get("HasHit").getAsBoolean()) bad.push("after WardTime it is gone");
  s.frame(["r"]); s.run(5); const b5 = s.bolt(415); s.run(1); if (b5.v.get("HasHit").getAsBoolean()) bad.push("the 18 s cooldown: it came back too soon");
  s.run(60 * 10); s.objects.Necro_Bolt.length = 0; s.frame(["r"]); s.run(5); const b6 = s.bolt(415); s.run(1); if (!b6.v.get("HasHit").getAsBoolean()) bad.push("after 18 s it should work again");
  return bad;
}]);

// Pistol parry's clock (tools/fx/necro_strike.js), run in the stand-in scene.
tests.push(["Necromancer and Pistol parry: his sheet says how long until a spell lets go (__strikeIn, from his own release frames); runtime.js reads it; a timed shot (PistolParried) staggers a spell that has not let go, even rain and the nova", () => {
  const bad = [], sh = load().sheets.find(s => s.name === "Necromancer_Boss");
  let code = null; walk(sh.events, e => { if (!code && e.type === "BuiltinCommonInstructions::JsCode" && codeOf(e).includes("__strikeIn")) code = codeOf(e); });
  if (!code) return ["no strike clock in Necromancer_Boss (node tools/fx/necro_strike_install.js)"];
  if (code.includes("__RELEASE__") || code.includes("__TBF__")) bad.push("the installer should fill in the release frames");
  const cs = JSON.stringify(load().sheets.find(s => s.name === "Combat_Shared").events);
  if (!cs.includes('\\"Fire_Knight\\", \\"Necromancer\\"]')) bad.push("tools/powers/runtime.js's strikeIn() should read the Necromancer's clock");
  const run = (state, frame, over) => {
    const sc = new Scene(load().scenes.find(s => s.name === "Boss_Necromancer"), "Boss_Necromancer");
    const boss = sc.spawn("Necromancer", 1000, 480), player = sc.spawn("Player", 300, 617);
    boss.vars.get("AIState").setString(state); boss.vars.get("SpawnN").setNumber((over && over.spawned) || 0); boss.vars.get("Phase").setNumber((over && over.phase) || 1);
    boss.setAnimationName({ Bolt: "Summon", Skulls: "Summon", Fan: "Barrage" }[state] || "Cast"); boss.setAnimationFrame(frame);
    if (over && over.parried) player.vars.get("PistolParried").setNumber(1);
    new Function("runtimeScene", "gdjs", code)(sc, {});
    return { at: boss.__strikeIn, state: boss.vars.get("AIState").getAsString(), word: player.vars.get("PistolParried").getAsNumber(), anim: boss.getAnimationName() };
  };
  const near = (a, b) => Math.abs(a - b) < 1e-6;
  let r = run("Bolt", 8); if (!near(r.at, 3 * 0.07)) bad.push("a bolt 3 frames from release: 0.21 s (got " + r.at + ")");
  r = run("Bolt", 12, { spawned: 1 }); if (r.at !== -1) bad.push("phase 1: the bolt has gone, nothing coming");
  r = run("Bolt", 12, { spawned: 1, phase: 2 }); if (!near(r.at, 2 * 0.07)) bad.push("phase 2: the clock counts to the second bolt");
  r = run("Fan", 2); if (!near(r.at, 4 * 0.075)) bad.push("the fan lets go at Barrage frame 6");
  r = run("Nova", 8); if (r.at !== 0) bad.push("on the release frame: 0");
  r = run("Rain", 9, { spawned: 1 }); if (r.at !== -1) bad.push("the rain has let go: -1");
  r = run("Neutral", 0); if (r.at !== -1) bad.push("drifting: nothing coming");
  r = run("Nova", 5, { parried: true }); if (r.state !== "Stagger" || r.anim !== "Hurt" || r.word !== 0) bad.push("a timed shot staggers the nova before it goes off");
  r = run("Skulls", 3, { parried: true }); if (r.state !== "Stagger") bad.push("a timed shot staggers the skulls");
  r = run("Rain", 9, { spawned: 1, parried: true }); if (r.state !== "Rain" || r.word !== 0) bad.push("a spell already let go is not cut off (the word is still cleared)");
  return bad;
}]);

// The graveyard arena (tools/fx/necro_graveyard_install.js) and the Ascend (tools/fx/necro_ascend.js).
tests.push(["Necromancer arena: the graveyard is laid out in layers (sky, clouds, the hills of graves, the graveyard behind, the floor; no church), open graves to each side and the ritual dais in the middle; the old scattered props are gone; Grave_* take the arena tint and Grave_Glow_* the phase colour; his spells a much darker shade of it; in his Phase colours script and the mercy", () => {
  const bad = [], { scenes, sheets } = load(), sc = scenes.find(s => s.name === "Boss_Necromancer"), names = new Set(sc.instances.map(i => i.name));
  for (const n of ["Grave_Sky", "Grave_Clouds", "Grave_Far", "Grave_Mid", "Grave_Ground", "Grave_Glow_Ground", "Grave_Open", "Grave_Glow_Grave", "Grave_Dais", "Grave_Glow_Dais", "Grave_Glow_Flame", "Grave_Moon"]) if (!names.has(n)) bad.push("no " + n + " in the scene");
  for (const n of ["Grave_Angel", "Grave_Tombstone", "Grave_Lamp", "Grave_Fence", "Grave_Tree", "Grave_Church", "Grave_Glow_Church"]) if (names.has(n) || sc.objects.some(o => o.name === n)) bad.push(n + " (an old prop) is still there");
  const graves = sc.instances.filter(i => i.name === "Grave_Open");
  if (graves.length !== 4) bad.push("four open graves, not " + graves.length);
  const dais = sc.instances.find(i => i.name === "Grave_Dais");
  if (dais && Math.abs(dais.x + dais.width / 2 - 640) > 2) bad.push("the dais should be in the middle (x 640)");
  for (const g of graves) if (dais && g.x + g.width > dais.x && g.x < dais.x + dais.width) bad.push("an open grave overlaps the dais");
  const phase = []; walk(sheets.find(s => s.name === "Necromancer_Boss").events, e => { if (e.type === "BuiltinCommonInstructions::JsCode" && codeOf(e).includes("// Phase colours.")) phase.push(codeOf(e)); });
  if (!/"Grave_Glow_Dais"[^\]]*\]\) for \(const o of runtimeScene\.getObjects\(name\)\) o\.setColor\(fxs\)/.test(phase[0] || "")) bad.push("the Phase colours script should tint the Grave_Glow_* pieces with the phase colour (green, then red)");
  if (!/SIGIL_DARK = 0\.\d+;[^\n]*\nfor \(const o of runtimeScene\.getObjects\("Necro_Sigil"\)\) o\.setColor\(str\(fx\.map\(v => Math\.round\(v \* SIGIL_DARK\)\)\)\)/.test(phase[0] || "")) bad.push("the warning sigils should be tinted much darker than his other spells (SIGIL_DARK)");
  if (/SPELL_P1/.test(phase[0] || "") || !/\["Necro_Pillar", "Necro_Nova"\]\) for \(const o of runtimeScene\.getObjects\(name\)\) o\.setColor\(fxs\)/.test(phase[0] || "")) bad.push("his other spells keep the bright phase colour");
  if (!/"Grave_Far"[^\]]*\]\) for \(const o of runtimeScene\.getObjects\(name\)\) o\.setColor\(arena\)/.test(phase[0] || "")) bad.push("the Phase colours script should tint the new pieces with the arena colour");
  if (!require("fs").readFileSync(require("path").join(__dirname, "..", "mercy", "mercy.js"), "utf8").includes('"Grave_Glow_Dais"')) bad.push("the mercy's farewell should turn the new pieces blue-white too");
  return bad;
}]);
tests.push(["Necromancer skeletons climb out of the open graves: a grave at least 200 px from where he believes the player is (260-420 px if one is), not one a skeleton stands at; the grave flares", () => {
  const bad = [], r = fight({ playerX: 300 }), GR = [170, 380, 900, 1110];
  for (const x of GR) { const g = r.sc.spawn("Grave_Open", x, 650); g.w = 108; g.h = 60; const gl = r.sc.spawn("Grave_Glow_Grave", x, 590); gl.w = 108; gl.h = 144; }
  r.bv.get("SkelMaxP1").setNumber(2); r.step(Math.ceil(60 * (T(r, "SkelFirstDelay") + 0.2)));
  const s1 = r.standing()[0];
  if (!s1) return ["no skeleton rose"];
  const x1 = Math.round((s1.getAABBLeft() + s1.getAABBRight()) / 2);
  if (!GR.includes(x1)) bad.push("it should rise at a grave (rose at x " + x1 + ")");
  if (Math.abs(x1 - 300) < 200) bad.push("not at a grave next to the player");
  if (!r.sc.list("Grave_Glow_Grave").some(g => g.__flare > 0)) bad.push("its grave should flare");
  r.step(Math.ceil(60 * (T(r, "SkelDelayP1") + 0.2)));
  const xs = r.standing().map(o => Math.round((o.getAABBLeft() + o.getAABBRight()) / 2));
  if (xs.length === 2 && xs[0] === xs[1]) bad.push("the second should take another grave");
  return bad;
}]);
function ascendRun(opts = {}) {
  const sh = load().sheets.find(s => s.name === "Necromancer_Boss");
  let code = null; walk(sh.events, e => { if (!code && e.type === "BuiltinCommonInstructions::JsCode" && codeOf(e).includes("o.__asc")) code = codeOf(e); });
  if (!code) throw new Error("no Ascend script in Necromancer_Boss (node tools/fx/necro_ascend_install.js)");
  const sc = new Scene(load().scenes.find(s => s.name === "Boss_Necromancer"), "Boss_Necromancer");
  const boss = sc.spawn("Necromancer", 1000, 480); boss.w = 160; boss.h = 300;
  const bv = boss.vars; bv.get("AIState").setString("Neutral"); bv.get("Phase").setNumber(opts.phase || 1); bv.get("GroundY").setNumber(480); bv.get("Invulnerable").setBoolean(false);
  const player = sc.spawn("Player", 300, 617); player.w = 42; player.h = 80; player.vars.get("Health").setNumber(100); player.vars.get("SeenX").setNumber(300);
  const dais = sc.spawn("Grave_Dais", 454, 570), torch = sc.spawn("Grave_Glow_Flame", 339, 300);
  const keys = new Set(), gd = { evtTools: { input: { isKeyPressed: (s, k) => keys.has(k) } } }, fn = new Function("runtimeScene", "gdjs", code), dt = 1 / 60;
  const r = { sc, boss, bv, player, dais, torch, keys, t: 0, step(n = 1) { for (let i = 0; i < n; i++) { sc.time += dt; r.t += dt;
    for (const b of sc.list("Necro_Bolt")) { const v = b.vars; if (v.get("State").getAsString() === "fly") { b.x += v.get("Vx").getAsNumber() * dt; b.y += v.get("Vy").getAsNumber() * dt; } }   // his sheet flies them
    fn(sc, gd); } }, secs(s) { r.step(Math.ceil(s * 60)); } };
  return r;
}
tests.push(["Necromancer Ascend: Numpad 9 (or AscendFirst seconds in Neutral) and he fades out, comes back on the dais and it rises AscendHeight px with him standing on it; he cannot be hurt but casts rings (from above, any side) and aimed bolts in turn; a deflected bolt flies up to him for BoltReturnDamage and BoltPosture; then he sinks back and carries on", () => {
  const bad = [], r = ascendRun(), N = n => r.bv.get(n).getAsNumber(), S = n => r.bv.get(n).getAsString(), mid = () => (r.boss.getAABBLeft() + r.boss.getAABBRight()) / 2;
  r.keys.add("Numpad9"); r.step(1); r.keys.delete("Numpad9");
  if (S("AIState") !== "Ascend" || !r.bv.get("Invulnerable").getAsBoolean()) bad.push("Numpad 9 should start it (AIState Ascend, Invulnerable)");
  r.secs(N("AscendFade") + N("AscendRise") + 0.05);
  if (Math.abs(mid() - 640) > 1) bad.push("he should be over the dais (x 640), not at " + Math.round(mid()));
  if (Math.abs(r.dais.y - (570 - N("AscendHeight"))) > 8) bad.push("the dais should rise AscendHeight with him (y " + Math.round(r.dais.y) + ")");
  if (Math.abs(r.boss.y - (480 - N("AscendHeight") - 51)) > 10) bad.push("he should stand on the dais's top, AscendHeight + 51 up (y " + Math.round(r.boss.y) + ")");
  if (r.torch.y !== 300) bad.push("a wall torch is not part of the dais");
  r.secs(N("AscendGapP1") * 2 + 0.2);
  const bolts = r.sc.list("Necro_Bolt"), any = bolts.filter(b => b.vars.get("Directional").getAsNumber() === 0), aimed = bolts.filter(b => b.vars.get("Directional").getAsNumber() === 1);
  if (any.length < N("AscendRingP1")) bad.push("a ring of " + N("AscendRingP1") + " bolts (got " + any.length + ")");
  if (!aimed.length) bad.push("an aimed bolt after the ring");
  if (any.some(b => b.vars.get("Vy").getAsNumber() <= 0)) bad.push("the ring fans down over the arena");
  // deflect one: it flies home and lands on him
  const hp = N("Health"), po = N("Posture"), b = aimed[0] || bolts[0];
  b.vars.get("State").setString("back"); r.secs(1.2);
  if (N("Health") !== hp - N("BoltReturnDamage") || N("Posture") !== po + N("BoltPosture")) bad.push("a deflected bolt should reach him up there (HP " + hp + " -> " + N("Health") + ", posture " + po + " -> " + N("Posture") + ")");
  r.secs(N("AscendTimeP1") + N("AscendLand"));
  if (S("AIState") !== "Neutral" || r.bv.get("Invulnerable").getAsBoolean() || Math.abs(r.boss.y - 480) > 1) bad.push("he should land and carry on (state " + S("AIState") + ", y " + Math.round(r.boss.y) + ")");
  if (Math.abs(r.dais.y - 570) > 1) bad.push("the dais should be back on the floor");
  // on his own after AscendFirst seconds in Neutral, not in debug idle
  const q = ascendRun(); q.bv.get("DebugIdle").setNumber(1); q.secs(q.bv.get("AscendFirst").getAsNumber() + 1);
  if (q.bv.get("AIState").getAsString() !== "Neutral") bad.push("not in debug idle");
  q.bv.get("DebugIdle").setNumber(0); q.secs(q.bv.get("AscendFirst").getAsNumber() + 0.1);
  if (q.bv.get("AIState").getAsString() !== "Ascend") bad.push("after AscendFirst seconds in Neutral he should rise on his own");
  return bad;
}]);
tests.push(["Necromancer Ascend, cut short: a posture break (or anything else that takes him out of it) drops him and the dais to the floor at once", () => {
  const bad = [], r = ascendRun(), N = n => r.bv.get(n).getAsNumber();
  r.keys.add("Numpad9"); r.step(1); r.keys.delete("Numpad9");
  r.secs(N("AscendFade") + N("AscendRise") + 1);
  r.bv.get("AIState").setString("Stagger"); r.secs(0.4);
  if (Math.abs(r.boss.y - 480) > 1 || Math.abs(r.dais.y - 570) > 1) bad.push("he and the dais should be back on the floor (y " + Math.round(r.boss.y) + ", dais " + Math.round(r.dais.y) + ")");
  if (r.boss.opacity !== undefined && r.boss.opacity < 255) bad.push("and fully visible");
  return bad;
}]);
function sheetScript(marker) {
  const sh = load().sheets.find(s => s.name === "Necromancer_Boss");
  let code = null; walk(sh.events, e => { if (!code && e.type === "BuiltinCommonInstructions::JsCode" && codeOf(e).includes(marker)) code = codeOf(e); });
  if (!code) throw new Error("no script with " + marker + " in Necromancer_Boss (node tools/fx/necro_ascend_install.js)");
  return new Function("runtimeScene", "gdjs", code);
}
tests.push(["Necromancer winded: every WindedEveryP1 spells he finishes (and always after the Ascend) he stops in Neutral for WindedTimeP1 s: no posture recovery, a sword hit adds WindedPostureBonus; then he carries on; a posture break ends it", () => {
  const bad = [], fn = sheetScript("o.__wind"), mk = () => {
    const sc = new Scene(load().scenes.find(s => s.name === "Boss_Necromancer"), "Boss_Necromancer"), boss = sc.spawn("Necromancer", 1000, 480);
    const keys = new Set(), gd = { evtTools: { input: { isKeyPressed: (s, k) => keys.has(k) } } };
    boss.vars.get("AIState").setString("Neutral");
    return { sc, boss, bv: boss.vars, keys, run(n = 1) { for (let i = 0; i < n; i++) { sc.time += 1 / 60; fn(sc, gd); } } };
  };
  const r = mk(), N = n => r.bv.get(n).getAsNumber(), S = () => r.bv.get("AIState").getAsString();
  for (let k = 0; k < N("WindedEveryP1") - 1; k++) { r.bv.get("AIState").setString("Bolt"); r.run(); r.bv.get("AIState").setString("Neutral"); r.run(); }
  if (S() !== "Neutral") bad.push("not before " + N("WindedEveryP1") + " spells");
  r.bv.get("AIState").setString("Rain"); r.run(); r.bv.get("AIState").setString("Neutral"); r.run(); r.run();
  if (S() !== "Winded") bad.push("winded after " + N("WindedEveryP1") + " spells (state " + S() + ")");
  r.boss.timers = r.boss.timers || {}; r.boss.timers.PostureRegenTimer = -99; r.run();
  if (r.boss.timers.PostureRegenTimer !== r.sc.time) bad.push("his posture should not recover while winded");
  const po = N("Posture"); r.bv.get("JustHitByPlayer").setBoolean(true); r.run(); r.bv.get("JustHitByPlayer").setBoolean(false);
  if (N("Posture") !== po + N("WindedPostureBonus")) bad.push("a sword hit should add WindedPostureBonus (" + po + " -> " + N("Posture") + ")");
  r.run(Math.ceil(60 * N("WindedTimeP1")) + 2);
  if (S() !== "Neutral") bad.push("back to Neutral after WindedTimeP1");
  const q = mk(); q.bv.get("AIState").setString("Ascend"); q.run(); q.bv.get("AIState").setString("Neutral"); q.run(); q.run();
  if (q.bv.get("AIState").getAsString() !== "Winded") bad.push("winded right after the Ascend");
  q.bv.get("AIState").setString("Stagger"); q.run(5);
  if (q.bv.get("AIState").getAsString() !== "Stagger") bad.push("a posture break ends it (and it does not come back)");
  const w = mk(); w.keys.add("NumpadDivide"); w.run();
  if (w.bv.get("AIState").getAsString() !== "Winded") bad.push("Numpad / winds him at once");
  return bad;
}]);
tests.push(["Necromancer crows: the dead trees hold crows, half of each tree's in wave 2; wave 1 sits there from the start, wave 2 is hidden until the Rekindle (BgMix past 0.5), then flies in (appear) and settles (idle)", () => {
  const bad = [], sc0 = load().scenes.find(s => s.name === "Boss_Necromancer"), crows = sc0.instances.filter(i => i.name === "Grave_Crow");
  const wave = i => (i.initialVariables.find(v => v.name === "Wave") || {}).value;
  if (crows.length < 10) bad.push("at least ten perches (" + crows.length + ")");
  for (const side of [c => c.x < 640, c => c.x >= 640]) { const t = crows.filter(side), w2 = t.filter(c => wave(c) === 2).length; if (!t.length || Math.abs(w2 - t.length / 2) > 1) bad.push("each tree: about half its crows in wave 2"); }
  const fn = sheetScript("Grave_Crow"), sc = new Scene(sc0, "Boss_Necromancer"), boss = sc.spawn("Necromancer", 1000, 480);
  const a = sc.spawn("Grave_Crow", 200, 300), b = sc.spawn("Grave_Crow", 1100, 300);
  a.vars.get("Wave").setNumber(1); b.vars.get("Wave").setNumber(2); b.vars.get("Face").setString("left");
  const run = n => { for (let i = 0; i < n; i++) { sc.time += 1 / 60; fn(sc, {}); } };
  run(3);
  if (a.hidden || !b.hidden) bad.push("wave 1 shows, wave 2 waits hidden");
  boss.vars.get("BgMix").setNumber(1); let saw = false;
  for (let i = 0; i < 60 * 4; i++) { run(1); if (b.getAnimationName() === "appear_left") { saw = true; b.hasAnimationEnded = () => true; } }
  if (!saw || b.hidden || b.getAnimationName() !== "idle_left") bad.push("wave 2 should fly in (appear_left), then sit (idle_left): " + b.getAnimationName());
  return bad;
}]);

module.exports = tests;

