// HUB_Area layout: a ruined cathedral nave, seen past mossy cavern rock. Built from the Dungeon Ruins tileset (tile
// floor, ceiling, steps, recoloured props), the SHADOW Series rocks (hanging ceiling rocks, floating ledges, gates)
// and the generated cathedral backdrop (cathedral.js). Used by build.js. Other images come from crops.ps1.
// World: walls at x 0 and 5096 (widened 2026-12-08), floor top at y 657, screen 1280x720.
// Layers: "Far" (the nave wall and its windows) and "Mid" (the arcade) scroll at their PARALLAX share of the camera;
// "Background" moves 1:1 (everything else).
// tiled: a Tiled Sprite that repeats its image sideways. Stretch it in the editor as far as you like; in the game the
// camera event also keeps it covering the screen, so it never runs out.
// Items are drawn in list order within a layer (first = furthest back). scale applies to both axes unless sx/sy.
// platform: the item is a jump-through ledge; mask is its standing band in image pixels [x0, y0, x1, y1].
// anim and alpha work as in tools/arenas (drift, bob, pulse, flicker).
(function (root) {
  const H = "assets/backgrounds/hub/";
  const FLOOR = 657;
  const PARALLAX = { Far: 0.25, Mid: 0.55 }; // Layers listed back to front.
  const xs = (y, list) => list.map(x => [x, y]);

  // The gates, left to right. Walking up to one shows its name; F loads its scene.
  // (The Training Grounds glow gate was removed on 2026-11-11: the training dummy where it stood offers practice, see dummy.)
  // art: a gate from the boss gates pack ("assets (raw)/gates/all_gates_pack", copied in by gates.ps1), drawn at 2x
  //   (256x256). ground is the row of its 128px frame that stands on the floor (the lantern and pillar feet); steps
  //   and rubble below it spill forward over the floor, so the gate art is drawn in front of the floor tiles.
  //   Without art, a gate is a soft glow in its colour, always open.
  // Gate shards (SHARDS): awakening a gate (F, with a short camera move) costs one, and any gate whose boss is not beaten yet can be awakened, in
  //   any order. The player starts with SHARDS.start and every boss beaten (killed or spared) gives one more, so the shards he has are
  //   start + beaten - awakened (nothing new in the save). With none left, a sleeping gate says so. order: only the gates' order in this list
  //   (the cutscenes and the boss count do not use it). state "locked" keeps a gate sealed. Progress is saved in the browser's local storage.
  // size: the art's drawn size, when it isn't the pack's 256x256; without ground, it stands on the floor.
  const SHARDS = { start: 1, out: "out of gate shards. Defeat a gate guardian to earn one", count: "Gate shards" };
  const gates = [
    { label: "The Samurai", scene: "Samurai_Fight", art: "torii", ground: 121, order: 1, cx: 1850 },
    { label: "The Leaf Ranger", scene: "Leaf_Ranger_Fight", art: "eclipse", ground: 119, order: 2, cx: 2950 },
    { label: "The Fire Knight", scene: "Fire_Knight_Fight", art: "infernal", ground: 123, order: 3, cx: 3475 },
    { label: "The Gunslinger", scene: "Gunslinger", art: "desert", order: 4, cx: 3987.5, size: [223, 181] },
    // The Necromancer's bone gate (tools/hub/necro_gate.js draws its art, in assets/backgrounds/hub/necro_gate), right of the Gunslinger's, in the room the user added there (2026-12-08).
    { label: "The Necromancer", scene: "Boss_Necromancer", art: "crypt", ground: 123, order: 7, cx: 4500 },
    // The two newest gates stand in the left wing, past the training dummy (tools/hub/gates_new.js draws their art, in assets/backgrounds/hub/blade_gate and cat_gate).
    { label: "The Bladekeeper", scene: "Bladekeeper_Fight", art: "blades", ground: 123, order: 5, cx: 960 },
    // neutral: a progress flag that makes the win count as neither a brand nor a mercy (the pet ending: docs/design-brand-mercy.md).
    // mercyLives: sparing this boss gives the player that many extra lives in every fight (the Cat's nine lives).
    { label: "Ferocious Beast", scene: "Cat_Fight", art: "cattree", ground: 121, order: 6, cx: 330, neutral: "Cat_Friend", mercyLives: 1 }
  ];
  // note: what the prompt says at a locked gate instead of "sealed".
  const ART_SIZE = 256;
  const artGates = name => gates.filter(g => g.art === name);
  const artSize = g => g.size || [ART_SIZE, ART_SIZE];
  const artAt = name => artGates(name).map(g => [g.cx - artSize(g)[0] / 2, g.ground === undefined ? FLOOR - artSize(g)[1] : FLOOR - (g.ground + 1) * 2]);
  const ART_Z = 1100; // In front of the floor tiles (1000), behind the light glows (1500).
  const gateVars = list => list.map(g => ({ Scene: g.scene, Label: g.label, State: g.state || "active", Order: String(g.order || ""), Note: g.note || "" }));
  // The construction gag (props.js: tape in an X and an UNDER CONSTRUCTION sign) is no longer shown: the Gunslinger's KEEP OUT
  // cones went when its gate opened (2026-11-12), and the Fire Knight's tape and sign when his did (2026-11-30).
  // Glow gates: the soft oval (260x196 at 2x) hovering where a doorway would be.
  const glowGates = gates.filter(g => !g.art);
  const glowAt = glowGates.map(g => [g.cx - 130, 397]);
  // The gate pack's animations: 48-frame loops at 0.1 s; inactive and completed are single frames (completed is a
  // loop for the infernal gate).
  const G = H + "gates/";
  const D = H + "desert_gate/"; // Not under gates/: gates.ps1 empties that folder when it copies the pack in.
  const seq = (dir, name, n) => Array.from({ length: n }, (_, k) => G + dir + "/" + name + "_" + String(k).padStart(2, "0") + ".png");
  const gateAnims = (dir, activeName, completedFrames) => [
    { name: "inactive", frames: seq(dir, "inactive", 1) },
    { name: "active", frames: seq(dir, activeName, 48), time: 0.1, loop: true },
    { name: "completed", frames: seq(dir, "completed", completedFrames), time: 0.1, loop: completedFrames > 1 }
  ];
  // The Bladekeeper's and the Cat's gates (tools/hub/gates_new.js): inactive and completed are single frames, active is 12 frames at 0.1 s.
  const ownAnims = dir => [
    { name: "inactive", frames: [H + dir + "/inactive_00.png"] },
    { name: "active", frames: Array.from({ length: 12 }, (_, k) => H + dir + "/active_" + String(k).padStart(2, "0") + ".png"), time: 0.1, loop: true },
    { name: "completed", frames: [H + dir + "/completed_00.png"] }
  ];
  // The Necromancer's bone gate loops in every state (tools/hub/necro_gate.js): a great skull whose mouth is the door. Closed, its fangs
  // interlock and its eyes smoulder; open, the fangs draw back on a soul vortex and the eyes blaze; beaten, femurs bar the mouth.
  const cryptSeq = (st, n) => Array.from({ length: n }, (_, k) => H + "necro_gate/" + st + "_" + String(k).padStart(2, "0") + ".png");
  const cryptAnims = [
    { name: "inactive", frames: cryptSeq("inactive", 8), time: 0.15, loop: true },
    { name: "active", frames: cryptSeq("active", 24), time: 0.1, loop: true },
    { name: "completed", frames: cryptSeq("completed", 8), time: 0.15, loop: true }
  ];
  // The torii crow (HANDOFF.md in the pack): every animation's origin is its feet anchor, so the bird stands on one spot.
  // `pick` picks frames out of another animation's files, `from` (default: this animation's own).
  const crowAnim = (a, side, n, time, loop, feet, pick, from) => ({ name: a + "_" + side, frames: (pick || (f => f))(seq("torii/crow", (from || a) + "_" + side, n)), time, loop, origin: feet });
  // The pack's 48-frame idle has the caw in it: frames 14-23 are one held pose (neck stretched, beak open). They're
  // cut out of idle into their own "caw" animation, which only plays while a caw sounds.
  const CAW_FRAMES = [14, 24];
  const idleOnly = f => f.filter((_, k) => k < CAW_FRAMES[0] || k >= CAW_FRAMES[1]), cawOnly = f => f.slice(CAW_FRAMES[0], CAW_FRAMES[1]);
  const CROW = {
    animations: [
      crowAnim("idle", "right", 48, 0.1, true, [7, 12], idleOnly), crowAnim("idle", "left", 48, 0.1, true, [8, 12], idleOnly),
      crowAnim("caw", "right", 48, 0.1, true, [7, 12], cawOnly, "idle"), crowAnim("caw", "left", 48, 0.1, true, [8, 12], cawOnly, "idle"),
      crowAnim("hop", "right", 8, 0.06, false, [9, 22]), crowAnim("hop", "left", 8, 0.06, false, [22, 22]),
      crowAnim("vanish", "right", 16, 0.07, false, [8, 37]), crowAnim("vanish", "left", 16, 0.07, false, [31, 37]),
      crowAnim("appear", "right", 16, 0.07, false, [8, 37]), crowAnim("appear", "left", 16, 0.07, false, [31, 37])
    ],
    // perch_feet_positions_in_gate from torii_meta.json (1x pixels from the gate's top-left; the gate is drawn at 2x).
    perchX: [12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,46,47,48,49,50,51,52,53,54,55,56,57,58,59,60,61,62,63,64,65,66,67,68,69,70,71,72,73,74,75,76,77,78,79,80,81,82,83,84,85,86,100,101,102,103,104,105,106,107,108,109,110,111,112,113,114,115,116],
    perchY: [8,9,9,9,9,10,10,10,10,10,11,11,11,11,11,12,12,12,12,12,12,14,14,14,14,14,14,14,14,14,14,14,14,14,14,14,14,14,14,14,14,14,14,14,14,14,14,14,14,14,14,14,14,14,14,14,14,14,14,14,13,13,12,12,11,11,11,11,11,10,10,10,10,10,9,9,9,9,8],
    hopBy: 10, hopFrames: 8, hopTime: 0.06,
    // Suggested behaviour (seconds, randomised): stay, hop every, hops in a row, gone.
    stay: [15, 40], hopEvery: [4, 10], hops: [1, 3], gone: [6, 15],
    // Two crows per torii. They keep at least `gap` px apart (1x pixels; a crow is 16 px wide, its dust 40 px), so a
    // crow never appears on, or hops into, the other. The second first shows up later, so they don't move in step.
    birds: 2, gap: 28, firstAppear: [[1, 4], [10, 22]],
    // Roughly every 15 s (`every`, randomised) one perched crow, picked at random, caws. If none is perched, the next
    // one to settle caws. It holds the caw pose while the clip's two caws sound (sounds.caw.hold), then goes back to idle.
    // Volume falls off with the player's distance from the gate, down to `minVolume` (0-1) at `far` px.
    caw: { every: [11, 19], far: 1400, minVolume: 0.2 }
  };

  // Light sources. The hearth burns in the middle, where the player starts. (Braziers by the glow gates were
  // removed on 2026-11-11: they didn't match the hall.)
  const HEARTH = 2256;
  const CANDELABRAS = [1305, 2603];
  const CHANDELIERS = [1305, HEARTH, 3212];
  // Wall torches on the arcade columns. The arcade (Mid layer) repeats every 512 px with a column at every multiple
  // of 512, so the torches sit on the Mid layer too and scroll with their columns. These cover the hub's width;
  // a wider hub needs more (the Mid camera reaches about x = 0.55 * the walls' distance).
  const TORCH_COLUMNS = [0, 1, 2, 3, 4, 5, 6].map(k => k * 512);
  // God rays: one under each window of the far wall. The far wall repeats every 320 px (Far layer, instance at
  // x -320), with a window centred 160 px into each tile; the beam starts 40 px into its image.
  const RAY_WINDOWS = [0, 1, 2, 3, 4, 5, 6, 7, 8].map(k => -320 + 160 + 320 * k);
  // Window damage: each window gets one of the variants (so neighbours differ). The cracked windows, the shattered ones and the wall cracks (on every other bay).
  const WINDOW_DAMAGE = [
    ...[0, 1, 2].map(v => ({ name: "Hub_Window_Dirt_" + v, img: H + "window_dirt_" + v + ".png", layer: "Far", scale: 1, at: RAY_WINDOWS.filter((x, i) => i % 3 === v).map(x => [x - 160 + 104, 148]) })),   // dirt on every window's glass, under the damage (so broken glass hides it); its opacity follows DECAY.dirt
    ...[0, 1, 2, 3].map(v => ({ name: "Hub_Window_Cracked_" + v, img: H + "window_cracked_" + v + ".png", layer: "Far", scale: 1, at: RAY_WINDOWS.filter((x, i) => i % 4 === v).map(x => [x - 160 + 104, 148]) })),
    ...[0, 1, 2, 3, 4].map(v => ({ name: "Hub_Window_Shattered_" + v, img: H + "window_shattered_" + v + ".png", layer: "Far", scale: 1, at: RAY_WINDOWS.filter((x, i) => i % 5 === v).map(x => [x - 160 + 104, 148]) })),
    ...[0, 1].map(v => ({ name: "Hub_Wall_Crack_" + v, img: H + "wall_crack_" + v + ".png", layer: "Far", scale: 1, at: RAY_WINDOWS.filter((x, i) => i % 2 === 0 && (i / 2) % 2 === v).map(x => [x - 160 + 244, 0]) }))
  ];
  // Which decay level each look is there at: name -> [from, until] (DECAY.show). Banners: one look per level. Webs, rubble and wall cracks from level 2; cracked windows at level 2 only,
  // shattered ones from level 3.
  const SHOW = { Hub_Banner: [0, 0], Hub_Banner_Ragged: [1, 1], Hub_Banner_Worn: [2, 2], Hub_Banner_Ripped: [3, 3] };
  for (const n of ["Hub_Cobweb", "Hub_Cobweb_Left", "Hub_Rubble_A", "Hub_Rubble_B", "Hub_Wall_Crack_0", "Hub_Wall_Crack_1"]) SHOW[n] = [2, 99];
  for (let v = 0; v < 4; v++) SHOW["Hub_Window_Cracked_" + v] = [2, 2];
  for (let v = 0; v < 5; v++) SHOW["Hub_Window_Shattered_" + v] = [3, 99];
  for (let v = 0; v < 3; v++) SHOW["Hub_Window_Dirt_" + v] = [1, 99];
  // Furniture and trophies (props.js draws them).
  const BENCH = HEARTH - 112, KEEPER = HEARTH + 100, LECTERN = 1400, DUMMY = 760, ALTAR = HEARTH + 260; // The dummy stands where the Training Grounds gate was.
  const PEWS = [1190, 3212];
  // The pair of candles that flanked the Gunslinger's old glow gate, kept where they stood.
  const CANDLES = [3800, 4150];
  // Trophies, by their gates: the Samurai's katana-kake (sword stand) on the floor; the Leaf Ranger's plinth, with
  // his bow leaning against its side and his quiver beside it.
  // The relic appears on its stand once that boss is beaten.
  const KATANA_STAND = 2040, BOW_PLINTH = 2730;
  // The Necromancer's black altar, east of his gate, with his staff leaning on it once he is beaten.
  const NECRO_ALTAR = 1693;
  // The Fire Knight's ember block, east of his gate, with his sword driven into it once he is beaten.
  const EMBER_BLOCK = 3700;

  // Where the befriended Cat can be, each time the hub loads: x, y is where its feet go; anim is its pose (sit, rest, dream, idle); flip faces it left.
  const catGate = gates.find(g => g.label === "Ferocious Beast");
  const CAT = { scale: 3, z: 1200, spots: [
    { name: "the bench", x: BENCH + 4, y: FLOOR - 24, anim: "rest", z: 123 },                       // z: just behind its furniture (bench 124, pews 123, lectern 126, plinth 131, rug 1050, gate art 1100)
    { name: "the cat tree's perch", x: catGate.cx - 128 + 60, y: FLOOR - (catGate.ground + 1) * 2 + 20 * 2 + 1, anim: "sit", z: 1101 },
    { name: "the pew", x: PEWS[0] - 40, y: FLOOR - 44, anim: "dream", z: 122 },
    { name: "the plinth", x: BOW_PLINTH, y: FLOOR - 60, anim: "sit", flip: true, z: 130 },
    { name: "the lectern", x: LECTERN, y: FLOOR - 54, anim: "sit", z: 125 },
    { name: "the rug", x: HEARTH + 20, y: FLOOR - 4, anim: "idle", flip: true, z: 1051 }
  ] };

  // The hall's other cats, scenery only (tools/hub/strays.runtime.js), there only once the Cat has been spared or befriended, like CAT's. Six coats (assets/hub_cats/cat1 to cat6, 50 px frames, drawn facing right, feet at
  // [25, 32]); each time the hub loads a few are picked, with no coat twice: gate.count of them on gate.spots by the cat tree, and roam.count (least, most)
  // wandering the floor between the two staircases, right of the tree. Spots: x, y is where the feet go; poses: what it may do there ("stand", "sit",
  // "lie"); narrow: no stretching or sleeping flat. The spots keep clear of the befriended Cat's perch on the tree (CAT).
  const GATE_X = catGate.cx - 128, GATE_Y = FLOOR - (catGate.ground + 1) * 2; // The cat tree art's top-left (it is drawn at 2x).
  const STRAY_ANIMS = { idle: [10, 0.14], walk: [8, 0.11], run: [8, 0.07], laying: [8, 0.13], stretch: [13, 0.13], lick_sit: [5, 0.16], lick_lie: [5, 0.16], itch: [2, 0.14],
    meow: [4, 0.14], sit: [1, 0.2], loaf: [1, 0.2], flat: [1, 0.2] }; // [frames, seconds a frame]
  const STRAYS = {
    coats: [1, 2, 3, 4, 5, 6], scale: 3,
    anims: Object.fromEntries(Object.entries(STRAY_ANIMS).map(([n, [frames, time]]) => [n, { frames, time }])),
    gate: { count: 2, spots: [
      { name: "the tree's top shelf", x: GATE_X + 132, y: GATE_Y + 41, z: 1102, poses: ["sit", "lie"], narrow: true },
      { name: "the roof of the hide", x: GATE_X + 192, y: GATE_Y + 9, z: 1102, poses: ["sit", "lie"], narrow: true },
      { name: "the foot of the tree", x: GATE_X + 228, y: GATE_Y + 229, z: 1107, poses: ["sit", "lie"], narrow: true },
      { name: "the floor right of the tree", x: GATE_X + 312, y: FLOOR, z: 1160, poses: ["stand", "sit", "lie"] },
      { name: "the low stair", x: 160, y: 608, z: 1160, poses: ["sit", "lie"], narrow: true },
      { name: "the middle stair", x: 96, y: 544, z: 1160, poses: ["sit", "lie"], narrow: true }
    ] },
    // The wanderers. spots: furniture they rest on (x, y: the feet; z: just behind the piece, as for CAT's). They start on one with the chance onSpot, and
    // from the floor head for a free one within `near` px with the chance `visit` each time they choose what to do; they stay `stay` s (least, most), then
    // hop down. A spot the befriended Cat (or the other wanderer) is on is not free. `hop`: the jump's seconds and how high it arcs.
    roam: { count: [1, 2], range: [660, 4200], y: FLOOR, z: 1160, apart: 700, onSpot: 0.4, visit: 0.2, near: 900, stay: [25, 70], hop: { time: 0.45, height: 34 },
      spots: [
        { name: "the first pew, left end", x: PEWS[0] - 40, y: FLOOR - 44, z: 122 },
        { name: "the first pew, right end", x: PEWS[0] + 44, y: FLOOR - 44, z: 122 },
        { name: "the far pew, left end", x: PEWS[1] - 40, y: FLOOR - 44, z: 122 },
        { name: "the far pew, right end", x: PEWS[1] + 44, y: FLOOR - 44, z: 122 },
        { name: "the bench", x: BENCH + 4, y: FLOOR - 24, z: 123 },
        { name: "the lectern", x: LECTERN, y: FLOOR - 54, z: 125, narrow: true },
        { name: "the plinth", x: BOW_PLINTH, y: FLOOR - 60, z: 130, narrow: true },
        { name: "the rug", x: HEARTH + 20, y: FLOOR - 4, z: 1051 }
      ].map(s => Object.assign(s, { poses: ["sit", "lie"] })) },
    speed: { walk: 55, run: 210 },
    change: { stand: 0.22, sit: 0.4, lie: 0.3 }, // How likely the next thing is a change of pose.
    meow: { files: [1, 2, 3, 4].map(k => "assets/Sfx/cat/meow_" + k + ".wav"), volume: 24, hear: 520 }
  };

  const items = [
    // Cathedral backdrop: endless Tiled Sprites. width is the editor size; the game keeps them covering the view.
    { name: "Hub_Cathedral_Far", img: H + "cathedral_far.png", layer: "Far", tiled: true, at: [[-320, 0]], width: 2880 },
    // Damage to the far wall (tools/hub/ruin.js), drawn over its windows (WINDOW_DAMAGE below): four different cracked windows from level 2 (4 brands), three different shattered ones
    // from level 3 (6), and two long wall cracks with a damp stain between some windows and their pillars. The overlays are 112 px wide and hang from y = 148 (the cracks: x + 244, y 0).
    ...WINDOW_DAMAGE,
    { name: "Hub_Fog_Back", img: H + "fog.png", layer: "Far", sx: 6, sy: 2, alpha: 0.08, at: xs(560, [0, 800, 1600]), anim: { type: "drift", speed: 8, wrap: 2700 } },
    // Moonlight falling through the windows, softly breathing (the lights event pulses them).
    { name: "Hub_God_Ray", img: H + "god_ray.png", layer: "Far", scale: 1, at: RAY_WINDOWS.map(x => [x - 40, 150]) },
    { name: "Hub_Cathedral_Mid", img: H + "cathedral_mid.png", layer: "Mid", tiled: true, at: [[-512, 0]], width: 5965 },   // to the right wall: widened in the editor 2026-12-08
    // A banner hangs at the crown of every arch (tools/hub/cathedral.js, BANNER): the arch crowns are at x = 256 + 512 k on the Mid layer, the banner is 68 px wide and hangs from y = 68.
    // One look per decay level, swapped by the lights script (DECAY.show): whole, ragged (2 brands), worn (4), ripped (6).
    { name: "Hub_Banner", img: H + "banner.png", layer: "Mid", scale: 1, at: TORCH_COLUMNS.map(x => [x + 256 - 34, 68]) },
    { name: "Hub_Banner_Ragged", img: H + "banner_ragged.png", layer: "Mid", scale: 1, at: TORCH_COLUMNS.map(x => [x + 256 - 34, 68]) },
    { name: "Hub_Banner_Worn", img: H + "banner_worn.png", layer: "Mid", scale: 1, at: TORCH_COLUMNS.map(x => [x + 256 - 34, 68]) },
    { name: "Hub_Banner_Ripped", img: H + "banner_ripped.png", layer: "Mid", scale: 1, at: TORCH_COLUMNS.map(x => [x + 256 - 34, 68]) },
    // Ruin props (tools/hub/ruin.js), shown from the level in DECAY.showFrom: cobwebs in the corners under the arcade capitals (x = column +/- 32, y = 356) and rubble heaps on the
    // floor, in the gaps between the furniture and the gates.
    { name: "Hub_Cobweb", img: H + "cobweb.png", layer: "Mid", scale: 1, at: TORCH_COLUMNS.map(x => [x + 32, 356]) },
    { name: "Hub_Cobweb_Left", img: H + "cobweb_left.png", layer: "Mid", scale: 1, at: TORCH_COLUMNS.map(x => [x - 32 - 52, 356]) },
    { name: "Hub_Rubble_A", img: H + "rubble_a.png", scale: 1, z: 1060, at: [1560, 2760].map(x => [x - 66, FLOOR - 50]) },
    { name: "Hub_Rubble_B", img: H + "rubble_b.png", scale: 1, z: 1060, at: [560, 3700].map(x => [x - 46, FLOOR - 30]) },
    { name: "Hub_Torch", img: H + "torch.png", layer: "Mid", scale: 1, at: TORCH_COLUMNS.map(x => [x - 14, 400]) },
    { name: "Hub_Torch_Fire", frames: [1, 2, 3, 4].map(k => H + "flame_torch_" + k + ".png"), frameTime: 0.09, layer: "Mid", scale: 1,
      at: TORCH_COLUMNS.map(x => [x - 10, 382]),
      light: [{ x: 10, y: 22, r: 170, color: [255, 160, 80], strength: 0.42 }] },

    // Background layer: back to front. (Rocks, ledges, gate frames, vines, chains and floor props were removed in
    // the editor on 2026-11-11: they didn't fit the cathedral.)
    { name: "Hub_Gate_Glow", img: H + "gate_glow.png", scale: 2, at: glowAt, vars: glowGates.map((g, k) => Object.assign(gateVars(glowGates)[k], { Color: g.color.join(";") })) },
    // Gate art (gate: true marks the objects the gates event treats as art gates). states: how bright each glow is per
    // state the gate shows (missing = off).
    { name: "Hub_Gate_Torii", gate: true, z: ART_Z, animations: gateAnims("torii", "back", 1), size: [ART_SIZE, ART_SIZE], at: artAt("torii"), vars: gateVars(artGates("torii")),
      light: [{ x: 128, y: 150, r: 210, color: [150, 110, 230], strength: 0.35, states: { active: 1, ready: 0.25 } },
        { x: 28, y: 186, r: 110, color: [255, 190, 110], strength: 0.55, states: { active: 1, completed: 1 } },
        { x: 228, y: 186, r: 110, color: [255, 190, 110], strength: 0.55, states: { active: 1, completed: 1 } }] },
    { name: "Hub_Gate_Eclipse", gate: true, z: ART_Z, animations: gateAnims("eclipse", "active", 1), size: [ART_SIZE, ART_SIZE], at: artAt("eclipse"), vars: gateVars(artGates("eclipse")),
      light: [{ x: 128, y: 160, r: 230, color: [80, 210, 180], strength: 0.4, states: { active: 1, ready: 0.25 } },
        { x: 128, y: 150, r: 150, color: [255, 200, 90], strength: 0.3, states: { completed: 1 } }] },
    { name: "Hub_Gate_Infernal", gate: true, z: ART_Z, animations: gateAnims("infernal", "active", 48), size: [ART_SIZE, ART_SIZE], at: artAt("infernal"), vars: gateVars(artGates("infernal")),
      light: [{ x: 128, y: 160, r: 280, color: [255, 120, 40], strength: 0.6, states: { active: 1, completed: 0.35, ready: 0.25 } }] },
    // The Gunslinger's desert door (its own art, not the pack's: assets/backgrounds/hub/desert_gate): an empty cactus arch
    // while inert, a red sand swirl once awake. completed is a placeholder (a still swirl frame) until its art exists.
    { name: "Hub_Gate_Desert", gate: true, z: ART_Z, size: artSize(artGates("desert")[0]), at: artAt("desert"), vars: gateVars(artGates("desert")),
      animations: [
        { name: "inactive", frames: [D + "inactive_00.png"] },
        { name: "active", frames: [0, 1, 2].map(k => D + "active_0" + k + ".png"), time: 0.16, loop: true },
        { name: "completed", frames: [D + "completed_00.png"] }
      ],
      light: [{ x: 111, y: 105, r: 220, color: [240, 150, 80], strength: 0.4, states: { active: 1, ready: 0.25 } }] },
    // The Bladekeeper's steel gate: cold blue-white light while awake, none once beaten. The Cat's cat tree: a warm glow, and a night-light once beaten.
    { name: "Hub_Gate_Blades", gate: true, z: ART_Z, animations: ownAnims("blade_gate"), size: [ART_SIZE, ART_SIZE], at: artAt("blades"), vars: gateVars(artGates("blades")),
      light: [{ x: 128, y: 168, r: 240, color: [130, 210, 245], strength: 0.45, states: { active: 1, ready: 0.25 } }] },
    // The Necromancer's crypt door: sickly green soul-light while awake, none once it is barred.
    { name: "Hub_Gate_Crypt", gate: true, z: ART_Z, animations: cryptAnims, size: [ART_SIZE, ART_SIZE], at: artAt("crypt"), vars: gateVars(artGates("crypt")),
      light: [{ x: 128, y: 160, r: 230, color: [110, 235, 140], strength: 0.45, states: { active: 1, ready: 0.25 } }] },
    // A torii crow (the pack's idle loop, caw frames cut out) perched on the crypt door's arch, on the skull right of the keystone
    // (95, 35 in the door's 1x art; the door is drawn at 2x from its top left, artAt("crypt")).
    { name: "Hub_Crypt_Crow", z: ART_Z + 1, animations: [crowAnim("idle", "left", 48, 0.1, true, [8, 12], idleOnly)], scale: 2, at: artAt("crypt").map(([x, y]) => [x + 95 * 2, y + 35 * 2]) },
    { name: "Hub_Gate_Cat", gate: true, z: ART_Z, animations: [...ownAnims("cat_gate"),
      { name: "emptied", frames: Array.from({ length: 12 }, (_, k) => H + "cat_gate/emptied_" + String(k).padStart(2, "0") + ".png"), time: 0.1, loop: true }], size: [ART_SIZE, ART_SIZE], at: artAt("cattree"), vars: gateVars(artGates("cattree")),
      light: [{ x: 128, y: 170, r: 230, color: [255, 190, 90], strength: 0.45, states: { active: 1, ready: 0.25, completed: 0.3 } }] },
    // The Cat, once it has become the player's friend (the hidden ending of its fight): made at runtime at one of CAT.spots, a different one
    // (chosen at random) each time the hub loads. Its frames are the fight's own (assets/Enemies/Cat).
    { name: "Hub_Cat", animations: ["sit", "rest", "dream", "idle"].map(n => ({ name: n, frames: Array.from({ length: 8 }, (_, k) => "assets/Enemies/Cat/" + n + "/Cat_" + n + "_" + (k + 1) + ".png"),
      time: n === "dream" ? 0.16 : 0.14, loop: true, origin: [16, 32] })), at: [] },
    // The hall's other cats (STRAYS), one object per coat, made at runtime.
    ...STRAYS.coats.map(coat => ({ name: "Hub_Stray_" + coat, at: [], animations: Object.entries(STRAY_ANIMS).map(([n, [frames, time]]) => ({ name: n, time, loop: true,
      origin: [25, 32], frames: Array.from({ length: frames }, (_, k) => "assets/hub_cats/cat" + coat + "/" + n + "_" + (k + 1) + ".png") })) })),
    // The Leaf Ranger's practice target (tools/hub/spared_art.js): no instances; tools/hub/spared.runtime.js puts it up once he has been spared. Origin: its feet, under the boss's centre.
    { name: "Hub_Spared_Target", at: [], animations: [{ name: "", frames: [H + "spared/target.png"], time: 1, loop: false, origin: [16, 52] }] },
    { name: "Hub_Meow", at: [], animations: [{ name: "puff", frames: [1, 2, 3].map(k => "assets/hub_cats/meow_" + k + ".png"), time: 0.15, loop: false, origin: [8, 8] }] },
    // Made at runtime for each torii (no instances): its front layer (spirits, petals) and the crow, which goes between.
    { name: "Hub_Gate_Torii_Front", animations: [{ name: "active", frames: seq("torii", "front", 48), time: 0.1, loop: true }], at: [] },
    { name: "Hub_Crow", animations: CROW.animations, at: [] },
    // Light sources (lights.js). Their images are saved at 2x already, so scale 1. light: glows the game adds at runtime, at an offset from each instance's
    // top-left corner (on screen pixels), so a light you move or copy in the editor brings its glow along.
    // Fires are listed before their bowls so the rim covers the flame's base.
    // r is the glow radius, strength its brightness (0-1), embers makes sparks rise from it.
    { name: "Hub_Chandelier", img: H + "chandelier.png", scale: 1, at: CHANDELIERS.map(x => [x - 60, 86]),
      light: [{ x: 60, y: 176, r: 210, color: [255, 190, 120], strength: 0.45 }] },
    { name: "Hub_Candelabra", img: H + "candelabra.png", scale: 1, at: CANDELABRAS.map(x => [x - 22, FLOOR - 150]),
      light: [{ x: 22, y: 10, r: 150, color: [255, 200, 130], strength: 0.5 }] },
    { name: "Hub_Hearth_Fire", frames: [1, 2, 3, 4].map(k => H + "flame_hearth_" + k + ".png"), frameTime: 0.1, scale: 1,
      at: [[HEARTH - 40, FLOOR - 128]],
      light: [{ x: 40, y: 64, r: 420, color: [255, 140, 60], strength: 0.7, embers: 3 }] },
    { name: "Hub_Hearth", img: H + "hearth.png", scale: 1, at: [[HEARTH - 56, FLOOR - 56]] },
    // Furniture. action: what F does there (the gates event handles it): rest, speak or read.
    { name: "Hub_Pew", img: H + "pew.png", scale: 1, at: PEWS.map(x => [x - 92, FLOOR - 46]) },
    { name: "Hub_Bench", img: H + "bench.png", scale: 1, at: [[BENCH - 40, FLOOR - 26]], vars: [{ Action: "rest" }] },
    { name: "Hub_Keeper", frames: [H + "keeper_1.png", H + "keeper_2.png"], frameTime: 1.1, scale: 1, at: [[KEEPER - 26, FLOOR - 70]], vars: [{ Action: "speak" }],
      light: [{ x: 47, y: 14, r: 70, color: [255, 190, 110], strength: 0.45 }] },
    { name: "Hub_Lectern", img: H + "lectern.png", scale: 1, at: [[LECTERN - 22, FLOOR - 66]], vars: [{ Action: "read" }] },
    // The altar: F opens the loadout screen (tools/loadout). The art is the relic plinth, a placeholder until it has its own.
    { name: "Hub_Altar", img: H + "plinth.png", scale: 1, at: [[ALTAR - 26, FLOOR - 62]], vars: [{ Action: "loadout" }] },
    { name: "Hub_Dummy", img: H + "dummy.png", scale: 1, at: [[DUMMY - 30, FLOOR - 92]], vars: [{ Action: "train" }] },
    { name: "Hub_Candles", img: H + "candles.png", scale: 1, at: CANDLES.map(x => [x - 24, FLOOR - 30]),
      light: [{ x: 24, y: 6, r: 110, color: [255, 190, 110], strength: 0.45 }] },
    // Trophies: the stands always; the relic only once its boss is beaten (Scene: whose win shows it).
    { name: "Hub_Sword_Stand", img: H + "sword_stand.png", scale: 1, at: [[KATANA_STAND - 56, FLOOR - 38]] },
    { name: "Hub_Relic_Katana", img: H + "relic_katana.png", scale: 1, at: [[KATANA_STAND - 56, FLOOR - 38 + 4]], vars: [{ Scene: "Samurai_Fight" }] },
    { name: "Hub_Plinth", img: H + "plinth.png", scale: 1, at: [[BOW_PLINTH - 26, FLOOR - 62]] },
    { name: "Hub_Relic_Bow", img: H + "relic_bow.png", scale: 1, at: [[BOW_PLINTH - 26 - 66, FLOOR - 94]], vars: [{ Scene: "Leaf_Ranger_Fight" }] },
    { name: "Hub_Relic_Staff", img: H + "relic_staff.png", scale: 1, at: [[NECRO_ALTAR - 28 - 22, FLOOR - 120]], vars: [{ Scene: "Boss_Necromancer" }] },
    { name: "Hub_Necro_Altar", img: H + "necro_altar.png", scale: 1, at: [[NECRO_ALTAR - 28, FLOOR - 44]],
      light: [{ x: 43, y: 2, r: 120, color: [255, 200, 130], strength: 0.45 }] },
    // The sword is listed before its block, so the block is drawn over it and the point sinks into the stone.
    { name: "Hub_Relic_Fire_Sword", img: H + "relic_fire_sword.png", scale: 1, at: [[EMBER_BLOCK - 14, FLOOR - 108]], vars: [{ Scene: "Fire_Knight_Fight" }] },
    { name: "Hub_Ember_Block", img: H + "ember_block.png", scale: 1, at: [[EMBER_BLOCK - 26, FLOOR - 32]],
      light: [{ x: 26, y: 4, r: 110, color: [255, 120, 50], strength: 0.35 }] },
    // The rug lies on the floor, so it is drawn over the floor tiles' top edge.
    { name: "Hub_Rug", img: H + "rug.png", scale: 1, z: 1050, at: [[HEARTH - 140, FLOOR - 5]] },
    { name: "Hub_Fog_Front", img: H + "fog.png", sx: 5, sy: 1.5, alpha: 0.12, at: [[0, 604], [1000, 604], [2000, 604], [3000, 578, 2216, 125], [4000, 604]], anim: { type: "drift", speed: -14, wrap: 5200 } }
  ];

  // Ruins_Tiles pieces for a fresh scene only: once HUB_Area has Ruins_Tiles instances, build.js leaves them alone
  // (they are painted by hand in the editor now). 16px tiles drawn at 2x, so 32px. Tile ids are row * 32 + column in the atlas.
  // The carved 3x3 block is 33-35 / 65-67 / 97-99; repeating its rows gives a line of stone blocks.
  const blockRow = (ids, n) => Array.from({ length: n }, (_, k) => ids[k % 3]);
  const TOP = [33, 34, 35], MID = [65, 66, 67], BOTTOM = [97, 98, 99];
  const tiles = [
    { what: "floor", x: -64, y: FLOOR, rows: [blockRow(TOP, 145), blockRow(BOTTOM, 145)] },
    { what: "ceiling, left of the skylight", x: -64, y: -32, rows: [blockRow(MID, 63), blockRow(MID, 63), blockRow(MID, 63), blockRow(BOTTOM, 63)] },
    { what: "ceiling, right of the skylight", x: 2752, y: -32, rows: [blockRow(MID, 57), blockRow(MID, 57), blockRow(MID, 57), blockRow(BOTTOM, 57)] },
    { what: "step by the first ledge", x: 1152, y: FLOOR - 64, rows: [blockRow(TOP, 9), blockRow(BOTTOM, 9)] },
    { what: "steps at the far right", x: 4256, y: FLOOR - 64, rows: [blockRow(TOP, 9), blockRow(BOTTOM, 9)] },
    { what: "steps at the far right, upper", x: 4352, y: FLOOR - 128, rows: [blockRow(TOP, 6), blockRow(BOTTOM, 6)] }
  ];

  // The hall decays with the player's brands (brands only; they never go down, so neither does this). Level = floor(BrandCount / perBrands), at most 3.
  // Each list is indexed by level. tint multiplies the colour of the backdrop and furniture (RGB 0-255; far is the back wall); fire is the hearth's flame and glow;
  // glow is every other ordinary light's brightness; out is the share of those lights that have gone out (the same ones stay out as it rises); rays are the moonbeams;
  // strays is the share of the stray cats that remain (the befriended Cat is not one of them). tintObjects: what gets the tint.
  const DECAY = {
    perBrands: 2, max: 3,
    show: SHOW,   // name -> [from level, until level]: the looks (banners, webs, rubble, cracks, windows) that are there at each level
    far: [[255, 255, 255], [196, 200, 218], [148, 152, 182], [104, 108, 140]],
    near: [[255, 255, 255], [214, 216, 230], [172, 176, 202], [132, 136, 166]],
    fire: [1, 0.8, 0.55, 0], dirt: [0, 0.4, 0.7, 1],   // dirt: how strongly the window dirt shows (its opacity) at each level
     hearthOut: [62, 60, 76],   // hearthOut: the colour of the cold logs once the fire is out (the coals go dark)
    glow: [1, 0.85, 0.62, 0.4], out: [0, 0.25, 0.5, 0.75], rays: [1, 0.8, 0.55, 0.3], strays: [1, 0.66, 0.33, 0],
    farObjects: ["Hub_Cathedral_Far"].concat(WINDOW_DAMAGE.map(i => i.name)),
    nearObjects: ["Hub_Cathedral_Mid", "Hub_Banner", "Hub_Banner_Ragged", "Hub_Banner_Worn", "Hub_Banner_Ripped", "Ruins_Tiles", "Hub_Torch", "Hub_Cobweb", "Hub_Cobweb_Left", "Hub_Rubble_A", "Hub_Rubble_B", "Hub_Pew", "Hub_Bench", "Hub_Lectern", "Hub_Hearth", "Hub_Candelabra", "Hub_Chandelier", "Hub_Keeper", "Hub_Altar", "Hub_Rug", "Hub_Candles"]
  };

  // Spared bosses (tools/hub/spared.runtime.js): a boss shown mercy (progress.beaten.<scene>_Spared) comes to the hall and practises by its gate.
  // It mostly idles and walks about (range: px each way of home, its gate's cx + offset; no walk = it stays put) and now and then goes through one of
  // its moves, all with its own fight sheet: build.js copies the animations of `object` in `layout` into Hub_Spared_<id>. Scenery only: no hitboxes,
  // it ignores the player.
  // Placing, as in the Shade's ghosts (tools/bosses/shade.js, GHOSTS): scale = drawn size, native = the way the sheet faces (1 right, -1 left),
  // up = from the origin point down to the feet (at scale), cc = the body's centre column in the frame, W = the frame's width.
  // drill: instead of that, the Leaf Ranger drills at a practice target (Hub_Spared_Target, drawn by tools/hub/spared_art.js) at x `target`: from
  // `shootAt` he shoots (`shoot`; on frame `release` a real arrow, Hub_Spared_Arrow from Ranger_Arrow, flies and sticks in the target), watches a
  // moment, walks to `stabAt`, stabs the target with an empty hand (`stab`: Ranger_1_atk without its arrow, spared_art.js; his fist reaches about 120 px past his body) and pulls the arrow out,
  // walks back, aims a moment and shoots again.
  // The Cat is not here: spared or befriended, it already lives in the hall (CAT, STRAYS).
  const gateX = label => gates.find(g => g.label === label).cx;
  const SPARED = {
    z: 1150,   // In front of the gate art (1100) and the rug (1050), behind the stray cats (1160) and the light glows (1500).
    idle: [2, 5], walkW: 3, moveW: 1, idleW: 3,   // how long an idle lasts (s); how often (weights) it walks, does a move or idles on after one
    arrow: { speed: 900, dx: 64, up: 64, spread: 5, scale: 2 },   // up: the target's centre above the floor; spread: how far off the centre an arrow may land
    target: { scale: 2 },
    bosses: [
      { id: "Samurai", scene: "Samurai_Fight", layout: "samurai_fight.json", object: "Samurai_NPC", home: gateX("The Samurai") + 40, range: 170,
        scale: 8 / 3, native: 1, up: 76, cc: 45.5, W: 96, idle: "Idle", walk: "Samurai_Idle_Walk", speed: 70,
        moves: ["Samurai_Attack", "Samurai_Dash_QuickDraw", "Samurai_Sword_Point", "Samurai_Dash_Slash", "Samurai_Bow"] },
      { id: "Ranger", scene: "Leaf_Ranger_Fight", layout: "leaf_ranger_fight.json", object: "Leaf_Ranger", home: gateX("The Leaf Ranger"), range: 170,
        scale: 2, native: 1, up: 124, cc: 144, W: 288, idle: "Ranger_idle", walk: "Ranger_run", speed: 170, moves: ["Ranger_2_atk"],
        drill: { target: 3150, shootAt: 2860, stabAt: 3040, shoot: "Ranger_2_atk", release: 8, stab: "stab", watch: [0.6, 1.2], aim: [0.8, 1.6] } },
      { id: "FireKnight", scene: "Fire_Knight_Fight", layout: "fire_knight_fight.json", object: "Fire_Knight", home: gateX("The Fire Knight"), range: 150,
        scale: 2, native: 1, up: 126, cc: 129.5, W: 288, idle: "FK_idle", walk: "FK_run", speed: 160,
        moves: ["FK_1_atk", "FK_2_atk", "FK_3_atk", "FK_sp_atk", "FK_defend"] },
      { id: "Gunslinger", scene: "Gunslinger", layout: "gunslinger.json", object: "Gunslinger_NPC", home: gateX("The Gunslinger") + 150, range: 0,
        scale: 139 / 256, native: -1, up: 139, cc: 197, W: 256, idle: "idle", walk: null, speed: 0,
        moves: ["attack_pistol", "attack_pistol", "attack_shotgun", "attack_sniper"] },
      { id: "Bladekeeper", scene: "Bladekeeper_Fight", layout: "bladekeeper_fight.json", object: "Bladekeeper", home: gateX("The Bladekeeper"), range: 170,
        scale: 2, native: 1, up: 0, cc: 142, W: 288, idle: "idle", walk: "run", speed: 160,
        moves: ["atk1", "atk2", "atk3", "special", "defend", "cast"] }
    ]
  };

  const HUB = {
    floor: FLOOR, parallax: PARALLAX, gates, shards: SHARDS, items, tiles, crow: CROW, cat: CAT, strays: STRAYS, decay: DECAY, spared: SPARED,
    // handmade: animations made in the editor (Piskel and the like) that a rebuild must keep: { objectName: [animation names] }. build.js copies them from the existing
    // scene before it regenerates the hub objects and puts them back, with the object's id. The desert door's completed loop (20 frames) is one.
    handmade: { Hub_Gate_Desert: ["completed"] },
    // Player instance position: the middle of the hub (walls at 0 and 5096), feet on the floor (657 - the sprite's
    // 176 px height), so the player doesn't drop onto the floor in the first frames.
    spawn: [2256 - 132, 657 - 176],
    // The user's own Suno track, cathedral_full (3 min 50 s, .ogg), looped as one file. Earlier versions: an intro + loop cut by
    // tools/hub/music_suno.js from cathedral_music_background.mp3, and Cathedral of Shadows by mumusi_c21 (CC BY 4.0, tools/hub/music.js).
    music: { title: "Cathedral background", credit: "made in Suno", file: "assets/Music/cathedral_full.ogg", volume: 13.5, channel: 1 },
    ambient: { fireflies: { count: 34, color: 0xffd8a0, area: [20, 200, 5070, 640] } }, // Drifting dust motes in the candlelight (to the right wall, widened 2026-12-08).
    // Sounds (sounds.js synthesizes them). Volumes are 0-100. The hearth gets louder as the player nears it.
    sounds: {
      gong: { file: "assets/Sfx/hub/gate_gong.wav", volume: 85 },
      hearth: { file: "assets/Sfx/hub/hearth_loop.wav", volume: 35, channel: 2, near: 120, far: 1100 },
      bell: { file: "assets/Sfx/hub/distant_bell.wav", volume: 22, every: [45, 100] },
      // The torii crows' caws (tools/fx/crow_cut.js, from a real recording), one picked at random each time; see crow.caw for when.
      // `hold`: per clip, seconds from its start to the end of its second caw (plus a beat), the caw pose's length.
      caw: { files: [1, 2, 3, 4, 5, 6].map(k => "assets/Sfx/hub/crow_caw_" + k + ".wav"), hold: [1.05, 0.95, 1.0, 0.95, 0.95, 1.0], volume: 38 }
    },
    // What the keeper says, by how far the player has come (cycles through the lines on each F).
    keeper: {
      start: ["The fire still burns. Few walk these halls anymore.", "You carry a gate shard. It will wake one gate, any you choose; fell its guardian and another is yours."],
      samuraiAwake: ["He waits beneath the blossoms. He will bow before he draws.", "Watch his eyes. The blade follows a breath behind."],
      samuraiBeaten: ["The blossoms have settled. Can you hear the eclipse gate humming?", "Rest a while. The fire will keep."],
      leafBeaten: ["Two have fallen. The forge-gate sleeps still; even I cannot wake it.", "Rest. The fire will keep."],
      bladeBeaten: ["The steel has gone quiet in the left wing. Listen: something small is still moving there.", "A keeper of blades, and now what? Rest. The fire will keep."],
      catFriend: ["The cat has made the hall its own. Do not ask me who feeds it.", "It sits where it pleases, and it chose to sit with you. Rest."],
      catBeaten: ["Nine lives, and you took every one. I would not mention it to the mice.", "Rest. The fire will keep."],
      // Added to the line list of the player's stage once the hall has decayed (by level; none at level 0). Cryptic on purpose.
      decay: [
        [],
        ["The fire sits lower than it did. I have not touched it.", "Mind your shadow in here. It has begun to keep its own counsel."],
        ["The cats keep to the walls now. Soon, not even there.", "Something else listens when you walk these halls. Do not turn too quickly."],
        ["The ashes lean toward the door whenever you pass. I do not care for what they are pointing at.", "It is very quiet. The dark is not empty; it is waiting for its turn."]
      ]
    },
    // The training dummy: F asks this yes/no question (A/D to choose, F to answer, Esc for no). Yes loads the scene;
    // no shows the declined line over the dummy.
    dummy: { ask: "Practise against the old drills?", yes: "Yes", no: "No", scene: "Tutorial_Level", declined: "The dummy sags on its post. It will wait." },
    // F at the bench: rest, or start the whole journey over (asked twice; "No" is picked on the second question).
    bench: { ask: "The bench is worn smooth by others who sat here.", rest: "Rest", reset: "Start over",
      confirm: "Forget every gate woken and every foe felled? This cannot be undone.", no: "No", yes: "Yes",
      kept: "You stay as you are.", forgotten: "The embers settle. It is as if you never came." },
    // New Game+ (offered by the keeper and the bench once the Shade is beaten: progress.shadeDefeated; tools/ngplus).
    ng: { label: "New Game+", notNow: "Not now", keeperAsk: "The shadow walks on, and so can you. Begin again, with the powers you have earned?", confirm: "Begin again? Every gate, boss and brand is forgotten. Your powers stay with you.", declined: "The fire will keep." },
    // The lectern's pages (cycles on each F).
    lectern: [
      "Of this hall: travellers rest by the hearth. A gate shard wakes a gate; every guardian felled leaves a new shard.",
      "A and D to walk, Space to roll, J to strike, K to deflect, Q to lunge. F to finish a broken foe.",
      "Those who fall return to the fire. It remembers every step."
    ]
  };
  if (typeof module !== "undefined") module.exports = HUB; else root.HUB = HUB;
})(this);
