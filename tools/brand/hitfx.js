// The hit effects of a shadow's (or a spirit's) cut, shared by tools/brand/build.js and tools/kindred/build.js.
const L = require("../bosses/lib.js");
// The hit effects of a shadow's cut: the player's own hit sound (one of hit_1 to hit_5 at volume 85) and blood (one of the 9 splashes, flying away from the
// shadow), copied from the events of the player's hit in this sheet so they stay the same as his. srcX is where the shadow stood.
function hitEffects(cs, srcX) {
  const hit = (function find(list) { for (const e of list) { if (e.type === "BuiltinCommonInstructions::Standard" && JSON.stringify(e.conditions).includes("Player_Hitbox") && JSON.stringify(e.conditions).includes("HasHitThisSwing") && JSON.stringify(e.actions).includes("JustHitByPlayer")) return e; if (e.events) { const r = find(e.events); if (r) return r; } } return null; })(cs.events);
  if (!hit) throw new Error("the player's hit event is not in Combat_Shared");
  const mine = list => list.filter(e => e.type === "BuiltinCommonInstructions::Standard");
  const roll = mine(hit.events).find(e => JSON.stringify(e.actions).includes("RandomInRange(0, 8)"));
  const bloods = mine(hit.events).filter(e => JSON.stringify(e.actions).includes('"BloodSprite"') && JSON.stringify(e.conditions).includes("Player.CenterX()"));
  if (!roll || bloods.length !== 2) throw new Error("the player's blood events were not found (roll " + !!roll + ", splashes " + bloods.length + ")");
  const copy = e => JSON.parse(JSON.stringify(e).split("Player.CenterX()").join(srcX));
  const sounds = [1, 2, 3, 4, 5].map(n => L.standard([L.cond("NumberObjectVariable", ["Player", "HitSoundRoll", "=", String(n)])], [L.act("PlaySound", ["", "assets/Sfx/hits/hit_" + n + ".mp3", "", "85", ""])], []));
  return [L.comment("Hit effects: the player's own hit sound and blood, from the shadow's side (the blood flies away from it)."),
    L.standard([], [L.act("SetNumberObjectVariable", ["Player", "HitSoundRoll", "=", "RandomInRange(1, 5)"])], []), copy(roll), ...bloods.map(copy), ...sounds];
}
module.exports = { hitEffects };
