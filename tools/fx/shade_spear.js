// The Shade's spear (its Poison stab, "gloom bolt"): a thin shaft of shadow with a small leaf head, drawn in code.
//   drawSpear(img, a, b)  draws one from point a (the tail) to point b (the tip) on an RGBA picture { w, h, data }.
//   spearify(shaded)      takes a recoloured Player frame (tools/fx/shade_look.js) that holds a sword, takes the blade out and draws a spear along the
//                         blade's own line, from the hilt, so the throwing pose is the player's own pose with a spear in the hand. Returns { img, hilt, tip }.
// tools/fx/gloom_bolt.js uses drawSpear for the flying bolt, tools/bosses/shade.def.js uses spearify for the throw animation.
const LEN = 46;      // the held spear's length in picture pixels (the picture is drawn at 2.2x)

function blend(img, x, y, r, g, b, a) {
  x = Math.round(x); y = Math.round(y);
  if (x < 0 || y < 0 || x >= img.w || y >= img.h) return;
  const i = (y * img.w + x) * 4, k = a / 255, old = img.data[i + 3] / 255, out = k + old * (1 - k);
  if (out <= 0) return;
  img.data[i] = Math.round((r * k + img.data[i] * old * (1 - k)) / out); img.data[i + 1] = Math.round((g * k + img.data[i + 1] * old * (1 - k)) / out);
  img.data[i + 2] = Math.round((b * k + img.data[i + 2] * old * (1 - k)) / out); img.data[i + 3] = Math.round(out * 255);
}

function drawSpear(img, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len, nx = -uy, ny = ux, head = Math.min(11, len * 0.3);
  for (let t = 0; t <= len; t += 0.4) {
    const px = a[0] + ux * t, py = a[1] + uy * t;
    // The glow, a faint violet halo round the head and the tail.
    if (t > len - head - 2 || t < 6) for (let o = -3; o <= 3; o += 1) blend(img, px + nx * o, py + ny * o, 150, 60, 255, 26);
    // The shaft: a dark core two pixels thick, a violet edge on one side so it reads against the dark body.
    if (t < len - head + 1) {
      for (let o = -0.6; o <= 0.6; o += 0.4) blend(img, px + nx * o, py + ny * o, 14, 8, 28, 255);
      blend(img, px + nx * -1.4, py + ny * -1.4, 170, 90, 255, 190);
    }
    // The tail: two short vanes.
    if (t < 5) for (const s of [-1, 1]) blend(img, px + nx * s * (1.6 + (5 - t) * 0.25), py + ny * s * (1.6 + (5 - t) * 0.25), 130, 60, 220, 230);
    // The head: a leaf, widest a third of the way up, then to a hot point.
    if (t >= len - head) {
      const s = (t - (len - head)) / head, hw = 3.4 * Math.sin(Math.PI * Math.pow(s, 0.75)) + 0.4 * (1 - s);
      for (let o = -hw; o <= hw; o += 0.4) { const edge = Math.abs(o) > hw - 0.9; blend(img, px + nx * o, py + ny * o, edge ? 160 : 215, edge ? 70 : 130, edge ? 235 : 255, 255); }
      if (s > 0.15) blend(img, px, py, 255, 205, 255, 255);
    }
  }
}

// A blade pixel in a recoloured frame: the crimson-violet of the slash arc and the sword (r 140+, b 100+, little green, mostly opaque). The dark body, the red eyes
// and the violet rim (dimmer, and blue) are none of these.
const isBlade = (d, i) => d[i + 3] >= 140 && d[i] >= 140 && d[i + 2] >= 100 && d[i + 1] <= 125;

