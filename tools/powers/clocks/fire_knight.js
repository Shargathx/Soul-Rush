// Pistol parry clock, the Fire Knight's. tools/powers/build.js puts this text in a script event of his sheet (Fire_Knight_Boss), after the decoy script;
// the heading comments stay out of the sheet. It is not run by node, only by the sheet and the tests.
// It hangs on the Fire_Knight object: __strikeIn, the seconds until his coming strike (the slash, each hit of the combo, the eruption, the Flame Wave's
// slam, the dash, the counter after a guard), or -1 (a getter, worked out when read, from his state, step and animation frame; the frame times are those of
// tools/fire_knight/build.js). The Overheat blast and the Rekindle are left out: they are rolled away from, not parried. And __parryCut(), what a timed shot
// does to him that a flinch cannot: the Flame Wave has super armour, so a timed shot before the slam snuffs it out and he reels (FK_take_hit, then Neutral).
// Combat_Shared's powers (tools/powers/runtime.js) read both from any boss.
const o = (runtimeScene.getObjects("Fire_Knight") || [])[0];
if (o && !o.__strikeClock) {
  o.__strikeClock = true;
  const v = o.getVariables(), n = k => v.get(k).getAsNumber(), s = k => v.get(k).getAsString();
  const frames = (to, dt) => Math.max(0, to - o.getAnimationFrame()) * dt;
  const clock = function () {
    const state = s("AIState"), step = n("Step");
    if (state === "Slash" && step === 0) return frames(4, 0.06);
    if (state === "Combo") return step === 0 ? frames(4, 0.06) : step === 1 ? frames(11, 0.06) : step === 2 ? frames(14, 0.06) : step === 3 && s("Kind") === "E" ? frames(23, 0.06) : null;
    if (state === "Flame" && step < 2) return frames(12, 0.07);
    if (state === "Dash" && step === 0) return frames(3, 0.06);
    if (state === "Guard") return frames(7, 0.06) + 4 * 0.06;   // the counter slash: the guard ends on frame 7, the slash lands on its frame 4
    return null;
  };
  Object.defineProperty(o, "__strikeIn", { configurable: true, get: () => { const x = clock(); return x === null ? -1 : x; } });
  Object.defineProperty(o, "__moreHits", { configurable: true, get: () => s("AIState") === "Combo" && (n("Step") < 2 || (n("Step") === 2 && s("Kind") === "E")) });
  o.__parryReel = function () {
    o.__reel = { left: 0.4, step: n("Step"), anim: o.getAnimationName(), frame: [4, 11, 14][n("Step")] + 1 };
    v.get("AIState").setString("Reel");
    o.setAnimationName("FK_take_hit"); if (o.setAnimationFrame) o.setAnimationFrame(0); if (o.resumeAnimation) o.resumeAnimation();
  };
  o.__parryCut = function () {
    if (s("AIState") === "Flame" && n("Step") < 2) {
      v.get("AIState").setString("Stagger"); v.get("Step").setNumber(0); v.get("StateT").setNumber(0);
      o.setAnimationName("FK_take_hit"); if (o.setAnimationFrame) o.setAnimationFrame(0); if (o.resumeAnimation) o.resumeAnimation();
    }
  };
}
// The reel's end, every frame: the combo resumes past the blocked blow. Anything that took him out of it just drops it.
if (o && o.__reel) {
  const v = o.getVariables(), q = o.__reel;
  if (v.get("AIState").getAsString() !== "Reel") o.__reel = null;
  else if ((q.left -= runtimeScene.getElapsedTime() / 1000) <= 0) {
    o.__reel = null;
    v.get("AIState").setString("Combo"); v.get("Step").setNumber(q.step + 1);
    o.setAnimationName(q.anim); if (o.setAnimationFrame) o.setAnimationFrame(q.frame); if (o.resumeAnimation) o.resumeAnimation();
  }
}
