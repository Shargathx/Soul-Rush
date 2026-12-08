// Draws the Necromancer's graveyard arena (a side view for the 2D fight), in layers, at 1x (the scene places them at 3x):
//   sky.png        (427 x 256)  night sky: stars and a pale haze round the moon (the moon itself is the pack's Grave_Moon)
//   clouds.png     (427 x 120)  banks of storm cloud, their rims lit from the moon, low over the moon's disc
//   far.png        (427 x 120)  rolling hills behind the graveyard, covered all over in headstones and crosses
//   mid.png        (427 x 150)  the graveyard behind the fight: a ruined wall with a broken arch (left), a low wall and iron fence (middle),
//                               a mausoleum on each side, a dead tree framing each edge, cobwebs, rows of headstones and crosses
//   grave_open.png (36 x 16)    an open grave: the heaped earth, the pit, its slab pushed aside
//   grave_glow_0..7.png (36 x 48) the light out of an open grave: shafts and motes rising (the skeletons climb out of these)
//   dais.png       (124 x 36)   the ritual dais in the middle: a round stone platform, two steps, four stone braziers
//   dais_glow.png                the pentagram cut in its top, the rune ring and the cracks: they glow
//   flame_0..5.png (10 x 16)    a brazier or torch flame (green-white; tinted like the spells)
// The arena tint (his Phase colours script) multiplies the Grave_* pieces green, then red after the Rekindle, so the stone is drawn in neutral
// greys; the Grave_Glow_* pieces are drawn near white and take his spells' colour.
// Output: assets/Enemies/Necromancer/arena/. Run: node tools/fx/necro_graveyard.js (tools/fx/necro_graveyard_install.js runs it too).
const fs = require("fs");
const path = require("path");
const png = require("../bosses/png.js");
const OUT = path.join(__dirname, "..", "..", "assets", "Enemies", "Necromancer", "arena");

// ---- Canvas helpers ---------------------------------------------------------------------------------------------------------
const canvas = (w, h) => ({ w, h, data: Buffer.alloc(w * h * 4) });
function set(c, x, y, col) { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= c.w || y >= c.h) return; const p = (y * c.w + x) * 4; c.data[p] = col[0]; c.data[p + 1] = col[1]; c.data[p + 2] = col[2]; c.data[p + 3] = col.length > 3 ? col[3] : 255; }
function get(c, x, y) { if (x < 0 || y < 0 || x >= c.w || y >= c.h) return [0, 0, 0, 0]; const p = (y * c.w + x) * 4; return [c.data[p], c.data[p + 1], c.data[p + 2], c.data[p + 3]]; }
const rect = (c, x0, y0, x1, y1, col) => { for (let y = Math.round(y0); y < y1; y++) for (let x = Math.round(x0); x < x1; x++) set(c, x, y, col); };
const line = (c, x0, y0, x1, y1, col, w = 1) => { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1); for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n; if (w <= 1) set(c, x, y, col); else disc(c, x, y, w / 2, col); } };
const disc = (c, cx, cy, r, col) => { for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r + 0.3) set(c, x, y, col); };
const mix = (a, b, t) => a.map((v, i) => Math.round(v + ((b[i] === undefined ? v : b[i]) - v) * t));
const hash = (x, y, s = 0) => { let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const dither = (x, y) => BAYER[(y & 3) * 4 + (x & 3)] / 16 - 0.5;
// Smooth value noise and a few octaves of it.
function vnoise(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x, y, s, oct = 4) => { let v = 0, a = 0.5, f = 1; for (let i = 0; i < oct; i++) { v += a * vnoise(x * f, y * f, s + i * 17); a *= 0.5; f *= 2; } return v / (1 - Math.pow(0.5, oct)); };
const outline = (c, col) => { const add = []; for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) if (get(c, x, y)[3] === 0 && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => get(c, x + dx, y + dy)[3] > 200)) add.push([x, y]); for (const [x, y] of add) set(c, x, y, col); };
const save = (c, name) => { fs.mkdirSync(OUT, { recursive: true }); png.encode(c, path.join(OUT, name)); return "assets/Enemies/Necromancer/arena/" + name; };

// ---- Palette (neutral, the tint colours it) -----------------------------------------------------------------------------------
const INK = [10, 11, 14];
const STONE = [[132, 136, 140], [104, 108, 114], [80, 84, 92], [60, 63, 72], [42, 44, 52], [28, 30, 36]];
const MOSS = [[96, 110, 84], [70, 84, 64], [50, 60, 48]];
const BONE = [[226, 220, 200], [190, 182, 160], [140, 132, 116]];
const IRON = [[70, 72, 80], [44, 46, 54], [26, 27, 32]];
const BARK = [[62, 60, 64], [44, 42, 46], [30, 29, 33]];
const EARTH = [[86, 80, 74], [64, 60, 56], [44, 41, 40], [30, 28, 28]];
const GLOW = [[255, 255, 255], [225, 235, 228], [180, 196, 186], [130, 146, 136]];

