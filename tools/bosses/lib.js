// Helpers for tools/bosses/build.js: GDevelop JSON for sprite objects, instances, events and the project's resource list.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const ROOT = path.join(__dirname, "..", "..");
const uuid = () => crypto.randomUUID();
const yellow = { b: 109, g: 230, r: 255, textB: 0, textG: 0, textR: 0 };
const comment = text => ({ type: "BuiltinCommonInstructions::Comment", color: yellow, comment: text });
const jsEvent = text => ({ type: "BuiltinCommonInstructions::JsCode", inlineCode: text.replace(/\r\n/g, "\n").split("\n"), parameterObjects: "", useStrict: true, eventsSheetExpanded: false });
const link = target => ({ type: "BuiltinCommonInstructions::Link", include: { includeConfig: 0 }, target });
const cond = (type, parameters, inverted) => ({ type: { inverted: !!inverted, value: type }, parameters });
const act = (type, parameters) => ({ type: { value: type }, parameters });
const standard = (conditions, actions, events) => ({ type: "BuiltinCommonInstructions::Standard", conditions, actions, events: events || [] });

const readJson = rel => JSON.parse(fs.readFileSync(path.join(ROOT, rel), "utf8"));
// Generators write new random IDs for everything they build, so a rebuild would change every ID in git. keepIds gives each node of `data`
// the ID of an identical node (same content, IDs ignored) in `before` (the file as it is now), so only real changes show up in a diff.
const signature = node => JSON.stringify(node, (k, v) => (k === "persistentUuid" ? undefined : v));
function keepIds(before, data) {
  const pool = new Map();
  const collect = n => { if (Array.isArray(n)) n.forEach(collect); else if (n && typeof n === "object") {
    if (n.persistentUuid) { const s = signature(n); if (!pool.has(s)) pool.set(s, []); pool.get(s).push(n.persistentUuid); }
    for (const k of Object.keys(n)) collect(n[k]); } };
  const reuse = n => { if (Array.isArray(n)) n.forEach(reuse); else if (n && typeof n === "object") {
    if (n.persistentUuid) { const list = pool.get(signature(n)); if (list && list.length) n.persistentUuid = list.shift(); }
    for (const k of Object.keys(n)) reuse(n[k]); } };
  collect(before); reuse(data);
}
// GDevelop saves events without their empty defaults ("inverted": false, "events": []) and the generators write them, so a rebuild
// after a save in GDevelop would change every event it touches. keepEvents puts back the file's own copy of each event that means
// the same (same content once those defaults and key order are ignored), so a rerun with nothing new leaves the file as it was.
const looseSignature = node => JSON.stringify(node, (k, v) => {
  if (k === "inverted" && v === false) return undefined;
  if (k === "events" && Array.isArray(v) && !v.length) return undefined;
  if (v && typeof v === "object" && !Array.isArray(v)) { const o = {}; for (const kk of Object.keys(v).sort()) o[kk] = v[kk]; return o; }
  return v;
});
const isEvent = n => n && typeof n === "object" && !Array.isArray(n) && typeof n.type === "string" && n.type.includes("::");
function keepEvents(before, data) {
  const pool = new Map();
  const collect = n => { if (Array.isArray(n)) n.forEach(collect); else if (n && typeof n === "object") {
    if (isEvent(n)) { const s = looseSignature(n); if (!pool.has(s)) pool.set(s, []); pool.get(s).push(n); }
    for (const k of Object.keys(n)) collect(n[k]); } };
  // The same event can be in the file twice in different shapes (a copy a generator wrote, the original GDevelop saved): an exact copy wins.
  const swap = n => { if (!isEvent(n)) return null; const list = pool.get(looseSignature(n)); if (!list) return null;
    const text = JSON.stringify(n); return list.find(o => JSON.stringify(o) === text) || list[0]; };
  // A node swapped for the file's copy is kept whole: nothing inside it is looked at again.
  const walk = n => { if (Array.isArray(n)) { for (let i = 0; i < n.length; i++) { const o = swap(n[i]); if (o) n[i] = o; else walk(n[i]); } }
    else if (n && typeof n === "object") for (const k of Object.keys(n)) { const o = swap(n[k]); if (o) n[k] = o; else walk(n[k]); } };
  collect(before); const top = swap(data); if (top) return top; walk(data); return data;
}
const writeJson = (rel, data) => {
  const file = path.join(ROOT, rel);
  let before = null;
  try { before = JSON.parse(fs.readFileSync(file, "utf8")); } catch (e) { /* a new file: nothing to keep */ }
  if (before) { keepIds(before, data); data = keepEvents(before, data); }
  // Windows sometimes holds a file for a moment (a virus scan, a file watcher): try again for about a second before giving up.
  const text = JSON.stringify(data, null, 2) + "\n";
  for (let tries = 0; ; tries++) {
    try { fs.writeFileSync(file, text); return; } catch (e) {
      if (tries >= 10 || !["UNKNOWN", "EBUSY", "EPERM"].includes(e.code)) throw e;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
    }
  }
};

