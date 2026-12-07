// Packs a GDevelop HTML5 export for itch.io's browser player, which takes at most 1000 files in a zip.
//
//   node tools/web/pack.js <export folder> [out folder]     (out defaults to "<export folder>-itch")
//
// Export the game from GDevelop as HTML5 to a folder first. This copies the export to the out folder, but puts every
// image and sound the game lists into a few pack files (pack/assets_N.bin) instead of thousands of loose files, and adds
// soulrush-pack.js. That script downloads the packs when the page opens, makes an in-memory URL for each file and hooks
// gdjs.ResourceLoader.getFullUrl (the one place the image, sound and JSON loaders get a file's URL) to return it.
// Nothing in the project changes: objects, animations and their hitboxes are exactly as exported.
//
// Then zip the out folder's contents (index.html at the top of the zip) and upload that zip to itch.io.
// It needs a web server to run (itch.io, or a local one): fetch() can't read packs from a file:// page.
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const PACK_LIMIT = 24 * 1024 * 1024; // bytes per pack file; well under itch.io's per-file limit
const MIME = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif",
  wav: "audio/wav", mp3: "audio/mpeg", ogg: "audio/ogg", m4a: "audio/mp4", aac: "audio/aac", json: "application/json",
  ttf: "font/ttf", otf: "font/otf", woff: "font/woff", woff2: "font/woff2", glb: "model/gltf-binary", fnt: "text/plain",
  txt: "text/plain", atlas: "text/plain", mp4: "video/mp4", webm: "video/webm" };

// The resource files listed in the export's data.js, as the runtime asks for them.
function resourceFiles(exportDir) {
  const ctx = { gdjs: {} };
  vm.runInNewContext(fs.readFileSync(path.join(exportDir, "data.js"), "utf8"), ctx);
  const res = ctx.gdjs.projectData && ctx.gdjs.projectData.resources && ctx.gdjs.projectData.resources.resources;
  if (!Array.isArray(res)) throw new Error("data.js has no gdjs.projectData.resources: is this a GDevelop HTML5 export?");
  return [...new Set(res.map(r => r.file).filter(f => f && !/^(https?:|data:|blob:)/.test(f)))];
}

// The page's last inline script creates and starts the game; make it wait for the packs.
function patchIndex(html) {
  const tag = '<script src="soulrush-pack.js" crossorigin="anonymous"></script>';
  if (html.includes(tag)) throw new Error("index.html is already packed");
  const at = html.lastIndexOf("<script>");
  if (at < 0) throw new Error("index.html has no inline start-up script");
  const tail = html.slice(at);
  const open = tail.indexOf("(function() {"), close = tail.lastIndexOf("})();");
  if (open < 0 || close < open || !tail.includes("new gdjs.RuntimeGame")) {
    throw new Error("index.html's start-up script is not the one this tool knows (GDevelop changed its export?)");
  }
  const patched = tail.slice(0, open) + "SoulRushPack.ready.then(function() {" + tail.slice(open + 13, close) + "});" +
    tail.slice(close + 5);
  return html.slice(0, at) + tag + "\n\t" + patched;
}

function copyDir(src, dst, skip) {
  fs.mkdirSync(dst, { recursive: true });
  let n = 0;
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, e.name), d = path.join(dst, e.name);
    if (e.isDirectory()) n += copyDir(s, d, skip);
    else if (!skip(s)) { fs.copyFileSync(s, d); n++; }
  }
  return n;
}

function pack(exportDir, outDir) {
  exportDir = path.resolve(exportDir);
  outDir = path.resolve(outDir || exportDir.replace(/[\\/]+$/, "") + "-itch");
  if (outDir === exportDir) throw new Error("the out folder must not be the export folder");
  if (!fs.existsSync(path.join(exportDir, "index.html"))) throw new Error("no index.html in " + exportDir);
  const files = resourceFiles(exportDir);
  const missing = files.filter(f => !fs.existsSync(path.join(exportDir, f)));
  if (missing.length) throw new Error(missing.length + " resource files are missing from the export, e.g. " + missing[0]);

  fs.rmSync(outDir, { recursive: true, force: true });
  const packed = new Set(files.map(f => path.resolve(exportDir, f)));
  // Leave out the resources (they go in the packs) and any zip lying in the export folder.
  const copied = copyDir(exportDir, outDir, s => packed.has(path.resolve(s)) || /\.zip$/i.test(s));

  // Fill the packs in order; a file bigger than the limit gets a pack to itself.
  const index = {}, packs = [];
  let cur = null;
  for (const f of files) {
    const buf = fs.readFileSync(path.join(exportDir, f));
    if (!cur || (cur.size && cur.size + buf.length > PACK_LIMIT)) { cur = { parts: [], size: 0 }; packs.push(cur); }
    const ext = (f.match(/\.([a-z0-9]+)$/i) || [, ""])[1].toLowerCase();
    index[f] = [packs.length - 1, cur.size, buf.length, MIME[ext] || "application/octet-stream", ext];
    cur.parts.push(buf); cur.size += buf.length;
  }
  fs.mkdirSync(path.join(outDir, "pack"), { recursive: true });
  packs.forEach((p, i) => fs.writeFileSync(path.join(outDir, "pack", "assets_" + i + ".bin"), Buffer.concat(p.parts)));

  const loader = fs.readFileSync(path.join(__dirname, "loader.runtime.js"), "utf8")
    .replace("/*PACKS*/[]", JSON.stringify(packs.map((p, i) => ["pack/assets_" + i + ".bin", p.size])))
    .replace("/*INDEX*/{}", JSON.stringify(index));
  fs.writeFileSync(path.join(outDir, "soulrush-pack.js"), loader);
  const html = fs.readFileSync(path.join(exportDir, "index.html"), "utf8");
  fs.writeFileSync(path.join(outDir, "index.html"), patchIndex(html));

  const count = copied + packs.length + 1;
  return { outDir, resources: files.length, packs: packs.length, files: count,
    bytes: packs.reduce((a, p) => a + p.size, 0) };
}

module.exports = { pack, patchIndex, resourceFiles, PACK_LIMIT };

if (require.main === module) {
  const [src, dst] = process.argv.slice(2);
  if (!src) { console.log("usage: node tools/web/pack.js <GDevelop HTML5 export folder> [out folder]"); process.exit(1); }
  const r = pack(src, dst);
  console.log("Packed " + r.resources + " resources into " + r.packs + " pack files (" + (r.bytes / 1048576).toFixed(1) +
    " MB). " + r.outDir + " has " + r.files + " files" + (r.files > 1000 ? " (STILL OVER itch.io's 1000!)" : "") + ".");
  console.log("Zip the CONTENTS of that folder (index.html at the top of the zip) and upload it to itch.io as HTML.");
}
