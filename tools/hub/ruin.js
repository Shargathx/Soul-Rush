// Draws the hub's ruin props, which appear as the hall decays (tools/hub/hub.js, DECAY.showFrom): rubble heaps for the floor and a cobweb for the arcade columns (both
// ways round). 1x, saved at 2x like the rest of the hub's art. Pure functions of the position, so the art is the same every run.
// Also the cracked and shattered window overlays and a wall crack. Usage: node tools/hub/ruin.js   -> assets/backgrounds/hub/rubble_a.png, rubble_b.png, cobweb.png, cobweb_left.png, window_cracked.png, window_shattered.png, wall_crack.png
const path = require("path");
const { canvas, savePng, hex, mix, inArch, archTop } = require("./pixel.js");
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
const NIGHT = hex("#080b14"), LEAD = hex("#0d0e13"), GLASS = hex("#9cb0c8");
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
// The cracked window: an impact near the middle with cracks fanning out, a ring crack around it and a couple of chipped corners. The shattered one (a later look) has whole
// panes gone, dark night showing through, and ragged shards left in the lead. Drawn over the far strip's window at 1x with its top-left at (WIN.cx - WIN.hw - 4, WIN.top - 4).
function windowCracks(shattered) {
  const ox = WIN.cx - WIN.hw - 4, oy = Math.floor(WIN.top) - 4, c = canvas(2 * WIN.hw + 8, WIN.sill - oy + 2);
  const sub = canvas(c.w, c.h);
  const ok = (x, y) => inWindow(x + ox, y + oy);
  const hx = 29, hy = 160 - oy;
  if (shattered) {
    // Holes: ragged, taking the glass and leaving the lead bars and mullion (those are re-drawn after).
    for (const [px, py, pr, k] of [[18, 46, 12, 1], [38, 120, 15, 2], [14, 150, 9, 3], [40, 60, 8, 4], [26, 196, 13, 5]]) {
      for (let y = py - pr - 2; y <= py + pr + 2; y++) for (let x = px - pr - 2; x <= px + pr + 2; x++) {
        const ang = Math.atan2(y - py, x - px) * 1.3, w = ang - Math.floor(ang), d = Math.hypot(x - px, (y - py) * 1.5), edge = pr * ((0.45 + 0.9 * noise(Math.floor(ang), k)) * (1 - w) + (0.45 + 0.9 * noise(Math.floor(ang) + 1, k)) * w);   // a jagged shard-shaped gap: the radius runs straight between sector corners
        if (d < edge && ok(x, y)) c.set(x, y, NIGHT);
        else if (d < edge + 1.2 && ok(x, y) && noise(x, y + k) > 0.5) c.set(x, y, mix(GLASS, NIGHT, 0.55));
      }
    }
    // The mullion and the cross bars were not broken.
    for (let y = 0; y < c.h; y++) for (const x of [WIN.cx - ox, WIN.cx - 1 - ox]) if (ok(x, y) && y + oy >= WIN.spring) c.set(x, y, LEAD);
    for (let y = WIN.spring + 22; y < WIN.sill; y += 22) for (let x = WIN.cx - WIN.hw; x <= WIN.cx + WIN.hw; x++) if (c.get(x - ox, y - oy)[3] > 0 || true) c.set(x - ox, y - oy, LEAD);
  }
  for (let i = 0; i < (shattered ? 9 : 7); i++) crack(c, hx, hy, i * (Math.PI * 2 / (shattered ? 9 : 7)) + noise(i, 1) * 0.6, 14 + Math.floor(noise(i, 2) * 26), i * 5 + 3, ok, 0);
  // A ring crack round the impact: a few arcs, not a full circle.
  for (let a = 0; a < Math.PI * 2; a += 0.08) if (noise(Math.floor(a * 3), 7) > 0.35) { const x = hx + Math.cos(a) * 9, y = hy + Math.sin(a) * 9; if (ok(x, y)) { c.blend(x + 1, y + 1, GLASS, 0.3); c.set(x, y, LEAD); } }
  return c;
}
// A long crack in the wall and a damp stain under it, drawn over the masonry between a window and its pillar (the bay is 160 px wide, the pillars at x = 0): 22 x 150 at 1x.
function wallCrack() {
  const c = canvas(26, 160), ok = () => true;
  crack(c, 11, 0, Math.PI / 2, 120, 41, ok, 0);
  for (let y = 40; y < 160; y++) for (let x = 0; x < 26; x++) { const d = Math.abs(x - (10 + Math.sin(y * 0.09) * 3)) / (4 + y * 0.04); if (d < 1 && noise(x, y) > 0.35) c.blend(x, y, hex("#0a0b0f"), 0.28 * (1 - d) * (1 - (y - 40) / 140)); }
  return c;
}

require("fs").mkdirSync(OUT, { recursive: true });
savePng(rubble(54, 22, 1), path.join(OUT, "rubble_a.png"));
savePng(rubble(34, 12, 2), path.join(OUT, "rubble_b.png"));
savePng(cobweb(false), path.join(OUT, "cobweb.png"));
savePng(cobweb(true), path.join(OUT, "cobweb_left.png"));
savePng(windowCracks(false), path.join(OUT, "window_cracked.png"));
savePng(windowCracks(true), path.join(OUT, "window_shattered.png"));
savePng(wallCrack(), path.join(OUT, "wall_crack.png"));
