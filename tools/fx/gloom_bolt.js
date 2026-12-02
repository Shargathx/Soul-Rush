// The Shade's gloom bolt (its Poison stab): a thin spear of shadow flying right, 52x14, the same spear the Shade holds in its throw (tools/fx/shade_spear.js).
// Usage: node tools/fx/gloom_bolt.js   writes assets/Enemies/Shade/fx/bolt.png (tools/bosses/shade.def.js registers it).
const fs = require("fs");
const path = require("path");
const { writePng } = require("./gunslinger_png.js");
const { drawSpear } = require("./shade_spear.js");

const W = 52, H = 14;
const img = { w: W, h: H, data: Buffer.alloc(W * H * 4) };
drawSpear(img, [3, 7], [50, 7]);
fs.mkdirSync(path.join(__dirname, "..", "..", "assets/Enemies/Shade/fx"), { recursive: true });
writePng(img, path.join(__dirname, "..", "..", "assets/Enemies/Shade/fx/bolt.png"));
console.log("Wrote assets/Enemies/Shade/fx/bolt.png");
