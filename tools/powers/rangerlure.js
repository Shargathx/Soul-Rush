// Decoy and the Leaf Ranger (the kit bosses have this in tools/bosses/kit.js). tools/powers/build.js puts this text in a script event at the TOP of
// the Leaf_Ranger_Boss sheet, so it runs before his events read it; the heading comments stay out of the sheet. It is not run by node.
// It writes Player.SeenX, WHERE THE RANGER BELIEVES THE PLAYER IS: the Decoy while he is fooled by one, else the player. His aiming events (facing,
// ranges, the rain, the beam and perch shots, the Bramble Grasp, the air arrows, slides and leaps) read SeenX; what really touches the player (hits,
// roots, the snare, the thorn wall's vines, the swing he may dodge) reads the player himself (build.js: which is which).
// A new decoy lures him while he is fighting. His arrow STAB (his one melee hitbox, IsMelee) striking it confuses him at once: it puffs away and he
// aims at the player again; runtime.js sees it marked hit and has him flinch under a "?" (Player.PetalFire). His arrows, rain, beams and bramble
// pass through it and it stands on.
const UNLURABLE = ["Inactive", "InactiveNow", "Intro", "Dead", "Idle", "Stunned", "PerchStun", "PerchFall", "Rally", "Overgrowth", "OverOpen", "Illusion", "LaserHit"];
const players = runtimeScene.getObjects("Player"), rangers = runtimeScene.getObjects("Leaf_Ranger");
if (!players.length) return;
const player = players[0], seen = player.getVariables().get("SeenX");
if (!rangers.length) { seen.setNumber(player.getCenterXInScene()); return; }
const ranger = rangers[0], state = ranger.getVariables().get("AIState");
const st = runtimeScene.__rangerLure || (runtimeScene.__rangerLure = { known: null, lure: null });
const lurable = () => UNLURABLE.indexOf(state.getAsString()) < 0;
const d = runtimeScene.__decoy;
if (d && d !== st.known) { st.known = d; if (!d.hit && d.left > 0 && lurable()) st.lure = d; }
if (!lurable()) st.lure = null;
// The box of an object: its collision mask, or failing that its frame.
const box = function (o) {
  let l = Infinity, r = -Infinity, t = Infinity, b = -Infinity;
  for (const h of (o.getHitBoxes ? o.getHitBoxes() : [])) for (const v of h.vertices) { l = Math.min(l, v[0]); r = Math.max(r, v[0]); t = Math.min(t, v[1]); b = Math.max(b, v[1]); }
  if (l === Infinity) { l = o.getX(); t = o.getY(); r = l + o.getWidth(); b = t + o.getHeight(); }
  return { l: l, r: r, t: t, b: b };
};
if (st.lure && !st.lure.hit) {
  // Does his stab reach the afterimage? Its body: 22 px to each side, 100 px up from the player's feet.
  const x = st.lure.x, feet = player.getY() + 80 * player.getScaleX();
  for (const o of runtimeScene.getObjects("Ranger_Hitbox")) {
    const v = o.getVariables(), q = box(o);
    if (v.get("IsMelee").getAsBoolean() && !v.get("HasHit").getAsBoolean() && q.l < x + 22 && q.r > x - 22 && q.t < feet && q.b > feet - 100) st.lure.hit = true;
  }
}
if (st.lure && (st.lure.hit || st.lure.left <= 0)) st.lure = null;
seen.setNumber(st.lure ? st.lure.x : player.getCenterXInScene());