// ---- Sky --------------------------------------------------------------------------------------------------------------------
const MOON = { x: 312, y: 66 };                                                            // the pack moon's middle, at 1x
function sky() {
  const c = canvas(427, 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 427; x++) {
    const t = y / 255, d = Math.hypot(x - MOON.x, (y - MOON.y) * 1.2);
    let v = 0.08 + 0.32 * Math.pow(t, 1.6) + Math.max(0, 1 - d / 120) * 0.28 + (fbm(x / 60, y / 30, 5) - 0.5) * 0.08;
    const lv = Math.max(0, Math.min(5.99, v * 9 + dither(x, y) * 0.9));
    const P = [[12, 13, 20], [18, 20, 28], [26, 28, 38], [36, 38, 50], [50, 54, 66], [70, 74, 86]];
    set(c, x, y, P[Math.floor(lv)]);
  }
  for (let i = 0; i < 110; i++) { const x = Math.floor(hash(i, 1, 3) * 427), y = Math.floor(hash(i, 2, 3) * 170), b = hash(i, 3, 3); if (Math.hypot(x - MOON.x, y - MOON.y) < 50) continue; set(c, x, y, b > 0.85 ? [220, 224, 230] : [130, 134, 150]); if (b > 0.96) { set(c, x + 1, y, [120, 124, 140]); set(c, x - 1, y, [120, 124, 140]); set(c, x, y - 1, [120, 124, 140]); set(c, x, y + 1, [120, 124, 140]); } }
  return c;
}
function clouds() {
  const c = canvas(427, 120);
  for (let y = 0; y < 120; y++) for (let x = 0; x < 427; x++) {
    // Banks: thicker toward the top, a ragged band across the moon's lower half.
    const n = fbm(x / 52, y / 14, 11, 4), band = Math.exp(-(((y - 8) / 20) ** 2)) * 0.5 + Math.exp(-(((y - 98 - Math.sin(x / 70) * 6) / 9) ** 2)) * 0.45;
    const v = n * 0.9 + band - 0.74;
    if (v < 0) continue;
    const lit = Math.max(0, 1 - Math.hypot(x - MOON.x, (y - MOON.y) * 1.4) / 110), above = fbm(x / 52, (y - 2) / 14, 11, 4) * 0.9 + band - 0.74;
    const rim = above < v - 0.03;                                                            // the cloud's top edge catches the light
    let k = 0.3 + v * 2.2 + (rim ? 0.45 + lit : 0) + lit * 0.35 + dither(x, y) * 0.12;
    const P = [[30, 32, 42], [40, 42, 54], [52, 55, 68], [70, 74, 88], [96, 100, 112], [140, 144, 152]];
    set(c, x, y, P[Math.max(0, Math.min(5, Math.floor(k * 3)))]);
  }
  return c;
}
// ---- The moon --------------------------------------------------------------------------------------------------------------
// moon.png (84 x 84, placed at 3x over the sky's haze): a full moon lit a little from the right: dark maria, craters with lit rims and
// shadowed floors, rays from one bright young crater, a soft terminator on the left and a pale limb. moon_halo.png (140 x 140): its glow.
function moon() {
  const N = 84, c = canvas(N, N), R = 40, cx = 41.5, cy = 41.5;
  const CR = [[44, 30, 7], [27, 52, 5], [57, 55, 6], [33, 22, 3.5], [55, 21, 3], [21, 37, 3], [48, 68, 4], [65, 40, 3.5], [38, 44, 2.5], [60, 30, 2], [30, 64, 2.5], [17, 50, 2], [51, 46, 2]];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = x + 0.5 - cx, dy = y + 0.5 - cy, r = Math.hypot(dx, dy); if (r > R) continue;
    const nz = Math.sqrt(Math.max(0, 1 - (r / R) ** 2)), light = Math.max(0, 0.35 * dx / R - 0.15 * dy / R + nz * 0.8);
    // maria: dark smooth seas
    const sea = fbm(x / 14, y / 14, 101, 3) > 0.56 || (Math.hypot(dx + 8, dy + 6) < 13 && fbm(x / 6, y / 6, 102) > 0.35) || Math.hypot(dx - 10, dy - 12) < 9;
    let v = 0.62 + (sea ? -0.22 : 0) + (fbm(x / 4, y / 4, 103) - 0.5) * 0.16;
    for (const [kx, ky, kr] of CR) { const d = Math.hypot(x + 0.5 - kx, y + 0.5 - ky); if (d < kr) { const side = ((x + 0.5 - kx) * 0.7 + (y + 0.5 - ky) * -0.3) / kr; v += d > kr - 1.2 ? 0.16 : side < 0 ? -0.18 : 0.04; } }
    for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2 + 0.3, ex = 33 + Math.cos(a) * 16, ey = 22 + Math.sin(a) * 16; const t2 = ((x - 33) * (ex - 33) + (y - 22) * (ey - 22)) / 256; if (t2 > 0.2 && t2 < 1 && Math.abs((x - 33) * (ey - 22) - (y - 22) * (ex - 33)) / 16 < 0.6) v += 0.08 * (1 - t2); }   // rays
    v = v * (0.55 + 0.6 * light) + (r > R - 1.5 ? 0.1 : 0) + dither(x, y) * 0.07;
    const P = [[70, 74, 78], [96, 100, 104], [124, 128, 128], [152, 156, 152], [182, 186, 178], [210, 214, 204], [236, 238, 228]];
    set(c, x, y, P[Math.max(0, Math.min(6, Math.floor(v * 7)))]);
  }
  const h = canvas(140, 140);
  for (let y = 0; y < 140; y++) for (let x = 0; x < 140; x++) { const r = Math.hypot(x - 69.5, y - 69.5); if (r < 39 || r > 69) continue; const k = 1 - (r - 39) / 30, a = Math.round(255 * (k * k * 0.5 + dither(x, y) * 0.08)); if (a > 8) set(h, x, y, [210, 220, 210, Math.min(255, a)]); }
  return { c, h };
}
// ---- The far distance: hills of graves ------------------------------------------------------------------------------------------
// far.png (427 x 120, placed at 3x): three rolling ridges, one behind the other, each covered all over in headstones and crosses: tiny and
// pale on the far ridge, bigger and darker on the near one; thin mist lies in the hollows between them.
function far() {
  const W2 = 427, H2 = 120, c = canvas(W2, H2);
  const RIDGES = [
    { top: x => 18 + Math.sin(x / 57) * 9 + Math.sin(x / 23 + 1) * 4 + fbm(x / 30, 1, 21) * 6, fill: [48, 52, 64], rim: [64, 68, 80], mark: [70, 74, 88], size: 1, gap: 6, seed: 21 },
    { top: x => 44 + Math.sin(x / 45 + 2) * 8 + Math.sin(x / 19) * 3 + fbm(x / 24, 3, 22) * 6, fill: [36, 39, 50], rim: [54, 58, 70], mark: [64, 68, 80], size: 2, gap: 9, seed: 22 },
    { top: x => 72 + Math.sin(x / 38 + 4) * 7 + fbm(x / 18, 5, 23) * 7, fill: [26, 28, 37], rim: [44, 47, 58], mark: [58, 62, 74], size: 3, gap: 12, seed: 23 }
  ];
  for (const R of RIDGES) {
    for (let x = 0; x < W2; x++) { const top = Math.round(R.top(x)); for (let y = top; y < H2; y++) set(c, x, y, y === top ? R.rim : R.fill); }
    // mist in the hollow in front of this ridge's foot
    // graves in loose rows following the slope
    for (let row = 0; row < 7; row++) for (let x = (row % 2) * R.gap / 2; x < W2; x += R.gap + Math.floor(hash(row, x, R.seed) * R.gap * 0.6)) {
      const gx = Math.round(x + (hash(x, row, R.seed + 1) - 0.5) * 2), base = Math.round(R.top(gx)) + 2 + row * (R.size * 2 + 3) + Math.floor(hash(gx, row, R.seed + 2) * 2);
      if (base >= H2) continue;
      const k = hash(gx, row, R.seed + 3), s = R.size, col = row === 0 ? R.mark : mix(R.mark, R.fill, Math.min(0.6, row * 0.06));
      if (k < 0.4) { line(c, gx, base, gx, base - s * 2 - 1, col); line(c, gx - Math.max(1, s - 1), base - s * 2 + Math.floor(s / 2), gx + Math.max(1, s - 1), base - s * 2 + Math.floor(s / 2), col); }   // a cross
      else if (k < 0.8) { rect(c, gx - Math.floor(s / 2), base - s - 1, gx + Math.ceil(s / 2) + (s > 1 ? 1 : 0), base + 1, col); if (s > 1) set(c, gx - Math.floor(s / 2), base - s - 1, R.fill); }        // a headstone
      else { rect(c, gx, base - s * 2 - 1, gx + 1, base + 1, col); set(c, gx, base - s * 2 - 2, col); }                                                                                   // an obelisk
    }
  }
  // mist bands in the hollows
  for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) {
    for (const [i, R] of RIDGES.entries()) { if (i === 0) continue; const d = y - (R.top(x) - 3); if (d > -6 && d < 2 && get(c, x, y)[3] && hash(x, y, 40 + i) < 0.5 - Math.abs(d + 2) * 0.08) set(c, x, y, mix(get(c, x, y), [96, 100, 112], 0.35)); }
  }
  return c;
}
// ---- The graveyard behind the fight -----------------------------------------------------------------------------------------
const MID_W = 427, MID_H = 150, BASE = 146;                                                 // BASE: where things stand (the floor, 657 on screen)
function stoneAt(x, y, bw, bh, seed) { const row = Math.floor(y / bh), off = row % 2 ? bw >> 1 : 0, bx = (x + off) % bw; if (y % bh === 0 || bx === 0) return STONE[5]; const n = hash(x, y, seed); return n < 0.15 ? STONE[4] : n > 0.92 ? STONE[2] : STONE[3]; }
function headstone(c, x, kind, h, tilt = 0) {
  const col = (k) => STONE[k];
  if (kind === "cross") { line(c, x, BASE, x + tilt, BASE - h, col(2), 2); line(c, x - h * 0.3 + tilt * 0.7, BASE - h * 0.72, x + h * 0.3 + tilt * 0.7, BASE - h * 0.72, col(2), 2); return; }
  const w = kind === "slab" ? h * 0.9 : h * 0.62;
  for (let y = BASE - h; y < BASE; y++) for (let xx = Math.round(x - w / 2); xx < x + w / 2; xx++) {
    const dy = y - (BASE - h), dx = xx + 0.5 - x, sh = Math.round(tilt * (BASE - y) / h);
    if (kind === "round" && dy < w / 2 && dx * dx + (w / 2 - dy) ** 2 > (w / 2) ** 2) continue;
    if (kind === "slab" && dy < 2 && Math.abs(dx) > w / 2 - 2) continue;
    set(c, xx + sh, y, dx < -w / 2 + 1.5 ? col(1) : dx > w / 2 - 1.5 ? col(4) : hash(xx, y, 40) < 0.15 ? col(4) : col(3));
  }
  if (kind !== "slab") { line(c, x + Math.round(tilt * 0.6), BASE - h + 4, x + Math.round(tilt * 0.5), BASE - h + 9, STONE[5]); line(c, x - 2 + Math.round(tilt * 0.6), BASE - h + 6, x + 2 + Math.round(tilt * 0.6), BASE - h + 6, STONE[5]); }
}
function tree(c, x0, dir, seed) {
  // A dead oak: a thick trunk leaning a little toward the arena, four or five main limbs (half its width where they leave it) that reach
  // out and up, branches off the limbs, and thin twigs off the branches. Every piece tapers from where it leaves its parent to its tip,
  // and a child is never thicker than its parent there. Lit from the moon (top right): the right edge of a piece is lighter.
  const R = (a, b) => (k) => a + (b - a) * hash(k, a * 7 + b, seed);
  const seg = (x1, y1, x2, y2, w1, w2) => {
    const n = Math.max(2, Math.ceil(Math.hypot(x2 - x1, y2 - y1)));
    for (let i = 0; i <= n; i++) {
      const u = i / n, x = x1 + (x2 - x1) * u, y = y1 + (y2 - y1) * u, w = (w1 + (w2 - w1) * u) / 2;
      for (let dy = -Math.ceil(w); dy <= w; dy++) for (let dx = -Math.ceil(w); dx <= w; dx++) {
        if (dx * dx + dy * dy > w * w + 0.3) continue;
        const edge = dx * 0.7 - dy * 0.7, col = w < 0.8 ? BARK[1] : edge > w * 0.55 ? BARK[0] : edge < -w * 0.5 ? BARK[2] : BARK[1];
        set(c, x + dx, y + dy, col);
      }
    }
  };
  // a bough: a chain of short segments that bends a little, returning its points and widths so children can leave it
  const bough = (x, y, ang, len, w0, w1, bend, s) => {
    const pts = []; const steps = Math.max(3, Math.round(len / 6));
    for (let i = 0; i < steps; i++) {
      const a = ang + Math.sin(i * 0.9 + s) * bend, l = len / steps, nx = x + Math.cos(a) * l, ny = y + Math.sin(a) * l;
      const wa = w0 + (w1 - w0) * i / steps, wb = w0 + (w1 - w0) * (i + 1) / steps;
      seg(x, y, nx, ny, wa, wb); pts.push([nx, ny, wb, a]); x = nx; y = ny;
    }
    return pts;
  };
  // roots flaring into the ground
  for (const k of [-1, 1]) for (let r = 0; r < 2; r++) seg(x0, BASE - 6, x0 + k * (8 + r * 5), BASE + 1, 6 - r * 2, 1.5);
  // the trunk: from BASE up to about a fifth of the way from the top, 14 px thick at the foot, 5 at the crown
  const trunk = bough(x0, BASE, -Math.PI / 2 + dir * 0.08, BASE - 28, 14, 5, 0.06, seed);
  // main limbs: they leave the trunk at different heights, toward the arena (dir) mostly, one or two to the back
  const LIMBS = [[0.38, 1.05, 86], [0.55, 0.7, 72], [0.66, -0.45, 34], [0.78, 0.35, 58], [0.92, 0.05, 36]];
  LIMBS.forEach(([at, out, len], li) => {
    const [px, py, pw] = trunk[Math.min(trunk.length - 1, Math.floor(at * trunk.length))];
    const ang = -Math.PI / 2 + dir * (0.35 + out * 0.9) + (hash(li, 1, seed) - 0.5) * 0.2;
    const limb = bough(px, py, ang, len * (0.9 + hash(li, 2, seed) * 0.2), Math.max(3, pw * 0.6), 1.3, 0.09, seed + li);
    // branches off each limb, alternating sides, then twigs off each branch
    for (let bi = 1; bi < limb.length; bi += 2) {
      const [bx, by, bw, ba] = limb[bi], side = bi % 4 === 1 ? -1 : 1;
      const br = bough(bx, by, ba + side * (0.55 + hash(li, bi, seed) * 0.35) - 0.2, 16 + hash(bi, li, seed + 3) * 16, Math.max(1.5, bw * 0.7), 0.7, 0.14, seed + li * 7 + bi);
      for (let ti = 0; ti < br.length; ti++) {
        const [tx, ty, , ta] = br[ti];
        if (hash(ti, bi * 13 + li, seed) < 0.65) bough(tx, ty, ta + (ti % 2 ? 0.75 : -0.75), 6 + hash(ti, bi, seed + 5) * 8, 0.9, 0.5, 0.2, seed + ti);
      }
    }
  });
  // a few twigs straight off the upper trunk
  for (let k = 0; k < 4; k++) { const [tx, ty] = trunk[trunk.length - 1 - k]; bough(tx, ty, -Math.PI / 2 + (k % 2 ? 0.6 : -0.6) * dir, 6 + k * 2, 1, 0.5, 0.3, seed + 40 + k); }
  // moss hanging off the limbs
  for (let i = 0; i < 18; i++) { const hx = x0 + dir * (8 + hash(i, 1, seed) * 55), hy0 = 30 + hash(i, 2, seed) * 60; let top = Math.floor(hy0); while (top < BASE && !get(c, Math.round(hx), top)[3]) top++; if (top >= BASE - 30) continue; const len = 3 + Math.floor(hash(i, 3, seed) * 8); for (let k = 1; k <= len; k++) set(c, hx + Math.round(Math.sin(k / 2) * 0.6), top + k, MOSS[2]); }
}
function cobweb(c, x, y, r, dx, dy) { const WEB = [170, 176, 184, 140]; for (let k = 0; k <= 4; k++) line(c, x, y, x + dx * r * Math.cos(k / 4 * Math.PI / 2), y + dy * r * Math.sin(k / 4 * Math.PI / 2), WEB); for (const rr of [r * 0.4, r * 0.7, r]) for (let k = 0; k <= 8; k++) set(c, x + dx * rr * Math.cos(k / 8 * Math.PI / 2), y + dy * rr * Math.sin(k / 8 * Math.PI / 2), WEB); }
function mausoleum(c, x0, w, h, door) {
  const top = BASE - h, roofH = Math.round(w * 0.32);
  for (let y = top + roofH; y < BASE; y++) for (let x = x0; x < x0 + w; x++) set(c, x, y, x === x0 ? STONE[1] : x === x0 + w - 1 ? STONE[5] : stoneAt(x, y, 8, 5, 50));
  // pediment and roof slates
  for (let y = top; y < top + roofH + 2; y++) { const half = (w / 2 + 3) * (y - top) / roofH; for (let x = Math.round(x0 + w / 2 - half); x <= x0 + w / 2 + half; x++) set(c, x, y, (x + y) % 4 === 0 ? STONE[4] : x < x0 + w / 2 ? STONE[2] : STONE[3]); }
  line(c, x0 - 3, top + roofH + 1, x0 + w / 2, top, STONE[1]);
  rect(c, x0 - 3, top + roofH + 1, x0 + w + 3, top + roofH + 3, STONE[1]); rect(c, x0 - 3, top + roofH + 3, x0 + w + 3, top + roofH + 4, STONE[5]);
  line(c, x0 + w / 2, top - 9, x0 + w / 2, top, STONE[1], 2); line(c, x0 + w / 2 - 3, top - 6, x0 + w / 2 + 3, top - 6, STONE[1], 2);    // the cross
  // columns and the door
  for (const cx of [x0 + 3, x0 + w - 5]) { rect(c, cx, top + roofH + 4, cx + 3, BASE, STONE[1]); rect(c, cx + 2, top + roofH + 4, cx + 3, BASE, STONE[4]); }
  const dw = Math.round(w * 0.36), dx0 = Math.round(x0 + w / 2 - dw / 2), dtop = top + roofH + 8;
  for (let y = dtop; y < BASE; y++) for (let x = dx0; x < dx0 + dw; x++) { const dy = y - dtop; if (dy < dw / 2 && Math.hypot(x + 0.5 - (dx0 + dw / 2), dw / 2 - dy) > dw / 2) continue; set(c, x, y, INK); if (door && (x - dx0) % 3 === 1) set(c, x, y, IRON[1]); }
  rect(c, x0 - 2, BASE - 3, x0 + w + 2, BASE, STONE[2]);
}
function mid() {
  const c = canvas(MID_W, MID_H);
  // left: a ruined graveyard wall with a broken arch, its top crumbled
  for (let x = 0; x < 150; x++) {
    const top = BASE - 44 + Math.round(Math.max(0, (x - 70) / 80) * 18) + Math.round(fbm(x / 6, 2, 51) * 7) + (x > 120 ? Math.round((x - 120) * 0.4) : 0);
    for (let y = top; y < BASE; y++) {
      const inArch = x >= 22 && x < 46 && y > BASE - 30 && (y > BASE - 18 || Math.hypot(x - 34, y - (BASE - 18)) < 12);
      if (inArch) { set(c, x, y, INK); continue; }
      let col = stoneAt(x, y, 9, 5, 52);
      if (y < top + 2) col = MOSS[hash(x, y, 53) < 0.5 ? 0 : 1];
      if (hash(x >> 1, y >> 1, 54) < 0.06 + (y - top < 6 ? 0.2 : 0)) col = MOSS[1];
      set(c, x, y, col);
    }
  }
  for (let x = 21; x < 48; x++) for (let y = BASE - 31; y < BASE - 28; y++) if (Math.hypot(x - 34, y - (BASE - 18)) >= 12 && Math.hypot(x - 34, y - (BASE - 18)) < 14) set(c, x, y, STONE[1]);
  for (let x = 24; x < 45; x += 3) line(c, x, BASE - 28, x, BASE - 1, IRON[1]);                 // a rusted gate in the arch, hanging
  line(c, 24, BASE - 20, 44, BASE - 22, IRON[0]);
  // middle: a low wall and an iron fence on it, behind the dais
  for (let x = 150; x < 300; x++) for (let y = BASE - 16; y < BASE; y++) set(c, x, y, y < BASE - 14 ? STONE[1] : stoneAt(x, y, 9, 5, 55));
  for (let x = 152; x < 300; x += 5) { line(c, x, BASE - 16, x, BASE - 38, IRON[1]); set(c, x, BASE - 39, IRON[0]); set(c, x - 1, BASE - 37, IRON[0]); set(c, x + 1, BASE - 37, IRON[0]); }
  for (const y of [BASE - 33, BASE - 22]) line(c, 150, y, 300, y, IRON[1]);
  // right: the fence on to the edge
  for (let x = 300; x < 427; x += 5) { line(c, x, BASE, x, BASE - 36, IRON[1]); set(c, x, BASE - 37, IRON[0]); set(c, x - 1, BASE - 35, IRON[0]); set(c, x + 1, BASE - 35, IRON[0]); }
  for (const y of [BASE - 31, BASE - 8]) line(c, 300, y, 427, y, IRON[1]);
  // the mausoleums
  mausoleum(c, 58, 40, 62, true);
  mausoleum(c, 338, 56, 84, false);
  // the dead trees framing the edges
  tree(c, 8, 1, 3); tree(c, 419, -1, 8);
  // headstones and crosses in rows (none in the middle, where the dais and the fight are)
  const rows = [[104, "round", 16, 0], [114, "cross", 18, 1], [126, "slab", 11, -1], [138, "round", 13, 1], [100, "cross", 12, 0], [300, "round", 15, -1],
    [312, "slab", 12, 0], [322, "cross", 20, -1], [404, "round", 14, 0], [310, "cross", 13, 1], [146, "round", 10, 0], [284, "slab", 10, 0]];
  for (const [x, k, h, t] of rows) headstone(c, x, k, h, t);
  // skulls and bones in the grass at the foot of the wall
  for (const [x, y] of [[70, 144], [132, 145], [318, 144], [396, 145]]) { disc(c, x, y - 1, 2, BONE[1]); set(c, x - 1, y - 1, INK); set(c, x + 1, y - 1, INK); }
  for (const [x, y, l] of [[88, 145, 6], [356, 145, 7]]) { line(c, x, y, x + l, y - 1, BONE[1]); set(c, x, y, BONE[0]); set(c, x + l, y - 1, BONE[0]); }
  for (let x = 0; x < MID_W; x++) if (hash(x, 1, 56) < 0.55) { const h = 1 + Math.floor(hash(x, 2, 56) * 4); line(c, x, BASE + 1, x, BASE + 1 - h, MOSS[hash(x, 3, 56) < 0.5 ? 1 : 2]); }
  cobweb(c, 1, BASE - 43, 12, 1, 1); cobweb(c, 98, BASE - 50, 9, -1, 1); cobweb(c, 394, BASE - 62, 9, 1, 1);
  // torch brackets on the wall and the mausoleum (their flames are Grave_Glow_Flame)
  for (const [tx, ty] of [[118, BASE - 30], [334, BASE - 52]]) { rect(c, tx - 1, ty, tx + 2, ty + 8, IRON[1]); rect(c, tx - 2, ty - 2, tx + 3, ty, IRON[0]); }
  outline(c, INK);
  return c;
}
const TORCHES = [[118, 146 - 32], [334, 146 - 54]];                                        // where the torch flames sit (1x, in mid.png)
// ---- Open graves --------------------------------------------------------------------------------------------------------------
// grave_open.png (48 x 22): an open grave seen a little from above, on the floor line (row 17 = 657 on screen): the earth heaped round
// a dark pit whose far wall catches the light from inside, a weathered headstone leaning behind it, the broken lid propped on the heap,
// stones and tufts of grass. The glow (grave_glow_*) rises out of the pit.
const GRAVE = { w: 48, h: 22, pit: [12, 36], lip: 13, floor: 17 };
function graveOpen() {
  const c = canvas(GRAVE.w, GRAVE.h), G = GRAVE;
  const DIRT = [[96, 86, 76], [70, 63, 58], [50, 45, 43], [34, 31, 31]];
  // the headstone behind, leaning a little left, pale against the dark
  for (let y = 0; y < 12; y++) for (let x = 0; x < 11; x++) { const dx = x - 5; if (y < 5 && dx * dx + (5 - y) ** 2 > 26) continue; const sx = 19 + x - Math.round((12 - y) * 0.25); set(c, sx, y, x <= 1 ? STONE[0] : x >= 9 ? STONE[3] : hash(x, y, 63) < 0.12 ? STONE[3] : STONE[1]); }
  line(c, 22, 3, 22, 8, STONE[4]); line(c, 20, 5, 24, 5, STONE[4]);
  // the heap round the pit: higher at the back, its crest lit
  for (let x = 2; x < 46; x++) {
    const back = G.lip - 2 - Math.round(Math.sin((x - 2) / 43 * Math.PI) * 3 + (hash(x, 1, 64) - 0.5) * 2);
    for (let y = back; y < G.floor + 1; y++) set(c, x, y, y === back ? DIRT[0] : y === back + 1 ? DIRT[1] : hash(x, y, 65) < 0.25 ? DIRT[3] : DIRT[2]);
  }
  // the pit's mouth (the glow fills it): a dark trapezoid, its near lip a lit edge of turned earth
  for (let y = G.lip; y < G.floor; y++) { const inset = Math.round((y - G.lip) * 0.7); for (let x = G.pit[0] + inset; x < G.pit[1] - inset; x++) set(c, x, y, INK); }
  for (let x = G.pit[0] + 2; x < G.pit[1] - 2; x++) set(c, x, G.floor - 1, DIRT[0]);
  // the broken lid, propped on the left of the heap
  for (let k = 0; k < 9; k++) { const x0 = 1 + k, y0 = 8 + k; line(c, x0, y0, x0 + 5, y0 - 1, k === 0 ? STONE[0] : k > 6 ? STONE[3] : STONE[1]); }
  line(c, 5, 12, 7, 14, STONE[4]);
  for (const [x, y] of [[40, 15], [43, 16], [9, 17]]) { set(c, x, y, STONE[1]); set(c, x + 1, y, STONE[3]); }
  line(c, 37, 11, 41, 10, BONE[0]); set(c, 37, 11, BONE[0]); set(c, 41, 10, BONE[0]);
  for (let x = 2; x < 46; x++) if (hash(x, 7, 66) < 0.35) { const top = G.floor - 1 - Math.floor(hash(x, 8, 66) * 3); line(c, x, G.floor, x, top, MOSS[hash(x, 9, 66) < 0.5 ? 0 : 1]); }
  outline(c, [14, 15, 18]);
  return c;
}
function graveGlow(f, n) {
  // The light out of the pit: the opening itself blazes, a few shafts of light climb out of it (their heights wavering round the
  // loop), a soft haze round them, and motes drifting up.
  const c = canvas(48, 60), ph = f / n, lip = 60 - (GRAVE.h - GRAVE.lip);                  // row `lip` here lies on the pit's lip
  const put = (x, y, a, col) => { if (x < 0 || y < 0 || x >= 48 || y >= 60) return; const o = get(c, x, y); if (o[3] >= a) return; set(c, x, y, [...(col || [255, 255, 255]), a]); };
  // the opening, filled with light (bright at its far wall, fading to the near lip)
  for (let y = lip; y < 60; y++) { const inset = Math.round((y - lip) * 0.7); for (let x = GRAVE.pit[0] + inset; x < GRAVE.pit[1] - inset; x++) put(x, y, y === lip ? 255 : y === lip + 1 ? 230 : 150, y > lip + 1 ? [215, 230, 222] : null); }
  // haze over the opening
  for (let y = lip - 10; y < lip; y++) for (let x = GRAVE.pit[0] - 2; x < GRAVE.pit[1] + 2; x++) { const k = (lip - y) / 10; if (hash(x, y, f) < 0.55 - k * 0.45) put(x, y, Math.round(110 * (1 - k)), [210, 224, 216]); }
  // shafts: five beams of different heights and widths, wavering
  const BEAMS = [[15, 2, 26, 0], [19, 3, 40, 1.7], [24, 2, 48, 3.1], [29, 3, 34, 4.4], [33, 2, 22, 5.6]];
  for (const [bx, bw, bh, s] of BEAMS) {
    const h = Math.round(bh * (0.75 + 0.25 * Math.sin(ph * Math.PI * 2 + s)));
    for (let k = 0; k < h; k++) { const y = lip - k, fade = 1 - k / h, a = Math.round(235 * Math.pow(fade, 0.7)); for (let x = bx; x < bx + bw; x++) put(x, y, x === bx + Math.floor(bw / 2) ? a : Math.round(a * 0.6)); }
  }
  // motes
  for (let i = 0; i < 12; i++) { const p = (ph + i / 12) % 1, x = Math.round(13 + hash(i, 1, 62) * 22 + Math.sin(p * 6 + i) * 2), y = Math.round(lip - 2 - p * (lip - 2)); put(x, y, Math.round(255 * (1 - p))); }
  return c;
}
// ---- The dais -----------------------------------------------------------------------------------------------------------------
const DAIS = { w: 124, h: 36, cx: 62, cy: 12, rx: 56, ry: 8, face: 12 };
const BRAZIERS = [[10, 13], [114, 13], [36, 4], [88, 4]];                                       // where each bowl's flame sits (1x, in dais.png)
function dais() {
  const c = canvas(DAIS.w, DAIS.h), g = canvas(DAIS.w, DAIS.h), D = DAIS;
  const inTop = (x, y) => ((x - D.cx) / D.rx) ** 2 + ((y - D.cy) / D.ry) ** 2 <= 1;
  // the drum: the platform's front face, in courses of stone
  for (let y = D.cy; y < D.cy + D.face; y++) for (let x = D.cx - D.rx; x <= D.cx + D.rx; x++) { const yy = y + D.ry * Math.sqrt(Math.max(0, 1 - ((x - D.cx) / D.rx) ** 2)); const side = (x - D.cx) / D.rx; set(c, x, yy, (Math.round(yy) - D.cy) % 4 === 0 || Math.round(x) % 11 === Math.floor((yy) / 4) % 2 * 5 ? STONE[5] : side < -0.6 ? STONE[2] : side > 0.6 ? STONE[4] : STONE[3]); }
  // the top: worn flagstones
  for (let y = D.cy - D.ry; y <= D.cy + D.ry; y++) for (let x = D.cx - D.rx; x <= D.cx + D.rx; x++) if (inTop(x, y)) { const n = fbm(x / 5, y / 3, 70); set(c, x, y, n < 0.35 ? STONE[3] : n > 0.7 ? STONE[1] : STONE[2]); if (!inTop(x, y - 1)) set(c, x, y, STONE[0]); }
  // two steps down to the floor in front
  for (const [w, y0, y1] of [[44, D.cy + D.ry + 4, D.cy + D.ry + 10], [56, D.cy + D.ry + 10, D.h]]) for (let y = y0; y < y1; y++) for (let x = D.cx - w / 2; x < D.cx + w / 2; x++) set(c, x, y, y === y0 ? STONE[1] : y === y1 - 1 ? STONE[5] : STONE[3]);
  // the braziers: a short pillar and a bowl at each quarter of the rim
  for (const [bx, by] of BRAZIERS) { const back = by < 8; rect(c, bx - 2, by + 2, bx + 3, by + (back ? 8 : 14), back ? STONE[3] : STONE[2]); rect(c, bx + 2, by + 2, bx + 3, by + (back ? 8 : 14), STONE[5]); rect(c, bx - 4, by, bx + 5, by + 2, STONE[1]); rect(c, bx - 3, by + 2, bx + 4, by + 3, STONE[4]); set(c, bx - 4, by - 1, STONE[1]); set(c, bx + 4, by - 1, STONE[1]); }
  outline(c, INK);
  // the glow: the ring, a pentagram (seen from the side: squashed into the ellipse), runes round it, and cracks running off into the ground
  const R = 0.82, pt = k => { const a = -Math.PI / 2 + k * Math.PI * 2 / 5; return [D.cx + Math.cos(a) * D.rx * R, D.cy + Math.sin(a) * D.ry * R]; };
  for (let k = 0; k < 5; k++) { const a = pt(k), b = pt(k + 2); line(g, a[0], a[1], b[0], b[1], GLOW[0]); }
  for (let k = 0; k < 200; k++) { const a = k / 200 * Math.PI * 2; set(g, D.cx + Math.cos(a) * D.rx * 0.9, D.cy + Math.sin(a) * D.ry * 0.9, GLOW[1]); }
  for (let k = 0; k < 24; k++) { const a = k / 24 * Math.PI * 2; if (k % 2) set(g, D.cx + Math.cos(a) * D.rx * 0.97, D.cy + Math.sin(a) * D.ry * 0.97, GLOW[2]); }
  for (const [x0, dir] of [[D.cx - 14, -1], [D.cx + 16, 1], [D.cx + 2, 0.3]]) { let x = x0, y = D.cy + D.ry + 2; for (let i = 0; i < 14; i++) { set(g, x, y, i < 6 ? GLOW[1] : GLOW[3]); x += dir * (hash(i, x0, 71) < 0.6 ? 1 : 0); y += hash(i, x0, 72) < 0.6 ? 1 : 0; if (y >= D.h) break; } }
  return { c, g };
}
function flame(f, n) {
  const c = canvas(10, 16), ph = f / n;
  for (let y = 0; y < 16; y++) for (let x = 0; x < 10; x++) {
    const up = (15 - y) / 15, sway = Math.sin(ph * Math.PI * 2 + up * 3) * 1.4 * up, w = (1 - up) * 4.2 + 0.4 + Math.sin(ph * Math.PI * 4 + y) * 0.4;
    const d = Math.abs(x + 0.5 - 5 - sway);
    if (d > w) continue;
    const k = d / w;
    set(c, x, y, k < 0.35 && up < 0.6 ? GLOW[0] : k < 0.7 ? GLOW[1] : GLOW[2]);
  }
  if ((f % 3) === 0) set(c, 5 + Math.round(Math.sin(ph * 9) * 2), 0, GLOW[2]);
  return c;
}

