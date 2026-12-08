// The altar's talent trees (docs/design-brand-mercy.md, "The talent trees"): the data and the rules, as plain functions. Mercy on the left, Brand on the
// right: five tiers each, unlocked in order by the counts, and a tier VI choice at 6 (F on one takes it; taking another swaps, free). It only SHOWS what the counts give: the passives are
// always on by themselves, and an active (Requiem) is equipped on the loadout screen. Boss powers are not in the trees (the design). The screen itself is
// tools/loadout/hubtree.js. tools/hub/build.js copies TREE and these functions into the hub's interactions script as text, so they use nothing from
// outside; the tests run these same functions.

// icon: strokes, each a list of x, y pairs inside about -12..12.
const TREE = [
  { title: "MERCY", unit: "spared", count: "MercyCount", note: "Composure: active above 80% HP",
    nodes: [
      { id: "poise", name: "Poise", text: "Passive. Stamina comes back faster.",
        icon: [[-11, 7, -6, -1, 0, -4, 6, -1, 11, 7], [-8, -5, -4, -9, 4, -9, 8, -5], [0, -2, 0, 12]] },
      { id: "respite", name: "Respite", text: "Passive. A perfect deflect gives back some stamina and a dash charge.",
        icon: [[9, -4, 5, -9, -2, -10, -9, -4, -9, 4, -2, 10, 5, 9, 9, 6], [9, -12, 9, -4, 1, -4]] },
      { id: "steady_hand", name: "Steady hand", text: "Passive. The perfect deflect window is a little wider.",
        icon: [[0, -12, 0, 12], [-12, 0, 12, 0], [-6, -6, 6, 6], [6, -6, -6, 6]] },
      { id: "light_step", name: "Light step", text: "Passive. Dash charges recharge faster, and the roll costs less stamina.",
        icon: [[-10, 8, -7, -2, 1, -8, 11, -10, 7, 0, -1, 6, -10, 8], [-12, 12, 3, -2]] },
      { id: "grace", name: "Grace", text: "Passive. Hits cost 30% less of your posture.",
        icon: [[0, -12, 10, -7, 9, 4, 0, 13, -9, 4, -10, -7, 0, -12], [0, -5, 0, 6], [-4, -1, 4, -1]] }],
    choice: ["Kindred", "Halo"], choiceId: ["kindred", "halo"], choiceBuilt: [true, true],
    choiceText: ["4 perfect deflects fill a gauge; the next one sends a spared boss's spirit to strike. Up to 3 a fight.", "Composure works down to 50% HP, not 80%: all five passives stay on most of the time."] },
  { title: "BRAND", unit: "slain", count: "BrandCount", note: "Power taken from the fallen",
    nodes: [
      { id: "shadow_echo", name: "Shadow echo", text: "Passive. A shadow repeats each swing that hits, a second later.",
        icon: [[-10, 10, 5, -11], [-2, 12, 12, -7], [-12, 2, -7, -5]] },
      { id: "riposte", name: "Riposte", text: "Passive. A perfect melee deflect sends your shadow to counter.",
        icon: [[-11, 11, 11, -11], [-11, -11, 11, 11], [4, -11, 11, -11, 11, -4]] },
      { id: "requiem", name: "Requiem", text: "Active: equip it on the loadout screen. One great slash that can end a boss's life.",
        icon: [[-12, 8, -7, -6, 2, -11, 11, -6, 13, -1, 4, -5, -4, -1, -12, 8]] },
      { id: "projectile_return", name: "Projectile return", text: "Passive. Deflected arrows and blades fly back at the boss.",
        icon: [[-11, 0, 6, 0], [-4, -7, -11, 0, -4, 7], [8, -10, 12, -4, 12, 4, 8, 10]] },
      { id: "roll_deflect", name: "Roll deflect", text: "Passive. A perfectly timed deflect blocks the Samurai's grab.",
        icon: [[-9, 3, -9, -4, -3, -10, 4, -10, 10, -4, 10, 4, 3, 10], [7, 5, 3, 10, 9, 12], [-4, -4, 5, 5]] }],
    choice: ["Reap", "Soul Rush"], choiceId: ["reap", "soul_rush"], choiceBuilt: [true, true],   // (taking either calls the Shade: the powers themselves wait)
    choiceText: ["Spend a life to take a boss life outright. (The power itself is not built yet.)", "A dodge timed like a perfect deflect rips a soul shard; with 3, your next swing rushes through the boss. A perfect Wraith dash is free. No deflecting while you hold shards."] }
];
const TREE_TOP = 5;   // The row of the tier VI choice.

// The cursor { col: 0 Mercy | 1 Brand, row: 0..5, pick: 0 | 1 on row 5 } after a step. W/S go up and down a tree; A/D change trees,
// and on the choice row walk through all four diamonds.
function treeMove(cursor, dx, dy) {
  const c = { col: cursor.col, row: cursor.row, pick: cursor.pick };
  if (dy) c.row = (c.row + dy + TREE_TOP + 1) % (TREE_TOP + 1);
  if (dx && c.row === TREE_TOP) { const at = (c.col * 2 + c.pick + dx + 4) % 4; c.col = Math.floor(at / 2); c.pick = at % 2; }
  else if (dx) c.col = (c.col + 1) % 2;
  return c;
}

// A node's state from its tree's count: "unlocked", "next" (the one the next spare or kill gives) or "locked".
function treeState(row, count) { return row < count ? "unlocked" : row === count ? "next" : "locked"; }

// Whether a tier VI power can be taken now: its tree has 6 and the power is built.
function treeCanTake(tree, cursor, counts) { const t = tree[cursor.col]; return cursor.row === 5 && counts[cursor.col] >= 6 && !!t.choiceBuilt[cursor.pick]; }

// The name and line for the bar at the bottom. capstones: the ids of the tier VI powers taken, [Mercy's ("kindred", "halo" or empty), Brand's
// ("reap", "soul_rush" or empty)]. Each tree's tier VI opens at 6.
function treeInfo(tree, cursor, counts, capstones) {
  const t = tree[cursor.col], have = counts[cursor.col];
  if (cursor.row === 5 && have >= 6) return { name: t.choice[cursor.pick] + (capstones[cursor.col] === t.choiceId[cursor.pick] ? "   (taken)" : t.choiceBuilt[cursor.pick] ? "   (tier VI: F takes it)" : "   (not built yet)"), text: t.choiceText[cursor.pick] };
  if (cursor.row === 5) return { name: t.choice[cursor.pick] + "   (tier VI: pick one)", text: "Opens at 6 " + t.unit + ". " + t.choiceText[cursor.pick] };
  const n = t.nodes[cursor.row], open = cursor.row < have;
  return { name: n.name + (open ? "" : "   (needs " + (cursor.row + 1) + " " + t.unit + ")"), text: n.text };
}

if (typeof module !== "undefined") module.exports = { TREE, treeMove, treeState, treeCanTake, treeInfo };
