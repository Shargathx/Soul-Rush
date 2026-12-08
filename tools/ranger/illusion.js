// The Leaf Ranger's ILLUSION: her own decoys, a phase intermission that happens twice (the user's design, 2026-11-30). tools/ranger/build.js puts this
// text in a script event at the END of the Leaf_Ranger_Boss sheet. These heading comments stay out of the sheet. It is not run by node.
//   FIRST  after her first life, in place of the pose between the phases (her state "Rally"): her and 2 copies on the ground. Phase 2 starts after it.
//   SECOND in phase 2, once, at IllusionHP percent of her HP (from "Neutral", so the perch and Overgrowth never overlap it): her and 3 copies on the
//          ground, and a copy on each branch (which the player can tell are false: she is never up there).
// While it runs her state is "Illusion", which none of her events act in, and she cannot be hurt. A CYCLE: everyone appears in new places, a moment to
// look, they draw together, and shoot. Only HER arrow is real (the sheet's own Ranger_Arrow: it can be deflected); the copies' arrows turn into leaves
// on the way, or the moment they touch the player. Then they all vanish and change places. THE TELLS: only she casts a shadow, and only her bow
// glints as she draws (the user, 2026-12-08). They all shoot her regular shot (Ranger_2_atk, the arrow leaves on frame 8 as in her Shot state).
// The sword is the guess. A COPY hit bursts into leaves and costs the player IllusionWrongDamage HP (that copy is back after the next change). HER: the
// illusion breaks, she takes IllusionPosture posture and kneels for IllusionOpen s like any stun, where each hit bleeds (BloodSprite, as in Combat_Shared) and adds IllusionHitPosture. Never any HP damage to her,
// and never a posture break (no deathblow out of an intermission).
const rangers = runtimeScene.getObjects("Leaf_Ranger"), players = runtimeScene.getObjects("Player");
if (!rangers.length || !players.length) return;
const ranger = rangers[0], player = players[0], rv = ranger.getVariables(), pv = player.getVariables();
const num = n => rv.get(n).getAsNumber(), set = (n, x) => rv.get(n).setNumber(x), state = () => rv.get("AIState").getAsString();
const dt = Math.min(0.05, runtimeScene.getElapsedTime() / 1000);
const st = runtimeScene.__illusion || (runtimeScene.__illusion = { done: {}, run: null, leaves: [], texts: [], gfx: null, shade: null, glint: null });

// Places by the object's X (the perch's own numbers for the branches). Y is GroundCY on the floor; a sprite's feet are FEET px under its Y.
const GROUND = { 1: [230, 640, 1050], 2: [180, 480, 790, 1090] };
const SWAP = 0.45, LOOK = 1.0, DRAW = 0.9, AFTER = 1.2, FEET = 124, RELEASE = 8, FRAMES = 15, GLINT = 0.35, ARROW_GAP = 64, ARROW_DROP = 60;
const rnd = (a, b) => a + Math.random() * (b - a);
const sfx = (file, volume, pitch) => { try { runtimeScene.getGame().getSoundManager().playSound(file, false, volume, pitch || 1); } catch (e) { /* no sound */ } };
const bow = kind => { if (runtimeScene.__lrSfx && runtimeScene.__lrSfx.play) runtimeScene.__lrSfx.play(kind, 1, 0); };
const flip = (o, left) => { if (o.flipX) o.flipX(left); };
const pose = (o, name, frame) => { if (o.getAnimationName && o.getAnimationName() !== name) o.setAnimationName(name); if (o.pauseAnimation) o.pauseAnimation(); o.setAnimationFrame(frame); };
// The box of an object: its collision mask, or failing that (the test's stand-ins) its frame. A frame whose mask is empty gives null.
const box = function (o) {
  if (!o.getHitBoxes) return { l: o.getX(), r: o.getX() + o.getWidth(), t: o.getY(), b: o.getY() + o.getHeight() };
  let l = Infinity, r = -Infinity, t = Infinity, b = -Infinity;
  for (const h of o.getHitBoxes()) for (const v of h.vertices) { l = Math.min(l, v[0]); r = Math.max(r, v[0]); t = Math.min(t, v[1]); b = Math.max(b, v[1]); }
  return l === Infinity ? null : { l: l, r: r, t: t, b: b };
};
const puff = function (x, y) {
  for (let i = 0; i < 22; i++) st.leaves.push({ x: x + rnd(-24, 24), y: y - rnd(5, 110), vx: rnd(-140, 140), vy: rnd(-160, 20), age: 0, life: rnd(0.45, 0.9), size: rnd(3, 6), spin: rnd(0, 6.28) });
};
const layerRoot = () => runtimeScene.getLayer("").getRenderer().getRendererObject();

