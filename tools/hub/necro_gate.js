// Draws the Necromancer's gate for the hub: 128x128 pixel art (the hub draws gates at 2x), in the style of gates_new.js. A gate of white
// bone built round a great skull (the user, 2026-12-08: skull-oriented, white bone): the doorway is the skull's mouth under its upper
// teeth, framed by an arch of ribs, on two pillars of stacked vertebrae with small skulls for capitals, a ring of skulls round the arch
// and heaps of skulls and bones at its feet. Each state loops:
//   inactive  (8 frames, 0.15 s)  CLOSED: long fangs interlock across the mouth, the sockets hold a dim green ember, a little mist
//                                 creeps along the threshold and faint soul-fire licks the pillars.
//   active    (24 frames, 0.1 s)  OPEN: the fangs have drawn back, a vortex of green soul-mist turns in the mouth with souls drawn in,
//                                 the eyes blaze and the soul-fire burns high.
//   completed (8 frames, 0.15 s)  the mouth barred with femurs lashed together, the eyes dark, a crack across the crown; dust drifts down.
// A torii crow perches on the skull right of the great skull (95, 35: Hub_Crypt_Crow in tools/hub/hub.js).
// Output: assets/backgrounds/hub/necro_gate/{inactive_00..07, active_00..23, completed_00..07}.png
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
const SOUL = [[230, 255, 220], [150, 250, 160], [80, 220, 120], [36, 150, 80], [16, 70, 44], [8, 28, 22]]; // bright to deep green
const INK = [16, 18, 22];

// The doorway: a round arch (a half circle on two jambs).
const DOOR = { x0: 42, x1: 86, y0: 64, y1: 118, apex: 42 };
const AC = { x: 63.5, y: 64 };                                                                    // the arch's centre
const inDoor = (x, y) => { if (x < DOOR.x0 || x >= DOOR.x1 || y >= DOOR.y1) return false; if (y >= DOOR.y0) return true; return Math.hypot(x - AC.x, y - AC.y) < 22; };
const ringR = (x, y) => Math.hypot(x - AC.x, y - AC.y);
// ---- The bone gate -------------------------------------------------------------------------------------------------------------
const BW = [[250, 247, 236], [228, 221, 202], [194, 184, 162], [146, 136, 116], [92, 84, 72]];        // white bone, light to dark
const SLAB = [[206, 200, 186], [170, 164, 152], [132, 128, 120], [96, 92, 88]];                   // the pale bone-stone base
const ROPE = [[150, 112, 70], [104, 74, 44]];
const SKULL = [".#####.", "#######", "#..#..#", "###.###", ".#####.", ".#.#.#."];
// A small skull (7x6), lit from the top left; `eye` lights its sockets.
function skull(c, x0, y0, eye) {
  const old = hash(x0, y0, 77), tone = k => old < 0.3 ? BW[Math.min(4, k + 1)] : BW[k];
  SKULL.forEach((row, y) => { for (let x = 0; x < 7; x++) {
    if (row[x] === "#") set(c, x0 + x, y0 + y, tone(y === 0 || x === 0 ? 0 : x === 6 || y >= 4 ? 2 : 1));
    else if (y >= 2 && y <= 3 && x > 0 && x < 6) set(c, x0 + x, y0 + y, eye || INK);
  } });
}
// A bone: a shaft with knobbed ends; a thick one (a femur) is a 4 px shaft with bigger knobs.
function bone(c, x0, y0, x1, y1, thick) {
  if (thick) { line(c, x0, y0 - 1, x1, y1 - 1, BW[0]); line(c, x0 + 1, y0 - 1, x1 + 1, y1 - 1, BW[0]); line(c, x0, y0 + 2, x1, y1 + 2, BW[3]); line(c, x0 + 1, y0 + 2, x1 + 1, y1 + 2, BW[3]); }
  line(c, x0, y0, x1, y1, BW[1]); line(c, x0, y0 + 1, x1, y1 + 1, BW[2]); if (thick) { line(c, x0 + 1, y0, x1 + 1, y1, BW[1]); line(c, x0 + 1, y0 + 1, x1 + 1, y1 + 1, BW[2]); }
  const k = thick ? 2.4 : 1.5;
  for (const [x, y] of [[x0, y0], [x1, y1]]) { disc(c, x - 1, y, k, BW[0]); disc(c, x + 1, y + 1, k, BW[1]); }
}
// A fang hanging from (x, y0) down to y1 (or rising, if y1 < y0): `root` px wide at the root, curving in to a point, lit on its left.
function fang(c, x, y0, y1, root) {
  const n = Math.abs(y1 - y0), dir = Math.sign(y1 - y0) || 1, half = (root || 4) / 2;
  for (let i = 0; i <= n; i++) {
    const t = i / (n + 1), w = Math.max(0.5, half * Math.sqrt(1 - t)), y = y0 + dir * i;
    const l = Math.round(x - w), r = Math.round(x + w) - 1;
    for (let px = l; px <= Math.max(l, r); px++) set(c, px, y, px === l ? BW[0] : px === r ? BW[3] : px - l < (r - l) / 2 ? BW[1] : BW[2]);
  }
}
// The top of the doorway at column x (the arch's inner rim).
const rimY = x => AC.y - Math.sqrt(Math.max(0, 22 * 22 - (x - AC.x) ** 2));

