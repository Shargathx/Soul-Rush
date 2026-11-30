// Decoy and the Leaf Ranger (the kit bosses have this in tools/bosses/kit.js). tools/powers/build.js puts this text in a script event at the TOP of
// the Leaf_Ranger_Boss sheet, so it runs before his events read it; the heading comments stay out of the sheet. It is not run by node.
// It writes Player.SeenX, WHERE THE RANGER BELIEVES THE PLAYER IS: the Decoy while he is fooled by one, else the player. His aiming events (facing,
// ranges, the rain, the beam and perch shots, the Bramble Grasp, the air arrows, slides and leaps) read SeenX; what really touches the player (hits,
// roots, the snare, the thorn wall's vines, the swing he may dodge) reads the player himself (build.js: which is which).
// A new decoy lures him while he is fighting. Struck by something of his, it puffs away (runtime.js) but he believes in the spot until he is back in
// Neutral (FOOLED_MOST s at most); then he stands open for FOOLED_REST s, in the state "Fooled", which none of his events act in. He is not stunned:
// anything that takes him out of that state (a posture break, a stagger, the thorn wall) takes over at once.
const UNLURABLE = ["Inactive", "InactiveNow", "Intro", "Dead", "Idle", "Stunned", "PerchStun", "PerchFall", "Rally", "Overgrowth", "OverOpen"];
const FOOLED_MOST = 1.5, FOOLED_REST = 0.9;
const players = runtimeScene.getObjects("Player"), rangers = runtimeScene.getObjects("Leaf_Ranger");
if (!players.length) return;
const player = players[0], seen = player.getVariables().get("SeenX");
if (!rangers.length) { seen.setNumber(player.getCenterXInScene()); return; }
const ranger = rangers[0], state = ranger.getVariables().get("AIState"), dt = Math.min(0.05, runtimeScene.getElapsedTime() / 1000);
const st = runtimeScene.__rangerLure || (runtimeScene.__rangerLure = { known: null, lure: null, owed: false, rest: 0 });
const lurable = () => UNLURABLE.indexOf(state.getAsString()) < 0;
const d = runtimeScene.__decoy;
if (d && d !== st.known) { st.known = d; if (!d.hit && d.left > 0 && lurable()) { st.lure = { d: d, after: 0 }; st.owed = false; } }
if (!lurable()) { st.lure = null; st.owed = false; st.rest = 0; }
// The box of an object: its collision mask, or failing that its frame.
const box = function (o) {
  let l = Infinity, r = -Infinity, t = Infinity, b = -Infinity;
  for (const h of (o.getHitBoxes ? o.getHitBoxes() : [])) for (const v of h.vertices) { l = Math.min(l, v[0]); r = Math.max(r, v[0]); t = Math.min(t, v[1]); b = Math.max(b, v[1]); }
  if (l === Infinity) { l = o.getX(); t = o.getY(); r = l + o.getWidth(); b = t + o.getHeight(); }
  return { l: l, r: r, t: t, b: b };
};
if (st.lure && !st.lure.d.hit) {
  // Does anything of his reach the afterimage? Its body: 22 px to each side, 100 px up from the player's feet.
  const x = st.lure.d.x, feet = player.getY() + 80 * player.getScaleX();
  const near = o => { const q = box(o); return q.l < x + 22 && q.r > x - 22 && q.t < feet && q.b > feet - 100; };
  for (const name of ["Ranger_Hitbox", "Ranger_Arrow", "Ranger_Diag"]) for (const o of runtimeScene.getObjects(name)) {
    const v = o.getVariables ? o.getVariables() : null;
    if (!st.lure.d.hit && !(v && v.has && v.has("HasHit") && v.get("HasHit").getAsBoolean()) && near(o)) st.lure.d.hit = true;
  }
  for (const o of runtimeScene.getObjects("Ranger_Bramble")) if (!st.lure.d.hit && o.getAnimationFrame() >= 3 && near(o)) st.lure.d.hit = true;   // (the roots catch while they rise)
}
if (st.lure) {
  if (st.lure.d.hit) { st.owed = true; st.lure.after += dt; if (st.lure.after >= FOOLED_MOST) st.lure = null; }
  else if (st.lure.d.left <= 0) st.lure = null;
}
// The opening after a wasted attack.
if (st.rest > 0) {
  st.rest -= dt;
  if (state.getAsString() !== "Fooled") st.rest = 0;                  // Something else has taken over.
  else if (st.rest <= 0) state.setString("Neutral");
} else if (st.owed && state.getAsString() === "Neutral") {
  st.owed = false; st.lure = null; st.rest = FOOLED_REST;
  state.setString("Fooled");
  ranger.setAnimationName("Ranger_idle"); if (ranger.playAnimation) ranger.playAnimation();
}
seen.setNumber(st.lure ? st.lure.d.x : player.getCenterXInScene());
