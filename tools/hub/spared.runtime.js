// Runtime for the spared bosses in the hall (hub.js: SPARED). tools/hub/build.js puts this text in a script event of HUB_Area, after a line that
// defines CFG (HUB.spared, with each animation's length worked out from the fight sheet). It is not run by node.
// A boss shown mercy (progress.beaten.<scene>_Spared, from the hub gates script) stands by its gate. Most of the time it idles or walks about
// within its range; now and then (rarely: CFG weights) it goes through one of its moves, never the same one twice in a row.
// A boss with a drill (the Leaf Ranger) runs that loop instead, over and over: shoot at the practice target (the arrow sticks in it), walk over,
// stab the target with an empty hand and pull the arrow out, walk back, shoot again.
// Scenery only: no hitboxes, they ignore the player. Start over (the save wiped) sends them away again.
const progress = (runtimeScene.__hubGates || {}).progress;
const time = runtimeScene.getTimeManager ? runtimeScene.getTimeManager() : null;
const dt = Math.min(0.05, time ? time.getElapsedTime() / 1000 / Math.max(0.0001, time.getTimeScale()) : 1 / 60);
const st = runtimeScene.__hubSpared || (runtimeScene.__hubSpared = { bosses: {} });
const rnd = (a, b) => a + Math.random() * (b - a);
const choose = list => { let r = Math.random() * list.reduce((n, c) => n + c[1], 0); for (const c of list) { r -= c[1]; if (r < 0) return c[0]; } return list[list.length - 1][0]; };
const A = CFG.arrow;

// Put the BODY (not the frame) at b.x, whichever way the sprite faces (flipping mirrors the frame about its centre).
function place(b) {
  const S = b.cfg, o = b.o, sgn = b.face === S.native ? 1 : -1;
  o.flipX(sgn < 0);
  o.setX(b.x);
  if (o.getCenterXInScene) o.setX(o.getX() + b.x - (o.getCenterXInScene() + sgn * (S.cc - S.W / 2) * S.scale));
  o.setY(CFG.floor - S.up);
}
function play(b, anim) {
  b.o.setAnimationName(anim); b.o.setAnimationFrame(0); if (b.o.resumeAnimation) b.o.resumeAnimation();
  b.anim = anim;
}
// What it does next: doing = "idle" | "walk" | "move", for `left` seconds (a walk ends where it is going); then(b) runs after.
function idle(b, t, then) { b.doing = "idle"; b.left = t === undefined ? rnd(CFG.idle[0], CFG.idle[1]) : t; b.then = then || null; play(b, b.cfg.idle); place(b); }
function walk(b, to, then) { b.to = to; b.face = to >= b.x ? 1 : -1; b.doing = "walk"; b.then = then || null; play(b, b.cfg.walk); place(b); }
function move(b, anim, then) { b.doing = "move"; b.left = CFG.lengths[b.cfg.id][anim]; b.then = then || null; b.shot = false; play(b, anim); place(b); }

// ---- Free practice (everyone but the Ranger): mostly idling and walking, a move now and then. ----
function next(b) {
  const S = b.cfg, what = choose([["walk", S.walk && S.range > 0 ? CFG.walkW : 0], ["move", CFG.moveW], ["idle", CFG.idleW]]);
  if (what === "walk") {
    // 60 px to the far end of the range, turning back if that would leave it.
    let dir = Math.random() < 0.5 ? -1 : 1, far = rnd(60, S.range * 2);
    if (Math.abs(b.x + dir * far - S.home) > S.range) dir = -dir;
    walk(b, Math.max(S.home - S.range, Math.min(S.home + S.range, b.x + dir * far)));
  } else if (what === "move") {
    const pool = S.moves.filter(m => m !== b.last), m = pool[Math.floor(Math.random() * pool.length)] || S.moves[0];
    if (Math.random() < 0.35) b.face = -b.face;   // now and then it turns to practise the other way
    b.last = m; move(b, m);
  } else idle(b);
}

