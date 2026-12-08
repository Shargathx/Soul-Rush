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
