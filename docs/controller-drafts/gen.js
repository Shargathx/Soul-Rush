// Draft controller art: button icons + a 1280x720 controls screen, rendered to PNG with headless Edge.
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
const OUT = __dirname, EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const MENU = "C:/Users/Xero/Desktop/GDevelop projects/Soul Rush/assets/Menu/main_menu.jpg";
const BONE = "#e9e1d3", RED = "#c8323c", DARK = "#15131a", DIM = "#9a9088";

// ---- icons, drawn in a 128x128 box ----
const line = (d, c, w = 10) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const round = inner => `<circle cx="64" cy="64" r="58" fill="${DARK}" stroke="${BONE}" stroke-width="6"/><circle cx="64" cy="64" r="49" fill="none" stroke="#3a3542" stroke-width="3"/>${inner}`;
const word = (t, y, s) => `<text x="64" y="${y}" font-family="Cambria, serif" font-weight="bold" style="font-variant-numeric:lining-nums" font-size="${s}" fill="${BONE}" text-anchor="middle">${t}</text>`;
const bumper = t => `<path d="M6 92 V58 Q6 34 34 34 H94 Q122 34 122 58 V92 Q122 98 116 98 H12 Q6 98 6 92Z" fill="${DARK}" stroke="${BONE}" stroke-width="6"/>${word(t, 84, 48)}`;
const trigger = t => `<path d="M20 116 V52 Q20 8 64 8 Q108 8 108 52 V116 Q108 122 102 122 H26 Q20 122 20 116Z" fill="${DARK}" stroke="${BONE}" stroke-width="6"/>${word(t, 86, 46)}`;
const dpad = dir => {
  const arm = { up: [46, 8, 36, 44], down: [46, 76, 36, 44], left: [8, 46, 44, 36], right: [76, 46, 44, 36] }[dir];
  return `<path d="M46 8 H82 V46 H120 V82 H82 V120 H46 V82 H8 V46 H46Z" fill="${DARK}" stroke="${BONE}" stroke-width="6" stroke-linejoin="round"/><rect x="${arm[0] + 4}" y="${arm[1] + 4}" width="${arm[2] - 8}" height="${arm[3] - 8}" rx="4" fill="${RED}"/>`;
};
const ICONS = {
  x: round(line("M42 42 L86 86 M86 42 L42 86", "#7fa6e0")),
  o: round(`<circle cx="64" cy="64" r="26" fill="none" stroke="#e0646c" stroke-width="10"/>`),
  square: round(line("M41 41 H87 V87 H41Z", "#d58ac4")),
  triangle: round(line("M64 36 L92 82 H36Z", "#6fc3a6")),
  l1: bumper("L1"), r1: bumper("R1"), l2: trigger("L2"), r2: trigger("R2"),
  share: round(line("M44 46 H84 M44 64 H84 M44 82 H84", BONE, 8)).replace("M44 46 H84 M44 64 H84 M44 82 H84", "M46 44 V84 M64 44 V84 M82 44 V84"),
  start: round(line("M42 46 H86 M42 64 H86 M42 82 H86", BONE, 8)),
  up: dpad("up"), down: dpad("down"), left: dpad("left"), right: dpad("right"),
  lstick: round(`<circle cx="64" cy="64" r="30" fill="#2a2631" stroke="${BONE}" stroke-width="5"/>${word("L", 78, 40)}`)
};
const icon = (n, cx, cy, s) => `<svg x="${cx - s / 2}" y="${cy - s / 2}" width="${s}" height="${s}" viewBox="0 0 128 128">${ICONS[n]}</svg>`;

// ---- the controls screen ----
const art = "data:image/jpeg;base64," + fs.readFileSync(MENU).toString("base64");
const text = (t, x, y, s, c, anchor = "start", extra = "") => `<text x="${x}" y="${y}" font-family="Georgia, serif" font-size="${s}" fill="${c}" text-anchor="${anchor}" stroke="#000" stroke-width="4" paint-order="stroke" ${extra}>${t}</text>`;
const lead = pts => `<polyline points="${pts}" fill="none" stroke="${RED}" stroke-width="2"/><circle cx="${pts.split(" ")[0].split(",")[0]}" cy="${pts.split(" ")[0].split(",")[1]}" r="3.5" fill="${RED}"/>`;
const stick = (cx, cy) => `<circle cx="${cx}" cy="${cy}" r="31" fill="#0d0b11" stroke="#4a4453" stroke-width="3"/><circle cx="${cx}" cy="${cy}" r="21" fill="#2a2631" stroke="${BONE}" stroke-width="2"/>`;

