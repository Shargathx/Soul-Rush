// Draws the hub's ruin props, which appear as the hall decays (tools/hub/hub.js, DECAY.showFrom): rubble heaps for the floor and a cobweb for the arcade columns (both
// ways round). 1x, saved at 2x like the rest of the hub's art. Pure functions of the position, so the art is the same every run.
// Also the cracked and shattered window overlays and a wall crack. Usage: node tools/hub/ruin.js   -> assets/backgrounds/hub/rubble_a.png, rubble_b.png, cobweb.png, cobweb_left.png, window_cracked_0..3.png, window_shattered_0..2.png, wall_crack_0..1.png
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
// The shattered windows (three, one per look): every pane of the glass is gone (the oculus too), the night shows through right up to the lead, and only a few sharp pieces of glass still stick out of the frame, each window with its own. The panes are the cells
// the lead bars make (a mullion down the middle, a bar every 22 px from the springing) and the oculus; a share of them are broken, picked differently for each window, and the
// rest keep a few cracks. The shards are jagged: each edge of a broken pane keeps a saw-tooth of glass.
function windowShattered(variant) {
  const ox = WIN.cx - WIN.hw - 4, oy = Math.floor(WIN.top) - 4, c = canvas(2 * WIN.hw + 8, WIN.sill - oy + 2), ok = (x, y) => inWindow(x + ox, y + oy);
  const cells = [];
  const cols = [[WIN.cx - WIN.hw, WIN.cx - 2], [WIN.cx + 1, WIN.cx + WIN.hw]];
  const bars = [WIN.spring]; for (let y = WIN.spring + 22; y < WIN.sill; y += 22) bars.push(y); bars.push(WIN.sill);
  for (const [x0, x1] of cols) for (let i = 0; i + 1 < bars.length; i++) cells.push({ x0, x1, y0: bars[i] + 1, y1: bars[i + 1] - 1 });
  for (const [x0, x1] of cols) cells.push({ x0: x0 + 2, x1: x1 - 2, y0: Math.floor(WIN.top) + 12, y1: WIN.spring - 2 });                    // the two small lancets above the springing
  const broken = cells;   // every pane is gone
  const kept = new Set(); for (let i = 0; kept.size < 3 + (variant % 2); i++) kept.add(Math.floor(noise(i, 50 + variant * 9) * cells.length));   // the cells whose frame still holds a shard or two
  const SHARD = hex("#61779a"), SHARD_LIT = hex("#c4d4ea");
  // A sharp shard: a thin triangle growing from (bx, by) on a pane's edge, its base along the edge (bdx, bdy) and its tip pointing into the pane (tx, ty). Mid-blue glass with a bright edge.
  const shard = (c, bx, by, bdx, bdy, tx, ty, base) => {
    const ax = bx, ay = by, cx = bx + bdx * base, cy = by + bdy * base, px = bx + bdx * base * 0.4 + tx, py = by + bdy * base * 0.4 + ty;
    const area = (x1, y1, x2, y2, x3, y3) => (x1 - x3) * (y2 - y3) - (x2 - x3) * (y1 - y3);
    for (let y = Math.floor(Math.min(ay, cy, py)) - 1; y <= Math.ceil(Math.max(ay, cy, py)) + 1; y++) for (let x = Math.floor(Math.min(ax, cx, px)) - 1; x <= Math.ceil(Math.max(ax, cx, px)) + 1; x++) {
      const d1 = area(x, y, ax, ay, cx, cy), d2 = area(x, y, cx, cy, px, py), d3 = area(x, y, px, py, ax, ay);
      if (!((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0)) && ok(x - ox, y - oy)) {
        const lit = Math.min(Math.abs(d1) / Math.hypot(cx - ax, cy - ay), Math.abs(d2) / Math.hypot(px - cx, py - cy), Math.abs(d3) / Math.hypot(ax - px, ay - py)) < 1.1;
        c.set(x - ox, y - oy, lit ? SHARD_LIT : SHARD);
      }
    }
  };
  // Nothing is left of the glass, the oculus and the small lancets included: night shows through everywhere the far strip's window has glass, and its lead (the bars, the mullion,
  // the tracery and the oculus ring, read off the drawn strip) stays as a pale frame, so the shards have something to stick out of.
  const strip = decode(path.join(OUT, "cathedral_far.png"));
  for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) {
    if (!ok(x, y)) continue;
    const i = ((y + oy) * 2 * strip.w + (x + ox) * 2) * 4, lead = strip.data[i] + strip.data[i + 1] + strip.data[i + 2] < 70;
    c.set(x, y, lead ? FRAME : NIGHT);
  }
  broken.forEach((cell, n) => {
    // A couple of sharp pieces still stuck in the frame, pointing in from different edges.
    if (!kept.has(n)) return;
    const w = cell.x1 - cell.x0, h = cell.y1 - cell.y0, edges = [0, 1, 2, 3].filter(e => noise(e, 40 + n + variant * 5) > 0.45).slice(0, 2);
    for (const e of edges.length ? edges : [noise(n, variant) > 0.5 ? 0 : 2]) {
      const t = 0.15 + 0.7 * noise(e, 33 + n * 3 + variant), len = 9 + Math.floor(noise(e, 44 + n) * 9), base = 4 + Math.floor(noise(e, 55 + n) * 4), lean = (noise(e, 66 + n) - 0.5) * 4;
      if (e === 0) shard(c, cell.x0 + t * w, cell.y0, 1, 0, lean, len, base);                      // from the top edge, pointing down
      else if (e === 1) shard(c, cell.x0 + t * w, cell.y1, 1, 0, lean, -len, base);                // from the bottom edge, pointing up
      else if (e === 2) shard(c, cell.x0, cell.y0 + t * h, 0, 1, len, lean, base);                 // from the left edge, pointing right
      else shard(c, cell.x1, cell.y0 + t * h, 0, 1, -len, lean, base);                             // from the right edge, pointing left
    }
  });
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
for (let v = 0; v < 3; v++) savePng(windowShattered(v), path.join(OUT, "window_shattered_" + v + ".png"));
for (let v = 0; v < 2; v++) savePng(wallCrack(v), path.join(OUT, "wall_crack_" + v + ".png"));
