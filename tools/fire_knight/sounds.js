// Synthesizes the Fire Knight's fire sounds as 16-bit mono WAVs in assets/Sfx/fire_knight (deterministic: the same files every run).
// Made here, not downloaded, so there is no licence to check. The filters and the writer are the same as tools/hub/sounds.js.
// - fire_windup.wav: the flame swinging up over his head before a fire move (a rising, breathy whoosh with a few crackles).
// - flame_wave.wav: the Flame Wave slamming down (a heavy thump, a burst of roaring flame that darkens as it dies, crackles in the tail).
// - eruption.wav: the ground in front of him exploding (a deep thud, a rumble, flung embers and pops).
// - overheat.wav: the Overheat blast, his biggest (two thuds close together, a long roar, a stone-hall echo).
// - rekindle.wav: phase 2 catching fire (a sucked-in breath of air, then a bright "fwoomp" and a crackling bloom).
// Usage: node tools/fire_knight/sounds.js   (then node tools/fire_knight/build.js uses them)
const fs = require("fs");
const path = require("path");
const OUT = path.join(__dirname, "..", "..", "assets", "Sfx", "fire_knight");
const RATE = 44100;

let seed = 4242;
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const noise = () => rnd() * 2 - 1;

function writeWav(file, samples, peakDb) {
  let peak = 0; for (const v of samples) peak = Math.max(peak, Math.abs(v));
  const gain = Math.pow(10, peakDb / 20) / (peak || 1);
  const b = Buffer.alloc(44 + samples.length * 2);
  b.write("RIFF", 0); b.writeUInt32LE(36 + samples.length * 2, 4); b.write("WAVE", 8); b.write("fmt ", 12);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(RATE, 24); b.writeUInt32LE(RATE * 2, 28);
  b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(samples.length * 2, 40);
  for (let i = 0; i < samples.length; i++) b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(samples[i] * gain * 32767))), 44 + i * 2);
  fs.writeFileSync(file, b);
  console.log(path.relative(process.cwd(), file), (samples.length / RATE).toFixed(2) + " s", (b.length / 1024).toFixed(0) + " KB");
}
// RBJ biquad filters. setF moves the cutoff while it runs, for sweeps.
function biquad(type, f, q) {
  let b0, b1, b2, a0, a1, a2, x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  const set = freq => {
    const w = 2 * Math.PI * Math.min(freq, RATE * 0.45) / RATE, c = Math.cos(w), s = Math.sin(w), a = s / (2 * q);
    if (type === "lp") { b0 = (1 - c) / 2; b1 = 1 - c; b2 = (1 - c) / 2; a0 = 1 + a; a1 = -2 * c; a2 = 1 - a; }
    else if (type === "hp") { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = (1 + c) / 2; a0 = 1 + a; a1 = -2 * c; a2 = 1 - a; }
    else { b0 = a; b1 = 0; b2 = -a; a0 = 1 + a; a1 = -2 * c; a2 = 1 - a; } // band-pass
  };
  set(f);
  const run = x => { const y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0; x2 = x1; x1 = x; y2 = y1; y1 = y; return y; };
  run.setF = set;
  return run;
}
// A small reverb: a few feedback delays, mixed in. Longer delays for a bigger room.
function reverb(x, mix, decay, delays) {
  const out = Float32Array.from(x);
  const list = delays || [37, 53, 71, 97, 131];
  for (const ms of list) {
    const d = Math.round(ms * RATE / 1000), buf = new Float32Array(x.length);
    for (let i = 0; i < x.length; i++) buf[i] = x[i] + (i >= d ? buf[i - d] * decay : 0);
    for (let i = 0; i < x.length; i++) out[i] += buf[i] * mix / list.length;
  }
  return out;
}
const buffer = seconds => new Float32Array(Math.round(seconds * RATE));
// The last bit fades to silence, so no sound ends on a click.
function fadeOut(x, seconds) { const n = Math.min(x.length, Math.round(seconds * RATE)); for (let i = 0; i < n; i++) x[x.length - 1 - i] *= i / n; return x; }

