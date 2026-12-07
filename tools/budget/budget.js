// Brand budget (docs/design-brand-mercy.md, phase 2). Runs once, on the first frame of a fight, after the scene start event has set
// Player.BaseMaxHealth. It applies what the player has permanently earned, from the globals the hub fills in (BrandCount, BossCount,
// BonusLives): each brand costs BrandBudget / N of the base max HP (BrandFraction), never below the HP floor (HpFloorPercent), and the Cat's
// mercy adds a life. The curse stacks are the fight's own (events in this sheet: Player loses a life, Curse removal) and work on top of it.
// The tutorial is practice: no brands, no bonus lives. With no hub counts (a scene opened straight from the editor) nothing changes.
// It also sets BrandStep, the brand a kill in THIS fight gives at once: the deathblow that takes a boss's last life sets Player.BrandDue to
// it, and the curse removal event adds it to BrandFraction in the same frame it refills HP, so the HP bar shrinks right away. A fight of a
// hub gate gives one (the hub counts it as a brand too, on the way back), and so does the tutorial, as practice that is not saved.
const EXEMPT = ["Tutorial_Level"];
const BRAND_SCENES = []; // The hub's boss gates (written in by tools/budget/build.js from tools/hub/hub.js).
const players = runtimeScene.getObjects("Player");
if (players.length && !runtimeScene.__brandBudget) {
  runtimeScene.__brandBudget = true;
  const g = runtimeScene.getGame().getVariables(), pv = players[0].getVariables();
  const gn = k => g.get(k).getAsNumber(), pn = k => pv.get(k).getAsNumber();
  const name = runtimeScene.getName();
  // N for the kill: the hub's count, or the gate list's when the scene was opened straight from the editor.
  const killN = gn("BossCount") > 0 ? gn("BossCount") : Math.max(1, BRAND_SCENES.length);
  pv.get("BrandStep").setNumber(BRAND_SCENES.includes(name) || EXEMPT.includes(name) ? Math.round(pn("BrandBudget") / 100 / killN * 10000) / 10000 : 0);
  if (!EXEMPT.includes(name)) {
    const n = Math.max(1, gn("BossCount"));
    const fraction = Math.round(pn("BrandBudget") / 100 * gn("BrandCount") / n * 10000) / 10000;   // Rounded so the floor check below has no float noise.
    const base = pn("BaseMaxHealth"), floor = base * pn("HpFloorPercent") / 100;
    const max = Math.max(floor, Math.round(base * (1 - fraction)));
    pv.get("BrandFraction").setNumber(fraction);
    pv.get("MaxHealth").setNumber(max);
    pv.get("Health").setNumber(max);
    pv.get("Lives").setNumber(pn("Lives") + gn("BonusLives"));
  }
}
