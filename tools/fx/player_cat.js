// The player's Zoomies (the Cat's pet ending power, tools/powers/runtime.js): the friendly cat that dashes across the arena. The Cat object lives only
// in its own scene, so the player needs a GLOBAL one, made of the same frames (cut by tools/bosses/build.js).
//   Player_Cat  animations Bow (the play bow, its tell) and Dash (the sprint). 32 px frames, drawn at 7x like the Cat. Origin: the bottom middle.
//
//   node tools/fx/player_cat.js --install   adds the global object to the project (build the Cat first if the frames are missing). Close GDevelop first.
//                                           Safe to run again.
const fs = require("fs");
const path = require("path");
const L = require("../bosses/lib.js");
const ROOT = path.join(__dirname, "..", "..");

if (require.main === module && process.argv[2] === "--install") {
  const files = name => {
    const dir = "assets/Enemies/Cat/" + name, list = [];
    for (let i = 1; fs.existsSync(path.join(ROOT, dir + "/Cat_" + name + "_" + i + ".png")); i++) list.push(dir + "/Cat_" + name + "_" + i + ".png");
    if (!list.length) throw new Error(dir + " is empty: run node tools/bosses/build.js cat first");
    return list;
  };
  const bow = files("bowPlay"), dash = files("dash");
  const project = L.readJson("Soul Rush.json");
  L.registerImages(project, bow.concat(dash));
  const frames = list => list.map(image => ({ image, origin: [16, 32], mask: null }));
  const obj = L.spriteObject("Player_Cat", {}, [L.animation("Bow", frames(bow), 0.1, false), L.animation("Dash", frames(dash), 0.06, true)]);   // visual only
  const at = project.objects.findIndex(o => o.name === "Player_Cat");
  if (at >= 0) { obj.persistentUuid = project.objects[at].persistentUuid; project.objects[at] = obj; } else project.objects.push(obj);
  if (!project.objectsFolderStructure.children.some(c => c.objectName === "Player_Cat")) project.objectsFolderStructure.children.push({ objectName: "Player_Cat" });
  L.writeJson("Soul Rush.json", project);
  console.log("Registered the global object Player_Cat (" + bow.length + " + " + dash.length + " frames).");
}
