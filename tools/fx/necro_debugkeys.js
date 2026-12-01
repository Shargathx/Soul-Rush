// The Necromancer's debug keys on the bosses' shared numpad layout (tools/debugkeys/build.js, DEBUG_KEYS.md). Close GDevelop first.
// Safe to run again. Usage: node tools/fx/necro_debugkeys.js
//   Numpad 0  debug idle on or off: he stands where he is (no drifting, no spell of his own, no nova or blink in answer, no new skeletons);
//             he can still be hit, staggered and posture-broken; a move key casts that one spell, then he stands again
//   Numpad 1-7 his spells (bolt, fan, rain, eruption, nova, blink, skull swarm), Numpad 8 a skeleton; each from Neutral, as before
//   Numpad +  his dodge: the blink
//   Numpad -  take a life, F3 hitboxes, F5 restart: shared by every fight (Combat_Shared), so his own Numpad 9 and F3 events go
const L = require("../bosses/lib.js");

const SHEET = "externalEvents/necromancer_boss.json", LAYOUT = "layouts/boss_necromancer.json";
const J = x => JSON.stringify(x);
const isComment = e => e.type === "BuiltinCommonInstructions::Comment";
const keyIs = (e, k) => (e.conditions || []).some(c => c.type.value === "KeyFromTextJustPressed" && c.parameters[1] === "\"" + k + "\"");
const pressed = k => L.cond("KeyFromTextJustPressed", ["", "\"" + k + "\""]);
const either = (a, b) => ({ type: { value: "BuiltinCommonInstructions::Or" }, parameters: [], subInstructions: [pressed(a), pressed(b)] });
const idleOff = () => L.cond("NumberObjectVariable", ["Necromancer", "DebugIdle", "=", "0"]);
const hasIdleOff = e => (e.conditions || []).some(c => c.type.value === "NumberObjectVariable" && c.parameters[1] === "DebugIdle");
const MARK = "(tools/fx/necro_debugkeys.js)";

// The variable.
const scene = L.readJson(LAYOUT);
const necro = scene.objects.find(o => o.name === "Necromancer");
if (!necro.variables.some(v => v.name === "DebugIdle")) necro.variables.push(...L.variables({ DebugIdle: 0 }));
L.writeJson(LAYOUT, scene);

const sheet = L.readJson(SHEET);
const group = sheet.events.find(e => e.type === "BuiltinCommonInstructions::Group" && e.name === "Necromancer: neutral (facing, distance, choosing a spell)");
if (!group) throw new Error("his neutral group is not in " + SHEET);
const ev = group.events;
// 1. Debug idle stops everything he starts on his own from Neutral: the drift, the nova and the blink in answer, the rotation.
const starts = [
  e => /Necromancer\.Variable\(KeepFar\)|Necromancer\.Variable\(KeepNear\)/.test(J(e.conditions)),
  e => /CrowdTime/.test(J(e.conditions)) && /NovaTimer/.test(J(e.conditions)),
  e => /BlinkTimer/.test(J(e.conditions)),
  e => /ActionTimer/.test(J(e.conditions)) && e.conditions.some(c => c.parameters[1] === "Code")
];
let gated = 0;
for (const e of ev) if (!isComment(e) && starts.some(f => f(e)) && !hasIdleOff(e)) { e.conditions.push(idleOff()); gated++; }
// 2. His own Numpad 9 (0 HP) and F3 go: Combat_Shared's Numpad - and F3 do the same in every fight.
for (const k of ["Numpad9", "F3"]) for (let i = ev.findIndex(e => keyIs(e, k)); i >= 0; i = ev.findIndex(e => keyIs(e, k))) {
  const c = i > 0 && isComment(ev[i - 1]) && /^Debug: F3/.test(ev[i - 1].comment) ? 1 : 0; ev.splice(i - c, 1 + c);
}
// 3. Numpad + (his dodge, the blink) and Numpad 0 (debug idle), replaced on every run.
for (let i = ev.length - 1; i >= 0; i--) if (isComment(ev[i]) && String(ev[i].comment).endsWith(MARK)) ev.splice(i, 2);
const blink = ev.find(e => keyIs(e, "Numpad6"));
if (!blink) throw new Error("his Numpad6 (blink) event is not there");
const plus = JSON.parse(J(blink));
plus.conditions = plus.conditions.filter(c => c.type.value !== "KeyFromTextJustPressed").concat([either("Add", "NumpadAdd")]);
const last = ev.findIndex(e => keyIs(e, "Numpad7"));
ev.splice(last + 1, 0,
  L.comment("Debug, Numpad +: his dodge, the blink to the far side (like Numpad 6). Remove before release. " + MARK), plus,
  L.comment("Debug, Numpad 0: debug idle on or off. While idle he stands (no drifting, no spell of his own, no nova or blink in answer, no new skeletons); he can still be hit, staggered and posture-broken, and a move key casts that one spell. Remove before release. " + MARK),
  L.standard([pressed("Numpad0")], [L.act("SetNumberObjectVariable", ["Necromancer", "DebugIdle", "=", "1 - Necromancer.Variable(DebugIdle)"])], []));
// 4. The key list in the comment over his keys.
const head = ev.find(e => isComment(e) && /^Debug keys \(Combat_Shared/.test(e.comment));
if (head) head.comment = "Debug keys (Combat_Shared's DEBUG_KEYS switch turns them off), on the bosses' shared numpad layout: Numpad1 bolt, Numpad2 fan, Numpad3 rain, Numpad4 eruption, Numpad5 nova, Numpad6 blink, Numpad7 skull swarm (any phase), Numpad8 a skeleton (in the Skeletons script), Numpad + the blink (his dodge), Numpad 0 debug idle. Numpad - (take a life), F3 (hitboxes) and F5 (restart) are Combat_Shared's, for every fight.";
L.writeJson(SHEET, sheet);
console.log("necro_debugkeys: DebugIdle gates " + gated + " more event(s); Numpad + and Numpad 0 written; his own Numpad 9 and F3 removed (Combat_Shared has them)");
