// Rebuilds every generated part of Combat_Shared, in the one order that works. Close GDevelop first. Usage: node tools/build_shared.js
// Each script below replaces its own blocks of the sheet and puts them after an anchor another script wrote (budget after the scene start, perfect and
// composure after the budget, brand, debug counts and powers after composure, ...). Scripts sharing an anchor insert right after it, so the LAST to run
// ends up first: running them in another order still works but reorders the sheet. This order reproduces the sheet as it is in the repository.
const { execFileSync } = require("child_process");
const path = require("path");

const ORDER = ["budget", "perfect", "composure", "brand", "debugcounts", "powers", "controller", "mercy"];
for (const name of ORDER) {
  process.stdout.write(name + ": ");
  execFileSync(process.execPath, [path.join(__dirname, name, "build.js")], { stdio: "inherit" });
}
