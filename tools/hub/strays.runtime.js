// Runtime for the hub's other cats (hub.js: STRAYS). tools/hub/build.js puts this text in a script event of HUB_Area, after a line that defines CFG
// (HUB.strays). It is not run by node. Only the hub has them; they are scenery: no hitboxes, nothing to press, and they ignore the player.
// They are there only once the Cat has been spared (mercy) or befriended (the pet ending), the same condition as the befriended Cat (progress from the
// hub gates script). Every time the hub loads, each cat's coat is drawn from the six without a repeat:
//   - "gate" cats stay by the cat tree, on spots drawn from CFG.gate.spots; each does what its spot has room for.
//   - 1 or 2 "roam" cats start somewhere on the hall's floor, or resting on its furniture (CFG.roam.spots), and wander it, hopping up and down.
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
let st = runtimeScene.__strays;

function show(c, anim, frame) {
  if (c.anim !== anim) { c.o.setAnimationName(anim); if (c.o.pauseAnimation) c.o.pauseAnimation(); c.anim = anim; }
  c.frame = Math.max(0, Math.min(A[anim].frames - 1, frame | 0));
  c.o.setAnimationFrame(c.frame);
}
// What this cat may do: on a spot it keeps to what the spot has room for (a gate cat always has one; a wanderer while it is on furniture).
function allowed(c, name) {
  const d = DO[name];
  if (!c.spot) return true;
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
// ---- The wanderers' furniture. ----
// A spot nobody is using: not the other wanderer's, and not where the befriended Cat sits (its script runs just before this one).
function free(spot, cats) {
  if (cats.some(o => o && (o.spot === spot || o.aim === spot))) return false;
  const friend = runtimeScene.__hubCat && runtimeScene.__hubCat.o;
  return !(friend && Math.abs(friend.getX() - spot.x) < 60 && Math.abs(friend.getY() - spot.y) < 60);
}
// A jump in a low arc from where it is to (x, y); up: onto the spot it was heading for, else back down to the floor.
function hop(c, x, y, up) {
  c.doing = "hop"; c.t = 0; c.pose = "stand"; c.jump = { x0: c.x, y0: c.y, x1: x, y1: y, up: up };
  c.face = x >= c.x ? 1 : -1;
  if (!up) { c.spot = null; c.o.setZOrder(c.floorZ); }
}
function hopDown(c) {
  const lo = CFG.roam.range[0], hi = CFG.roam.range[1];
  let x = c.x + c.face * 70;
  if (x < lo || x > hi) x = c.x - c.face * 70;
  hop(c, x, CFG.roam.y, false);
}
// Settle or get up: through the laying frames from where it is to the new pose.
function settle(c, to) { c.doing = "move-pose"; c.t = 0; c.poseTo = to; c.from = AT[c.pose]; c.goal = AT[to]; }

// The next thing to do: mostly more of the same pose, now and then a change of pose.
function next(c) {
  if (c.kind === "roam" && c.spot) {
    // On furniture: once it has had its stay it gets up and hops down; just landed on it, it settles at once.
    if (c.stay <= 0) { if (c.pose === "stand") hopDown(c); else settle(c, "stand"); return; }
    if (c.pose === "stand") { settle(c, pick(c.spot.poses)); return; }
  } else if (c.kind === "roam" && c.pose === "stand" && c.doing !== "landed" && Math.random() < CFG.roam.visit) {      // (not straight off a hop down)
    const open = CFG.roam.spots.filter(s => Math.abs(s.x - c.x) <= CFG.roam.near && free(s, st.cats));
    if (open.length) { c.aim = pick(open); c.doing = "go"; c.t = 0; c.to = c.aim.x - (c.aim.x >= c.x ? 50 : -50); c.face = c.to >= c.x ? 1 : -1; return; }
  }
  const pose = c.pose, was = c.doing;
  const list = Object.keys(DO).filter(n => DO[n].pose === pose && n !== was && allowed(c, n)).map(n => [n, DO[n].w]);
  const others = { stand: ["sit"], sit: ["stand", "lie"], lie: ["sit", "stand"] }[pose]
    .filter(p => (c.spot ? c.spot.poses.includes(p) : true));      // (on furniture it only stands up to leave)
  const change = others.length && (!list.length || Math.random() < CFG.change[pose]);
  if (!change) { begin(c, list.length ? choose(list) : was); return; }
  settle(c, pick(others));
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

function make(kind, coat, x, y, z, spot, floorZ) {
  const o = runtimeScene.createObject("Hub_Stray_" + coat);
  if (!o) return null;
  o.setScale(CFG.scale); o.setLayer("Background"); o.setZOrder(z); o.setPosition(x, y);
  const c = { o: o, kind: kind, coat: coat, spot: spot, aim: null, stay: spot && kind === "roam" ? rnd(CFG.roam.stay[0], CFG.roam.stay[1]) : 0, floorZ: floorZ || z, jump: null, x: x, y: y, face: Math.random() < 0.5 ? -1 : 1, pose: "stand", doing: "", anim: null, frame: 0, t: 0, left: 0, puff: null };
  // It is already in the middle of something when the hub appears.
  const poses = ["stand", "sit", "lie"].filter(p => Object.keys(DO).some(n => DO[n].pose === p && allowed(c, n)));
  c.pose = spot ? pick(poses) : choose([["stand", 3], ["sit", 1], ["lie", 1]]);
  begin(c, choose(Object.keys(DO).filter(n => DO[n].pose === c.pose && allowed(c, n)).map(n => [n, DO[n].w])));
  if (c.left) c.t = rnd(0, c.left * 0.7);
  show(c, DO[c.doing].anim, 0); o.flipX(c.face < 0);
  return c;
}

// Only once the Cat has been spared or befriended. Without that (or after Start over) there are none.
const progress = (runtimeScene.__hubGates || {}).progress;
const earned = !!(progress && progress.beaten && (progress.beaten.Cat_Friend || progress.beaten.Cat_Fight_Spared));
if (!earned) {
  const old = runtimeScene.__strays;
  if (old) for (const c of old.cats) { c.o.deleteFromScene(runtimeScene); if (c.puff) c.puff.o.deleteFromScene(runtimeScene); }
  runtimeScene.__strays = st = null;
  return;
}
// The hall decays with the player's brands (hub.js, DECAY): fewer cats stay, none at the last level.
const keep = CFG.decayKeep[Math.min(CFG.decayKeep.length - 1, Math.floor(runtimeScene.getGame().getVariables().get("BrandCount").getAsNumber() / CFG.perBrands))];
if (!st) {
  st = runtimeScene.__strays = { cats: [] };
  const coats = shuffle(CFG.coats);
  for (const spot of shuffle(CFG.gate.spots).slice(0, Math.round(CFG.gate.count * keep))) st.cats.push(make("gate", coats.pop(), spot.x, spot.y, spot.z, spot));
  const n = Math.round((CFG.roam.count[0] + Math.floor(Math.random() * (CFG.roam.count[1] - CFG.roam.count[0] + 1))) * keep), starts = [];
  for (let i = 0; i < n; i++) {
    let x = 0;
    for (let go = 0; go < 20; go++) { x = Math.round(rnd(CFG.roam.range[0], CFG.roam.range[1])); if (starts.every(s => Math.abs(s - x) >= CFG.roam.apart)) break; }
    starts.push(x);
    const open = Math.random() < CFG.roam.onSpot ? CFG.roam.spots.filter(s => free(s, st.cats)) : [];
    const spot = open.length ? pick(open) : null;
    st.cats.push(spot ? make("roam", coats.pop(), spot.x, spot.y, spot.z, spot, CFG.roam.z + i) : make("roam", coats.pop(), x, CFG.roam.y, CFG.roam.z + i, null));
  }
  st.cats = st.cats.filter(c => c);
}

for (const c of st.cats) {
  c.t += dt;
  if (c.kind === "roam" && c.spot) c.stay -= dt;
  if (c.doing === "go") {                                   // trotting to just short of a piece of furniture, then up onto it
    show(c, "walk", Math.floor(c.t / A.walk.time) % A.walk.frames);
    c.x += c.face * CFG.speed.walk * dt;
    if ((c.x - c.to) * c.face >= 0) { c.x = c.to; hop(c, c.aim.x, c.aim.y, true); }
  } else if (c.doing === "hop") {
    const j = c.jump, u = Math.min(1, c.t / CFG.roam.hop.time);
    c.x = j.x0 + (j.x1 - j.x0) * u; c.y = j.y0 + (j.y1 - j.y0) * u - 4 * CFG.roam.hop.height * u * (1 - u);
    show(c, "run", 2 + Math.min(2, Math.floor(u * 3)));      // the stretched frames
    if (u >= 1) {
      c.x = j.x1; c.y = j.y1; c.jump = null;
      if (j.up) { c.spot = c.aim; c.aim = null; c.stay = rnd(CFG.roam.stay[0], CFG.roam.stay[1]); c.o.setZOrder(c.spot.z); }
      c.doing = "landed"; next(c);
      if (c.doing === "move-pose") show(c, "laying", c.from);     // (not a frame more of the jump once it has landed)
    }
  } else if (c.doing === "move-pose") {
    const way = c.goal > c.from ? 1 : -1, step = Math.floor(c.t / A.laying.time), frame = c.from + way * step;
    if ((frame - c.goal) * way >= 0) { c.pose = c.poseTo; const woke = way < 0 && c.from === DOWN && c.pose === "stand"; if (woke && allowed(c, "stretch") && Math.random() < 0.6) begin(c, "stretch"); else next(c); }
    else show(c, "laying", frame);
  }
  if (DO[c.doing]) {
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
