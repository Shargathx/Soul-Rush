// Draws the Necromancer's gate for the hub: 128x128 pixel art (the hub draws gates at 2x), in the style of gates_new.js, with a small
// loop in every state:
//   inactive  (8 frames, 0.15 s)  an empty dark doorway: the candles flicker amber, a little green mist creeps along the threshold,
//                                 the ivy sways and the raven on the skull's horn blinks and tilts its head.
//   active    (12 frames, 0.1 s)  the portal: a vortex of sickly green soul-fire with wisps rising and a faint face in it; the candles
//                                 burn green, the runes carved down the pillars and the skull's eyes pulse.
//   completed (8 frames, 0.15 s)  the doorway barred by a wrought-iron grille with a padlock; the candles are out and smoke curls up
//                                 from them; the raven stays.
// The door is a crypt arch from his Gothic Graveyard: mossy, cracked grave-stone on two buttressed pillars with rune grooves, a horned
// skull for the keystone, a row of skulls in niches along the lintel, ivy hanging from the arch, a cobweb in its corner, candles on the
// pillar ledges, a leaning headstone on the left and a little pile of skulls on the right.
// Output: assets/backgrounds/hub/necro_gate/{inactive_00..07, active_00..11, completed_00..07}.png
// Run: node tools/hub/necro_gate.js, then node tools/hub/build.js
const fs = require("fs");
const path = require("path");
const png = require("../bosses/png.js");

const W = 128, H = 128;
const COUNT = { inactive: 8, active: 24, completed: 8 };
const ROOT = path.join(__dirname, "..", "..");
const DIR = "assets/backgrounds/hub/necro_gate/";

// ---- A little canvas (the same helpers as gates_new.js) ---------------------------------------------------------------------
function canvas() { return { w: W, h: H, data: Buffer.alloc(W * H * 4) }; }
const set = (c, x, y, col) => { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= W || y >= H) return; const p = (y * W + x) * 4; c.data[p] = col[0]; c.data[p + 1] = col[1]; c.data[p + 2] = col[2]; c.data[p + 3] = col.length > 3 ? col[3] : 255; };
const get = (c, x, y) => { if (x < 0 || y < 0 || x >= W || y >= H) return [0, 0, 0, 0]; const p = (y * W + x) * 4; return [c.data[p], c.data[p + 1], c.data[p + 2], c.data[p + 3]]; };
const rect = (c, x0, y0, x1, y1, col) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) set(c, x, y, col); };
const line = (c, x0, y0, x1, y1, col) => { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1); for (let i = 0; i <= n; i++) set(c, x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, col); };
const disc = (c, cx, cy, r, col) => { for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r + 0.5) set(c, x, y, col); };
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const hash = (x, y, s = 0) => { let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function outline(c, col) {
  const add = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (get(c, x, y)[3] === 0 && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => get(c, x + dx, y + dy)[3] > 0)) add.push([x, y]);
  for (const [x, y] of add) set(c, x, y, col);
}
function over(dst, src) { for (let i = 0; i < W * H; i++) { const a = src.data[i * 4 + 3]; if (!a) continue; for (let k = 0; k < 4; k++) dst.data[i * 4 + k] = src.data[i * 4 + k]; } }

// ---- Palette ------------------------------------------------------------------------------------------------------------------
const STONE = [[176, 178, 168], [138, 140, 132], [104, 108, 102], [74, 78, 76], [48, 52, 54]];   // light to dark grave-stone
const MOSS = [[110, 140, 78], [70, 102, 56], [44, 70, 44]];
const BONE = [[236, 228, 204], [200, 190, 160], [150, 140, 116], [96, 88, 74]];
const SOUL = [[230, 255, 220], [150, 250, 160], [80, 220, 120], [36, 150, 80], [16, 70, 44], [8, 28, 22]]; // bright to deep green
const FLAME = [[255, 240, 180], [255, 190, 90], [220, 120, 50]];
const IRON = [[92, 96, 104], [58, 60, 68], [34, 36, 42]];
const WEB = [200, 205, 210, 150];
const SMOKE = [[150, 150, 160, 170], [120, 120, 132, 120], [100, 100, 110, 70]];
const INK = [16, 18, 22];

