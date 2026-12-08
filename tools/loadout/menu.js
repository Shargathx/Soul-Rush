// The altar's loadout menu: its rules, as plain functions (docs/design-brand-mercy.md, phase 4). tools/hub/build.js copies them into the hub's
// interactions script as text (together with tidy and equip from tools/powers/powers.js, which they call), so they use nothing from outside; the
// tests run these same functions. The screen itself (the slots, the picker, the keys and the mouse) is tools/loadout/hubmenu.js.
//
// Slots: 0 to 2 are the three active slots (R), slot 3 is the dodge slot (Space). The screen shows the four slots; opening one shows its choices:
// "nothing" (or the roll, for the dodge) and every power of that kind the player owns AND that is built. A power already in ANOTHER slot is shown
// with that slot and cannot be picked there (the user, 2026-12-08: picking it used to empty the other slot without a word); empty that slot first.

// (As a module, equip comes from powers.js; in the hub script it is a function of the same name copied in next to these.)
const equip = typeof require !== "undefined" ? require("../powers/powers.js").equip : undefined;

function candidates(powers, ownedIds, row) {
  const kind = row === 3 ? "dodge" : "active";
  const out = [row === 3 ? "roll" : ""];
  for (const p of powers) if (p.kind === kind && p.built && ownedIds.indexOf(p.id) >= 0) out.push(p.id);
  return out;
}

// The picker's list for a slot: each choice with its name, and the OTHER active slot it already sits in (-1 if none: it can be picked).
function pickList(powers, loadout, ownedIds, slot) {
  const by = {};
  for (const p of powers) by[p.id] = p;
  return candidates(powers, ownedIds, slot).map(function (id) {
    const other = slot === 3 || !id ? -1 : loadout.slots.indexOf(id);
    return { id: id, name: by[id] ? by[id].name : id === "roll" ? "Roll" : "Empty", other: other === slot ? -1 : other, current: (slot === 3 ? loadout.dodge : loadout.slots[slot]) === id };
  });
}

// The loadout after picking id for a slot. A power in another slot is refused (the loadout comes back unchanged).
function choose(powers, loadout, ownedIds, slot, id) {
  if (candidates(powers, ownedIds, slot).indexOf(id) < 0) return loadout;
  if (slot !== 3 && id && loadout.slots.indexOf(id) >= 0 && loadout.slots.indexOf(id) !== slot) return loadout;
  return equip(powers, loadout, ownedIds, slot === 3 ? "dodge" : slot, id);
}

// Up to two capitals for a power's ring: "Pistol parry" is PP, "Requiem" is R.
function initials(name) {
  return name.split(" ").filter(Boolean).slice(0, 2).map(function (w) { return w.charAt(0).toUpperCase(); }).join("");
}

// Where a power came from, for the line under the slots. labels: a gate's scene to its boss's name (from tools/hub/hub.js).
function sourceLine(power, labels) {
  const s = power ? power.source || {} : {};
  if (s.brand) return "The Brand tree, tier " + s.brand;
  if (s.mercy) return "The Mercy tree, tier " + s.mercy;
  if (s.kill) return "Taken from " + (labels[s.kill] || s.kill) + ", slain";
  if (s.spare) return "A gift from " + (labels[s.spare] || s.spare) + ", spared";
  if (s.bonus === "Cat_Friend") return "The Cat's friendship";
  if (s.bonus === "Samurai_Petal") return "The Samurai's petals";
  return "";
}

if (typeof module !== "undefined") module.exports = { candidates, pickList, choose, initials, sourceLine };
