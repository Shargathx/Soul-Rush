// Controller support: a gamepad plays as the keyboard. Every frame, before any scene's events, the pad's buttons and stick are read
// and turned into the key presses the game already listens for, fed to GDevelop's own input manager as if typed. So every key
// condition and every script (wasKeyJustPressed, isKeyPressed, wasKeyReleased) works with the pad with no other change, in every
// scene, and the keyboard keeps working alongside it. Installed once for the whole game: Combat_Shared is linked by every scene
// and the game starts in the hub.
//
// Generated into Combat_Shared by tools/controller/build.js from tools/controller/pad.js: edit pad.js and rebuild.
//
// The layout (standard mapping, Xbox names; PlayStation: A = Cross, B = Circle, X = Square, Y = Triangle, LB/RB = L1/R1, LT/RT = L2/R2):
//   Left stick           move (A, D), and up / down in menus (W, S)
//   D-pad left / right   previous / next power (Left / Right arrow; also left / right in the hub menus)
//   D-pad up / down      up / down in menus (W, S)
//   A (Cross)            deathblow, interact, confirm (F)
//   B (Circle)           roll (Space)
//   X (Square)           use the power (R)
//   Y (Triangle)         deathblow, interact, confirm (F)
//   RB (R1)              attack (J)
//   LB (L1)              deflect (K)
//   LT (L2)              powers: tap for the next one, hold to spare a kneeling boss (E)
//   RT (R2)              lunge, the heavy attack (Q)
//   View / Back          talent trees in the altar menu (T)
//   Start / Menu         back, skip (Esc)
if (!gdjs.__soulRushPad) {
  const BUTTONS = { 0: "f", 1: "Space", 2: "r", 3: "f", 4: "k", 5: "j", 6: "e", 7: "q", 8: "t", 9: "Escape", 12: "w", 13: "s", 14: "Left", 15: "Right" };
  const STICK = 0.5;                                              // How far the stick must be pushed to count as a key held.
  const TRIGGER = 0.4;                                            // How far an analog trigger must be pulled.
  // Key codes, from GDevelop's own table when it has one (they match the names used in the key conditions).
  const FALLBACK = { a: 65, d: 68, w: 87, s: 83, e: 69, f: 70, j: 74, k: 75, q: 81, r: 82, t: 84, Space: 32, Escape: 27, Left: 37, Right: 39 };
  const codeOf = name => {
    const table = gdjs.evtTools && gdjs.evtTools.input && gdjs.evtTools.input.keysNameToCode;
    return table && typeof table[name] === "number" ? table[name] : FALLBACK[name];
  };
  const pads = () => {
    try { return typeof navigator !== "undefined" && navigator.getGamepads ? Array.from(navigator.getGamepads() || []) : []; } catch (e) { return []; }
  };
  // active: the controller was used last, so prompts show its buttons (tools/controller/prompts.js). A real key or mouse button
  // switches back; the presses this script makes are not real key events, so they never do.
  const pad = gdjs.__soulRushPad = { held: {}, active: false };
  try {
    if (typeof window !== "undefined" && window.addEventListener) {
      const off = function () { pad.active = false; };
      window.addEventListener("keydown", off, true);
      window.addEventListener("mousedown", off, true);
    }
  } catch (e) { }
  // What the pads hold this frame, as a set of key names. Any connected pad counts.
  const wanted = () => {
    const want = {};
    for (const p of pads()) {
      if (!p || p.connected === false) continue;
      (p.buttons || []).forEach((b, i) => {
        const name = BUTTONS[i];
        if (!name || !b) return;
        const down = typeof b === "object" ? (b.pressed || (i === 6 || i === 7) && b.value > TRIGGER) : b > TRIGGER;
        if (down) want[name] = true;
      });
      const x = (p.axes || [])[0] || 0, y = (p.axes || [])[1] || 0;
      if (x < -STICK) want.a = true;
      if (x > STICK) want.d = true;
      if (y < -STICK) want.w = true;
      if (y > STICK) want.s = true;
    }
    return want;
  };
  // Press what is newly held and release what the pad let go of. Only keys the pad pressed are released, so a key held on the
  // keyboard is left alone while the pad is idle.
  const step = runtimeScene => {
    const game = runtimeScene && runtimeScene.getGame && runtimeScene.getGame();
    const im = game && game.getInputManager && game.getInputManager();
    if (!im) return;
    const want = wanted();
    if (Object.keys(want).length) pad.active = true;
    for (const name of Object.keys(want)) if (!pad.held[name]) { const c = codeOf(name); if (c !== undefined) { im.onKeyPressed(c, 0); pad.held[name] = true; } }
    for (const name of Object.keys(pad.held)) if (!want[name]) { const c = codeOf(name); if (c !== undefined) im.onKeyReleased(c, 0); delete pad.held[name]; }
  };
  pad.step = step;
  // Before the events of every scene, every frame, so a press is seen by the whole frame (GDevelop clears "just pressed" at its end).
  if (typeof gdjs.registerRuntimeScenePreEventsCallback === "function") gdjs.registerRuntimeScenePreEventsCallback(step);
  else pad.fallback = true;                                       // Older runtime: read the pad here instead (see below).
}
// Only on a runtime without scene callbacks: read the pad from this event. Then only the events after this one see a press.
if (gdjs.__soulRushPad.fallback) gdjs.__soulRushPad.step(runtimeScene);
