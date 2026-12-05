// Shared helpers for the project checks: loads Soul Rush the way GDevelop sees it (the project file, the scene files in
// layouts/, the event sheets in externalEvents/) and walks events and instructions.
const fs = require("fs");
const path = require("path");
const ROOT = path.join(__dirname, "..", "..");

// Scenes still being built (their own work in progress); the checks leave them alone.
const SKIP_SCENES = new Set(["Template_Forest", "Template_Graveyard", "Template_Ruins"]);
const SKIP_SCENE_FILES = /^template_/;

const readJson = rel => JSON.parse(fs.readFileSync(path.join(ROOT, rel), "utf8"));
const exists = rel => fs.existsSync(path.join(ROOT, rel));

let cache = null;
function load() {
  if (cache) return cache;
  const project = readJson("Soul Rush.json");
  const scenes = fs.readdirSync(path.join(ROOT, "layouts")).filter(f => f.endsWith(".json") && !SKIP_SCENE_FILES.test(f))
    .map(f => Object.assign(readJson("layouts/" + f), { file: "layouts/" + f })).filter(s => !SKIP_SCENES.has(s.name));
  const sheets = fs.readdirSync(path.join(ROOT, "externalEvents")).filter(f => f.endsWith(".json"))
    .map(f => Object.assign(readJson("externalEvents/" + f), { file: "externalEvents/" + f }));
  cache = { project, scenes, sheets };
  return cache;
}

// Every event, depth first, with its parent chain.
function walk(events, fn, parents = []) {
  for (const e of events || []) { fn(e, parents); if (e.events) walk(e.events, fn, parents.concat(e)); }
}
// Every instruction (conditions and actions, including those nested in Or / And / Not), with whether it is an action.
function instructions(e) {
  const out = [];
  const add = (list, isAction) => { for (const i of list || []) { out.push({ i, isAction }); if (i.subInstructions) add(i.subInstructions, isAction); } };
  add(e.conditions, false); add(e.actions, true);
  return out;
}
const codeOf = e => Array.isArray(e.inlineCode) ? e.inlineCode.join("\n") : String(e.inlineCode || "");

// The scenes that link a sheet (directly, or through another linked sheet).
function scenesLinking(sheetName) {
  const { scenes, sheets } = load();
  const linksOf = events => { const t = []; walk(events, e => { if (e.type === "BuiltinCommonInstructions::Link") t.push(e.target); }); return t; };
  return scenes.filter(s => {
    const seen = new Set(), todo = linksOf(s.events);
    while (todo.length) { const t = todo.pop(); if (t === sheetName) return true; if (seen.has(t)) continue; seen.add(t); const sh = sheets.find(x => x.name === t); if (sh) todo.push(...linksOf(sh.events)); }
    return false;
  });
}

// What a scene can see: its own objects, the global ones, its groups (name -> member names), its variables.
function sceneContext(scene) {
  const { project } = load();
  const objects = new Map();
  for (const o of project.objects) objects.set(o.name, o);
  for (const o of scene.objects || []) objects.set(o.name, o);
  const groups = new Map((scene.objectsGroups || []).concat(project.objectsGroups || []).map(g => [g.name, g.objects.map(o => o.name)]));
  const sceneVars = new Set((scene.variables || []).map(v => v.name).concat((project.variables || []).map(v => v.name)));
  return { objects, groups, sceneVars, isObject: n => objects.has(n) || groups.has(n), members: n => groups.has(n) ? groups.get(n) : objects.has(n) ? [n] : [] };
}

// ---- Stand-ins for running the project's own scripts in Node (the behaviour tests) ----------------------------------------
// The script event whose code contains `marker`, from the scene or sheet named `where`.
function script(where, marker) {
  const { scenes, sheets } = load();
  const src = scenes.concat(sheets).find(x => x.name === where);
  if (!src) throw new Error(where + " not found");
  let code = null;
  walk(src.events, e => { if (!code && e.type === "BuiltinCommonInstructions::JsCode" && codeOf(e).includes(marker)) code = codeOf(e); });
  if (!code) throw new Error("no script containing \"" + marker + "\" in " + where);
  return code;
}
// A variable container with GDevelop's interface.
function vars(init = {}) {
  const m = {};
  const make = (v) => ({ v, kids: {}, getAsNumber() { return Number(this.v) || 0; }, setNumber(x) { this.v = x; }, getAsString() { return String(this.v); }, setString(x) { this.v = x; },
    getAsBoolean() { return !!this.v; }, setBoolean(x) { this.v = x; }, getAllChildren() { return this.kids; }, removeChild(k) { delete this.kids[k]; }, getChild(k) { return this.kids[k] || (this.kids[k] = make(0)); } });
  for (const k in init) m[k] = make(init[k]);
  return { has: k => k in m, get: k => m[k] || (m[k] = make(0)) };
}
// A stand-in object with the methods these scripts use.
function obj(name, props = {}) {
  const vs = vars(props.vars || {});
  return Object.assign({
    name, x: 0, y: 0, w: 36, h: 32, s: 1, hidden: false, layer: "", text: "", anim: "", t: 0, op: 255,
    getX() { return this.x; }, getY() { return this.y; }, setX(v) { this.x = v; }, setY(v) { this.y = v; }, getWidth() { return this.w * this.s; }, getHeight() { return this.h; },
    getCenterXInScene() { return this.x; }, setScale(v) { this.s = v; }, hide(h) { this.hidden = h; }, isHidden() { return this.hidden; }, setLayer(l) { this.layer = l; }, getLayer() { return this.layer; },
    getZOrder() { return 1; }, setZOrder() {}, setOpacity(o) { this.op = o; }, getOpacity() { return this.op; }, getText() { return this.text; }, setText(t) { this.text = t; }, setCharacterSize() {},
    setWrapping() {}, setWrappingWidth() {}, getBehavior() { return null; }, setAnimationFrame() {}, setAnimationName(n) { this.anim = n; this.t = 0; },
    hasAnimationEnded() { return /idle|caw/.test(this.anim) ? false : this.t > (this.anim.startsWith("hop") ? 0.48 : 1.12); }, getVariables() { return vs; }
  }, props.extra || {});
}
// A script event's code as a function of (runtimeScene, gdjs), as GDevelop calls it.
const scriptFn = code => new Function("runtimeScene", "gdjs", code);
// One frame at 60 fps, for a stand-in scene's getElapsedTime (milliseconds), and a time manager that says the same.
const FRAME = () => 1000 / 60;
const TIME = () => ({ getElapsedTime: FRAME, getTimeScale: () => 1 });
// A stand-in scene's getLayer whose renderer draws into `root` (a PIXI container stand-in).
const layerOf = root => () => ({ getRenderer: () => ({ getRendererObject: () => root }) });

// A PIXI stand-in that takes anything: every Container and Text is a proxy whose every method returns another; a Graphics counts its drawPolygon calls (n).
const anything = () => new Proxy({}, { get: (t, k) => (k in t ? t[k] : (k === "anchor" || k === "scale" ? anything() : () => anything())), set: (t, k, v) => { t[k] = v; return true; } });
const pixiStandIn = () => ({ Container: function () { return anything(); }, Text: function () { return anything(); },
  Graphics: function () { this.n = 0; this.clear = () => { this.n = 0; }; this.beginFill = () => {}; this.drawPolygon = () => { this.n++; }; this.drawRect = () => {}; this.endFill = () => {}; this.addChild = () => {}; } });

module.exports = { ROOT, load, walk, instructions, codeOf, scenesLinking, sceneContext, readJson, exists, script, vars, obj, scriptFn, FRAME, TIME, layerOf, pixiStandIn };