// A low thud: a sine whose pitch drops fast (a body blow to the ground), plus a short low-passed knock.
function thud(out, at, f0, f1, decay, amp) {
  const start = Math.round(at * RATE), lp = biquad("lp", 220, 0.7);
  let ph = 0;
  for (let i = 0; start + i < out.length && i < decay * 6 * RATE; i++) {
    const t = i / RATE, f = f1 + (f0 - f1) * Math.exp(-t / 0.05);
    ph += 2 * Math.PI * f / RATE;
    out[start + i] += amp * Math.exp(-t / decay) * Math.sin(ph) + (t < 0.05 ? lp(noise()) * amp * 1.6 * Math.exp(-t / 0.012) : 0);
  }
}
// Roaring flame: noise through a low-pass whose cutoff falls from bright to dark as the flame dies, with a slow wobble (the flame breathing).
function roar(out, at, length, fromHz, toHz, attack, amp) {
  const start = Math.round(at * RATE), n = Math.round(length * RATE), lp = biquad("lp", fromHz, 0.8), lp2 = biquad("lp", fromHz, 0.8), hp = biquad("hp", 70, 0.7);
  for (let i = 0; i < n && start + i < out.length; i++) {
    const t = i / RATE, u = i / n, cut = toHz + (fromHz - toHz) * Math.pow(1 - u, 2);
    if (i % 32 === 0) { lp.setF(cut); lp2.setF(cut * 1.3); }
    const env = (1 - Math.exp(-t / attack)) * Math.pow(1 - u, 1.6) * (0.8 + 0.2 * Math.sin(2 * Math.PI * 9 * t + 1.3 * Math.sin(2 * Math.PI * 2.3 * t)));
    out[start + i] += hp(lp2(lp(noise()))) * env * amp;
  }
}
// Crackles and pops: short bright clicks (and a few fuller pops) scattered over a stretch, thinning out towards its end.
function crackles(out, from, to, count, amp, pops) {
  for (let k = 0; k < count; k++) {
    const u = Math.pow(rnd(), 1.6), at = Math.round((from + (to - from) * u) * RATE);
    const size = (0.2 + rnd() * 0.8) * (1 - 0.6 * u), dur = Math.floor((0.002 + rnd() * 0.01) * RATE), bp = biquad("bp", 1800 + rnd() * 4500, 1.2);
    for (let j = 0; j < dur * 4 && at + j < out.length; j++) out[at + j] += bp(noise()) * size * amp * Math.exp(-j / dur);
  }
  for (let k = 0; k < (pops || 0); k++) {
    const at = Math.round((from + (to - from) * rnd()) * RATE), dur = Math.floor(0.018 * RATE), bp = biquad("bp", 450 + rnd() * 600, 1.5);
    for (let j = 0; j < dur * 5 && at + j < out.length; j++) out[at + j] += bp(noise()) * amp * 2.2 * Math.exp(-j / dur);
  }
}
// A whoosh: band-passed noise whose centre sweeps (up for a rise, down for a fall), shaped by a swell.
function whoosh(out, at, length, fromHz, toHz, peakAt, amp) {
  const start = Math.round(at * RATE), n = Math.round(length * RATE), bp = biquad("bp", fromHz, 1.4), bp2 = biquad("bp", fromHz, 1.4);
  for (let i = 0; i < n && start + i < out.length; i++) {
    const u = i / n, f = fromHz * Math.pow(toHz / fromHz, u);
    if (i % 32 === 0) { bp.setF(f); bp2.setF(f * 1.5); }
    const env = u < peakAt ? Math.pow(u / peakAt, 2) : Math.pow((1 - u) / (1 - peakAt), 1.5);
    out[start + i] += (bp(noise()) + 0.5 * bp2(noise())) * env * amp;
  }
}

function fireWindup() {
  const out = buffer(0.95);
  whoosh(out, 0, 0.9, 250, 1400, 0.75, 1.0);
  roar(out, 0.15, 0.8, 900, 400, 0.25, 0.35);
  crackles(out, 0.2, 0.9, 30, 0.35, 0);
  return fadeOut(reverb(out, 0.25, 0.35), 0.08);
}
function flameWave() {
  const out = buffer(1.5);
  thud(out, 0, 95, 42, 0.16, 1.0);
  roar(out, 0, 1.4, 5200, 450, 0.012, 1.1);
  whoosh(out, 0, 0.35, 1600, 400, 0.15, 0.5);
  crackles(out, 0.05, 1.45, 90, 0.5, 4);
  return fadeOut(reverb(out, 0.35, 0.4), 0.15);
}
function eruption() {
  const out = buffer(1.6);
  thud(out, 0, 70, 32, 0.24, 1.2);
  roar(out, 0.01, 1.2, 2600, 300, 0.02, 0.8);   // the rumble: darker than the wave
  roar(out, 0.03, 0.6, 6500, 1500, 0.005, 0.45); // the spray of fire on top
  crackles(out, 0.02, 1.5, 140, 0.6, 10);        // embers and stones landing
  return fadeOut(reverb(out, 0.35, 0.45), 0.15);
}
function overheat() {
  const out = buffer(2.4);
  thud(out, 0, 80, 30, 0.3, 1.2);
  thud(out, 0.07, 60, 28, 0.35, 1.0);
  roar(out, 0.0, 2.2, 6000, 260, 0.01, 1.2);
  roar(out, 0.05, 1.6, 1800, 180, 0.05, 0.7);
  crackles(out, 0.05, 2.3, 200, 0.6, 14);
  return fadeOut(reverb(out, 0.6, 0.55, [53, 79, 113, 149, 197, 263]), 0.3);
}
function rekindle() {
  const out = buffer(1.6);
  whoosh(out, 0, 0.45, 300, 2200, 0.95, 0.8);    // the breath drawn in
  thud(out, 0.42, 120, 55, 0.12, 0.8);           // the catch
  roar(out, 0.42, 1.1, 7000, 700, 0.01, 1.0);    // the bloom
  crackles(out, 0.45, 1.55, 110, 0.55, 5);
  return fadeOut(reverb(out, 0.3, 0.4), 0.15);
}

fs.mkdirSync(OUT, { recursive: true });
writeWav(path.join(OUT, "fire_windup.wav"), fireWindup(), -3);
writeWav(path.join(OUT, "flame_wave.wav"), flameWave(), -1);
writeWav(path.join(OUT, "eruption.wav"), eruption(), -1);
writeWav(path.join(OUT, "overheat.wav"), overheat(), -1);
writeWav(path.join(OUT, "rekindle.wav"), rekindle(), -1);
