// Phase 4 of docs/design-brand-mercy.md: R, the first power (Blood pact) and the dodge slot (the Flash step and the Wraith dash). Close GDevelop first.
// Usage: node tools/powers/build.js (after tools/composure/build.js). Safe to run again. It
//   1. declares the Player's variables (Blood pact, and the numbers of the roll and the two dashes);
//   2. puts the powers script (runtime.js: R, E, Blood pact), the dodge script (dodge.js) and the dash effects (dashfx.js) into Combat_Shared after the Composure script
//      (so the Sacrificed HP event, further down, takes their HP costs in the same frame);
//   3. makes the roll read its numbers from the Player (DodgeSpeed, DodgeMoveTime, DodgeIframeActive, DodgeStamina) instead of 400, 0.32 and 30, in Player_Movement;
//   4. puts debug keys X (equip Blood pact) and C (cycle the dodge) behind the DEBUG_KEYS gate.
const fs = require("fs");
const path = require("path");
const L = require("../bosses/lib.js");

const POWERS_COMMENT = "Powers: R uses the selected power of the loadout (the hub writes LoadoutSlot1 to LoadoutSlot3), a tap of E selects the next one (the Right / Left arrow, the controller's D-pad, the next / previous one), and the selection and the last message show bottom left. Blood pact (the Gunslinger's kill power) pays BloodPactCost of max HP as sacrificed HP and refills stamina. Not in the tutorial or the hub. Debug key X equips Blood pact for this fight (remove before release).";
const FX_COMMENT = "Dash effects: the Flash step and the Wraith dash draw the Samurai's flash step speed lines (Player_Dash_Trail, made by tools/fx/player_trails.js): gold and white for the Flash step, green for the Wraith dash, growing with the dash and fading in his five steps over 0.2 s. The plain roll draws nothing.";
const DODGE_COMMENT = "Dodge: the roll (Space) is the dodge, and the loadout may swap it for the Flash step or the Wraith dash, which are the same roll with other numbers. Every frame this writes DodgeSpeed, DodgeIframe and DodgeStamina for the next press (the roll events below read them), and pays for a dodge that has just started: a Flash step takes a dash charge, a Wraith dash takes WraithCost of max HP as sacrificed HP. Light step helps. No dashes in the tutorial or the hub. Debug key C cycles the dodge for this fight (remove before release).";

// 1. The Player's variables.
const project = L.readJson("Soul Rush.json");
const player = project.objects.find(o => o.name === "Player");
const add = L.variables({
  BloodPactCost: 0.15, BloodPactFloor: 0.2,
  BloomHealHP: 25, BloomTime: 6, BloomRadius: 90,                                         // Bloom: the HP it mends, over how long, and how far from the arrow.
  BerserkLeft: 0, BerserkTime: 8, BerserkCost: 0.15, BerserkFloor: 0.2,                  // Berserk: seconds left (0 when off), how long, its price in max HP, and the HP it must leave.
  BerserkDamageMult: 1.4, BerserkRallyBonus: 0.25, BerserkDodgeDiscount: 0.5,             // What it gives: hit damage, extra rally per hit (of MaxRally), and the part of the roll's price it takes off.
  PistolFire: 0, PistolHit: 0, PistolTimed: 0, PistolParried: 0,                           // Pistol parry: the bang, a hit and a timed hit (requests for the events; PistolParried is for the Cat's and Bladekeeper's kit).
  PistolRange: 840, PistolWindow: 0.35, PistolPostureFrac: 0.3,                            // Its reach, how long before a strike the shot still counts as timed, and the part of the posture bar a timed shot adds.
  ZoomiesFire: 0, ZoomiesDamageMult: 1.5, ZoomiesPostureFrac: 0.2,
  BleedLeft: 0, BleedTime: 6, BleedDPS: 1,                                                 // Bleeding (from a Zoomies hit): seconds left, how long, and the boss HP it takes per second (minor, placeholders).
  CinderLeft: 0, CinderTime: 6, CinderCost: 0.08, CinderFloor: 0.2,                       // Cinder blade: seconds left (0 when off), how long, its price in max HP, and the HP it must leave.
  BurnLeft: 0, BurnTime: 3, BurnDPS: 4,                                                    // Burning (Cinder blade's hits, the Flame attack): seconds left, how long a hit sets, boss HP per second (placeholders).
  FlameFire: 0, FlameRange: 230, FlameDamageMult: 2, FlamePostureFrac: 0.2,                // Flame attack: the hit (a request for the events), its reach, HP (times AttackDamage) and the part of the posture bar.
                                                                                           // Zoomies: the cat passes through the boss (a request for the events), its HP hit and the part of the posture bar it adds (placeholders).
  PetalFire: 0, PetalGap: 90, PlayerHits: 0,                                              // Petal step: its stagger request and how far past the boss he lands; PlayerHits counts the hits he takes (the Samurai's trial).
  DecoyTime: 2,                                                                            // Decoy: how long the afterimage stands.
  SeenX: 0, SeenY: 0,                                                                       // Where the Leaf Ranger (rangerlure.js) and the event-sheet bosses (bosslure.js) believe the player is.
  PetalGuardLeft: 0, PetalGuardTime: 0.5, PetalSoak: 0, PetalShield: 0,                    // Petal counter: how long it stands, a caught hit (for the script), and 1 while nothing may touch him.
  DodgeSpeed: 400, DodgeMoveTime: 99, DodgeIframe: 0.32, DodgeIframeActive: 0.32, DodgeStamina: 30,                // What the next roll uses (written every frame).
  DodgeSpeedBase: 400, DodgeMoveTimeBase: 99, DodgeIframeBase: 0.32, DodgeStaminaBase: 30, // The plain roll (it moves for its whole length).
  DashSpeedFlash: 3300, DashIframeFlash: 0.36, DashChargesMax: 2, DashCharges: 2, DashRecharge: 3,   // The Flash step: about 300 px in DashMoveTime.
  DashSpeedWraith: 2900, DashIframeWraith: 0.46, WraithCost: 0.06,                        // The Wraith dash: about 260 px.
  DashMoveTime: 0.09, DashEndTime: 0.12,                                                  // How long a dash moves, and when the roll is ended (he is free to act).
  LightStepDashBonus: 0.5, LightStepRollBonus: 0.25                                       // Light step (mercy 4).
});
for (const v of add) if (!player.variables.some(x => x.name === v.name)) player.variables.push(v);
player.variables = player.variables.filter(v => v.name !== "BloomHeal");   // Bloom's first version healed a part of max HP.
// The first version of the dashes was slow (640 and 520 px/s over the whole roll); a variable still at that old value is retuned, one set by hand is left alone.
for (const [name, old, now] of [["DashSpeedFlash", 640, 3300], ["DashSpeedWraith", 520, 2900], ["BerserkDodgeDiscount", 0.9, 0.5], ["PetalGuardTime", 1, 0.5], ["PistolRange", 420, 840], ["PistolPostureFrac", 0.25, 0.3]]) { const v = player.variables.find(x => x.name === name); if (v && v.value === old) v.value = now; }
L.writeJson("Soul Rush.json", project);

