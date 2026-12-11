// The debug master toggle: the ~ key (the one under Esc; `Backquote` on every layout) switches every debug key and every debug readout off and on again while playing,
// like an old-school console. Put into Combat_Shared right after the DEBUG_KEYS gate by tools/debugkeys/toggle.js: edit this and rerun that. It only works where the
// debug keys are allowed (DEBUG_KEYS true); a release build has them off for good and this does nothing, not even a message.
// How it works: gdjs.__soulRushDebugOff is the flag. The gate script above keeps debug keys unread (they read as never pressed) and the debug text hidden while it is on.
// What is already switched on stays as it is (the F3 boxes, forced Desperation or perfect deflects, unlimited powers); only the keys and the text go.
// The key is read from the browser's own key events (GDevelop's key list is not needed), counted here and used once a frame.
if (!gdjs.__soulRushDebugToggle) {
  const T = gdjs.__soulRushDebugToggle = { presses: 0 };
  try {
    if (typeof window !== "undefined" && window.addEventListener) {
      window.addEventListener("keydown", function (e) { if (!e.repeat && (e.code === "Backquote" || e.key === "~" || e.key === "`")) T.presses++; }, true);
    }
  } catch (e) { /* no window (a test) */ }
  // A script error shows on screen (red, bottom left) where debug keys are allowed, so a freeze can be reported from a screenshot. The first error only.
  try {
    if (typeof window !== "undefined" && window.addEventListener) {
      window.addEventListener("error", function (e) {
        try {
          const sc = T.scene;
          if (!sc || T.errorText || gdjs.__soulRushDebugGate || typeof PIXI === "undefined" || !PIXI.Text) return;
          const stack = e && e.error && e.error.stack ? String(e.error.stack).split("\n").slice(0, 3).join(" | ") : "";
          const t = new PIXI.Text("JS error: " + (e && e.message ? e.message : "?") + (stack ? "  " + stack : ""), { fontFamily: "monospace", fontSize: 14, fill: 0xff6060, stroke: 0x000000, strokeThickness: 3, wordWrap: true, wordWrapWidth: sc.getGame().getGameResolutionWidth() - 32 });
          t.x = 16; t.y = sc.getGame().getGameResolutionHeight() - 120; t.zIndex = 900000;
          sc.getLayer("UI").getRenderer().getRendererObject().addChild(t);
          T.errorText = t;
        } catch (x) { /* nothing more to do */ }
      }, true);
    }
  } catch (e) { /* no window (a test) */ }
}
const T = gdjs.__soulRushDebugToggle;
T.scene = runtimeScene;
const dt = Math.min(0.1, (typeof runtimeScene.getElapsedTime === "function" ? runtimeScene.getElapsedTime() : 0) / 1000);
// The message: top right, under the "Debug moves" line, for a moment.
const showToast = function (text) {
  if (typeof PIXI === "undefined" || !PIXI.Text) return;
  try {
    const old = runtimeScene.__debugToggleToast;
    if (old && old.text && old.text.parent) old.text.parent.removeChild(old.text);
    const t = new PIXI.Text(text, { fontFamily: "Georgia, serif", fontSize: 16, fill: 0xe8dcc0, stroke: 0x000000, strokeThickness: 3 });
    if (t.anchor) t.anchor.set(1, 0);
    t.x = runtimeScene.getGame().getGameResolutionWidth() - 16; t.y = 34; t.zIndex = 800000;
    runtimeScene.getLayer("UI").getRenderer().getRendererObject().addChild(t);
    runtimeScene.__debugToggleToast = { text: t, left: 1.8 };
  } catch (e) { runtimeScene.__debugToggleToast = null; }
};
if (T.presses > 0) {
  T.presses = 0;
  if (!gdjs.__soulRushDebugGate) {
    gdjs.__soulRushDebugOff = !gdjs.__soulRushDebugOff;
    if (gdjs.__soulRushDebugOff) gdjs.__soulRushDebugTextOff = true;      // Turning off: the readouts hide at once (the gate script sets the flag again next frame).
    showToast(gdjs.__soulRushDebugOff ? "Debug: OFF  (~ to turn on)" : "Debug: ON  (~ to turn off)");
  }
}
const toast = runtimeScene.__debugToggleToast;
if (toast) {
  toast.left -= dt;
  if (toast.text) toast.text.alpha = Math.max(0, Math.min(1, toast.left / 0.5));
  if (toast.left <= 0) { if (toast.text && toast.text.parent) toast.text.parent.removeChild(toast.text); runtimeScene.__debugToggleToast = null; }
}
