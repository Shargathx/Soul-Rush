// Decoy and the Necromancer (like tools/powers/rangerlure.js for the Leaf Ranger). tools/fx/necro_decoy.js puts this text in a script event at the TOP
// of the Necromancer_Boss sheet, so it runs before his events read it; these heading comments stay out of the sheet. It is not run by node.
// It writes Player.SeenX, WHERE THE NECROMANCER BELIEVES THE PLAYER IS: the Decoy while he is fooled by one, else the player. His aiming reads SeenX
// (facing, drifting, the bolts and the fan, the rain's and the eruption's sigils, which side he blinks to, and where his skeletons walk and cut);
// what really touches the player (every hit, and the nova's crowding check) reads the player himself.
// A new decoy lures him while he is fighting. A MELEE strike on it (a skeleton's cut, or the nova: Necro_Hitbox with IsMelee) confuses him: it puffs
// away (tools/powers/runtime.js, which also shows the "?"), he aims at the player again, and he loses his train of thought: his next spell waits a
// full ActionDelay from then. His bolts, rain, pillars and skulls pass through it and it stands on.
const UNLURABLE = ["Intro", "Dead", "Idle", "Stunned", "Stagger", "Rekindle"];
const players = runtimeScene.getObjects("Player"), necros = runtimeScene.getObjects("Necromancer");
if (!players.length) return;
const player = players[0], seen = player.getVariables().get("SeenX");
if (!necros.length) { seen.setNumber(player.getCenterXInScene()); return; }
const necro = necros[0], state = necro.getVariables().get("AIState");
const st = runtimeScene.__necroLure || (runtimeScene.__necroLure = { known: null, lure: null });
const lurable = () => UNLURABLE.indexOf(state.getAsString()) < 0;
const d = runtimeScene.__decoy;
if (d && d !== st.known) { st.known = d; if (!d.hit && d.left > 0 && lurable()) st.lure = d; }
if (!lurable()) st.lure = null;
// The box of an object: its collision mask, or failing that its frame.
const box = function (o) {
  let l = Infinity, r = -Infinity, t = Infinity, b = -Infinity;
  for (const h of (o.getHitBoxes ? o.getHitBoxes() : [])) for (const v of h.vertices) { l = Math.min(l, v[0]); r = Math.max(r, v[0]); t = Math.min(t, v[1]); b = Math.max(b, v[1]); }
  if (l === Infinity) { l = o.getAABBLeft(); t = o.getAABBTop(); r = o.getAABBRight(); b = o.getAABBBottom(); }
  return { l: l, r: r, t: t, b: b };
};
if (st.lure && !st.lure.hit) {
  // Does a melee box of his reach the afterimage? Its body: 22 px to each side, 100 px up from the player's feet.
  const x = st.lure.x, feet = player.getAABBBottom();
  for (const o of runtimeScene.getObjects("Necro_Hitbox")) {
    const v = o.getVariables(), q = box(o);
    if (v.get("IsMelee").getAsBoolean() && !v.get("HasHit").getAsBoolean() && q.l < x + 22 && q.r > x - 22 && q.t < feet && q.b > feet - 100) {
      st.lure.hit = true;
      if (necro.resetTimer) necro.resetTimer("ActionTimer");                 // Confused: his next spell waits a full ActionDelay.
    }
  }
}
if (st.lure && (st.lure.hit || st.lure.left <= 0)) st.lure = null;
seen.setNumber(st.lure ? st.lure.x : player.getCenterXInScene());
