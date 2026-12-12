// The tutorial's last lessons: the kill or spare choice (docs/design-brand-mercy.md), then two pages on powers. Close GDevelop first.
// Usage: node tools/tutorial/build.js (after tools/budget/build.js and tools/mercy/build.js). Safe to run again. It
//   1. gives the tutorial's Samurai the fight's Samurai_Bow (the spare's farewell bows; the tutorial's copy of him had no bow);
//   2. declares the tutorial's scene variable HoldVictory, and makes the Boss beaten script in Combat_Shared wait while a scene sets it
//      to 1 (a lesson page is up), so the fade back to the hub does not cut the last page off;
//   3. writes the lesson into Tutorial_Level, in place of the old "press F for a deathblow" hint: when his posture breaks on his last
//      life the game stops on one page (THE CHOICE: F kills and brands, hold E spares), then the player chooses; his kneel does not run
//      out while the pages are up or the choice is open. A kill shows the brand page once the brand has taken its max HP (the HP bar
//      has already shrunk: tools/budget gives a kill its brand at once), a spare shows the mercy page once his farewell is over. F on
//      either ends the tutorial. Both are practice: nothing is saved (tools/budget/budget.js and tools/mercy/mercy.js skip the tutorial).
//   4. keeps the tutorial's Samurai at 1 HP or more outside a deathblow (Combat_Shared), so a power or a hit cannot kill him and end the lesson early (an empty HP bar breaks his posture instead);
//      restores him when the fight starts (not 4 s later, which wiped the damage done meanwhile), wakes him early if hit, and moves on from
//      "The Samurai." after 4 s even if his appear animation was cut off;
//   5. sets the curse lesson's page texts (its events are hand-made in the scene), short and without numbers.
const fs = require("fs");
const path = require("path");
const L = require("../bosses/lib.js");

const NL = ' + NewLine() + ';
const say = lines => lines.map(l => (l.startsWith("@") ? l.slice(1) : JSON.stringify(l))).join(NL);   // "@expr" is an expression, not text
const step = n => L.cond("NumberVariable", ["TutStep", "=", String(n)]);
const toStep = n => L.act("SetNumberVariable", ["TutStep", "=", String(n)]);
const timer = L.act("ResetObjectTimer", ["Player", '"TutTimer"']);
const text = t => L.act("TextContainerCapability::TextContainerBehavior::SetValue", ["Tutorial_Prompt", "Text", "=", t]);
const hold = v => L.act("SetNumberVariable", ["HoldVictory", "=", String(v)]);
const pflag = (n, v) => L.cond("BooleanObjectVariable", ["Player", n, v, ""]);
const lock = v => L.act("SetBooleanObjectVariable", ["Player", "ControlsLocked", v, ""]);
const idle = [L.act("AnimatableCapability::AnimatableBehavior::SetName", ["Player", "Animation", "=", '"Player_Idle"']), L.act("AnimatableCapability::AnimatableBehavior::PlayAnimation", ["Player", "Animation"])];
const read = [L.cond("CompareObjectTimer", ["Player", '"TutTimer"', ">=", "1.2"]), L.cond("KeyFromTextJustPressed", ["", '"f"'])];
const dead = L.cond("StringObjectVariable", ["Samurai_NPC", "AIState", "=", '"Dead"']);

