// The itch.io web packer (tools/web/pack.js): a fake GDevelop export goes in, a packed folder comes out whose loader
// gives back every file byte for byte and whose index.html waits for the packs.
const fs = require("fs");
const os = require("os");
const path = require("path");
const vm = require("vm");
const { pack, patchIndex, zipDir } = require("../web/pack.js");
const release = require("../web/release.js");

const INDEX_HTML = `<!DOCTYPE html><html><head><script src="gd.js"></script></head><body>
\t<script>

    (function() {
        var game = new gdjs.RuntimeGame(gdjs.projectData, gdjs.runtimeGameOptions);
        game.loadAllAssets(function() { game.startGameLoop(); });
    })();

\t</script>
</body></html>`;

// A Promise that settles at once, so the loader can be checked inside a synchronous test.
class SyncPromise {
  constructor(fn) { this.s = "pending"; try { fn(v => this._set("ok", v), e => this._set("err", e)); } catch (e) { this._set("err", e); } }
  _set(s, v) {
    if (this.s !== "pending") return;
    if (s === "ok" && v && typeof v.then === "function") return v.then(x => this._set("ok", x), e => this._set("err", e));
    this.s = s; this.v = v;
  }
  then(ok, err) {
    return new SyncPromise((res, rej) => {
      const f = this.s === "ok" ? ok : err;
      if (!f) return this.s === "ok" ? res(this.v) : rej(this.v);
      try { res(f(this.v)); } catch (e) { rej(e); }
    });
  }
  catch(err) { return this.then(null, err); }
  static resolve(v) { return new SyncPromise(r => r(v)); }
  static all(list) {
    return new SyncPromise((res, rej) => {
      const out = []; let left = list.length;
      if (!left) return res(out);
      list.forEach((p, i) => p.then(v => { out[i] = v; if (!--left) res(out); }, rej));
    });
  }
}

function fakeExport(dir) {
  fs.mkdirSync(path.join(dir, "libs"), { recursive: true });
  const files = { "a.png": Buffer.from([1, 2, 3]), "b c.wav": Buffer.alloc(100, 7), "song.ogg": Buffer.from("ogg!") };
  for (const [f, b] of Object.entries(files)) fs.writeFileSync(path.join(dir, f), b);
  fs.writeFileSync(path.join(dir, "gd.js"), "// runtime");
  fs.writeFileSync(path.join(dir, "libs", "x.js"), "// lib");
  fs.writeFileSync(path.join(dir, "old upload.zip"), "zip");
  fs.writeFileSync(path.join(dir, "index.html"), INDEX_HTML);
  const resources = Object.keys(files).map(f => ({ name: "assets/" + f, file: f, kind: /png/.test(f) ? "image" : "audio" }));
  resources.push({ name: "dup", file: "a.png", kind: "image" });
  fs.writeFileSync(path.join(dir, "data.js"), "gdjs.projectData = " + JSON.stringify({ resources: { resources } }) + ";");
  return files;
}

