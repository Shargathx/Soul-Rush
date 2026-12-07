// Soul Rush web loader, written into the packed export as soulrush-pack.js by tools/web/pack.js (edit this file, not
// the copy). Downloads the asset packs, makes a blob URL for every packed file and points GDevelop's resource loader at
// them. index.html starts the game once SoulRushPack.ready resolves.
(function () {
  var PACKS = /*PACKS*/[];   // [url, bytes] per pack
  var INDEX = /*INDEX*/{};   // file -> [pack, offset, length, mime, ext]
  var urls = {};

  // The hook: every image, sound and JSON file's URL comes from getFullUrl.
  var proto = gdjs.ResourceLoader.prototype, original = proto.getFullUrl;
  proto.getFullUrl = function (file) { return urls[file] || original.call(this, file); };

  var total = PACKS.reduce(function (a, p) { return a + p[1]; }, 0), done = 0;
  var bar = document.createElement("div");
  bar.style.cssText = "position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);color:#aaa;" +
    "font:16px sans-serif;text-align:center;z-index:10";
  bar.textContent = "Loading...";
  (document.body || document.documentElement).appendChild(bar);
  function show() { bar.textContent = "Loading... " + Math.floor(100 * done / Math.max(1, total)) + "%"; }

  function load(p) {
    return fetch(p[0]).then(function (res) {
      if (!res.ok) throw new Error(p[0] + ": HTTP " + res.status);
      if (!res.body || !res.body.getReader) return res.arrayBuffer().then(function (b) { done += b.byteLength; show(); return b; });
      var reader = res.body.getReader(), chunks = [], got = 0;
      function pump() {
        return reader.read().then(function (r) {
          if (r.done) {
            var all = new Uint8Array(got), at = 0;
            chunks.forEach(function (c) { all.set(c, at); at += c.length; });
            return all.buffer;
          }
          chunks.push(r.value); got += r.value.length; done += r.value.length; show();
          return pump();
        });
      }
      return pump();
    });
  }

  window.SoulRushPack = {
    urls: urls,
    ready: Promise.all(PACKS.map(load)).then(function (buffers) {
      Object.keys(INDEX).forEach(function (file) {
        var e = INDEX[file];
        var blob = new Blob([new Uint8Array(buffers[e[0]], e[1], e[2])], { type: e[3] });
        // The "#.ext" ending is ignored when the blob is read, but lets Howler (sound) see the file type.
        urls[file] = URL.createObjectURL(blob) + (e[4] ? "#." + e[4] : "");
      });
      bar.remove();
    }).catch(function (err) {
      bar.style.color = "#e66";
      bar.textContent = "The game files could not be loaded (" + err.message + "). Try reloading the page.";
      throw err;
    })
  };
})();