// 2. The script events in Combat_Shared.
const cs = L.readJson("externalEvents/combat_shared.json");
L.removeBlocks(cs.events, ["Powers:", "Dodge:", "Dash effects:"]);
L.insertAfter(cs.events, "Composure:", [
  L.comment(POWERS_COMMENT), L.jsEvent(fs.readFileSync(path.join(__dirname, "runtime.js"), "utf8")),
  L.comment(DODGE_COMMENT), L.jsEvent(fs.readFileSync(path.join(__dirname, "dodge.js"), "utf8")),
  L.comment(FX_COMMENT), L.jsEvent(fs.readFileSync(path.join(__dirname, "dashfx.js"), "utf8"))], "run tools/composure/build.js first");

// 3b. Berserk's part of the player's hit: more health damage (never posture) and faster rally, as child events of the hit event, so they happen only on a hit that counts.
const BERSERK_HIT = "Berserk, the hit: while Player.BerserkLeft runs, the sword takes BerserkDamageMult times AttackDamage of health in all (this adds the part above the usual hit). Never any posture.";
const BERSERK_LUNGE = "Berserk, a lunge: the same for the lunge's extra damage.";
const BERSERK_RALLY = "Berserk, rally: the hit wins back BerserkRallyBonus of MaxRally on top of the usual quarter, never more than is waiting in the pool nor past max HP.";
const findHit = list => { for (const e of list) { if (e.type === "BuiltinCommonInstructions::Standard" && JSON.stringify(e.conditions).includes("HasHitThisSwing") && JSON.stringify(e.actions).includes("JustHitByPlayer")) return e; if (e.events) { const r = findHit(e.events); if (r) return r; } } return null; };
const hit = findHit(cs.events);
if (!hit) throw new Error("the player's hit event is not in Combat_Shared");
L.removeBlocks(hit.events, "Berserk,");
const raging = () => L.cond("NumberObjectVariable", ["Player", "BerserkLeft", ">", "0"]);
const set = (obj, name, op, v) => L.act("SetNumberObjectVariable", [obj, name, op, v]);
const extra = of => set("Enemy", "Health", "-", "Player.Variable(" + of + ") * (Player.Variable(BerserkDamageMult) - 1)");
const won = "min(Player.Variable(PendingRally), Player.Variable(MaxRally) * Player.Variable(BerserkRallyBonus))";
const rallyAt = hit.events.findIndex(e => e.type === "BuiltinCommonInstructions::Standard" && (e.conditions || []).some(c => c.parameters[1] === "PendingRally"));
if (rallyAt < 0) throw new Error("the hit's rally event was not found");
hit.events.splice(rallyAt + 1, 0,
  L.comment(BERSERK_HIT), L.standard([raging()], [extra("AttackDamage")], []),
  L.comment(BERSERK_LUNGE), L.standard([raging(), L.cond("BooleanObjectVariable", ["Player", "IsLunging", "True", ""])], [extra("LungeBonusDamage")], []),
  L.comment(BERSERK_RALLY), L.standard([raging(), L.cond("NumberObjectVariable", ["Player", "PendingRally", ">", "0"])], [set("Player", "Health", "+", won), set("Player", "PendingRally", "-", won)],
    [L.standard([L.cond("NumberObjectVariable", ["Player", "Health", ">", "Player.Variable(MaxHealth)"])], [set("Player", "Health", "=", "Player.Variable(MaxHealth)")], [])]));

// 3c. Petal step: its stagger of the boss (after the player's hit, like his lunge: any earlier and "Boss reaction flags" would clear JustStaggered before
// the boss's sheet reads it), the count of the hits the player takes, and the Samurai's
// bonus saved with the win.
const PETAL_FIRE = "Petal step, the boss: he has stepped behind it (Player.PetalFire): it flinches and is confused (JustStaggered, like a lunge), unless it cannot be hurt now or is on its knees (a flinch would break a protected sequence or the stun).";
const PETAL_CLEAR = "Petal step: clear the request.";
L.removeBlocks(cs.events, "Petal step");
const asked = () => L.cond("NumberObjectVariable", ["Player", "PetalFire", "=", "1"]);
const hitAt = cs.events.indexOf(hit);
if (hitAt < 0) throw new Error("the player's hit event is not a top level event any more");
cs.events.splice(hitAt + 1, 0,
  L.comment(PETAL_FIRE), L.standard([asked(), L.cond("BooleanObjectVariable", ["Enemy", "Invulnerable", "False", ""]), L.cond("BooleanObjectVariable", ["Enemy", "IsPostureBroken", "False", ""])], [L.act("SetBooleanObjectVariable", ["Enemy", "JustStaggered", "True", ""])], []),
  L.comment(PETAL_CLEAR), L.standard([asked()], [set("Player", "PetalFire", "=", "0")], []));