// Short pages: what to press and what it costs, no numbers (the player sees the HP bar change).
const PAGE_CHOICE = say(["THE CHOICE", "[F] Kill him: a BRAND. His power, less max HP.", "Hold [E] Spare him: MERCY. A gift, no HP lost.", "[F] Continue"]);
const PROMPT_CHOOSE = say(["[F] Kill", "Hold [E] Spare"]);
const PAGE_BRAND = say(["THE BRAND", "The kill cost you max HP, for good.", "In a real fight it also gives you his power.", "[F] Continue"]);
const PAGE_MERCY = say(["MERCY", "You spared him and kept all your HP.", "In a real fight he leaves you a gift.", "[F] Continue"]);
// The powers lesson (2 pages, after the brand or mercy page): testers never used powers because nothing told them. What is on the pages: R and a tap of E are
// tools/powers/runtime.js (the energy pool is 20, a deathblow gives 10 back), the altar picks the three slots (tools/loadout). Practice: no powers in the tutorial.
const PAGE_POWERS_1 = say(["POWERS", "Every boss you beat leaves you a power.", "Pick up to three at the altar in the hub.", "[F] Continue"]);
const PAGE_POWERS_2 = say(["ENERGY", "Powers cost energy, shown bottom left.", "A deathblow gives some back.", "[F] Continue"]);
// The practice page, before the fight: three random powers are the player's for this fight (the script below picks them at step 25).
const PAGE_TRY = say(["POWERS TO TRY", "Three are yours for this fight.", "Press R to use one. Tap E to switch.", "[F] Continue"]);
// What the practice hands out, in slot order (the user's pick, 2026-12-12): a parry, a heal and a heavy hit.
const TRY = ["pistol_parry", "bloom", "flame_attack"];
// His death by HP (not by a deathblow) skips the lesson: he bursts into petals and, with no brand coming, the tutorial cannot finish.
const HP_FLOOR = "Tutorial HP floor";
const HP_FLOOR_JS = `// Tutorial HP floor (tools/tutorial/build.js): in the tutorial only a deathblow takes the Samurai's life. Anything else that empties his HP leaves him at 1
// and fills his posture bar just past full, so Combat_Shared breaks it and the deathblow opens.
if (runtimeScene.getName() === "Tutorial_Level") {
  const player = runtimeScene.getObjects("Player")[0];
  if (player && !player.getVariables().get("IsDeathblow").getAsBoolean()) {
    for (const boss of runtimeScene.getObjects("Samurai_NPC")) {
      const v = boss.getVariables();
      if (v.get("Lives").getAsNumber() > 0 && v.get("Health").getAsNumber() < 1) {
        v.get("Health").setNumber(1);
        if (!v.get("IsPostureBroken").getAsBoolean()) v.get("Posture").setNumber(v.get("MaxPosture").getAsNumber() + 1); // (+1: the recovery event may take a hair off first)
      }
    }
  }
}`;

// The curse lesson's pages (its events are in the scene; this sets only their text), keyed by the step their event goes to.
const CURSE_PAGES = {
  21: say(["THE CURSE", "At 0 HP you lose one of your 5 lives", "and get back up cursed, with less max HP.", "[F] Continue"]),
  22: say(["THE CURSE", "A DEATHBLOW lifts one curse stack and heals you.", "Lose your last life and the fight is lost.", "[F] Continue"]),
  24: say(["DESPERATION", "Each curse stack gives you a little more time to deflect.", "Your blade flashes teal when that saved you.", "[F] Continue"]),
};

