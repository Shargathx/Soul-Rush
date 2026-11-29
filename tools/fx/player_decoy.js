// The afterimage Decoy leaves (tools/powers/runtime.js): a copy of the player standing where his dodge began, which the boss aims at (tools/bosses/kit.js).
// The frames are the player's own Player_Idle; the script tints it leaf green and makes it see-through.
//   Player_Decoy  animation Idle: the same images and origins as the Player's, looping.
//
//   node tools/fx/player_decoy.js --install   adds the global object to the project. Close GDevelop first. Safe to run again.
const L = require("../bosses/lib.js");

if (require.main === module && process.argv[2] === "--install") {
  const project = L.readJson("Soul Rush.json");
  const player = project.objects.find(o => o.name === "Player");
  const idle = player && player.animations.find(a => a.name === "Player_Idle");
  if (!idle) throw new Error("the Player's Player_Idle animation is missing");
  const dir = idle.directions[0];
  const frames = dir.sprites.map(s => ({ image: s.image, origin: [s.originPoint.x, s.originPoint.y], mask: null }));
  const obj = L.spriteObject("Player_Decoy", {}, [L.animation("Idle", frames, dir.timeBetweenFrames, true)]);   // visual only
  const at = project.objects.findIndex(o => o.name === "Player_Decoy");
  if (at >= 0) { obj.persistentUuid = project.objects[at].persistentUuid; project.objects[at] = obj; } else project.objects.push(obj);
  if (!project.objectsFolderStructure.children.some(c => c.objectName === "Player_Decoy")) project.objectsFolderStructure.children.push({ objectName: "Player_Decoy" });
  L.writeJson("Soul Rush.json", project);
  console.log("Registered the global object Player_Decoy (" + frames.length + " frames).");
}