const dropArrows = function (run) { for (const a of run.arrows) if (a.o) a.o.deleteFromScene(runtimeScene); run.arrows.length = 0; };
const dropCopies = function (run, leaves) {
  for (const a of run.actors) if (!a.real && a.o) { if (leaves && a.shown) puff(a.cx, a.feet); a.o.deleteFromScene(runtimeScene); }
  run.actors = run.actors.filter(a => a.real);
};
// Puts her and the arena back as they were, whatever ended it.
const cleanup = function () {
  const run = st.run; if (!run) return;
  dropArrows(run); dropCopies(run, false);
  ranger.hide(false); ranger.activateBehavior("PlatformerObject", true);
  for (const g of [st.shade, st.glint]) if (g && g.destroy) g.destroy();
  st.shade = null; st.glint = null; st.run = null;
};

const begin = function (round) {
  st.done[round] = true;
  for (const n of ["Ranger_Hitbox", "Ranger_Mark"]) for (const o of runtimeScene.getObjects(n)) o.deleteFromScene(runtimeScene);
  rv.get("AIState").setString("Illusion"); rv.get("Invulnerable").setBoolean(true); set("Step", 0);
  ranger.setColor("255;255;255"); ranger.activateBehavior("PlatformerObject", false);
  const run = st.run = { round: round, stage: "swap", t: 0, actors: [{ o: ranger, real: true, shown: true, cx: ranger.getCenterXInScene(), feet: ranger.getY() + FEET }], arrows: [], shot: false };
  const copies = round === 1 ? 2 : 3 + 2;
  for (let i = 0; i < copies; i++) {
    const o = runtimeScene.createObject("Ranger_Copy"); if (!o) continue;
    o.setScale(ranger.getScaleX()); if (o.setZOrder) o.setZOrder(ranger.getZOrder());
    o.hide(true);
    run.actors.push({ o: o, real: false, branch: round === 2 && i >= 3 ? (i === 3 ? "PerchLeftX" : "PerchRightX") : "" });
  }
  vanish();
};
// Everyone goes up in leaves.
const vanish = function () {
  const run = st.run;
  for (const a of run.actors) { if (a.shown) puff(a.cx, a.feet); a.shown = false; a.o.hide(true); }
  run.stage = "swap"; run.t = 0; run.shot = false;
  sfx("assets/Sfx/dashswoosh.mp3", 45, 1.35);
};
// New places for all: she takes one of the ground places at random.
const place = function () {
  const run = st.run, spots = GROUND[run.round].slice();
  for (let i = spots.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const s = spots[i]; spots[i] = spots[j]; spots[j] = s; }
  for (const a of run.actors) {
    const x = a.branch ? num(a.branch) : spots.pop() + rnd(-30, 30);
    const y = a.branch ? num("PerchFeetY") - FEET : num("GroundCY");
    a.o.hide(false); a.o.setX(x); a.o.setY(y); a.shown = true;
    a.cx = a.o.getCenterXInScene(); a.feet = y + FEET;
    pose(a.o, "Ranger_idle", 0);
    puff(a.cx, a.feet);
  }
};
const faceAll = function () {
  const px = player.getCenterXInScene();
  for (const a of st.run.actors) { a.facing = px >= a.cx ? 1 : -1; flip(a.o, a.facing < 0); if (a.real) set("Facing", a.facing); }
};
// The shot: hers is the sheet's own arrow (its "Create an arrow at the bow" event); each copy's is a picture that breaks into leaves on the way.
const shoot = function () {
  const run = st.run;
  for (const a of run.actors) {
    if (!a.shown) continue;
    if (a.real) { rv.get("Kind").setString("normal"); set("SpawnArrow", 1); continue; }
    const o = runtimeScene.createObject(a.branch ? "Ranger_Copy_Diag" : "Ranger_Copy_Arrow"); if (!o) continue;
    const x = a.cx + a.facing * ARROW_GAP, y = a.o.getY() + ARROW_DROP;
    let vx = a.facing * num("ShotSpeed"), vy = 0, far = rnd(170, 340);
    o.setScale(2); o.setAnimationName(a.facing > 0 ? "FlyR" : "FlyL");
    if (a.branch) {                                               // From a branch it comes down at the player (the sheet's diagonal art points 45 / 135 degrees).
      const dx = player.getCenterXInScene() - x, dy = player.getCenterYInScene() - y, d = Math.max(1, Math.hypot(dx, dy));
      vx = dx / d * num("PerchArrowSpeed"); vy = dy / d * num("PerchArrowSpeed"); far = d * rnd(0.4, 0.6);
      o.setAngle(Math.atan2(vy, vx) * 180 / Math.PI - (a.facing > 0 ? 45 : 135));
    }
    o.setX(x); o.setY(y);
    run.arrows.push({ o: o, x: x, y: y, vx: vx, vy: vy, left: far });
  }
  bow("bow");
};

