// Composure (docs/design-brand-mercy.md, phase 5): the mercy tree's passives, which work only while the player is at HIGH HP (more than
// ComposureBand of max HP, so one small mistake does not turn them off). Runs every frame, early in Combat_Shared, and works out the values the
// other events read, the way Desperation does with DeflectWindowNow:
//   Poise        (mercy 1): StaminaRegenNow = the regen rate plus PoiseBonus (the stamina regen event reads it).
//   Respite      (mercy 2): a new perfect deflect refunds RespiteStamina stamina (reads PerfectCount with its own seen number).
//   Steady hand  (mercy 3): PerfectFractionNow = the perfect window plus SteadyHandBonus (the perfect deflect events read it).
//   Grace        (mercy 5): PostureTakenNow = 1 minus GraceBonus (the two places where the player's posture goes up read it: a hit in Combat_Shared and the
//                Gunslinger's bullet), so hits cost less of his own posture.
// Halo (the Mercy tree's tier VI, taken at the altar at 6 spared): the band drops to HaloBand (half of max HP), so the passives above work most of
// the time. The hub writes the choice into the global MercyCapstone ("halo", or empty).
// The buff: while composure is on, a lotus (Composure_Icon, tools/fx/ui_icons.js) shows on the fight HUD after the curse flames and Desperation,
// under a gold ring with Halo, and pulses once as it comes on.
// MercyCount is a global the hub fills in. The tutorial is practice: no passives. Light step (4) is in tools/powers/dodge.js.
const EXEMPT = ["Tutorial_Level"];
const players = runtimeScene.getObjects("Player");
if (players.length) {
  const pv = players[0].getVariables(), g = runtimeScene.getGame().getVariables();
  const pn = k => pv.get(k).getAsNumber();
  const mercy = EXEMPT.includes(runtimeScene.getName()) ? 0 : g.get("MercyCount").getAsNumber();
  const max = pn("MaxHealth"), halo = mercy >= 6 && g.has("MercyCapstone") && g.get("MercyCapstone").getAsString() === "halo";
  const band = halo ? pn("HaloBand") : pn("ComposureBand");
  const on = mercy > 0 && max > 0 && pn("Health") / max > band && !pv.get("IsDead").getAsBoolean();
  pv.get("ComposureOn").setNumber(on ? 1 : 0);
  pv.get("StaminaRegenNow").setNumber(pn("StaminaRegenRate") * (on && mercy >= 1 ? 1 + pn("PoiseBonus") : 1));
  pv.get("PerfectFractionNow").setNumber(pn("PerfectFraction") + (on && mercy >= 3 ? pn("SteadyHandBonus") : 0));
  pv.get("PostureTakenNow").setNumber(on && mercy >= 5 ? 1 - pn("GraceBonus") : 1);
  // The buff icon on the fight HUD (only in scenes with the fight UI): made the first time composure comes on, then shown and hidden.
  if (runtimeScene.__fightUI && runtimeScene.hasLayer && runtimeScene.hasLayer("UI")) {
    const one = n => { const a = runtimeScene.getObjects(n); return a && a.length ? a[0] : null; };
    const ui = runtimeScene.__composureIcon || (runtimeScene.__composureIcon = { was: false, pulse: 0 });
    let icon = one("Composure_Icon");
    if (on && !icon && runtimeScene.createObject) { icon = runtimeScene.createObject("Composure_Icon"); if (icon) icon.setLayer("UI"); }
    if (icon) {
      const dt = runtimeScene.getElapsedTime ? Math.min(0.05, runtimeScene.getElapsedTime() / 1000) : 1 / 60;
      if (on && !ui.was) ui.pulse = 1;
      ui.was = on; ui.pulse = Math.max(0, ui.pulse - dt * 3);
      const ci = one("Curse_Icon"), di = one("Desperation_Icon");
      const x0 = (ci && !ci.isHidden() ? ci.getX() + ci.getWidth() + 5 : 268) + (di && !di.isHidden() ? 58 : 0), y0 = ci ? ci.getY() : 57;
      const BASE = 0.85, sc = BASE * (1 + 0.35 * ui.pulse);       // the size of the Desperation icon, pulsing around it
      icon.hide(!on);
      if (icon.getAnimationName() !== (halo ? "Halo" : "")) icon.setAnimationName(halo ? "Halo" : "");
      icon.setScale(sc); icon.setX(x0 - (sc - BASE) * 18); icon.setY(y0 - (sc - BASE) * 16);
    }
  }
  const count = pn("PerfectCount");
  const st = runtimeScene.__composure || (runtimeScene.__composure = { seen: count });
  if (count < st.seen) st.seen = count;                                   // The count was reset (a new fight).
  if (count > st.seen) {
    st.seen = count;
    if (on && mercy >= 2) {
      pv.get("Stamina").setNumber(Math.min(pn("MaxStamina"), pn("Stamina") + pn("RespiteStamina")));
      pv.get("DashCharges").setNumber(Math.min(pn("DashChargesMax"), pn("DashCharges") + 1));   // And a dash charge back (only matters with the Flash step).
    }
  }
}
