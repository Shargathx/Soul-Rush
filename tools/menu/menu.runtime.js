// Main menu: the title and New Game / Continue / Controls / Exit over the concept art (the Menu_Art object). tools/menu/build.js copies this file
// into the Main_Menu scene as its one script event, after a line that sets CFG ({ saveKey, newGame, continueScene, music: { file, volume, channel }, sounds: { select, back, move, volume } }). It is not run by node
// as a module; tools/test/behaviour.test.js runs the copy in the scene.
//
// Continue is shown only when there is a save (the hub writes one, and New Game writes an empty one). New Game over a save asks first,
// with No picked. Choosing a row makes a quiet click (sounds.select), No and Esc a lower one (sounds.back), and moving to another row a soft swoosh (sounds.move).
// New Game then asks how to play (CFG.modes): Tailored (the hub's gates open one at a time, in their order) or Free (any gate, any order). The choice is saved as
// `mode` in the progress ("tailored" or "free"; a save without one plays as free), and the hub reads it. Back or Esc goes back to the menu.
// Controls shows two pages over the menu, the controller (CFG.controls) and the keyboard and mouse (CFG.controlsKeys), both drawn by
// tools/menu/controls_art.js. It opens on the controller when a gamepad is connected, else on the keyboard. Left / Right, A / D, the
// d-pad or stick, or a click on the page's name at the bottom switches; any confirm or back, or another click, closes it.
// The menu's own track loops here and fades out with the screen when leaving.
// Keys: Up/Down or W/S, Enter/Space/E to choose, Esc/Backspace to go back; a mouse and a gamepad (d-pad or left stick, A, B) work too.
const FADE_IN = 1.0, FADE_OUT = 0.6;                  // Seconds of the fade from black at the start, and to black when leaving.
const LEFT = 96, TITLE_Y = 150, FIRST_ROW = 330, ROW = 58; // Where the title and the rows sit (game pixels, the UI layer).
const COLORS = { title: 0xe9e1d3, row: 0x9a9088, picked: 0xffffff, mark: 0xc8323c, ask: 0xd8cfc0 };
const game = runtimeScene.getGame(), input = gdjs.evtTools.input;
const time = runtimeScene.getTimeManager();
const dt = time.getElapsedTime() / 1000;
const W = game.getGameResolutionWidth(), H = game.getGameResolutionHeight();
const hasSave = function () { try { return localStorage.getItem(CFG.saveKey) !== null; } catch (e) { return false; } };

let st = runtimeScene.__menu;
if (!st) {
  st = runtimeScene.__menu = { t: 0, row: 0, asking: false, choosing: false, leaving: null, pad: {}, mouse: null };
  const ui = runtimeScene.getLayer("UI").getRenderer().getRendererObject();
  st.box = new PIXI.Container(); ui.addChild(st.box);
  game.getSoundManager().playSoundOnChannel(CFG.music.file, CFG.music.channel, true, CFG.music.volume, 1);
  // A dark band down the left so the text reads over the art: strips that fade out to the right.
  const shade = new PIXI.Graphics();
  for (let i = 0; i < 40; i++) { shade.beginFill(0x000000, 0.8 * (1 - i / 40)); shade.drawRect(i * 14, 0, 14, H); shade.endFill(); }
  st.box.addChild(shade);
  const text = function (str, size, color, extra) {
    const t = new PIXI.Text(str, Object.assign({ fontFamily: "Georgia, serif", fontSize: size, fill: color, stroke: 0x000000, strokeThickness: 5 }, extra || {}));
    st.box.addChild(t); return t;
  };
  st.title = text("SOUL RUSH", 76, COLORS.title, { letterSpacing: 6, strokeThickness: 7 }); st.title.x = LEFT - 6; st.title.y = TITLE_Y;
  st.ask = text("", 22, COLORS.ask, { wordWrap: true, wordWrapWidth: 420, strokeThickness: 4 }); st.ask.x = LEFT; st.ask.y = FIRST_ROW - 70;
  st.desc = text("", 20, COLORS.ask, { wordWrap: true, wordWrapWidth: 560, strokeThickness: 4 }); st.desc.x = LEFT; st.desc.y = FIRST_ROW + 3 * ROW + 6;
  st.rows = [0, 1, 2, 3].map(function (i) { const t = text("", 34, COLORS.row); t.x = LEFT + 26; t.y = FIRST_ROW + i * ROW; return t; });
  st.mark = new PIXI.Graphics(); st.mark.beginFill(COLORS.mark, 1); st.mark.drawPolygon([0, -7, 7, 0, 0, 7, -7, 0]); st.mark.endFill(); st.box.addChild(st.mark);
  st.hint = text("Up / Down to choose,  Enter to select", 16, COLORS.row, { strokeThickness: 3 }); st.hint.x = LEFT; st.hint.y = H - 60; st.hint.alpha = 0.7;
  // The controls picture: above the rows, under the fade. It never destroys its texture, which the image manager shares.
  const page = function (file) {
    const s = new PIXI.Sprite(game.getImageManager().getPIXITexture(file));
    s.destroy = function () { PIXI.Sprite.prototype.destroy.call(this, { texture: false, baseTexture: false }); };
    s.width = W; s.height = H; s.visible = false; st.box.addChild(s); return s;
  };
  st.pages = [page(CFG.controls), page(CFG.controlsKeys)]; st.page = -1;       // -1: the controls are closed.
  st.fade = new PIXI.Graphics(); st.fade.beginFill(0x000000, 1); st.fade.drawRect(0, 0, W, H); st.fade.endFill(); st.fade.alpha = 1; st.box.addChild(st.fade);
}
st.t += dt;

