// Draws the hub's cathedral backdrop as seamless, horizontally tileable pixel art.
// Each strip is drawn at 1x and saved at 2x (nearest neighbour), like the rest of the game's art.
// Every shape that crosses a tile edge is drawn twice (once per side) so the tiles wrap without a seam.
// Usage: node tools/hub/cathedral.js   -> assets/backgrounds/hub/cathedral_far.png, cathedral_mid.png
const path = require("path");
const { canvas, savePng, rand, hex, mix, inArch, archTop, masonry } = require("./pixel.js");
const OUT = path.join(__dirname, "..", "..", "assets", "backgrounds", "hub");
const H = 360; // 720 on screen.
const FLOOR = 328; // The floor line (657 on screen / 2).

const P = {
  wall: hex("#1d2029"), wallDeep: hex("#15171e"), vault: hex("#101218"),
  pillar: hex("#262a35"), pillarLit: hex("#3d4556"), pillarDark: hex("#14161c"),
  glassTop: hex("#9cb0c8"), glassMid: hex("#61779a"), glassLow: hex("#38455c"), lead: hex("#0d0e13"),
  moon: hex("#9fb4d0"), candle: hex("#e3d8bd"), flame: hex("#ffd27a"), flameHot: hex("#fff2c4"), ember: hex("#ff9a3c"),
  arcade: hex("#14151b"), arcadeLit: hex("#2c3240"), arcadeDark: hex("#0b0c10"), banner: hex("#4c1519"), bannerDark: hex("#2e0c0f"), gold: hex("#8a6a32")
};

