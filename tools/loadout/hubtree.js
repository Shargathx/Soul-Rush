// The talent trees' screen. Not a script of its own: tools/hub/build.js splices these lines into the hub's interactions script just before
// hubmenu.js, where st, runtimeScene, PIXI, TREE and the functions of tree.js exist. T on the altar's loadout screen opens it (hubmenu.js handles the
// keys). Everything is drawn once; only the selection ring and the bottom bar change as the cursor moves.
const LOOKS = [
  { cx: 340, back: 0x17120c, lit: 0xf2d27a, litCss: "#f2d27a", fill: 0x4a3815, dim: 0x7a6a46, dimCss: "#8f7d55" },
  { cx: 940, back: 0x130a10, lit: 0xff6a78, litCss: "#ff6a78", fill: 0x4a0f1c, dim: 0x7a3f4c, dimCss: "#9a5260" }];
const TREE_Y = [190, 266, 342, 418, 494], CHOICE_Y = 574, CHOICE_DX = [-58, 58];
const openTree = function () {
  const m = st.menu, game = runtimeScene.getGame(), root = runtimeScene.getLayer("UI").getRenderer().getRendererObject();
  const counts = TREE.map(function (t) { return game.getVariables().get(t.count).getAsNumber(); });
  const box = new PIXI.Container(), art = new PIXI.Graphics(), ring = new PIXI.Graphics();
  box.zIndex = 900002; box.addChild(art);
  const say = function (str, x, y, style, leftAligned) {
    const t = new PIXI.Text(str, Object.assign({ fontFamily: "Georgia, serif", fontSize: 18, fill: "#a89f8c" }, style));
    if (t.anchor) t.anchor.set(leftAligned ? 0 : 0.5, 0.5);
    t.x = x; t.y = y; box.addChild(t); return t;
  };
  const diamond = function (x, y, r) { return [x, y - r, x + r, y, x, y + r, x - r, y]; };
  art.beginFill(0x0b0910, 0.98); art.drawRect(40, 24, 1200, 696); art.endFill();
  LOOKS.forEach(function (k, i) { art.beginFill(k.back, 1); art.drawRect(i ? 640 : 48, 32, 592, 590); art.endFill(); });
  art.lineStyle(1, 0x5a4a34, 1); art.drawRect(48, 32, 1184, 656); art.moveTo(640, 100); art.lineTo(640, 622); art.lineStyle(0);
  art.beginFill(0xc9a86a, 1); art.drawPolygon(diamond(640, 68, 16)); art.endFill();
  art.beginFill(0x07060a, 1); art.drawRect(48, 622, 1184, 66); art.endFill();
  TREE.forEach(function (t, col) {
    const k = LOOKS[col], have = counts[col];
    say(t.title, k.cx, 64, { fontSize: 36, fill: k.litCss, letterSpacing: 8 });
    say(have + " " + t.unit, k.cx, 100, {});
    const halo = col === 0 && have >= 6 && progress.mercyCapstone === "halo";
    say(halo ? "Composure: active above 50% HP (Halo)" : t.note, k.cx, 126, { fontSize: 15, fontStyle: "italic", fill: k.dimCss });
    // The trunk: solid where it joins two unlocked talents.
    for (let i = 0; i < 5; i++) {
      const on = i + 1 < have, to = i === 4 ? CHOICE_Y - 30 : TREE_Y[i + 1] - 32;
      art.lineStyle(on ? 4 : 2, on ? k.lit : 0x3a3440, 1); art.moveTo(k.cx, TREE_Y[i] + 32); art.lineTo(k.cx, to); art.lineStyle(0);
    }
    t.nodes.forEach(function (n, i) {
      const y = TREE_Y[i], state = treeState(i, have), on = state === "unlocked", next = state === "next";
      if (on) { art.lineStyle(5, k.lit, 0.3); art.drawCircle(k.cx, y, 36); }
      art.lineStyle(next ? 1.5 : 2.5, on ? k.lit : next ? k.dim : 0x4a4452, 1); art.beginFill(on ? k.fill : 0x14111a, 1); art.drawCircle(k.cx, y, 30); art.endFill();
      art.lineStyle(2.5, on ? k.lit : next ? k.dim : 0x5a5464, 1);
      for (const line of n.icon) { art.moveTo(k.cx + line[0] * 1.2, y + line[1] * 1.2); for (let j = 2; j < line.length; j += 2) art.lineTo(k.cx + line[j] * 1.2, y + line[j + 1] * 1.2); }
      art.lineStyle(0);
      say(["I", "II", "III", "IV", "V"][i], k.cx - 70, y, { fontSize: 17, fill: on ? k.litCss : "#5a5464" });
      say(n.name, k.cx + 56, y - 11, { fontSize: 21, fill: on ? "#f4ead2" : next ? "#b3a995" : "#6f6878" }, true);
      say(on ? "Unlocked" : next ? "Next" : "Locked", k.cx + 56, y + 15, { fontSize: 14, fill: on ? k.litCss : "#6f6878" }, true);
    });
    say("VI", k.cx - 170, CHOICE_Y, { fontSize: 17, fill: "#5a5464" });
    t.choice.forEach(function (name, p) {
      const x = k.cx + CHOICE_DX[p];
      art.lineStyle(2, 0x3a3440, 1); art.moveTo(k.cx, CHOICE_Y - 30); art.lineTo(x, CHOICE_Y - 22);
      const open = have >= 6 && !!t.choiceBuilt[p], taken = have >= 6 && (col ? progress.capstone : progress.mercyCapstone) === t.choiceId[p];   // each tree's tier VI opens at 6
      art.lineStyle(2, open ? k.lit : 0x4a4452, 1); art.beginFill(taken ? k.fill : 0x14111a, 1); art.drawPolygon(diamond(x, CHOICE_Y, 22)); art.endFill(); art.lineStyle(0);
      say(open ? name.charAt(0) : "?", x, CHOICE_Y, { fontSize: 21, fill: open ? k.litCss : "#5a5464" });
      say(name, x, CHOICE_Y + 36, { fontSize: 15, fill: open ? "#f4ead2" : "#6f6878" });
    });
  });
  box.addChild(ring);
  const name = say("", 640, 642, { fontSize: 21 }), text = say("", 640, 668, { fontSize: 16 });
  say("W A S D choose    T back    F or Esc close" + (counts[0] >= 6 || counts[1] >= 6 ? "    F on a tier VI power takes it" : ""), 640, 708, { fontSize: 14, fill: "#8a8272" });
  root.addChild(box);
  if (m.box) m.box.visible = false;
  m.tree = { box: box, ring: ring, name: name, text: text, counts: counts, cursor: { col: 0, row: 0, pick: 0 } };
  drawTree();
};
const drawTree = function () {
  const v = st.menu && st.menu.tree;
  if (!v) return;
  const c = v.cursor, k = LOOKS[c.col], info = treeInfo(TREE, c, v.counts, [progress.mercyCapstone, progress.capstone]), g = v.ring;
  g.clear(); g.lineStyle(2, 0xffffff, 0.95);
  if (c.row === 5) { const x = k.cx + CHOICE_DX[c.pick]; g.drawPolygon([x, CHOICE_Y - 29, x + 29, CHOICE_Y, x, CHOICE_Y + 29, x - 29, CHOICE_Y]); }
  else g.drawCircle(k.cx, TREE_Y[c.row], 42);
  v.name.text = info.name; v.text.text = info.text;
  if (v.name.style) v.name.style.fill = c.row < v.counts[c.col] && c.row < 5 ? k.litCss : "#b3a995";
};
const closeTree = function () {
  const m = st.menu;
  if (!m || !m.tree) return;
  const box = m.tree.box;
  if (box.parent) box.parent.removeChild(box);
  if (box.destroy) box.destroy({ children: true });
  if (m.box) m.box.visible = true;
  m.tree = null;
};
