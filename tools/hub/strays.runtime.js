// Runtime for the hub's other cats (hub.js: STRAYS). tools/hub/build.js puts this text in a script event of HUB_Area, after a line that defines CFG
// (HUB.strays). It is not run by node. Only the hub has them; they are scenery: no hitboxes, nothing to press, and they ignore the player.
// Every time the hub loads, each cat's coat is drawn from the six without a repeat:
//   - "gate" cats stay by the cat tree, on spots drawn from CFG.gate.spots; each does what its spot has room for.
//   - 1 or 2 "roam" cats start somewhere on the hall's floor and wander it.
// A cat is standing, sitting or lying. It moves between these through the frames of "laying" (0 stands, SIT sits, the last lies), forwards to
// settle and backwards to get up, so it never jumps from one pose to another. Its frames are stepped here by hand.
const A = CFG.anims, SIT = 4, DOWN = A.laying.frames - 1;
const time = runtimeScene.getTimeManager ? runtimeScene.getTimeManager() : null;
const dt = Math.min(0.05, time ? time.getElapsedTime() / 1000 / Math.max(0.0001, time.getTimeScale()) : runtimeScene.getElapsedTime() / 1000);
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = list => list[Math.floor(Math.random() * list.length)];
const shuffle = list => { const l = list.slice(); for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = l[i]; l[i] = l[j]; l[j] = t; } return l; };
// A choice by weight: [[value, weight], ...].
const choose = list => { let r = Math.random() * list.reduce((n, c) => n + c[1], 0); for (const c of list) { r -= c[1]; if (r < 0) return c[0]; } return list[list.length - 1][0]; };

// ---- What a cat can be doing. Each has the pose it needs ("stand", "sit", "lie"), how often it is chosen and how long it lasts (s). ----
const DO = {
  idle: { pose: "stand", anim: "idle", w: 3, t: [2.5, 6] },
  walk: { pose: "stand", anim: "walk", w: 7, move: "walk" },
  run: { pose: "stand", anim: "run", w: 1, move: "run" },
  stretch: { pose: "stand", anim: "stretch", w: 1, once: true },
  meow: { pose: "stand", anim: "meow", w: 1, once: true, meow: true },
  sit: { pose: "sit", anim: "sit", w: 3, t: [4, 9] },
  lickSit: { pose: "sit", anim: "lick_sit", w: 3, t: [3, 6] },
  itch: { pose: "sit", anim: "itch", w: 1, t: [1.2, 2.4] },
  loaf: { pose: "lie", anim: "loaf", w: 3, t: [8, 18] },
  sleep: { pose: "lie", anim: "flat", w: 3, t: [14, 35], flat: true },
  lickLie: { pose: "lie", anim: "lick_lie", w: 2, t: [3, 7] }
};
const AT = { stand: 0, sit: SIT, lie: DOWN };

function show(c, anim, frame) {
  if (c.anim !== anim) { c.o.setAnimationName(anim); if (c.o.pauseAnimation) c.o.pauseAnimation(); c.anim = anim; }
  c.frame = Math.max(0, Math.min(A[anim].frames - 1, frame | 0));
  c.o.setAnimationFrame(c.frame);
}
// What this cat may do: a gate cat keeps to its spot (no walking, no stretching or flat sleep where there is no room).
function allowed(c, name) {
  const d = DO[name];
  if (c.kind === "roam") return true;
  if (d.move) return false;
  if (!c.spot.poses.includes(d.pose)) return false;
  return !(c.spot.narrow && (d.flat || name === "stretch"));
}
function begin(c, name) {
  const d = DO[name];
  c.doing = name; c.t = 0; c.left = d.once ? A[d.anim].frames * A[d.anim].time : d.t ? rnd(d.t[0], d.t[1]) : 0;
  if (d.move) {
    // Somewhere else on the floor: 120 to 520 px off, turning round if that would leave the range.
    const lo = CFG.roam.range[0], hi = CFG.roam.range[1], far = rnd(120, 520);
    let dir = Math.random() < 0.5 ? -1 : 1;
    if (c.x + dir * far < lo || c.x + dir * far > hi) dir = -dir;
    c.to = Math.max(lo, Math.min(hi, c.x + dir * far));
    c.face = c.to >= c.x ? 1 : -1;
  }
  if (d.meow) meow(c);
}
// The next thing to do: mostly more of the same pose, now and then a change of pose.
function next(c) {
  const pose = c.pose, was = c.doing;
  const list = Object.keys(DO).filter(n => DO[n].pose === pose && n !== was && allowed(c, n)).map(n => [n, DO[n].w]);
  const others = { stand: ["sit"], sit: ["stand", "lie"], lie: ["sit", "stand"] }[pose]
    .filter(p => Object.keys(DO).some(n => DO[n].pose === p && allowed(c, n)));
  const change = others.length && (!list.length || Math.random() < CFG.change[pose]);
  if (!change) { begin(c, list.length ? choose(list) : was); return; }
  // Settle or get up: through the laying frames from where it is to the new pose.
  const to = pick(others);
  c.doing = "move-pose"; c.t = 0; c.poseTo = to; c.from = AT[pose]; c.goal = AT[to];
}
function meow(c) {
  const players = runtimeScene.getObjects("Player");
  if (!players.length) return;
  const d = Math.abs(players[0].getCenterXInScene() - c.x);
  if (d > CFG.meow.hear) return;
  runtimeScene.getGame().getSoundManager().playSound(pick(CFG.meow.files), false, Math.round(CFG.meow.volume * (1 - 0.75 * d / CFG.meow.hear)), rnd(0.95, 1.15));
  const v = runtimeScene.createObject("Hub_Meow");
  if (v) { v.setScale(CFG.scale); v.setLayer("Background"); v.setZOrder(c.o.getZOrder() + 1); v.setPosition(c.x + c.face * 36, c.y - 50); c.puff = { o: v, t: 0 }; }
}

