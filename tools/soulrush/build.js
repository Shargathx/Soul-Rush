// Soul Rush, the Brand tree's tier VI (docs/design-brand-mercy.md, "rush through"). Close GDevelop first.
// Usage: node tools/soulrush/build.js (after tools/composure/build.js and tools/brand/build.js), then node tools/hub/build.js (the hub writes the
// global BrandCapstone). Safe to run again; it only adds and replaces its own parts. It
//   1. declares the Player's variables and the global BrandCapstone;
//   2. puts the script (soulrush.js) and its events into Combat_Shared after the Composure script;
//   3. makes the deflect event in Player_Movement ask for SoulShards = 0 (no deflecting while he holds a shard).
const fs = require("fs");
const path = require("path");
const L = require("../bosses/lib.js");
const { hitEffects } = require("../brand/hitfx.js");

const P = "Player.Variable";

// 1. The variables.
const project = L.readJson("Soul Rush.json");
const player = project.objects.find(o => o.name === "Player");
for (const v of L.variables({ SoulShards: 0, SoulShardsNeed: 3, SoulDodgeTouch: 0, SoulRushRange: 450, SoulRushGap: 90, SoulRushMult: 4, RushStrike: 0, RushSrcX: 0 }))
  if (!player.variables.some(x => x.name === v.name)) player.variables.push(v);
L.writeJson("Soul Rush.json", project);

// 2. The script and its events.
const cs = L.readJson("externalEvents/combat_shared.json");
const flag = (name, v) => L.cond("NumberObjectVariable", ["Player", name, "=", String(v)]);
const bool = (obj, name, v) => L.cond("BooleanObjectVariable", [obj, name, v ? "True" : "False", ""]);
L.removeBlocks(cs.events, "Soul Rush");
L.insertAfter(cs.events, "Composure:", [
  L.comment("Soul Rush (the Brand tree's tier VI): with 6 slain and Soul Rush taken at the altar, a dodge timed like a perfect deflect, the attack meeting him within the first moment of it (a perfect dodge), rips a soul shard out of the boss, and a perfect Wraith dash costs no HP. While he holds a shard he cannot deflect. With SoulShardsNeed shards his next swing is a rush strike through the boss. The script (tools/soulrush/soulrush.js) keeps the shards and moves him; the events below see the touch and do the strike. Not in the tutorial or the hub."),
  L.jsEvent(fs.readFileSync(path.join(__dirname, "soulrush.js"), "utf8")),
  L.comment("Soul Rush, the perfect dodge: an enemy attack that has not hit yet touches the player while a dodge's i-frames are on, within the perfect deflect's window of the dodge's start (RollTimer up to DeflectWindow times PerfectFractionNow, the same timing as a perfect deflect), not in a deathblow or dead. The script counts it once per dodge."),
  L.standard([L.cond("CollisionNP", ["EnemyHitbox", "Player", "", "", ""]), bool("Player", "Iframe", true), bool("Player", "RespawnIframe", false), bool("EnemyHitbox", "HasHit", false),
    bool("Player", "IsDeathblow", false), bool("Player", "IsDead", false),
    L.cond("CompareObjectTimer", ["Player", "\"RollTimer\"", "<=", `${P}(DeflectWindow) * ${P}(PerfectFractionNow)`])], [L.act("SetNumberObjectVariable", ["Player", "SoulDodgeTouch", "=", "1"])], []),
  L.comment("Soul Rush, the rush strike lands: SoulRushMult times AttackDamage of health, never posture, and not while the enemy is invulnerable. A hit's hit-stop and shake, and the player's hit sound and blood from where he started."),
  L.standard([flag("RushStrike", 1), bool("Enemy", "Invulnerable", false)], [
    L.act("SetNumberObjectVariable", ["Enemy", "Health", "-", `${P}(AttackDamage) * ${P}(SoulRushMult)`]),
    L.act("SetNumberObjectVariable", ["Player", "HitStopLeft", "=", `max(${P}(HitStopLeft), ${P}(HitStopHit))`]),
    L.act("SetNumberObjectVariable", ["Player", "ShakeLeft", "=", `${P}(ShakeTime)`]),
    L.act("SetNumberObjectVariable", ["Player", "ShakeStrength", "=", `max(${P}(ShakeStrength), ${P}(ShakeHit))`])], hitEffects(cs, `${P}(RushSrcX)`)),
  L.comment("Soul Rush: clear the strike flag (also when the enemy could not be hit)."),
  L.standard([flag("RushStrike", 1)], [L.act("SetNumberObjectVariable", ["Player", "RushStrike", "=", "0"])], [])
], "run tools/composure/build.js first");
L.writeJson("externalEvents/combat_shared.json", cs);

// 3. No deflecting while he holds a shard.
const pm = L.readJson("externalEvents/player_movement.json");
const at = L.commentIndex(pm.events, "Deflect: raise the sword", "the deflect event is not in Player_Movement");
const deflect = pm.events[at + 1];
if (!deflect || deflect.type !== "BuiltinCommonInstructions::Standard") throw new Error("the deflect event is not where its comment is");
if (!deflect.conditions.some(c => c.parameters && c.parameters[1] === "SoulShards")) deflect.conditions.push(flag("SoulShards", 0));
const NOTE = " Not while Soul Rush's shards are held (SoulShards above 0: tools/soulrush).";
if (!String(pm.events[at].comment).includes(NOTE)) pm.events[at].comment = String(pm.events[at].comment).trimEnd() + NOTE;
L.writeJson("externalEvents/player_movement.json", pm);
console.log("Soul Rush written.");
