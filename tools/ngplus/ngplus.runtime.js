// New Game+ (2026-12-11). Installed once for the whole game into Combat_Shared by tools/ngplus/build.js, which puts the list of ids to carry over in front as KEEP.
// gdjs.__soulRushNewGamePlus(game) starts a new run on the same save, called by the Shade's ending (New Game+), and by the hub's keeper and bench (once the Shade is beaten).
// The new run starts with: no gates woken, no boss beaten (so no brands, mercies, passives or HP lost to brands), the same mode (tailored or free), and the
// ACTIVE POWERS AND DODGES the player owns now (progress.kept, added to what the new run earns; the hub reads it). The Shade call, its capstones and the Metal coat
// uses start over. progress.ngPlus counts the runs. Then the caller loads the hub again (it reads the new save).
if (!gdjs.__soulRushNewGamePlus) {
  gdjs.__soulRushNewGamePlus = function (game) {
    const KEY = "SoulRush.progress";
    let old = {};
    try { old = JSON.parse(localStorage.getItem(KEY) || "null") || {}; } catch (e) { old = {}; }
    const g = game.getVariables();
    const kept = (old.kept || []).slice();
    for (const id of String(g.get("PowersOwned").getAsString()).split(",")) if (KEEP.indexOf(id) >= 0 && kept.indexOf(id) < 0) kept.push(id);
    const next = { awakened: {}, beaten: {}, mode: old.mode === "tailored" ? "tailored" : "free", ngPlus: (old.ngPlus || 0) + 1, kept: kept, loadout: old.loadout || null };
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch (e) { /* no storage: this run only */ }
    const bb = g.get("BossesBeaten");
    for (const scene of Object.keys(bb.getAllChildren())) bb.removeChild(scene);
    g.get("JustBeaten").setString("");
    gdjs.__soulRushCountOverride = {};
    return next;
  };
}
