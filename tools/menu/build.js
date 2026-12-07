// Builds the Main_Menu scene (layouts/main_menu.json): the concept art filling the screen and one script event, tools/menu/menu.runtime.js,
// which draws the title and New Game / Continue / Exit. Registers the art and the scene, and makes Main_Menu the scene the game starts in.
// Safe to run again: it rebuilds the scene from scratch.  node tools/menu/build.js
const fs = require("fs");
const path = require("path");
const L = require("../bosses/lib.js");

const SCENE = "Main_Menu";
const ART = "assets/Menu/main_menu.jpg";
const HUB_MUSIC = require("../hub/hub.js").music;
const CFG = { saveKey: "SoulRush.progress", newGame: "Tutorial_Level", continueScene: "HUB_Area", music: { file: HUB_MUSIC.file, volume: HUB_MUSIC.volume, channel: HUB_MUSIC.channel },
  sounds: { select: "assets/Sfx/menu/select.wav", back: "assets/Sfx/menu/back.wav", volume: 35 } }; // The clicks: tools/fx/menu_sounds.js.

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
const tpl = L.readJson("layouts/tutorial_level.json");
const layer = (name, cameras) => Object.assign(JSON.parse(JSON.stringify(tpl.layers.find(l => l.name === "Background"))), { name, cameras: cameras || [], effects: [] });
const scene = {
  b: 0, disableInputWhenNotFocused: true, mangledName: SCENE.replace(/_/g, "_95"), name: SCENE, r: 0, renderer3DWorldScale: 100,
  standardSortMethod: true, stopSoundsOnStartup: true, title: "", v: 0,
  uiSettings: Object.assign({}, tpl.uiSettings, { zoomFactor: 0.6, selectedLayer: "" }),
  objectsGroups: [], variables: [],
  instances: [L.instance("Menu_Art", Math.round((W - w) / 2), Math.round((H - h) / 2), w, h, 1, "")],
  objects: [art],
  objectsFolderStructure: { folderName: "__ROOT", children: [{ objectName: "Menu_Art" }] },
  events: [
    L.comment("Main_Menu: the game starts here. Made by tools/menu/build.js; edit tools/menu/menu.runtime.js and rerun it. New Game goes to " + CFG.newGame + " (with a fresh save), Continue to " + CFG.continueScene + " (shown only when there is a save), Exit quits. It plays the hub's music, which carries on into the hub on Continue."),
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
// The clicks, preloaded as sounds so they play at once.
for (const f of [CFG.sounds.select, CFG.sounds.back]) {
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