function frame(state, f, n) {
  const c = canvas(), awake = state === "active", sealed = state === "completed", ph = f / n;
  const pulse = 0.5 + 0.5 * Math.sin(ph * Math.PI * 2);
  // The base: a slab of pale bone-stone, skulls set into its face.
  for (let y = 117; y < 123; y++) for (let x = 16; x < 112; x++) { const n2 = hash(x, y, 3); set(c, x, y, y === 117 ? SLAB[0] : y === 122 ? SLAB[3] : n2 < 0.12 ? SLAB[2] : SLAB[1]); }
  for (const x of [20, 100]) skull(c, x, 117, null);
  // The arch: three ribs over the doorway, each a band of bone with a dark gap between, the outer one jointed like a spine.
  for (let y = 18; y < 66; y++) for (let x = 20; x < 108; x++) {
    const r = ringR(x, y); if (y >= 64 || r < 22 || r >= 38) continue;
    const a = Math.atan2(y - AC.y, x - AC.x), lit = -Math.cos(a + 0.6);                          // lit from the top left
    let col;
    if (r < 23 || (r >= 27 && r < 28) || (r >= 31.5 && r < 32.5)) col = BW[4];                // the gaps between the ribs
    else if (r < 27) col = r < 24 ? BW[2] : lit > 0.2 ? BW[0] : BW[1];
    else if (r < 31.5) col = r < 29 ? BW[1] : lit > 0.3 ? BW[1] : BW[2];
    else { const seg = ((a + Math.PI) / (Math.PI / 14)) % 1; col = seg < 0.12 ? BW[4] : r >= 37 ? BW[3] : lit > 0 ? BW[0] : BW[1]; }
    set(c, x, y, col);
  }
  // The pillars: stacked vertebrae, each a rounded block with a spur pointing out, the gaps dark.
  for (const [x0, x1, s] of [[26, 42, -1], [86, 102, 1]]) {
    for (let y = 64; y < 117; y++) {
      const k = (y - 64) % 7, gap = k === 6;
      for (let x = x0; x < x1; x++) {
        const corner = (k === 0 || k === 5) && (x === x0 || x === x1 - 1);
        if (corner) continue;
        set(c, x, y, gap ? BW[4] : k === 0 ? BW[0] : k === 5 ? BW[3] : x === x0 ? BW[0] : x === x1 - 1 ? BW[3] : (x - x0) < 5 ? BW[1] : BW[2]);
      }
      if (k >= 1 && k <= 4) { const ox = s < 0 ? x0 - 1 : x1, len = 4 - Math.abs(k - 2.5); for (let i = 0; i < len; i++) set(c, ox + s * i, y, k < 3 ? BW[1] : BW[2]); }
    }
    // the capital: a small skull, doubled in size, on a bone plate
    rect(c, x0 - 1, 61, x1 + 1, 64, BW[1]); rect(c, x0 - 1, 63, x1 + 1, 64, BW[3]);
    const sx = Math.round((x0 + x1) / 2) - 7, sy = 48;
    SKULL.forEach((row, y) => { for (let x = 0; x < 7; x++) {
      const col = row[x] === "#" ? (y === 0 || x === 0 ? BW[0] : x === 6 || y >= 4 ? BW[2] : BW[1]) : y >= 2 && y <= 3 && x > 0 && x < 6 ? (awake ? SOUL[pulse > 0.5 ? 1 : 2] : state === "inactive" ? SOUL[4] : INK) : null;
      if (col) rect(c, sx + x * 2, sy + y * 2, sx + x * 2 + 2, sy + y * 2 + 2, col);
    } });
  }
  // The ring of skulls round the outside of the arch (the crow perches on the one at i = 12), crossed bones between some.
  for (let i = 0; i < 16; i++) {
    const a = Math.PI + (i + 0.5) / 16 * Math.PI; if (i >= 6 && i <= 9) continue;                 // the great skull sits at the top
    if (i % 4 === 1) { const b = a + 0.1; bone(c, Math.round(AC.x + Math.cos(b) * 37), Math.round(AC.y + Math.sin(b) * 37), Math.round(AC.x + Math.cos(b) * 45), Math.round(AC.y + Math.sin(b) * 45)); }
  }
  for (let i = 0; i < 16; i++) {
    const a = Math.PI + (i + 0.5) / 16 * Math.PI; if (i >= 6 && i <= 9) continue;
    const r = i % 2 ? 39 : 41, x = Math.round(AC.x + Math.cos(a) * r - 3.5), y = Math.round(AC.y + Math.sin(a) * r - 3);
    skull(c, x, y, null);
  }
  // The mouth's teeth: fangs hanging from the arch's rim and rising from the threshold. Closed, they are long and interlock across the
  // doorway; open, they are drawn back to stubs; barred, they are stubs and the femurs do the closing.
  const closed = state === "inactive";
  for (let i = 0; i < 6; i++) {                                                                    // upper: 6 fangs, the middle two longest
    const x = 46.5 + i * 7, top = Math.ceil(rimY(x)) - 1, mid = Math.abs(x - AC.x) / 18;
    const reach = closed ? 96 - mid * 16 : top + 8 - mid * 3;
    fang(c, Math.round(x), top, Math.max(top + 4, Math.round(reach)), closed ? 7 : 5);
  }
  for (let i = 0; i < 5; i++) {                                                                    // lower: 5 fangs, in the gaps between the upper ones
    const x = 50 + i * 7, mid = Math.abs(x - AC.x) / 18, reach = closed ? 84 + mid * 12 : 108 + mid * 2;
    fang(c, Math.round(x), 116, Math.round(reach), closed ? 7 : 5);
  }
  // The great skull, the gate's crown: its upper teeth are the top of the mouth.
  greatSkull(c, 63.5, 27, state, ph, pulse);
  // Heaps of skulls and bones at the feet, outside each pillar.
  for (const [hx, dir] of [[18, 1], [110, -1]]) {
    bone(c, hx - 6 * dir, 104, hx - 2 * dir, 116); bone(c, hx + 8 * dir, 112, hx + 18 * dir, 108);
    for (const [dx, dy] of [[-8, 110], [-1, 111], [-5, 104], [-2, 98]]) skull(c, hx + dx * dir - 3, dy, null);
  }
  if (sealed) bars(c);
  outline(c, INK);
  // Soul-fire licking up the outer sides of the pillars: high and bright open, low and faint closed, out once barred.
  if (!sealed) for (const [fx, s] of [[23, -1], [105, 1]]) {
    const strength = awake ? 1 : 0.45;
    for (let y = 60; y < 104; y++) {
      const t3 = (104 - y) / 44, lick = Math.sin(y * 0.35 - ph * Math.PI * 2 * 3 + s) * 0.5 + Math.sin(y * 0.17 + ph * Math.PI * 2 * 2) * 0.5;
      const w = Math.max(0, (1 - t3 / strength) * 6 + lick * 2);
      for (let k = 0; k < w; k++) {
        const x = fx + s * k, edge = k > w - 1.5, hot = k < w * 0.35;
        if (hash(x, y, f) < t3 * 0.5) continue;
        const col = edge ? SOUL[3] : hot ? SOUL[awake ? 0 : 1] : SOUL[awake ? 1 : 2];
        set(c, x, y, awake ? col : mix(col, [10, 20, 16], 0.45));
      }
    }
  }
  // Barred: dust sifting down from the crack.
  if (sealed) for (let k = 0; k < 3; k++) { const p = (ph + k / 3) % 1; set(c, 70 + k * 2, 22 + Math.round(p * 24), [214, 206, 186, Math.round(200 * (1 - p))]); }
  return c;
}
// The great skull: a broad dome lit from the top left, deep sockets with the gate's eyes in them, a nose hole, cheekbones, and a row of
// upper teeth along its bottom edge (the top of the mouth).
function greatSkull(c, kx, ky, state, ph, pulse) {
  for (let y = ky - 18; y <= ky + 17; y++) for (let x = Math.floor(kx - 21); x <= kx + 21; x++) {
    const dx = (x - kx) / 20, dy = (y - ky) / 17;
    const inside = y <= ky + 5 ? dx * dx + dy * dy <= 1 : Math.abs(x - kx) <= 17 - (y - ky - 5) * 0.9;   // the dome, then the face narrowing
    if (!inside || y > ky + 15) continue;
    const light = -(dx * 0.8 + dy * 1.1);
    set(c, x, y, light > 0.75 ? BW[0] : light > -0.15 ? BW[1] : light > -0.8 ? BW[2] : BW[3]);
  }
  // the brow ridge and the temples' shading
  for (let x = Math.round(kx) - 15; x <= kx + 15; x++) set(c, x, ky - 1, Math.abs(x - kx) < 3 ? BW[1] : BW[0]);
  for (const s of [-1, 1]) for (let y = ky - 6; y <= ky + 8; y++) set(c, Math.round(kx + s * (18 - Math.max(0, y - ky - 5) * 0.9)), y, BW[3]);
  // sockets: big, slanted down toward the nose, with the eyes deep inside
  const eye = state === "active" ? SOUL[pulse > 0.5 ? 0 : 1] : state === "inactive" ? (pulse > 0.6 ? SOUL[3] : SOUL[4]) : null;
  for (const s of [-1, 1]) {
    for (let y = ky; y <= ky + 7; y++) for (let x = Math.round(kx + s * 2); Math.abs(x - kx) <= 13; x += s) {
      const ex = (Math.abs(x - kx) - 7.5) / 5.2, ey = (y - ky - 3.4 + (Math.abs(x - kx) - 7.5) * 0.18) / 3.6;
      if (ex * ex + ey * ey <= 1) set(c, x, y, INK);
    }
    if (eye) {
      const ex = Math.round(kx + s * 7.5), ey = ky + 3;
      set(c, ex, ey, eye); set(c, ex + s, ey, eye); set(c, ex, ey + 1, SOUL[2]); set(c, ex + s, ey + 1, SOUL[3]);
      if (state === "active") { set(c, ex - s, ey, SOUL[2]); set(c, ex, ey - 1, SOUL[2]); if (pulse > 0.5) { set(c, ex + s * 2, ey, SOUL[3]); set(c, ex, ey - 2, SOUL[3]); } }
    }
  }
  // the nose: an upside-down heart of shadow
  for (const [x, y] of [[-1, 9], [0, 9], [1, 9], [-1, 10], [0, 10], [1, 10], [0, 11], [-2, 9], [2, 9]]) set(c, Math.round(kx) + x, ky + y, Math.abs(x) === 2 ? BW[3] : INK);
  // cheekbones, then the upper teeth along the bottom (gaps between them dark)
  for (const s of [-1, 1]) line(c, kx + s * 6, ky + 12, kx + s * 14, ky + 9, BW[3]);
  for (let x = Math.round(kx) - 9; x <= kx + 9; x++) for (let y = ky + 13; y <= ky + 15; y++) set(c, x, y, (x - Math.round(kx)) % 3 === 0 ? BW[4] : y === ky + 15 ? BW[2] : BW[0]);
  // barred: a crack across the crown
  if (state === "completed") { line(c, kx + 4, ky - 16, kx + 7, ky - 10, BW[4]); line(c, kx + 7, ky - 10, kx + 5, ky - 6, BW[4]); line(c, kx + 7, ky - 10, kx + 11, ky - 8, BW[4]); }
}
// Barred: two femurs crossed over the mouth and one across them, lashed together with rope where they meet.
function bars(c) {
  bone(c, 46, 70, 81, 113, true); bone(c, 81, 70, 46, 113, true); bone(c, 43, 92, 84, 92, true);
  for (let k = 0; k < 7; k++) rect(c, 60 + k, 87 + (k % 2), 61 + k, 98 - (k % 2), ROPE[k % 2]);      // the lashing, wound round the crossing
  for (const y of [89, 92, 95]) rect(c, 59, y, 68, y + 1, ROPE[1]);
  line(c, 60, 98, 57, 104, ROPE[0]); line(c, 66, 98, 69, 103, ROPE[1]);                            // two loose ends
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
