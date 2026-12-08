// Last breath, the Brand tree's tier V (docs/design-brand-mercy.md). Close GDevelop first.
// Usage: node tools/lastbreath/build.js (after tools/composure/build.js and tools/brand/build.js). Safe to run again; it only adds and replaces its
// own parts. It
//   1. declares the Player's variables;
//   2. puts the script (lastbreath.js) into Combat_Shared after the Composure script;
//   3. puts the failure event in front of Metal coat, and the trigger event in front of Player loses a life (after Metal coat, which has the first claim).
const fs = require("fs");
const path = require("path");
const L = require("../bosses/lib.js");

const P = "Player.Variable";
const project = L.readJson("Soul Rush.json");
const player = project.objects.find(o => o.name === "Player");
for (const v of L.variables({ LastBreathReady: 0, LastBreathFire: 0, LastBreathOn: 0, LastBreathHits: 3, LastBreathTime: 5, LastBreathHeal: 0.3 }))
  if (!player.variables.some(x => x.name === v.name)) player.variables.push(v);
L.writeJson("Soul Rush.json", project);

const cs = L.readJson("externalEvents/combat_shared.json");
const num = (name, op, v) => L.cond("NumberObjectVariable", ["Player", name, op, String(v)]);
const set = (name, v) => L.act("SetNumberObjectVariable", ["Player", name, "=", String(v)]);
L.removeBlocks(cs.events, "Last breath");
L.insertAfter(cs.events, "Composure:", [
  L.comment("Last breath (the Brand tree's tier V, from 5 slain): once a fight, a hit that would cost a life tears the player's soul out instead. As a shadow held at 1 HP he has LastBreathTime seconds (stopped while the boss cannot be hit) to land LastBreathHits hits of his own blade, or a deathblow; then the soul returns, with no life or curse stack lost. If the time runs out or he is hit, he loses the life and one extra curse stack. The script (tools/lastbreath/lastbreath.js) keeps the shadow; the events below, by Metal coat and Player loses a life, start and end it. Not in the tutorial or the hub."),
  L.jsEvent(fs.readFileSync(path.join(__dirname, "lastbreath.js"), "utf8"))
], "run tools/composure/build.js first");

const coat = L.commentIndex(cs.events, "Metal coat: the Bladekeeper", "run tools/brand/build.js first");
cs.events.splice(coat, 0,
  L.comment("Last breath, the soul fails: the shadow's HP reached 0 (it was hit, or the script ran its time out). One EXTRA curse stack, before Player loses a life takes the life and its own stack, so a breach of the HP floor is judged with both. Metal coat does not answer it (MetalCoatReady 0): the gamble was taken."),
  L.standard([num("Health", "<=", 0), num("LastBreathOn", "=", 1)], [
    L.act("SetNumberObjectVariable", ["Player", "CurseStacks", "+", "1"]), set("LastBreathOn", 0), set("MetalCoatReady", 0)], []));
const life = L.commentIndex(cs.events, "Player loses a life", "the life loss event is not in Combat_Shared");
cs.events.splice(life, 0,
  L.comment("Last breath, the soul tears out: a hit took the player's HP to 0, and the script says Last breath is ready (LastBreathReady: 5 slain, not used this fight). After Metal coat, which has the first claim. He is left at 1 HP with rally and posture cleared and the respawn invulnerability (so the same blow cannot finish him), a heavy hit-stop and shake mark it, and LastBreathFire tells the script to start the shadow. Not in a grab."),
  L.standard([num("Health", "<=", 0), num("LastBreathReady", "=", 1), L.cond("BooleanObjectVariable", ["Player", "IsGrabbed", "False", ""])], [
    set("Health", 1), set("PendingRally", 0), set("MaxRally", 0), set("Posture", 0),
    L.act("SetBooleanObjectVariable", ["Player", "IsPostureBroken", "False", ""]),
    L.act("SetBooleanObjectVariable", ["Player", "RespawnIframe", "True", ""]), L.act("ResetObjectTimer", ["Player", "\"RespawnTimer\""]),
    L.act("SetNumberObjectVariable", ["Player", "HitStopLeft", "=", `max(${P}(HitStopLeft), ${P}(HitStopBreak))`]),
    L.act("SetNumberObjectVariable", ["Player", "ShakeLeft", "=", `${P}(ShakeTime)`]),
    L.act("SetNumberObjectVariable", ["Player", "ShakeStrength", "=", `max(${P}(ShakeStrength), ${P}(ShakeBreak))`]),
    set("LastBreathFire", 1), set("LastBreathReady", 0)], []));
L.writeJson("externalEvents/combat_shared.json", cs);
console.log("Last breath written.");
