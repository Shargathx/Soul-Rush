// The altar's loadout screen (docs/design-brand-mercy.md, phase 4). These lines are not a script of their own: tools/hub/build.js splices them into
// the hub's interactions script, where st, input, pv, player, progress, POWERS, GATE_LABELS, KEY, PIXI and the functions of menu.js, tidy and equip exist.
// F at the altar opens it: the four slots in a row, drawn like the talent trees (the three powers on R, then the dodge). A / D (or the mouse) choose a
// slot, F / Enter (or a click) open it: its choices come up below, a ring each, and F / Enter (or a click) puts one in. A power already in another slot
// says so and cannot be picked (the user, 2026-12-08). Esc goes back from the choices, and closes the screen from the slots. T opens the talent trees.
// The loadout is saved at once in the hub's progress (localStorage); the gates script tidies it and writes the globals the fights read.
const EMPTY_LOADOUT = { slots: ["", "", ""], dodge: "roll" };
const ownedNow = function () { return runtimeScene.getGame().getVariables().get("PowersOwned").getAsString().split(",").filter(Boolean); };
const saveProgress = function () { try { localStorage.setItem("SoulRush.progress", JSON.stringify(progress)); } catch (e) {} };
const MENU_LOOK = { back: 0x0b0910, panel: 0x14101a, lit: 0xe8c77a, litCss: "#e8c77a", dodge: 0x8fd0e8, dodgeCss: "#8fd0e8", fill: 0x3a2c14, dim: 0x4a4452, text: "#f4ead2", faint: "#8a8272" };
const SLOT_X = [310, 500, 690, 960], SLOT_Y = 250, SLOT_R = 46, PICK_Y = 470, PICK_DX = 132, PICK_R = 38, PICK_ROW = 7, PICK_DY = 118;
const slotLabel = function (i) { return i === 3 ? "Dodge" : "Power " + (i + 1); };
const pickAt = function (k, n) {                                    // where choice k of n sits: rows of PICK_ROW, each row centred
  const row = Math.floor(k / PICK_ROW), inRow = Math.min(PICK_ROW, n - row * PICK_ROW), col = k - row * PICK_ROW;
  return { x: 640 + (col - (inRow - 1) / 2) * PICK_DX, y: PICK_Y + row * PICK_DY };
};
const drawMenu = function () {
  const m = st.menu; if (!m) return;
  const box = m.box, loadout = progress.loadout || EMPTY_LOADOUT, owned = ownedNow(), by = {};
  for (const p of POWERS) by[p.id] = p;
  for (const c of box.children.slice()) { box.removeChild(c); if (c.destroy) c.destroy(); }
  const art = new PIXI.Graphics(); box.addChild(art);
  const say = function (str, x, y, style, left) {
    const t = new PIXI.Text(str, Object.assign({ fontFamily: "Georgia, serif", fontSize: 18, fill: "#a89f8c" }, style));
    if (t.anchor) t.anchor.set(left ? 0 : 0.5, 0.5); t.x = x; t.y = y; box.addChild(t); return t;
  };
  const ring = function (x, y, r, lit, col, filled, label, sub, labelCss) {
    if (lit) { art.lineStyle(5, col, 0.3); art.drawCircle(x, y, r + 6); }
    art.lineStyle(lit ? 2.5 : 2, lit ? col : MENU_LOOK.dim, 1); art.beginFill(filled ? MENU_LOOK.fill : 0x14111a, 1); art.drawCircle(x, y, r); art.endFill(); art.lineStyle(0);
    say(label, x, y, { fontSize: label.length > 2 ? 17 : 26, fill: labelCss });
    if (sub) say(sub, x, y + r + 20, { fontSize: 16, fill: lit ? MENU_LOOK.text : "#8f8898" });
  };
  art.beginFill(MENU_LOOK.back, 0.98); art.drawRect(40, 24, 1200, 696); art.endFill();
  art.beginFill(MENU_LOOK.panel, 1); art.drawRect(48, 32, 1184, 590); art.endFill();
  art.lineStyle(1, 0x5a4a34, 1); art.drawRect(48, 32, 1184, 656); art.lineStyle(0);
  art.beginFill(0x07060a, 1); art.drawRect(48, 622, 1184, 66); art.endFill();
  say("THE ALTAR", 640, 64, { fontSize: 36, fill: MENU_LOOK.litCss, letterSpacing: 8 });
  say("What will you carry?", 640, 102, { fontStyle: "italic" });
  say("Powers (R)", (SLOT_X[0] + SLOT_X[2]) / 2, 162, { fontSize: 17, fill: MENU_LOOK.faint, letterSpacing: 2 });
  say("Dodge (Space)", SLOT_X[3], 162, { fontSize: 17, fill: MENU_LOOK.faint, letterSpacing: 2 });
  art.lineStyle(1, 0x3a3440, 1); art.moveTo(830, 150); art.lineTo(830, 340); art.lineStyle(0);
  // The slots.
  for (let i = 0; i < 4; i++) {
    const id = i === 3 ? loadout.dodge : loadout.slots[i], p = by[id], col = i === 3 ? MENU_LOOK.dodge : MENU_LOOK.lit, css = i === 3 ? MENU_LOOK.dodgeCss : MENU_LOOK.litCss;
    const has = !!p, open = m.pick && m.slot === i;
    ring(SLOT_X[i], SLOT_Y, SLOT_R, has || open, col, has, has ? initials(p.name) : id === "roll" ? "Roll" : "+", has ? p.name : id === "roll" ? "Roll" : "Empty", has ? css : "#6f6878");
    say(slotLabel(i), SLOT_X[i], SLOT_Y - SLOT_R - 22, { fontSize: 14, fill: open ? css : MENU_LOOK.faint });
  }
  // The choices of the open slot.
  let info = null;
  if (m.pick) {
    const list = m.list, col = m.slot === 3 ? MENU_LOOK.dodge : MENU_LOOK.lit, css = m.slot === 3 ? MENU_LOOK.dodgeCss : MENU_LOOK.litCss;
    say("Choose for " + slotLabel(m.slot).toLowerCase() + "   (Esc back)", 640, PICK_Y - 82, { fontSize: 16, fill: css });
    list.forEach(function (c, k) {
      const at = pickAt(k, list.length), p = by[c.id], taken = c.other >= 0;
      ring(at.x, at.y, PICK_R, c.current, col, !!p && !taken, p ? initials(p.name) : c.id === "roll" ? "Roll" : "–", c.name + (taken ? "  (slot " + (c.other + 1) + ")" : ""), taken ? "#5a5464" : p || c.id === "roll" ? css : "#8f8898");
      if (taken) { art.lineStyle(2, 0x5a5464, 1); art.moveTo(at.x - PICK_R * 0.6, at.y + PICK_R * 0.6); art.lineTo(at.x + PICK_R * 0.6, at.y - PICK_R * 0.6); art.lineStyle(0); }
    });
    const c = list[m.cursor], at = pickAt(m.cursor, list.length);
    art.lineStyle(2, 0xffffff, 0.95); art.drawCircle(at.x, at.y, PICK_R + 11); art.lineStyle(0);
    info = c.other >= 0 ? { name: c.name + "   (in power " + (c.other + 1) + ")", text: "Already in another slot: empty that slot first to move it here." }
      : { name: c.name + (c.current ? "   (equipped)" : ""), text: by[c.id] ? sourceLine(by[c.id], GATE_LABELS) : c.id === "roll" ? "The plain roll." : "Leave this slot empty." };
  } else {
    art.lineStyle(2, 0xffffff, 0.95); art.drawCircle(SLOT_X[m.slot], SLOT_Y, SLOT_R + 12); art.lineStyle(0);
    const id = m.slot === 3 ? loadout.dodge : loadout.slots[m.slot], p = by[id], many = candidates(POWERS, owned, m.slot).length > 1;
    info = { name: slotLabel(m.slot) + ":  " + (p ? p.name : id === "roll" ? "Roll" : "empty"), text: many ? (p ? sourceLine(p, GATE_LABELS) + "    " : "") + "F to change it" : "Nothing to choose yet: powers come from the bosses and the trees." };
    const passives = POWERS.filter(function (q) { return q.kind === "passive" && q.built && owned.indexOf(q.id) >= 0; }).map(function (q) { return q.name; });
    say("Always on:  " + (passives.length ? passives.join(", ") : "none yet"), 640, 420, { fontSize: 16, fill: MENU_LOOK.faint, wordWrap: true, wordWrapWidth: 1000, align: "center" });
  }
  say(info.name, 640, 642, { fontSize: 21, fill: MENU_LOOK.text });
  say(info.text, 640, 668, { fontSize: 16 });
  say(m.pick ? "A D W S choose    F or click put it in    Esc back" : "A / D choose a slot    F or click open it    T talent trees    Esc close", 640, 708, { fontSize: 14, fill: MENU_LOOK.faint });
};
const openMenu = function () {
  const root = runtimeScene.getLayer("UI").getRenderer().getRendererObject();
  const box = new PIXI.Container(); box.zIndex = 900000; root.addChild(box);
  st.menu = { slot: 0, pick: false, cursor: 0, list: null, box: box };
  pv.get("ControlsLocked").setBoolean(true);
  const pb = player.getBehavior("PlatformerObject"); if (pb) pb.setCurrentSpeed(0);
  player.setAnimationName("Player_Idle");
  drawMenu();
};
const closeMenu = function () {
  const m = st.menu;
  closeTree();
  if (m && m.box) { if (m.box.parent) m.box.parent.removeChild(m.box); if (m.box.destroy) m.box.destroy({ children: true }); }
  st.menu = null;
  pv.get("ControlsLocked").setBoolean(false);
};
// The picker for a slot: its list, the cursor on what is in it now.
const openPick = function (slot) {
  const m = st.menu, list = pickList(POWERS, progress.loadout || EMPTY_LOADOUT, ownedNow(), slot);
  m.slot = slot; m.pick = true; m.list = list; m.cursor = Math.max(0, list.findIndex(function (c) { return c.current; }));
};
const takePick = function () {
  const m = st.menu, c = m.list[m.cursor];
  if (!c || c.other >= 0) return false;                                // in another slot: refused, the picker stays
  progress.loadout = choose(POWERS, progress.loadout || EMPTY_LOADOUT, ownedNow(), m.slot, c.id);
  gdjs.__soulRushDebugDodge = null; saveProgress();
  m.pick = false; m.list = null;
  return true;
};
// The Shade (docs/design-shade.md). Taking a tier VI power of either tree (Brand at 6 slain; Mercy at 6 spared, Halo: the user 2026-12-08) calls it: the player is held, big pale words rise over his head, the screen
// fades to black and HUB_Shade loads (the fight). Until the Shade is beaten (progress.shadeDefeated, saved by its ending) it comes again whenever the hub loads.
const CAPSTONES = ["reap", "soul_rush"];
const SHADE_LINES = ["Six souls. Now I have a body.", "Finally... I can manifest."], SHADE_LINE_TIME = 3.4, SHADE_FADE = 1.1;
const shadeReady = function () { return runtimeScene.getGame().getVariables().get("BrandCount").getAsNumber() >= 6; };
const mercyReady = function () { return runtimeScene.getGame().getVariables().get("MercyCount").getAsNumber() >= 6; };
const shadeCalled = function () { return (!!progress.capstone && shadeReady()) || (!!progress.mercyCapstone && mercyReady()); };
const startShade = function () {
  const first = !progress.shadeSeen;
  progress.shadeSeen = true; saveProgress();
  pv.get("ControlsLocked").setBoolean(true);
  const pb = player.getBehavior("PlatformerObject"); if (pb) pb.setCurrentSpeed(0);
  player.setAnimationName("Player_Idle");
  st.shade = { t: 0, lines: first ? SHADE_LINES : SHADE_LINES.slice(1), text: null, black: null };
};
if (!st.shadeChecked) { st.shadeChecked = true; if (shadeCalled() && !progress.shadeDefeated) startShade(); }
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
    if (dx || dy) { m.tree.cursor = treeMove(m.tree.cursor, dx, dy, TREE); drawTree(); }
    if (keyDown([KEY, "Return", "Escape"])) {
      const c = m.tree.cursor;
      if (!keyDown(["Escape"]) && c.col === 1 && c.row === 5 && shadeReady()) {       // a tier VI power of the Brand tree is taken: the Shade comes (unless it is beaten)
        progress.capstone = CAPSTONES[c.pick]; saveProgress(); closeMenu();
        if (!progress.shadeDefeated) startShade();
      } else if (!keyDown(["Escape"]) && c.col === 0 && treeCanTake(TREE, c, m.tree.counts)) {   // the Mercy tree's tier VI (Halo) is taken: the Shade comes too (unless it is beaten)
        progress.mercyCapstone = TREE[0].choiceId[c.pick]; saveProgress(); closeMenu();
        if (!progress.shadeDefeated) startShade();
      } else if (!keyDown(["Escape"]) && c.row < 5 && TREE[c.col].nodes[c.row].options) {   // a choice node below tier VI (Brand's tier I): F takes the option, free to swap; the tree is drawn again
        if (treeCanTake(TREE, c, m.tree.counts)) { progress.treePicks = progress.treePicks || {}; progress.treePicks[TREE[c.col].nodes[c.row].id] = TREE[c.col].nodes[c.row].options[c.pick].id; saveProgress(); closeTree(); openTree(); m.tree.cursor = c; }
        drawTree();
      } else if (!keyDown(["Escape"]) && c.row === 5) drawTree();                    // a tier VI power not open yet: F does nothing
      else closeMenu();
    } else if (keyDown(["t"])) closeTree();
    return;
  }
  // The mouse, in the UI layer's terms (the screen): a hover moves the cursor, a click acts as F. (Not in the tests' stand-in input.)
  let click = false;
  if (input.getCursorX && input.isMouseButtonReleased) {
    const mx = input.getCursorX(runtimeScene, "UI", 0), my = input.getCursorY(runtimeScene, "UI", 0), moved = !m.mouse || m.mouse[0] !== mx || m.mouse[1] !== my;
    m.mouse = [mx, my];
    const near = function (x, y, r) { return Math.hypot(mx - x, my - y) <= r; };
    let over = -1;
    if (m.pick) { for (let k = 0; k < m.list.length; k++) { const at = pickAt(k, m.list.length); if (near(at.x, at.y, PICK_R + 8)) over = k; } if (over >= 0 && moved && over !== m.cursor) { m.cursor = over; drawMenu(); } }
    let overSlot = -1; for (let i = 0; i < 4; i++) if (near(SLOT_X[i], SLOT_Y, SLOT_R + 8)) overSlot = i;
    if (!m.pick && overSlot >= 0 && moved && overSlot !== m.slot) { m.slot = overSlot; drawMenu(); }
    if (input.isMouseButtonReleased(runtimeScene, "Left")) {
      if (m.pick && over >= 0) { m.cursor = over; click = true; }
      else if (overSlot >= 0) { m.pick = false; m.list = null; m.slot = overSlot; click = true; }   // a slot clicked (also from the choices): its choices open
    }
  }
  if (keyDown(["t"]) && !m.pick) { openTree(); return; }
  if (m.pick) {
    const n = m.list.length, dx = (keyDown(["d", "Right"]) ? 1 : 0) - (keyDown(["a", "Left"]) ? 1 : 0), dy = (keyDown(["s", "Down"]) ? 1 : 0) - (keyDown(["w", "Up"]) ? 1 : 0);
    if (dx) m.cursor = (m.cursor + dx + n) % n;
    if (dy) m.cursor = Math.max(0, Math.min(n - 1, m.cursor + dy * PICK_ROW));
    if (keyDown(["Escape"])) { m.pick = false; m.list = null; }
    else if (click || keyDown([KEY, "Return"])) takePick();
    drawMenu();
    return;
  }
  const dir = (keyDown(["d", "Right", "s", "Down"]) ? 1 : 0) - (keyDown(["a", "Left", "w", "Up"]) ? 1 : 0);
  if (dir) m.slot = (m.slot + dir + 4) % 4;
  if (keyDown(["Escape"])) { closeMenu(); return; }
  if (click || keyDown([KEY, "Return"])) { if (candidates(POWERS, ownedNow(), m.slot).length > 1) openPick(m.slot); }
  drawMenu();
  return;
}
