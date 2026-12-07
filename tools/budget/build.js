// Phase 2 of docs/design-brand-mercy.md: the HP budget. Close GDevelop first. Usage: node tools/budget/build.js
// Safe to run again (it changes nothing the second time). It
//   1. declares the Player's budget variables (BrandBudget, HpFloorPercent, BrandFraction, SacrificeHP, BreachDeath);
//   2. puts the Brand budget script (budget.js) into Combat_Shared right after the scene start event;
//   3. changes the curse events there: a life lost now takes max HP by the new formula (brands and curse stacks, never below the
//      floor) and a curse stack that would breach the floor is fatal; the deathblow clears ONE stack, not all of them; the Alt debug
//      key uses the same formula; and a new event takes "sacrificed" HP off directly (rally cannot win it back).
const fs = require("fs");
const path = require("path");
const L = require("../bosses/lib.js");

const P = "Player.Variable";
// The HP floor, as a percent of the base. A curse stack that would take max HP below it ends the run (the early bad ending). The curse
// compounds (each stack 15% of the max HP left), so the floor is high: at N = 6, 0 to 3 brands survive 4 stacks (all 5 lives), 4 brands 3,
// 5 brands 2 and 6 brands 1. Raised from 10 on 2026-12-07, when the curse began to compound (at 10 no stack could breach it).
const HP_FLOOR = 32;
const FLOOR = `${P}(BaseMaxHealth) * ${P}(HpFloorPercent) / 100`;
// Max HP with the brands' loss and `stacks` curse stacks, never below the floor. The brands take a fixed share of the base; each curse
// stack takes CursePercent of the max HP that is left (they compound: 100, 85, 72, 61, 52), so the bar never gets very short.
const CURSED = stacks => `${P}(BaseMaxHealth) * (1 - ${P}(BrandFraction)) * pow(1 - ${P}(CursePercent) / 100, ${stacks})`;
const maxAfter = stacks => `max(${FLOOR}, round(${CURSED(stacks)}))`;
// The formulas this build wrote before (the curse took CursePercent of the BASE each stack): replaced on a rerun.
const linearAfter = stacks => `max(${FLOOR}, round(${P}(BaseMaxHealth) * (1 - ${P}(BrandFraction) - (${stacks}) * ${P}(CursePercent) / 100)))`;
const OLD_BREACH = `${P}(BaseMaxHealth) * (1 - ${P}(BrandFraction) - ${P}(CurseStacks) * ${P}(CursePercent) / 100)`;
const OLD_LIFE_MAX = `max(1, ${P}(MaxHealth) - ${P}(BaseMaxHealth) * ${P}(CursePercent) / 100)`;
const OLD_ALT_MAX = `max(1, ${P}(BaseMaxHealth) * (1 - 4 * ${P}(CursePercent) / 100))`;

const SCRIPT_COMMENT = "Brand budget: on the first frame of a fight, the brands the player has earned take max HP (BrandBudget / N each, never below the HP floor) and the Cat's mercy adds a life. Not in the tutorial. The curse stacks of this fight work on top of it. It also sets BrandStep, the brand a kill in this fight gives at once (a hub gate's fight, or the tutorial as practice).";
const BREACH_COMMENT = "Curse breach: a curse stack that takes max HP below the HP floor (HpFloorPercent of the base) is fatal. The life count is set to 0, so the last-life-gone event below plays the death, and BreachDeath marks it for the ending. (A player with many brands cannot afford many curse stacks.)";
const SACRIFICE_COMMENT = "Sacrificed HP: a power that pays in HP sets Player.SacrificeHP. The HP comes off at once, never kills (at least 1 is left), and is not written into the rally pool, so rally cannot win it back. It is added up in SacrificedOwed so Bloom cannot mend it either. The deathblow's refill still restores it.";

// 1. The Player's variables.
const project = L.readJson("Soul Rush.json");
const player = project.objects.find(o => o.name === "Player");
const add = L.variables({ BrandBudget: 60, HpFloorPercent: HP_FLOOR, BrandFraction: 0, SacrificeHP: 0, SacrificedOwed: 0, BreachDeath: false, BrandStep: 0, BrandDue: 0 });
for (const v of add) if (!player.variables.some(x => x.name === v.name)) player.variables.push(v);
player.variables.find(x => x.name === "HpFloorPercent").value = HP_FLOOR;   // kept in step with HP_FLOOR on a rerun
L.writeJson("Soul Rush.json", project);

