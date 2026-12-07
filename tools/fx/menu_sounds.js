// Synthesizes the main menu's button sounds as 16-bit mono WAVs in assets/Sfx/menu (deterministic: the same files every run).
//   select: a soft, low struck-metal "tink" (a few inharmonic partials of a small bell, a quick muffled attack, a short ring), played when a row is chosen.
//   back:   the same strike a fourth lower and shorter, played for No / Esc.
//   move:   a soft swoosh (noise through a band-pass that sweeps up and back down, swelling and fading), played when the picked row changes.
// Quiet by design: the peak is well under the clash sounds, and the menu plays them at a low volume on top of that.
// Usage: node tools/fx/menu_sounds.js, then node tools/menu/build.js (registers the files).
const fs = require("fs");
const path = require("path");
const OUT = path.join(__dirname, "..", "..", "assets", "Sfx", "menu");
const RATE = 44100;

let seed = 31;
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);

function writeWav(file, samples, peakDb) {
  let peak = 0; for (const v of samples) peak = Math.max(peak, Math.abs(v));
  const gain = Math.pow(10, peakDb / 20) / (peak || 1);
  const b = Buffer.alloc(44 + samples.length * 2);
  b.write("RIFF", 0); b.writeUInt32LE(36 + samples.length * 2, 4); b.write("WAVE", 8); b.write("fmt ", 12);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(RATE, 24); b.writeUInt32LE(RATE * 2, 28);
  b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(samples.length * 2, 40);
  for (let i = 0; i < samples.length; i++) b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(samples[i] * gain * 32767))), 44 + i * 2);
  fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, b);
  console.log(path.relative(process.cwd(), file), (samples.length / RATE).toFixed(2) + " s");
}

// A small struck bell: partials at bell-like ratios, each with its own decay (higher ones die faster), a few ms of filtered noise
// for the strike, a soft attack (no click) and a fade at the end.
function strike(base, len) {
  const n = Math.floor(RATE * len), out = new Float32Array(n);
  const partials = [[1, 1, 3.2], [2.32, 0.45, 5.5], [4.25, 0.22, 9], [5.4, 0.12, 13], [0.5, 0.35, 2.6]]; // [ratio, level, decay per second]
  let lp = 0;
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    let v = 0;
    for (const [r, a, d] of partials) v += a * Math.exp(-d * t) * Math.sin(2 * Math.PI * base * r * t + r);
    const noise = (rnd() * 2 - 1) * Math.exp(-t / 0.004);
    lp += 0.18 * (noise - lp);                              // the strike, muffled
    v += lp * 0.6;
    const attack = Math.min(1, t / 0.002), tail = Math.min(1, (len - t) / 0.08);
    out[i] = v * attack * Math.max(0, tail);
  }
  return out;
}

writeWav(path.join(OUT, "select.wav"), strike(392, 0.9), -9);  // G4
writeWav(path.join(OUT, "back.wav"), strike(294, 0.6), -11);   // D4

// A soft swoosh: white noise through a resonant band-pass whose centre sweeps 500 -> 1600 -> 700 Hz, under a smooth swell. Made after the
// strikes so their noise (and so their files) stay the same.
function swoosh(len) {
  const n = Math.floor(RATE * len), out = new Float32Array(n);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0, lp = 0;
  for (let i = 0; i < n; i++) {
    const u = i / n, f = u < 0.45 ? 500 + 1100 * Math.sin((u / 0.45) * Math.PI / 2) : 1600 - 900 * ((u - 0.45) / 0.55);
    const w = 2 * Math.PI * f / RATE, c = Math.cos(w), a = Math.sin(w) / (2 * 1.4);
    const x = rnd() * 2 - 1, y = (a * x - a * x2 + 2 * c * y1 - (1 - a) * y2) / (1 + a);
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    lp += 0.35 * (y - lp);                                  // take the hiss off the top
    const env = Math.pow(Math.sin(Math.PI * Math.pow(u, 0.7)), 2);
    out[i] = lp * env;
  }
  return out;
}
writeWav(path.join(OUT, "move.wav"), swoosh(0.22), -14);