// ---- Far strip: a bay of the nave wall -------------------------------------
// A tall lancet window full of moonlight between two ribbed pillars; candles at the pillar feet.
function far() {
  const W = 160, c = canvas(W, H), cx = W / 2;
  masonry(c, 0, 0, W, H, P.wall, { bw: 20, bh: 10 });
  // Vault shadow: darker towards the top.
  for (let y = 0; y < 120; y++) for (let x = 0; x < W; x++) c.blend(x, y, P.vault, 0.75 * (1 - y / 120));
  // Window light spilling onto the wall around it.
  const wl = cx - 24, wr = cx + 24, spring = 120, sill = 286, r = 48;
  for (let y = 40; y < FLOOR; y++) for (let x = 0; x < W; x++) {
    const d = Math.hypot((x - cx) / 1.3, (y - 190) / 2.1);
    c.blend(x, y, P.moon, 0.18 * Math.max(0, 1 - d / 70));
  }
  // Window: jamb, glass, tracery.
  const top = spring - archTop(wl, wr, r);
  for (let y = Math.floor(top) - 4; y < sill + 4; y++) for (let x = wl - 4; x <= wr + 4; x++) {
    if (inArch(x, y, wl - 4, wr + 4, spring, r + 4) && y < sill + 4) c.set(x, y, mix(P.pillar, P.pillarLit, 0.35));
  }
  for (let y = Math.floor(top); y < sill; y++) for (let x = wl; x <= wr; x++) {
    if (!inArch(x, y, wl, wr, spring, r)) continue;
    const t = (y - top) / (sill - top);
    let col = t < 0.5 ? mix(P.glassTop, P.glassMid, t * 2) : mix(P.glassMid, P.glassLow, (t - 0.5) * 2);
    if ((x + y) % 7 === 0 || rand() < 0.05) col = mix(col, P.glassTop, 0.25);
    c.set(x, y, col);
  }
  // Tracery: a centre mullion splitting two small lancets, an oculus above, and lead bars.
  const sub = (xl, xr) => { for (let y = Math.floor(top); y < spring + 6; y++) for (let x = xl - 1; x <= xr + 1; x++)
    if (inArch(x, y, xl - 1, xr + 1, spring + 6, 23) && !inArch(x, y, xl, xr, spring + 6, 22) && inArch(x, y, wl, wr, spring, r)) c.set(x, y, P.lead); };
  sub(wl, cx - 1); sub(cx + 1, wr);
  for (let y = spring; y < sill; y++) { c.set(cx, y, P.lead); c.set(cx - 1, y, P.lead); }
  for (let a = 0; a < 360; a += 2) { const t = a * Math.PI / 180; c.set(cx + Math.cos(t) * 8, spring - 22 + Math.sin(t) * 8, P.lead); }
  for (let a = 0; a < 4; a++) { const t = a * Math.PI / 2 + Math.PI / 4; for (let k = 0; k < 8; k++) c.set(cx + Math.cos(t) * k, spring - 22 + Math.sin(t) * k, P.lead); }
  for (let y = spring + 22; y < sill; y += 22) for (let x = wl; x <= wr; x++) c.set(x, y, P.lead);
  // Sill.
  c.rect(wl - 6, sill, wr + 7, sill + 4, P.pillarLit); c.rect(wl - 6, sill + 4, wr + 7, sill + 6, P.pillarDark);
  // Shaft of moonlight falling to the floor.
  for (let y = sill; y < FLOOR; y++) { const k = (y - sill) / (FLOOR - sill); const x0 = wl - 6 - k * 26, x1 = wr + 6 - k * 6;
    for (let x = Math.floor(x0); x < x1; x++) c.blend(x, y, P.moon, 0.10 * (1 - k * 0.6)); }
  // Pillars at the tile edge (drawn across x = 0, so they wrap).
  const pw = 12; // Half width.
  for (let y = 0; y < FLOOR; y++) for (let dx = -pw; dx < pw; dx++) {
    const t = (dx + pw) / (2 * pw);
    let col = t < 0.2 ? P.pillarLit : t > 0.75 ? P.pillarDark : P.pillar;
    if (dx === -6 || dx === 0 || dx === 5) col = mix(col, P.pillarDark, 0.5); // Fluting.
    c.set(dx, y, col);
  }
  // Capital and base.
  c.rect(-pw - 3, 112, pw + 3, 117, P.pillarLit); c.rect(-pw - 2, 117, pw + 2, 121, P.pillarDark);
  c.rect(-pw - 4, FLOOR - 16, pw + 4, FLOOR - 11, P.pillarLit); c.rect(-pw - 4, FLOOR - 11, pw + 4, FLOOR, P.pillar);
  // Vault ribs springing from each capital over the bay (only the lower part is in view).
  for (let y = 0; y < 112; y++) for (let x = 0; x < W; x++) {
    const R = 170, dl = Math.hypot(x - (0 + R), y - 112), dr = Math.hypot(x - (W - R), y - 112);
    if (x < W / 2 && Math.abs(dl - R) < 2.2) c.set(x, y, Math.abs(dl - R) < 1 ? P.pillarLit : P.pillar);
    if (x >= W / 2 && Math.abs(dr - R) < 2.2) c.set(x, y, Math.abs(dr - R) < 1 ? P.pillarLit : P.pillar);
  }
  // Candles on the floor beside each pillar, with a warm glow.
  const candles = [[18, 8], [23, 5], [27, 10], [W - 20, 6], [W - 25, 9]];
  for (const [x, hgt] of candles) for (let y = 0; y < FLOOR; y++) for (let xx = x - 20; xx < x + 20; xx++) {
    const d = Math.hypot(xx - x, (y - (FLOOR - hgt - 3)) * 1.2); if (d < 30) c.blend(xx, y, P.ember, 0.16 * (1 - d / 30));
  }
  for (const [x, hgt] of candles) {
    c.rect(x - 1, FLOOR - hgt, x + 2, FLOOR, P.candle); c.rect(x + 1, FLOOR - hgt, x + 2, FLOOR, mix(P.candle, P.pillarDark, 0.4));
    c.set(x, FLOOR - hgt - 1, P.flame); c.set(x, FLOOR - hgt - 2, P.flameHot); c.set(x + 1, FLOOR - hgt - 1, P.ember);
  }
  // Floor below the line: dark flagstones (mostly hidden by the tile floor).
  masonry(c, 0, FLOOR, W, H, P.wallDeep, { bw: 24, bh: 6 });
  return c;
}