// Counts a hit in the event that takes the player's HP by the amount expr.
const countHit = (list, expr) => { let n = 0; for (const e of list) {
  if (e.type === "BuiltinCommonInstructions::Standard" && (e.actions || []).some(a => a.type.value === "SetNumberObjectVariable" && a.parameters[0] === "Player" && a.parameters[1] === "Health" && a.parameters[2] === "-" && a.parameters[3] === expr)) {
    if (!e.actions.some(a => a.parameters[1] === "PlayerHits")) e.actions.push(set("Player", "PlayerHits", "+", "1"));
    n++;
  }
  if (e.events) n += countHit(e.events, expr);
} return n; };
if (countHit(cs.events, "EnemyHitbox.Variable(Damage)") !== 1) throw new Error("the event of an attack hitting the player was not found once");
const samurai = L.readJson("externalEvents/samurai_boss.json");
if (countHit(samurai.events, "Samurai_NPC.Variable(GrabDamage)") !== 1) throw new Error("the Samurai's grab stab event was not found once");
L.writeJson("externalEvents/samurai_boss.json", samurai);
const SAVE = "  if (runtimeScene.__petalTrial && runtimeScene.__petalTrial.earned) runtimeScene.getGame().getVariables().get(\"BossesBeaten\").getChild(\"Samurai_Petal\").setBoolean(true); // Petal step, earned in this fight (tools/powers/runtime.js).";
const WIN = "getChild(runtimeScene.getName()).setBoolean(true);";
let saves = 0;
(function walk(list) { for (const e of list) {
  if (e.type === "BuiltinCommonInstructions::JsCode") {
    const lines = Array.isArray(e.inlineCode) ? e.inlineCode : e.inlineCode.split("\n");
    const at = lines.findIndex(l => l.includes(WIN) && l.includes("BossesBeaten"));
    if (at >= 0 && lines.some(l => l.includes("JustBeaten"))) {
      if (!lines.some(l => l.includes("Samurai_Petal"))) lines.splice(at + 1, 0, SAVE);
      e.inlineCode = Array.isArray(e.inlineCode) ? lines : lines.join("\n");
      saves++;
    }
  }
  if (e.events) walk(e.events);
} })(cs.events);
if (saves !== 1) throw new Error("the Boss beaten script was not found once (" + saves + ")");

// 3b2. Cinder blade's part of the player's hit: a hit that counts while Player.CinderLeft runs sets the boss burning, as a child event of the hit event.
const CINDER_HIT = "Cinder blade, the hit: while Player.CinderLeft runs, a sword or lunge hit that counts sets the boss burning for BurnTime s (Player.BurnLeft; the burn event after this one takes the HP).";
L.removeBlocks(hit.events, "Cinder blade,");
hit.events.push(L.comment(CINDER_HIT), L.standard([L.cond("NumberObjectVariable", ["Player", "CinderLeft", ">", "0"])], [set("Player", "BurnLeft", "=", "Player.Variable(BurnTime)")], []));

// 3c2. Pistol parry: the bang, then the hit on the boss (after the player's hit, for the same reason as Petal step's flinch). A timed shot may fill the bar to the
// maximum and break him (2026-12-05). Its recovery timer is reset, so what the shot adds stays for a moment.
const BANG = "Pistol parry, the bang: the shot has fired (Player.PistolFire).";
const SHOT = "Pistol parry, the hit (Player.PistolHit): a boss that can be hurt and is not on its knees flinches (JustStaggered: what it was doing stops). No HP damage, and no posture: that takes a timed shot (the next event). A small spark.";
const TIMED = "Pistol parry, a TIMED hit (Player.PistolTimed: the shot landed within PistolWindow before the strike, the deflect's rule): the boss gains PistolPostureFrac of its posture bar, up to the maximum, so a timed shot that fills the bar BREAKS it (the regen timer is reset first, or the recovery event takes a hair off the full bar), with the clash, a hit-stop and a harder shake. (A Gunslinger has no flinch: the script has already spoiled his shot.)";
const SHOT_CLEAR = "Pistol parry: clear the requests.";
L.removeBlocks(cs.events, "Pistol parry");
const flagged = name => L.cond("NumberObjectVariable", ["Player", name, "=", "1"]);
const hurtable = () => [L.cond("BooleanObjectVariable", ["Enemy", "Invulnerable", "False", ""]), L.cond("BooleanObjectVariable", ["Enemy", "IsPostureBroken", "False", ""])];
const posture = "Enemy.Variable(Posture)", most = "Enemy.Variable(MaxPosture)";
cs.events.splice(cs.events.indexOf(hit) + 1, 0,
  L.comment(BANG), L.standard([flagged("PistolFire")], [L.act("PlaySound", ["", "assets/Sfx/pistol.mp3", "", "70", ""]), set("Player", "PistolFire", "=", "0")], []),
  L.comment(SHOT), L.standard([flagged("PistolHit"), ...hurtable()], [
    L.act("SetBooleanObjectVariable", ["Enemy", "JustStaggered", "True", ""]),
    set("Player", "ShakeLeft", "=", "Player.Variable(ShakeTime)"), set("Player", "ShakeStrength", "=", "max(Player.Variable(ShakeStrength), Player.Variable(ShakeHit))"),
    L.act("Create", ["", "Deflect_Spark", "Player.Variable(BossX)", "Player.Variable(BossY)", ""]),
    L.act("AnimatableCapability::AnimatableBehavior::SetIndex", ["Deflect_Spark", "Animation", "=", "RandomInRange(0, 2)"])],
    [L.jsEvent("// The new spark is drawn additively, as in Combat_Shared's deflect.\nfor (const s of runtimeScene.getObjects(\"Deflect_Spark\")) if (!s.__lit) { s.__lit = true; s.setBlendMode(1); }")]),
  L.comment(TIMED), L.standard([flagged("PistolTimed"), ...hurtable()], [
    set("Enemy", "Posture", "=", "min(" + posture + " + " + most + " * Player.Variable(PistolPostureFrac), " + most + ")"),
    L.act("ResetObjectTimer", ["Enemy", "\"PostureRegenTimer\""]),
    L.act("PlaySound", ["", "assets/Sfx/deflect_clash_mid_echo.wav", "", "51", ""]),
    set("Player", "HitStopLeft", "=", "max(Player.Variable(HitStopLeft), Player.Variable(HitStopDeflect))"),
    set("Player", "ShakeStrength", "=", "max(Player.Variable(ShakeStrength), Player.Variable(ShakeDeflect))")], []),
  L.comment(SHOT_CLEAR), L.standard([flagged("PistolHit")], [set("Player", "PistolHit", "=", "0"), set("Player", "PistolTimed", "=", "0")], []));

