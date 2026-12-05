// The player's stunned pose (his posture is broken): down on one knee, the forearm resting on the front knee and the head hung. It reuses the
// kneel drawn for petting the Cat (tools/fx/player_pet.js, Player_Pet: the arm at rest, never the reach), with the helmet sunk into the
// collar (headDrop) instead of turned, so nothing is skewed.
//
//   node tools/fx/player_stunned.js --preview   writes docs/previews/player_stunned.png/.gif, touches nothing else
//   node tools/fx/player_stunned.js --install   writes assets/Player/Stunned/ and puts Player_Stunned on the Player object (close GDevelop first)
const fs = require("fs");
const path = require("path");
const png = require("../bosses/png.js");
const { kneel, half, ARMS } = require("./player_pet.js");
const ROOT = path.join(__dirname, "..", "..");

// The images: half way down, kneeling with the head up, then the head hung 1 and 2 pixels (the two alternate: a slow, heavy breath).
const images = () => [half(), kneel(ARMS.rest), kneel(ARMS.rest, 1), kneel(ARMS.rest, 2)];
// The animation (0.1 s a frame, not looping): drop to the knee, hang the head, breathe, and lift the head and start to rise at the end.
// 20 frames last 2 s, the player's stun (StunTimer > 2 in player_movement.json); a longer stun holds the last frame.
const SEQUENCE = [0, 1, 2, 3, 3, 3, 3, 2, 2, 3, 3, 3, 3, 2, 2, 3, 3, 3, 1, 0];
const FRAME_TIME = 0.1;
module.exports = { images, SEQUENCE, FRAME_TIME };

if (require.main === module && process.argv[2] === "--preview") {
  const F = images(), seq = SEQUENCE.map(i => F[i]), S = 6, cw = 56, ch = 40, x0 = 34, y0 = 40, dir = path.join(ROOT, "docs", "previews");
  const idle = png.decode(path.join(ROOT, "assets/Player/Player_Idle.png"));
  fs.mkdirSync(dir, { recursive: true });
  const bgAt = (x, y) => { const v = (((x >> 4) + (y >> 4)) % 2) ? 70 : 90; return [v, v, v + 10]; };
  const draw = (out, img, ox, scale) => { for (let y = 0; y < ch * scale; y++) for (let x = 0; x < cw * scale; x++) { const sx = x0 + Math.floor(x / scale), sy = y0 + Math.floor(y / scale), p = (sy * img.w + sx) * 4, c = img.data[p + 3] ? [img.data[p], img.data[p + 1], img.data[p + 2]] : bgAt(x, y), q = (y * out.w + ox + x) * 4; out.data[q] = c[0]; out.data[q + 1] = c[1]; out.data[q + 2] = c[2]; out.data[q + 3] = 255; } };
  const strip = [idle, ...F], sheet = { w: cw * S * strip.length, h: ch * S, data: Buffer.alloc(cw * S * strip.length * ch * S * 4) };
  strip.forEach((f, k) => draw(sheet, f, k * cw * S, S));
  png.encode(sheet, path.join(dir, "player_stunned.png"));
  const gif = require("./gif.js"), G = 5, fr = [idle, ...seq, idle].map(f => { const o = { w: cw * G, h: ch * G, data: Buffer.alloc(cw * G * ch * G * 4) }; draw(o, f, 0, G); return o; });
  fs.writeFileSync(path.join(dir, "player_stunned.gif"), gif.encode(fr, fr.map((f, i) => i === 0 || i === fr.length - 1 ? 50 : FRAME_TIME * 100)));
  console.log("wrote docs/previews/player_stunned.png (idle, then the images) and .gif (the animation)");
}

// --install: the Player_Stunned animation on the Player object (one sprite per SEQUENCE entry, the images shared). The hurtbox is the idle
// one's width and each image's own height, like Player_Pet's. Safe to run again.
if (require.main === module && process.argv[2] === "--install") {
  const dir = "assets/Player/Stunned", F = images();
  fs.rmSync(path.join(ROOT, dir), { recursive: true, force: true });
  fs.mkdirSync(path.join(ROOT, dir), { recursive: true });
  const files = F.map((img, i) => { const f = dir + "/Player_Stunned_" + (i + 1) + ".png"; png.encode(img, path.join(ROOT, f)); return f; });
  const pf = path.join(ROOT, "Soul Rush.json"), raw = fs.readFileSync(pf, "utf8"), P = JSON.parse(raw), pl = P.objects.find(o => o.name === "Player");
  P.resources.resources = P.resources.resources.filter(r => !r.name.startsWith(dir + "/") || files.includes(r.name));
  const have = new Set(P.resources.resources.map(r => r.name));
  for (const f of files) if (!have.has(f)) P.resources.resources.push({ file: f, kind: "image", metadata: JSON.stringify({ localFilePath: f, extension: ".png" }), name: f, smoothed: false, userAdded: false });
  const idleMask = pl.animations.find(a => a.name === "Player_Idle").directions[0].sprites[0].customCollisionMask[0];
  const x0 = Math.min(...idleMask.map(v => v.x)), x1 = Math.max(...idleMask.map(v => v.x));
  const anim = { name: "Player_Stunned", useMultipleDirections: false, directions: [{ looping: false, metadata: "{\"pskl\":{}}", timeBetweenFrames: FRAME_TIME,
    sprites: SEQUENCE.map(i => { const b = png.bbox(F[i]); return { hasCustomCollisionMask: true, image: files[i], points: [], originPoint: { name: "origine", x: 0, y: 0 }, centerPoint: { automatic: true, name: "centre", x: 0, y: 0 },
      customCollisionMask: [[{ x: x0, y: b.y0 }, { x: x1, y: b.y0 }, { x: x1, y: b.y1 + 1 }, { x: x0, y: b.y1 + 1 }]] }; }) }] };
  const i = pl.animations.findIndex(a => a.name === "Player_Stunned"); if (i >= 0) pl.animations[i] = anim; else pl.animations.push(anim);
  fs.writeFileSync(pf, JSON.stringify(P, null, 2) + (raw.endsWith("\n") ? "\n" : ""));
  console.log("Player_Stunned: " + files.length + " images, " + SEQUENCE.length + " frames");
}