// ---- Mid strip: the arcade between nave and aisle ---------------------------
// Massive columns carrying pointed arches. The openings are see-through to the far strip.
// A banner hangs at the crown of every arch, as separate objects (banner() below).
function mid() {
  const W = 256, c = canvas(W, H);
  const colW = 16, spring = 170, r = 0.62 * (W - 2 * colW);
  const xl = colW, xr = W - colW, apex = spring - archTop(xl, xr, r);
  masonry(c, 0, 0, W, H, P.arcade, { bw: 22, bh: 11, vary: 0.08 });
  // Openings.
  for (let y = 0; y < FLOOR; y++) for (let x = 0; x < W; x++) if (inArch(x, y, xl, xr, spring, r)) c.clear(x, y);
  // Arch ring: voussoirs with a moonlit inner edge.
  for (let y = 0; y < spring; y++) for (let x = 0; x < W; x++) {
    if (inArch(x, y, xl, xr, spring, r)) continue;
    if (inArch(x, y, xl - 12, xr + 12, spring, r + 12)) {
      const inner = inArch(x, y, xl - 2, xr + 2, spring, r + 2);
      const outer = !inArch(x, y, xl - 11, xr + 11, spring, r + 11);
      if (outer) { c.set(x, y, P.arcadeDark); continue; }
      const ang = Math.atan2(y - spring, x - W / 2), seg = Math.floor((ang + Math.PI) / 0.16) % 2;
      c.set(x, y, inner ? P.arcadeLit : seg ? mix(P.arcade, P.arcadeLit, 0.25) : mix(P.arcade, P.arcadeDark, 0.2));
    }
  }
  // Columns at the tile edge (across x = 0, so they wrap), rim-lit on the window side.
  for (let y = 0; y < FLOOR; y++) for (let dx = -colW; dx < colW; dx++) {
    if (y < spring) continue; // Above the capital is the wall between the arches.
    const t = (dx + colW) / (2 * colW);
    let col = t < 0.12 ? P.arcadeLit : t > 0.8 ? P.arcadeDark : P.arcade;
    if (dx === -8 || dx === 1 || dx === 8) col = mix(col, P.arcadeDark, 0.55);
    c.set(dx, y, col);
  }
  // Capitals and bases.
  c.rect(-colW - 4, spring - 2, colW + 4, spring + 4, P.arcadeLit); c.rect(-colW - 3, spring + 4, colW + 3, spring + 8, P.arcadeDark);
  c.rect(-colW - 5, FLOOR - 20, colW + 5, FLOOR - 14, P.arcadeLit); c.rect(-colW - 5, FLOOR - 14, colW + 5, FLOOR, P.arcade);
  // (The banner at the crown of each arch is its own object now: see banner() below.)
  // Floor under the arcade.
  masonry(c, 0, FLOOR, W, H, P.arcadeDark, { bw: 24, bh: 6 });
  return c;
}