function make(kind, coat, x, y, z, spot) {
  const o = runtimeScene.createObject("Hub_Stray_" + coat);
  if (!o) return null;
  o.setScale(CFG.scale); o.setLayer("Background"); o.setZOrder(z); o.setPosition(x, y);
  const c = { o: o, kind: kind, coat: coat, spot: spot, x: x, y: y, face: Math.random() < 0.5 ? -1 : 1, pose: "stand", doing: "", anim: null, frame: 0, t: 0, left: 0, puff: null };
  // It is already in the middle of something when the hub appears.
  const poses = ["stand", "sit", "lie"].filter(p => Object.keys(DO).some(n => DO[n].pose === p && allowed(c, n)));
  c.pose = kind === "roam" ? choose([["stand", 3], ["sit", 1], ["lie", 1]]) : pick(poses);
  next(Object.assign(c, { doing: "" }));
  if (c.doing === "move-pose") { c.pose = c.poseTo; next(c); if (c.doing === "move-pose") { c.pose = c.poseTo; begin(c, Object.keys(DO).find(n => DO[n].pose === c.pose && allowed(c, n))); } }
  if (c.left) c.t = rnd(0, c.left * 0.7);
  show(c, DO[c.doing].anim, 0); o.flipX(c.face < 0);
  return c;
}

let st = runtimeScene.__strays;
if (!st) {
  st = runtimeScene.__strays = { cats: [] };
  const coats = shuffle(CFG.coats);
  for (const spot of shuffle(CFG.gate.spots).slice(0, CFG.gate.count)) st.cats.push(make("gate", coats.pop(), spot.x, spot.y, spot.z, spot));
  const n = CFG.roam.count[0] + Math.floor(Math.random() * (CFG.roam.count[1] - CFG.roam.count[0] + 1)), starts = [];
  for (let i = 0; i < n; i++) {
    let x = 0;
    for (let go = 0; go < 20; go++) { x = Math.round(rnd(CFG.roam.range[0], CFG.roam.range[1])); if (starts.every(s => Math.abs(s - x) >= CFG.roam.apart)) break; }
    starts.push(x);
    st.cats.push(make("roam", coats.pop(), x, CFG.roam.y, CFG.roam.z + i, null));
  }
  st.cats = st.cats.filter(c => c);
}

for (const c of st.cats) {
  c.t += dt;
  if (c.doing === "move-pose") {
    const way = c.goal > c.from ? 1 : -1, step = Math.floor(c.t / A.laying.time), frame = c.from + way * step;
    if ((frame - c.goal) * way >= 0) { c.pose = c.poseTo; const woke = way < 0 && c.from === DOWN && c.pose === "stand"; if (woke && allowed(c, "stretch") && Math.random() < 0.6) begin(c, "stretch"); else next(c); }
    else show(c, "laying", frame);
  }
  if (c.doing !== "move-pose") {
    const d = DO[c.doing], a = A[d.anim], frame = Math.floor(c.t / a.time);
    show(c, d.anim, d.once ? Math.min(a.frames - 1, frame) : frame % a.frames);
    if (d.move) {
      c.x += c.face * CFG.speed[d.move] * dt;
      if ((c.x - c.to) * c.face >= 0) { c.x = c.to; next(c); }
    } else if (c.t >= c.left) next(c);
  }
  c.o.flipX(c.face < 0); c.o.setPosition(c.x, c.y);
  if (c.puff) {
    const q = c.puff; q.t += dt;
    if (q.t >= 0.45) { q.o.deleteFromScene(runtimeScene); c.puff = null; }
    else { q.o.setAnimationFrame(Math.min(2, Math.floor(q.t / 0.15))); if (q.o.pauseAnimation) q.o.pauseAnimation(); }
  }
}
