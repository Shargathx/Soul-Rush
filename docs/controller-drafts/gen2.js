// Pixel-art variations of the controls screen, drawn at 640x360 from the game's own art and doubled to 1280x720.
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
const OUT = __dirname, EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const BG = "C:/Users/Xero/Desktop/GDevelop projects/Soul Rush/assets/backgrounds/";
const FILES = ["hub/cathedral_far", "hub/cathedral_mid", "hub/banner", "hub/banner_ragged", "hub/candelabra", "hub/flame_torch_1", "hub/torch", "hub/chandelier", "hub/window_shattered_0", "hub/lectern",
  "graveyard/sky", "graveyard/moon", "graveyard/mountains_far", "graveyard/fence", "graveyard/dead_tree", "graveyard/angel"];
const data = {};
for (const f of FILES) data[f.split("/")[1]] = "data:image/png;base64," + fs.readFileSync(BG + f + ".png").toString("base64");

// Runs in the browser.
function draw(variant, data, img) {
  const cv = document.createElement("canvas"); cv.width = 640; cv.height = 360;
  const g = cv.getContext("2d"); g.imageSmoothingEnabled = false;
  const R = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
  const disc = (cx, cy, r, c) => { for (let y = -r; y <= r; y++) { const w = Math.floor(Math.sqrt(r * r + r * 0.8 - y * y)); R(cx - w, cy + y, 2 * w + 1, 1, c); } };
  const poly = (pts, c) => { const ys = pts.map(p => p[1]); for (let y = Math.min(...ys); y <= Math.max(...ys); y++) { const xs = []; pts.forEach((a, i) => { const b = pts[(i + 1) % pts.length]; if ((a[1] <= y + .5) !== (b[1] <= y + .5)) xs.push(a[0] + (y + .5 - a[1]) * (b[0] - a[0]) / (b[1] - a[1])); }); xs.sort((a, b) => a - b); for (let i = 0; i + 1 < xs.length; i += 2) R(xs[i], y, xs[i + 1] - xs[i], 1, c); } };
  const line = (pts, c) => { for (let i = 0; i + 1 < pts.length; i++) { let [x, y] = pts[i]; const [x2, y2] = pts[i + 1]; const n = Math.max(Math.abs(x2 - x), Math.abs(y2 - y)); for (let k = 0; k <= n; k++) R(x + (x2 - x) * k / n, y + (y2 - y) * k / n, 1, 1, c); } R(pts[0][0] - 1, pts[0][1] - 1, 3, 3, c); };

  // 5x7 font: each letter is seven rows of five bits.
  const F = { A: "0E11111F111111", B: "1E11111E11111E", C: "0E11101010110E", D: "1E11111111111E", E: "1F10101E10101F", F: "1F10101E101010", G: "0E11101711110F", H: "1111111F111111", I: "0E04040404040E", J: "0702020202120C", K: "11121418141211", L: "1010101010101F", M: "111B1515111111", N: "11191513111111", O: "0E11111111110E", P: "1E11111E101010", Q: "0E11111115120D", R: "1E11111E141211", S: "0F10100E01011E", T: "1F040404040404", U: "1111111111110E", V: "11111111110A04", W: "1111111515150A", X: "11110A040A1111", Y: "11110A04040404", Z: "1F01020408101F", 1: "040C040404040E", 2: "0E11010204081F", "/": "01010204081010", "-": "0000001F000000", "(": "02040808080402", ")": "08040202020408", ".": "00000000000404", "&": "0C12140815120D", " ": "00000000000000" };
  const width = (t, s = 1) => (t.length * 6 - 1) * s;
  const text = (t, x, y, c, s = 1, align = "left") => {
    t = t.toUpperCase(); if (align === "right") x -= width(t, s); if (align === "center") x -= Math.floor(width(t, s) / 2);
    for (const pass of [[s, "#000"], [0, c]]) [...t].forEach((ch, i) => { const d = F[ch] || F[" "]; for (let r = 0; r < 7; r++) { const bits = parseInt(d.substr(r * 2, 2), 16); for (let k = 0; k < 5; k++) if (bits & (16 >> k)) R(x + i * 6 * s + k * s + pass[0], y + r * s + pass[0], s, s, pass[1]); } });
  };

  // Buttons, centred on (cx, cy).
  const P = variant === "grimoire" ? { rim: "#3b2416", face: "#7a1d24", ink: "#f0dcb4" } : { rim: "#d9d0c0", face: "#16131b", ink: "#e9e1d3" };
  const btn = (n, cx, cy) => {
    if (n === "l1" || n === "r1" || n === "l2" || n === "r2") {
      const h = n[1] === "2" ? 17 : 13, w = 21, x = cx - 10, y = cy - (h >> 1);
      R(x + 2, y, w - 4, h, P.rim); R(x, y + 3, w, h - 3, P.rim); R(x + 2, y + 1, w - 4, h - 2, P.face); R(x + 1, y + 3, w - 2, h - 4, P.face);
      text(n, cx, y + h - 10, P.ink, 1, "center"); return;
    }
    if (n === "dpad" || n === "left" || n === "right") {
      R(cx - 4, cy - 10, 9, 21, P.rim); R(cx - 10, cy - 4, 21, 9, P.rim); R(cx - 3, cy - 9, 7, 19, P.face); R(cx - 9, cy - 3, 19, 7, P.face);
      if (n !== "right") R(cx - 9, cy - 2, 6, 5, "#c8323c"); if (n !== "left") R(cx + 4, cy - 2, 6, 5, "#c8323c"); return;
    }
    disc(cx, cy, 9, P.rim); disc(cx, cy, 8, P.face);
    const bright = variant === "grimoire";
    if (n === "x") for (let i = -4; i <= 4; i++) { R(cx + i, cy + i, 2, 1, bright ? P.ink : "#7fa6e0"); R(cx - i, cy + i, 2, 1, bright ? P.ink : "#7fa6e0"); }
    if (n === "o") { disc(cx, cy, 5, bright ? P.ink : "#e0646c"); disc(cx, cy, 3, P.face); }
    if (n === "square") { R(cx - 4, cy - 4, 9, 9, bright ? P.ink : "#d58ac4"); R(cx - 2, cy - 2, 5, 5, P.face); }
    if (n === "triangle") { poly([[cx, cy - 6], [cx + 7, cy + 5], [cx - 6, cy + 5]], bright ? P.ink : "#6fc3a6"); poly([[cx, cy - 2], [cx + 3, cy + 3], [cx - 2, cy + 3]], P.face); }
    if (n === "share") for (const d of [-4, 0, 4]) R(cx + d, cy - 4, 2, 9, P.ink);
    if (n === "start") for (const d of [-4, 0, 4]) R(cx - 4, cy + d, 9, 2, P.ink);
    if (n === "lstick") { disc(cx, cy, 5, P.ink); disc(cx, cy, 4, P.face); text("L", cx - 2, cy - 3, P.ink); }
  };
  const tile = (name, x, y, w, h) => { const i = img[name]; if (w) g.drawImage(i, x, y, w, h); else g.drawImage(i, x, y); };
  const shade = (a) => R(0, 0, 640, 360, "rgba(8,6,12," + a + ")");

  if (variant === "cathedral") {
    R(0, 0, 640, 360, "#0d0b12");
    for (let x = 0; x < 640; x += 320) tile("cathedral_far", x, -300);
    for (let x = -20; x < 640; x += 512) tile("cathedral_mid", x, -330);
    shade(0.55);
    tile("window_shattered_0", 8, -60, 56, 214); tile("window_shattered_0", 576, -60, 56, 214);
    tile("banner", 70, -20, 34, 118); tile("banner_ragged", 536, -20, 34, 118);
    for (const x of [14, 582]) tile("candelabra", x, 208);
    for (const x of [112, 508]) { tile("torch", x, 30, 14, 30); tile("flame_torch_1", x - 3, 6, 20, 32); }
    R(184, 14, 272, 40, "#3d3a46"); R(186, 16, 268, 36, "#1b1822"); text("CONTROLS", 320, 24, "#e9e1d3", 3, "center");
    // The controller, carved in stone.
    const body = [[228, 134], [268, 126], [290, 132], [350, 132], [372, 126], [412, 134], [434, 160], [448, 206], [456, 262], [450, 290], [432, 296], [410, 280], [384, 244], [368, 236], [272, 236], [256, 244], [230, 280], [208, 296], [190, 290], [184, 262], [192, 206], [206, 160]];
    const at = (s, dx, dy) => body.map(([x, y]) => [320 + (x - 320) * s + dx, 210 + (y - 210) * s + dy]);
    poly(at(1.04, 0, 5), "#08070a"); poly(at(1.03, 0, 0), "#8a8494"); poly(at(0.99, 0, 1), "#35313e"); poly(at(0.9, 0, 3), "#45414f");
    for (const [a, b, c, d] of [[262, 170, 14, 1], [275, 171, 1, 9], [360, 224, 20, 1], [398, 250, 1, 12], [224, 240, 11, 1]]) R(a, b, c, d, "#2a2731");
    R(300, 140, 40, 26, "#1b1822"); disc(320, 153, 6, "#7a1d24"); disc(320, 153, 3, "#c8323c");
    btn("l2", 252, 99); btn("r2", 388, 99); btn("l1", 252, 119); btn("r1", 388, 119);
    btn("share", 284, 150); btn("start", 356, 150); btn("dpad", 243, 171);
    btn("triangle", 397, 151); btn("o", 417, 171); btn("x", 397, 191); btn("square", 377, 171);
    for (const x of [281, 359]) { disc(x, 208, 16, "#1b1822"); disc(x, 208, 11, "#8a8494"); disc(x, 208, 9, "#2a2731"); }
    const L = [["l2", "Next power / spare", 98, [[240, 99], [176, 99]]], ["l1", "Deflect", 122, [[240, 119], [214, 119], [211, 122], [176, 122]]], ["share", "Talent trees", 148, [[273, 148], [176, 148]]], ["dpad", "Switch power", 176, [[231, 171], [214, 171], [209, 176], [176, 176]]], ["lstick", "Move", 208, [[264, 208], [176, 208]]]];
    const Q = [["r2", "Lunge", 92, [[400, 99], [450, 99], [457, 92], [464, 92]]], ["r1", "Attack", 116, [[400, 119], [448, 119], [451, 116], [464, 116]]], ["start", "Back / skip", 140, [[356, 139], [356, 134], [450, 134], [456, 140], [464, 140]]], ["triangle", "Deathblow", 164, [[408, 151], [445, 151], [458, 164], [464, 164]]], ["o", "Roll", 188, [[428, 171], [436, 171], [453, 188], [464, 188]]], ["x", "Confirm", 212, [[408, 191], [414, 191], [435, 212], [464, 212]]], ["square", "Use power", 252, [[377, 181], [377, 252], [464, 252]]]];
    for (const [n, t, y, p] of L) { line(p, "#c8323c"); btn(n, 164, y); text(t, 148, y - 3, "#e9e1d3", 1, "right"); }
    for (const [n, t, y, p] of Q) { line(p, "#c8323c"); btn(n, 476, y); text(t, 492, y - 3, "#e9e1d3"); }
    btn("x", 298, 335); text("Close", 312, 332, "#e9e1d3");
  }

  if (variant === "graveyard") {
    tile("sky", 0, 0, 640, 360);
    disc(320, 62, 46, "rgba(200,50,60,0.18)"); disc(320, 62, 38, "rgba(200,50,60,0.3)"); disc(320, 62, 30, "#b32c38"); disc(309, 54, 7, "#8f1f2c"); disc(332, 72, 5, "#8f1f2c"); disc(327, 48, 3, "#8f1f2c");
    for (let x = -30; x < 640; x += 254) tile("mountains_far", x, 244, 254, 70);
    tile("dead_tree", -30, 186, 136, 144); tile("angel", 596, 250);
    R(0, 314, 640, 46, "#0b0a0f"); for (let x = 0; x < 640; x += 64) tile("fence", x, 280, 64, 44);
    text("CONTROLS", 320, 18, "#f1e7d6", 3, "center");
    const stone = (x, w, title, rows) => {
      const y = 100, h = 216, m = x + w / 2;
      const arch = (o, c) => poly([[x + o, y + h - o], [x + o, y + 22], [x + 10, y + 8 + o], [m - 30, y - 6 + o], [m + 30, y - 6 + o], [x + w - 10, y + 8 + o], [x + w - o, y + 22], [x + w - o, y + h - o]], c);
      arch(0, "#08070a"); arch(2, "#6f6a7a"); arch(4, "#24212c");
      text(title, m, y + 10, "#d9535d", 2, "center"); R(x + 20, y + 30, w - 40, 1, "#6f6a7a");
      rows.forEach(([ics, label], i) => { const ry = y + 48 + i * 33; ics.forEach((n, k) => btn(n, x + 24 + k * 24, ry)); text(label, x + 24 + ics.length * 24, ry - 3, "#e9e1d3"); });
    };
    stone(28, 188, "COMBAT", [[["r1"], "Attack"], [["r2"], "Lunge"], [["l1"], "Deflect"], [["o"], "Roll"], [["x", "triangle"], "Deathblow"]]);
    stone(226, 188, "POWERS", [[["square"], "Use power"], [["l2"], "Next power"], [["left", "right"], "Switch power"], [["l2"], "Hold to spare"]]);
    stone(424, 188, "WORLD", [[["lstick"], "Move"], [["x", "triangle"], "Interact"], [["share"], "Talent trees"], [["start"], "Back / skip"]]);
    btn("x", 298, 340); text("Close", 312, 337, "#e9e1d3");
  }

  if (variant === "grimoire") {
    R(0, 0, 640, 360, "#0d0b12");
    for (let x = 0; x < 640; x += 320) tile("cathedral_far", x, -240);
    shade(0.7); tile("chandelier", 6, -90); tile("chandelier", 514, -90);
    R(52, 26, 536, 316, "#2a130f"); R(56, 30, 528, 308, "#4b1c1c");
    R(68, 38, 250, 290, "#d8c299"); R(322, 38, 250, 290, "#d8c299"); R(318, 36, 4, 296, "#6b4a32");
    for (let i = 0; i < 10; i++) { const a = "rgba(90,55,30," + (0.28 - i * 0.026) + ")"; R(317 - i, 38, 1, 290, a); R(322 + i, 38, 1, 290, a); R(68 + i, 38, 1, 290, a); R(571 - i, 38, 1, 290, a); }
    for (let i = 0; i < 260; i++) R(70 + (i * 97) % 500, 40 + (i * 53) % 284, 1 + (i % 3 === 0), 1, "#c3a97c");
    for (const [x, y] of [[74, 44], [560, 44], [74, 316], [560, 316]]) { R(x, y, 6, 6, "#7a1d24"); R(x + 2, y + 2, 2, 2, "#d8c299"); }
    const ink = (t, x, y, c, s = 1, align = "left") => { t = t.toUpperCase(); if (align === "center") x -= Math.floor(width(t, s) / 2); [...t].forEach((ch, i) => { const d = F[ch] || F[" "]; for (let r = 0; r < 7; r++) { const bits = parseInt(d.substr(r * 2, 2), 16); for (let k = 0; k < 5; k++) if (bits & (16 >> k)) R(x + i * 6 * s + k * s, y + r * s, s, s, c); } }); };
    const page = (m, title, rows) => {
      ink(title, m, 58, "#7a1d24", 2, "center"); R(m - 70, 78, 140, 1, "#7a1d24"); R(m - 2, 76, 5, 5, "#7a1d24");
      rows.forEach(([ics, label], i) => { const y = 102 + i * 28; ics.forEach((n, k) => btn(n, m - 92 + k * 24, y)); ink(label, m - 92 + ics.length * 24, y - 3, "#2e1c10"); for (let x = m - 92 + ics.length * 24 + width(label) + 6; x < m + 100; x += 4) R(x, y + 3, 1, 1, "#8a6c48"); });
    };
    page(193, "THE BLADE", [[["r1"], "Attack"], [["r2"], "Lunge"], [["l1"], "Deflect"], [["o"], "Roll"], [["x", "triangle"], "Deathblow"], [["square"], "Use power"], [["l2"], "Next / spare"]]);
    page(447, "THE ROAD", [[["lstick"], "Move"], [["left", "right"], "Switch power"], [["x", "triangle"], "Interact"], [["share"], "Talent trees"], [["start"], "Back / skip"]]);
    btn("x", 424, 302); ink("Close", 438, 299, "#2e1c10");
  }

  const big = document.createElement("canvas"); big.width = 1280; big.height = 720;
  const b = big.getContext("2d"); b.imageSmoothingEnabled = false; b.drawImage(cv, 0, 0, 1280, 720);
  document.body.appendChild(big);
}

for (const v of ["cathedral", "graveyard", "grimoire"]) {
  const html = path.join(OUT, v + ".html"), png = path.join(OUT, "variant_" + v + ".png");
  fs.writeFileSync(html, `<!doctype html><meta charset="utf-8"><body style="margin:0;overflow:hidden;background:#000"><script>
const data=${JSON.stringify(data)}, img={};
Promise.all(Object.keys(data).map(k=>new Promise(r=>{const i=img[k]=new Image();i.onload=r;i.onerror=r;i.src=data[k];}))).then(()=>(${draw.toString()})(${JSON.stringify(v)},data,img));
</script>`);
  execFileSync(EDGE, ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1", "--virtual-time-budget=4000", "--window-size=1280,720", "--screenshot=" + png, "file:///" + html.replace(/\\/g, "/")], { stdio: "ignore" });
  fs.unlinkSync(html);
}
console.log("done");