// The rows on show: { label, act }.
const itemsNow = function () {
  if (st.choosing) return [{ label: "Tailored", act: "tailored", desc: CFG.modes.tailored }, { label: "Free", act: "free", desc: CFG.modes.free }, { label: "Back", act: "back", desc: "" }];
  return st.asking
    ? [{ label: "No", act: "back" }, { label: "Yes", act: "wipe" }]
    : (hasSave() ? [{ label: "Continue", act: "continue" }] : []).concat([{ label: "New Game", act: "new" }, { label: "Controls", act: "controls" }, { label: "Exit", act: "exit" }]);
};
st.items = itemsNow();
if (st.row >= st.items.length) st.row = st.items.length - 1;

// A slow breathing zoom on the art (the base layer: the art is the only thing on it).
runtimeScene.getLayer("").setCameraZoom(1.025 + 0.015 * Math.sin(st.t * 0.35));

// Leaving: fade to black, then change scene (or quit).
if (st.leaving) {
  const l = st.leaving; l.t += dt;
  st.fade.alpha = Math.min(1, l.t / FADE_OUT);
  const music = game.getSoundManager().getSoundOnChannel(CFG.music.channel);
  if (music) music.setVolume(CFG.music.volume / 100 * Math.max(0, 1 - l.t / FADE_OUT));
  if (l.t >= FADE_OUT && !l.done) {
    l.done = true;
    if (l.scene) gdjs.evtTools.runtimeScene.replaceScene(runtimeScene, l.scene, true);
    else gdjs.evtTools.runtimeScene.stopGame(runtimeScene);
  }
  return;
}
st.fade.alpha = Math.max(0, 1 - st.t / FADE_IN);

