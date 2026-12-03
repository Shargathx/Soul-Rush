// The Shade's spear throw (its Poison stab, "gloom bolt"): the body stands still in the player's idle pose, and a spear forms above its head.
//   A violet orb, the generator, starts at the tip's place and flashes back along the spear's line to the tail, and the spear appears behind it. The orb fades, the spear hangs
//   aimed at the player, then it is gone (a few motes) as the bolt leaves. Frames: 0-14 the orb draws the spear, 15-16 the orb fades, 17 the spear hangs (the hold), 18 the motes.
//   frames(shade, idlePng) gives the pictures (140x80, like every Shade frame); DT the seconds per frame. tools/bosses/shade.def.js cuts them, shade.js plays them.
const { drawSpear, blend } = require("./shade_spear.js");

const CW = 140, CH = 80, SHIFT = 15;
const HEAD = [69, 29];          // where the spear hangs (picture pixels), over the head
const AIM = 0.3;                // radians below level: the spear points down toward the player, to the right
const LEN = 46, NF = 15;        // the spear's length; frames in which it is drawn
const HAND = [71, 30];          // the middle of the hanging spear: the bolt starts here
const FORM = 0.02, FADE = 0.08;
const DT = [].concat(Array(NF).fill(FORM), [FADE, FADE, 0.4, 0.22]);
const HOLD = NF + 2, MOTES = NF + 3, FADE_FROM = NF - 1 + 1;   // frame numbers: the hold, the motes

// The generator: a soft halo, a bright core and a few motes circling it, in violet.
function orb(img, cx, cy, u, t) {
  const rad = 1.2 + 2.6 * u;
  for (const [m, al] of [[2.4, 0.14], [1.7, 0.26], [1.25, 0.45]]) for (let y = -rad * m; y <= rad * m; y += 0.5) for (let x = -rad * m; x <= rad * m; x += 0.5) if (Math.hypot(x, y) <= rad * m) blend(img, cx + x, cy + y, 150, 70, 255, 255 * al * (0.6 + 0.4 * u));
  for (let y = -rad * 0.7; y <= rad * 0.7; y += 0.5) for (let x = -rad * 0.7; x <= rad * 0.7; x += 0.5) if (Math.hypot(x, y) <= rad * 0.7) blend(img, cx + x, cy + y, 240, 225, 255, 255 * (0.5 + 0.5 * u));
  for (let i = 0; i < 4; i++) { const a = t * 5 + i * 1.57; blend(img, cx + Math.cos(a) * rad * 2.1, cy + Math.sin(a) * rad * 2.1, 205, 150, 255, 255 * 0.85 * u); }
}

function frames(shade, idle) {
  const body = shade(idle), out = [];
  const dx = Math.cos(AIM), dy = Math.sin(AIM), a0 = [HEAD[0] - LEN * 0.45 * dx, HEAD[1] - LEN * 0.45 * dy], tip = [a0[0] + LEN * dx, a0[1] + LEN * dy];
  const ease = u => 0.35 * (u * u * (3 - 2 * u)) + 0.65 * u;     // a smooth draw
  function make(grow, glint, t) {
    const img = { w: CW, h: CH, data: Buffer.alloc(CW * CH * 4) };
    for (let y = 0; y < CH; y++) for (let x = 0; x < idle.w; x++) body.data.copy(img.data, (y * CW + x + SHIFT) * 4, (y * idle.w + x) * 4, (y * idle.w + x) * 4 + 4);
    if (grow > 0) {
      const len = Math.max(3, LEN * grow);
      drawSpear(img, [tip[0] - dx * len, tip[1] - dy * len], tip);
      if (glint > 0.02) orb(img, tip[0] - dx * len, tip[1] - dy * len, glint, t);      // the generator sits at the tail end of what is drawn
    }
    return img;
  }
  for (let i = 0; i < NF; i++) { const t = i * 0.06; out.push(make(i === 0 ? 0.07 : 0.07 + 0.93 * ease(i / (NF - 1)), 0.55 + 0.4 * (Math.round(t / 0.06) % 2), t)); }
  out.push(make(1, 0.5, 0.9), make(1, 0.2, 1.0), make(1, 0, 0));
  const m = make(0, 0, 0);
  for (const [x, y, al] of [[63, 24, 0.8], [70, 21, 0.6], [77, 26, 0.7], [66, 18, 0.4], [74, 30, 0.5], [59, 28, 0.5]]) { blend(m, x, y, 205, 150, 255, 255 * al); blend(m, x + 1, y, 150, 70, 255, 255 * al * 0.5); }
  out.push(m);
  return out;
}

module.exports = { frames, DT, HAND, HOLD, MOTES, FORM_END: NF + 1, AIM };
