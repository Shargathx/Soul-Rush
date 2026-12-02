// The altar's loadout screen (docs/design-brand-mercy.md, phase 4). These lines are not a script of their own: tools/hub/build.js splices them into
// the hub's interactions script, where st, input, pv, player, progress, POWERS, KEY, PIXI and the functions of menu.js, tidy and equip exist.
// F at the altar opens a dark panel over the hub: W / S choose a row (the three powers on R, then the dodge), A / D change it, F or Esc close.
// The loadout is saved at once in the hub's progress (localStorage); the gates script tidies it and writes the globals the fights read.
const EMPTY_LOADOUT = { slots: ["", "", ""], dodge: "roll" };
const ownedNow = function () { return runtimeScene.getGame().getVariables().get("PowersOwned").getAsString().split(",").filter(Boolean); };
const saveProgress = function () { try { localStorage.setItem("SoulRush.progress", JSON.stringify(progress)); } catch (e) {} };
const drawMenu = function () {
  const m = st.menu;
  if (m) m.text.text = menuText(POWERS, progress.loadout || EMPTY_LOADOUT, ownedNow(), m.row);
};
const openMenu = function () {
  const game = runtimeScene.getGame(), root = runtimeScene.getLayer("UI").getRenderer().getRendererObject();
  const w = game.getGameResolutionWidth(), h = game.getGameResolutionHeight();
  const panel = new PIXI.Graphics();
  panel.beginFill(0x000000, 0.84); panel.drawRect(w / 2 - 330, h / 2 - 250, 660, 500); panel.endFill();
  panel.zIndex = 900000;
  const text = new PIXI.Text("", { fontFamily: "Georgia, serif", fontSize: 19, fill: 0xe8dcc0, lineHeight: 27 });
  text.x = w / 2 - 300; text.y = h / 2 - 230; text.zIndex = 900001;
  root.addChild(panel); root.addChild(text);
  st.menu = { row: 0, panel: panel, text: text };
  pv.get("ControlsLocked").setBoolean(true);
  const pb = player.getBehavior("PlatformerObject"); if (pb) pb.setCurrentSpeed(0);
  player.setAnimationName("Player_Idle");
  drawMenu();
};
const closeMenu = function () {
  const m = st.menu;
  closeTree();
  if (m) { for (const o of [m.panel, m.text]) { if (o.parent) o.parent.removeChild(o); if (o.destroy) o.destroy(); } }
  st.menu = null;
  pv.get("ControlsLocked").setBoolean(false);
};
// The Shade (docs/design-shade.md). Taking a tier VI power of the Brand tree at 6 slain calls it: the player is held, big pale words rise over his head, the screen
// fades to black and HUB_Shade loads (the fight). Until the Shade is beaten (progress.shadeDefeated, saved by its ending) it comes again whenever the hub loads.
const CAPSTONES = ["reap", "soul_rush"];
const SHADE_LINES = ["Six souls. Now I have a body.", "Finally... I can manifest."], SHADE_LINE_TIME = 3.4, SHADE_FADE = 1.1;
const shadeReady = function () { return runtimeScene.getGame().getVariables().get("BrandCount").getAsNumber() >= 6; };
const startShade = function () {
  const first = !progress.shadeSeen;
  progress.shadeSeen = true; saveProgress();
  pv.get("ControlsLocked").setBoolean(true);
  const pb = player.getBehavior("PlatformerObject"); if (pb) pb.setCurrentSpeed(0);
  player.setAnimationName("Player_Idle");
  st.shade = { t: 0, lines: first ? SHADE_LINES : SHADE_LINES.slice(1), text: null, black: null };
};
if (!st.shadeChecked) { st.shadeChecked = true; if (progress.capstone && !progress.shadeDefeated && shadeReady()) startShade(); }
if (st.shade) {
  const s = st.shade, game = runtimeScene.getGame(), root = runtimeScene.getLayer("UI").getRenderer().getRendererObject();
  const W = game.getGameResolutionWidth(), H = game.getGameResolutionHeight(), time = runtimeScene.getTimeManager();
  s.t += Math.min(0.05, time.getElapsedTime() / 1000 / time.getTimeScale());
  const i = Math.floor(s.t / SHADE_LINE_TIME), u = (s.t - i * SHADE_LINE_TIME) / SHADE_LINE_TIME;
  if (i < s.lines.length) {
    if (input.wasKeyJustPressed(runtimeScene, "Space")) { s.t = (i + 1) * SHADE_LINE_TIME + 0.001; if (s.text) s.text.alpha = 0; return; }   // Space skips the line
    if (!s.text || s.at !== i) {
      if (s.text) { if (s.text.parent) s.text.parent.removeChild(s.text); if (s.text.destroy) s.text.destroy(); }
      s.text = new PIXI.Text(s.lines[i], { fontFamily: "Georgia, serif", fontSize: 52, fill: "#d9c8ff", stroke: "#1c0a3a", strokeThickness: 7, dropShadow: true, dropShadowColor: "#7a3ad0", dropShadowBlur: 14, dropShadowDistance: 0, letterSpacing: 3 });
      if (s.text.anchor) s.text.anchor.set(0.5, 0.5); s.text.zIndex = 950000; root.addChild(s.text); s.at = i;
    }
    // Over the player's head, in the screen's terms: the world position less where the camera is looking, a little unsteady, and in and out like breath.
    const cam = runtimeScene.getLayer("").getCameraX() - W / 2;
    s.text.x = player.getCenterXInScene() - cam + (Math.random() - 0.5) * 3; s.text.y = player.getY() - 70 + (Math.random() - 0.5) * 3;
    s.text.alpha = Math.min(1, u / 0.22, (1 - u) / 0.25);
  } else {
    if (s.text) { if (s.text.parent) s.text.parent.removeChild(s.text); if (s.text.destroy) s.text.destroy(); s.text = null; }
    if (!s.black) { s.black = new PIXI.Graphics(); s.black.beginFill(0x000000, 1); s.black.drawRect(0, 0, W, H); s.black.endFill(); s.black.zIndex = 960000; s.black.alpha = 0; root.addChild(s.black); }
    const f = (s.t - s.lines.length * SHADE_LINE_TIME) / SHADE_FADE;
    s.black.alpha = Math.min(1, f);
    if (f >= 1.25) { st.shade = null; gdjs.evtTools.runtimeScene.replaceScene(runtimeScene, "HUB_Shade", false); }
  }
  return;
}
if (st.menu) {
  const m = st.menu;
  const keyDown = function (keys) { return keys.some(function (k) { return input.wasKeyJustPressed(runtimeScene, k); }); };
  const shown = runtimeScene.getObjects("Hub_Prompt"); if (shown.length) shown[0].hide(true);
  // The talent trees: T opens them and T goes back; F or Esc close the whole screen from either.
  if (m.tree) {
    const dx = (keyDown(["d", "Right"]) ? 1 : 0) - (keyDown(["a", "Left"]) ? 1 : 0), dy = (keyDown(["s", "Down"]) ? 1 : 0) - (keyDown(["w", "Up"]) ? 1 : 0);
    if (dx || dy) { m.tree.cursor = treeMove(m.tree.cursor, dx, dy); drawTree(); }
    if (keyDown([KEY, "Return", "Escape"])) {
      const c = m.tree.cursor;
      if (!keyDown(["Escape"]) && c.col === 1 && c.row === 5 && shadeReady()) {       // a tier VI power of the Brand tree is taken: the Shade comes (unless it is beaten)
        progress.capstone = CAPSTONES[c.pick]; saveProgress(); closeMenu();
        if (!progress.shadeDefeated) startShade();
      } else closeMenu();
    } else if (keyDown(["t"])) closeTree();
    return;
  }
  if (keyDown(["t"])) { openTree(); return; }
  if (keyDown(["s", "Down"])) m.row = (m.row + 1) % 4;
  if (keyDown(["w", "Up"])) m.row = (m.row + 3) % 4;
  const dir = keyDown(["d", "Right"]) ? 1 : keyDown(["a", "Left"]) ? -1 : 0;
  if (dir) { progress.loadout = cycle(POWERS, progress.loadout || EMPTY_LOADOUT, ownedNow(), m.row, dir); gdjs.__soulRushDebugDodge = null; saveProgress(); }
  if (keyDown([KEY, "Return", "Escape"])) closeMenu(); else drawMenu();
  return;
}
