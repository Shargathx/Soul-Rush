// Runtime for the spared bosses in the hall (hub.js: SPARED). tools/hub/build.js puts this text in a script event of HUB_Area, after a line that
// defines CFG (HUB.spared, with each move's length worked out from the fight sheet). It is not run by node.
// A boss shown mercy (progress.beaten.<scene>_Spared, from the hub gates script) stands by its gate and practises: it idles a while, then walks
// somewhere within its range, goes through one of its moves (never the same one twice in a row), or idles on. Scenery only: no hitboxes, it
// ignores the player. The Leaf Ranger's bow shot looses an arrow that flies off and fades. Start over (the save wiped) sends them away again.
const progress = (runtimeScene.__hubGates || {}).progress;
const time = runtimeScene.getTimeManager ? runtimeScene.getTimeManager() : null;
const dt = Math.min(0.05, time ? time.getElapsedTime() / 1000 / Math.max(0.0001, time.getTimeScale()) : 1 / 60);
const st = runtimeScene.__hubSpared || (runtimeScene.__hubSpared = { bosses: {}, arrows: [] });
const rnd = (a, b) => a + Math.random() * (b - a);
const choose = list => { let r = Math.random() * list.reduce((n, c) => n + c[1], 0); for (const c of list) { r -= c[1]; if (r < 0) return c[0]; } return list[list.length - 1][0]; };

// Put the BODY (not the frame) at bx, whichever way the sprite faces (flipping mirrors the frame about its centre).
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
function idle(b) { b.doing = "idle"; b.left = rnd(CFG.idle[0], CFG.idle[1]); play(b, b.cfg.idle); }
function next(b) {
  const S = b.cfg, what = choose([["walk", S.walk && S.range > 0 ? CFG.walkW : 0], ["move", CFG.moveW], ["idle", CFG.idleW]]);
  if (what === "walk") {
    // 60 px to the far end of the range, turning back if that would leave it.
    let dir = Math.random() < 0.5 ? -1 : 1, far = rnd(60, S.range * 2);
    if (Math.abs(b.x + dir * far - S.home) > S.range) dir = -dir;
    b.to = Math.max(S.home - S.range, Math.min(S.home + S.range, b.x + dir * far));
    b.face = b.to >= b.x ? 1 : -1; b.doing = "walk"; play(b, S.walk); place(b);
    return;
  }
  if (what === "move") {
    const pool = S.moves.filter(m => m !== b.last), m = pool[Math.floor(Math.random() * pool.length)] || S.moves[0];
    if (Math.random() < 0.35) b.face = -b.face;   // now and then it turns to practise the other way
    b.doing = "move"; b.last = m; b.left = CFG.lengths[S.id][m]; b.shot = false; play(b, m); place(b);
    return;
  }
  idle(b);
}
function loose(b) {
  const A = CFG.arrow, o = runtimeScene.createObject("Hub_Spared_Arrow"); if (!o) return;
  o.setAnimationName(b.face > 0 ? "FlyR" : "FlyL"); o.setScale(A.scale); o.setLayer("Background"); o.setZOrder(CFG.z + 1);
  o.setPosition(b.x + b.face * A.dx, CFG.floor - A.up);
  st.arrows.push({ o, vx: b.face * A.speed, t: 0 });
}

for (const S of CFG.bosses) {
  const spared = !!(progress && progress.beaten && progress.beaten[S.scene + "_Spared"]);
  let b = st.bosses[S.id];
  if (!spared) { if (b) { b.o.deleteFromScene(runtimeScene); delete st.bosses[S.id]; } continue; }
  if (!b) {
    const o = runtimeScene.createObject("Hub_Spared_" + S.id); if (!o) continue;
    o.setScale(S.scale); o.setLayer("Background"); o.setZOrder(CFG.z);
    b = st.bosses[S.id] = { cfg: S, o, x: S.home + (S.range ? rnd(-S.range, S.range) * 0.5 : 0), face: Math.random() < 0.5 ? -1 : 1, last: null };
    idle(b); place(b);
  }
  if (b.doing === "walk") {
    const step = S.speed * dt;
    if (Math.abs(b.to - b.x) <= step) { b.x = b.to; place(b); idle(b); } else { b.x += b.face * step; place(b); }
    continue;
  }
  if (b.doing === "move" && S.shot && b.anim === S.shot.anim && !b.shot && b.o.getAnimationFrame() >= S.shot.frame) { b.shot = true; loose(b); }
  b.left -= dt;
  if (b.left <= 0) { if (b.doing === "move") idle(b); else next(b); }
}
for (let i = st.arrows.length - 1; i >= 0; i--) {
  const a = st.arrows[i], A = CFG.arrow;
  a.t += dt; a.o.setX(a.o.getX() + a.vx * dt);
  a.o.setOpacity(255 * Math.max(0, Math.min(1, (A.life - a.t) / A.fade)));
  if (a.t >= A.life) { a.o.deleteFromScene(runtimeScene); st.arrows.splice(i, 1); }
}
