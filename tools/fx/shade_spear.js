// The Shade's spear (its Poison stab, "gloom bolt"): a dark shaft with a purple-crimson edge, a slim blade head and a few pink-violet flecks at the tail, drawn in code.
//   drawSpear(img, a, b)  draws one from point a (the tail) to point b (the tip) on an RGBA picture { w, h, data }.
// tools/fx/gloom_bolt.js uses it for the flying bolt, tools/fx/shade_throw.js for the spear that forms above the Shade's head.

function blend(img, x, y, r, g, b, a) {
  x = Math.round(x); y = Math.round(y);
  if (x < 0 || y < 0 || x >= img.w || y >= img.h) return;
  const i = (y * img.w + x) * 4, k = a / 255, old = img.data[i + 3] / 255, out = k + old * (1 - k);
  if (out <= 0) return;
  img.data[i] = Math.round((r * k + img.data[i] * old * (1 - k)) / out); img.data[i + 1] = Math.round((g * k + img.data[i + 1] * old * (1 - k)) / out);
  img.data[i + 2] = Math.round((b * k + img.data[i + 2] * old * (1 - k)) / out); img.data[i + 3] = Math.round(out * 255);
}

function drawSpear(img, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len, nx = -uy, ny = ux, head = Math.min(9, len * 0.28);
  for (let t = 0; t <= len; t += 0.4) {
    const x = a[0] + ux * t, y = a[1] + uy * t, s = len - head;
    // The shaft: a near-black core, a bright purple-crimson edge on one side and a dark one on the other.
    if (t < s + 1) {
      for (let o = -0.6; o <= 0.6; o += 0.4) blend(img, x + nx * o, y + ny * o, 12, 6, 22, 255);
      blend(img, x + nx * -1.3, y + ny * -1.3, 200, 70, 225, 235); blend(img, x + nx * 1.3, y + ny * 1.3, 95, 25, 125, 170);
    }
    // The head: a slim blade, widest near its base, to a hot white-pink point.
    if (t >= s) {
      const u = (t - s) / head, hw = 2.1 * Math.pow(1 - u, 0.9) * Math.min(1, (u + 0.2) / 0.35) + 0.15;
      for (let o = -hw; o <= hw; o += 0.4) { const e = Math.abs(o) > hw - 0.8; blend(img, x + nx * o, y + ny * o, e ? 228 : 160, e ? 85 : 45, e ? 245 : 200, 255); }
      if (u > 0.55) blend(img, x, y, 255, 225, 255, 255);
    }
    // The tail: flecks, in pairs.
    if (t < 4 && Math.floor(t * 2) % 2 === 0) for (const q of [-1, 1]) blend(img, x + nx * q * (1.6 + (4 - t) * 0.3), y + ny * q * (1.6 + (4 - t) * 0.3), 225, 110, 250, 220);
  }
}

module.exports = { drawSpear, blend };