const C = "Tutorial choice";   // every comment of this lesson starts with it, so a rerun replaces the lesson
const lesson = [
  L.comment(C + ", start: his posture breaks on his last life (his posture can break only once he fights, step 7). Once the player has finished their swing, roll, hit or deathblow, freeze them (controls locked, idle pose) and show the first page. HoldVictory keeps the fade back to the hub away until the lesson is over."),
  L.standard([step(7), L.cond("BooleanObjectVariable", ["Samurai_NPC", "IsPostureBroken", "True", ""]), L.cond("NumberObjectVariable", ["Samurai_NPC", "Lives", "<=", "1"]),
    pflag("IsAttacking", "False"), pflag("IsRolling", "False"), pflag("IsLunging", "False"), pflag("IsHurt", "False"), pflag("IsDeflecting", "False"), pflag("IsDeathblow", "False")],
  [lock("True"), ...idle, toStep(30), timer, hold(1), text(PAGE_CHOICE)]),
  L.comment(C + ", his kneel waits: while the page is up or the choice is open (steps 30 to 32), and while he is spared (34), his stun does not run out (Combat_Shared's StunTimer and his sheet's KneelTimer are held at zero)."),
  L.standard([L.cond("NumberVariable", ["TutStep", ">=", "30"]), L.cond("NumberVariable", ["TutStep", "<=", "34"]), L.cond("BooleanObjectVariable", ["Samurai_NPC", "IsPostureBroken", "True", ""])],
    [L.act("ResetObjectTimer", ["Samurai_NPC", '"StunTimer"']), L.act("ResetObjectTimer", ["Samurai_NPC", '"KneelTimer"'])]),
  L.comment(C + ", page read: F (after a second, so a mashed key does not skip it) gives the player their controls back to choose. The deathblow and the mercy prompt work as in a real fight."),
  L.standard([step(30), ...read], [toStep(32), timer, lock("False"), text(PROMPT_CHOOSE)]),
  L.comment(C + ", spared: E was held through (Combat_Shared's Mercy script sets Player.SparedBoss and plays his farewell). Wait for it to end."),
  L.standard([step(32), pflag("SparedBoss", "True")], [toStep(34), timer, text('""')]),
  L.comment(C + ", killed: the deathblow took his last life. Wait for the brand."),
  L.standard([step(32), dead], [toStep(33), timer, text('""')]),
  L.comment(C + ", killed early: the player cut him down before the lesson could start (step 7). Hold the fade back and wait for the brand."),
  L.standard([step(7), dead], [toStep(33), timer, hold(1), text('""')]),
  L.comment(C + ", the brand page: the brand has taken its max HP (BrandFraction above 0: the tutorial starts with none) and the deathblow is over. Freeze the player and say what the brand did."),
  L.standard([step(33), L.cond("NumberObjectVariable", ["Player", "BrandFraction", ">", "0"]), pflag("IsDeathblow", "False")], [lock("True"), ...idle, toStep(35), timer, text(PAGE_BRAND)]),
  L.comment(C + ", the mercy page: his farewell is over (he is gone)."),
  L.standard([step(34), L.cond("SceneInstancesCount", ["", "Samurai_NPC", "=", "0"])], [toStep(36), timer, text(PAGE_MERCY)]),
  L.comment(C + ", the brand or mercy page read: F shows the first powers page (the player stays frozen)."),
  L.standard([L.cond("NumberVariable", ["TutStep", ">=", "35"]), L.cond("NumberVariable", ["TutStep", "<=", "36"]), ...read], [toStep(37), timer, text(PAGE_POWERS_1)]),
  L.comment(C + ", powers page 1 read: F shows page 2 (R uses a power, a tap of E switches, energy)."),
  L.standard([step(37), ...read], [toStep(38), timer, text(PAGE_POWERS_2)]),
  L.comment(C + ", the last page read: F ends the tutorial. The fade back to the hub may start (HoldVictory 0)."),
  L.standard([step(38), ...read], [toStep(8), timer, lock("False"), hold(0), text('"Tutorial complete."')]),
];

// 0. The practice powers (step 25, between the curse lesson and the fight). The curse lesson's last page (step 24) now leads here; the old event that gave the player their
// controls back and woke the fight text moves to step 25. Rerunning finds it in its new place.
const PRACTICE = "Tutorial powers";
const PRACTICE_JS = `// Tutorial powers (tools/tutorial/build.js): when the practice page comes up (TutStep 25), the three practice powers go into the loadout globals and the powers script (tools/powers/runtime.js) works in this scene from then on.
if (!runtimeScene.__tutorialPowers && runtimeScene.getVariables().has("TutStep") && runtimeScene.getVariables().get("TutStep").getAsNumber() === 25) {
  const g = runtimeScene.getGame().getVariables();
  ${JSON.stringify(TRY)}.forEach((id, i) => g.get("LoadoutSlot" + (i + 1)).setString(id));
  runtimeScene.__tutorialPowers = true;
}`;

const fight = L.readJson("layouts/samurai_fight.json"), tut = L.readJson("layouts/tutorial_level.json");
const bow = fight.objects.find(o => o.name === "Samurai_NPC").animations.find(a => a.name === "Samurai_Bow");
if (!bow) throw new Error("the fight's Samurai has no Samurai_Bow");
const sam = tut.objects.find(o => o.name === "Samurai_NPC");
sam.animations = sam.animations.filter(a => a.name !== "Samurai_Bow").concat([JSON.parse(JSON.stringify(bow))]);

