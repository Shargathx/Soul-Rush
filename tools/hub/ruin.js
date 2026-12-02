// Draws the hub's ruin props, which appear as the hall decays (tools/hub/hub.js, DECAY.showFrom): rubble heaps for the floor and a cobweb for the arcade columns (both
// ways round). 1x, saved at 2x like the rest of the hub's art. Pure functions of the position, so the art is the same every run.
// Also the cracked and shattered window overlays and a wall crack. Usage: node tools/hub/ruin.js   -> assets/backgrounds/hub/rubble_a.png, rubble_b.png, cobweb.png, cobweb_left.png, window_cracked_0..3.png, window_shattered_0..4.png, window_dirt_0..2.png, wall_crack_0..1.png
const path = require("path");
const { canvas, savePng, hex, mix, inArch, archTop } = require("./pixel.js");
const { decode } = require("../bosses/png.js");
const OUT = path.join(__dirname, "..", "..", "assets", "backgrounds", "hub");
const noise = (a, b) => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); };
const STONE = [hex("#1c1c23"), hex("#2a2a33"), hex("#33333d"), hex("#40404c"), hex("#4d4d5a")], DUST = hex("#7a7a8c"), WEB = hex("#b9bccb");

// A heap of fallen masonry: a lumpy mound of stone blocks (each cell of the heap is one chunk with its own tone, lit from the upper left), loose stones around it and a
// little dust on top. w x h in 1x pixels; seed picks the lumps.
function rubble(w, h, seed) {
  const c = canvas(w + 12, h + 4), base = h + 2, mid = (w + 12) / 2;
  for (let x = 0; x < w; x++) {
    const u = 1 - Math.abs(x - w / 2) / (w / 2), top = base - Math.round(h * Math.pow(Math.max(0, u), 0.9) * (0.7 + 0.3 * noise(Math.floor(x / 4), seed)));
    for (let y = top; y < base; y++) {
      const cell = noise(Math.floor((x + (y % 2 ? 2 : 0)) / 5), Math.floor(y / 4) + seed * 7), shade = Math.floor(cell * 3) + (y - top < 2 ? 1 : 0) - (base - y < 3 ? 1 : 0);
      const joint = (x + (y % 2 ? 2 : 0)) % 5 === 0 || y % 4 === 0;
      c.set(x + 6, y, STONE[Math.max(0, Math.min(4, shade + 1 - (joint ? 1 : 0)))]);
    }
    for (let y = top - 1; y < top; y++) if (noise(x, seed + 3) > 0.55) c.blend(x + 6, y, DUST, 0.5);
  }
  // Loose stones around the heap.
  for (let i = 0; i < 5; i++) {
    const sx = Math.round(noise(i, seed) * (w + 8)) + 2, sw = 2 + Math.floor(noise(i, seed + 1) * 3);
    for (let y = base - 2; y < base; y++) for (let x = sx; x < sx + sw; x++) if (c.get(x, y)[3] === 0) c.set(x, y, STONE[1 + (i % 3)]);
  }
  return c;
}

// A cobweb for the corner where a column meets its capital: spokes fan out from the top corner (0, 0) and the strands sag between them.
function cobweb(left) {
  const S = 26, c = canvas(S, S), sgn = left ? -1 : 1, ox = left ? S - 1 : 0;
  const px = (x, y, a) => c.blend(ox + sgn * x, y, WEB, a);
  const spokes = [0, 0.3, 0.62, 0.95, 1.25, 1.5707];
  for (const a of spokes) for (let r = 0; r < S - 1; r += 0.5) px(Math.cos(a) * r, Math.sin(a) * r, 0.55);
  for (const r of [6, 11, 16, 21]) for (let i = 0; i < spokes.length - 1; i++) {
    const a0 = spokes[i], a1 = spokes[i + 1];
    for (let t = 0; t <= 1; t += 0.05) { const a = a0 + (a1 - a0) * t, sag = Math.sin(t * Math.PI) * 1.6; px(Math.cos(a) * (r - sag), Math.sin(a) * (r - sag), 0.42); }
  }
  // A few torn strands hang loose.
  for (const [x, y] of [[20, 9], [13, 20], [6, 24]]) for (let k = 0; k < 4; k++) px(x + k * 0.4, y + k, 0.35);
  return c;
}


