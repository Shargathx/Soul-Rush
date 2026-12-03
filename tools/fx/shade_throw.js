// The Shade's spear (its Poison stab, "gloom bolt"), as it forms: the object Shade_Spear, frames of a spear pointing right (the engine turns the object to face the player).
//   A violet orb, the generator, starts at the tip's place and flashes back along the spear to the tail, and the spear appears behind it. The orb fades and the spear is complete.
//   Frames 0-14: the orb draws the spear, 15-16: the orb fades, 17: the spear is complete (it hangs on this frame). Each is W x H with the spear centred (origin [W/2, H/2]), the same
//   size as the flying bolt (tools/fx/gloom_bolt.js), so the swap to the bolt at launch is seamless.
//   frames() gives the pictures; DRAW and FADE are the seconds per frame, FORM_T the time until the spear is complete. tools/bosses/shade.def.js writes them, shade.js plays them.
const { drawSpear, blend } = require("./shade_spear.js");

const W = 72, H = 24, LEN = 46, NF = 15;
const DRAW = 0.02, FADE = 0.08;
const FRAMES = NF + 3, HANG_FRAME = NF + 2;
const FORM_T = NF * DRAW + 2 * FADE;

// The generator: a soft halo, a bright core and a few motes circling it, in violet.
function orb(img, cx, cy, u, t) {
  const rad = 1.2 + 2.6 * u;
  for (const [m, al] of [[2.4, 0.14], [1.7, 0.26], [1.25, 0.45]]) for (let y = -rad * m; y <= rad * m; y += 0.5) for (let x = -rad * m; x <= rad * m; x += 0.5) if (Math.hypot(x, y) <= rad * m) blend(img, cx + x, cy + y, 150, 70, 255, 255 * al * (0.6 + 0.4 * u));
  for (let y = -rad * 0.7; y <= rad * 0.7; y += 0.5) for (let x = -rad * 0.7; x <= rad * 0.7; x += 0.5) if (Math.hypot(x, y) <= rad * 0.7) blend(img, cx + x, cy + y, 240, 225, 255, 255 * (0.5 + 0.5 * u));
  for (let i = 0; i < 4; i++) { const a = t * 5 + i * 1.57; blend(img, cx + Math.cos(a) * rad * 2.1, cy + Math.sin(a) * rad * 2.1, 205, 150, 255, 255 * 0.85 * u); }
}

function frames() {
  const out = [], tip = [W / 2 + LEN / 2, H / 2];
  const ease = u => 0.35 * (u * u * (3 - 2 * u)) + 0.65 * u;     // a smooth draw
  function make(grow, glint, t) {
    const img = { w: W, h: H, data: Buffer.alloc(W * H * 4) }, len = Math.max(3, LEN * grow);
    drawSpear(img, [tip[0] - len, tip[1]], tip);
    if (glint > 0.02) orb(img, tip[0] - len, tip[1], glint, t);      // the generator sits at the tail end of what is drawn
    return img;
  }
  for (let i = 0; i < NF; i++) { const t = i * 0.06; out.push(make(i === 0 ? 0.07 : 0.07 + 0.93 * ease(i / (NF - 1)), 0.55 + 0.4 * (Math.round(t / 0.06) % 2), t)); }
  out.push(make(1, 0.5, 0.9), make(1, 0.2, 1.0), make(1, 0, 0));
  return out;
}

module.exports = { frames, W, H, DRAW, FADE, NF, FRAMES, HANG_FRAME, FORM_T };
