// The look of the player's shadow: a player frame recoloured black with a violet rim, hot red eyes and a crimson slash arc. Shared by tools/fx/player_shadow.js
// (the Riposte double) and tools/shade/ (the Shade boss, which is the player's own silhouette).
// box (optional): the player's hurtbox for this frame, [x0, y0, x1, y1]: the head is searched for inside it (a raised blade above it is not a head, so the eyes do not land on a swoosh).
function shade(img, box) {
  const w = img.w, h = img.h, src = img.data, out = Buffer.alloc(src.length);
  const alpha = (x, y) => (x < 0 || y < 0 || x >= w || y >= h) ? 0 : src[(y * w + x) * 4 + 3];
  const isArc = i => { const r = src[i], g = src[i + 1], b = src[i + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b); return mx > 205 && mx - mn < 48; };
  // The body and the arc.
  const body = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, a = src[i + 3];
    if (!a) continue;
    if (isArc(i)) {                                                   // The slash: crimson at the edge of its brightness, violet-white at the core.
      const l = (src[i] + src[i + 1] + src[i + 2]) / 3, t = Math.min(1, Math.max(0, (l - 190) / 65));
      out[i] = Math.round(150 + 90 * t); out[i + 1] = Math.round(30 + 40 * t); out[i + 2] = Math.round(120 + 100 * t); out[i + 3] = Math.round(a * (0.55 + 0.45 * t));
    } else {                                                          // The body: near black, the folds a little lighter.
      const l = (0.3 * src[i] + 0.59 * src[i + 1] + 0.11 * src[i + 2]) / 255;
      out[i] = Math.round(8 + 30 * l); out[i + 1] = Math.round(4 + 12 * l); out[i + 2] = Math.round(16 + 48 * l); out[i + 3] = a;
      body.push([x, y]);
    }
  }
  // The eyes: the head is the highest body pixel; two red pixels a little below it, side by side.
  if (body.length) {
    const near = box ? body.filter(p => p[0] >= box[0] && p[0] <= box[2] && p[1] >= box[1] - 2) : body, pool = near.length ? near : body;
    const top = pool.reduce((m, p) => (p[1] < m[1] ? p : m), pool[0]);
    const cols = pool.filter(p => p[1] === top[1] + 3).map(p => p[0]);
    if (cols.length >= 2) {
      const mid = Math.round((Math.min(...cols) + Math.max(...cols)) / 2);
      for (const x of [mid - 1, mid + 1]) { const i = ((top[1] + 3) * w + x) * 4; out[i] = 255; out[i + 1] = 40; out[i + 2] = 40; out[i + 3] = 255; }
    }
  }
  // The rim: transparent pixels near an opaque one get a violet glow that fades with distance (2 px).
  const rim = Buffer.from(out);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    if (out[i + 3] > 40) continue;
    let near = 0;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const d = Math.hypot(dx, dy); if (d <= 2.2) near = Math.max(near, alpha(x + dx, y + dy) / 255 * (1 - d / 3)); }
    if (near > 0) { rim[i] = 120; rim[i + 1] = 40; rim[i + 2] = 200; rim[i + 3] = Math.max(rim[i + 3], Math.round(190 * near)); }
  }
  return { w: w, h: h, data: rim };
}

module.exports = { shade };