// ---- Windows and walls (the far strip's geometry, tools/hub/cathedral.js: a window at the middle of each 160 px bay, 48 px either side of its centre, springing at y = 120, sill at 286) ----
const WIN = { cx: 80, hw: 24, spring: 120, sill: 286, r: 48, top: 120 - archTop(56, 104, 48) };
const FRAME = hex("#2a3042"), NIGHT = hex("#080b14"), LEAD = hex("#0d0e13"), GLASS = hex("#9cb0c8");
const inWindow = (x, y) => y < WIN.sill && inArch(x, y, WIN.cx - WIN.hw, WIN.cx + WIN.hw, WIN.spring, WIN.r);
// A crack: a random walk from (x, y) heading by angle a for len steps, forking now and then. A dark line with a pale edge on its lit side, only where the glass is (ok(x, y)).
function crack(c, x, y, a, len, seed, ok, depth) {
  for (let i = 0; i < len; i++) {
    a += (noise(seed, i) - 0.5) * 0.9; x += Math.cos(a); y += Math.sin(a);
    if (!ok(x, y)) break;
    c.blend(x + 1, y + 1, GLASS, 0.35); c.set(x, y, LEAD);
    if ((depth || 0) < 2 && noise(seed + 9, i) > 0.93 && i > 3) crack(c, x, y, a + (noise(seed + 5, i) > 0.5 ? 0.9 : -0.9), Math.floor(len * 0.55), seed + i * 3 + 1, ok, (depth || 0) + 1);
  }
}
// The cracked windows (four different ones, so no two neighbours look alike): 0 an impact near the middle with cracks fanning out and a ring crack round it; 1 a lower impact
// with longer cracks; 2 no impact, one long crack running down from the arch with branches,; 3 two small impacts and a crack along a lead bar.
// Drawn over the far strip's window at 1x with its top-left at (WIN.cx - WIN.hw - 4, floor(WIN.top) - 4); absolute y values below are in the strip's own pixels.
const CRACKED = [
  { hits: [{ x: 29, y: 160, n: 7, len: 26, ring: 9 }] },
  { hits: [{ x: 19, y: 214, n: 5, len: 38, ring: 6 }, { x: 40, y: 128, n: 3, len: 14, ring: 0 }] },
  { hits: [], runs: [{ x: 30, y: 96, a: 1.5, len: 150 }, { x: 14, y: 150, a: 0.6, len: 40 }] },
  { hits: [{ x: 36, y: 132, n: 4, len: 18, ring: 0 }, { x: 15, y: 232, n: 4, len: 22, ring: 5 }], runs: [{ x: 6, y: 164, a: 0.03, len: 44 }] }
];
function windowCracks(variant) {
  const ox = WIN.cx - WIN.hw - 4, oy = Math.floor(WIN.top) - 4, c = canvas(2 * WIN.hw + 8, WIN.sill - oy + 2), K = CRACKED[variant];
  const ok = (x, y) => inWindow(x + ox, y + oy);
  K.hits.forEach((h, j) => {
    for (let i = 0; i < h.n; i++) crack(c, h.x, h.y - oy, i * (Math.PI * 2 / h.n) + noise(i, variant + j) * 0.7, Math.floor(h.len * (0.5 + noise(i, 2 + variant))), i * 5 + 3 + variant * 17, ok, 0);
    if (h.ring) for (let a = 0; a < Math.PI * 2; a += 0.08) if (noise(Math.floor(a * 3), 7 + variant) > 0.35) { const x = h.x + Math.cos(a) * h.ring, y = h.y - oy + Math.sin(a) * h.ring; if (ok(x, y)) { c.blend(x + 1, y + 1, GLASS, 0.3); c.set(x, y, LEAD); } }
  });
  for (const r of K.runs || []) crack(c, r.x, r.y - oy, r.a, r.len, 31 + variant * 7, ok, 0);
  // A chipped corner: a small gap (night through it) with a jagged edge.
  for (const [cx, cy, cr] of K.chips || []) for (let y = cy - cr; y <= cy + cr; y++) for (let x = cx - cr; x <= cx + cr; x++) {
    const ang = Math.atan2(y - cy, x - cx) * 1.3, w = ang - Math.floor(ang), edge = cr * ((0.4 + 0.8 * noise(Math.floor(ang), variant)) * (1 - w) + (0.4 + 0.8 * noise(Math.floor(ang) + 1, variant)) * w);
    if (Math.hypot(x - cx, y - cy) < edge && ok(x, y - oy)) c.set(x, y - oy, NIGHT);
  }
  return c;
}
// The shattered windows (three, one per look). Most of the glass is still whole; the breaking comes in from ONE direction (from below, from the lower right, from the lower left), the way
// a real window gives out: whole glass, then cracks gathering, then a ragged front of sharp teeth reaching into the part that is gone (a few much longer than the rest), and past
// the front nothing but night in a pale lead frame. dir is the way the break advances, T how far from the window's middle (80, 190) the front sits along it.
// Five looks: from below, the lower right, the lower left, from the top, from the upper left (never straight across from a side).
// Each look has its own character so no two windows break alike: period (px between teeth), amp (how tall they get), exp (higher: mostly short teeth with a few tall ones), spike (the
// chance a tooth is very long), bend (how the front curves: + sags toward the break, - bulges), bites (round chunks missing from the whole glass behind the front: [along, across, radius])
// and cracks (how many cracks gather before the front).
const FRONTS = [
  { dir: [0.1, 1], T: 20, period: 7, amp: 24, exp: 1.2, spike: 0.9, bend: 0.03, bites: [], cracks: 12 },                                   // from below: a few big wedges
  { dir: [0.75, 0.65], T: 14, period: 4, amp: 12, exp: 1.9, spike: 0.8, bend: -0.04, bites: [[-28, -8, 7]], cracks: 18 },                    // lower right: a fine saw, one bite
  { dir: [-0.8, 0.6], T: 12, period: 10, amp: 32, exp: 1.3, spike: 0.95, bend: 0.0, bites: [], cracks: 8 },                                   // lower left: a handful of long blades
  { dir: [-0.12, -1], T: 38, period: 5, amp: 17, exp: 1.6, spike: 0.84, bend: -0.05, bites: [[30, -14, 9], [-36, -4, 6]], cracks: 20 },     // from the top: bitten, cracked all over
  { dir: [-0.7, -0.72], T: 30, period: 6, amp: 21, exp: 1.4, spike: 0.78, bend: 0.06, bites: [[10, -22, 8]], cracks: 14 }                    // from the upper left: curved front, one far chunk
];
function windowShattered(variant) {
  const ox = WIN.cx - WIN.hw - 4, oy = Math.floor(WIN.top) - 4, c = canvas(2 * WIN.hw + 8, WIN.sill - oy + 2), ok = (x, y) => inWindow(x + ox, y + oy);
  const F = FRONTS[variant % FRONTS.length], len = Math.hypot(F.dir[0], F.dir[1]), nx = F.dir[0] / len, ny = F.dir[1] / len;
  const U = (x, y) => nx * (x + ox - WIN.cx) + ny * (y + oy - 190), Tt = (x, y) => -ny * (x + ox - WIN.cx) + nx * (y + oy - 190);   // along the break, and across it
  // The front's ragged edge: teeth every F.period px, uneven (raised to F.exp, so most are short and a few are tall), some of them very long; joined straight, so they are sharp. The whole front
  // bends by F.bend, and the bites take round chunks (with ragged rims) out of the glass behind it.
  const knot = k => { const v = noise(k, 70 + variant * 13); return F.amp * Math.pow(v, F.exp) * (v > F.spike ? 1.9 : 1); };
  const reach = t => { const k = Math.floor(t / F.period), u = t / F.period - k; return knot(k) * (1 - u) + knot(k + 1) * u; };
  const bitten = (x, y) => F.bites.some(([bt, bu, br]) => { const dt = Tt(x, y) - bt, du = U(x, y) - (F.T + bu); return Math.hypot(dt, du) < br * (0.65 + 0.7 * noise(Math.floor(Math.atan2(du, dt) * 1.6), 95 + variant)); });
  const broken = (x, y) => U(x, y) > F.T + F.bend * Math.pow(Tt(x, y), 2) / 30 + reach(Tt(x, y)) || bitten(x, y);
  const strip = decode(path.join(OUT, "cathedral_far.png"));
  for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) {
    if (!ok(x, y) || !broken(x, y)) continue;
    const i = ((y + oy) * 2 * strip.w + (x + ox) * 2) * 4, lead = strip.data[i] + strip.data[i + 1] + strip.data[i + 2] < 70;
    c.set(x, y, lead ? FRAME : NIGHT);
  }
  // Cracks gather toward the front: more of them the nearer it is, running towards it, in the glass that is still whole.
  for (let i = 0; i < F.cracks; i++) {
    const t = (noise(i, 81 + variant) - 0.5) * 150, near = 3 + Math.pow(noise(i, 82 + variant), 1.4) * 40, u = F.T + F.bend * t * t / 30 + reach(t) - near;
    const x = WIN.cx - ox + nx * u - ny * t, y = 190 - oy + ny * u + nx * t, a = Math.atan2(ny, nx) + (noise(i, 83 + variant) - 0.5) * 1.1;
    if (ok(x, y) && !broken(x, y)) crack(c, x, y, a, 8 + Math.floor(noise(i, 84 + variant) * 16), i * 7 + variant, (px, py) => ok(px, py) && !broken(px, py) && c.get(px, Math.round(py))[3] === 0, 0);
  }
  return c;
}