// Blood on a hit to her, as Combat_Shared makes it for any hit (its "Blood" events: one of the nine BloodSprite splashes at her BloodPoint, 1 to 1.4
// in size, thrown away from the player; Combat_Shared removes it when it ends). Its own hit event skips her here: she is invulnerable while this runs.
const blood = function () {
  try {
    const o = runtimeScene.createObject("BloodSprite"); if (!o) return;
    const left = player.getCenterXInScene() < ranger.getCenterXInScene(), s = 1 + Math.random() * 0.4;
    if (o.setLayer) o.setLayer("Background");
    const bg = runtimeScene.getLayer("Background"); if (bg.getDefaultZOrder) o.setZOrder(bg.getDefaultZOrder());   // as the Create action does: z 0 put it behind the whole forest
    o.setX(ranger.getPointX("BloodPoint") + (left ? -10 : 10)); o.setY(ranger.getPointY("BloodPoint"));
    if (o.setAnimation) o.setAnimation(Math.floor(Math.random() * 9));
    o.setScale(s); if (o.flipX) o.flipX(!left);
  } catch (e) { /* no blood object */ }
};
// The player's swing against a body: her mask or a copy's.
const struck = function () {
  if (!pv.get("IsAttacking").getAsBoolean() || pv.get("HasHitThisSwing").getAsBoolean()) return null;
  const swings = runtimeScene.getObjects("Player_Hitbox").map(box).filter(b => b);
  const touches = a => { const q = box(a.o); return !!q && swings.some(s => s.l < q.r && s.r > q.l && s.t < q.b && s.b > q.t); };
  const shown = st.run.actors.filter(a => a.shown);
  return shown.find(a => a.real && touches(a)) || shown.find(a => !a.real && touches(a)) || null;
};
const addPosture = n => { set("Posture", Math.min(num("MaxPosture") - 1, num("Posture") + n)); ranger.resetTimer("PostureRegenTimer"); };
const hitFeel = function () {
  pv.get("HasHitThisSwing").setBoolean(true);
  pv.get("HitStopLeft").setNumber(Math.max(pv.get("HitStopLeft").getAsNumber(), pv.get("HitStopHit").getAsNumber()));
  sfx("assets/Sfx/hits/hit_" + (1 + Math.floor(Math.random() * 5)) + ".mp3", 70);
};
const say = function (text, x, y, color) {
  if (typeof PIXI === "undefined" || !PIXI.Text) return;
  try {
    const t = new PIXI.Text(text, { fontFamily: "Georgia, serif", fontSize: 30, fill: color, stroke: 0x101010, strokeThickness: 5 });
    if (t.anchor) t.anchor.set(0.5); t.x = x; t.y = y; t.zIndex = 1000004; layerRoot().addChild(t); st.texts.push({ t: t, age: 0, y: y });
  } catch (e) { /* no text */ }
};
const wrong = function (a) {
  pv.get("HasHitThisSwing").setBoolean(true);
  a.shown = false; a.o.hide(true); puff(a.cx, a.feet);
  sfx("assets/Sfx/dashswoosh.mp3", 60, 0.8);
  if (pv.get("IsDead").getAsBoolean() || pv.get("RespawnIframe").getAsBoolean()) return;
  pv.get("Health").setNumber(pv.get("Health").getAsNumber() - num("IllusionWrongDamage"));
  say("-" + num("IllusionWrongDamage"), player.getCenterXInScene(), player.getY() - 10, 0xff6a5a);
};
const found = function () {
  const run = st.run;
  hitFeel(); blood(); dropArrows(run); dropCopies(run, true);
  addPosture(num("IllusionPosture"));
  ranger.setAnimationName("Ranger_kneel"); ranger.setAnimationFrame(0); if (ranger.playAnimation) ranger.playAnimation();   // down in the kneel, like any stun
  say("Found!", ranger.getCenterXInScene(), ranger.getY() - 20, 0xb9ee8a);
  run.stage = "open"; run.t = 0;
};
// Back to the fight. After the first, the sheet's own "Between phases" event starts phase 2 from "Rally".
const finish = function () {
  const round = st.run.round;
  cleanup();
  pose(ranger, "Ranger_idle", 0); if (ranger.playAnimation) ranger.playAnimation();
  set("StateT", 0);
  for (const t of ["ActionTimer", "EscapeTimer", "PostureRegenTimer"]) ranger.resetTimer(t);
  if (round === 1 && num("Phase") === 1) rv.get("AIState").setString("Rally");
  else { rv.get("AIState").setString("Neutral"); rv.get("Invulnerable").setBoolean(false); }
};

