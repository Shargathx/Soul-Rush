// Pistol parry and the Necromancer. tools/fx/necro_strike_install.js puts this text in a script event near the top of the Necromancer_Boss sheet (after
// the Decoy's lure); these heading comments stay out of the sheet. It is not run by node.
// 1. The clock: Necromancer.__strikeIn says how many seconds until his spell lets go (the frame where a bolt, the fan, the skulls, the rain's or the
//    eruption's sigils or the nova leave him), else -1. tools/powers/runtime.js reads it for Pistol parry (a shot within PistolWindow before it is timed),
//    as it does for the Cat and the Bladekeeper. In phase 2 his bolt has a second release: the clock counts to that one after the first has gone.
// 2. The cut: a TIMED shot (Player.PistolParried) stops a spell that has not let go yet, even the ones a flinch cannot stop (rain, eruption, nova,
//    skulls): he staggers as from a flinch. The shot's posture is Combat_Shared's (tools/powers/build.js).
const RELEASE = __RELEASE__;   // state -> [animation, release frame(s)], from his own events; filled in by the installer.
const TBF = __TBF__;           // animation -> seconds per frame, from layouts/boss_necromancer.json.
const necros = runtimeScene.getObjects("Necromancer");
if (!necros.length) return;
const o = necros[0], v = o.getVariables(), state = v.get("AIState").getAsString(), spawned = v.get("SpawnN").getAsNumber();
const r = RELEASE[state];
let at = -1;
if (r) {
  const frames = r[1].filter(f => v.get("Phase").getAsNumber() >= 2 || f === r[1][0]);
  const next = frames[spawned];
  if (next !== undefined) {
    const scale = o.getAnimationSpeedScale ? o.getAnimationSpeedScale() || 1 : 1;
    at = Math.max(0, next - o.getAnimationFrame()) * (TBF[r[0]] || 0.08) / scale;
  }
}
o.__strikeIn = at;
const players = runtimeScene.getObjects("Player");
if (!players.length) return;
const word = players[0].getVariables().get("PistolParried");
if (word.getAsNumber() !== 1) return;
word.setNumber(0);
if (at < 0) return;
v.get("AIState").setString("Stagger"); v.get("Step").setNumber(0); v.get("StateT").setNumber(0);
o.setAnimationName("Hurt"); if (o.setAnimationFrame) o.setAnimationFrame(0); if (o.playAnimation) o.playAnimation();
o.__strikeIn = -1;