// Dirt on the glass: grime streaks running down from the top, soft blotches (more toward the sill, where it settles), dark specks like dried drops, dirt gathering above each lead bar and a
// dusty sill. Translucent brown-grey over the window's glass, so the hub fades it in with the decay level (DECAY.dirt: the overlays' opacity). Three different windows.
function windowDirt(variant) {
  const ox = WIN.cx - WIN.hw - 4, oy = Math.floor(WIN.top) - 4, c = canvas(2 * WIN.hw + 8, WIN.sill - oy + 2), ok = (x, y) => inWindow(x + ox, y + oy);
  const GRIME = hex("#2c2a22"), MUD = hex("#4a4232"), DARK = hex("#15130e");
  const smooth = (x, y, k, seed) => { const gx = x / k, gy = y / k, ix = Math.floor(gx), iy = Math.floor(gy), fx = gx - ix, fy = gy - iy, a = noise(ix + seed, iy), b = noise(ix + 1 + seed, iy), cc = noise(ix + seed, iy + 1), d = noise(ix + 1 + seed, iy + 1); return (a * (1 - fx) + b * fx) * (1 - fy) + (cc * (1 - fx) + d * fx) * fy; };
  // Soft blotches: low-frequency noise, thicker down the glass.
  for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) {
    if (!ok(x, y)) continue;
    const low = (y + oy - WIN.top) / (WIN.sill - WIN.top), v = smooth(x, y, 7, variant * 11) * 0.6 + smooth(x, y, 3, variant * 11 + 5) * 0.4;
    if (v > 0.5 - low * 0.12) c.blend(x, y, v > 0.68 ? MUD : GRIME, Math.min(0.5, (v - 0.4) * (0.5 + low * 0.9)));
  }
  // Streaks running down from the top (from the lead, where rain runs).
  for (let i = 0; i < 9; i++) {
    let x = 4 + noise(i, 31 + variant) * (c.w - 8), y = Math.floor(noise(i, 32 + variant) * 120), n = 14 + Math.floor(noise(i, 33 + variant) * 70);
    for (let k = 0; k < n; k++) { y++; x += (noise(k, i + variant) - 0.5) * 0.5; if (ok(x, y)) c.blend(x, y, GRIME, 0.28 * (1 - k / n) + 0.06); }
  }
  // Dried drops: dark specks, singles and pairs.
  for (let i = 0; i < 42; i++) { const x = noise(i, 41 + variant) * c.w, y = noise(i, 42 + variant) * c.h; if (ok(x, y)) { c.blend(x, y, DARK, 0.55); if (noise(i, 43) > 0.6) c.blend(x + 1, y, DARK, 0.4); } }
  // Dirt gathered along the lead bars and the sill.
  for (let by = WIN.spring + 22; by < WIN.sill; by += 22) for (let x = 0; x < c.w; x++) for (let d = 1; d <= 3; d++) if (ok(x, by - oy - d) && noise(x, by + variant) > 0.35) c.blend(x, by - oy - d, GRIME, 0.3 / d);
  for (let x = 0; x < c.w; x++) for (let d = 1; d <= 9; d++) if (ok(x, WIN.sill - oy - d) && noise(x, d + variant) > 0.25) c.blend(x, WIN.sill - oy - d, MUD, 0.5 * (1 - d / 10));
  return c;
}

