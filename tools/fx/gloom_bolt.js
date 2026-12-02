// The Shade's gloom bolt (its Poison stab): a thin spear of shadow flying right, 64x24, a violet glow round a black core and a hot tip.
// Usage: node tools/fx/gloom_bolt.js   writes assets/Enemies/Shade/fx/bolt.png (tools/bosses/shade.def.js registers it).
const fs = require("fs");
const path = require("path");
const { writePng } = require("./gunslinger_png.js");

const W = 64, H = 24, mid = 12;
const img = { w: W, h: H, data: Buffer.alloc(W * H * 4) };
const put = (x, y, r, g, b, a) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const i = (y * W + x) * 4, k = a / 255, old = img.data[i + 3] / 255, out = k + old * (1 - k); if (out <= 0) return; for (const [o, c] of [[0, r], [1, g], [2, b]]) img.data[i + o] = Math.round((c * k + img.data[i + o] * old * (1 - k)) / out); img.data[i + 3] = Math.round(out * 255); };
// The glow: a soft violet halo round the shaft.
for (let x = 4; x < 60; x++) for (let y = 0; y < H; y++) { const half = x < 52 ? 1.6 + (x - 4) * 0.045 : Math.max(0, 1.6 + 2.2 - (x - 52) * 0.5), d = Math.abs(y + 0.5 - mid) - half; if (d < 5) put(x, y, 150, 60, 255, Math.round(90 * (1 - Math.max(0, d) / 5) * (d < 0 ? 1 : 0.8))); }
// The shaft: a black core with a violet edge, thicker toward the tip, then a point.
for (let x = 4; x < 60; x++) {
  const half = x < 52 ? 1.2 + (x - 4) * 0.04 : Math.max(0, 1.2 + 1.8 - (x - 52) * 0.4);
  for (let y = 0; y < H; y++) { const d = Math.abs(y + 0.5 - mid); if (d <= half) put(x, y, 12, 6, 24, 255); else if (d <= half + 1.1) put(x, y, 170, 90, 255, 230); }
}
// The tip: hot.
for (let x = 54; x < 62; x++) for (let y = 0; y < H; y++) if (Math.abs(y + 0.5 - mid) <= Math.max(0, 1.4 - (x - 54) * 0.18)) put(x, y, 255, 170, 255, 255);
fs.mkdirSync(path.join(__dirname, "..", "..", "assets/Enemies/Shade/fx"), { recursive: true });
writePng(img, path.join(__dirname, "..", "..", "assets/Enemies/Shade/fx/bolt.png"));
console.log("Wrote assets/Enemies/Shade/fx/bolt.png");
