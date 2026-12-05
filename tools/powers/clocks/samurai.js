// Pistol parry clock, the Samurai's. tools/powers/build.js puts this text in a script event of his sheet (Samurai_Boss), after the decoy script; the
// heading comments stay out of the sheet. It is not run by node, only by the sheet and the tests.
// It hangs boss.__strikeIn on the Samurai_NPC object: the seconds until his coming strike (the blow, or the moment a cast is let go), or -1 when none
// is winding up. The kit bosses set the same thing themselves; Combat_Shared's powers (tools/powers/runtime.js) read it from any boss. It is a getter,
// so it is worked out when read, from his state, step, animation frame and timers. Grabs and the protected sequences are left out (no parry answers them).
const o = (runtimeScene.getObjects("Samurai_NPC") || [])[0];
if (o && !o.__strikeClock) {
  o.__strikeClock = true;
  const v = o.getVariables(), n = k => v.get(k).getAsNumber(), s = k => v.get(k).getAsString();
  const t = name => (o.getTimerElapsedTimeInSeconds ? o.getTimerElapsedTimeInSeconds(name) || 0 : 0);
  const frames = (to, dt) => Math.max(0, to - o.getAnimationFrame()) * dt;
  const clock = function () {
    const state = s("AIState"), step = n("SkillStep");
    if (state === "Attacking") { const sub = n("AttackSubState"); return sub === 1 || sub === 2 ? frames(3, 0.08) + n("SwingPause") : sub === 3 ? Math.max(0, n("SwingPause") - t("PauseTimer")) : null; }
    if (state === "FlashOut" && s("DashType") === "strike") return frames(4, 0.04) + 0.12;
    if (state === "PassingStrike" && step === 1) return frames(2, 0.06);
    if (state === "WallSlash" && step === 1) return frames(10, 0.08);
    if (state === "Quickdraw") return step === 1 ? frames(7, 0.08) : step === 2 && n("TripleLeft") > 0 ? Math.max(0, n("TripleGap") - t("TripleTimer")) : null;
    if (state === "MirrorCut" && step === 2) return frames(7, 0.08);
    if ((state === "PetalCast" || state === "MirrorPetal") && step === 1) return frames(n("PetalSpawnFrame"), 0.08);
    if ((state === "TornadoCast" && step === 1) || (state === "MirrorTornado" && step === 2)) return frames(20, 0.08);
    if (state === "Cross" && step === 7 && n("CrossSamDone") === 0) { const left = n(n("CrossUseMirror") === 1 ? "CrossSamAt" : "CrossSoloAt") - t("CrossTimer"); return left >= 0 ? left : null; }
    return null;
  };
  Object.defineProperty(o, "__strikeIn", { configurable: true, get: () => { const x = clock(); return x === null ? -1 : x; } });
}
