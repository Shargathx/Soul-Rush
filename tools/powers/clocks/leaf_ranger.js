// Pistol parry clock, the Leaf Ranger's. tools/powers/build.js puts this text in a script event of his sheet (Leaf_Ranger_Boss), after the decoy script;
// the heading comments stay out of the sheet. It is not run by node, only by the sheet and the tests.
// It hangs on the Leaf_Ranger object: __strikeIn, the seconds until his coming strike (a shot, the stab, the rain, the beam, the grasp, an air arrow), or -1
// (a getter, worked out when read; his perch is left out: no parry answers it), and __parryCut(), what a timed shot does to him that a flinch cannot: his
// air arrow is never loosed and he comes down. Combat_Shared's powers (tools/powers/runtime.js) read both from any boss.
const o = (runtimeScene.getObjects("Leaf_Ranger") || [])[0];
if (o && !o.__strikeClock) {
  o.__strikeClock = true;
  const v = o.getVariables(), n = k => v.get(k).getAsNumber(), s = k => v.get(k).getAsString();
  const frames = (to, dt) => Math.max(0, to - o.getAnimationFrame()) * dt;
  const clock = function () {
    const state = s("AIState"), step = n("Step");
    if (state === "Shot") return step === 10 ? Math.max(0, n("Hold") - n("StateT")) + 0.07 : step !== 0 ? null : n("Hold") > 0 ? frames(7, 0.07) + n("Hold") + 0.07 : frames(8, 0.07);
    if (state === "Stab" && step === 0) return frames(5, 0.06);
    if (state === "Rain") return step === 0 ? frames(9, 0.07) + n("RainDelay") : step === 1 ? Math.max(0, n("RainDelay") - n("StateT")) : null;
    if (state === "Beam" && step === 0) return frames(9, 0.08);
    if (state === "Grasp" && step === 0) return Math.max(0, n("GraspDelay") - n("StateT"));
    if (state === "Air" && step === 1 && s("AirKind") !== "") return frames(6, 0.06);
    return null;
  };
  Object.defineProperty(o, "__strikeIn", { configurable: true, get: () => { const x = clock(); return x === null ? -1 : x; } });
  o.__parryCut = function () {
    if (s("AIState") === "Air" && n("Step") === 1) { v.get("AirKind").setString(""); v.get("Step").setNumber(3); v.get("StateT").setNumber(0); o.setAnimationName("Ranger_jump_down"); }
  };
}
