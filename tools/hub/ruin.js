// Draws the hub's ruin props, which appear as the hall decays (tools/hub/hub.js, DECAY.showFrom): rubble heaps for the floor and a cobweb for the arcade columns (both
// ways round). 1x, saved at 2x like the rest of the hub's art. Pure functions of the position, so the art is the same every run.
// Usage: node tools/hub/ruin.js   -> assets/backgrounds/hub/rubble_a.png, rubble_b.png, cobweb.png, cobweb_left.png
const path = require("path");
const { canvas, savePng, hex, mix } = require("./pixel.js");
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

require("fs").mkdirSync(OUT, { recursive: true });
savePng(rubble(54, 22, 1), path.join(OUT, "rubble_a.png"));
savePng(rubble(34, 12, 2), path.join(OUT, "rubble_b.png"));
savePng(cobweb(false), path.join(OUT, "cobweb.png"));
savePng(cobweb(true), path.join(OUT, "cobweb_left.png"));
