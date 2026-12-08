// The crows in the graveyard's dead trees (Grave_Crow, laid out by tools/fx/necro_graveyard_install.js). Wave 1 sits there from the
// start; wave 2 stays hidden until the Rekindle turns the arena red (BgMix past 0.5), then the crows fly in one by one (appear) and settle
// (idle), so the trees are half full in phase 1 and full in phase 2. Each starts its idle loop at a different frame.
// tools/fx/necro_ascend_install.js puts this text in a script event in Necromancer_Boss; these heading comments stay out of the sheet.
const necro = runtimeScene.getObjects("Necromancer")[0];
const mix = necro ? necro.getVariables().get("BgMix").getAsNumber() : 0;
const dt = runtimeScene.getElapsedTime() / 1000;
const st = runtimeScene.__crows || (runtimeScene.__crows = { seed: 11 });
const rnd = () => ((st.seed = (st.seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
for (const o of runtimeScene.getObjects("Grave_Crow")) {
  const v = o.getVariables(), face = v.get("Face").getAsString() === "left" ? "left" : "right", wave = v.get("Wave").getAsNumber();
  if (!o.__crow) {
    o.__crow = { s: wave >= 2 ? "away" : "idle", wait: 0 };
    if (o.setScale) o.setScale(3);
    o.setAnimationName("idle_" + face); o.setAnimationFrame(Math.floor(rnd() * 30));
    if (wave >= 2) o.hide(true);
  }
  const k = o.__crow;
  if (k.s === "away" && mix >= 0.5) { k.s = "coming"; k.wait = rnd() * 2.5; }
  if (k.s === "coming") { k.wait -= dt; if (k.wait <= 0) { k.s = "appear"; o.hide(false); o.setAnimationName("appear_" + face); o.setAnimationFrame(0); } }
  if (k.s === "appear" && o.hasAnimationEnded()) { k.s = "idle"; o.setAnimationName("idle_" + face); o.setAnimationFrame(Math.floor(rnd() * 30)); }
}
