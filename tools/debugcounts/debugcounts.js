// Debug counts (docs/design-brand-mercy.md). Runs every frame in Combat_Shared.
// 1. Keys O and B: one more mercy / brand count (the globals MercyCount and BrandCount, wrapping to 0 after every boss), to try the passives
//    without beating the bosses. They are done here, in script, because the counts are GLOBAL variables, which this project's events do not use.
//    The hub works the real counts out again every frame, so the keys also set gdjs.__soulRushCountOverride, which the hub's gates script applies on top of the
//    real counts (the hub's decay, the passives and the trees follow at once). The override lasts until the game is closed or Start over wipes it.
//    In the hub a small "BRAND x / N   MERCY y / N" shows top right (the Debug_UI text sits in world space there, off screen).
// 2. A readout: after all the events of a frame, two lines are added to the text of the Debug_UI object that the fight scenes already have
//    (the Samurai's event writes his debug text into it every frame):
//        Brand: x / N | Mercy: y / N
//        Perfect: n (forced) | Composure: on
//        Petal trial: no hit | cuts 0/3 | earned if you win      (the Samurai fight only)
//    The lines are cut off and put back each frame, so they never pile up. With DEBUG_KEYS off (the gate sets gdjs.__soulRushDebugGate) the
//    Debug_UI text is hidden instead, and so is it with DEBUG_TEXT off (gdjs.__soulRushDebugTextOff). The readout is registered once for the whole game.
const gv = runtimeScene.getGame().getVariables();
const bump = function (key, name, which) {
  if (!gdjs.evtTools.input.wasKeyJustPressed(runtimeScene, key)) return;
  const v = gv.get(name), n = gv.get("BossCount").getAsNumber() || 5;   // 5 when no hub count has been worked out (a scene opened from the editor)
  const next = (v.getAsNumber() + 1) % (n + 1);
  v.setNumber(next);
  const o = gdjs.__soulRushCountOverride || (gdjs.__soulRushCountOverride = {});
  o[which] = next;
};
bump("o", "MercyCount", "mercy");
bump("b", "BrandCount", "brand");
if (!gdjs.__soulRushDebugCounts) {
  gdjs.__soulRushDebugCounts = true;
  gdjs.registerRuntimeScenePostEventsCallback(function (scene) {
    const g = scene.getGame().getVariables();
    const n = g.get("BossCount").getAsNumber();
    // The hub's counter: on the UI layer, top right.
    if (scene.getName && scene.getName() === "HUB_Area" && scene.hasLayer("UI") && typeof PIXI !== "undefined") {
      let c = scene.__countReadout;
      if (!c) { c = scene.__countReadout = new PIXI.Text("", { fontFamily: "Georgia, serif", fontSize: 17, fill: "#d8cdb0", stroke: "#000000", strokeThickness: 3, letterSpacing: 2 }); c.zIndex = 800000; scene.getLayer("UI").getRenderer().getRendererObject().addChild(c); }
      c.text = "BRAND " + g.get("BrandCount").getAsNumber() + " / " + n + "    MERCY " + g.get("MercyCount").getAsNumber() + " / " + n;
      c.visible = !(gdjs.__soulRushDebugGate || gdjs.__soulRushDebugTextOff); c.x = scene.getGame().getGameResolutionWidth() - c.width - 18; c.y = 14;
    }
    const boxes = scene.getObjects("Debug_UI");
    if (!boxes || !boxes.length) return;
    let text = "Brand: " + g.get("BrandCount").getAsNumber() + " / " + n + " | Mercy: " + g.get("MercyCount").getAsNumber() + " / " + n;
    const players = scene.getObjects("Player");
    if (players && players.length) {
      const pv = players[0].getVariables();
      text += "\nPerfect: " + pv.get("PerfectCount").getAsNumber() + (pv.get("PerfectForced").getAsNumber() ? " (forced)" : "") + " | Composure: " + (pv.get("ComposureOn").getAsNumber() ? "on" : "off");
      const t = scene.__petalTrial;
      if (t) text += "\nPetal trial: " + (t.unhit ? "no hit" : "hit") + " | cuts " + t.cuts + "/3" + (t.dirty ? " (one landed)" : "") + (t.earned ? " | earned if you win" : "");
    }
    for (const box of boxes) {
      if (gdjs.__soulRushDebugGate || gdjs.__soulRushDebugTextOff) { box.hide(true); continue; }
      const base = String(box.getText()).split("\nBrand: ")[0].split("Brand: ")[0];   // The scene's own text, without our lines.
      box.setText((base === "TEXT" || base === "" ? "" : base + "\n") + text);
    }
  });
}