const pad =
  `<path d="M480 262 C520 248 560 256 580 266 H700 C720 256 760 248 800 262 C852 276 882 330 900 420 C918 510 912 578 872 588 C832 598 800 548 770 508 C752 486 730 482 700 482 H580 C550 482 528 486 510 508 C480 548 448 598 408 588 C368 578 362 510 380 420 C398 330 428 276 480 262Z" fill="#1d1a23" stroke="${BONE}" stroke-width="4"/>` +
  `<rect x="592" y="278" width="96" height="58" rx="10" fill="#121017" stroke="#4a4453" stroke-width="3"/>` +
  icon("l2", 500, 204, 44) + icon("r2", 780, 204, 44) + icon("l1", 500, 243, 48) + icon("r1", 780, 243, 48) +
  icon("share", 565, 300, 28) + icon("start", 715, 300, 28) +
  icon("left", 500, 340, 92) + `<svg x="454" y="294" width="92" height="92" viewBox="0 0 128 128"><rect x="80" y="50" width="36" height="28" rx="4" fill="${RED}"/></svg>` +  // D-pad, left and right lit
  `<rect x="536" y="326" width="0" height="0"/>` +
  icon("triangle", 780, 298, 42) + icon("o", 822, 340, 42) + icon("x", 780, 382, 42) + icon("square", 738, 340, 42) +
  stick(562, 432) + stick(702, 432);

// [icon(s), label, row y, leader line points (button first)]
const LEFT = [
  [["l2"], "Next power  ·  hold to spare", 176, "478,200 420,200 396,176 318,176"],
  [["l1"], "Deflect", 236, "474,243 318,243"],
  [["share"], "Talent trees (altar)", 290, "565,286 565,274 530,274 514,290 318,290"],
  [["left", "right"], "Previous / next power", 372, "462,340 400,340 368,372 318,372"],
  [["lstick"], "Move  ·  menu up / down", 450, "531,432 340,432 322,450 318,450"]
];
const RIGHT = [
  [["r2"], "Lunge (heavy attack)", 176, "802,200 860,200 884,176 962,176"],
  [["r1"], "Attack", 232, "806,243 930,243 941,232 962,232"],
  [["start"], "Back  ·  skip", 284, "715,286 715,272 930,272 942,284 962,284"],
  [["triangle"], "Deathblow  ·  interact", 336, "801,298 880,298 918,336 962,336"],
  [["o"], "Roll", 392, "843,340 866,340 918,392 962,392"],
  [["x"], "Deathblow  ·  confirm", 448, "801,382 824,382 890,448 962,448"],
  [["square"], "Use power", 506, "738,362 738,506 962,506"]
];
const rows = (list, left) => list.map(([ics, label, y, pts]) => {
  let s = lead(pts);
  if (left) { const xs = ics.length > 1 ? [256, 296] : [296]; s += ics.map((n, i) => icon(n, xs[i], y, 36)).join("") + text(label, xs[0] - 28, y + 7, 20, BONE, "end"); }
  else s += icon(ics[0], 984, y, 36) + text(label, 1012, y + 7, 20, BONE);
  return s;
}).join("");

const screen = `<image href="${art}" x="0" y="-4" width="1280" height="728" preserveAspectRatio="xMidYMid slice"/><rect width="1280" height="720" fill="#07060a" opacity="0.86"/>` +
  text("CONTROLS", 640, 92, 46, BONE, "middle", 'letter-spacing="6"') +
  `<path d="M520 116 H626 M654 116 H760" stroke="${RED}" stroke-width="2"/><path d="M640 108 L648 116 L640 124 L632 116Z" fill="${RED}"/>` +
  pad + rows(LEFT, true) + rows(RIGHT, false) +
  text("The keyboard keeps working alongside the controller.", 640, 640, 16, DIM, "middle") +
  icon("x", 602, 676, 28) + text("Close", 624, 682, 18, BONE);

// ---- render ----
const render = (name, w, h, body) => {
  const html = path.join(OUT, name + ".html"), png = path.join(OUT, name + ".png");
  fs.writeFileSync(html, `<!doctype html><meta charset="utf-8"><body style="margin:0;overflow:hidden"><svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`);
  execFileSync(EDGE, ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1", "--default-background-color=00000000", `--window-size=${w},${h}`, "--screenshot=" + png, "file:///" + html.replace(/\\/g, "/")], { stdio: "ignore" });
  fs.unlinkSync(html);
};
fs.mkdirSync(path.join(OUT, "buttons"), { recursive: true });
for (const n of Object.keys(ICONS)) render("buttons/" + n, 128, 128, ICONS[n]);
render("controls_screen", 1280, 720, screen);
// contact sheet of the icons
const names = Object.keys(ICONS);
render("buttons_sheet", 1000, 340, `<rect width="1000" height="340" fill="#2b2733"/>` + names.map((n, i) => icon(n, 70 + (i % 8) * 123, 80 + Math.floor(i / 8) * 165, 100) + text(n, 70 + (i % 8) * 123, 160 + Math.floor(i / 8) * 165, 18, BONE, "middle")).join(""));
console.log("done", names.length);