module.exports = [
  ["web pack: packs every resource, keeps the rest, and the loader serves the bytes back", () => {
    const bad = [];
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "srweb-"));
    try {
      const src = path.join(tmp, "export"), out = path.join(tmp, "out");
      const files = fakeExport(src);
      const r = pack(src, out);
      if (r.resources !== 3) bad.push("expected 3 unique resources, got " + r.resources);
      for (const f of Object.keys(files)) if (fs.existsSync(path.join(out, f))) bad.push(f + " was copied loose");
      for (const f of ["gd.js", "libs/x.js", "data.js", "soulrush-pack.js", "pack/assets_0.bin"]) {
        if (!fs.existsSync(path.join(out, f))) bad.push(f + " is missing from the output");
      }
      if (fs.existsSync(path.join(out, "old upload.zip"))) bad.push("a zip in the export folder was copied");
      const html = fs.readFileSync(path.join(out, "index.html"), "utf8");
      if (!html.includes("SoulRushPack.ready.then(function() {")) bad.push("index.html does not wait for the packs");
      if (html.indexOf("soulrush-pack.js") > html.indexOf("SoulRushPack.ready")) bad.push("loader script comes after the start-up");

      // Run the loader against the pack files with a stand-in fetch, Blob and ResourceLoader.
      const blobs = {};
      let n = 0;
      class ResourceLoader { getFullUrl(f) { return "orig:" + f; } }
      const el = { style: {}, remove() {} };
      const ctx = {
        gdjs: { ResourceLoader },
        document: { createElement: () => el, body: { appendChild() {} } },
        fetch: url => SyncPromise.resolve({ ok: true, body: null,
          arrayBuffer: () => { const b = fs.readFileSync(path.join(out, url)); return SyncPromise.resolve(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); } }),
        Blob: class { constructor(parts, o) { this.bytes = Buffer.from(parts[0]); this.type = o.type; } },
        URL: { createObjectURL: b => { const u = "blob:" + (n++); blobs[u] = b; return u; } },
        Uint8Array, Promise: SyncPromise, Object, Math,
      };
      ctx.window = ctx;
      vm.runInNewContext(fs.readFileSync(path.join(out, "soulrush-pack.js"), "utf8"), ctx);
      let finished = false;
      ctx.SoulRushPack.ready.then(() => {
        const loader = new ResourceLoader();
        for (const [f, b] of Object.entries(files)) {
          const u = loader.getFullUrl(f);
          const blob = blobs[u.split("#")[0]];
          if (!blob) { bad.push(f + " got no blob URL (" + u + ")"); continue; }
          if (!blob.bytes.equals(b)) bad.push(f + " came back with different bytes");
          if (!u.endsWith("#." + f.split(".").pop())) bad.push(f + "'s URL lacks its #.ext ending (Howler needs it)");
        }
        if (loader.getFullUrl("not-packed.png") !== "orig:not-packed.png") bad.push("unpacked files no longer fall back");
        if (blobs[ctx.SoulRushPack.urls["song.ogg"].split("#")[0]].type !== "audio/ogg") bad.push("ogg has the wrong MIME type");
        finished = true;
      }, e => { bad.push("loader failed: " + e.message); finished = true; });
      return finished ? bad : bad.concat(["the loader never finished"]);
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  }],
  ["web pack: the zip uses forward-slash paths (itch.io 404s backslashes) and unpacks byte for byte", () => {
    const bad = [];
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "srzip-"));
    try {
      fs.mkdirSync(path.join(tmp, "d", "pack"), { recursive: true });
      const want = { "index.html": Buffer.from("<html>".repeat(50)), "pack/assets_0.bin": Buffer.from([0, 255, 3, 9]) };
      for (const [f, b] of Object.entries(want)) fs.writeFileSync(path.join(tmp, "d", f), b);
      const zip = path.join(tmp, "d.zip");
      zipDir(path.join(tmp, "d"), zip);
      const z = fs.readFileSync(zip), zlib = require("zlib");
      const endAt = z.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
      let at = z.readUInt32LE(endAt + 16);
      const got = {};
      for (let i = 0; i < z.readUInt16LE(endAt + 10); i++) {
        const method = z.readUInt16LE(at + 10), size = z.readUInt32LE(at + 20), nlen = z.readUInt16LE(at + 28);
        const name = z.toString("utf8", at + 46, at + 46 + nlen), off = z.readUInt32LE(at + 42);
        const body = z.subarray(off + 30 + z.readUInt16LE(off + 26), off + 30 + z.readUInt16LE(off + 26) + size);
        got[name] = method === 8 ? zlib.inflateRawSync(body) : body;
        at += 46 + nlen;
      }
      for (const n of Object.keys(got)) if (n.includes("\\")) bad.push("backslash in " + n);
      for (const [f, b] of Object.entries(want)) if (!got[f] || !got[f].equals(b)) bad.push(f + " missing or changed in the zip");
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
    return bad;
  }],
  ["web release (tools/web/release.js, /push-butler): stops on a missing export, one older than the project (a forgotten re-export) and one with DEBUG_KEYS on; pushes only with --push", () => {
    const bad = [];
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "srrel-"));
    try {
      const kinds = (dir, ms) => release.checkExport(dir, ms).map(p => p.kind).sort().join(",");
      if (kinds(path.join(tmp, "nothing"), 0) !== "missing") bad.push("a folder with no export should be 'missing'");
      const dir = path.join(tmp, "export");
      fakeExport(dir);
      fs.writeFileSync(path.join(dir, "code0.js"), "const DEBUG_KEYS = false;");
      const exported = fs.statSync(path.join(dir, "data.js")).mtimeMs;
      if (kinds(dir, exported - 60000) !== "") bad.push("a fresh release export should pass, got: " + kinds(dir, exported - 60000));
      if (kinds(dir, exported + 60000) !== "stale") bad.push("an export older than the project should be 'stale', got: " + kinds(dir, exported + 60000));
      fs.writeFileSync(path.join(dir, "code3.js"), "foo(); const DEBUG_KEYS = true;");
      if (kinds(dir, exported - 60000) !== "debug") bad.push("an export with DEBUG_KEYS = true should be 'debug', got: " + kinds(dir, exported - 60000));
      const o = release.parseArgs([]);
      if (o.push) bad.push("without --push it must not push");
      if (o.target !== "shargathx/soul-rush:html5") bad.push("the default target should be shargathx/soul-rush:html5, is " + o.target);
      if (!release.parseArgs(["--push"]).push) bad.push("--push should push");
      try { release.parseArgs(["--pushh"]); bad.push("a mistyped option should be refused"); } catch (e) { /* refused */ }
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
    return bad;
  }],
  ["web pack: refuses a start-up script it does not know", () => {
    try { patchIndex("<html><script>start();</script></html>"); return ["patched an unknown index.html"]; }
    catch (e) { return /start-up script/.test(e.message) ? [] : ["wrong error: " + e.message]; }
  }],
];