// ---- The floor -------------------------------------------------------------------------------------------------------------
// ground.png (448 x 44, placed at -32, 642 at 3x like the old floor): moss and grass on the floor line (row 5 = 657 on screen), dark grave
// earth below with stones, roots and bones, and old flagstones round the dais (its middle is x 224). ground_glow.png: cracks that glow.
function ground() {
  const c = canvas(448, 44), g = canvas(448, 44), MID = 224;
  for (let y = 0; y < 44; y++) for (let x = 0; x < 448; x++) {
    const top = 5 + (fbm(x / 7, 1, 80) > 0.62 ? -1 : 0);
    if (y < top - 1) { if (y >= top - 4 && hash(x, 0, 81) < 0.5 && y >= top - 1 - Math.floor(hash(x, 1, 81) * 4)) set(c, x, y, MOSS[hash(x, 2, 81) < 0.5 ? 1 : 2]); continue; }
    let col;
    const flag = Math.abs(x - MID) < 74 - y * 0.6 && y < 22;
    if (flag) { const fx = Math.floor((x + (Math.floor(y / 6) % 2) * 5) / 10), fy = Math.floor(y / 6), seam = (x + (Math.floor(y / 6) % 2) * 5) % 10 === 0 || y % 6 === 0; col = seam ? STONE[5] : hash(fx, fy, 82) < 0.3 ? STONE[4] : hash(x, y, 83) < 0.12 ? STONE[2] : STONE[3]; if (hash(fx, fy, 84) < 0.18 && !seam) col = MOSS[2]; }
    else { const n = fbm(x / 9, y / 5, 85); col = n < 0.35 ? EARTH[3] : n < 0.6 ? EARTH[2] : EARTH[1]; if (hash(x >> 1, y >> 1, 86) < 0.04) col = STONE[3]; }
    if (y <= top) col = MOSS[hash(x, y, 87) < 0.4 ? 0 : 1];
    else if (y === top + 1) col = MOSS[2];
    set(c, x, y, mix(col, [8, 8, 10], Math.max(0, (y - 14) / 40)));
  }
  for (let i = 0; i < 14; i++) { let x = hash(i, 1, 88) * 448, y = 7; for (let k = 0; k < 12; k++) { set(c, x, y, BARK[2]); x += (hash(i, k, 89) - 0.5) * 2; y += 1; } }   // roots
  for (const [x, y] of [[60, 20], [300, 30], [390, 16], [150, 34]]) { disc(c, x, y, 2.2, BONE[2]); set(c, x - 1, y, INK); set(c, x + 1, y, INK); line(c, x + 3, y + 1, x + 9, y + 2, BONE[2]); }
  for (const [x, y, l] of [[110, 24, 7], [250, 36, 6], [340, 22, 8], [20, 30, 6], [420, 34, 6]]) { line(c, x, y, x + l, y, BONE[2]); set(c, x, y, BONE[1]); set(c, x + l, y, BONE[1]); }
  // cracks spreading from the dais, glowing
  for (let i = 0; i < 9; i++) {
    let x = MID + (hash(i, 1, 90) - 0.5) * 60, y = 7, dir = x < MID ? -1 : 1;
    const len = 18 + hash(i, 2, 90) * 40;
    for (let k = 0; k < len; k++) { set(c, x, y, INK); set(g, x, y, k < len * 0.5 ? GLOW[0] : GLOW[2]); x += dir * (hash(i, k, 91) < 0.75 ? 1 : 0); y += hash(i, k, 92) < 0.35 ? 1 : 0; if (hash(i, k, 93) < 0.06) dir = -dir * (Math.abs(x - MID) > 40 ? 1 : -1) * -1; if (y > 30) break; }
  }
  return { c, g };
}
// ---- Crows for the trees: the hub's torii crow, lifted a little and rim-lit from the moon (top right) so it reads against the night sky.
function crows() {
  const SRC = path.join(__dirname, "..", "..", "assets", "backgrounds", "hub", "gates", "torii", "crow"), out = [];
  fs.mkdirSync(path.join(OUT, "crow"), { recursive: true });
  for (const f of fs.readdirSync(SRC).filter(f => /^(idle|appear)_(left|right)_\d+\.png$/.test(f)).sort()) {
    const im = png.decode(path.join(SRC, f)), c = canvas(im.w, im.h);
    for (let i = 0; i < im.w * im.h; i++) { const a = im.data[i * 4 + 3]; if (!a) continue; const x = i % im.w, y = Math.floor(i / im.w); set(c, x, y, [0, 1, 2].map(k => Math.min(255, Math.round(im.data[i * 4 + k] * 1.5 + 22))).concat([a])); }
    for (let i = 0; i < im.w * im.h; i++) { const x = i % im.w, y = Math.floor(i / im.w); if (!im.data[i * 4 + 3]) continue; const up = y === 0 || !im.data[((y - 1) * im.w + x) * 4 + 3], rt = x === im.w - 1 || !im.data[(y * im.w + x + 1) * 4 + 3]; if (up || rt) { const o = get(c, x, y); set(c, x, y, mix(o, [170, 176, 190], 0.45).concat([o[3]]).slice(0, 4)); } }
    out.push(save(c, "crow/" + f));
  }
  return out;
}