// 3c3. Zoomies: the cat passes through the boss (Player.ZoomiesFire). HP and posture; the posture stops 1 short of the maximum, so it never breaks him.
const ZOOM_HIT = "Zoomies, the hit: the cat has passed through a boss that can be hurt (Player.ZoomiesFire): ZoomiesDamageMult times AttackDamage of HP, with a hit sound and a shake (no hit-stop).";
const ZOOM_POSTURE = "Zoomies, the posture: a boss that is not on its knees gains ZoomiesPostureFrac of its posture bar, never to the maximum, so the cat cannot break it.";
const ZOOM_CLEAR = "Zoomies: clear the request.";
const ZOOM_STUN = "Zoomies, the stun: a boss that is not on its knees flinches (JustStaggered: what it was doing stops). The power's script cuts off what a flinch cannot.";
const ZOOM_BLEED = "Zoomies, bleeding: while Player.BleedLeft runs, a boss that can be hurt and is not on its knees loses BleedDPS HP a second. It never takes the last point: bleeding cannot end a life.";
const ZOOM_BLEED_TIME = "Zoomies, bleeding: its time runs out.";
L.removeBlocks(cs.events, "Zoomies");
cs.events.splice(cs.events.indexOf(hit) + 1, 0,
  L.comment(ZOOM_HIT), L.standard([flagged("ZoomiesFire"), L.cond("BooleanObjectVariable", ["Enemy", "Invulnerable", "False", ""])], [
    set("Enemy", "Health", "-", "Player.Variable(AttackDamage) * Player.Variable(ZoomiesDamageMult)"),
    L.act("PlaySound", ["", "assets/Sfx/hits/hit_1.mp3", "", "85", ""]), set("Player", "BleedLeft", "=", "Player.Variable(BleedTime)"),
    set("Player", "ShakeLeft", "=", "Player.Variable(ShakeTime)"), set("Player", "ShakeStrength", "=", "max(Player.Variable(ShakeStrength), Player.Variable(ShakeHit))")], []),
  L.comment(ZOOM_POSTURE), L.standard([flagged("ZoomiesFire"), ...hurtable()], [
    set("Enemy", "Posture", "=", "max(" + posture + ", min(" + posture + " + " + most + " * Player.Variable(ZoomiesPostureFrac), " + most + " - 1))"),
    L.act("ResetObjectTimer", ["Enemy", "\"PostureRegenTimer\""])], []),
  L.comment(ZOOM_STUN), L.standard([flagged("ZoomiesFire"), ...hurtable()], [L.act("SetBooleanObjectVariable", ["Enemy", "JustStaggered", "True", ""])], []),
  L.comment(ZOOM_CLEAR), L.standard([flagged("ZoomiesFire")], [set("Player", "ZoomiesFire", "=", "0")], []),
  L.comment(ZOOM_BLEED), L.standard([L.cond("NumberObjectVariable", ["Player", "BleedLeft", ">", "0"]), ...hurtable()], [
    set("Enemy", "Health", "=", "max(Enemy.Variable(Health) - Player.Variable(BleedDPS) * TimeDelta(), min(Enemy.Variable(Health), 1))")], []),
  L.comment(ZOOM_BLEED_TIME), L.standard([L.cond("NumberObjectVariable", ["Player", "BleedLeft", ">", "0"])], [set("Player", "BleedLeft", "-", "TimeDelta()")], []));

