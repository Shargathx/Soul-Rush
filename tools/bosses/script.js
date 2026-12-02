// Rebuilds ONLY a boss's script event, from tools/bosses/kit.js and the boss's own file (cat.js, bladekeeper.js). For a change to the code alone: it
// needs no source art, while build.js cuts the frames from "assets (raw)" (git-ignored, so not on every machine). The generated parts around the code
// (the config line with the animation table, and the debug keys) are kept as they are. Frames, objects, variables and the scene are build.js's.
// Close GDevelop first. Usage: node tools/bosses/script.js cat [bladekeeper] [shade]
const fs = require("fs");
const path = require("path");
const L = require("./lib.js");

const BOSSES = { cat: { sheet: "cat_boss", ai: "cat.js" }, bladekeeper: { sheet: "bladekeeper_boss", ai: "bladekeeper.js" }, shade: { sheet: "shade_boss", ai: "shade.js" } };
const ids = process.argv.slice(2);
if (!ids.length || ids.some(i => !BOSSES[i])) throw new Error("usage: node tools/bosses/script.js cat [bladekeeper] [shade]");
const src = f => fs.readFileSync(path.join(__dirname, f), "utf8").replace(/\r\n/g, "\n");

for (const id of ids) {
  const file = "externalEvents/" + BOSSES[id].sheet + ".json", sheet = L.readJson(file);
  const event = sheet.events.find(e => e.type === "BuiltinCommonInstructions::JsCode");
  const array = Array.isArray(event.inlineCode), code = array ? event.inlineCode.join("\n") : event.inlineCode;
  const lines = code.split("\n"), cfg = lines.findIndex(l => l.startsWith("const CFG = ")), run = lines.findIndex(l => l.startsWith("const kit = runtimeScene.__bossKit"));
  if (cfg < 0 || run < cfg) throw new Error(file + ": the script is not one build.js made");
  const next = [...lines.slice(0, cfg + 1), src("kit.js"), src(BOSSES[id].ai), ...lines.slice(run)].join("\n");
  event.inlineCode = array ? next.split("\n") : next;
  L.writeJson(file, sheet);
  console.log(file + ": script rebuilt");
}