// Anything else taking over (her death, the mercy key) or the player's death ends it at once.
if (st.run && pv.get("IsDead").getAsBoolean()) { cleanup(); rv.get("AIState").setString("Neutral"); rv.get("Invulnerable").setBoolean(false); }
if (st.run && state() !== "Illusion") cleanup();

if (!st.run && !pv.get("IsDead").getAsBoolean() && num("Lives") > 0) {
  const asked = num("IllusionNow") === 1;                         // The debug key: the one that belongs to the phase she is in.
  if (asked) set("IllusionNow", 0);
  if (asked && ["Neutral", "Inactive", "Rally"].indexOf(state()) >= 0) begin(num("Phase") === 1 ? 1 : 2);
  else if (state() === "Rally" && num("Phase") === 1 && !st.done[1]) begin(1);
  else if (state() === "Neutral" && num("Phase") === 2 && !st.done[2] && num("Health") > 0 && num("Health") <= num("MaxHealth") * num("IllusionHP") / 100 && !rv.get("IsPostureBroken").getAsBoolean()) begin(2);
}

if (st.run) {
  const run = st.run;
  run.t += dt;
  rv.get("Invulnerable").setBoolean(true);
  ranger.resetTimer("PostureRegenTimer");                          // Her posture holds still while it lasts.
  if (run.stage === "open") {
    // Kneeling like any stun: each hit bleeds and adds posture; the kneel plays on, with no flinch.
    if (struck()) { hitFeel(); blood(); addPosture(num("IllusionHitPosture")); }
    if (run.t >= num("IllusionOpen")) finish();
  } else if (run.stage === "swap") {
    if (run.t >= SWAP) { place(); faceAll(); run.stage = "look"; run.t = 0; }
  } else {
    if (run.stage === "look") {
      faceAll();
      for (const a of run.actors) if (a.shown) pose(a.o, "Ranger_idle", Math.floor(run.t / 0.1) % 12);
      if (run.t >= LOOK) { run.stage = "draw"; run.t = 0; bow("draw"); }
    } else if (run.stage === "draw") {
      if (run.t < DRAW * 0.6) faceAll();                           // The aim locks before the release.
      for (const a of run.actors) if (a.shown) pose(a.o, "Ranger_2_atk", Math.min(RELEASE, Math.floor(run.t / DRAW * (RELEASE + 1))));
      if (run.t >= DRAW) { shoot(); run.stage = "after"; run.t = 0; }
    } else {
      for (const a of run.actors) if (a.shown) pose(a.o, "Ranger_2_atk", Math.min(FRAMES - 1, RELEASE + Math.floor(run.t / 0.07)));
    }
    const hit = struck();
    if (hit) { if (hit.real) found(); else wrong(hit); }
    if (st.run && st.run.stage === "after" && st.run.t >= AFTER) vanish();
  }
}