// 3c4. The Flame attack's hit (Player.FlameFire: the eruption reached a boss that can be hurt) and burning (from it and from Cinder blade's hits). Posture stops 1
// short of the maximum: the flames never break him. Burning, like bleeding, never takes the last point.
const FLAME_HIT = "Flame attack, the hit: the eruption has reached a boss that can be hurt (Player.FlameFire): FlameDamageMult times AttackDamage of HP, and it burns for BurnTime s, with a hit sound, a spark and a shake.";
const FLAME_POSTURE = "Flame attack, the posture and the flinch: a boss that is not on its knees gains FlamePostureFrac of its posture bar, never to the maximum, and flinches (JustStaggered).";
const FLAME_CLEAR = "Flame attack: clear the request.";
const BURN = "Burning: while Player.BurnLeft runs, a boss that can be hurt and is not on its knees loses BurnDPS HP a second. It never takes the last point: burning cannot end a life.";
const BURN_TIME = "Burning: its time runs out.";
L.removeBlocks(cs.events, ["Flame attack", "Burning"]);
cs.events.splice(cs.events.indexOf(hit) + 1, 0,
  L.comment(FLAME_HIT), L.standard([flagged("FlameFire"), L.cond("BooleanObjectVariable", ["Enemy", "Invulnerable", "False", ""])], [
    set("Enemy", "Health", "-", "Player.Variable(AttackDamage) * Player.Variable(FlameDamageMult)"), set("Player", "BurnLeft", "=", "Player.Variable(BurnTime)"),
    L.act("PlaySound", ["", "assets/Sfx/hits/hit_3.mp3", "", "85", ""]),
    set("Player", "ShakeLeft", "=", "Player.Variable(ShakeTime)"), set("Player", "ShakeStrength", "=", "max(Player.Variable(ShakeStrength), Player.Variable(ShakeHit))"),
    L.act("Create", ["", "Deflect_Spark", "Player.Variable(BossX)", "Player.Variable(BossY)", ""]),
    L.act("AnimatableCapability::AnimatableBehavior::SetIndex", ["Deflect_Spark", "Animation", "=", "RandomInRange(0, 2)"])],
    [L.jsEvent("// The new spark is drawn additively, as in Combat_Shared's deflect.\nfor (const s of runtimeScene.getObjects(\"Deflect_Spark\")) if (!s.__lit) { s.__lit = true; s.setBlendMode(1); }")]),
  L.comment(FLAME_POSTURE), L.standard([flagged("FlameFire"), ...hurtable()], [
    set("Enemy", "Posture", "=", "max(" + posture + ", min(" + posture + " + " + most + " * Player.Variable(FlamePostureFrac), " + most + " - 1))"),
    L.act("ResetObjectTimer", ["Enemy", "\"PostureRegenTimer\""]), L.act("SetBooleanObjectVariable", ["Enemy", "JustStaggered", "True", ""])], []),
  L.comment(FLAME_CLEAR), L.standard([flagged("FlameFire")], [set("Player", "FlameFire", "=", "0")], []),
  L.comment(BURN), L.standard([L.cond("NumberObjectVariable", ["Player", "BurnLeft", ">", "0"]), ...hurtable()], [
    set("Enemy", "Health", "=", "max(Enemy.Variable(Health) - Player.Variable(BurnDPS) * TimeDelta(), min(Enemy.Variable(Health), 1))")], []),
  L.comment(BURN_TIME), L.standard([L.cond("NumberObjectVariable", ["Player", "BurnLeft", ">", "0"])], [set("Player", "BurnLeft", "-", "TimeDelta()")], []));

// 3d. Petal counter: in front of each event that hurts the player, one that catches the hit while the counter stands (PetalGuardLeft). It uses up the attack,
// and sets PetalSoak (the script starts the vanish) and PetalShield. (The Samurai's grab is in tools/brand, which orders it behind the sword's block.)
const CATCH = "Petal counter, ";
const guarding = () => L.cond("NumberObjectVariable", ["Player", "PetalGuardLeft", ">", "0"]);
const unshielded = () => L.cond("NumberObjectVariable", ["Player", "PetalShield", "=", "0"]);
const caught = () => [set("Player", "PetalSoak", "=", "1"), set("Player", "PetalShield", "=", "1"), set("Player", "PetalGuardLeft", "=", "0"),
  L.act("SetBooleanObjectVariable", ["Player", "IsGrabbed", "True", ""]), L.act("SetBooleanObjectVariable", ["Player", "IsHurt", "False", ""])];
const copyConds = e => JSON.parse(JSON.stringify(e.conditions));
const isComment = L.isComment;
const without = list => { for (let i = list.length - 1; i >= 0; i--) { if (isComment(list[i], CATCH)) list.splice(i, 2); else if (list[i].events) without(list[i].events); } };
// Finds the one event that has the action (object, variable, operator, value) and hands it to place(list, index, event).
const before = (events, action, what, place) => { let n = 0; (function walk(list) { for (let i = 0; i < list.length; i++) { const e = list[i];
  if ((e.actions || []).some(a => action.every((v, k) => a.parameters[k] === v))) { i += place(list, i, e); n++; continue; }
  if (e.events) walk(e.events); } })(events); if (n !== 1) throw new Error("Petal counter: " + what + " was not found once (" + n + ")"); };
// An attack (melee, arrows, petals, blades: everything in EnemyHitbox). The attack is used up, as a hit would use it.
without(cs.events);
before(cs.events, ["Player", "Health", "-", "EnemyHitbox.Variable(Damage)"], "the attack hit", (list, i, e) => {
  list.splice(i - 1, 0, L.comment(CATCH + "an attack: it would hit while the counter stands, so it does nothing at all and the player vanishes."),
    L.standard([...copyConds(e), guarding()], [L.act("SetBooleanObjectVariable", ["EnemyHitbox", "HasHit", "True", ""]), ...caught()], []));
  return 2; });
