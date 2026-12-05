// Pistol parry clock, the Gunslinger's. tools/powers/build.js puts this text in a script event of his scene (Gunslinger), after the decoy script;
// the heading comments stay out of the scene. It is not run by node, only by the scene and the tests.
// It hangs on the Gunslinger_NPC object: __strikeIn, the seconds until his coming shot (the stun sniper, the next shot of a fan, a pistol, shotgun or
// sniper shot), or -1 (a getter, worked out when read), and __parryCut(), what a timed shot does to him: he has no flinch, so the shot he was lining up is
// lost (the stun sniper's shot, the rest of a fan, or his wind-up starts over). Combat_Shared's powers (tools/powers/runtime.js) read both from any boss.
const o = (runtimeScene.getObjects("Gunslinger_NPC") || [])[0];
if (o && !o.__strikeClock) {
  o.__strikeClock = true;
  const v = o.getVariables(), n = k => v.get(k).getAsNumber(), b = k => v.get(k).getAsBoolean();
  const t = name => (o.getTimerElapsedTimeInSeconds ? o.getTimerElapsedTimeInSeconds(name) || 0 : 0);
  const clock = function () {
    if (b("AIPaused") || b("IsPostureBroken") || b("IsDashing")) return null;
    if (b("StunSniperActive")) return b("StunSniperShotDone") ? null : Math.max(0, 2.32 - t("StunSniperAttackTimer"));
    if (n("FanShotsLeft") > 0) return Math.max(0, n("FanNextGap") - t("FanTimer"));
    const anim = o.getAnimationName ? o.getAnimationName() : "";
    if (["attack_pistol", "attack_shotgun", "attack_sniper"].indexOf(anim) < 0 || b("HasFired")) return null;
    return Math.max(0, n("WeaponFireTime") - n("WeaponAnimTime")) / Math.max(0.1, n("GunAnimSpeedNow"));
  };
  Object.defineProperty(o, "__strikeIn", { configurable: true, get: () => { const x = clock(); return x === null ? -1 : x; } });
  o.__parryCut = function () {
    if (b("StunSniperActive")) v.get("StunSniperShotDone").setBoolean(true);
    else if (n("FanShotsLeft") > 0) { v.get("FanShotsLeft").setNumber(0); v.get("HasFired").setBoolean(true); }
    else { v.get("WeaponAnimTime").setNumber(0); v.get("HasFired").setBoolean(false); if (o.setAnimationFrame) o.setAnimationFrame(0); }   // he starts his wind-up over
  };
}