// The copies' arrows fly on and break into leaves: after their distance, or as they reach the player (they never hurt).
const pb = box(player);
if (st.run) for (let i = st.run.arrows.length - 1; i >= 0; i--) {
  const a = st.run.arrows[i], mx = a.vx * dt, my = a.vy * dt;
  a.x += mx; a.y += my; a.left -= Math.hypot(mx, my); a.o.setX(a.x); a.o.setY(a.y);
  const q = box(a.o), touch = !!pb && !!q && q.l < pb.r && q.r > pb.l && q.t < pb.b && q.b > pb.t;
  if (a.left <= 0 || touch) { puff(a.x, a.y + 40); a.o.deleteFromScene(runtimeScene); st.run.arrows.splice(i, 1); }
}
// THE CLUE: her shadow, and only hers.
if (st.run && typeof PIXI !== "undefined" && PIXI.Graphics) {
  if (!st.shade) { try { st.shade = new PIXI.Graphics(); layerRoot().addChild(st.shade); } catch (e) { st.shade = null; } }
  if (st.shade && st.shade.clear) {
    st.shade.clear();
    if (!ranger.isHidden()) {
      const x = ranger.getCenterXInScene(), y = ranger.getY() + FEET;
      st.shade.zIndex = (ranger.getZOrder ? ranger.getZOrder() : 0) - 0.5;
      for (const [w, h, alpha] of [[46, 9, 0.28], [32, 6, 0.34]]) { st.shade.beginFill(0x000000, alpha); st.shade.drawPolygon(Array.from({ length: 20 }, (v, k) => [x + Math.cos(k / 20 * 6.2832) * w, y + Math.sin(k / 20 * 6.2832) * h]).flat()); st.shade.endFill(); }
    }
  }
}
// THE TELL: her bow glints as she draws (from GLINT s before the draw to the release), at the spot her arrow leaves from (the sheet's
// CenterX + Facing * 64, Y + 60). The copies' bows never do.
if (st.run && typeof PIXI !== "undefined" && PIXI.Graphics) {
  if (!st.glint) { try { st.glint = new PIXI.Graphics(); st.glint.zIndex = 1000003; layerRoot().addChild(st.glint); } catch (e) { st.glint = null; } }
  if (st.glint && st.glint.clear) {
    st.glint.clear();
    const run = st.run;
    if (!ranger.isHidden() && (run.stage === "draw" || (run.stage === "look" && run.t >= LOOK - GLINT))) {
      const k = run.stage === "draw" ? run.t / DRAW : 0, pulse = 0.75 + 0.25 * Math.sin(run.t * 22);   // it grows to the release
      const x = ranger.getCenterXInScene() + num("Facing") * 64, y = ranger.getY() + 60, r = (12 + 20 * k) * pulse, w = r * 0.22;
      st.glint.beginFill(0xd8ffa0, 0.35 * pulse); st.glint.drawCircle(x, y, r * 0.6); st.glint.endFill();
      st.glint.beginFill(0xffffff, 0.95); st.glint.drawPolygon([x, y - r, x + w, y - w, x + r, y, x + w, y + w, x, y + r, x - w, y + w, x - r, y, x - w, y - w]); st.glint.endFill();
    }
  }
}
// Leaves and floating words (they outlive the illusion).
if (st.leaves.length && !st.gfx && typeof PIXI !== "undefined" && PIXI.Graphics) { try { st.gfx = new PIXI.Graphics(); st.gfx.zIndex = 1000002; layerRoot().addChild(st.gfx); } catch (e) { st.gfx = null; } }
if (st.gfx && st.gfx.clear) st.gfx.clear();
for (let i = st.leaves.length - 1; i >= 0; i--) {
  const l = st.leaves[i]; l.age += dt;
  if (l.age >= l.life) { st.leaves.splice(i, 1); continue; }
  l.vy += 220 * dt; l.vx *= Math.pow(0.15, dt); l.x += (l.vx + Math.sin(l.age * 9 + l.spin) * 30) * dt; l.y += l.vy * dt;
  if (st.gfx && st.gfx.beginFill) { const a = l.spin + l.age * 7, cx = Math.cos(a) * l.size, cy = Math.sin(a) * l.size * 0.6; st.gfx.beginFill(i % 3 ? 0x6fd16a : 0xb9ee8a, 1 - l.age / l.life); st.gfx.drawPolygon([l.x - cx, l.y - cy, l.x - cy * 0.5, l.y + cx * 0.3, l.x + cx, l.y + cy, l.x + cy * 0.5, l.y - cx * 0.3]); st.gfx.endFill(); }
}
for (let i = st.texts.length - 1; i >= 0; i--) {
  const w = st.texts[i]; w.age += dt; w.t.y = w.y - 34 * w.age; w.t.alpha = Math.max(0, Math.min(1, (1 - w.age) / 0.4));
  if (w.age >= 1) { if (w.t.destroy) w.t.destroy(); st.texts.splice(i, 1); }
}
