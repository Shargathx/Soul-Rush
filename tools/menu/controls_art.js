// Draws the two pages of the main menu's Controls screen (assets/Menu/controls.png: controller; controls_keys.png: keyboard and mouse) at 640x360 from the game's own art, doubled to 1280x720, with
// headless Edge (set EDGE to another Chromium if needed). The button layout is tools/controller/pad.js's, the keys are the game's own: change them together.
// Usage: node tools/menu/controls_art.js
const fs = require("fs"), path = require("path"), os = require("os"), { execFileSync } = require("child_process");
const ROOT = path.join(__dirname, "../.."), BG = path.join(ROOT, "assets/backgrounds/");
const EDGE = process.env.EDGE || "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const FILES = ["hub/cathedral_far", "hub/cathedral_mid", "hub/banner", "hub/banner_ragged", "hub/candelabra", "hub/flame_torch_1", "hub/torch", "hub/window_shattered_0"];
const data = {};
for (const f of FILES) data[f.split("/")[1]] = "data:image/png;base64," + fs.readFileSync(BG + f + ".png").toString("base64");

// Runs in the browser.
function draw(data, img, page) {
  const cv = document.createElement("canvas"); cv.width = 640; cv.height = 360;
  const g = cv.getContext("2d"); g.imageSmoothingEnabled = false;
  const R = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
  const disc = (cx, cy, r, c) => { for (let y = -r; y <= r; y++) { const w = Math.floor(Math.sqrt(r * r + r * 0.8 - y * y)); R(cx - w, cy + y, 2 * w + 1, 1, c); } };
  const poly = (pts, c) => { const ys = pts.map(p => p[1]); for (let y = Math.min(...ys); y <= Math.max(...ys); y++) { const xs = []; pts.forEach((a, i) => { const b = pts[(i + 1) % pts.length]; if ((a[1] <= y + .5) !== (b[1] <= y + .5)) xs.push(a[0] + (y + .5 - a[1]) * (b[0] - a[0]) / (b[1] - a[1])); }); xs.sort((a, b) => a - b); for (let i = 0; i + 1 < xs.length; i += 2) R(xs[i], y, xs[i + 1] - xs[i], 1, c); } };
  const line = (pts, c) => { for (let i = 0; i + 1 < pts.length; i++) { let [x, y] = pts[i]; const [x2, y2] = pts[i + 1]; const n = Math.max(Math.abs(x2 - x), Math.abs(y2 - y)); for (let k = 0; k <= n; k++) R(x + (x2 - x) * k / n, y + (y2 - y) * k / n, 1, 1, c); } R(pts[0][0] - 1, pts[0][1] - 1, 3, 3, c); };

  // 5x7 font: each letter is seven rows of five bits.
  const F = { A: "0E11111F111111", B: "1E11111E11111E", C: "0E11101010110E", D: "1E11111111111E", E: "1F10101E10101F", F: "1F10101E101010", G: "0E11101711110F", H: "1111111F111111", I: "0E04040404040E", J: "0702020202120C", K: "11121418141211", L: "1010101010101F", M: "111B1515111111", N: "11191513111111", O: "0E11111111110E", P: "1E11111E101010", Q: "0E11111115120D", R: "1E11111E141211", S: "0F10100E01011E", T: "1F040404040404", U: "1111111111110E", V: "11111111110A04", W: "1111111515150A", X: "11110A040A1111", Y: "11110A04040404", Z: "1F01020408101F", 1: "040C040404040E", 2: "0E11010204081F", "/": "01010204081010", "-": "0000001F000000", "(": "02040808080402", ")": "08040202020408", ".": "00000000000404", "&": "0C12140815120D", " ": "00000000000000", ":": "00040000040000", "<": "02040810080402", ">": "08040201020408" };
  const width = (t, s = 1) => (t.length * 6 - 1) * s;
  const text = (t, x, y, c, s = 1, align = "left") => {
    t = t.toUpperCase(); if (align === "right") x -= width(t, s); if (align === "center") x -= Math.floor(width(t, s) / 2);
    for (const pass of [[s, "#000"], [0, c]]) [...t].forEach((ch, i) => { const d = F[ch] || F[" "]; for (let r = 0; r < 7; r++) { const bits = parseInt(d.substr(r * 2, 2), 16); for (let k = 0; k < 5; k++) if (bits & (16 >> k)) R(x + i * 6 * s + k * s + pass[0], y + r * s + pass[0], s, s, pass[1]); } });
  };

  // Buttons, centred on (cx, cy).
  const P = { rim: "#d9d0c0", face: "#16131b", ink: "#e9e1d3" };
  const btn = (n, cx, cy) => {
    if (n === "l1" || n === "r1" || n === "l2" || n === "r2") {
      const h = n[1] === "2" ? 17 : 13, w = 21, x = cx - 10, y = cy - (h >> 1);
      R(x + 2, y, w - 4, h, P.rim); R(x, y + 3, w, h - 3, P.rim); R(x + 2, y + 1, w - 4, h - 2, P.face); R(x + 1, y + 3, w - 2, h - 4, P.face);
      text(n, cx, y + ((h - 7) >> 1), P.ink, 1, "center"); return;
    }
    if (n === "dpad" || n === "left" || n === "right") {
      R(cx - 4, cy - 10, 9, 21, P.rim); R(cx - 10, cy - 4, 21, 9, P.rim); R(cx - 3, cy - 9, 7, 19, P.face); R(cx - 9, cy - 3, 19, 7, P.face);
      if (n !== "right") R(cx - 9, cy - 2, 6, 5, "#c8323c"); if (n !== "left") R(cx + 4, cy - 2, 6, 5, "#c8323c"); return;
    }
    disc(cx, cy, 9, P.rim); disc(cx, cy, 8, P.face);
    if (n === "x") for (let i = -4; i <= 4; i++) { R(cx + i - 1, cy + i, 3, 1, "#7fa6e0"); R(cx - i - 1, cy + i, 3, 1, "#7fa6e0"); }
    if (n === "o") { disc(cx, cy, 5, "#e0646c"); disc(cx, cy, 3, P.face); }
    if (n === "square") { R(cx - 4, cy - 4, 9, 9, "#d58ac4"); R(cx - 2, cy - 2, 5, 5, P.face); }
    if (n === "triangle") { poly([[cx, cy - 6], [cx + 7, cy + 5], [cx - 6, cy + 5]], "#6fc3a6"); poly([[cx, cy - 2], [cx + 3, cy + 3], [cx - 2, cy + 3]], P.face); }
    if (n === "share") for (const d of [-4, 0, 4]) R(cx + d - (d < 0 ? 1 : 0), cy - 4, 2 - (d === 0 ? 1 : 0), 9, P.ink);
    if (n === "start") for (const d of [-4, 0, 4]) R(cx - 4, cy + d - (d > 0 ? 0 : d < 0 ? 1 : 0), 9, 2 - (d === 0 ? 1 : 0), P.ink);
    if (n === "lstick") { disc(cx, cy, 5, P.ink); disc(cx, cy, 4, P.face); text("L", cx - 2, cy - 3, P.ink); }
  };
  const tile = (name, x, y, w, h) => { const i = img[name]; if (w) g.drawImage(i, x, y, w, h); else g.drawImage(i, x, y); };
  const shade = (a) => R(0, 0, 640, 360, "rgba(8,6,12," + a + ")");

  {
    R(0, 0, 640, 360, "#0d0b12");
    for (let x = 0; x < 640; x += 320) tile("cathedral_far", x, -300);
    for (let x = -20; x < 640; x += 512) tile("cathedral_mid", x, -330);
    shade(0.55);
    tile("window_shattered_0", 8, -60, 56, 214); tile("window_shattered_0", 576, -60, 56, 214);
    tile("banner", 70, -20, 34, 118); tile("banner_ragged", 536, -20, 34, 118);
    for (const x of [14, 582]) tile("candelabra", x, 208);
    for (const x of [112, 508]) { tile("torch", x, 30, 14, 30); tile("flame_torch_1", x - 3, 6, 20, 32); }
    R(184, 14, 272, 40, "#3d3a46"); R(186, 16, 268, 36, "#1b1822"); text("CONTROLS", 320, 24, "#e9e1d3", 3, "center");
    const hint = (t) => { text("A / D:", 130, 335, "#c8323c"); text(t, 172, 335, "#e9e1d3"); text("Esc /", 424, 335, "#e9e1d3"); btn("x", 472, 338); text("Close", 486, 335, "#e9e1d3"); };
    if (page === "keys") {
      const C = { move: "#7fa6e0", fight: "#c8323c", power: "#b27ad6", world: "#d8b15a" };
      const key = (x, y, t, w = 22, c) => { R(x, y, w, 22, "#08070a"); R(x, y, w, 20, c || "#8a8494"); R(x + 2, y + 2, w - 4, 16, c ? "#1b1822" : "#35313e"); if (t) text(t, x + Math.floor((w - width(t)) / 2), y + 6, c ? "#fff" : "#8a8494"); };
      const lit = { Q: C.fight, E: C.power, R: C.power, T: C.world, A: C.move, D: C.move, F: C.fight, J: C.fight, K: C.fight };
      R(30, 66, 470, 168, "#8a8494"); R(32, 68, 466, 164, "#1b1822");
      const row = (y, x, keys) => keys.forEach(k => { const [t, w] = Array.isArray(k) ? k : [k, 22]; key(x, y, t, w, lit[t]); x += w + 3; });
      key(40, 74, "Esc", 26, C.world); for (let i = 0; i < 12; i++) key(90 + i * 25 + Math.floor(i / 4) * 10, 74, "");
      row(100, 40, ["", "", "", "", "", "", "", "", "", "", "", "", "", ["", 40]]);
      row(125, 40, [["Tab", 34], "Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P", "", ""]);
      row(150, 40, [["Caps", 42], "A", "S", "D", "F", "G", "H", "J", "K", "L", "", ""]);
      row(175, 40, [["Shift", 54], "Z", "X", "C", "V", "B", "N", "M", "", "", ""]);
      row(200, 40, [["Ctrl", 30], ["", 30], ["Alt", 30]]); key(139, 200, "Space", 150, C.move); row(200, 292, [["", 30], ["", 30]]);
      key(432, 176, ""); key(408, 200, "<", 22, C.power); key(432, 200, "", 22); key(456, 200, ">", 22, C.power);
      // The mouse: left button attacks, right button deflects.
      const oval = (o, c) => poly([[540 + o, 108], [552, 96 + o], [584, 96 + o], [596 - o, 108], [596 - o, 188], [582, 204 - o], [554, 204 - o], [540 + o, 188]], c);
      oval(0, "#8a8494"); oval(2, "#35313e"); poly([[543, 109], [553, 99], [566, 99], [566, 142], [543, 142]], C.fight); poly([[570, 99], [583, 99], [593, 109], [593, 142], [570, 142]], C.fight);
      R(542, 143, 52, 2, "#08070a"); R(566, 99, 4, 44, "#08070a"); R(565, 110, 6, 18, "#d9d0c0");
      text("Attack", 536, 80, "#e9e1d3", 1, "center"); line([[536, 90], [536, 94], [552, 116]], "#d9d0c0");
      text("Deflect", 604, 80, "#e9e1d3", 1, "center"); line([[604, 90], [604, 94], [584, 116]], "#d9d0c0");
      // What each key does: four columns, three rows.
      const item = (x, y, keys, t, c) => { let k = x; for (const n of keys) { const w = Math.max(18, width(n) + 8); key(k, y, n, w, c); k += w + 3; } text(t, k + 3, y + 7, "#e9e1d3"); };
      R(30, 242, 580, 82, "rgba(8,7,10,0.85)");
      item(36, 246, ["A", "D"], "Move", C.move); item(36, 272, ["Space"], "Roll", C.move); item(36, 298, ["Q"], "Lunge", C.fight);
      item(160, 246, ["J", "LMB"], "Attack", C.fight); item(160, 272, ["K", "RMB"], "Deflect", C.fight); item(160, 298, ["F"], "Deathblow / use", C.fight);
      item(308, 246, ["R"], "Use power", C.power); item(308, 272, ["E"], "Next power", C.power); item(308, 298, ["E"], "Mercy (hold)", C.power);
      item(448, 246, ["<", ">"], "Switch power", C.power); item(448, 272, ["T"], "Talent trees", C.world); item(448, 298, ["Esc"], "Back / skip", C.world);
      hint("Controller");
    } else {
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
    // Mercy has its own row: L2 tapped is the next power, held it spares (deathblow is Triangle / Cross, on the right).
    const L = [["l2", "Next power", 84, [[240, 99], [206, 99], [191, 84], [176, 84]]], ["l2", "Mercy (hold)", 107, [[240, 99], [206, 99], [199, 106], [176, 106]]], ["l1", "Deflect", 130, [[240, 119], [214, 119], [203, 130], [176, 130]]], ["share", "Talent trees", 155, [[273, 148], [221, 148], [214, 155], [176, 155]]], ["dpad", "Switch power", 181, [[231, 171], [215, 171], [205, 181], [176, 181]]], ["lstick", "Move", 210, [[264, 208], [196, 208], [194, 210], [176, 210]]]];
    const Q = [["r2", "Lunge", 92, [[400, 99], [450, 99], [457, 92], [464, 92]]], ["r1", "Attack", 116, [[400, 119], [448, 119], [451, 116], [464, 116]]], ["start", "Back / skip", 140, [[356, 139], [356, 134], [450, 134], [456, 140], [464, 140]]], ["triangle", "Deathblow", 164, [[408, 151], [445, 151], [458, 164], [464, 164]]], ["o", "Roll", 188, [[428, 171], [436, 171], [453, 188], [464, 188]]], ["x", "Confirm", 212, [[408, 191], [414, 191], [435, 212], [464, 212]]], ["square", "Use power", 252, [[377, 181], [377, 252], [464, 252]]]];
    for (const [n, t, y, p] of L) { line(p, "#c8323c"); btn(n, 164, y); text(t, 148, y - 3, "#e9e1d3", 1, "right"); }
    for (const [n, t, y, p] of Q) { line(p, "#c8323c"); btn(n, 476, y); text(t, 492, y - 3, "#e9e1d3"); }
    hint("Keyboard & mouse");
    }
  }

  const big = document.createElement("canvas"); big.width = 1280; big.height = 720;
  const b = big.getContext("2d"); b.imageSmoothingEnabled = false; b.drawImage(cv, 0, 0, 1280, 720);
  document.body.appendChild(big);
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "controls-")), html = path.join(tmp, "controls.html");
for (const [page, file] of [["pad", "controls"], ["keys", "controls_keys"]]) {
const png = path.join(ROOT, "assets/Menu/" + file + ".png");
fs.writeFileSync(html, `<!doctype html><meta charset="utf-8"><body style="margin:0;overflow:hidden;background:#000"><script>
const data=${JSON.stringify(data)}, img={};
Promise.all(Object.keys(data).map(k=>new Promise(r=>{const i=img[k]=new Image();i.onload=r;i.onerror=r;i.src=data[k];}))).then(()=>(${draw.toString()})(data,img,${JSON.stringify(page)}));
</script>`);
execFileSync(EDGE, ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1", "--virtual-time-budget=4000", "--window-size=1280,720", "--screenshot=" + png, "file:///" + html.replace(/\\/g, "/")], { stdio: "ignore" });
console.log(png + " written");
}
fs.rmSync(tmp, { recursive: true, force: true });
