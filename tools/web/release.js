// Web release to itch.io: checks the HTML5 export, packs it (tools/web/pack.js) and pushes it with butler.
//
//   node tools/web/release.js            check and pack only; prints what it would push
//   node tools/web/release.js --push     check, pack and push to itch.io
//
// Options: --export <folder> (default Desktop\VALMIS\Soul Rush), --out <folder> (default "<export>-itch" next to it, as SoulRush_Web-itch),
//          --target <user/game:channel> (default shargathx/soul-rush:html5), --allow-stale, --allow-debug.
// The export itself is GDevelop's (File > Export > HTML5, to the export folder): it is the only step that picks up project changes, and it
// cannot be run from here. So the script stops when the export looks forgotten:
//   - stale: the export (its data.js) is older than the latest commit, or than a project file changed since (Soul Rush.json, layouts/,
//     externalEvents/): export again, or pass --allow-stale.
//   - debug: the export still has DEBUG_KEYS = true (set it to false in Combat_Shared before a release build), or pass --allow-debug.
// butler is found on PATH, or next to the project folder (..\butler\butler.exe). `butler login` once, by hand, before the first push.
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");
const { pack, zipDir } = require("./pack.js");

const ROOT = path.join(__dirname, "..", "..");
const DEFAULTS = {
  exportDir: path.join(os.homedir(), "Desktop", "VALMIS", "Soul Rush"),
  outName: "SoulRush_Web-itch",
  target: "shargathx/soul-rush:html5",
};

// The newest time anything that goes into the export changed: the latest commit, or an uncommitted project file.
function projectTime(root) {
  let t = 0;
  const git = spawnSync("git", ["log", "-1", "--format=%ct"], { cwd: root, encoding: "utf8" });
  if (git.status === 0 && git.stdout.trim()) t = Number(git.stdout.trim()) * 1000;
  const files = [path.join(root, "Soul Rush.json")];
  for (const d of ["layouts", "externalEvents"]) {
    const dir = path.join(root, d);
    if (fs.existsSync(dir)) for (const f of fs.readdirSync(dir)) files.push(path.join(dir, f));
  }
  for (const f of files) if (fs.existsSync(f)) t = Math.max(t, fs.statSync(f).mtimeMs);
  return t;
}

// What is wrong with an export, as a list of { kind, text }: missing, stale (older than the project) or a debug build.
function checkExport(exportDir, projectMs) {
  const problems = [];
  const data = path.join(exportDir, "data.js");
  if (!fs.existsSync(path.join(exportDir, "index.html")) || !fs.existsSync(data)) {
    return [{ kind: "missing", text: "no HTML5 export in " + exportDir + " (export from GDevelop first: HTML5, to that folder)" }];
  }
  const exportedMs = fs.statSync(data).mtimeMs;
  if (projectMs && exportedMs < projectMs) {
    problems.push({ kind: "stale", text: "the export (" + new Date(exportedMs).toLocaleString() + ") is older than the project (" +
      new Date(projectMs).toLocaleString() + "): export again from GDevelop, or pass --allow-stale" });
  }
  const debug = fs.readdirSync(exportDir).filter(f => /^code\d+\.js$/.test(f))
    .some(f => fs.readFileSync(path.join(exportDir, f), "utf8").includes("const DEBUG_KEYS = true"));
  if (debug) problems.push({ kind: "debug", text: "the export has DEBUG_KEYS = true (debug keys work for players): set it to false in Combat_Shared, export again, or pass --allow-debug" });
  return problems;
}

function findButler(root) {
  const probe = spawnSync(process.platform === "win32" ? "where" : "which", ["butler"], { encoding: "utf8" });
  if (probe.status === 0 && probe.stdout.trim()) return probe.stdout.trim().split(/\r?\n/)[0];
  const local = path.join(root, "..", "butler", process.platform === "win32" ? "butler.exe" : "butler");
  return fs.existsSync(local) ? local : null;
}

function parseArgs(argv) {
  const o = { push: false, allowStale: false, allowDebug: false, exportDir: DEFAULTS.exportDir, out: null, target: DEFAULTS.target };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--push") o.push = true;
    else if (a === "--allow-stale") o.allowStale = true;
    else if (a === "--allow-debug") o.allowDebug = true;
    else if (a === "--export") o.exportDir = argv[++i];
    else if (a === "--out") o.out = argv[++i];
    else if (a === "--target") o.target = argv[++i];
    else throw new Error("unknown option " + a);
  }
  o.out = o.out || path.join(path.dirname(path.resolve(o.exportDir)), DEFAULTS.outName);
  return o;
}

module.exports = { checkExport, projectTime, parseArgs, findButler };

if (require.main === module) {
  let o;
  try { o = parseArgs(process.argv.slice(2)); } catch (e) { console.error(e.message); process.exit(2); }
  const problems = checkExport(o.exportDir, projectTime(ROOT));
  const blocking = problems.filter(p => p.kind === "missing" || (p.kind === "stale" && !o.allowStale) || (p.kind === "debug" && !o.allowDebug));
  for (const p of problems) console.log((blocking.includes(p) ? "STOP: " : "warning: ") + p.text);
  if (blocking.length) process.exit(1);

  const r = pack(o.exportDir, o.out);
  const zip = r.outDir + ".zip";
  zipDir(r.outDir, zip);
  console.log("Packed: " + r.files + " files (" + (r.bytes / 1048576).toFixed(1) + " MB of assets in " + r.packs + " packs) in " + r.outDir + "; zip " + zip);
  if (r.files > 1000) { console.error("STOP: still over itch.io's 1000 files"); process.exit(1); }

  const butler = findButler(ROOT);
  if (!o.push) {
    console.log("Not pushed (no --push). It would run: butler push \"" + r.outDir + "\" " + o.target);
    process.exit(0);
  }
  if (!butler) { console.error("STOP: butler not found (not on PATH, nor ..\\butler\\butler.exe)"); process.exit(1); }
  console.log("Pushing to " + o.target + " ...");
  const res = spawnSync(butler, ["push", r.outDir, o.target], { stdio: "inherit" });
  if (res.status !== 0) { console.error("butler push failed (exit " + res.status + "). Logged in? Run: butler login"); process.exit(res.status || 1); }
  console.log("Pushed. Check https://" + o.target.split("/")[0] + ".itch.io/" + o.target.split("/")[1].split(":")[0]);
}
