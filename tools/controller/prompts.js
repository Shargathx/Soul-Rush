// Controller prompts: while the controller is the last thing used, every on-screen key hint shows the controller's button
// instead ("[F] Rest" shows the Cross icon, "R  Blood pact" the Square icon, ...). The game's texts stay as they are: after
// each frame's events this walks the scene's texts (GDevelop text objects and the scripts' own PIXI texts), swaps the key words
// in PHRASES for icon tokens, draws the icons (assets/buttons) inline, and puts the original text back once a key or the mouse
// is used again. Installed once for the whole game, next to the controller script (pad.js sets gdjs.__soulRushPad.active).
//
// Generated into Combat_Shared by tools/controller/build.js from tools/controller/prompts.js: edit this and rebuild.
// A new key hint somewhere in the game needs a line in PHRASES (the controller test lists the hints it knows about).
if (!gdjs.__soulRushPadPrompts) {
  // Icon name -> image (registered as a project resource by build.js).
  const ICONS = {
    cross: "assets/buttons/x.png", circle: "assets/buttons/o.png", square: "assets/buttons/square.png", triangle: "assets/buttons/triangle.png",
    l1: "assets/buttons/l1.png", l2: "assets/buttons/l2.png", r1: "assets/buttons/r1.png", r2: "assets/buttons/r2.png",
    share: "assets/buttons/share.png", start: "assets/buttons/start.png",
    up: "assets/buttons/up.png", down: "assets/buttons/down.png", left: "assets/buttons/left.png", right: "assets/buttons/right.png"
  };
  // [what the keyboard text says, what the controller shows]. {name} is an icon. Checked in this order; longer phrases first.
  const PHRASES = [
    ["W / S choose a row    A / D change it    F or Esc close", "{up}{down} choose a row    {left}{right} change it    {cross} or {start} close"],
    ["W A S D choose    T back    F or Esc close", "{up}{down}{left}{right} choose    {share} back    {cross} or {start} close"],
    ["T  talent trees", "{share}  talent trees"],
    ["Powers (R)", "Powers ({square})"],
    ["Dodge (Space)", "Dodge ({circle})"],
    ["   (tap E: next)", "   ({left}{right} switch)"],
    ["Move with A and D.", "Move with the left stick."],
    ["Attack with J or left mouse.", "Attack with {r1}."],
    ["press K or right mouse", "press {l1}"],
    ["(K or right mouse)", "({l1})"],
    ["Press SPACE to roll.", "Press {circle} to roll."],
    ["Q lunges", "{r2} lunges"],
    ["Press F for a deathblow.", "Press {cross} for a deathblow."],
    ["A / D to choose    F to confirm", "{left}{right} choose    {cross} confirm"],
    ["Press R to use one.", "Press {square} to use one."],
    ["Tap E to switch.", "Press {l2} to switch."],
    ["Press Esc again to skip the tutorial", "Press {start} again to skip the tutorial"],
    ["Esc: skip tutorial", "{start}: skip tutorial"],
    ["[F]", "{cross}"]
  ];
  // Whole texts: the power readout starts with its key, and the mercy prompt is the key alone.
  const STARTS = [["R  ", "{square}  "]];
  const WHOLE = [["E", "{l2}"]];
  const FIG = " ";                                           // Figure space: holds an icon's place; PIXI never wraps a line there.
  const ICON_SCALE = 1.35;                                        // Icon height, in times the text's font size.

  // The controller version of a text, or null when it has no key hint. Icons come back as {name} tokens.
  const transform = function (text) {
    if (typeof text !== "string" || !text) return null;
    let out = text;
    for (const [a, b] of WHOLE) if (out === a) out = b;
    for (const [a, b] of STARTS) if (out.startsWith(a)) out = b + out.slice(a.length);
    for (const [a, b] of PHRASES) if (out.indexOf(a) >= 0) out = out.split(a).join(b);
    return out === text ? null : out;
  };

  // Lay a transformed text out: the tokens become figure-space runs, and the icons go where those runs are drawn.
  const fontPx = function (style) { const f = style.fontSize; return typeof f === "number" ? f : parseFloat(f) || 18; };
  const layout = function (t, shown) {
    const style = t.style, size = fontPx(style) * ICON_SCALE, TM = PIXI.TextMetrics;
    const figW = Math.max(1, TM.measureText(FIG + FIG + FIG + FIG, style, false).lineWidths[0] / 4);
    const run = FIG.repeat(Math.max(1, Math.ceil((size + 4) / figW)));
    const names = [];
    const text = shown.replace(/\{(\w+)\}/g, function (m, n) { names.push(n); return run; });
    const m = TM.measureText(text, style);
    const stroke = style.strokeThickness || 0, pad = style.padding || 0, places = [];
    m.lines.forEach(function (line, i) {
      let from = 0;
      for (;;) {
        const at = line.indexOf(run, from);
        if (at < 0) break;
        const align = style.align === "center" ? (m.maxLineWidth - m.lineWidths[i]) / 2 : style.align === "right" ? m.maxLineWidth - m.lineWidths[i] : 0;
        const before = at ? TM.measureText(line.slice(0, at), style, false).lineWidths[0] : 0;
        const width = TM.measureText(run, style, false).lineWidths[0];
        places.push({ x: pad + stroke / 2 + align + before + width / 2, y: pad + stroke / 2 + i * m.lineHeight + m.lineHeight / 2 });
        from = at + run.length;
      }
    });
    return { text: text, size: size, icons: names.map(function (n, k) { return { name: n, at: places[k] }; }).filter(function (x) { return x.at && ICONS[x.name]; }) };
  };

  const P = gdjs.__soulRushPadPrompts = { ICONS: ICONS, PHRASES: PHRASES, STARTS: STARTS, WHOLE: WHOLE, transform: transform, layout: layout };

  // The button images are shared: the image manager keeps one texture per file, and hands out its one placeholder texture (the one
  // every new sprite object starts with) for an image that is not valid. GDevelop destroys a text with destroy(true) when its scene
  // ends, which also destroys the children's textures. So an icon is only drawn with a valid image, and it never destroys its
  // texture: once it did, its button never showed again, and once the placeholder went with it the next scene crashed on load
  // (the black screen on entering a fight).
  const usable = function (tex) { return !!tex && tex.valid !== false && !tex.destroyed && !(tex.baseTexture && !tex.baseTexture.valid); };
  const keepTexture = function () { PIXI.Sprite.prototype.destroy.call(this, { children: true, texture: false, baseTexture: false }); };
  const clearIcons = function (t) { const s = t.__padText; if (s && s.sprites) for (const sp of s.sprites) { if (sp.parent) sp.parent.removeChild(sp); if (sp.destroy) sp.destroy(); } if (s) s.sprites = []; };
  // Bring one text in line with the current input: the controller version with icons, or the original.
  const update = function (t, usePad, textures) {
    const s = t.__padText || (t.__padText = { orig: null, shown: null, pad: false, sprites: [], ready: true });
    if (t.text !== s.shown) { s.orig = t.text; s.shown = null; }           // The game wrote a new text (or nothing has been done yet).
    const want = usePad ? transform(s.orig) : null;
    if (s.shown !== null && s.pad === !!want && s.ready) return;
    clearIcons(t);
    if (!want) { if (s.shown !== null && t.text !== s.orig) t.text = s.orig; s.shown = s.orig; s.pad = false; s.ready = true; return; }
    const L = layout(t, want);
    t.text = L.text; s.shown = L.text; s.pad = true; s.ready = true;
    t.updateText && t.updateText(true);
    const tw = t.texture && t.texture.orig ? t.texture.orig.width : t.width, th = t.texture && t.texture.orig ? t.texture.orig.height : t.height;
    const ax = t.anchor ? t.anchor.x : 0, ay = t.anchor ? t.anchor.y : 0;
    for (const ic of L.icons) {
      const tex = textures(ICONS[ic.name]);
      if (!usable(tex)) { s.ready = false; continue; }             // Still loading (or not valid): try again next frame.
      const sp = new PIXI.Sprite(tex);
      sp.__padIcon = true;
      sp.destroy = keepTexture;
      if (sp.anchor) sp.anchor.set(0.5);
      sp.width = L.size; sp.height = L.size;
      sp.x = ic.at.x - ax * tw; sp.y = ic.at.y - ay * th;
      t.addChild(sp); s.sprites.push(sp);
    }
  };
  // Every text under every layer of the scene.
  const texts = function (runtimeScene) {
    const out = [], names = [];
    if (runtimeScene.getAllLayerNames) runtimeScene.getAllLayerNames(names);
    const walk = function (o, depth) {
      if (!o || depth > 12) return;
      if (PIXI.Text && o instanceof PIXI.Text) out.push(o);
      if (o.children) for (const c of o.children) if (!c.__padIcon) walk(c, depth + 1);
    };
    for (const n of names) { try { walk(runtimeScene.getLayer(n).getRenderer().getRendererObject(), 0); } catch (e) { } }
    return out;
  };
  P.step = function (runtimeScene) {
    if (typeof PIXI === "undefined" || !PIXI.TextMetrics) return;
    const pad = gdjs.__soulRushPad, usePad = !!(pad && pad.active);
    if (!usePad && !P.wasPad) return;                             // Nothing to do on the keyboard unless texts still show icons.
    const images = runtimeScene.getGame().getImageManager();
    const invalid = images.getInvalidPIXITexture ? images.getInvalidPIXITexture() : null;   // Never drawn as an icon (see usable).
    const textures = function (name) { try { const t = images.getOrLoadPIXITexture ? images.getOrLoadPIXITexture(name) : images.getPIXITexture(name); return t === invalid ? null : t; } catch (e) { return null; } };
    let any = false;
    for (const t of texts(runtimeScene)) { try { update(t, usePad, textures); if (t.__padText && t.__padText.pad) any = true; } catch (e) { } }
    P.wasPad = usePad || any;
  };
  if (typeof gdjs.registerRuntimeScenePostEventsCallback === "function") gdjs.registerRuntimeScenePostEventsCallback(P.step);
}