// ---- Write ------------------------------------------------------------------------------------------------------------------
const files = {};
files.sky = save(sky(), "sky.png");
files.clouds = save(clouds(), "clouds.png");
files.far = save(far(), "far.png");
const mo = moon(); files.moon = save(mo.c, "moon.png"); files.moonHalo = save(mo.h, "moon_halo.png");
files.mid = save(mid(), "mid.png");
files.graveOpen = save(graveOpen(), "grave_open.png");
files.graveGlow = []; for (let f = 0; f < 8; f++) files.graveGlow.push(save(graveGlow(f, 8), "grave_glow_" + f + ".png"));
const da = dais(); files.dais = save(da.c, "dais.png"); files.daisGlow = save(da.g, "dais_glow.png");
const gr = ground(); files.ground = save(gr.c, "ground.png"); files.groundGlow = save(gr.g, "ground_glow.png");
files.crows = crows();
files.flame = []; for (let f = 0; f < 6; f++) files.flame.push(save(flame(f, 6), "flame_" + f + ".png"));
// The arena's old pieces, drawn here before (tools/fx/necro_arena.js): the floor and the moon's halo stay.
if (require.main === module) console.log("necro_graveyard: arena art written to assets/Enemies/Necromancer/arena/");
module.exports = { files, TORCHES, BRAZIERS, DAIS, MID_H, BASE, GRAVE };
