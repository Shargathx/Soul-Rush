// Winded: after a string of spells the Necromancer has to catch his breath. tools/fx/necro_ascend_install.js puts this text in a script
// event in the Necromancer_Boss sheet; these heading comments stay out of the sheet.
//   Every spell he finishes (bolt, fan, rain, eruption, skulls, nova, back to Neutral) counts one; at WindedEveryP1 (phase 2: WindedEveryP2)
//   he is winded the next time he is in Neutral, and always right after the Ascend. Winded (AIState "Winded") he stops for WindedTimeP1
//   (P2) seconds, hunched over his staff (Hurt, held), casting nothing; his posture does not recover, and every sword hit adds
//   WindedPostureBonus on top of the usual: the window to break his posture and get the red deathblow orb over his head.
//   Numpad / (behind the DEBUG_KEYS gate) winds him now, from Neutral.
const necros = runtimeScene.getObjects("Necromancer");
if (!necros.length) return;
const o = necros[0], v = o.getVariables(), V = n => v.get(n), num = n => V(n).getAsNumber();
const dt = runtimeScene.getElapsedTime() / 1000, p2 = num("Phase") >= 2, state = V("AIState").getAsString();
const st = o.__wind || (o.__wind = { count: 0, prev: state, t: 0, key: false, due: false });
const SPELLS = ["Bolt", "Fan", "Rain", "Erupt", "Skulls", "Nova"];
if (st.prev !== state && state === "Neutral") { if (SPELLS.indexOf(st.prev) >= 0) st.count++; if (st.prev === "Ascend") st.due = true; }
let keyDown = false;
try { keyDown = gdjs.evtTools.input.isKeyPressed(runtimeScene, "NumpadDivide"); } catch (e) { keyDown = false; }
const pressed = keyDown && !st.key; st.key = keyDown;
if (state === "Neutral" && (st.due || pressed || st.count >= num(p2 ? "WindedEveryP2" : "WindedEveryP1"))) {
  st.count = 0; st.due = false; st.t = 0;
  V("AIState").setString("Winded"); V("Step").setNumber(0); V("StateT").setNumber(0); V("Code").setString("");
  o.setAnimationName("Hurt"); o.setAnimationFrame(2); if (o.pauseAnimation) o.pauseAnimation();
  try { runtimeScene.getGame().getSoundManager().playSound("assets/Sfx/necro/necro_charge.wav", false, 45, 0.55); } catch (e) { /* no sound */ }
}
if (V("AIState").getAsString() === "Winded") {
  st.t += dt;
  if (o.resetTimer) o.resetTimer("PostureRegenTimer");                                            // no recovery while winded
  if (V("JustHitByPlayer").getAsBoolean() && !V("IsPostureBroken").getAsBoolean()) V("Posture").setNumber(num("Posture") + num("WindedPostureBonus"));
  o.setAnimationName("Hurt"); o.setAnimationFrame(st.t % 1.2 < 0.6 ? 2 : 3); if (o.pauseAnimation) o.pauseAnimation();   // heaving breaths
  if (st.t >= num(p2 ? "WindedTimeP2" : "WindedTimeP1")) {
    V("AIState").setString("Neutral"); V("Step").setNumber(0); V("StateT").setNumber(0);
    if (o.resumeAnimation) o.resumeAnimation(); o.setAnimationName("Idle");
    if (o.resetTimer) o.resetTimer("ActionTimer");
  }
} else if (st.prev === "Winded" && o.resumeAnimation) o.resumeAnimation();                         // a posture break (or anything else) ended it
st.prev = V("AIState").getAsString();
