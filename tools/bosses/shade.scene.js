// HUB_Shade: the Shade's arena, a copy of the hub (layouts/hub_area.json) as it is at the highest decay (the hub decays with the brand count, and the fight
// only happens at 6 brands, so the hub's own scripts already dress it that way). tools/bosses/build.js calls makeScene.
// What it keeps of the hub: the camera, the walls' rules, the ambience and the lights. What it drops: the gates, the keeper, the altar and every other
// thing to talk to, the music (the fight has its own) and the crows and cats. The hub itself is not touched.
// HUB_Shade is a scene of its own, for the fight: the hub is only its starting point. Later changes to the hub reach it only when this runs again.
//
// The arena is a 1280 px window in the middle of the hub: the tall walls are moved to its edges, and the hub's camera script (which stops at the walls) then
// holds the screen still on it, like the other fights. ARENA_LEFT is the window's left edge in the hub's own coordinates.
const ARENA_LEFT = 1616;
// Instances of these objects are removed: nothing in this scene can be talked to or entered.
const DROP = /^Hub_(Gate_|Keeper|Lectern|Altar|Dummy|Bench|Sword_Stand|Relic_|Plinth|Ember_Block|Dialog|Prompt)/;
// The hub's own events kept (by the comment that opens each): the player link, the camera, the shared combat rules, the hidden walls, the ambience, the lights, the sounds.
const KEEP = [/^Camera follow/, /^Shared combat rules/, /^Scene start: hide/, /^Hub ambience/, /^Hub lights/, /^Hub sounds/];

function makeScene({ L, spec, objects, extras, w, h }) {
  const hub = L.readJson("layouts/hub_area.json"), tpl = L.readJson("layouts/template_ruins.json");
  const scene = JSON.parse(JSON.stringify(hub));
  scene.name = spec.scene; scene.mangledName = spec.scene.replace(/_/g, "_95"); scene.title = "";
  // The hub's cats (the strays, the befriended Cat and its meow) are scenery of the hub only: their objects stay out of this scene.
  const GONE = /^Hub_(Stray_|Cat$|Meow$)/;
  scene.objects = scene.objects.filter(o => !objects.some(x => x.name === o.name) && !GONE.test(o.name)).concat(objects);
  (function prune(folder) { folder.children = (folder.children || []).filter(c => !(c.objectName && GONE.test(c.objectName))); for (const c of folder.children) if (c.folderName) prune(c); })(scene.objectsFolderStructure);

  // The instances: the hub's decor stays, the things to talk to go, the boss comes in, and the fight's bars and prompt that the hub does not have come from the arena template.
  scene.instances = scene.instances.filter(i => !DROP.test(i.name) && !objects.some(x => x.name === i.name));
  for (const n of ["Enemy_HP_Bar", "Enemy_Posture_Bar", "Deathblow_Prompt"]) {
    if (scene.instances.some(i => i.name === n)) continue;
    const t = tpl.instances.find(i => i.name === n); if (t) scene.instances.push(JSON.parse(JSON.stringify(t)));
  }
  scene.instances.push(L.instance(spec.object, spec.start[0], spec.start[1], w, h, 16));
  // The player starts on the left of the window, on the floor.
  for (const i of scene.instances) if (i.name === "Player") { i.x = ARENA_LEFT + 300; i.y = 657 - 176; }
  for (const i of scene.instances) if (i.name === "Player_Hitbox") { i.x = ARENA_LEFT + 300; i.y = 657 - 176; }
  // The walls: the same four as the arena template's, around the window.
  const wall = (i, x, y, ww, hh) => { i.x = x; i.y = y; i.width = ww; i.height = hh; };
  const walls = scene.instances.filter(i => i.name === "Invisible_Wall"), [wl, wt, wr, wb] = [
    walls.find(i => i.height > i.width && i.x < 1000), walls.find(i => i.height <= i.width && i.y < 0), walls.find(i => i.height > i.width && i.x > 1000), walls.find(i => i.height <= i.width && i.y > 0)];
  wall(wl, ARENA_LEFT - 64, -64, 64, 736); wall(wt, ARENA_LEFT, -67, 1344, 64); wall(wr, ARENA_LEFT + 1280, -32, 64, 755); wall(wb, ARENA_LEFT - 64, 665, 1376, 64);

  // The groups and the object folder.
  const group = (name, members) => { let g = scene.objectsGroups.find(x => x.name === name); if (!g) { g = { name, objects: [] }; scene.objectsGroups.push(g); } g.objects = g.objects.filter(o => !members.includes(o.name)); for (const m of members) g.objects.push({ name: m }); };
  group("Enemy", [spec.object]);
  group("EnemyHitbox", extras.filter(e => e[1] === "EnemyHitbox").map(e => e[0].name));
  L.addToFolder(scene.objectsFolderStructure, spec.folder, objects.map(o => o.name));

  // The events: the hub's kept ones in their order (the camera, the shared combat rules after the player link, the hidden walls, the ambience, the lights, the sounds), the fight's music, then the boss's sheet.
  const kept = hub.events.filter((e, i) => {
    const text = e.comment || "";
    if (e.type === "BuiltinCommonInstructions::Comment") return KEEP.some(r => r.test(text));
    const before = hub.events[i - 1];
    return !!before && before.type === "BuiltinCommonInstructions::Comment" && KEEP.some(r => r.test(before.comment || "")) || (e.type === "BuiltinCommonInstructions::Link" && (e.target === "Player_Movement" || e.target === "Combat_Shared"));
  });
  const music = L.standard([L.cond("SceneJustBegins", [""])], [L.act("PlayMusic", ["", spec.music.file, "yes", String(spec.music.volume), ""])]);
  scene.events = [
    L.comment(spec.name + ": the fight scene, made by tools/bosses/build.js from the hub (tools/bosses/shade.scene.js). The boss is the " + spec.object + " object (Enemy group); everything that hurts the player is in the EnemyHitbox group."),
    ...kept,
    L.comment("Scene start: play this scene's own music."), music,
    L.comment(spec.name + ": his script (kit and moves), from the " + spec.sheet + " sheet."),
    L.link(spec.sheet)
  ];
  return scene;
}

module.exports = { makeScene, ARENA_LEFT };
