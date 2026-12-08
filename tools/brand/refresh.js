// Puts the current brand.js into Combat_Shared in place of the brand passives script already there, and nothing else. Close GDevelop first.
// Usage: node tools/brand/refresh.js. (tools/brand/build.js also rebuilds the Riposte, echo, Requiem and Poison stab events around it; on the sheet as it
// is now that rewrites much more than the script, so a change to brand.js alone goes in with this.)
const fs = require("fs");
const path = require("path");
const L = require("../bosses/lib.js");

const MARK = "// The Brand tree's passives (docs/design-brand-mercy.md";
const cs = L.readJson("externalEvents/combat_shared.json");
let found = 0;
(function walk(list) {
  for (let i = 0; i < list.length; i++) {
    const e = list[i];
    if (e.type === "BuiltinCommonInstructions::JsCode" && (e.inlineCode || []).join("\n").includes(MARK)) {
      found++;
      e.inlineCode = L.jsEvent(fs.readFileSync(path.join(__dirname, "brand.js"), "utf8")).inlineCode;
      const c = list[i - 1];
      if (c && L.isComment(c, "Brand passives:")) c.comment = String(c.comment).replace("Riposte (brand 2):", "Riposte (brand tier I, a choice against Shadow echo):");
    }
    if (e.events) walk(e.events);
  }
})(cs.events);
if (found !== 1) throw new Error("expected one brand passives script in Combat_Shared, found " + found);
L.writeJson("externalEvents/combat_shared.json", cs);
console.log("Brand passives script refreshed.");