// 2 and 3. The events.
const cs = L.readJson("externalEvents/combat_shared.json");
const isComment = L.isComment;
const setNum = (e, name, op) => (e.actions || []).find(a => a.type.value === "SetNumberObjectVariable" && a.parameters[1] === name && (!op || a.parameters[2] === op));
const walk = (events, fn) => { for (const e of events) { fn(e); if (e.events) walk(e.events, fn); } };

// The script event: replace an earlier copy, then put it right after the scene start event (a comment and a standard event).
L.removeBlocks(cs.events, "Brand budget:");
// The scenes whose kill is a brand: the hub's boss gates, worked out as the hub does (a gate with a scene that is not sealed).
const HUB = require("../hub/hub.js");
const brandScenes = HUB.gates.filter(g => g.scene && g.state !== "locked").map(g => g.scene);
const budgetCode = fs.readFileSync(path.join(__dirname, "budget.js"), "utf8").replace("const BRAND_SCENES = [];", "const BRAND_SCENES = " + JSON.stringify(brandScenes) + ";");
if (!budgetCode.includes(JSON.stringify(brandScenes))) throw new Error("budget.js has no BRAND_SCENES line to fill in");
L.insertAfter(cs.events, "Scene start: remember", [L.comment(SCRIPT_COMMENT), L.jsEvent(budgetCode)], "the scene start event is not in Combat_Shared");

// The brand of a kill, at once: the deathblow cut that takes a boss's LAST life sets BrandDue (BrandStep: 0 where a kill is no brand), and
// the curse removal event adds it to BrandFraction before it works out max HP, so the HP bar shrinks in the frame the HP refills.
const KILL_COMMENT = "Brand of the kill: this cut takes the boss's last life (it is not spared), so the player takes a brand now: BrandDue is the brand's share of max HP (BrandStep, set by the Brand budget script: 0 where a kill is no brand). The curse removal event applies it when the life wisps arrive.";
let cutDone = false, dueDone = false;
walk(cs.events, e => {
  if (e.type !== "BuiltinCommonInstructions::Standard") return;
  const c = JSON.stringify(e.conditions || []);
  if (c.includes('"IsDeathblow","True"') && c.includes('"DeathblowStep","=","1"') && (e.actions || []).some(a => a.parameters[0] === "Enemy" && a.parameters[1] === "Health" && a.parameters[3] === "0")) {
    L.removeBlocks(e.events, "Brand of the kill:");
    e.events.push(L.comment(KILL_COMMENT), L.standard([L.cond("NumberObjectVariable", ["Enemy", "Lives", "<=", "1"])], [L.act("SetNumberObjectVariable", ["Player", "BrandDue", "=", `${P}(BrandStep)`])], []));
    cutDone = true;
  }
  if ((e.conditions || []).some(k => k.type.value === "BooleanObjectVariable" && k.parameters[1] === "DeathblowLanded")) {
    e.actions = e.actions.filter(a => !(a.type.value === "SetNumberObjectVariable" && a.parameters[1] === "BrandDue") && !(a.type.value === "SetNumberObjectVariable" && a.parameters[1] === "BrandFraction"));
    const at = e.actions.findIndex(a => a.type.value === "SetNumberObjectVariable" && a.parameters[1] === "MaxHealth");
    if (at < 0) return;
    e.actions.splice(at, 0, L.act("SetNumberObjectVariable", ["Player", "BrandFraction", "+", `${P}(BrandDue)`]), L.act("SetNumberObjectVariable", ["Player", "BrandDue", "=", "0"]));
    dueDone = true;
  }
});
if (!cutDone || !dueDone) throw new Error("the deathblow cut or the curse removal event was not found: " + JSON.stringify({ cutDone, dueDone }));