// Event sheets built in pieces: each build script owns a few blocks of a sheet (a comment, then the event(s) it opens), found by the comment's start.
// isComment: is `e` a comment starting with `start` (a string, or a RegExp tested on the whole comment)?
const isComment = (e, start) => e.type === "BuiltinCommonInstructions::Comment" && (start instanceof RegExp ? start.test(String(e.comment)) : String(e.comment).startsWith(start));
// Drop every block of `list` whose comment starts with one of `starts` (one, or a list): the comment and the size - 1 events after it. Returns how many went.
function removeBlocks(list, starts, size) {
  let n = 0;
  for (let i = list.length - 1; i >= 0; i--) if ([].concat(starts).some(s => isComment(list[i], s))) { list.splice(i, size || 2); n++; }
  return n;
}
// Where the block opened by the comment `start` is; throws `missing` (what to run first) when it is not there.
function commentIndex(list, start, missing) {
  const i = list.findIndex(e => isComment(e, start));
  if (i < 0) throw new Error(missing || "no event in this sheet opens with the comment " + JSON.stringify(start));
  return i;
}
// Put `events` right after the block (a comment and one event) opened by the comment `anchor`. Returns the anchor's index.
// A rebuild should put its events back where they were (other tools may have put theirs next to them since), so a rerun moves nothing.
// holdPlace puts a marker in front of the first block that opens with one of `starts`; placeOf takes it out again and says where it was,
// or, when there was no such block, where fallback() says.
function holdPlace(list, starts) {
  const marker = { heldPlace: true }, i = list.findIndex(e => [].concat(starts).some(s => isComment(e, s)));
  if (i >= 0) list.splice(i, 0, marker);
  return marker;
}
function placeOf(list, marker, fallback) {
  const i = list.indexOf(marker);
  if (i < 0) return fallback();
  list.splice(i, 1);
  return i;
}
// Takes out the blocks that open with one of `starts` and puts `events` where they were: after the block opened by `anchor` the first time.
function replaceBlocks(list, starts, anchor, events, missing) {
  const marker = holdPlace(list, starts);
  removeBlocks(list, starts);
  list.splice(placeOf(list, marker, () => commentIndex(list, anchor, missing) + 2), 0, ...events);
}
function insertAfter(list, anchor, events, missing) {
  const at = commentIndex(list, anchor, missing);
  list.splice(at + 2, 0, ...events);
  return at;
}

// A GDevelop variable list from { name: value }: numbers, booleans and strings keep their type.
const variables = obj => Object.keys(obj).map(name => {
  const value = obj[name], type = typeof value === "number" ? "number" : typeof value === "boolean" ? "boolean" : "string";
  return { name, persistentUuid: uuid(), type, value };
});

// frames: [{ image, origin: [x, y], mask: [x0, y0, x1, y1] | null, points: { Name: [x, y] } }]
function animation(name, frames, dt, loop) {
  const times = Array.isArray(dt) ? dt : null;
  // GDevelop has one time per animation; a per-frame list is only used by the kit, which drives the frames itself.
  const time = times ? times.reduce((a, b) => a + b, 0) / times.length : dt;
  return { name, useMultipleDirections: false, directions: [{ looping: !!loop, metadata: "{\"pskl\":{}}", timeBetweenFrames: time,
    sprites: frames.map(f => ({
      hasCustomCollisionMask: !!f.mask, image: f.image,
      points: Object.keys(f.points || {}).map(n => ({ name: n, x: f.points[n][0], y: f.points[n][1] })),
      originPoint: { name: "origine", x: f.origin[0], y: f.origin[1] },
      centerPoint: { automatic: true, name: "centre", x: 0, y: 0 },
      customCollisionMask: f.mask ? [[{ x: f.mask[0], y: f.mask[1] }, { x: f.mask[2], y: f.mask[1] }, { x: f.mask[2], y: f.mask[3] }, { x: f.mask[0], y: f.mask[3] }]] : []
    })) }] };
}

function spriteObject(name, vars, animations) {
  return { adaptCollisionMaskAutomatically: false, assetStoreId: "", name, persistentUuid: uuid(), type: "Sprite", updateIfNotVisible: false,
    variables: variables(vars || {}), effects: [], behaviors: [], animations };
}

function instance(name, x, y, width, height, z, layer) {
  return { angle: 0, customSize: true, depth: 1, height, keepRatio: true, layer: layer || "", name, persistentUuid: uuid(), width, x, y, zOrder: z || 16,
    numberProperties: [], stringProperties: [], initialVariables: [] };
}

function pngSize(rel) { const b = fs.readFileSync(path.join(ROOT, rel)); return [b.readUInt32BE(16), b.readUInt32BE(20)]; }

// Register image files as resources (the project's resource list) if they aren't there yet.
function registerImages(project, files) {
  const have = new Set(project.resources.resources.map(r => r.name));
  for (const f of files) if (!have.has(f)) {
    project.resources.resources.push({ file: f, kind: "image", metadata: JSON.stringify({ localFilePath: f, extension: ".png" }), name: f, smoothed: false, userAdded: false });
    have.add(f);
  }
}
// Register a scene or an event sheet in the project file (it is stored split, one file each).
function registerSplit(project, list, ref) {
  if (!project[list].some(x => x.referenceTo === ref)) project[list].push({ __REFERENCE_TO_SPLIT_OBJECT: true, referenceTo: ref });
}
// List a scene or event sheet in the project's folder tree (the editor's lists), before any folder at the root.
function registerListed(project, treeName, itemName) {
  const tree = project[treeName]; if (tree.children.some(c => c.itemName === itemName)) return;
  const firstFolder = tree.children.findIndex(c => c.folderName);
  tree.children.splice(firstFolder < 0 ? tree.children.length : firstFolder, 0, { itemName });
}
// Put an object name into a folder of a scene's object tree, making the folder if needed.
function addToFolder(tree, folderName, objectNames) {
  let f = tree.children.find(c => c.folderName === folderName);
  if (!f) { f = { folderName, children: [] }; tree.children.push(f); }
  for (const n of objectNames) if (!f.children.some(c => c.objectName === n)) f.children.push({ objectName: n });
}

module.exports = { ROOT, uuid, keepIds, keepEvents, isComment, removeBlocks, commentIndex, insertAfter, holdPlace, placeOf, replaceBlocks, comment, jsEvent, link, cond, act, standard, readJson, writeJson, variables, animation, spriteObject, instance, pngSize, registerImages, registerSplit, registerListed, addToFolder };