function spearify(src, opt) {
  opt = opt || {};
  const img = { w: src.w, h: src.h, data: Buffer.from(src.data) }, d = img.data, pts = [];
  let bx = 0, by = 0, bn = 0;
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
    const i = (y * img.w + x) * 4;
    if (isBlade(d, i)) pts.push([x, y]); else if (d[i + 3] > 200 && d[i] < 60) { bx += x; by += y; bn++; }
  }
  if (pts.length < 8 || !bn) throw new Error("no blade to take out of this frame");
  // Only the biggest connected patch of blade colour is the blade (a belt highlight or a spark of the same colour is not).
  const have = new Set(pts.map(p => p[1] * img.w + p[0])), seen = new Set(); let best = [];
  for (const p of pts) {
    const k = p[1] * img.w + p[0]; if (seen.has(k)) continue;
    const comp = [], stack = [p]; seen.add(k);
    while (stack.length) { const q = stack.pop(); comp.push(q); for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) { const x = q[0] + ox, y = q[1] + oy, kk = y * img.w + x; if (have.has(kk) && !seen.has(kk)) { seen.add(kk); stack.push([x, y]); } } }
    if (comp.length > best.length) best = comp;
  }
  pts.length = 0; for (const q of best) pts.push(q);
  bx /= bn; by /= bn;
  // The blade's line: its principal axis.
  let mx = 0, my = 0; for (const p of pts) { mx += p[0]; my += p[1]; } mx /= pts.length; my /= pts.length;
  let sxx = 0, sxy = 0, syy = 0; for (const p of pts) { sxx += (p[0] - mx) ** 2; sxy += (p[0] - mx) * (p[1] - my); syy += (p[1] - my) ** 2; }
  const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy), ux = Math.cos(ang), uy = Math.sin(ang);
  let lo = 1e9, hi = -1e9; for (const p of pts) { const t = (p[0] - mx) * ux + (p[1] - my) * uy; lo = Math.min(lo, t); hi = Math.max(hi, t); }
  const end = t => [mx + ux * t, my + uy * t];
  // The hilt is the end of the blade nearer the body.
  const near = [lo, hi].map(t => Math.hypot(end(t)[0] - bx, end(t)[1] - by)), hiltT = near[0] <= near[1] ? lo : hi, dir = hiltT === lo ? 1 : -1;
  const hilt = end(hiltT);
  // Take the blade out (and the violet rim around it), then draw the spear from just behind the hilt, along the same line.
  const gone = new Set(pts.map(p => p[1] * img.w + p[0]));
  for (const p of pts) for (let oy = -2; oy <= 2; oy++) for (let ox = -2; ox <= 2; ox++) {
    const x = p[0] + ox, y = p[1] + oy; if (x < 0 || y < 0 || x >= img.w || y >= img.h) continue;
    const i = (y * img.w + x) * 4; if (gone.has(y * img.w + x) || (d[i + 3] <= 200 && d[i + 2] > 150 && d[i] < 140)) { d[i] = d[i + 1] = d[i + 2] = d[i + 3] = 0; }
  }
  // The blade's dark edge is not blade-coloured: take out everything thin along the blade's line, from just past the hilt to its far end.
  const fx = dir * ux, fy = dir * uy, bladeLen = hi - lo;
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
    const i = (y * img.w + x) * 4; if (!d[i + 3]) continue;
    const sAlong = (x - hilt[0]) * fx + (y - hilt[1]) * fy, across = Math.abs((x - hilt[0]) * -fy + (y - hilt[1]) * fx);
    const guard = opt.draw === false && sAlong >= -2.5 && sAlong < 3 && across <= 6.5;   // a spear that has been thrown leaves no crossguard in the hand
    if ((sAlong >= 2 && sAlong <= bladeLen + 9 && across <= 3.6) || guard) d[i] = d[i + 1] = d[i + 2] = d[i + 3] = 0;
  }
  // opt.angle (radians, 0 = straight right, up is negative) points the spear another way than the blade pointed, still from the same hand.
  const gx = opt.angle === undefined ? dir * ux : Math.cos(opt.angle), gy = opt.angle === undefined ? dir * uy : Math.sin(opt.angle);
  const lift = opt.lift || 0;      // opt.lift raises the whole spear (picture pixels), to carry it at the shoulder instead of the hand
  const a = [hilt[0] - gx * 7, hilt[1] - gy * 7 - lift], b = [hilt[0] + gx * (LEN - 7), hilt[1] + gy * (LEN - 7) - lift];
  if (opt.draw !== false) drawSpear(img, a, b);
  return { img, hilt, tip: b, mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] };
}

module.exports = { drawSpear, spearify, LEN };
