// Builds the Main_Menu scene (layouts/main_menu.json): the concept art filling the screen and one script event, tools/menu/menu.runtime.js,
// which draws the title and New Game / Continue / Controls / Exit. Registers the art and the scene, and makes Main_Menu the scene the game starts in.
// Safe to run again: it rebuilds the scene from scratch.  node tools/menu/build.js
const fs = require("fs");
const path = require("path");
const L = require("../bosses/lib.js");

const SCENE = "Main_Menu";
const ART = "assets/Menu/main_menu.jpg";
// The music: Cathedral of Ashes (made by the developer in Suno; the mp3 original is in assets (raw)/music). Volume 16 matches its loudness
// to the hub's track at 13.5 (it is about 1.5 dB quieter). The clicks and the swoosh: tools/fx/menu_sounds.js.
const SHEET = "assets/Menu/controls.png";      // The controls pages: tools/menu/controls_art.js draws them.
const KEYS = "assets/Menu/controls_keys.png";
const CFG = { controls: SHEET, controlsKeys: KEYS, saveKey: "SoulRush.progress", newGame: "Tutorial_Level", continueScene: "HUB_Area", music: { file: "assets/Music/cathedral_of_ashes.ogg", volume: 16, channel: 1 },
  modes: { tailored: "A set path. The gates open one at a time, in order, so you learn the game and its powers as you go.", free: "Every gate is open to you from the start. Take the bosses on in any order." },
  sounds: { select: "assets/Sfx/menu/select.wav", back: "assets/Sfx/menu/back.wav", move: "assets/Sfx/menu/move.wav", volume: 35 } };

// The art is a JPEG: read its size from the SOF marker.
function jpgSize(rel) {
  const b = fs.readFileSync(path.join(L.ROOT, rel));
  for (let i = 2; i < b.length;) {
    const m = b[i + 1], len = b.readUInt16BE(i + 2);
    if (m >= 0xc0 && m <= 0xc3) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
    i += 2 + len;
  }
  throw new Error("no size in " + rel);
}

const project = L.readJson("Soul Rush.json");
const W = project.properties.windowWidth, H = project.properties.windowHeight;
const [iw, ih] = jpgSize(ART);
// Cover the screen, keeping the art's shape, centred.
const k = Math.max(W / iw, H / ih), w = Math.round(iw * k), h = Math.round(ih * k);

const art = L.spriteObject("Menu_Art", {}, [L.animation("Art", [{ image: ART, origin: [0, 0], mask: null }], 1, false)]);
// Never placed: it is in the scene so the picture is loaded with it (the script draws it).
const sheet = L.spriteObject("Controls_Art", {}, [L.animation("Controller", [{ image: SHEET, origin: [0, 0], mask: null }], 1, false), L.animation("Keyboard", [{ image: KEYS, origin: [0, 0], mask: null }], 1, false)]);
const tpl = L.readJson("layouts/tutorial_level.json");
const layer = (name, cameras) => Object.assign(JSON.parse(JSON.stringify(tpl.layers.find(l => l.name === "Background"))), { name, cameras: cameras || [], effects: [] });
const scene = {
  b: 0, disableInputWhenNotFocused: true, mangledName: SCENE.replace(/_/g, "_95"), name: SCENE, r: 0, renderer3DWorldScale: 100,
  standardSortMethod: true, stopSoundsOnStartup: true, title: "", v: 0,
  uiSettings: Object.assign({}, tpl.uiSettings, { zoomFactor: 0.6, selectedLayer: "" }),
  objectsGroups: [], variables: [],
  instances: [L.instance("Menu_Art", Math.round((W - w) / 2), Math.round((H - h) / 2), w, h, 1, "")],
  objects: [art, sheet],
  objectsFolderStructure: { folderName: "__ROOT", children: [{ objectName: "Menu_Art" }, { objectName: "Controls_Art" }] },
  events: [
    L.comment("Main_Menu: the game starts here. Made by tools/menu/build.js; edit tools/menu/menu.runtime.js and rerun it. New Game goes to " + CFG.newGame + " (with a fresh save), Continue to " + CFG.continueScene + " (shown only when there is a save), Exit quits. It plays its own track, Cathedral of Ashes, which fades out with the screen."),
    L.comment("The menu: draws the title and rows on the UI layer, reads keys, mouse and gamepad, and fades out to the chosen scene."),
    L.jsEvent("const CFG = " + JSON.stringify(CFG) + ";\n" + fs.readFileSync(path.join(__dirname, "menu.runtime.js"), "utf8"))
  ],
  layers: [layer("", tpl.layers.find(l => l.name === "").cameras), layer("UI")],
  behaviorsSharedData: []
};
L.writeJson("layouts/" + SCENE.toLowerCase() + ".json", scene);

// The art is painted, not pixel art: smoothed. JPEG metadata, unlike registerImages' PNG default.
const have = project.resources.resources.find(r => r.name === ART);
const res = { file: ART, kind: "image", metadata: JSON.stringify({ localFilePath: ART, extension: ".jpg" }), name: ART, smoothed: true, userAdded: false };
if (have) Object.assign(have, res); else project.resources.resources.push(res);
// The controls pages are pixel art: not smoothed.
for (const f of [SHEET, KEYS]) {
  const want = { file: f, kind: "image", metadata: "", name: f, smoothed: false, userAdded: false };
  const had = project.resources.resources.find(r => r.name === f);
  if (had) Object.assign(had, want); else project.resources.resources.push(want);
}
// The music and the clicks, preloaded as sounds so they start at once (as the hub's music is).
for (const f of [CFG.music.file, CFG.sounds.select, CFG.sounds.back, CFG.sounds.move]) {
  const want = { file: f, kind: "audio", metadata: "", name: f, preloadAsMusic: false, preloadAsSound: true, preloadInCache: false, userAdded: false };
  const had = project.resources.resources.find(r => r.name === f);
  if (had) Object.assign(had, want); else project.resources.resources.push(want);
}
L.registerSplit(project, "layouts", "/layouts/" + SCENE.toLowerCase());
// First in the scene list, and the first scene.
project.layouts.sort((a, b) => (b.referenceTo === "/layouts/" + SCENE.toLowerCase()) - (a.referenceTo === "/layouts/" + SCENE.toLowerCase()));
const tree = project.layoutsFolderStructure;
tree.children = [{ itemName: SCENE }].concat(tree.children.filter(c => c.itemName !== SCENE));
project.firstLayout = SCENE;
L.writeJson("Soul Rush.json", project);
console.log(SCENE + ": art " + iw + "x" + ih + " drawn at " + w + "x" + h + "; first scene");