// A long crack in the wall and a damp stain under it, drawn over the masonry between a window and its pillar (the bay is 160 px wide, the pillars at x = 0): 22 x 150 at 1x.
function wallCrack(variant) {
  const c = canvas(26, 160), ok = () => true;
  crack(c, 11 + variant * 3, 0, Math.PI / 2, 120 - variant * 30, 41 + variant * 36, ok, 0);
  for (let y = 40; y < 160; y++) for (let x = 0; x < 26; x++) { const d = Math.abs(x - (10 + Math.sin(y * 0.09) * 3)) / (4 + y * 0.04); if (d < 1 && noise(x, y) > 0.35) c.blend(x, y, hex("#0a0b0f"), 0.28 * (1 - d) * (1 - (y - 40) / 140)); }
  return c;
}

require("fs").mkdirSync(OUT, { recursive: true });
savePng(rubble(54, 22, 1), path.join(OUT, "rubble_a.png"));
savePng(rubble(34, 12, 2), path.join(OUT, "rubble_b.png"));
savePng(cobweb(false), path.join(OUT, "cobweb.png"));
savePng(cobweb(true), path.join(OUT, "cobweb_left.png"));
for (let v = 0; v < CRACKED.length; v++) savePng(windowCracks(v), path.join(OUT, "window_cracked_" + v + ".png"));
for (let v = 0; v < 5; v++) savePng(windowShattered(v), path.join(OUT, "window_shattered_" + v + ".png"));
for (let v = 0; v < 3; v++) savePng(windowDirt(v), path.join(OUT, "window_dirt_" + v + ".png"));
for (let v = 0; v < 2; v++) savePng(wallCrack(v), path.join(OUT, "wall_crack_" + v + ".png"));
