// Art for the spared bosses in the hall (hub.js: SPARED, tools/hub/spared.runtime.js). Run `node tools/hub/spared_art.js`, then `node tools/hub/build.js`.
//   - assets/backgrounds/hub/spared/ranger_stab_1..10.png: the Leaf Ranger's stab (Ranger_1_atk) with the arrow he thrusts taken out of his hand, so he
//     stabs the practice target with his fist empty (his arrow is stuck in the target). In the frames where the arrow shows, it is a thin line (at most
//     3 rows) of the arrow's colours past the rightmost pixel of anything else (his hand): only that is erased, so the bow, which also uses those
//     colours, is left alone.
//   - assets/backgrounds/hub/spared/target.png: a straw archery target on a wooden easel, drawn facing the hall (rings outer to centre: straw, white,
//     black, blue, red, gold). Drawn at 2x; its centre is TARGET_UP px above the floor at 1x, the height his arrows fly at.
const path = require("path"), fs = require("fs");
const png = require("../bosses/png.js");
const ROOT = path.join(__dirname, "..", "..");
const OUT = "assets/backgrounds/hub/spared/";
fs.mkdirSync(path.join(ROOT, OUT), { recursive: true });

const ARROW = new Set(["242,210,125", "213,166,96", "255,241,160"]);
const stab = [];
for (let f = 1; f <= 10; f++) {
  const im = png.decode(path.join(ROOT, "assets/Enemies/Leaf_Ranger/1_atk/Leaf_Ranger_1_atk_" + f + ".png"));
  const key = i => im.data[i] + "," + im.data[i + 1] + "," + im.data[i + 2];
  let xh = -1;
  for (let y = 0; y < im.h; y++) for (let x = 0; x < im.w; x++) { const i = (y * im.w + x) * 4; if (im.data[i + 3] && !ARROW.has(key(i)) && x > xh) xh = x; }
  const right = [];
  for (let y = 0; y < im.h; y++) for (let x = xh + 1; x < im.w; x++) { const i = (y * im.w + x) * 4; if (im.data[i + 3]) right.push(i); }
  const rows = new Set(right.map(i => Math.floor(i / 4 / im.w)));
  if (right.length && rows.size <= 3) for (const i of right) im.data[i + 3] = 0;
  const file = OUT + "ranger_stab_" + f + ".png";
  png.encode(im, path.join(ROOT, file)); stab.push(file);
}

// The target: 32 x 52 at 1x, its feet on the bottom row.
const W = 32, H = 52, TARGET_UP = 32;
const img = { w: W, h: H, data: Buffer.alloc(W * H * 4) };
const put = (x, y, c) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const i = (y * W + x) * 4; img.data[i] = c[0]; img.data[i + 1] = c[1]; img.data[i + 2] = c[2]; img.data[i + 3] = 255; };
const line = (x0, y0, x1, y1, c) => { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)); for (let k = 0; k <= n; k++) put(Math.round(x0 + (x1 - x0) * k / n), Math.round(y0 + (y1 - y0) * k / n), c); };
const WOOD = [96, 62, 38], WOOD_D = [62, 38, 24];
// The easel: a back leg, two front legs and a crossbar under the boss.
line(16, 16, 16, H - 1, WOOD_D); line(15, 16, 15, H - 1, WOOD_D);
line(10, 30, 4, H - 1, WOOD); line(11, 30, 5, H - 1, WOOD);
line(21, 30, 27, H - 1, WOOD); line(20, 30, 26, H - 1, WOOD);
line(6, 44, 25, 44, WOOD_D);
// The boss: rings by distance from the centre.
const cx = 15.5, cy = H - 1 - TARGET_UP;
const RINGS = [[3, [236, 196, 70]], [5.2, [196, 52, 46]], [7.4, [58, 96, 168]], [9.6, [34, 30, 36]], [11.8, [226, 220, 200]], [13.6, [201, 162, 90]], [14.6, [92, 66, 34]]];
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const r = Math.hypot(x + 0.5 - cx - 0.5, y + 0.5 - cy - 0.5);
  const ring = RINGS.find(([R]) => r <= R); if (!ring) continue;
  let c = ring[1];
  if (ring === RINGS[5] && (x * 7 + y * 3) % 5 === 0) c = [176, 136, 70];   // straw texture
  put(x, y, c);
}
png.encode(img, path.join(ROOT, OUT + "target.png"));
console.log("spared art:", stab.length, "stab frames and the target in", OUT);