let changed = { life: false, removal: false, alt: false, sacrifice: false };
walk(cs.events, e => {
  if (e.type !== "BuiltinCommonInstructions::Standard") return;
  // A life lost.
  const lifeMax = setNum(e, "MaxHealth", "=");
  if (lifeMax && [OLD_LIFE_MAX, linearAfter(`${P}(CurseStacks) + 1`), maxAfter(`${P}(CurseStacks) + 1`)].includes(lifeMax.parameters[3]) && (e.actions || []).some(a => a.type.value === "SetNumberObjectVariable" && a.parameters[1] === "Lives" && a.parameters[2] === "-")) {
    lifeMax.parameters[3] = maxAfter(`${P}(CurseStacks) + 1`);
    const breachAt = e.events.findIndex(k => isComment(k, "Curse breach:"));
    if (breachAt >= 0) { const c = e.events[breachAt + 1].conditions.find(k => k.type.value === "BuiltinCommonInstructions::CompareNumbers"); if (c && [OLD_BREACH, CURSED(`${P}(CurseStacks)`)].includes(c.parameters[0])) c.parameters[0] = CURSED(`${P}(CurseStacks)`); }
    if (breachAt < 0) {
      const breach = L.standard(
        [L.cond("BuiltinCommonInstructions::CompareNumbers", [CURSED(`${P}(CurseStacks)`), "<", `${FLOOR} - 0.001`])],
        [L.act("SetNumberObjectVariable", ["Player", "Lives", "=", "0"]), L.act("SetBooleanObjectVariable", ["Player", "BreachDeath", "True", ""])], []);
      e.events.unshift(L.comment(BREACH_COMMENT), breach);
    }
    changed.life = true;
  }
  // The deathblow clears one stack.
  if ((e.conditions || []).some(c => c.type.value === "BooleanObjectVariable" && c.parameters[1] === "DeathblowLanded")) {
    const m = setNum(e, "MaxHealth", "="), c = setNum(e, "CurseStacks", "=");
    if (m && c && [`${P}(BaseMaxHealth)`, linearAfter(`max(0, ${P}(CurseStacks) - 1)`), maxAfter(`max(0, ${P}(CurseStacks) - 1)`)].includes(m.parameters[3])) {
      m.parameters[3] = maxAfter(`max(0, ${P}(CurseStacks) - 1)`);
      c.parameters[3] = `max(0, ${P}(CurseStacks) - 1)`;
      changed.removal = true;
    }
  }
  // The Alt debug key's "on" event.
  const alt = setNum(e, "MaxHealth", "=");
  if (alt && (e.conditions || []).some(c => JSON.stringify(c).includes("LAlt")) && [OLD_ALT_MAX, linearAfter("4"), maxAfter("4")].includes(alt.parameters[3])) { alt.parameters[3] = maxAfter("4"); changed.alt = true; }
});

// The comments that describe the changed events.
for (const e of cs.events) {
  if (isComment(e, "Player loses a life:")) e.comment = "Player loses a life: applies the curse (one more CurseStacks; max HP is the base less the brands' share, then less CursePercent of what is left for each curse stack, never below the HP floor), clears rally and posture, and starts respawn invulnerability. On the last life, or when the stack breaches the floor, the player dies instead.";
  if (isComment(e, "Curse removal:")) e.comment = "Curse removal: the deathblow sets Player.DeathblowLanded. This takes the brand of a kill (BrandDue, set by the cut that took a boss's last life) into BrandFraction, clears ONE curse stack and gives its max HP back (the brands' loss stays), refills HP, and clears rally.";
}
// The sacrificed HP event goes right after the curse removal event (its comment, then the event).
L.removeBlocks(cs.events, "Sacrificed HP:");
const removalAt = cs.events.findIndex(x => isComment(x, "Curse removal:"));
if (removalAt >= 0) {
  cs.events.splice(removalAt + 2, 0, L.comment(SACRIFICE_COMMENT), L.standard(
    [L.cond("NumberObjectVariable", ["Player", "SacrificeHP", ">", "0"])],
    [L.act("SetNumberObjectVariable", ["Player", "SacrificedOwed", "+", `min(${P}(SacrificeHP), max(0, ${P}(Health) - 1))`]), L.act("SetNumberObjectVariable", ["Player", "Health", "=", `max(1, ${P}(Health) - ${P}(SacrificeHP))`]), L.act("SetNumberObjectVariable", ["Player", "SacrificeHP", "=", "0"])], []));
  changed.sacrifice = true;
}
for (const e of cs.events) {
  if (isComment(e, "Deathblow:")) e.comment = e.comment.replace("and the curse lifts as the life wisps reach the player", "and one curse stack lifts as the life wisps reach the player");
  if (isComment(e, "Deathblow glow:")) e.comment = e.comment.replace("the curse lifts and HP refills", "one curse stack lifts and HP refills");
}
if (Object.values(changed).some(v => !v)) throw new Error("an event was not found or already differs: " + JSON.stringify(changed));
L.writeJson("externalEvents/combat_shared.json", cs);
console.log("Brand budget written; the curse events changed:", Object.keys(changed).join(", "));