// The Gunslinger's bullets (the bullet is still removed as usual).
const gun = L.readJson("layouts/gunslinger.json");
without(gun.events);
before(gun.events, ["Player", "Health", "-", "Bullet.Damage"], "the bullet hit", (list, i, e) => {
  const soak = L.standard([...copyConds(e).filter(c => c.parameters[1] !== "PetalShield"), unshielded(), guarding()], caught(), []);
  if (!e.conditions.some(c => c.parameters[1] === "PetalShield")) e.conditions.push(unshielded());
  list.splice(i, 0, L.comment(CATCH + "a bullet: caught, it does nothing."), soak);
  return 2; });
L.writeJson("layouts/gunslinger.json", gun);
// The Leaf Ranger's bramble (a grab from the ground) and snare: caught, the roots close on nothing.
const ranger = L.readJson("externalEvents/leaf_ranger_boss.json");
without(ranger.events);
for (const [what, action, spend] of [
  ["the bramble", ["Player", "Health", "-", "Leaf_Ranger.Variable(GraspDamage)"], () => set("Ranger_Bramble", "Caught", "=", "1")],
  ["the snare", ["Player", "RootLeft", "=", "Leaf_Ranger.Variable(TrapRootTime)"], () => L.act("SetStringObjectVariable", ["Ranger_Trap", "State", "=", "\"snap\""])]]) {
  before(ranger.events, action, what, (list, i, e) => {
    const base = copyConds(e).filter(c => c.parameters[1] !== "PetalShield");
    if (!e.conditions.some(c => c.parameters[1] === "PetalShield")) e.conditions.push(unshielded());
    const soak = { ...JSON.parse(JSON.stringify(e)), conditions: [...base, unshielded(), guarding()], actions: [spend(), ...caught()], events: [] };
    list.splice(i - 1, 0, L.comment(CATCH + what + ": caught, the roots close on nothing."), soak);
    return 2; });
}
// 3e. Decoy and the Leaf Ranger: a script at the top of his sheet writes Player.SeenX (rangerlure.js), and every event that AIMS reads it instead of
// the player's own place. These keep the real player, because they are about touching him: what a hit leaves on him, the thorn wall's snare (his own
// swing into the vines) and the debug cloud at his feet. (The swing he may dodge uses a Distance condition, and the bramble and snare use collisions.)
const SEEN_COMMENT = "Decoy: where the Leaf Ranger believes the player is (Player.SeenX), which his aiming reads. Source: tools/powers/rangerlure.js.";
const REAL = ["It hit: an entangle arrow", "It hit: a poison arrow", "Thorn wall trap", "Debug, page 2, Numpad 6"];
L.removeBlocks(ranger.events, "Decoy:");
let aimed = 0;
(function aim(list) {
  let note = "";
  for (const e of list) {
    if (e.type === "BuiltinCommonInstructions::Comment") { note = String(e.comment); continue; }
    if (!REAL.some(start => note.startsWith(start))) (function swap(items) {
      for (const it of items || []) {
        it.parameters = it.parameters.map(p => { if (!p.includes("Player.CenterX()")) return p; aimed++; return p.split("Player.CenterX()").join("Player.Variable(SeenX)"); });
        swap(it.subInstructions);
      }
    })([...(e.conditions || []), ...(e.actions || [])]);
    if (e.events) aim(e.events);
  }
})(ranger.events);
const seenCode = fs.readFileSync(path.join(__dirname, "rangerlure.js"), "utf8").replace(/\r\n/g, "\n").split("\n").filter(l => !/^\/\//.test(l)).join("\n");
ranger.events.unshift(L.comment(SEEN_COMMENT), L.jsEvent("// Generated by tools/powers/build.js from tools/powers/rangerlure.js. Edit that and rebuild.\n" + seenCode));
L.writeJson("externalEvents/leaf_ranger_boss.json", ranger);
// 3f. Decoy and the other event-sheet bosses (the Fire Knight, the Samurai, the Gunslinger): tools/powers/bosslure.js is put near the top of their event list
// (after the links, in the Gunslinger's scene), behind a line that says which boss it is. It writes Player.SeenX and SeenY, and the events that AIM read
// those instead of the player. What really touches the player keeps the real one: an event whose comment starts with an entry of real (and the events inside it).
// The Samurai's grabs, back stab, ultimate and metal coat are such; so are the debug keys (they are for testing, not for a fooled boss). The decoy does not
// fool a boss while it is in a state of its cfg.unlurable (a protected sequence, a flinch, the intro). Rerunning this converts new aiming events too.
const LURE_COMMENT = "Decoy (lure): where this boss believes the player is (Player.SeenX and SeenY), which his aiming reads. Source: tools/powers/bosslure.js.";
const LURES = [
  { file: "externalEvents/fire_knight_boss.json", real: [], y: false, cfg: { boss: "Fire_Knight", state: "AIState", hitbox: "FK_Hitbox", flags: [],
    unlurable: ["Intro", "Dead", "Idle", "Stunned", "Rekindle", "Stagger", "DebugIdle"] } },
  { file: "externalEvents/samurai_boss.json", y: false, cfg: { boss: "Samurai_NPC", state: "AIState", hitbox: "Samurai_Hitbox", flags: [],
    unlurable: ["Intro", "Inactive", "Idle", "Waiting", "Dead", "Stagger", "Stunned", "Intermission", "Ultimate", "GrabTell", "GrabReach", "GrabHold", "GrabWhiff", "GrabRecover"] },
    real: ["Metal coat", "Debug", "Grab", "Back stab", "Every second grab", "Roll deflect", "Petal counter", "Turn the player", "Ultimate", "Intermission", "Boss: at 75%"] },
  { file: "layouts/gunslinger.json", y: true, cfg: { boss: "Gunslinger_NPC", state: "", hitbox: "", flags: ["AIPaused", "IsPostureBroken", "Invulnerable"], unlurable: [] }, real: [] }
];
const lureSource = fs.readFileSync(path.join(__dirname, "bosslure.js"), "utf8").replace(/\r\n/g, "\n").split("\n").filter(l => !/^\/\//.test(l)).join("\n");
for (const spec of LURES) {
  const sheet = L.readJson(spec.file), list = sheet.events;
  L.removeBlocks(list, ["Decoy (lure):", "Pistol parry clock:"]);   // (the clock, 3g below, goes back right after the decoy script)
  let aimed = 0;
  // A "distance between the boss and the Player" condition (when to chase, to strike, to dash, to cast) measures to the REAL player, so the boss ignored a decoy
  // there (the Samurai walked on to the player; 2026-12-05). It becomes a comparison with where he believes the player is. Not the ones that answer the player's
  // own attack (the boss dodging a lunge or a hit: WillDodgeHit, LungeDodgeChecked): those keep the real player.
  const distances = e => {
    if (!(e.conditions || []).some(c => c.type.value === "Distance" && c.parameters[1] === "Player")) return;
    if (JSON.stringify(e.actions || []).match(/WillDodgeHit|LungeDodgeChecked/)) return;
    e.conditions = e.conditions.map(c => {
      if (c.type.value !== "Distance" || c.parameters[1] !== "Player") return c;
      aimed++;
      const o = c.parameters[0], d = c.parameters[2];
      return L.cond("BuiltinCommonInstructions::CompareNumbers", ["sqrt(pow(Player.Variable(SeenX) - " + o + ".CenterX(), 2) + pow(Player.Variable(SeenY) - " + o + ".CenterY(), 2))", c.type.inverted ? ">" : "<=", d]);
    });
  };
  const swap = items => { for (const it of items || []) {
    it.parameters = it.parameters.map(p => {
      let q = p.split("Player.CenterX()").join("Player.Variable(SeenX)").split("Player.PointX(\"Center\")").join("Player.Variable(SeenX)");   // (the Samurai's chase reads PointX("Center"))
      if (spec.y) q = q.split("Player.CenterY()").join("Player.Variable(SeenY)").split("Player.X()").join("(Player.Variable(SeenX) - Player.Width() / 2)");
      if (q !== p) aimed++;
      return q;
    });
    swap(it.subInstructions);
  } };
  (function aim(events, realParent) {
    let note = "";
    for (const e of events) {
      if (e.type === "BuiltinCommonInstructions::Comment") { note = String(e.comment); continue; }
      const real = realParent || spec.real.some(start => note.startsWith(start));
      if (!real) { swap(e.conditions); swap(e.actions); distances(e); }
      if (e.events) aim(e.events, real);
    }
  })(list, false);
  // The Gunslinger's scene starts with links to Player_Movement and Combat_Shared (which write the decoy it reads) and comments: the script goes after them.
  let at = 0;
  if (spec.cfg.boss === "Gunslinger_NPC") while (at < list.length && (list[at].type === "BuiltinCommonInstructions::Link" || list[at].type === "BuiltinCommonInstructions::Comment")) at++;
  list.splice(at, 0, L.comment(LURE_COMMENT), L.jsEvent("// Generated by tools/powers/build.js from tools/powers/bosslure.js. Edit that and rebuild.\nconst LURE = " + JSON.stringify(spec.cfg) + ";\n" + lureSource));
  L.writeJson(spec.file, sheet);
  console.log(spec.file + ": " + aimed + " aiming reads now go through the decoy");
}
// 3g. Pistol parry clocks of the event-sheet bosses (tools/powers/clocks): a script in each boss's own sheet, right after its decoy script, hangs its
// strike clock (__strikeIn) and what a timed shot does to it (__parryCut) on the boss object, so runtime.js needs to know nothing about the boss's insides.
// (The kit bosses set __strikeIn in tools/bosses/kit.js.)
const CLOCK_COMMENT = "Pistol parry clock: this boss says how long until its coming strike (boss.__strikeIn), and what a timed Pistol parry shot does to it (boss.__parryCut), for the powers in Combat_Shared.";
for (const c of [{ file: "externalEvents/samurai_boss.json", src: "samurai.js", after: "Decoy (lure):" }, { file: "externalEvents/leaf_ranger_boss.json", src: "leaf_ranger.js", after: "Decoy:" },
  { file: "layouts/gunslinger.json", src: "gunslinger.js", after: "Decoy (lure):" }, { file: "externalEvents/fire_knight_boss.json", src: "fire_knight.js", after: "Decoy (lure):" }]) {
  const sheet = L.readJson(c.file);
  L.removeBlocks(sheet.events, "Pistol parry clock:");
  const code = fs.readFileSync(path.join(__dirname, "clocks", c.src), "utf8").replace(/\r\n/g, "\n").split("\n").filter(l => !/^\/\//.test(l)).join("\n");
  L.insertAfter(sheet.events, c.after, [L.comment(CLOCK_COMMENT), L.jsEvent("// Generated by tools/powers/build.js from tools/powers/clocks/" + c.src + ". Edit that and rebuild.\n" + code)], c.file + ": no decoy script to put the clock after");
  L.writeJson(c.file, sheet);
}

// 4. The debug keys behind the gate.
const gate = cs.events.find(e => e.type === "BuiltinCommonInstructions::JsCode" && (e.inlineCode || []).some(l => /const DEBUG_KEYS/.test(l)));
gate.inlineCode = gate.inlineCode.map(l => (l.includes("|l|m|p|o|b|x)$/") ? l.replace("|l|m|p|o|b|x)$/", "|l|m|p|o|b|x|c)$/") : l.includes("|l|m|p|o|b)$/") ? l.replace("|l|m|p|o|b)$/", "|l|m|p|o|b|x|c)$/") : l));
if (!gate.inlineCode.some(l => l.includes("|l|m|p|o|b|x|c"))) throw new Error("the debug gate was not updated");
L.writeJson("externalEvents/combat_shared.json", cs);

// 3. The roll reads its numbers from the Player.
const pm = L.readJson("externalEvents/player_movement.json");
const found = { start: 0, cost: 0, iframe: 0, move: 0 };
(function walk(events) {
  for (const e of events) {
    for (const c of e.conditions || []) {
      // The roll's start: enough stamina.
      if (c.type.value === "NumberObjectVariable" && c.parameters[1] === "Stamina" && c.parameters[2] === ">=" && ["30", "Player.Variable(DodgeStamina)"].includes(c.parameters[3]) && (e.actions || []).some(a => JSON.stringify(a.parameters).includes("RollTimer"))) { c.parameters[3] = "Player.Variable(DodgeStamina)"; found.start++; }
      // The i-frames end after RollTimer.
      if (c.type.value === "CompareObjectTimer" && JSON.stringify(c.parameters).includes("RollTimer") && ["0.32", "Player.Variable(DodgeIframe)", "Player.Variable(DodgeIframeActive)"].includes(c.parameters[3])) { c.parameters[3] = "Player.Variable(DodgeIframeActive)"; found.iframe++; }
    }
    for (const a of e.actions || []) {
      if (a.type.value === "SetNumberObjectVariable" && a.parameters[1] === "Stamina" && a.parameters[2] === "-" && ["30", "Player.Variable(DodgeStamina)"].includes(a.parameters[3]) && (e.actions || []).some(x => JSON.stringify(x.parameters).includes("RollTimer"))) { a.parameters[3] = "Player.Variable(DodgeStamina)"; found.cost++; }
      if (a.type.value === "SetX" && a.parameters[0] === "Player" && ["400 * TimeDelta()", "Player.Variable(DodgeSpeed) * TimeDelta()"].includes(a.parameters[2]) && (e.conditions || []).some(c => JSON.stringify(c.parameters).includes("IsRolling"))) {
        a.parameters[2] = "Player.Variable(DodgeSpeed) * TimeDelta()"; found.move++;
        // It moves only for DodgeMoveTime seconds after the roll started (a dash is over in about 0.09 s; the roll's time is 99, so it moves all along).
        if (!e.conditions.some(c => c.type.value === "CompareObjectTimer" && JSON.stringify(c.parameters).includes("DodgeMoveTime"))) e.conditions.push(L.cond("CompareObjectTimer", ["Player", "\"RollTimer\"", "<", "Player.Variable(DodgeMoveTime)"]));
      }
    }
    if (e.events) walk(e.events);
  }
})(pm.events);
if (found.start !== 1 || found.cost !== 1 || found.iframe !== 1 || found.move !== 2) throw new Error("the roll events were not all found: " + JSON.stringify(found));
// 3b. The player's posture break: he drops to one knee (Player_Stunned, tools/fx/player_stunned.js: not looping, so it holds the kneel) for the stun and stands
// up when it ends. Until 2026-12-05 he just stood in the idle pose; until 2026-12-07 he knelt in Player_Pet.
{
  const isBreak = e => (e.conditions || []).some(c => c.type.value === "BooleanObjectVariable" && c.parameters[1] === "IsPostureBroken" && c.parameters[2] === "True");
  const setName = (e, to) => (e.actions || []).some(x => x.type.value === "AnimatableCapability::AnimatableBehavior::SetName" && (x.parameters[3] = to, true));
  const start = pm.events.find(e => isBreak(e) && e.conditions.some(c => c.type.value === "BuiltinCommonInstructions::Once") && (e.actions || []).some(x => JSON.stringify(x.parameters).includes("Player_Idle") || JSON.stringify(x.parameters).includes("Player_Pet") || JSON.stringify(x.parameters).includes("Player_Stunned")));
  const end = pm.events.find(e => isBreak(e) && e.conditions.some(c => c.type.value === "CompareObjectTimer" && JSON.stringify(c.parameters).includes("StunTimer")));
  if (!start || !end) throw new Error("the player's posture break events were not found");
  setName(start, '"Player_Stunned"');
  if (!end.actions.some(x => JSON.stringify(x.parameters).includes("Player_Idle"))) end.actions.push(L.act("AnimatableCapability::AnimatableBehavior::SetName", ["Player", "Animation", "=", '"Player_Idle"']));
  // Where the kneel block already is, it stays (it was moved below the deflect events, so it puts back any pose they set); new, it goes after the end event.
  const had = pm.events.findIndex(e => e.comment && e.comment.startsWith("Player kneel:"));
  L.removeBlocks(pm.events, "Player kneel:");
  pm.events.splice(had >= 0 ? had : pm.events.indexOf(end) + 1, 0, L.comment("Player kneel: while his posture is broken he stays on one knee (Player_Stunned); anything that set another pose (a hit, an attack's end, the idle pose) is put back."),
    L.standard([L.cond("BooleanObjectVariable", ["Player", "IsPostureBroken", "True", ""]), L.cond("AnimatableCapability::AnimatableBehavior::Name", ["Player", "Animation", "!=", '"Player_Stunned"'])], [
      L.act("AnimatableCapability::AnimatableBehavior::SetName", ["Player", "Animation", "=", '"Player_Stunned"']), L.act("AnimatableCapability::AnimatableBehavior::PlayAnimation", ["Player", "Animation"])], []));
}
L.writeJson("externalEvents/player_movement.json", pm);
console.log("Powers and the dodge written (R, Blood pact, the dodge numbers, debug keys X and C).");