// 2. HoldVictory, and the Boss beaten script's wait.
for (const v of L.variables({ HoldVictory: 0 })) if (!tut.variables.some(x => x.name === v.name)) tut.variables.push(v);
const WAIT = 'if (runtimeScene.getVariables().has("HoldVictory") && runtimeScene.getVariables().get("HoldVictory").getAsNumber() === 1) return; // A lesson page is up (the tutorial\'s choice): wait for it.';
const cs = L.readJson("externalEvents/combat_shared.json");
let waits = 0;
(function walk(list) { for (const e of list) {
  if (e.type === "BuiltinCommonInstructions::JsCode" && Array.isArray(e.inlineCode) && e.inlineCode.some(l => l.includes("JustBeaten"))) {
    e.inlineCode = e.inlineCode.filter(l => !l.includes('"HoldVictory"'));
    const at = e.inlineCode.findIndex(l => l.trim() === "if (!st.seen) return;");
    if (at >= 0) { e.inlineCode.splice(at + 1, 0, WAIT); waits++; }
  }
  if (e.events) walk(e.events);
} })(cs.events);
if (waits !== 1) throw new Error("the Boss beaten script was not found once (" + waits + ")");
// The HP floor goes right before the life loss, after everything that damages him.
let floors = 0;
(function walk(list) {
  L.removeBlocks(list, [HP_FLOOR]);
  const at = list.findIndex(e => L.isComment(e, "Enemy loses a life at 0 HP"));
  if (at >= 0) { list.splice(at, 0, L.comment(HP_FLOOR + ": before the life is taken, so a sword hit or a power (Flame attack) cannot kill the tutorial's Samurai."), L.jsEvent(HP_FLOOR_JS)); floors++; }
  for (const e of list) if (e.events) walk(e.events);
})(cs.events);
if (floors !== 1) throw new Error("the life loss event was not found once (" + floors + ")");
L.writeJson("externalEvents/combat_shared.json", cs);

// 3. The lesson, in place of the old deathblow hint and "he is dead" events.
const ev = tut.events;
L.removeBlocks(ev, [C, "Tutorial step 7, the fight: once his posture breaks", "Tutorial step 7 done:"]);
const at = ev.findIndex(e => L.isComment(e, "Tutorial step 7, the fight: posture not broken"));
if (at < 0) throw new Error("the step 7 fight hints event is not in Tutorial_Level");
ev.splice(at + 2, 0, ...lesson);
// The curse lesson's page texts.
let pages = 0;
(function walk(list) { for (const e of list) {
  const to = (e.actions || []).find(x => x.type.value === "SetNumberVariable" && x.parameters[0] === "TutStep");
  const say = (e.actions || []).find(x => x.type.value.endsWith("SetValue") && x.parameters[0] === "Tutorial_Prompt");
  if (to && say && CURSE_PAGES[to.parameters[2]]) { say.parameters[3] = CURSE_PAGES[to.parameters[2]]; pages++; }
  if (e.events) walk(e.events);
} })(ev);
if (pages < 3) throw new Error("the curse lesson's pages were not found (" + pages + ")");
// 4. The practice powers: step 24's page now leads to step 25 (the practice page, the player still frozen); F there gives the controls back and wakes the fight text.
const isStep = (e, n) => e.type === "BuiltinCommonInstructions::Standard" && JSON.stringify(e.conditions).includes('"TutStep","=","' + n + '"');
const had = ev.findIndex(e => L.isComment(e, PRACTICE + ", the page read"));
let fightActions = null;
if (had >= 0) { fightActions = JSON.parse(JSON.stringify(ev[had + 1].actions)); L.removeBlocks(ev, [PRACTICE]); }
const i24 = ev.findIndex(e => isStep(e, 24) && JSON.stringify(e.actions).includes("Tutorial_Prompt"));
if (i24 < 0) throw new Error("the curse lesson's step 24 event is not in Tutorial_Level");
if (!fightActions) { fightActions = JSON.parse(JSON.stringify(ev[i24].actions)); if (!JSON.stringify(fightActions).includes('"TutStep","=","6"')) throw new Error("the step 24 event does not go to step 6"); }
ev[i24].actions = [lock("True"), toStep(25), timer, text(PAGE_TRY)];
ev.splice(i24 + 1, 0,
  L.comment(PRACTICE + ", the page read: F (after a second) gives the controls back and starts the fight, as the curse lesson's last page used to."),
  L.standard([step(25), ...read], fightActions),
  L.comment(PRACTICE + ", the powers: the moment the practice page comes up, three random ones go into the loadout and the powers script runs in this scene."),
  L.jsEvent(PRACTICE_JS));