// The doorway: a round arch (a half circle on two jambs).
const DOOR = { x0: 42, x1: 86, y0: 64, y1: 118, apex: 42 };
const AC = { x: 63.5, y: 64 };                                                                    // the arch's centre
const inDoor = (x, y) => { if (x < DOOR.x0 || x >= DOOR.x1 || y >= DOOR.y1) return false; if (y >= DOOR.y0) return true; return Math.hypot(x - AC.x, y - AC.y) < 22; };
const ringR = (x, y) => Math.hypot(x - AC.x, y - AC.y);
// ---- The bone gate -------------------------------------------------------------------------------------------------------------
// Dark carved stone with glowing runes, ringed and heaped with skulls and bones, green soul-fire burning at its sides.
const DARK = [[92, 102, 96], [66, 74, 72], [46, 52, 52], [32, 36, 38], [20, 22, 24]];             // light to dark: the gate's black stone
const SKULL = [".#####.", "#######", "#..#..#", "###.###", ".#####.", ".#.#.#."];
function skull(c, x0, y0, eye) {
  const old = hash(x0, y0, 77), tone = k => old < 0.3 ? mix(BONE[k], BONE[3], 0.3) : BONE[k];
  SKULL.forEach((row, y) => { for (let x = 0; x < 7; x++) {
    if (row[x] === "#") set(c, x0 + x, y0 + y, tone(y === 0 || x === 0 ? 0 : x === 6 || y >= 4 ? 2 : 1));
    else if (y >= 2 && y <= 3 && x > 0 && x < 6) set(c, x0 + x, y0 + y, eye || INK);
  } });
}
function bone(c, x0, y0, x1, y1) { line(c, x0, y0, x1, y1, BONE[1]); line(c, x0, y0 + 1, x1, y1 + 1, BONE[2]); for (const [x, y] of [[x0, y0], [x1, y1]]) disc(c, x, y, 1.4, BONE[0]); }
// A rune: a little 3x4 glyph picked by `seed`.
const GLYPHS = ["###.#.###...", "#.##.#####..", ".#.###.#..#.", "#..##.#..#.#", "##..#..#.##.", ".#.#.#.#.###", "#.#.#.###.#.", "###..#..#..#"];
function rune(c, x0, y0, seed, col) { const g = GLYPHS[seed % GLYPHS.length]; for (let i = 0; i < 12; i++) if (g[i] === "#") set(c, x0 + (i % 3), y0 + Math.floor(i / 3), col); }
function stone(x, y, seed) { const n = hash(x, y, seed); return n < 0.15 ? DARK[3] : n > 0.92 ? DARK[1] : DARK[2]; }
function frame(state, f, n) {
  const c = canvas(), awake = state === "active", sealed = state === "completed", ph = f / n;
  const pulse = 0.5 + 0.5 * Math.sin(ph * Math.PI * 2);
  const glow = awake ? 0.6 + 0.4 * pulse : state === "inactive" ? 0.28 + 0.1 * pulse : 0;     // how bright the runes burn
  const runeCol = k => glow ? mix(DARK[3], SOUL[glow > 0.85 && k ? 0 : 1], glow) : DARK[4];
  const eye = awake ? SOUL[pulse > 0.5 ? 0 : 1] : state === "inactive" ? SOUL[3] : null;
  // The base slab.
  for (let y = 117; y < 123; y++) for (let x = 18; x < 110; x++) set(c, x, y, y === 117 ? DARK[1] : y === 122 ? DARK[4] : stone(x, y, 1));
  // The arch: an outer ring of black stone (blocks), the rune band inside it.
  for (let y = 14; y < 66; y++) for (let x = 20; x < 108; x++) {
    const r = ringR(x, y); if (y >= 64 || r < 22 || r >= 38) continue;
    if (r < 28) { set(c, x, y, r < 23 ? DARK[1] : DARK[3]); continue; }                       // the rune band (its edge lit)
    const a = Math.atan2(y - AC.y, x - AC.x), seg = Math.floor((a + Math.PI) / (Math.PI / 9));
    const edge = Math.abs(((a + Math.PI) / (Math.PI / 9)) % 1) < 0.08 || r >= 37 || r < 29;
    set(c, x, y, edge ? DARK[4] : r < 31 ? DARK[1] : stone(x, y, seg));
  }
  // The runes round the band: they burn green, a wave running over them while the gate is awake.
  for (let i = 0; i < 9; i++) { const a = Math.PI + (i + 0.5) / 9 * Math.PI, x = Math.round(AC.x + Math.cos(a) * 25 - 1), y = Math.round(AC.y + Math.sin(a) * 25 - 2); rune(c, x, y, i * 3 + 1, runeCol(Math.abs(((ph * 2) % 1) - i / 9) < 0.15)); }
  // The pillars: jambs of black stone with a rune panel, a skull capital and crossed bones.
  for (const [x0, x1, s] of [[24, 42, 0], [86, 104, 1]]) {
    for (let y = 64; y < 117; y++) for (let x = x0; x < x1; x++) set(c, x, y, x === x0 || y === 64 ? DARK[1] : x === x1 - 1 ? DARK[4] : stone(x, y, 5 + s));
    // the rune band carries on down the inner side of each jamb
    const bx0 = s ? x0 : x1 - 6;
    for (let y = 64; y < 116; y++) for (let x = bx0; x < bx0 + 6; x++) set(c, x, y, x === (s ? bx0 + 5 : bx0) ? DARK[4] : DARK[3]);
    for (let k = 0; k < 7; k++) rune(c, bx0 + 1 + (s ? 1 : 0), 67 + k * 7, k * 5 + s * 2 + 2, runeCol(Math.abs(((ph * 2) % 1) - (1 - k / 7)) < 0.15));
    const px = s ? x0 + 6 : x0;                                                                       // the outer face
    // capital: a stone block with a skull carved in it
    rect(c, px - 2, 62, px + 14, 72, DARK[2]); rect(c, px - 2, 62, px + 14, 63, DARK[0]); rect(c, px - 2, 71, px + 14, 72, DARK[4]);
    skull(c, px + 3, 64, eye);
    // crossed bones, then a rune panel
    bone(c, px, 77, px + 11, 89); bone(c, px + 11, 77, px, 89);
    rect(c, px + 2, 94, px + 10, 112, DARK[4]); rect(c, px + 3, 95, px + 9, 111, DARK[3]);
    for (let k = 0; k < 3; k++) rune(c, px + 5, 97 + k * 5, k * 7 + s * 3, runeCol(k === Math.floor(ph * 3)));
  }
  // The keystone: a horned skull over a green sigil.
  const kx = 63.5, ky = 20;
  rect(c, 56, 26, 72, 36, DARK[3]); rect(c, 57, 27, 71, 35, DARK[2]);
  const sig = glow ? mix(DARK[3], SOUL[awake && pulse > 0.6 ? 0 : 1], glow) : DARK[4];
  line(c, 60, 29, 64, 33, sig); line(c, 68, 29, 64, 33, sig); set(c, 64, 30, sig); set(c, 64, 31, sig); line(c, 61, 33, 67, 33, sig);
  keystone(c, kx, ky, eye, ph);
  // Skulls round the outside of the arch, bones between them. (The crow on the arch is the torii's, Hub_Crypt_Crow in tools/hub/hub.js.)
  for (let i = 0; i < 16; i++) {
    const a = Math.PI + (i + 0.5) / 16 * Math.PI; if (i >= 6 && i <= 9) continue;                 // the keystone sits at the top
    if (i % 4 === 1) { const b = a + 0.1; bone(c, Math.round(AC.x + Math.cos(b) * 38), Math.round(AC.y + Math.sin(b) * 38), Math.round(AC.x + Math.cos(b) * 46), Math.round(AC.y + Math.sin(b) * 46)); }
  }
  for (let i = 0; i < 16; i++) {
    const a = Math.PI + (i + 0.5) / 16 * Math.PI; if (i >= 7 && i <= 8) continue;
    const r = i % 2 ? 39 : 41, x = Math.round(AC.x + Math.cos(a) * r - 3.5), y = Math.round(AC.y + Math.sin(a) * r - 3);
    skull(c, x, y, null);
  }
  // Heaps of skulls and bones at the feet, outside each jamb and spilling into the doorway's corners.
  for (const [hx, dir] of [[18, 1], [110, -1]]) {
    bone(c, hx - 6 * dir, 104, hx - 2 * dir, 116); bone(c, hx + 8 * dir, 110, hx + 18 * dir, 106);
    for (const [dx, dy] of [[-8, 110], [-1, 110], [6, 111], [-5, 104], [2, 105], [-2, 99]]) skull(c, hx + dx * dir - 3, dy, null);
  }
  for (const [x, y] of [[43, 111], [78, 111]]) skull(c, x, y, null);
  outline(c, INK);
  // Soul-fire licking up the outer sides of the jambs: tongues of green flame that flicker round the loop (bright awake, faint inert, out once sealed).
  if (!sealed) for (const [fx, s] of [[21, -1], [106, 1]]) {
    const strength = awake ? 1 : 0.5;
    for (let y = 60; y < 104; y++) {
      const t3 = (104 - y) / 44;                                                                   // 0 at the root, 1 at the tip
      const lick = Math.sin(y * 0.35 - ph * Math.PI * 2 * 3 + s) * 0.5 + Math.sin(y * 0.17 + ph * Math.PI * 2 * 2) * 0.5;
      const w = Math.max(0, (1 - t3 / strength) * 7 + lick * 2);
      for (let k = 0; k < w; k++) {
        const x = fx + s * k, edge = k > w - 1.5, hot = k < w * 0.35;
        if (hash(x, y, f) < t3 * 0.5) continue;                                                      // ragged, thinning to the tip
        const col = edge ? SOUL[3] : hot ? SOUL[awake ? 0 : 1] : SOUL[awake ? 1 : 2];
        set(c, x, y, awake ? col : mix(col, [10, 20, 16], 0.4));
      }
    }
    for (let k = 0; k < 4; k++) { const p = (ph * 2 + k / 4) % 1, x = fx + s * (2 + Math.round(Math.sin(p * 7 + k) * 3)), y = 62 - p * 20; if (awake || k < 2) set(c, x, y, SOUL[p < 0.5 ? 1 : 2]); }   // sparks
  }
  if (sealed) grille(c);
  return c;
}
// The keystone: a big horned skull, lit from the top left: a domed crown, deep slanted sockets, a nose hole, cheekbones,
// upper teeth and a lower jaw, and ridged horns that sweep out and curl up to points.
function keystone(c, kx, ky, eye, ph) {
  for (const s of [-1, 1]) for (let i = 0; i <= 20; i++) {
    const t2 = i / 20, hx = kx + s * (5.5 + 8 * Math.sin(t2 * Math.PI * 0.62)), hy = ky - 1 - 14 * t2 + 3 * t2 * t2, r = 2.3 - 1.9 * t2;
    const ridge = i % 4 === 0, lit = s < 0;
    disc(c, hx, hy, r, ridge ? BONE[3] : t2 > 0.7 ? BONE[lit ? 0 : 1] : BONE[lit ? 1 : 2]);
  }
  for (let y = ky - 8; y <= ky + 11; y++) for (let x = Math.floor(kx - 9); x <= kx + 9; x++) {
    const dx = (x - kx) / 8, dy = (y - ky) / 7.5;
    let inside = y <= ky + 3 ? dx * dx + dy * dy <= 1 : Math.abs(x - kx) <= 7 - (y - ky - 3) * 0.6;   // the crown, then the face narrowing to the jaw
    if (!inside) continue;
    const light = -(dx + dy * 1.2);
    let col = light > 0.9 ? BONE[0] : light > -0.2 ? BONE[1] : light > -0.9 ? BONE[2] : BONE[3];
    if (y === ky + 7 || (y >= ky + 8 && Math.abs(x - kx) > 4.5)) col = INK;                     // the gap under the cheekbones, the jaw's corners
    set(c, x, y, col);
  }
  // sockets: slanted under a heavy brow, a glow deep inside
  for (const s of [-1, 1]) for (let y = ky - 1; y <= ky + 3; y++) for (let x = Math.round(kx + s * 1.5); Math.abs(x - kx) <= 6; x += s) {
    const ex = Math.abs(x - kx) - 3.7, ey = y - ky - 1.2 - (Math.abs(x - kx) - 3.7) * 0.35 * 1;
    if (ex * ex / 5.5 + ey * ey / 2.6 <= 1) set(c, x, y, INK);
  }
  if (eye) for (const s of [-1, 1]) { set(c, kx + s * 3.5, ky + 1, eye); set(c, kx + s * 3.5 + s, ky + 1, SOUL[3]); }
  // the nose: an upside-down heart of shadow
  set(c, kx - 0.5, ky + 4, INK); set(c, kx + 0.5, ky + 4, INK); set(c, kx, ky + 5, INK); set(c, kx - 1, ky + 4, BONE[3]); set(c, kx + 1, ky + 4, BONE[3]);
  // teeth, upper and lower
  for (let x = Math.round(kx) - 4; x <= Math.round(kx) + 4; x++) { set(c, x, ky + 6, (x & 1) ? BONE[0] : BONE[2]); if (Math.abs(x - kx) < 4) set(c, x, ky + 8, (x & 1) ? BONE[1] : BONE[3]); }
  rect(c, Math.round(kx) - 3, ky + 9, Math.round(kx) + 4, ky + 11, BONE[2]); rect(c, Math.round(kx) - 3, ky + 10, Math.round(kx) + 4, ky + 11, BONE[3]);
  // a crack down from the crown
  line(c, kx + 2, ky - 7, kx + 3, ky - 4, BONE[3]); line(c, kx + 3, ky - 4, kx + 2, ky - 2, BONE[3]);
}
// The seal: a wrought-iron grille across the arch, spiked bars, a chain and a padlock.
function grille(c) {
  for (let x = DOOR.x0 + 3; x < DOOR.x1 - 1; x += 6) for (let y = DOOR.apex; y < DOOR.y1; y++) if (inDoor(x, y) && inDoor(x, y - 3)) { set(c, x, y, IRON[1]); set(c, x - 1, y, IRON[0]); }
  for (const y of [66, 92, 112]) for (let x = DOOR.x0; x < DOOR.x1; x++) if (inDoor(x, y)) { set(c, x, y, IRON[1]); set(c, x, y + 1, IRON[2]); }
  for (let x = DOOR.x0 + 3; x < DOOR.x1 - 1; x += 6) { let y = DOOR.apex; while (y < DOOR.y1 && !(inDoor(x, y) && inDoor(x, y - 3))) y++; set(c, x, y - 1, IRON[0]); set(c, x - 1, y - 2, IRON[0]); }
  for (let i = 0; i < 14; i++) { const x = 50 + i * 2, y = 78 + Math.round(Math.sin(i / 13 * Math.PI) * 6); rect(c, x, y, x + 2, y + 2, i % 2 ? IRON[0] : IRON[1]); }
  rect(c, 61, 84, 67, 90, [120, 104, 60]); rect(c, 61, 84, 67, 85, [170, 150, 90]); set(c, 64, 87, INK);
}

