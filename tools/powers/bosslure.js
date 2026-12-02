// Decoy for the event-sheet bosses (the Fire Knight, the Samurai, the Gunslinger). tools/powers/build.js puts this text in a script event at the TOP of the
// boss's sheet, after a line it writes first: `const LURE = {...};` (the boss's object, its state variable, the states in which it cannot be fooled, and
// its melee hitbox object). The heading comments stay out of the sheet. It is not run by node, only by the sheet and the tests. The Leaf Ranger has her own
// older copy (rangerlure.js); the Cat and the Bladekeeper do it in tools/bosses/kit.js.
// It writes Player.SeenX and Player.SeenY: WHERE THE BOSS BELIEVES THE PLAYER IS, the Decoy while the boss is fooled by one, else the player. The boss's
// AIMING events (facing, chasing, the spot a dash or a cut goes to) read them; what really touches the player (a grab, blood on him, what a hit leaves on him,
// the ultimate) keeps reading the player himself (tools/powers/build.js: which is which).
// A new decoy lures a boss that is fighting (not in LURE.unlurable). A MELEE strike on it (a hitbox of the boss with IsMelee that has not hit yet) confuses the
// boss at once: the decoy puffs away (tools/powers/runtime.js sees it marked hit and makes the boss flinch under a "?", through Petal step's event PetalFire) and the boss
// aims at the player again. Projectiles, and bosses with no melee at all, do nothing to it: it stands on until its time is up.
const players = runtimeScene.getObjects("Player"), bosses = runtimeScene.getObjects(LURE.boss);
if (!players.length) return;
const player = players[0], seenX = player.getVariables().get("SeenX"), seenY = player.getVariables().get("SeenY");
const realX = player.getCenterXInScene(), realY = player.getCenterYInScene();
if (!bosses.length) { seenX.setNumber(realX); seenY.setNumber(realY); return; }
const boss = bosses[0];
const st = runtimeScene.__bossLure || (runtimeScene.__bossLure = { known: null, lure: null });
const bv = boss.getVariables(), state = LURE.state && bv.has(LURE.state) ? bv.get(LURE.state).getAsString() : "";
// Not fooled in a state of LURE.unlurable, nor while one of his flags (LURE.flags: paused, posture broken, untouchable) is set.
const lurable = () => LURE.unlurable.indexOf(state) < 0 && !LURE.flags.some(f => bv.has(f) && bv.get(f).getAsBoolean());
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
if (st.lure && !st.lure.hit && LURE.hitbox) {
  // Does a melee strike of his reach the afterimage? Its body: 22 px to each side, 100 px up from the player's feet.
  const x = st.lure.x, feet = player.getY() + 80 * player.getScaleX();
  for (const o of runtimeScene.getObjects(LURE.hitbox)) {
    const v = o.getVariables(), q = box(o);
    if (v.get("IsMelee").getAsBoolean() && !v.get("HasHit").getAsBoolean() && q.l < x + 22 && q.r > x - 22 && q.t < feet && q.b > feet - 100) st.lure.hit = true;
  }
}
if (st.lure && (st.lure.hit || st.lure.left <= 0)) st.lure = null;
seenX.setNumber(st.lure ? st.lure.x : realX);
seenY.setNumber(st.lure && st.lure.cy !== undefined ? st.lure.cy : realY);