// 4b. He is restored as the fight starts (step 25), so step 6 only wakes him: after 4 s, or at once if hit.
const FIX = "Tutorial fixes";
L.removeBlocks(ev, [FIX]);
const restore = [["MaxPosture", "Variable(TutMaxPosture)"], ["Posture", "0"], ["Health", "Samurai_NPC.Variable(MaxHealth)"]];
const restores = a => a.parameters[0] === "Samurai_NPC" && restore.some(r => r[0] === a.parameters[1]) && a.type.value === "SetNumberObjectVariable";
const go = ev.find(e => isStep(e, 25));
go.actions = go.actions.filter(a => !restores(a)).concat(restore.map(([n, v]) => L.act("SetNumberObjectVariable", ["Samurai_NPC", n, "=", v])));
const i6 = ev.findIndex(e => isStep(e, 6));
if (i6 < 0) throw new Error("the step 6 event is not in Tutorial_Level");
ev[i6].actions = ev[i6].actions.filter(a => !restores(a));
ev.splice(i6 + 1, 0,
  L.comment(FIX + ", hit before the 4 seconds: wake him at once, keeping the damage."),
  L.standard([step(6), L.cond("NumberObjectVariable", ["Samurai_NPC", "Health", "<", "Samurai_NPC.Variable(MaxHealth)"])], JSON.parse(JSON.stringify(ev[i6].actions))));
// 4c. Step 4 waits for his appear animation; if something cut it off, the text would stay on "The Samurai." for good.
const i4 = ev.findIndex(e => isStep(e, 4));
if (i4 < 0) throw new Error("the step 4 event is not in Tutorial_Level");
// Something else must not swap his appear animation: the finish above fires on whatever animation ends, so a short one would cut the appearance off.
ev.splice(i4, 0,
  L.comment(FIX + ", step 4 guard: while he appears, any other animation is put back to Samurai_Petal_Gather."),
  L.standard([step(4), L.cond("AnimatableCapability::AnimatableBehavior::Name", ["Samurai_NPC", "Animation", "!=", '"Samurai_Petal_Gather"'])],
    [L.act("AnimatableCapability::AnimatableBehavior::SetName", ["Samurai_NPC", "Animation", "=", '"Samurai_Petal_Gather"']), L.act("AnimatableCapability::AnimatableBehavior::PlayAnimation", ["Samurai_NPC", "Animation"])]));
ev.splice(i4 + 3, 0,
  L.comment(FIX + ", step 4 failsafe: 4 seconds after he began to appear, carry on even if the animation never ended."),
  L.standard([step(4), L.cond("CompareObjectTimer", ["Player", '"TutTimer"', ">=", "4"])], JSON.parse(JSON.stringify(ev[i4 + 2].actions))));
L.writeJson("layouts/tutorial_level.json", tut);
// 5. The Pistol parry clock (the fight's own, tools/powers/clocks/samurai.js) in the tutorial Samurai's sheet. Without it no shot there counts as timed.
const samSheet = L.readJson("externalEvents/tutorial_samurai_boss.json");
L.removeBlocks(samSheet.events, ["Pistol parry clock:"]);
const clock = fs.readFileSync(path.join(__dirname, "..", "powers", "clocks", "samurai.js"), "utf8").replace(/\r\n/g, "\n").split("\n").filter(l => !/^\/\//.test(l)).join("\n");
samSheet.events.splice(1, 0, L.comment("Pistol parry clock: the Samurai says how long until his coming strike (boss.__strikeIn), for the powers in Combat_Shared."),
  L.jsEvent("// Generated by tools/tutorial/build.js from tools/powers/clocks/samurai.js. Edit that and rebuild.\n" + clock));
L.writeJson("externalEvents/tutorial_samurai_boss.json", samSheet);
console.log("Tutorial choice lesson written (" + lesson.length + " events)");