// ---- The doorway --------------------------------------------------------------------------------------------------------------
function portal(state, f, n) {
  const c = canvas(), o = DOOR, ph = f / n * Math.PI * 2;
  for (let y = o.apex; y < o.y1; y++) for (let x = o.x0; x < o.x1; x++) {
    if (!inDoor(x, y)) continue;
    const t = (y - o.apex) / (o.y1 - o.apex);
    let col = mix([10, 14, 16], [20, 28, 26], t);
    if (state === "inactive" && y > 100) {
      // Mist creeping along the threshold: blobs that drift right round the loop.
      const k = Math.sin((x - f / n * 44) * 0.28) * 0.5 + Math.sin((x + f / n * 44) * 0.13 + 2) * 0.5, d = (y - 100) / 18;
      const BAY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5], m = (k + d * 0.9) * 2.2 + (BAY[(y & 3) * 4 + (x & 3)] / 16 - 0.5);
      const MIST = [col, [14, 32, 28], [20, 50, 40], [32, 74, 56]]; col = MIST[Math.max(0, Math.min(3, Math.floor(m)))];
    }
    if (state === "active") {
      // A slow vortex of dark soul-mist, like the torii's night sky: three spiral arms that turn a third of a turn round the loop
      // (so the loop is seamless), soft texture, dithered, darkest at the rim.
      const dx = x - 63.5, dy = (y - 80) * 0.85, r = Math.hypot(dx, dy) + 0.5, a = Math.atan2(dy, dx), s = a - 0.8 * Math.log(r) + ph / 3;
      let v = 0.5 + 0.24 * Math.sin(3 * s + r * 0.12) + 0.14 * Math.sin(6 * s - r * 0.31 + 1) + 0.08 * Math.sin(9 * s + r * 0.5 + 2) + (hash(x >> 1, y >> 1, 41) - 0.5) * 0.16;
      v *= (0.45 + 0.55 * Math.max(0, 1 - r / 42)) * Math.min(1, r / 12);
      const NEB = [[6, 9, 10], [12, 24, 24], [20, 42, 38], [32, 66, 54], [52, 108, 82], [96, 170, 126]];
      const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
      const lv = Math.max(0, Math.min(5, v * 5.2 + (BAYER[(y & 3) * 4 + (x & 3)] / 16 - 0.5) * 0.9));
      col = NEB[Math.floor(lv)];
    }
    set(c, x, y, state === "completed" ? mix(col, [4, 6, 8], 0.4) : col);
  }
  if (state === "active") {
    // Souls drawn into the vortex: motes that spiral inward and fade, each starting again at the rim (seamless round the loop).
    for (let i = 0; i < 14; i++) {
      const p = (f / n + i / 14) % 1, r = 26 * (1 - p) + 2, a = i * 2.4 - p * 5 - (f / n) * Math.PI * 2 / 3;
      const x = Math.round(63.5 + Math.cos(a) * r), y = Math.round(80 + Math.sin(a) * r / 0.85);
      if (!inDoor(x, y)) continue;
      set(c, x, y, p < 0.6 ? SOUL[1] : SOUL[2]);
      if (p < 0.35) set(c, x + Math.round(Math.sin(a)), y - Math.round(Math.cos(a)), SOUL[3]);
    }
    for (let i = 0; i < 6; i++) { const x = 46 + ((i * 37) % 36), y = 50 + ((i * 53) % 62); if (inDoor(x, y) && (f + i * 3) % 8 < 2) set(c, x, y, [180, 230, 210]); }   // a few twinkles
  }
  return c;
}

// ---- Write the gate ---------------------------------------------------------------------------------------------------------
const files = [];
fs.mkdirSync(path.join(ROOT, DIR), { recursive: true });
for (const f of fs.readdirSync(path.join(ROOT, DIR))) if (f.endsWith(".png")) fs.unlinkSync(path.join(ROOT, DIR, f));   // frame counts may have changed
for (const state of Object.keys(COUNT)) for (let f = 0; f < COUNT[state]; f++) {
  const c = canvas(); over(c, portal(state, f, COUNT[state])); over(c, frame(state, f, COUNT[state]));
  const rel = DIR + state + "_" + String(f).padStart(2, "0") + ".png"; png.encode(c, path.join(ROOT, rel)); files.push(rel);
}
console.log("necro_gate: " + files.length + " frames written to " + DIR);
module.exports = { files, COUNT };
