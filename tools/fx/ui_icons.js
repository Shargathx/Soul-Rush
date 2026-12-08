// Draws small HUD icons as pixel art (1x, saved at 2x), in the style of the curse drop (assets/Bars/Curse_Icon.png,
// 36x32): a soft-shaded shape with a dark outline and a bright highlight.
//   desperation_icon.png - Desperation, the curse's silver lining: each curse stack widens the deflect window a little.
//                          A pale steel blade, point up, with a glint at its edge, so it reads as "your deflect", in
//                          cool colours set against the red curse drop.
//   composure_icon.png   - Composure, the Mercy tree's passives while the player is at high HP: a pale lotus, calm cool petals round a warm
//                          heart, set against the red curse drop. composure_halo_icon.png is the same lotus under a gold ring (Halo taken).
// Usage: node tools/fx/ui_icons.js
const path = require("path");
const { canvas, savePng, hex } = require("../hub/pixel.js");
const OUT = path.join(__dirname, "..", "..", "assets", "Bars");

function desperation() {
  const c = canvas(18, 16);
  const outline = hex("#14171f"), steelDark = hex("#5f7488"), steel = hex("#a9c1d4"), steelLit = hex("#e6f3ff");
  const guard = hex("#6d5a3a"), guardLit = hex("#a88a52"), grip = hex("#3a2c22"), glint = hex("#ffffff"), aura = hex("#7fd6e6");
  // Blade: a narrow diagonal from the lower left up to the point at the upper right, two pixels wide.
  const blade = [[5, 11], [6, 10], [7, 9], [8, 8], [9, 7], [10, 6], [11, 5], [12, 4], [13, 3], [14, 2]];
  for (const [x, y] of blade) { c.set(x - 1, y + 1, outline); c.set(x + 1, y - 1, outline); c.set(x + 1, y + 1, outline); }
  for (const [x, y] of blade) { c.set(x, y, steel); c.set(x + 1, y, steelDark); c.set(x, y - 1, steelLit); }
  c.set(15, 1, outline); c.set(15, 2, outline); c.set(14, 1, steelLit);
  // Guard across the blade, and the grip and pommel below it.
  for (const [x, y] of [[3, 10], [4, 11], [5, 12], [6, 13]]) { c.set(x - 1, y, outline); c.set(x, y, guardLit); c.set(x + 1, y, guard); }
  c.set(2, 9, outline); c.set(7, 14, outline);
  for (const [x, y] of [[3, 13], [2, 14]]) { c.set(x, y, grip); c.set(x - 1, y, outline); c.set(x, y + 1, outline); }
  c.set(1, 15, guardLit);
  // Glint: a small four-point star near the edge, with a faint aura round it.
  for (const [x, y] of [[11, 2], [9, 4], [13, 4], [11, 6]]) c.blend(x, y, aura, 0.55);
  for (const [x, y] of [[11, 3], [10, 4], [12, 4], [11, 5]]) c.set(x, y, steelLit);
  c.set(11, 4, glint);
  return c;
}

savePng(desperation(), path.join(OUT, "desperation_icon.png"));

// Composure: a lotus, 18x16 like the Desperation blade. Petals drawn back to front (the two lying out, the inner pair, the tall middle one), each
// with its own dark outline so they read apart, on a dark base with a warm heart. With halo, a thin gold ring floats over the middle petal.
function composure(halo) {
  const c = canvas(18, 16);
  const outline = hex("#121a1c"), petalDark = hex("#4f8a84"), petal = hex("#9fd8cb"), petalLit = hex("#e9fff6"), heart = hex("#f2cf7a"), heartLit = hex("#fff3c4"), ring = hex("#e8b85a"), ringLit = hex("#fff3c4");
  const shape = (cx, by, hw, h, tilt) => {                // a pointed petal from its base (cx, by) up h pixels, leaning tilt px per row
    const px = [];
    for (let j = 0; j < h; j++) { const t = j / (h - 1), w = hw * Math.pow(Math.sin(Math.PI * Math.min(1, 0.25 + 0.75 * (1 - t))), 0.8), x0 = cx + tilt * j;
      for (let x = Math.round(x0 - w); x <= Math.round(x0 + w); x++) px.push([x, by - j, x - x0, w]); }
    return px;
  };
  const petalDraw = px => {
    const key = new Set(px.map(([x, y]) => x + "," + y));
    for (const [x, y] of px) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!key.has((x + dx) + "," + (y + dy))) c.set(x + dx, y + dy, outline);
    for (const [x, y, d, w] of px) c.set(x, y, d < -w / 3 ? petalLit : d > w / 3 ? petalDark : petal);
  };
  const top = halo ? 2 : 0;
  petalDraw(shape(3, 13, 2.2, 5, -0.5)); petalDraw(shape(14, 13, 2.2, 5, 0.5));       // lying out
  petalDraw(shape(5.5, 13, 2.1, 9 - top, -0.3)); petalDraw(shape(11.5, 13, 2.1, 9 - top, 0.3));   // the inner pair
  petalDraw(shape(8.5, 13, 2.4, 12 - top, 0));                                        // the tall middle one, in front
  for (let x = 2; x <= 15; x++) { c.set(x, 14, petalDark); c.set(x, 15, outline); }  // the base they sit on
  c.set(1, 14, outline); c.set(16, 14, outline);
  for (const [x, y] of [[8, 13], [9, 13]]) c.set(x, y, heart); c.set(8, 12, heartLit); c.set(9, 12, heart);
  if (halo) {                                                                          // a flat gold ring over the middle petal
    for (let x = 6; x <= 11; x++) { c.set(x, 0, outline); c.set(x, 2, outline); }
    c.set(5, 1, outline); c.set(12, 1, outline);
    for (let x = 6; x <= 11; x++) c.set(x, 1, x < 9 ? ringLit : ring);
  }
  return c;
}

savePng(composure(false), path.join(OUT, "composure_icon.png"));
savePng(composure(true), path.join(OUT, "composure_halo_icon.png"));