// Input: keys, then a gamepad (pressed this frame = down now and not last frame), then the mouse.
const key = function (names) { for (const k of names) if (input.wasKeyJustPressed(runtimeScene, k)) return true; return false; };
let move = 0, side = false, choose = false, back = false;
if (key(["Left", "Right", "a", "d"])) side = true;
if (key(["Up", "w"])) move = -1;
if (key(["Down", "s"])) move = 1;
if (key(["Return", "NumpadReturn", "Space", "e"])) choose = true;
if (key(["Escape", "Back"])) back = true;
let pads = [];
try { pads = typeof navigator !== "undefined" && navigator.getGamepads ? Array.from(navigator.getGamepads() || []) : []; } catch (e) {}
const now = {};
for (const p of pads) {
  if (!p || !p.buttons) continue;
  const b = function (i) { return !!(p.buttons[i] && p.buttons[i].pressed); }, ay = (p.axes && p.axes[1]) || 0, ax = (p.axes && p.axes[0]) || 0;
  now.side = now.side || b(14) || b(15) || Math.abs(ax) > 0.5;
  now.up = now.up || b(12) || ay < -0.5; now.down = now.down || b(13) || ay > 0.5; now.a = now.a || b(0); now.b = now.b || b(1);
}
const fresh = function (k) { return !!now[k] && !st.pad[k]; };
if (fresh("up")) move = -1;
if (fresh("down")) move = 1;
if (fresh("a")) choose = true;
if (fresh("b")) back = true;
if (fresh("side")) side = true;
st.pad = now;
const click = function (file) { game.getSoundManager().playSound(file, false, CFG.sounds.volume, 1); };
const showPage = function (n) { st.page = n; st.pages.forEach(function (s, i) { s.visible = i === n; }); };
if (st.page >= 0) {
  const clicked = input.isMouseButtonReleased(runtimeScene, "Left"), onName = clicked && my > H - 80 && mx < W / 2;
  if (side || onName) { click(CFG.sounds.move); showPage(1 - st.page); }
  else if (choose || back || clicked) { click(CFG.sounds.back); showPage(-1); }
  return;
}
const rowBefore = st.row;
const mx = input.getCursorX(runtimeScene, "UI", 0), my = input.getCursorY(runtimeScene, "UI", 0);
const over = function () { for (let i = 0; i < st.items.length; i++) { const r = st.rows[i]; if (mx >= LEFT && mx <= LEFT + 300 && my >= r.y - 6 && my <= r.y + ROW - 6) return i; } return -1; };
const moved = !st.mouse || st.mouse.x !== mx || st.mouse.y !== my;
st.mouse = { x: mx, y: my };
const hover = over();
if (moved && hover >= 0) st.row = hover;              // Only a moving mouse picks a row, so a resting cursor doesn't fight the keys.
if (input.isMouseButtonReleased(runtimeScene, "Left") && hover >= 0) { st.row = hover; choose = true; }

if (move) st.row = (st.row + move + st.items.length) % st.items.length;
if (st.row !== rowBefore && !choose && !back) click(CFG.sounds.move);
if (back && st.choosing) { click(CFG.sounds.back); st.choosing = false; st.row = hasSave() ? 1 : 0; }
else if (back && st.asking) { click(CFG.sounds.back); st.asking = false; st.row = 1; }
else if (choose) {
  const act = st.items[st.row].act;
  click(act === "back" ? CFG.sounds.back : CFG.sounds.select);
  const leave = function (scene) { st.leaving = { t: 0, scene: scene }; };
  if (act === "continue") leave(CFG.continueScene);
  else if (act === "exit") leave(null);
  else if (act === "controls") showPage(pads.some(function (p) { return !!p; }) ? 0 : 1);
  else if (act === "back") { st.asking = false; st.choosing = false; st.row = hasSave() ? 1 : 0; }
  else if (act === "new" && hasSave()) { st.asking = true; st.row = 0; }
  else if (act === "new" || act === "wipe") { st.asking = false; st.choosing = true; st.row = 0; }
  else if (act === "tailored" || act === "free") {
    // A fresh start: an empty save (so Continue shows next time), and the globals the hub fills from the save cleared, as the hub's Start over does.
    try { localStorage.setItem(CFG.saveKey, JSON.stringify({ awakened: {}, beaten: {}, mode: act })); } catch (e) {}
    const g = game.getVariables(), bb = g.get("BossesBeaten");
    for (const scene of Object.keys(bb.getAllChildren())) bb.removeChild(scene);
    g.get("JustBeaten").setString("");
    gdjs.__soulRushCountOverride = {};
    leave(CFG.newGame);
  }
  if (st.leaving) return;
}

// Draw: the rows, the picked one bright with the mark beside it, and the question when asking.
st.items = itemsNow();
st.ask.text = st.choosing ? "How do you want to play?" : st.asking ? "Start a new game? Your saved progress will be lost." : "";
st.desc.text = st.choosing && st.items[st.row] ? st.items[st.row].desc : "";
for (let i = 0; i < st.rows.length; i++) {
  const r = st.rows[i], item = st.items[i];
  r.text = item ? item.label : "";
  r.style.fill = i === st.row ? COLORS.picked : COLORS.row;
}
st.mark.x = LEFT + 6; st.mark.y = st.rows[st.row].y + 22;