// ---- The drill (the Leaf Ranger): shoot, walk over, stab, pull the arrow out, walk back. ----
function faceTarget(b) { b.face = b.cfg.drill.target >= b.x ? 1 : -1; }
function drillShoot(b) { faceTarget(b); move(b, b.cfg.drill.shoot, b2 => idle(b2, rnd(b2.cfg.drill.watch[0], b2.cfg.drill.watch[1]), drillGo)); }
function drillGo(b) { walk(b, b.cfg.drill.stabAt, b2 => { faceTarget(b2); move(b2, b2.cfg.drill.stab, drillPull); }); }
function drillPull(b) {
  for (const a of b.arrows) a.o.deleteFromScene(runtimeScene);
  b.arrows = [];
  idle(b, 0.5, b2 => walk(b2, b2.cfg.drill.shootAt, b3 => { faceTarget(b3); idle(b3, rnd(b3.cfg.drill.aim[0], b3.cfg.drill.aim[1]), drillShoot); }));
}
function loose(b) {
  const D = b.cfg.drill, o = runtimeScene.createObject("Hub_Spared_Arrow"); if (!o) return;
  o.setAnimationName(b.face > 0 ? "FlyR" : "FlyL"); o.setScale(A.scale); o.setLayer("Background"); o.setZOrder(CFG.z + 2);
  // The arrow's origin is its tip. It flies at the target's centre height (a little off now and then) and sticks where the tip meets the centre.
  o.setPosition(b.x + b.face * A.dx, CFG.floor - A.up + Math.round(rnd(-A.spread, A.spread)));
  b.arrows.push({ o, vx: b.face * A.speed, stop: D.target + Math.round(rnd(-A.spread, A.spread)), stuck: false });
}

for (const S of CFG.bosses) {
  const spared = !!(progress && progress.beaten && progress.beaten[S.scene + "_Spared"]);
  let b = st.bosses[S.id];
  if (!spared) {
    if (b) { b.o.deleteFromScene(runtimeScene); if (b.target) b.target.deleteFromScene(runtimeScene); for (const a of b.arrows) a.o.deleteFromScene(runtimeScene); delete st.bosses[S.id]; }
    continue;
  }
  if (!b) {
    const o = runtimeScene.createObject("Hub_Spared_" + S.id); if (!o) continue;
    o.setScale(S.scale); o.setLayer("Background"); o.setZOrder(CFG.z);
    b = st.bosses[S.id] = { cfg: S, o, x: S.home + (S.range ? rnd(-S.range, S.range) * 0.5 : 0), face: Math.random() < 0.5 ? -1 : 1, last: null, arrows: [], target: null };
    if (S.drill) {
      const t = runtimeScene.createObject("Hub_Spared_Target");
      if (t) { t.setScale(CFG.target.scale); t.setLayer("Background"); t.setZOrder(CFG.z - 1); t.setPosition(S.drill.target, CFG.floor); b.target = t; }
      b.x = S.drill.shootAt; faceTarget(b); idle(b, 1, drillShoot);
    } else idle(b);
  }
  // The arrows: in flight until the tip reaches the target, then stuck there until he pulls them out.
  for (const a of b.arrows) {
    if (a.stuck) continue;
    const x = a.o.getX() + a.vx * dt;
    if ((a.vx > 0 && x >= a.stop) || (a.vx < 0 && x <= a.stop)) { a.o.setX(a.stop); a.stuck = true; } else a.o.setX(x);
  }
  if (b.doing === "walk") {
    const step = S.speed * dt;
    if (Math.abs(b.to - b.x) <= step) { b.x = b.to; place(b); const then = b.then; if (then) then(b); else idle(b); }
    else { b.x += b.face * step; place(b); }
    continue;
  }
  if (b.doing === "move" && S.drill && b.anim === S.drill.shoot && !b.shot && b.o.getAnimationFrame() >= S.drill.release) { b.shot = true; loose(b); }
  b.left -= dt;
  if (b.left <= 0) { const then = b.then; if (then) then(b); else if (b.doing === "move") idle(b); else next(b); }
}