// ---- Banners: one at the crown of every arch, as its own object so the hub can swap it as the hall decays (tools/hub/hub.js, DECAY) ----
// Four looks, by wear: 0 the frayed crimson banner (Hub_Banner); 1 ragged (Hub_Banner_Ragged: uneven tails, loose threads, three slits, a few holes, chewed edges);
// 2 worn (Hub_Banner_Worn: shorter, faded, five slits, many holes, the emblem wearing off); 3 ripped (Hub_Banner_Ripped: half of it torn away on a slant, hanging by one
// side from a broken bar, faded, slit and holed all over, the emblem nearly gone). Each is drawn on the Mid layer over the arch crown at BANNER.top (1x) and saved at 2x.
// Pure functions of the position. tail: how much shorter the hem runs, tv: how uneven it is, chew: the chance a side-edge pixel survives, gone: the share of the emblem lost.
const BANNER = { bw: 13, bh: 92, top: 36 };
const WEAR = [null,
  { tail: 16, tv: 26, slits: [[-7, 34], [1, 46], [8, 28]], holes: [[-5, 58, 2.6], [6, 72, 2.1], [-8, 44, 1.6], [3, 30, 1.4]], chew: 0.62, fade: 0, gone: 0 },
  { tail: 30, tv: 30, slits: [[-9, 50], [-4, 40], [1, 56], [6, 36], [9, 48]], holes: [[-5, 58, 3.4], [6, 72, 3], [-8, 44, 2.2], [3, 30, 2], [8, 52, 2.4], [-2, 76, 2.6], [4, 20, 1.6], [-9, 66, 2]], chew: 0.42, fade: 0.28, gone: 0.35 },
  { tail: 54, tv: 36, slits: [[-10, 64], [-6, 56], [-2, 70], [2, 60], [5, 66], [9, 52]], holes: [[-5, 58, 5], [6, 72, 4.4], [-8, 44, 3.4], [3, 30, 3], [8, 52, 3.6], [-2, 76, 3.8], [4, 20, 2.4], [-9, 66, 3.2], [7, 36, 3], [0, 48, 3.4]], chew: 0.28, fade: 0.45, gone: 0.85, tear: true }
];
function banner(wear) {
  const { bw, bh } = BANNER, W = 2 * bw + 8, c = canvas(W, bh + 26), bx = W / 2, bTop = 2, K = WEAR[wear], fade = K ? K.fade : 0, dull = col => mix(col, [74, 62, 64], fade);
  const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
  // The bar the banner hangs from; the ripped one's bar is broken on the right.
  c.rect(bx - bw - 3, bTop - 2, bx + (K && K.tear ? 4 : bw + 3), bTop, dull(P.gold));
  for (let y = bTop; y < bTop + bh + 20; y++) for (let x = bx - bw; x < bx + bw; x++) {
    const dx = x - bx, row = y - bTop, edge = dx === -bw || dx === bw - 1, fold = dull(Math.sin(dx * 0.7) > 0.4 ? P.bannerDark : P.banner);
    if (!K) {
      const fray = bh + Math.round(Math.sin(x * 1.7) * 4 + Math.sin(x * 0.6) * 4 + (dx === 0 ? 8 : 0));
      if (row > fray || row >= bh + 10) continue;
      c.set(x, y, edge ? P.gold : fold); continue;
    }
    const seg = Math.floor((dx + bw) / 5);
    const tail = bh - K.tail + Math.round(hash(seg, 1) * K.tv + (hash(x, 2) - 0.5) * 7 + Math.sin(dx * 0.6) * 2);   // each 5 px tail ends at its own length, jagged
    const loose = row > tail && row < tail + 2 + hash(x, 5) * 9 && hash(x, 6) > 0.82;                              // a loose thread below the hem
    if (row > tail && !loose) continue;
    if (K.tear && row > 38 && dx > 3 - (row - 38) * 0.5 + (hash(row, 4) - 0.5) * 2.5) continue;                    // the right side is torn away on a slant, with a ragged edge
    if (K.slits.some(([sx, from]) => (dx === sx || dx === sx + 1 && hash(row, sx) > 0.5) && row > bh - from)) continue;
    if (K.holes.some(([hx, hy, hr]) => Math.hypot(dx - hx, row - hy) < hr)) continue;
    if (edge && row > 14 && hash(row, 9) > K.chew) continue;                                                       // the side edge is chewed away in places
    if (!edge && Math.abs(dx) >= bw - 2 && row > 24 && hash(row, 11 + dx) > 0.86 - (0.62 - K.chew) * 0.3) continue;
    c.set(x, y, loose ? dull(P.bannerDark) : edge ? dull(P.gold) : fold);
  }
  // A simple emblem: a pale ring with a vertical bar, wearing off as the banner does.
  for (let a = 0; a < 360; a += 3) { const t = a * Math.PI / 180, x = bx + Math.cos(t) * 6, y = bTop + 30 + Math.sin(t) * 6; if (!K || hash(a, 21) >= K.gone) if (c.get(x, Math.round(y))[3] > 0) c.set(x, y, dull(P.gold)); }
  for (let y = bTop + 22; y < bTop + 46; y++) if (!K || hash(y, 22) >= K.gone) if (c.get(bx, y)[3] > 0) c.set(bx, y, dull(P.gold));
  return c;
}

require("fs").mkdirSync(OUT, { recursive: true });
savePng(far(), path.join(OUT, "cathedral_far.png"));
savePng(mid(), path.join(OUT, "cathedral_mid.png"));
savePng(banner(0), path.join(OUT, "banner.png"));
savePng(banner(1), path.join(OUT, "banner_ragged.png"));
savePng(banner(2), path.join(OUT, "banner_worn.png"));
savePng(banner(3), path.join(OUT, "banner_ripped.png"));
