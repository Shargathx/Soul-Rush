// Behaviour: runs the project's own script events (taken straight from the scene and sheet files) against stand-in
// objects, and checks they still do what they were built to do. A failure here means a change broke an old feature.
const { load, walk, codeOf, exists, script, vars, obj, scriptFn, FRAME, TIME, layerOf, pixiStandIn } = require("./lib");
// The spared bosses' script (tools/hub/spared.runtime.js) on a stand-in hub with this saved progress.beaten, with Math.random seeded while it runs.
// run(frames, each): each frame, then each() (false stops); seen: animations each object was given; wipe(): Start over, one frame.
function sparedSim(beaten) {
  const code = script("HUB_Area", "Hub_Spared_"), seen = {}, made = [], progress = { beaten };
  const make = n => {
    const o = obj(n, { extra: { flipX(f) { this.flip = f; }, setPosition(x, y) { this.x = x; this.y = y; }, resumeAnimation() {}, getAnimationFrame() { return Math.floor(this.t / 0.07); }, deleteFromScene() { this.dead = true; } } });
    o.setAnimationName = function (a) { this.anim = a; this.t = 0; (seen[n] = seen[n] || new Set()).add(a); };
    made.push(o); return o;
  };
  const scene = { __hubGates: { progress }, getTimeManager: TIME, createObject: make }, fn = scriptFn(code);
  const seeded = f => { const rand = Math.random; let seed = 7; Math.random = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff; try { f(); } finally { Math.random = rand; } };
  return { scene, seen, made,
    run: (frames, each) => seeded(() => { for (let i = 0; i < frames; i++) { fn(scene, {}); for (const o of made) o.t += 1 / 60; if (each && each() === false) break; } }),
    wipe: () => { progress.beaten = {}; fn(scene, {}); } };
}
const fs = require("fs"), path = require("path");

global.PIXI = global.PIXI || { Graphics: function () { this.clear = () => {}; this.beginFill = () => {}; this.drawRect = () => {}; this.drawPolygon = () => {}; this.endFill = () => {}; this.destroy = () => {}; } };

// The Samurai's posture recovery, as the engine runs it: Combat_Shared's recovery event (after PostureRegenDelay s, from PostureRegenEmpty at 0 HP up to
// PostureRegenFull at full HP, a second) and the Samurai sheet's own events about it, on plain objects. E is Samurai_NPC (Enemy), P the player, timers
// his timers in seconds. step(dt): one frame (the sheets in their link order: Combat_Shared, then Samurai_Boss); the timers run on by dt first.
function samuraiPosture(E, P, timers) {
  const { sheets } = load(), text = e => JSON.stringify(e), std = e => e.type === "BuiltinCommonInstructions::Standard";
  const cs = sheets.find(x => x.name === "Combat_Shared"), sam = sheets.find(x => x.name === "Samurai_Boss");
  const regen = []; walk(cs.events, e => { if (std(e) && text(e.actions || []).includes("PostureRegenEmpty") && text(e.conditions).includes("PostureRegenDelay") && !text(e).includes("StabFree")) regen.push(e); });
  const own = []; walk(sam.events, e => { if (std(e) && /"Samurai_NPC","(PostureRegen\w+|\\"PostureRegenTimer\\")"/.test(text(e.actions || []))) own.push(e); });
  let dt = 1 / 60;
  const box = who => (who === "Enemy" || who === "Samurai_NPC" ? E : who === "Player" ? P : null);
  const num = x => Number(new Function("E", "P", "TimeDelta", "min", "max", "clamp", "return (" + String(x).replace(/(Enemy|Samurai_NPC)\.Variable\((\w+)\)/g, "E.$2").replace(/Player\.Variable\((\w+)\)/g, "P.$1") + ");")(E, P, () => dt, Math.min, Math.max, (v, a, b) => Math.min(b, Math.max(a, v))));
  const cmp = (a, op, b) => op === ">" ? a > b : op === ">=" ? a >= b : op === "<" ? a < b : op === "<=" ? a <= b : a === b;
  const holds = c => { const q = c.parameters, t = c.type.value; let r;
    if (t === "NumberObjectVariable") r = cmp(box(q[0])[q[1]], q[2], num(q[3])); else if (t === "BooleanObjectVariable") r = !!box(q[0])[q[1]] === (q[2] === "True");
    else if (t === "StringObjectVariable") r = String(box(q[0])[q[1]]) === q[3].replace(/"/g, ""); else if (t === "CompareObjectTimer") r = cmp(timers[q[1].replace(/"/g, "")], q[2], num(q[3]));
    else throw new Error("samuraiPosture: no stand-in for the condition " + t);
    return c.type.inverted ? !r : r; };
  const run = list => { for (const e of list) { if (!(e.conditions || []).every(holds)) continue;
    for (const a of e.actions || []) { const q = a.parameters, t = a.type.value, o = box(q[0]);
      if (t === "ResetObjectTimer") timers[q[1].replace(/"/g, "")] = 0;
      else if (t === "SetNumberObjectVariable") { const v = num(q[3]); o[q[1]] = q[2] === "=" ? v : q[2] === "+" ? o[q[1]] + v : q[2] === "-" ? o[q[1]] - v : q[2] === "*" ? o[q[1]] * v : o[q[1]] / v; }
      else if (t === "SetBooleanObjectVariable") o[q[1]] = q[2] === "True"; }
    run((e.events || []).filter(std)); } };
  return { own, step(d) { dt = d === undefined ? 1 / 60 : d; for (const k in timers) timers[k] += dt; run(regen); run(own); } };
}
module.exports = [
  ["hub crows: two per torii, never closer than their gap; caws only with the caw pose, roughly every 15 s", () => {
    const code = script("HUB_Area", "torii crow"), bad = [];
    const crows = [], sounds = [];
    const torii = obj("Hub_Gate_Torii", { extra: { getWidth: () => 256 } });
    const scene = { getObjects: n => n === "Hub_Gate_Torii" ? [torii] : n === "Player" ? [obj("Player")] : [], createObject: () => { const c = obj("Hub_Crow"); crows.push(c); return c; },
      getElapsedTime: FRAME, getGame: () => ({ getSoundManager: () => ({ playSound: (f) => sounds.push({ f, frame }) }) }) };
    const fn = scriptFn(code);
    let frame = 0, minGap = 1e9, cawPoseWithoutSound = 0;
    for (frame = 0; frame < 60 * 60 * 10; frame++) {
      for (const c of crows) c.t += 1 / 60;
      fn(scene, {});
      const B = scene.__hubCrows.birds;
      if (B.length !== 2) return ["expected 2 crows per torii, got " + B.length];
      if (B.every(b => b.mode !== "gone")) minGap = Math.min(minGap, Math.abs(B[0].px - B[1].px));
      for (const b of B) if (b.o.anim.startsWith("caw") && b.mode !== "caw") cawPoseWithoutSound++;
      for (const s of sounds.filter(s => s.frame === frame)) if (!B.some(b => b.mode === "caw" && b.o.t < 0.02)) bad.push("a caw sounded without a crow starting its caw pose");
    }
    const gapLimit = Number((code.match(/"gap":(\d+)/) || [])[1]);
    if (!gapLimit) bad.push("couldn't read the crows' gap from the hub's crow config");
    if (minGap < gapLimit) bad.push("crows came " + minGap + " px apart (gap is " + gapLimit + ")");
    if (cawPoseWithoutSound) bad.push("the caw pose played without a caw sound on " + cawPoseWithoutSound + " frames");
    const gaps = sounds.slice(1).map((s, k) => (s.frame - sounds[k].frame) / 60).sort((a, b) => a - b);
    if (sounds.length < 20) bad.push("only " + sounds.length + " caws in 10 minutes");
    else if (gaps[0] < 10 || gaps[gaps.length >> 1] > 20) bad.push("caw spacing off: min " + gaps[0].toFixed(1) + " s, median " + gaps[gaps.length >> 1].toFixed(1) + " s");
    for (const s of sounds) if (!exists(s.f)) bad.push("caw file missing: " + s.f);
    return [...new Set(bad)];
  }],

  // New Game+ (tools/ngplus): after the Shade, the ending, the keeper and the bench all offer a new run that keeps the active powers and the mode.
  ["New Game+: the helper starts a new run on the same save (no gates, no bosses, the Shade call and brands gone; the mode and the loadout kept; the actives and dodges owned are carried over, passives are not, and later runs add to them); the hub reads the carried powers as owned", () => {
    const bad = [], code = script("Combat_Shared", "__soulRushNewGamePlus"), saved = global.localStorage;
    const store = { "SoulRush.progress": JSON.stringify({ awakened: { Samurai_Fight: true }, beaten: { Samurai_Fight: true, Cat_Fight: true }, mode: "tailored", shadeDefeated: true, ending: "shade", capstone: "reap", loadout: { slots: ["requiem", "", ""], dodge: "wraith_dash" }, metalCoatUsed: 2 }) };
    global.localStorage = { setItem: (k, v) => { store[k] = v; }, getItem: k => store[k] || null };
    try {
      const gv = vars(); gv.get("BossesBeaten").kids.Samurai_Fight = { v: true }; gv.get("PowersOwned").setString("shadow_echo,wraith_dash,requiem,poison_stab,poise,flash_step"); gv.get("JustBeaten").setString("Samurai_Fight");
      const g = { evtTools: {} }; scriptFn(code)({}, g);
      if (typeof g.__soulRushNewGamePlus !== "function") return ["the helper is not installed"];
      const game = { getVariables: () => gv };
      g.__soulRushNewGamePlus(game);
      let p = JSON.parse(store["SoulRush.progress"]);
      if (Object.keys(p.awakened).length || Object.keys(p.beaten).length) bad.push("gates and bosses should start over: " + JSON.stringify(p));
      if (p.shadeDefeated || p.ending || p.capstone || p.metalCoatUsed) bad.push("the Shade call, the capstone and the coat uses should start over: " + JSON.stringify(p));
      if (p.mode !== "tailored" || p.ngPlus !== 1) bad.push("the mode stays and the run count goes to 1: " + JSON.stringify(p));
      if ([].concat(p.kept).sort().join() !== "flash_step,poison_stab,requiem,wraith_dash") bad.push("the actives and dodges owned are kept, the passives are not: " + p.kept);
      if (!p.loadout || p.loadout.dodge !== "wraith_dash") bad.push("the loadout stays");
      if (Object.keys(gv.get("BossesBeaten").kids).length || gv.get("JustBeaten").getAsString() !== "") bad.push("the beaten globals should be cleared");
      gv.get("PowersOwned").setString("decoy,poison_stab"); g.__soulRushNewGamePlus(game); p = JSON.parse(store["SoulRush.progress"]);
      if (p.ngPlus !== 2 || [].concat(p.kept).sort().join() !== "decoy,flash_step,poison_stab,requiem,wraith_dash") bad.push("a second New Game+ adds to what was kept: " + JSON.stringify(p));
      const hub = script("HUB_Area", "Hub gates.");
      if (!/for \(const id of st\.progress\.kept \|\| \[\]\) if \(ownedIds\.indexOf\(id\) < 0\) ownedIds\.push\(id\)/.test(hub)) bad.push("the hub must count the carried powers as owned");
    } finally { global.localStorage = saved; }
    return bad;
  }],

  ["New Game+ in the hub: with the Shade beaten, F at the keeper asks (New Game+ / Not now) instead of talking, the bench offers a third choice, and both ask again (No picked) before the screen goes black and the save restarts; before the Shade, neither offers it", () => {
    const code = script("HUB_Area", "Hub interactions"), ng = script("Combat_Shared", "__soulRushNewGamePlus"), bad = [], saved = global.localStorage;
    const make = defeated => {
      const bench = obj("Hub_Bench", { vars: { Action: "rest" } }), keeper = obj("Hub_Keeper", { vars: { Action: "speak" } }), player = obj("Player"), prompt = obj("Hub_Prompt"), dialog = obj("Hub_Dialog");
      bench.x = 500; bench.w = 80; keeper.x = 1500; keeper.w = 80; player.x = 500; prompt.hidden = true;
      const gvars = vars(); gvars.get("BossesBeaten").kids.Samurai_Fight = { v: true }; gvars.get("PowersOwned").setString("poison_stab");
      let pressed = new Set(), replaced = null; const store = { "SoulRush.progress": JSON.stringify({ awakened: { Samurai_Fight: true }, beaten: { Samurai_Fight: true }, mode: "free" }) };
      global.localStorage = { setItem: (k, v) => { store[k] = v; }, getItem: k => store[k] };
      const scene = { __hubGates: { progress: { awakened: { Samurai_Fight: true }, beaten: { Samurai_Fight: true }, mode: "free", shadeDefeated: defeated, kept: [] } }, getName: () => "HUB_Area",
        getObjects: n => ({ Player: [player], Hub_Bench: [bench], Hub_Keeper: [keeper], Hub_Prompt: [prompt], Hub_Dialog: [dialog] })[n] || [],
        getTimeManager: TIME,
        getLayer: () => ({ getRenderer: () => ({ getRendererObject: () => ({ addChild(g) { g.parent = { removeChild() {} }; } }) }) }),
        getGame: () => ({ getGameResolutionWidth: () => 1280, getGameResolutionHeight: () => 720, getVariables: () => gvars }) };
      const gd = { evtTools: { input: { wasKeyJustPressed: (s, k) => pressed.has(k) }, runtimeScene: { replaceScene: (s, n) => { replaced = n; } } } };
      scriptFn(ng)({}, gd);
      const fn = scriptFn(code), frame = (...keys) => { prompt.hidden = true; pressed = new Set(keys); fn(scene, gd); pressed = new Set(); }, run = n => { for (let i = 0; i < n; i++) frame(); };
      return { bench, keeper, player, dialog, store, frame, run, replaced: () => replaced, scene };
    };
    try {
      let h = make(true); h.run(2); h.player.x = 1500; h.run(2); h.frame("f"); h.run(3);
      if (!/New Game\+/.test(h.dialog.text) || !/Not now/.test(h.dialog.text) || !/> New Game\+ </.test(h.dialog.text)) bad.push("F at the keeper after the Shade should ask New Game+ / Not now, dialog: " + JSON.stringify(h.dialog.text));
      h.frame("d"); h.frame("f"); h.run(3);
      if (h.player.getVariables().get("ControlsLocked").getAsBoolean() || !/fire will keep/.test(h.dialog.text)) bad.push("Not now should close the question with a line: " + JSON.stringify(h.dialog.text));
      h.run(600); h.frame("f"); h.run(2); h.frame("f"); h.run(3);
      if (!/Begin again/.test(h.dialog.text) || !/> No </.test(h.dialog.text)) bad.push("New Game+ should ask again with No picked: " + JSON.stringify(h.dialog.text));
      h.frame("f"); h.run(3);
      if (JSON.parse(h.store["SoulRush.progress"]).ngPlus) bad.push("answering No still started a new run");
      h.run(600); h.frame("f"); h.run(2); h.frame("f"); h.run(2); h.frame("d"); h.frame("f"); h.run(400);
      const p = JSON.parse(h.store["SoulRush.progress"]);
      if (h.replaced() !== "HUB_Area" || p.ngPlus !== 1 || Object.keys(p.beaten).length || p.mode !== "free" || p.kept.join() !== "poison_stab") bad.push("Yes should restart the save (kept poison_stab, mode free) and load the hub again, went " + h.replaced() + ", save " + JSON.stringify(p));
      h = make(true); h.run(2); h.frame("f"); h.run(3);
      if (!/New Game\+/.test(h.dialog.text) || !/Start over/.test(h.dialog.text) || !/Rest/.test(h.dialog.text)) bad.push("the bench after the Shade should offer Rest, Start over and New Game+: " + JSON.stringify(h.dialog.text));
      h.frame("a"); h.run(2);
      if (!/> New Game\+ </.test(h.dialog.text)) bad.push("A from Rest should wrap round to New Game+: " + JSON.stringify(h.dialog.text));
      h.frame("f"); h.run(3);
      if (!/Begin again/.test(h.dialog.text)) bad.push("New Game+ at the bench should ask to confirm: " + JSON.stringify(h.dialog.text));
      h.frame("d"); h.frame("f"); h.run(400);
      if (h.replaced() !== "HUB_Area" || JSON.parse(h.store["SoulRush.progress"]).ngPlus !== 1) bad.push("Yes at the bench should start the new run");
      // Before the Shade: no offer.
      h = make(false); h.run(2); h.player.x = 1500; h.run(2); h.frame("f"); h.run(3);
      if (/New Game\+/.test(h.dialog.text) || h.player.getVariables().get("ControlsLocked").getAsBoolean()) bad.push("before the Shade the keeper just talks: " + JSON.stringify(h.dialog.text));
      h.player.x = 500; h.run(400); h.frame("f"); h.run(3);
      if (/New Game\+/.test(h.dialog.text)) bad.push("before the Shade the bench offers only Rest and Start over");
    } finally { global.localStorage = saved; }
    return bad;
  }],

  ["hub bench: F rests; Start over asks again, wipes all progress in place without reloading; Esc closes", () => {
    const code = script("HUB_Area", "Hub interactions"), bad = [];
    const bench = obj("Hub_Bench", { vars: { Action: "rest" } }), player = obj("Player"), prompt = obj("Hub_Prompt"), dialog = obj("Hub_Dialog");
    bench.x = 500; bench.w = 80; player.x = 500; prompt.hidden = true;
    const gvars = vars(); gvars.get("BossesBeaten").kids.Samurai_Fight = { v: true };
    let pressed = new Set(), replaced = null; const store = { "SoulRush.progress": "{\"awakened\":{\"Samurai_Fight\":true},\"beaten\":{\"Samurai_Fight\":true}}" };
    global.localStorage = { setItem: (k, v) => { store[k] = v; }, getItem: k => store[k] };
    const scene = { __hubGates: { progress: { awakened: { Samurai_Fight: true }, beaten: { Samurai_Fight: true } } }, getName: () => "HUB_Area",
      getObjects: n => ({ Player: [player], Hub_Bench: [bench], Hub_Prompt: [prompt], Hub_Dialog: [dialog] })[n] || [],
      getTimeManager: TIME,
      getLayer: () => ({ getRenderer: () => ({ getRendererObject: () => ({ addChild(g) { g.parent = { removeChild() {} }; } }) }) }),
      getGame: () => ({ getGameResolutionWidth: () => 1280, getGameResolutionHeight: () => 720, getVariables: () => gvars }) };
    const gd = { evtTools: { input: { wasKeyJustPressed: (s, k) => pressed.has(k) }, runtimeScene: { replaceScene: (s, n) => { replaced = n; } } } };
    const fn = scriptFn(code);
    const frame = (...keys) => { prompt.hidden = true; pressed = new Set(keys); fn(scene, gd); pressed = new Set(); };
    const run = n => { for (let i = 0; i < n; i++) frame(); };
    run(2); frame("f"); run(3);
    if (!/Rest/.test(dialog.text) || !/Start over/.test(dialog.text)) bad.push("F at the bench didn't ask Rest / Start over (dialog: " + JSON.stringify(dialog.text) + ")");
    frame("f"); run(250);
    if (!/warmth/.test(dialog.text)) bad.push("Rest didn't finish with its line (dialog: " + JSON.stringify(dialog.text) + ")");
    run(400); frame("f"); run(2); frame("d"); run(2); frame("f"); run(3);
    if (!/cannot be undone/.test(dialog.text) || !/> No </.test(dialog.text)) bad.push("Start over didn't ask to confirm with No picked (dialog: " + JSON.stringify(dialog.text) + ")");
    frame("f"); run(3);
    if (scene.__hubGates.progress.beaten.Samurai_Fight !== true) bad.push("answering No still wiped progress");
    run(400); frame("f"); run(2); frame("d"); frame("f"); run(2); frame("d"); run(2); frame("f"); run(300);
    if (replaced) bad.push("Start over reloaded the scene (" + replaced + "), which restarts the music");
    if (store["SoulRush.progress"] !== "{\"awakened\":{},\"beaten\":{}}") bad.push("the save wasn't wiped: " + store["SoulRush.progress"]);
    if (Object.keys(gvars.get("BossesBeaten").kids).length) bad.push("BossesBeaten wasn't cleared");
    if (Object.keys(scene.__hubGates.progress.beaten).length) bad.push("the gates' progress wasn't cleared");
    run(400); frame("f"); run(2); frame("Escape"); run(2);
    if (player.getVariables().get("ControlsLocked").getAsBoolean()) bad.push("Esc left the player locked");
    return bad;
  }],

  // Spared bosses in the hall: a boss shown mercy practises by its gate (tools/hub/spared.runtime.js, hub.js SPARED); the Leaf Ranger drills at his target.
  ["hub, spared bosses: a boss shown mercy (and only one) appears by its gate on the floor, mostly idles and walks within its range with a rare move of its own; Start over sends them away", () => {
    const bad = [], code = script("HUB_Area", "Hub_Spared_"), HUB = require("../hub/hub.js"), SP = HUB.spared, { scenes } = load(), hub = scenes.find(s => s.name === "HUB_Area");
    // The objects: each one's animations are its fight sheet's (the same images).
    for (const b of SP.bosses) {
      const o = hub.objects.find(x => x.name === "Hub_Spared_" + b.id), src = scenes.find(s => s.objects.some(x => x.name === b.object)).objects.find(x => x.name === b.object);
      if (!o) { bad.push("no Hub_Spared_" + b.id); continue; }
      for (const n of [b.idle, b.walk, ...b.moves].filter(Boolean)) {
        const a = o.animations.find(x => x.name === n), f = src.animations.find(x => x.name === n);
        if (!a) bad.push("Hub_Spared_" + b.id + " has no " + n);
        else if (JSON.stringify(a.directions[0].sprites.map(x => x.image)) !== JSON.stringify(f.directions[0].sprites.map(x => x.image))) bad.push("Hub_Spared_" + b.id + " " + n + " is not the fight sheet's");
      }
    }
    const sim = sparedSim({ Samurai_Fight: true, Bladekeeper_Fight: true, Bladekeeper_Fight_Spared: true, Fire_Knight_Fight: true, Fire_Knight_Fight_Spared: true });
    const spec = id => SP.bosses.find(b => b.id === id), inMove = { Bladekeeper: 0, FireKnight: 0 }, FRAMES = 60 * 180;
    sim.run(FRAMES, () => { for (const id of ["Bladekeeper", "FireKnight"]) {
      const S = spec(id), b = sim.scene.__hubSpared.bosses[id]; if (!b) continue;
      if (Math.abs(b.x - S.home) > S.range + 0.01) bad.push(id + " left its range: x " + b.x);
      if (b.o.y !== HUB.floor - S.up) bad.push(id + " is not on the floor: y " + b.o.y);
      if (b.o.layer !== "Background") bad.push(id + " is on layer " + JSON.stringify(b.o.layer));
      if (b.doing === "move") inMove[id]++;
    } return bad.length < 5; });
    const names = sim.made.filter(o => o.name.startsWith("Hub_Spared_")).map(o => o.name).sort();
    if (JSON.stringify(names) !== JSON.stringify(["Hub_Spared_Bladekeeper", "Hub_Spared_FireKnight"])) bad.push("the spared ones in the hall are " + JSON.stringify(names) + ", not the Bladekeeper and the Fire Knight (once each)");
    for (const id of ["Bladekeeper", "FireKnight"]) {
      const S = spec(id), s = sim.seen["Hub_Spared_" + id] || new Set();
      if (!s.has(S.idle)) bad.push(id + " never idled");
      if (!s.has(S.walk)) bad.push(id + " never walked");
      if (!S.moves.some(m => s.has(m))) bad.push(id + " never practised a move");
      if (inMove[id] / FRAMES > 0.2) bad.push(id + " spends " + Math.round(inMove[id] / FRAMES * 100) + "% of its time on moves: they should be rare");
    }
    sim.wipe();
    if (sim.made.some(o => !o.dead)) bad.push("Start over left a spared boss in the hall");
    return bad;
  }],

  ["hub, spared Leaf Ranger: he drills at his target, over and over: shoots from his spot (the arrow sticks in the target), walks over, stabs it with an empty hand (no arrow in the stab frames), pulls the arrow out, walks back and shoots again; Start over takes the target down too", () => {
    const bad = [], HUB = require("../hub/hub.js"), S = HUB.spared.bosses.find(b => b.id === "Ranger"), D = S.drill, A = HUB.spared.arrow, { scenes } = load(), hub = scenes.find(s => s.name === "HUB_Area");
    const stab = hub.objects.find(x => x.name === "Hub_Spared_Ranger").animations.find(a => a.name === D.stab);
    if (!stab) return ["Hub_Spared_Ranger has no " + D.stab];
    if (!stab.directions[0].sprites.every(sp => sp.image.startsWith("assets/backgrounds/hub/spared/ranger_stab_"))) bad.push("the stab must use spared_art.js's frames (no arrow in his hand)");
    const png = require("../bosses/png.js"), path = require("path"), im = png.decode(path.join(__dirname, "..", "..", stab.directions[0].sprites[5].image));
    let far = 0; for (let y = 0; y < im.h; y++) for (let x = 206; x < im.w; x++) if (im.data[(y * im.w + x) * 4 + 3]) far++;
    if (far) bad.push("the stab's 6th frame still has the arrow past his hand (" + far + " px)");
    const sim = sparedSim({ Leaf_Ranger_Fight: true, Leaf_Ranger_Fight_Spared: true }), log = [];
    let lastAnim = null, stuckSeen = 0, pulled = 0;
    sim.run(60 * 120, () => {
      const b = sim.scene.__hubSpared.bosses.Ranger; if (!b) return true;
      if (b.anim !== lastAnim) { log.push(b.anim + "@" + Math.round(b.x)); lastAnim = b.anim; }
      if (b.anim === D.stab && Math.abs(b.x - D.stabAt) > 0.01) bad.push("he stabs at x " + b.x + ", not at " + D.stabAt);
      if (b.anim === D.shoot && Math.abs(b.x - D.shootAt) > 0.01) bad.push("he shoots from x " + b.x + ", not from " + D.shootAt);
      if ((b.anim === D.stab || b.anim === D.shoot) && b.face !== 1) bad.push("he faces away from the target while he " + b.anim);
      for (const a of b.arrows) if (a.stuck) { stuckSeen++; if (Math.abs(a.o.getX() - D.target) > A.spread) bad.push("an arrow stuck at x " + a.o.getX() + ", not in the target at " + D.target); }
      if (b.anim === D.stab && b.arrows.length === 0) bad.push("he stabbed with no arrow in the target");
      if (b.anim === S.walk && b.to === D.shootAt) { if (b.arrows.length) bad.push("he walked back without pulling the arrow out"); else pulled++; }
      return bad.length < 5;
    });
    const loops = log.filter(l => l.startsWith(D.shoot + "@")).length;
    if (loops < 4) bad.push("only " + loops + " shots in two minutes: " + log.slice(0, 12).join(" "));
    if (!stuckSeen) bad.push("no arrow ever stuck in the target");
    if (!pulled) bad.push("he never pulled the arrow out and walked back");
    const want = [D.shoot, S.idle, S.walk, D.stab, S.idle, S.walk, S.idle, D.shoot];
    const seq = log.map(l => l.split("@")[0]), at = seq.indexOf(D.shoot);
    if (JSON.stringify(seq.slice(at, at + want.length)) !== JSON.stringify(want)) bad.push("the drill goes " + seq.slice(at, at + want.length).join(", ") + ", not " + want.join(", "));
    const target = sim.made.find(o => o.name === "Hub_Spared_Target");
    if (!target) bad.push("no practice target"); else if (target.x !== D.target || target.y !== HUB.floor) bad.push("the target stands at " + target.x + "," + target.y);
    if (sim.made.some(o => o.name === "Hub_Spared_Arrow" && !o.dead) && sim.made.filter(o => o.name === "Hub_Spared_Arrow" && !o.dead).length > 1) bad.push("arrows pile up in the target");
    sim.wipe();
    if (sim.made.some(o => !o.dead)) bad.push("Start over left the Ranger, his target or an arrow in the hall");
    return bad;
  }],

  // Gate shards (hub.js SHARDS): one to start, one for each boss beaten, one spent on each gate woken, in any order. Out of them, a sleeping gate says so.
  ["hub gates, shards: on a fresh save every gate sleeps and any of them can be woken with the one shard; that spends it, and then a sleeping gate says the player is out of shards and F does nothing; beating a boss gives one back; debug key G wakes every gate, a second press undoes it, the save untouched", () => {
    const code = script("HUB_Area", "Hub gates."), bad = [], saved = global.localStorage;
    const gate = (name, x, v) => Object.assign(obj(name, { vars: Object.assign({ Note: "", Shown: "" }, v), extra: { getAnimationName() { return this.anim; }, getAnimationFrame: () => 0 } }), { x, y: 420, h: 236 });
    const torii = gate("Hub_Gate_Torii", 1850, { Scene: "Samurai_Fight", Label: "The Samurai", State: "active", Order: "1" });
    const blades = gate("Hub_Gate_Blades", 960, { Scene: "Bladekeeper_Fight", Label: "The Bladekeeper", State: "active", Order: "5" });
    const cat = gate("Hub_Gate_Cat", 330, { Scene: "Cat_Fight", Label: "Ferocious Beast", State: "active", Order: "6" });
    const player = obj("Player", { extra: { getAnimationName() { return this.anim; } } }), prompt = obj("Hub_Prompt"); player.x = 2400; player.y = 600;
    const gvars = vars(); gvars.get("JustBeaten").setString("");
    const fresh = "{\"awakened\":{},\"beaten\":{}}", store = { "SoulRush.progress": fresh };
    global.localStorage = { setItem: (k, v) => { store[k] = v; }, getItem: k => store[k] };
    let pressed = new Set();
    const scene = { getName: () => "HUB_Area", __cameraFollow: { x: 2400, y: 360 }, createObject: n => new Proxy(obj(n), { get: (t, k) => k in t ? t[k] : () => {} }),
      getObjects: n => ({ Player: [player], Hub_Prompt: [prompt], Hub_Gate_Torii: [torii], Hub_Gate_Blades: [blades], Hub_Gate_Cat: [cat] })[n] || [],
      getTimeManager: TIME,
      getLayer: () => ({ getCameraX: () => 2400, getCameraY: () => 360, getRenderer: () => ({ getRendererObject: () => ({ addChild() {} }) }) }),
      getGame: () => ({ getGameResolutionWidth: () => 1280, getGameResolutionHeight: () => 720, getVariables: () => gvars, getSoundManager: () => ({ playSound() {} }) }) };
    const gd = { evtTools: { input: { wasKeyJustPressed: (s, k) => pressed.has(k) }, runtimeScene: { replaceScene() {} } } };
    const fn = scriptFn(code), frame = (...keys) => { pressed = new Set(keys); fn(scene, gd); pressed = new Set(); }, run = n => { for (let i = 0; i < n; i++) frame(); };
    const shown = g => g.getVariables().get("Shown").getAsString(), st = () => scene.__hubGates;
    try {
      run(2);
      for (const [g, l] of [[torii, "Samurai"], [blades, "Bladekeeper"], [cat, "Cat"]]) if (shown(g) !== "ready") bad.push("on a fresh save the " + l + "'s gate shows " + JSON.stringify(shown(g)) + ", not ready to wake");
      if (st().shards !== 1) bad.push("a fresh save should have 1 shard, has " + st().shards);
      // G: every gate awake, and back; the save untouched.
      frame("g"); run(2);
      for (const [g, l] of [[torii, "Samurai"], [blades, "Bladekeeper"], [cat, "Cat"]]) if (shown(g) !== "active") bad.push("with G the " + l + "'s gate shows " + JSON.stringify(shown(g)) + ", not awake");
      frame("g"); run(2);
      for (const [g, l] of [[blades, "Bladekeeper"], [cat, "Cat"]]) if (shown(g) !== "ready") bad.push("a second G left the " + l + "'s gate " + JSON.stringify(shown(g)));
      if (store["SoulRush.progress"] !== fresh) bad.push("G touched the save: " + store["SoulRush.progress"]);
      // Wake the Bladekeeper's gate first (out of the old order): it spends the shard.
      player.x = 960; run(2);
      if (prompt.text !== "[F] Awaken - The Bladekeeper  (Gate shards: 1)") bad.push("at the steel gate the prompt says " + JSON.stringify(prompt.text));
      frame("f"); run(400);
      if (!JSON.parse(store["SoulRush.progress"]).awakened.Bladekeeper_Fight) bad.push("F with a shard did not wake the Bladekeeper's gate");
      if (shown(blades) !== "active") bad.push("the woken steel gate shows " + JSON.stringify(shown(blades)));
      if (st().shards !== 0) bad.push("waking a gate should spend the shard, has " + st().shards);
      // Out of shards at the cat tree: the prompt says so and F does nothing.
      player.x = 330; run(2);
      if (!/^Ferocious Beast - out of gate shards\. Defeat a gate guardian/.test(prompt.text)) bad.push("out of shards the prompt says " + JSON.stringify(prompt.text));
      frame("f"); run(5);
      if (st().cut || player.getVariables().get("ControlsLocked").getAsBoolean() || JSON.parse(store["SoulRush.progress"]).awakened.Cat_Fight) bad.push("F with no shards must do nothing");
      // A boss beaten: one shard back, and the cat tree can be woken.
      gvars.get("BossesBeaten").getChild("Bladekeeper_Fight").setBoolean(true); run(2);
      if (st().shards !== 1) bad.push("beating a boss should give a shard back, has " + st().shards);
      if (prompt.text !== "[F] Awaken - Ferocious Beast  (Gate shards: 1)") bad.push("with a shard again the prompt says " + JSON.stringify(prompt.text));
    } finally { global.localStorage = saved; }
    return bad;
  }],

  // Game modes (the menu's New Game screen saves progress.mode): tailored opens the gates one at a time in hub.js's order, free (and a save with no mode) is the shard rule above.
  ["hub gates, tailored mode: only the next unbeaten gate in order can be woken, the others are sealed and say which boss comes first, beating a boss opens the next, debug key G still opens all; free mode and a save with no mode wake any gate", () => {
    const code = script("HUB_Area", "Hub gates."), bad = [], saved = global.localStorage;
    const gate = (name, x, v) => Object.assign(obj(name, { vars: Object.assign({ Note: "", Shown: "" }, v), extra: { getAnimationName() { return this.anim; }, getAnimationFrame: () => 0 } }), { x, y: 420, h: 236 });
    const torii = gate("Hub_Gate_Torii", 1850, { Scene: "Samurai_Fight", Label: "The Samurai", State: "active", Order: "1" });
    const eclipse = gate("Hub_Gate_Eclipse", 2950, { Scene: "Leaf_Ranger_Fight", Label: "The Leaf Ranger", State: "active", Order: "2" });
    const blades = gate("Hub_Gate_Blades", 960, { Scene: "Bladekeeper_Fight", Label: "The Bladekeeper", State: "active", Order: "5" });
    const make = progress => {
      const player = obj("Player", { extra: { getAnimationName() { return this.anim; } } }), prompt = obj("Hub_Prompt"); player.x = 2400; player.y = 600;
      const gvars = vars(); gvars.get("JustBeaten").setString("");
      const store = { "SoulRush.progress": progress };
      global.localStorage = { setItem: (k, v) => { store[k] = v; }, getItem: k => store[k] };
      let pressed = new Set();
      const scene = { getName: () => "HUB_Area", __cameraFollow: { x: 2400, y: 360 }, createObject: n => new Proxy(obj(n), { get: (t, k) => k in t ? t[k] : () => {} }),
        getObjects: n => ({ Player: [player], Hub_Prompt: [prompt], Hub_Gate_Torii: [torii], Hub_Gate_Eclipse: [eclipse], Hub_Gate_Blades: [blades] })[n] || [],
        getTimeManager: TIME,
        getLayer: () => ({ getCameraX: () => 2400, getCameraY: () => 360, getRenderer: () => ({ getRendererObject: () => ({ addChild() {} }) }) }),
        getGame: () => ({ getGameResolutionWidth: () => 1280, getGameResolutionHeight: () => 720, getVariables: () => gvars, getSoundManager: () => ({ playSound() {} }) }) };
      const gd = { evtTools: { input: { wasKeyJustPressed: (s, k) => pressed.has(k) }, runtimeScene: { replaceScene() {} } } };
      const fn = scriptFn(code), frame = (...keys) => { pressed = new Set(keys); fn(scene, gd); pressed = new Set(); };
      return { player, prompt, gvars, store, scene, frame, run: n => { for (let i = 0; i < n; i++) frame(); }, shown: g => g.getVariables().get("Shown").getAsString() };
    };
    try {
      let h = make("{\"awakened\":{},\"beaten\":{},\"mode\":\"tailored\"}"); h.run(2);
      if (h.shown(torii) !== "ready" || h.shown(eclipse) !== "locked" || h.shown(blades) !== "locked") bad.push("tailored, fresh: the Samurai's gate should be ready and the others sealed, got " + [h.shown(torii), h.shown(eclipse), h.shown(blades)]);
      h.player.x = 960; h.run(2);
      if (h.prompt.text !== "The Bladekeeper - not yet: defeat The Samurai first") bad.push("tailored, at the steel gate the prompt says " + JSON.stringify(h.prompt.text));
      h.frame("f"); h.run(400);
      if (JSON.parse(h.store["SoulRush.progress"]).awakened.Bladekeeper_Fight || h.shown(blades) !== "locked") bad.push("tailored: F woke a gate that is not next");
      h.player.x = 1850; h.run(2);
      if (h.prompt.text !== "[F] Awaken - The Samurai  (Gate shards: 1)") bad.push("tailored, at the first gate the prompt says " + JSON.stringify(h.prompt.text));
      h.frame("g"); h.run(2);
      if (h.shown(blades) !== "active" || h.shown(eclipse) !== "active") bad.push("tailored: debug key G should still open every gate");
      h.frame("g"); h.run(2);
      if (h.shown(blades) !== "locked") bad.push("tailored: a second G should close them again");
      h.gvars.get("BossesBeaten").getChild("Samurai_Fight").setBoolean(true); h.run(2);
      if (h.shown(torii) !== "completed" || h.shown(eclipse) !== "ready" || h.shown(blades) !== "locked") bad.push("tailored, Samurai beaten: the Leaf Ranger's gate should be next (ready), the Bladekeeper's still sealed, got " + [h.shown(torii), h.shown(eclipse), h.shown(blades)]);
      h.player.x = 960; h.run(2);
      if (h.prompt.text !== "The Bladekeeper - not yet: defeat The Leaf Ranger first") bad.push("tailored, after the Samurai the steel gate says " + JSON.stringify(h.prompt.text));
      for (const [label, save] of [["free", "{\"awakened\":{},\"beaten\":{},\"mode\":\"free\"}"], ["no mode (an old save)", "{\"awakened\":{},\"beaten\":{}}"]]) {
        h = make(save); h.run(2);
        if (h.shown(torii) !== "ready" || h.shown(eclipse) !== "ready" || h.shown(blades) !== "ready") bad.push(label + ": every gate should be ready to wake, got " + [h.shown(torii), h.shown(eclipse), h.shown(blades)]);
      }
    } finally { global.localStorage = saved; }
    return bad;
  }],

  ["hub gates: the Gunslinger's desert door opens after the Leaf Ranger, past the sealed Fire Knight; F wakes it, then enters", () => {
    const code = script("HUB_Area", "Hub gates."), bad = [];
    const gate = (name, x, v) => Object.assign(obj(name, { vars: Object.assign({ Note: "", Shown: "" }, v), extra: { getAnimationName() { return this.anim; }, getAnimationFrame: () => 0 } }), { x, y: 420, h: 236 });
    const eclipse = gate("Hub_Gate_Eclipse", 2950, { Scene: "Leaf_Ranger_Fight", Label: "The Leaf Ranger", State: "active", Order: "2" });
    const infernal = gate("Hub_Gate_Infernal", 3475, { Scene: "", Label: "The Fire Knight", State: "locked", Order: "3", Note: "under construction" });
    const desert = gate("Hub_Gate_Desert", 3988, { Scene: "Gunslinger", Label: "The Gunslinger", State: "active", Order: "4" });
    const player = obj("Player", { extra: { getAnimationName() { return this.anim; } } }), prompt = obj("Hub_Prompt");
    player.x = 3988; player.y = 600;
    const gvars = vars(); gvars.get("JustBeaten").setString("");
    const store = { "SoulRush.progress": "{\"awakened\":{\"Samurai_Fight\":true,\"Leaf_Ranger_Fight\":true},\"beaten\":{\"Samurai_Fight\":true,\"Leaf_Ranger_Fight\":true}}" };
    global.localStorage = { setItem: (k, v) => { store[k] = v; }, getItem: k => store[k] };
    let pressed = new Set(), replaced = null;
    const scene = { getName: () => "HUB_Area", __cameraFollow: { x: 3988, y: 360 },
      getObjects: n => ({ Player: [player], Hub_Prompt: [prompt], Hub_Gate_Eclipse: [eclipse], Hub_Gate_Infernal: [infernal], Hub_Gate_Desert: [desert] })[n] || [],
      getTimeManager: TIME,
      getLayer: () => ({ getCameraX: () => 3988, getCameraY: () => 360, getRenderer: () => ({ getRendererObject: () => ({ addChild() {} }) }) }),
      getGame: () => ({ getGameResolutionWidth: () => 1280, getGameResolutionHeight: () => 720, getVariables: () => gvars, getSoundManager: () => ({ playSound() {} }) }) };
    const gd = { evtTools: { input: { wasKeyJustPressed: (s, k) => pressed.has(k) }, runtimeScene: { replaceScene: (s, n) => { replaced = n; } } } };
    const fn = scriptFn(code);
    const frame = (...keys) => { pressed = new Set(keys); fn(scene, gd); pressed = new Set(); };
    const run = n => { for (let i = 0; i < n; i++) frame(); };
    run(2);
    if (infernal.getVariables().get("Shown").getAsString() !== "locked") bad.push("the Fire Knight's gate isn't sealed");
    if (prompt.text !== "[F] Awaken - The Gunslinger  (Gate shards: 1)") bad.push("at the desert door the prompt says " + JSON.stringify(prompt.text) + ", not \"[F] Awaken - The Gunslinger  (Gate shards: 1)\"");
    frame("f"); run(300);
    if (!JSON.parse(store["SoulRush.progress"]).awakened.Gunslinger) bad.push("F didn't awaken the Gunslinger's gate");
    if (desert.anim !== "active") bad.push("the awakened desert door shows " + JSON.stringify(desert.anim) + ", not its active loop");
    if (player.getVariables().get("ControlsLocked").getAsBoolean()) bad.push("the awakening left the player locked");
    frame("f");
    // Stepping in fades to black first (about 0.45 s) with the controls locked, and only then loads the scene.
    if (replaced) bad.push("the gate loaded " + replaced + " at once instead of fading to black first");
    if (!player.getVariables().get("ControlsLocked").getAsBoolean()) bad.push("the controls must be locked while the gate fades out");
    run(10); if (replaced) bad.push("the gate loaded the scene after only 10 frames of the fade");
    run(40);
    if (replaced !== "Gunslinger") bad.push("F at the awakened door loaded " + JSON.stringify(replaced) + ", not the Gunslinger");
    return bad;
  }],

  ["hub card: a hidden skill new to the save (the Cat petted, the Samurai's petal trial) shows HIDDEN SKILL OBTAINED once, after the gate's cutscene; old ones and ordinary wins don't", () => {
    const code = script("HUB_Area", "Hub gates."), bad = [], saved = { PIXI: global.PIXI, localStorage: global.localStorage };
    const run = (stored, gains, from) => {
      const texts = [], boxes = [];
      const Node = function () { const n = this; n.children = []; n.addChild = c => n.children.push(c); for (const m of ["clear", "beginFill", "endFill", "drawRect", "drawPolygon"]) n[m] = () => {}; n.destroy = () => { n.gone = true; }; };
      global.PIXI = { Graphics: Node, Container: function () { Node.call(this); boxes.push(this); }, Text: function (s) { this.s = s; texts.push(s); } };
      const gvars = vars(); gvars.get("JustBeaten").setString(from); for (const f of gains) gvars.get("BossesBeaten").getChild(f).setBoolean(true);
      const store = { "SoulRush.progress": JSON.stringify({ awakened: {}, beaten: stored }) };
      global.localStorage = { setItem: (k, v) => { store[k] = v; }, getItem: k => store[k] };
      const gate = Object.assign(obj("Hub_Gate_Cat", { vars: { Scene: "Cat_Fight", Label: "Ferocious Beast", State: "active", Order: "6", Note: "", Shown: "" }, extra: { getAnimationName() { return this.anim; }, getAnimationFrame: () => 0 } }), { x: 1000, y: 420, h: 236 });
      const player = obj("Player", { extra: { getAnimationName() { return this.anim; } } }); player.x = 100; player.y = 600;
      const scene = { getName: () => "HUB_Area", __cameraFollow: { x: 1000, y: 360 }, getObjects: n => ({ Player: [player], Hub_Gate_Cat: [gate] })[n] || [],
        getTimeManager: TIME,
        getLayer: () => ({ getCameraX: () => 1000, getCameraY: () => 360, getRenderer: () => ({ getRendererObject: () => ({ addChild() {} }) }) }),
        getGame: () => ({ getGameResolutionWidth: () => 1280, getGameResolutionHeight: () => 720, getVariables: () => gvars, getSoundManager: () => ({ playSound() {} }) }) };
      const fn = scriptFn(code), gd = { evtTools: { input: { wasKeyJustPressed: () => false }, runtimeScene: { replaceScene() {} } } };
      let early = false; const looks = [];
      for (let i = 0; i < 900; i++) { fn(scene, gd); if (looks[looks.length - 1] !== gate.anim) looks.push(gate.anim); if (scene.__hubGates.cut && boxes.length) early = true; }
      return { texts, boxes, early, looks };
    };
    try {
      for (const [why, gains, from, names] of [["the Cat petted", ["Cat_Fight", "Cat_Friend"], "Cat_Fight", ["Zoomies"]], ["the petal trial", ["Samurai_Fight", "Samurai_Petal"], "Samurai_Fight", ["Petal step", "Petal counter"]]]) {
        const r = run({}, gains, from);
        if (r.boxes.length !== 1 || r.texts[0] !== "HIDDEN SKILL OBTAINED" || !names.every(n => String(r.texts[1]).includes(n))) bad.push(why + ": expected one card naming " + names + ", got " + r.boxes.length + " " + r.texts);
        else if (!r.boxes[0].gone) bad.push(why + ": the card should go by itself");
        if (r.early) bad.push(why + ": the card must wait for the gate's cutscene");
      }
      // Back from the Cat, its gate never shows the tabby again: the live loop with an empty perch, then the completed art.
      for (const gains of [["Cat_Fight"], ["Cat_Fight", "Cat_Fight_Spared"], ["Cat_Fight", "Cat_Friend"]]) { const looks = run({}, gains, "Cat_Fight").looks.join(" > "); if (looks !== "emptied > completed") bad.push("the Cat's gate on the way back (" + gains + ") showed " + looks); }
      const late = run({ Samurai_Fight: true }, ["Samurai_Petal"], "Samurai_Fight");
      if (late.boxes.length !== 1) bad.push("earned on a rematch it should still show");
      if (run({ Cat_Fight: true, Cat_Friend: true }, ["Cat_Fight", "Cat_Friend"], "Cat_Fight").boxes.length) bad.push("one already in the save must not show again");
      if (run({}, ["Cat_Fight", "Cat_Fight_Spared"], "Cat_Fight").boxes.length) bad.push("a mercy is not a hidden skill");
    } finally { global.PIXI = saved.PIXI; global.localStorage = saved.localStorage; }
    return bad;
  }],

  ["fight UI: the boss block stays hidden through the Samurai's opening; Desperation shows x1-x3 after the curse flames", () => {
    const code = script("Combat_Shared", "Fight UI layout"), bad = [];
    let cb = null; const gd = { registerRuntimeScenePostEventsCallback: f => { cb = f; } };
    const pv = vars({ CurseStacks: 0, DesperationMax: 3, Posture: 0, MaxPosture: 100, IsDeathblow: false });
    const player = obj("Player", { extra: { getVariables: () => pv } });
    const bv = vars({ AIState: "Kneel", Lives: 2 }), boss = obj("Samurai_NPC", { extra: { getVariables: () => bv } });
    const curse = obj("Curse_Icon", { extra: { x: 268, y: 57, layer: "UI" } }), hp = obj("Enemy_HP_Bar"), post = obj("Enemy_Posture_Bar"), name = obj("Enemy_HP_Text");
    const objs = { Player: [player], Samurai_NPC: [boss], Curse_Icon: [curse], Enemy_HP_Bar: [hp], Enemy_Posture_Bar: [post], Enemy_HP_Text: [name] };
    const scene = { __fightUI: true, hasLayer: () => true, getName: () => "Samurai_Fight", getObjects: n => objs[n] || [], createObject: n => { const o = obj(n); objs[n] = [o]; return o; },
      getGame: () => ({ getGameResolutionWidth: () => 1280, getGameResolutionHeight: () => 720 }), getElapsedTime: FRAME,
      getLayer: () => ({ getRenderer: () => ({ getRendererObject: () => ({ addChild() {} }) }) }) };
    const saved = global.gdjs; global.gdjs = gd; delete gd.__soulRushFightUI;
    try { scriptFn(code)(scene, gd); } finally { global.gdjs = saved; }
    if (!cb) return ["the fight UI didn't register its layout callback"];
    const step = n => { for (let i = 0; i < n; i++) cb(scene); };
    for (const state of ["Kneel", "Rise", "Bow"]) { bv.get("AIState").v = state; step(30); if (hp.op > 5) bad.push("boss bar visible during " + state + " (opacity " + Math.round(hp.op) + ")"); }
    bv.get("AIState").v = "Waiting"; step(60);
    if (hp.op < 240) bad.push("boss bar didn't fade in after the opening (opacity " + Math.round(hp.op) + ")");
    if (hp.getLayer() !== "UI" || Math.abs(hp.x - 360) > 1) bad.push("boss HP bar not at the bottom centre on the UI layer (" + hp.getLayer() + " " + hp.x + "," + hp.y + ")");
    if (name.text !== "The Samurai") bad.push("boss name is " + JSON.stringify(name.text));
    if (objs.Desperation_Icon && !objs.Desperation_Icon[0].hidden) bad.push("Desperation icon showing with no curse");
    for (const [stacks, want] of [[1, "x1"], [2, "x2"], [4, "x3"]]) {
      pv.get("CurseStacks").v = stacks; curse.w = 31 * stacks; step(30);
      const di = objs.Desperation_Icon && objs.Desperation_Icon[0], dc = objs.Desperation_Count && objs.Desperation_Count[0];
      if (!di || di.hidden) { bad.push("Desperation icon not shown at " + stacks + " stacks"); continue; }
      if (!dc || dc.text !== want) bad.push("Desperation count at " + stacks + " stacks is " + (dc && dc.text) + ", expected " + want);
      if (Math.abs(di.x - (268 + 31 * stacks + 5)) > 1) bad.push("Desperation icon not right after the flames at " + stacks + " stacks (x " + di.x + ")");
    }
    pv.get("CurseStacks").v = 0; curse.hidden = true; step(2);
    if (!objs.Desperation_Icon[0].hidden) bad.push("Desperation icon still shown after the curse lifted");
    return bad;
  }],

  ["deflect: both deflects use the Desperation window; one press stops only one ranged attack", () => {
    const { scenes, sheets } = load(), bad = [];
    let uses = 0; // (A ">" check is the Desperation glow, which asks whether the base window was missed, so it is not counted.)
    for (const x of scenes.concat(sheets)) walk(x.events, e => { for (const c of e.conditions || []) if (c.type.value === "CompareObjectTimer" && String(c.parameters[1]).includes("DeflectTimer") && String(c.parameters[3]).includes("DeflectWindow") && !String(c.parameters[3]).includes("PerfectFraction") && c.parameters[2] !== ">") { uses++; if (!/DeflectWindowNow/.test(c.parameters[3])) bad.push(x.file + " deflects with " + c.parameters[3] + " instead of DeflectWindowNow"); } });
    if (uses < 2) bad.push("expected two deflect checks (Combat_Shared and the Gunslinger), found " + uses);
    const cs = sheets.find(s => s.name === "Combat_Shared");
    let window = null; walk(cs.events, e => { for (const a of e.actions || []) if (a.parameters && a.parameters[1] === "DeflectWindowNow") window = a.parameters[3]; });
    if (!window || !/DesperationStep/.test(window) || !/DesperationMax/.test(window) || !/CurseStacks/.test(window)) bad.push("DeflectWindowNow isn't DeflectWindow + DesperationStep x min(CurseStacks, DesperationMax): " + window);
    let rangedRule = false; walk(cs.events, e => { for (const c of e.conditions || []) if (c.type.value === "BuiltinCommonInstructions::Or" && JSON.stringify(c).includes("DeflectRangedUsed")) rangedRule = true; });
    if (!rangedRule) bad.push("the one-ranged-attack-per-press rule is gone from the deflect");
    return bad;
  }],

  ["Leaf Ranger sounds: the chosen set has every kind, its files exist, and the impact cooldown holds", () => {
    const code = script("Leaf_Ranger_Boss", "const USE ="), bad = [];
    const played = [];
    const scene = { getGame: () => ({ getSoundManager: () => ({ playSound: (f, l, v) => played.push({ f, v }) }) }), getObjects: () => [] };
    new Function("runtimeScene", code)(scene);
    const S = scene.__lrSfx;
    for (const kind of ["draw", "bow", "whistle", "land", "fall", "impact"]) {
      const list = S.set[kind];
      if (!list || !list.length) { bad.push("set has no " + kind + " sounds"); continue; }
      for (const f of list) if (!exists(f)) bad.push(kind + " file missing: " + f);
      if (!(S.set.vol[kind] > 0)) bad.push(kind + " has no volume");
    }
    played.length = 0; S.play("impact"); S.play("impact");
    if (played.length !== 1) bad.push("two impacts at once both played (the cooldown should drop the second)");
    if (/wow/i.test(code)) bad.push("the WoW placeholder set is back in the helper");
    return bad;
  }],

  ["0 HP gives a deathblow: the Leaf Ranger's and the Samurai's life holds and death holds are in place", () => {
    // At 0 HP a boss kneels with the deathblow orb instead of losing the life (phase change) or dying at once; the
    // deathblow, or the stun running out, then leads into the next phase or the death animation.
    const bad = [];
    const BOSSES = [
      { scene: "Leaf_Ranger_Fight", who: "Leaf Ranger", obj: "Leaf_Ranger", sheet: "Leaf_Ranger_Boss" },
      { scene: "Samurai_Fight", who: "Samurai", obj: "Samurai_NPC", sheet: "Samurai_Boss" },
      { scene: "Fire_Knight_Fight", who: "Fire Knight", obj: "Fire_Knight", sheet: "Fire_Knight_Boss" }
    ];
    for (const B of BOSSES) {
      const scene = load().scenes.find(s => s.name === B.scene);
      if (!scene) { bad.push(B.scene + " not found"); continue; }
      const ev = scene.events, at = start => ev.findIndex(e => e.type === "BuiltinCommonInstructions::Comment" && e.comment.startsWith(start));
      const link = t => ev.findIndex(e => e.type === "BuiltinCommonInstructions::Link" && e.target === t);
      const cs = link("Combat_Shared"), sheet = link(B.sheet);
      const holds = [B.who + " death hold: his HP reached 0 on his last life", B.who + " death hold: no deathblow came", B.who + " life hold: his HP reached 0 with a life to spare", B.who + " life hold: no deathblow came", B.who + " life hold: the life is gone"];
      for (const h of holds) {
        const i = at(h);
        if (i < 0) { bad.push(B.scene + ": missing event: " + h + "..."); continue; }
        // After Combat_Shared (which sets JustLostLife / JustDied) and before the boss's sheet (which would react).
        if (!(cs < i && i < sheet)) bad.push(B.scene + ": \"" + h + "\" must sit between the Combat_Shared and " + B.sheet + " links");
        const e = ev[i + 1], conds = JSON.stringify(e.conditions);
        // The deathblow takes its life the same way; a hold must never catch the deathblow's own life loss.
        if (/HP reached 0|no deathblow came/.test(h) && !(conds.includes("IsDeathblow") && conds.includes("False"))) bad.push(B.scene + ": \"" + h + "\" must skip during a deathblow (Player.IsDeathblow False)");
      }
      const life = ev[at(B.who + " life hold: his HP reached 0") + 1];
      if (life && !JSON.stringify(life.actions).includes("\"Lives\",\"+\",\"1\"")) bad.push(B.scene + ": the life hold must give the life back (Lives + 1)");
      for (const v of ["DeathHold", "LifeHold"]) if (!(scene.objects.find(o => o.name === B.obj).variables || []).some(x => x.name === v)) bad.push(B.scene + ": " + B.obj + " has no " + v + " variable");
    }
    // The Samurai: kept kneeling through the hold, and his death carries on from the kneel, before the hidden ending.
    const sam = load().scenes.find(s => s.name === "Samurai_Fight");
    if (sam) {
      const ev = sam.events, json = JSON.stringify(ev);
      if (!/"KneelTimer\\""/.test(json) || !json.includes("Samurai holds: while he kneels at 0 HP")) bad.push("Samurai_Fight: the holds must keep resetting KneelTimer, or he stands up mid-hold");
      const cont = ev.findIndex(e => e.type === "BuiltinCommonInstructions::Comment" && e.comment.startsWith("Samurai death hold: his sheet starts Samurai_Death"));
      const hidden = ev.findIndex(e => e.type === "BuiltinCommonInstructions::Comment" && e.comment.startsWith("Hidden ending: earned"));
      if (cont < 0) bad.push("Samurai_Fight: missing the death-from-the-kneel event");
      else if (hidden >= 0 && cont > hidden) bad.push("Samurai_Fight: the death-from-the-kneel event must come before the hidden ending, so the earned petal ending still takes over");
    }
    return bad;
  }],

  ["Leaf Ranger dodge: the roll has i-frames (Invulnerable for its whole length) and the dodge interval is re-rolled between 1 and 3 (2 to 4 until the user asked for more rolls, 2026-12-08)", () => {
    const bad = [], sheet = load().sheets.find(s => s.name === "Leaf_Ranger_Boss");
    if (!sheet) return ["Leaf_Ranger_Boss not found"];
    const has = (e, s) => JSON.stringify(e.actions || []).includes(s);
    let enter = 0, leave = 0, reroll = 0;
    let prev = "";
    walk(sheet.events, e => {
      if (e.type === "BuiltinCommonInstructions::Comment") prev = e.comment;
      if (e.type !== "BuiltinCommonInstructions::Standard") return;
      // Entering the roll: sets AIState "Roll" and the roll animation.
      if (has(e, "\"AIState\",\"=\",\"\\\"Roll\\\"\"") && has(e, "Ranger_roll")) { enter++; if (!has(e, "\"Invulnerable\",\"True\"")) bad.push("entering the roll must set Invulnerable True"); }
      // Leaving the roll: AIState back to Neutral when the roll animation has ended.
      if (prev.startsWith("Roll over") && JSON.stringify(e.conditions).includes("HasAnimationEnded") && has(e, "\"AIState\",\"=\",\"\\\"Neutral\\\"\"")) { leave++; if (!has(e, "\"Invulnerable\",\"False\"")) bad.push("the end of the roll must clear Invulnerable"); }
      if (has(e, "\"DodgeEvery\",\"=\",\"RandomInRange(1, 3)\"")) reroll++;
    });
    if (enter !== 2) bad.push("expected two roll entries (the dodge and the escape roll-away), found " + enter);
    if (leave !== 1) bad.push("expected one roll exit, found " + leave);
    if (reroll !== 1) bad.push("the dodge must re-roll DodgeEvery with RandomInRange(1, 3) after each dodge");
    return bad;
  }],

  ["Leaf Ranger mini-stagger: quick hits make him flinch with take-hit, on a cooldown, before the thorn wall can take the count", () => {
    const bad = [], { sheets, scenes } = load(), sheet = sheets.find(s => s.name === "Leaf_Ranger_Boss"), scene = scenes.find(s => s.name === "Leaf_Ranger_Fight");
    if (!sheet || !scene) return ["Leaf_Ranger_Boss or Leaf_Ranger_Fight not found"];
    const ev = sheet.events, at = start => ev.findIndex(e => e.type === "BuiltinCommonInstructions::Comment" && e.comment.startsWith(start));
    const m = at("Mini-stagger"), w = at("Thorn wall");
    if (m < 0) return ["missing the mini-stagger event"];
    if (w >= 0 && m > w) bad.push("the mini-stagger must come before the thorn wall, so it takes the hit count first");
    const e = ev[m + 1], conds = JSON.stringify(e.conditions), acts = JSON.stringify(e.actions);
    for (const s of ["MiniHits", "StaggerTimer", "IsPostureBroken", "Invulnerable", "JustLostLife", "JustDied"]) if (!conds.includes(s)) bad.push("the mini-stagger must check " + s);
    if (!acts.includes("Ranger_take_hit") || !acts.includes("\\\"Stagger\\\"")) bad.push("the mini-stagger must enter Stagger with the take-hit animation");
    if (!acts.includes("\"HitCount\",\"=\",\"0\"")) bad.push("the mini-stagger must reset HitCount (or the wall fires right after)");
    if (!acts.includes("StaggerTimer")) bad.push("the mini-stagger must restart its cooldown timer");
    const vars = (scene.objects.find(o => o.name === "Leaf_Ranger").variables || []);
    for (const v of ["MiniHits", "StaggerCooldown"]) if (!vars.some(x => x.name === v)) bad.push("Leaf_Ranger has no " + v + " variable");
    return bad;
  }],

  ["Leaf Ranger air combos: codes Q (poison) and W (entangle) are in his phase 2 rotation and fire a fan of three aimed arrows; the classic volley is untouched", () => {
    const bad = [], { sheets, scenes } = load(), sheet = sheets.find(s => s.name === "Leaf_Ranger_Boss"), scene = scenes.find(s => s.name === "Leaf_Ranger_Fight");
    if (!sheet || !scene) return ["Leaf_Ranger_Boss or Leaf_Ranger_Fight not found"];
    // The event after the comment that starts with `s`, wherever it sits (the codes are nested in the rotation event).
    const next = (s, list = sheet.events) => { for (let i = 0; i < list.length; i++) { if (list[i].type === "BuiltinCommonInstructions::Comment" && list[i].comment.startsWith(s)) return list[i + 1]; const r = list[i].events && next(s, list[i].events); if (r) return r; } return null; };
    const lf = scene.objects.find(o => o.name === "Leaf_Ranger"), arrow = scene.objects.find(o => o.name === "Ranger_Arrow");
    const rot = (lf.variables.find(v => v.name === "RotP2") || {}).value || "";
    for (const c of ["Q", "W"]) if (!rot.includes(c)) bad.push("RotP2 (" + rot + ") has no " + c);
    for (const [code, kind, text] of [["Q", "poison", "Code Q"], ["W", "entangle", "Code W"]]) {
      const e = next(text);
      if (!e) { bad.push("missing " + text); continue; }
      const j = JSON.stringify(e);
      if (!j.includes("\\\"" + code + "\\\"") || !j.includes("\"AirKind\",\"=\",\"\\\"" + kind + "\\\"\"") || !j.includes("\\\"Air\\\"")) bad.push(text + " must enter the Air state with AirKind " + kind);
    }
    if (!JSON.stringify(next("Code A")).includes("\"AirKind\",\"=\",\"\\\"\\\"\"")) bad.push("Code A (classic volley) must clear AirKind");
    const vol = next("Air volley: on frame 6"), fan = next("Air combo (AirKind");
    if (!vol || !fan) return bad.concat("missing the volley or the fan event");
    if (!JSON.stringify(vol.conditions).includes("AirKind")) bad.push("the classic volley must only fire when AirKind is empty");
    if (!JSON.stringify(fan.conditions).includes("AirKind") || !JSON.stringify(fan.conditions).includes("inverted")) bad.push("the fan must only fire when AirKind is not empty");
    const fj = JSON.stringify(fan.events);
    if (!fj.includes("Ranger_Arrow") || !fj.includes("\"repeatExpression\":\"3\"") || !fj.includes("atan2") || !fj.includes("Leaf_Ranger.VariableString(AirKind)")) bad.push("the fan must create 3 Ranger_Arrow aimed with atan2, with Kind taken from AirKind");
    if (!fj.includes("PoisonDamage") || !fj.includes("EntangleDamage")) bad.push("the fan's arrows must take poison and entangle damage");
    const fly = next("Arrows: fly straight");
    if (!JSON.stringify(fly.actions).includes("Ranger_Arrow.Variable(Vy)")) bad.push("arrows must move along Vy");
    const wall = next("Arrow reached an arena wall");
    if (!JSON.stringify(wall.conditions).includes("Invisible_Wall")) bad.push("an arrow reaching a wall or the floor must stick (collision with Invisible_Wall)");
    if (!lf.variables.some(v => v.name === "AirKind") || !lf.variables.some(v => v.name === "AirSpread")) bad.push("Leaf_Ranger needs AirKind and AirSpread");
    if (!arrow.variables.some(v => v.name === "Vy")) bad.push("Ranger_Arrow needs a Vy variable");
    // Entangle leaves vines: a root trap that lasts VineLife seconds and can't be cut. Poison leaves its cloud; other arrows a bush.
    const vine = next("Entangle arrow: leave a vine"), cutEv = next("Snare: a sword swing that hits an armed trap"), bushEv = next("Any other arrow");
    if (!vine || !JSON.stringify(vine.actions).includes("Ranger_Trap") || !JSON.stringify(vine.actions).includes("\"Vine\",\"=\",\"1\"") || !JSON.stringify(vine.actions).includes("VineLife")) bad.push("an entangle arrow must leave a Ranger_Trap vine (Vine 1, lasting VineLife)");
    const trap = scene.objects.find(o => o.name === "Ranger_Trap"), vineAnim = trap.animations.find(a => a.name === "Vine");
    if (!vineAnim || vineAnim.directions[0].sprites.length < 4 || !vineAnim.directions[0].looping) bad.push("Ranger_Trap needs a looping Vine animation (the idle, writhing vines)");
    if (vine && !JSON.stringify(vine.actions).includes("\\\"Vine\\\"")) bad.push("a new vine must play the Vine animation");
    if (!JSON.stringify(cutEv.conditions).includes("\"Vine\"")) bad.push("a sword swing must not cut a vine (the cut needs Vine = 0)");
    if (!JSON.stringify(bushEv.conditions).includes("entangle")) bad.push("the thorn bush must not also grow for an entangle arrow");
    if (!(lf.variables.find(v => v.name === "AirSpread") || {}).value >= 200) bad.push("AirSpread must be wide enough for X --- X --- X (200+)");
    if (!JSON.stringify(next("Aim each new arrow")).includes("GroundCY")) bad.push("the fan must aim at the ground around the player, so the arrows land AirSpread apart");
    if (!lf.variables.some(v => v.name === "VineLife") || !scene.objects.find(o => o.name === "Ranger_Trap").variables.some(v => v.name === "Vine")) bad.push("VineLife on Leaf_Ranger and Vine on Ranger_Trap are needed");
    return bad;
  }],

  ["boss UI: slim bars on the ground band, the arena lifted (camera base + extra floor rows), and the Leaf Ranger keeps his bars up when he loses a life", () => {
    const bad = [], { scenes, sheets } = load();
    const cs = sheets.find(s => s.name === "Combat_Shared");
    let all = ""; walk(cs.events, e => { if (e.type === "BuiltinCommonInstructions::JsCode") all += "\n" + codeOf(e); });
    const m = all.match(/const LIFT = (\d+);/), LIFT = m ? Number(m[1]) : 0;
    if (!LIFT) bad.push("Combat_Shared has no arena lift (LIFT)");
    if (!/__cameraBase = base/.test(all) || !/HUB_Area/.test(all.slice(all.indexOf("const LIFT")))) bad.push("the lift must set the camera base the shake rests around, and leave the hub alone");
    if (LIFT && all.indexOf("const LIFT") > all.indexOf("Hit-stop and screen shake. Events")) bad.push("the lift must run before the shake");
    for (const name of ["Leaf_Ranger_Fight", "Samurai_Fight", "Tutorial_Level"]) {
      const sc = scenes.find(s => s.name === name);
      if (!sc) { bad.push(name + " not found"); continue; }
      const floor = sc.instances.find(i => i.name === "Ground_Stuff");
      const rows = floor && JSON.parse(floor.stringProperties.find(p => p.name === "tilemap").value).dimY;
      // The floor may be stretched or moved in the editor, so check what matters: it must reach the bottom of the lifted view.
      if (!floor || floor.y + floor.height < 720 + LIFT) bad.push(name + ": the floor must reach the bottom of the lifted view (y " + (floor && floor.y) + " + height " + (floor && floor.height) + " < " + (720 + LIFT) + "), or a strip shows under it");
      if (!floor || !(rows >= 5)) bad.push(name + ": the floor needs extra tile rows under the lifted arena (has " + rows + " rows)");
      for (const [n, maxW, maxH] of [["Enemy_HP_Bar", 600, 30], ["Enemy_Posture_Bar", 420, 26]]) {
        const b = sc.instances.find(i => i.name === n && i.layer === "UI");
        if (!b) { bad.push(name + ": no " + n); continue; }
        if (b.width > maxW || b.height > maxH) bad.push(name + ": " + n + " is " + b.width + "x" + b.height + ", should be slim (at most " + maxW + "x" + maxH + ")");
        if (b.y + b.height > 720 - 8) bad.push(name + ": " + n + " runs off the bottom of the screen");
      }
    }
    // The block's top (the name) must be under the lifted floor surface (world 657, on screen 657 - LIFT).
    const ui = all.match(/HP_H = (\d+), POST_H = (\d+), MARGIN = (\d+), NAME_SIZE = (\d+)/);
    if (!ui) bad.push("can't read the fight UI sizes");
    else { const [, hh, ph, mg, ns] = ui.map(Number); const top = 720 - mg - hh - ph + 3 - ns - 8; if (top < 657 - LIFT) bad.push("the boss block starts at y " + top + ", above the floor surface at " + (657 - LIFT)); }
    // Leaf Ranger: losing a life must not hide his bars.
    const lr = sheets.find(s => s.name === "Leaf_Ranger_Boss");
    const find = list => { for (let i = 0; i < list.length; i++) { if (list[i].type === "BuiltinCommonInstructions::Comment" && list[i].comment.startsWith("Lost a life: leap to the far side")) return list[i + 1]; const r = list[i].events && find(list[i].events); if (r) return r; } return null; };
    const lost = find(lr.events);
    if (!lost) bad.push("missing the Leaf Ranger's lost-a-life event");
    else if (/"Hide"\},"parameters":\["Enemy_(HP|Posture)_Bar/.test(JSON.stringify(lost.actions))) bad.push("the Leaf Ranger's lost-a-life event hides his bars again");
    // The Samurai too: his intermission and his ultimate cast keep the bars up.
    const sm = sheets.find(s => s.name === "Samurai_Boss");
    const findC = (list, start) => { for (let i = 0; i < list.length; i++) { if (list[i].type === "BuiltinCommonInstructions::Comment" && list[i].comment.startsWith(start)) return list[i + 1]; const r = list[i].events && findC(list[i].events, start); if (r) return r; } return null; };
    for (const start of ["Boss: lost a life, so start the intermission", "Boss: at 75%, 50% and 25% HP"]) {
      const e = findC(sm.events, start);
      if (!e) bad.push("missing the Samurai event: " + start);
      else if (/"Hide"\},"parameters":\["Enemy_(HP|Posture)_Bar/.test(JSON.stringify(e.actions))) bad.push("the Samurai event \"" + start + "\" hides his bars");
    }
    return bad;
  }],

  ["floor: the arrows stick in the walls and floor by colliding with the Invisible_Wall pieces (no hard-coded height), and GroundCY still matches the floor", () => {
    // An arrow that reaches a wall or the floor sticks. It is a collision with Invisible_Wall (side walls and floor), so it follows them if they
    // move. GroundCY (his feet) and the many GroundCY + 124 spots still need the floor top to match, so check that too.
    const bad = [], { sheets, scenes } = load(), sc = scenes.find(s => s.name === "Leaf_Ranger_Fight"), lr = sheets.find(s => s.name === "Leaf_Ranger_Boss");
    const ground = Number(sc.objects.find(o => o.name === "Leaf_Ranger").variables.find(v => v.name === "GroundCY").value);
    const floor = sc.instances.find(i => i.name === "Ground_Stuff");
    if (floor.y !== ground + 124) bad.push("Ground_Stuff's top (" + floor.y + ") is not GroundCY + 124 (" + (ground + 124) + ")");
    const start = sc.instances.find(i => i.name === "Leaf_Ranger");
    if (start.y !== ground) bad.push("the Leaf Ranger starts at y " + start.y + " but GroundCY is " + ground);
    let hits = 0, literal = 0;
    walk(lr.events, e => { for (const c of (e.conditions || [])) {
      if (c.type.value === "CollisionNP" && c.parameters[0] === "Ranger_Arrow" && c.parameters[1] === "Invisible_Wall") hits++;
      for (const x of [c].concat(c.subInstructions || [])) if (x.parameters && x.parameters[0] === "Ranger_Arrow.Y()") literal++; } });
    if (hits !== 1) bad.push("expected one Ranger_Arrow / Invisible_Wall collision in the wall-stick event, found " + hits);
    if (literal) bad.push("an arrow's ground check is a hard-coded Y again; use the Invisible_Wall collision");
    if (!sc.instances.some(i => i.name === "Invisible_Wall" && i.y > 600)) bad.push("the scene has no Invisible_Wall floor for arrows to hit");
    return bad;
  }],

  ["debug keys: one switch (DEBUG_KEYS in Combat_Shared). On, nothing is touched; off, F2-F10, the numpad and the Samurai's 0 read as never pressed, normal keys still work", () => {
    const code = script("Combat_Shared", "const DEBUG_KEYS"), bad = [];
    if (!/const DEBUG_KEYS = true;/.test(code)) bad.push("DEBUG_KEYS must be true in development (flip it to false for the demo build)");
    const keys = ["F2", "F3", "F4", "F5", "F6", "F7", "F8", "F9", "F10", "Numpad0", "Numpad1", "Numpad9", "NumpadReturn", "NumpadAdd", "NumpadSubtract", "NumpadMultiply", "NumpadDivide", "Num0", "Home", "End", "Insert", "Delete", "PageUp", "PageDown", "LAlt", "l", "p", "o", "b", "x", "c", "Num1", "Num2", "Add", "Subtract", "Multiply", "Divide"];
    const normal = ["a", "d", "f", "j", "k", "q", "Space", "Escape", "LShift", "F11"];
    const run = (src) => {
      const real = () => true, input = { isKeyPressed: real, wasKeyJustPressed: real, wasKeyReleased: real };
      const g = { evtTools: { input } };
      scriptFn(src)({}, g);
      scriptFn(src)({}, g); // runs every frame: it must install only once
      return input;
    };
    const on = run(code);
    for (const k of keys.concat(normal)) for (const fn of ["isKeyPressed", "wasKeyJustPressed", "wasKeyReleased"]) if (!on[fn](null, k)) bad.push("with the switch on, " + fn + "(" + k + ") was blocked");
    const off = run(code.replace("const DEBUG_KEYS = true;", "const DEBUG_KEYS = false;"));
    for (const k of keys) for (const fn of ["isKeyPressed", "wasKeyJustPressed", "wasKeyReleased"]) if (off[fn](null, k)) bad.push("with the switch off, " + fn + "(" + k + ") still works");
    for (const k of normal) for (const fn of ["isKeyPressed", "wasKeyJustPressed", "wasKeyReleased"]) if (!off[fn](null, k)) bad.push("with the switch off, a normal key " + k + " is blocked too (" + fn + ")");
    return bad;
  }],

  ["Debug toggle ~ (tools/debugkeys/toggle.js): the key switches every debug key and the debug text off and on again while playing; a held key does not repeat; the normal keys never change; a release build (DEBUG_KEYS false) ignores it and stays off", () => {
    const bad = [], gateCode = script("Combat_Shared", "const DEBUG_KEYS"), togCode = script("Combat_Shared", "__soulRushDebugToggle");
    const savedWindow = global.window, savedPIXI = global.PIXI;
    const errorListeners = [];
    const setup = (gate, label) => {
      const listeners = [], real = () => true, input = { isKeyPressed: real, wasKeyJustPressed: real, wasKeyReleased: real };
      global.window = { addEventListener: (type, fn) => { if (type === "keydown") listeners.push(fn); else if (type === "error") errorListeners.push(fn); } }; global.PIXI = undefined;
      const g = { evtTools: { input } }, scene = { getElapsedTime: () => 16 }, gateFn = scriptFn(gate), togFn = scriptFn(togCode);
      return { g, listeners, frame: () => { gateFn(scene, g); togFn(scene, g); }, key: e => listeners.forEach(f => f(e)), debugKey: () => input.wasKeyJustPressed(null, "p") && input.isKeyPressed(null, "Numpad1") && input.wasKeyReleased(null, "F3"), normalKey: () => input.wasKeyJustPressed(null, "a") && input.isKeyPressed(null, "f") && input.wasKeyJustPressed(null, "Space") };
    };
    try {
      let s = setup(gateCode); s.frame();
      if (!togCode.includes("Backquote")) bad.push("the toggle must read the ~ key (Backquote)");
      if (s.listeners.length !== 1) bad.push("the toggle should listen for keys once, has " + s.listeners.length);
      s.frame(); if (s.listeners.length !== 1) bad.push("the toggle must install its listener only once");
      if (!s.debugKey()) bad.push("before ~ the debug keys should work");
      s.key({ code: "Backquote" }); s.frame();
      if (s.g.__soulRushDebugOff !== true) bad.push("~ should switch debug off");
      if (s.debugKey() || s.g.evtTools.input.wasKeyJustPressed(null, "p") || s.g.evtTools.input.isKeyPressed(null, "Numpad1") || s.g.evtTools.input.wasKeyReleased(null, "F3")) bad.push("with debug off every debug key should read as never pressed");
      if (!s.normalKey()) bad.push("with debug off the normal keys must still work");
      if (s.g.__soulRushDebugTextOff !== true) bad.push("with debug off the debug text should be hidden");
      s.key({ code: "Backquote", repeat: true }); s.frame();
      if (s.g.__soulRushDebugOff !== true) bad.push("a held ~ (key repeat) must not toggle again");
      s.key({ key: "~" }); s.frame();
      if (s.g.__soulRushDebugOff !== false || !s.debugKey() || !s.normalKey()) bad.push("a second ~ (read by its character too) should switch debug back on");
      s.key({ code: "KeyA", key: "a" }); s.frame();
      if (s.g.__soulRushDebugOff !== false) bad.push("another key must not toggle");
      s.key({ code: "Backquote" }); s.key({ code: "Backquote" }); s.frame();
      if (s.g.__soulRushDebugOff !== true) bad.push("two ~ presses in one frame count as one");
      // The debug text: shown again after the toggle when DEBUG_TEXT is true.
      s = setup(gateCode.replace("const DEBUG_TEXT = false;", "const DEBUG_TEXT = true;")); s.frame();
      if (s.g.__soulRushDebugTextOff !== false) bad.push("DEBUG_TEXT true shows the text before ~");
      s.key({ code: "Backquote" }); s.frame();
      if (s.g.__soulRushDebugTextOff !== true) bad.push("~ should hide the debug text");
      s.key({ code: "Backquote" }); s.frame(); s.frame();
      if (s.g.__soulRushDebugTextOff !== false) bad.push("~ again should show the debug text again");
      // A script error shows on screen (red text on the UI layer) where debug keys are allowed, once, and never in a release build.
      for (const [label, src] of [["debug", gateCode], ["release", gateCode.replace("const DEBUG_KEYS = true;", "const DEBUG_KEYS = false;")]]) {
        errorListeners.length = 0; s = setup(src); const added = [];
        global.PIXI = { Text: function (t) { this.text = t; this.style = {}; added.push(this); } };
        const scene = { getElapsedTime: () => 16, getGame: () => ({ getGameResolutionWidth: () => 1280, getGameResolutionHeight: () => 720 }), getLayer: () => ({ getRenderer: () => ({ getRendererObject: () => ({ addChild() {} }) }) }) };
        scriptFn(src)(scene, s.g); scriptFn(togCode)(scene, s.g);
        if (errorListeners.length !== 1) { bad.push(label + ": the toggle should listen for script errors once, has " + errorListeners.length); continue; }
        errorListeners[0]({ message: "boom", error: { stack: "Error: boom\n at a\n at b\n at c" } }); errorListeners[0]({ message: "again" });
        if (label === "debug" && (added.length !== 1 || !/JS error: boom/.test(added[0].text) || /at c/.test(added[0].text))) bad.push("a script error should show once, with the first three stack lines: " + JSON.stringify(added.map(x => x.text)));
        if (label === "release" && added.length) bad.push("a release build must not show script errors on screen");
        global.PIXI = undefined;
      }
      // A release build: the gate is off for good, and ~ changes nothing.
      s = setup(gateCode.replace("const DEBUG_KEYS = true;", "const DEBUG_KEYS = false;")); s.frame();
      s.key({ code: "Backquote" }); s.frame(); s.key({ code: "Backquote" }); s.frame();
      if (s.debugKey() || s.g.evtTools.input.wasKeyJustPressed(null, "p")) bad.push("in a release build ~ must never turn the debug keys on");
      if (!s.normalKey()) bad.push("in a release build the normal keys must work");
      if (s.g.__soulRushDebugOff) bad.push("in a release build ~ should do nothing");
    } finally { global.window = savedWindow; global.PIXI = savedPIXI; }
    return bad;
  }],

  ["debug restart: F5 or F4 reloads the current scene (F4 for the browser build, where F5 reloads the whole page)", () => {
    const bad = [], cs = load().sheets.find(s => s.name === "Combat_Shared");
    const i = cs.events.findIndex(e => e.type === "BuiltinCommonInstructions::Comment" && String(e.comment).startsWith("Debug: F5"));
    if (i < 0) return ["the restart event's comment (\"Debug: F5 ...\", which tools/debugkeys/build.js looks for) is gone"];
    const ev = cs.events[i + 1], json = JSON.stringify(ev.conditions);
    for (const k of ["F5", "F4"]) if (!json.includes('"\\"' + k + '\\""')) bad.push(k + " does not restart the scene");
    if (ev.conditions.length !== 1 || ev.conditions[0].type.value !== "BuiltinCommonInstructions::Or") bad.push("F5 and F4 must be one Or condition");
    if (!JSON.stringify(ev.actions).includes('"Scene"') || !JSON.stringify(ev.actions).includes("CurrentSceneName()")) bad.push("the event no longer reloads the current scene");
    return bad;
  }],

  ["hub decay tint: every object the decay tints can take it (the floor tile map has no setColor and gets a colour filter instead of crashing the hub)", () => {
    const code = script("HUB_Area", "DECAY.nearObjects"), bad = [];
    if (/o\.setColor\(DECAY\./.test(code)) bad.push("the decay calls setColor directly again: a tile map (Ruins_Tiles) has no setColor and the hub crashes");
    const m = code.match(/const tint = function \(o, rgb\) \{[\s\S]*?\n\};/);
    if (!m) return bad.concat(["the decay's tint helper is missing"]);
    const Filter = function () { this.matrix = null; };
    const tint = new Function("PIXI", m[0] + "\nreturn tint;")({ ColorMatrixFilter: Filter });
    const sprite = { color: null, setColor(c) { this.color = c; } };
    tint(sprite, [120, 130, 160]);
    if (sprite.color !== "120;130;160") bad.push("a sprite was not tinted with setColor (got " + sprite.color + ")");
    const other = { tag: "kept" }, ro = { filters: [other] }, tiles = { getRendererObject: () => ro };
    try { tint(tiles, [120, 130, 160]); } catch (e) { bad.push("tinting a tile map threw: " + e.message); }
    const f = (ro.filters || []).find(x => x instanceof Filter);
    if (!f || Math.abs(f.matrix[0] - 120 / 255) > 1e-9 || Math.abs(f.matrix[12] - 160 / 255) > 1e-9) bad.push("a tile map did not get the tint as a colour filter");
    if (!(ro.filters || []).includes(other)) bad.push("tinting a tile map dropped its other filters");
    tint(tiles, [100, 100, 100]);
    if ((ro.filters || []).filter(x => x instanceof Filter).length !== 1) bad.push("a new decay level stacked a second tint filter on the tile map");
    tint(tiles, [255, 255, 255]);
    if ((ro.filters || []).some(x => x instanceof Filter) || !(ro.filters || []).includes(other)) bad.push("a white tint (Start over) did not remove the tile map's filter");
    try { tint({}, [1, 2, 3]); } catch (e) { bad.push("an object with neither setColor nor a renderer threw: " + e.message); }
    // Every named object exists in the hub, so a rename is caught.
    const HUB = require("../hub/hub.js"), D = HUB.decay || {}, sc = load().scenes.find(s => s.name === "HUB_Area");
    const names = sc ? new Set(sc.objects.map(o => o.name).concat(JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "Soul Rush.json"))).objects.map(o => o.name))) : new Set();
    for (const n of (D.farObjects || []).concat(D.nearObjects || [])) if (!names.has(n)) bad.push("the decay tints " + n + " but the hub has no such object");
    return bad;
  }],

  ["controller prompts: while the controller is in use, every key hint on screen shows its button icon instead, and the text comes back on the keyboard", () => {
    const code = script("Combat_Shared", "gdjs.__soulRushPadPrompts"), bad = [];
    const savedPIXI = global.PIXI, posts = [];
    // Just enough PIXI: texts measured at 10 px a character, 20 px a line.
    class Sprite { constructor(tex) { this.texture = tex; this.children = []; this.anchor = { x: 0, y: 0, set(v) { this.x = v; this.y = v; } }; this.parent = null; } addChild(c) { c.parent = this; this.children.push(c); } removeChild(c) { this.children = this.children.filter(x => x !== c); c.parent = null; }
      // As PIXI does: destroy(true) (GDevelop's text objects do that) reaches the children and destroys their textures too.
      destroy(o) { const deep = o === true || !!(o && o.texture); for (const c of this.children.slice()) c.destroy(o); if (deep && this.texture) this.texture.destroyed = true; this.destroyed = true; } }
    class Text extends Sprite { constructor(t, style) { super(null); this.text = t; this.style = Object.assign({ fontSize: 20 }, style); this.texture = { orig: { width: 300, height: 40 } }; } }
    const measureText = (s) => { const lines = String(s).split("\n"), w = lines.map(l => l.length * 10); return { lines, lineWidths: w, maxLineWidth: Math.max(...w), lineHeight: 20, width: Math.max(...w) }; };
    global.PIXI = { Sprite, Text, TextMetrics: { measureText } };
    try {
      const g = { __soulRushPad: { active: false }, registerRuntimeScenePostEventsCallback: f => posts.push(f) };
      scriptFn(code)({}, g);
      scriptFn(code)({}, g);                      // runs every frame: it must install only once
      if (posts.length !== 1) return ["expected one post-events callback, got " + posts.length];
      const P = g.__soulRushPadPrompts;
      // Every key hint the game shows today becomes icons, with no keyboard key left in it.
      const HINTS = ["[F] Rest", "[F] Speak", "[F] Practise", "[F] Altar", "[F] Read", "[F] Awaken - The Samurai", "[F] The Samurai", "[F] Continue",
        "[F] Continue. You cannot move: he strikes you down.", "R  Blood pact", "R  Blood pact   (tap E: next)", "R  Blood pact   (tap E: next)\nToo weak", "E",
        "Move with A and D.", "Attack with J or left mouse.\nHit him 3 times.", "Now deflect one: press K or right mouse\njust as it reaches you.", "Press SPACE to roll.",
        "He fights back now.\nDeflect his swings (K or right mouse) as the blade lands.\nHits and deflects fill his posture bar. Q lunges at him and uses stamina.",
        "His posture is broken!\nPress F for a deathblow.", "Press Esc again to skip the tutorial", "Esc: skip tutorial",
        "Powers (R)", "Dodge (Space)", "W / S choose a row    A / D change it    F or Esc close", "T  talent trees", "W A S D choose    T back    F or Esc close"];
      const LEFT = /\[F\]|\bEsc\b|SPACE|\(Space\)|\(R\)|tap E|\bJ or\b|\bK or\b|\bQ lunges|\bA and D\b|^R  |^E$|^T  |\bT back|\bF or\b|\bPress F\b|W \/ S|A \/ D|W A S D/;
      for (const h of HINTS) {
        const t = P.transform(h);
        if (!t) bad.push("no controller version for the hint " + JSON.stringify(h));
        else if (LEFT.test(t)) bad.push("the controller version of " + JSON.stringify(h) + " still names a key: " + JSON.stringify(t));
        else for (const m of t.matchAll(/\{(\w+)\}/g)) if (!P.ICONS[m[1]]) bad.push("the hint " + JSON.stringify(h) + " uses an unknown icon " + m[1]);
      }
      for (const plain of ["Good. Hold still for a moment.", "THE ALTAR", "Unlocked", "Hits him", "Rest"]) if (P.transform(plain) !== null) bad.push("a text with no key hint was changed: " + JSON.stringify(plain));
      // Every phrase it swaps is still somewhere in the game, so a reworded hint shows up here.
      const { scenes, sheets } = load();
      const all = JSON.stringify(scenes.concat(sheets).map(x => x.events)).replace(/\\\\/g, "\\") + ["hub/build.js", "loadout/menu.js", "loadout/hubtree.js", "powers/runtime.js", "mercy/mercy.js"].map(f => fs.readFileSync(path.join(__dirname, "..", f), "utf8")).join("");
      for (const [kb] of P.PHRASES) if (!all.includes(kb) && !all.includes(JSON.stringify(kb).slice(1, -1))) bad.push("the hint " + JSON.stringify(kb) + " is no longer in the game: update PHRASES in tools/controller/prompts.js");
      // The icons exist and are registered, smoothed (they are drawn small).
      const project = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "Soul Rush.json"), "utf8"));
      for (const f of Object.values(P.ICONS)) {
        if (!fs.existsSync(path.join(__dirname, "..", "..", f))) bad.push("missing icon " + f);
        const r = project.resources.resources.find(x => x.name === f);
        if (!r) bad.push(f + " is not a project resource (it would not be exported)"); else if (!r.smoothed) bad.push(f + " should be smoothed");
      }
      // On screen: a prompt gets its icon with the controller and its text back on the keyboard.
      const layer = new Sprite(null), prompt = new Text("[F] Rest"), plain = new Text("THE ALTAR");
      layer.addChild(prompt); layer.addChild(plain);
      const tex = { baseTexture: { valid: true } }, asked = [];
      const scene = { getAllLayerNames: a => a.push("UI"), getLayer: layerOf(layer), getGame: () => ({ getImageManager: () => ({ getOrLoadPIXITexture: n => { asked.push(n); return tex; } }) }) };
      posts[0](scene);
      if (prompt.text !== "[F] Rest" || prompt.children.length) bad.push("on the keyboard the prompt must stay as it is");
      g.__soulRushPad.active = true; posts[0](scene);
      if (/\[F\]/.test(prompt.text) || !/ /.test(prompt.text) || !/Rest$/.test(prompt.text)) bad.push("with the controller the [F] should become an icon's space before Rest, got " + JSON.stringify(prompt.text));
      if (prompt.children.length !== 1 || asked[asked.length - 1] !== P.ICONS.cross) bad.push("with the controller the prompt should carry one Cross icon, got " + prompt.children.length + " (" + asked.join() + ")");
      if (plain.text !== "THE ALTAR" || plain.children.length) bad.push("a text with no hint got an icon");
      posts[0](scene);
      if (prompt.children.length !== 1) bad.push("a second frame added another icon (" + prompt.children.length + ")");
      prompt.text = "[F] Read"; posts[0](scene);
      if (!/Read$/.test(prompt.text) || /\[F\]/.test(prompt.text) || prompt.children.length !== 1) bad.push("a prompt the game rewrote did not get its icon again, got " + JSON.stringify(prompt.text));
      g.__soulRushPad.active = false; posts[0](scene);
      if (prompt.text !== "[F] Read" || prompt.children.length) bad.push("back on the keyboard the prompt should read [F] Read with no icon, got " + JSON.stringify(prompt.text) + " and " + prompt.children.length + " icons");
      const loading = { baseTexture: { valid: false } }, slow = new Text("E"); layer.addChild(slow);
      scene.getGame = () => ({ getImageManager: () => ({ getOrLoadPIXITexture: () => loading }) });
      g.__soulRushPad.active = true; posts[0](scene);
      if (slow.children.length) bad.push("an icon whose image has not loaded yet was drawn");
      loading.baseTexture.valid = true; posts[0](scene);
      if (slow.children.length !== 1) bad.push("the icon did not appear once its image loaded");
      // Leaving a scene: GDevelop destroys a text with destroy(true). The button's image is shared (the image manager keeps one per
      // file), so the icon must go without destroying it: once destroyed, that button never showed again in any later scene.
      const shared = { baseTexture: { valid: true } }, leaving = new Text("[F] Rest"); layer.addChild(leaving);
      scene.getGame = () => ({ getImageManager: () => ({ getOrLoadPIXITexture: () => shared }) });
      posts[0](scene);
      if (leaving.children.length !== 1) bad.push("the prompt about to be destroyed did not get its icon");
      leaving.destroy(true);
      if (shared.destroyed) bad.push("destroying a prompt (destroy(true), as GDevelop does when a scene ends) destroyed the shared button image: that button is gone for the rest of the game");
      // A button image that is not valid: GDevelop hands out its one shared placeholder texture instead, which every new sprite
      // object starts with. An icon must never be drawn with it: destroyed along with a prompt, the next scene crashed on load (black screen).
      const invalid = { valid: false, baseTexture: { valid: true } }, later = new Text("[F] Read"); layer.addChild(later);
      scene.getGame = () => ({ getImageManager: () => ({ getOrLoadPIXITexture: () => invalid, getInvalidPIXITexture: () => invalid }) });
      posts[0](scene);
      if (later.children.length) bad.push("an icon was drawn with an invalid texture (GDevelop's shared placeholder)");
      later.destroy(true);
      if (invalid.destroyed) bad.push("destroying a prompt destroyed GDevelop's shared placeholder texture: the next scene crashes on load");
    } finally { global.PIXI = savedPIXI; }
    return bad;
  }],

  ["controller: a gamepad presses the game's own keys (R1 attack J, L1 deflect K, Circle roll Space, R2 lunge Q, stick moves A/D), once per frame before the events, and releases only what it pressed", () => {
    const code = script("Combat_Shared", "gdjs.__soulRushPad"), bad = [];
    const desc = Object.getOwnPropertyDescriptor(globalThis, "navigator");
    let pads = [];
    Object.defineProperty(globalThis, "navigator", { value: { getGamepads: () => pads }, configurable: true, writable: true });
    try {
      const callbacks = [], log = [], down = new Set();
      const im = { onKeyPressed(c) { log.push("+" + c); down.add(c); }, onKeyReleased(c) { log.push("-" + c); down.delete(c); } };
      const scene = { getGame: () => ({ getInputManager: () => im }) };
      const g = { evtTools: { input: { keysNameToCode: { a: 65, d: 68, w: 87, s: 83, e: 69, f: 70, j: 74, k: 75, q: 81, r: 82, t: 84, Space: 32, Escape: 27 } } }, registerRuntimeScenePreEventsCallback: f => callbacks.push(f) };
      scriptFn(code)(scene, g);
      scriptFn(code)(scene, g);                     // runs every frame: it must install only once
      if (callbacks.length !== 1) return ["expected one pre-events callback, got " + callbacks.length];
      const frame = () => { log.length = 0; callbacks[0](scene); return log.slice(); };
      const button = p => ({ pressed: !!p, value: p ? 1 : 0 });
      const padWith = (on, axes, extra) => { const buttons = []; for (let i = 0; i < 17; i++) buttons.push(button(on.includes(i))); Object.assign(buttons, extra || {}); return [{ connected: true, buttons, axes: axes || [0, 0, 0, 0] }]; };
      pads = [];
      if (frame().length) bad.push("with no pad connected it pressed keys");
      pads = padWith([5]);
      if (frame().join() !== "+74") bad.push("RB did not press J (attack) once");
      if (frame().length) bad.push("holding RB pressed J again on the next frame (it must stay held, not repeat)");
      pads = padWith([]);
      if (frame().join() !== "-74") bad.push("letting go of RB did not release J");
      pads = padWith([4, 1]);
      const f1 = frame().sort().join();
      if (f1 !== "+32,+75") bad.push("LB + Circle should press K (deflect) and Space (roll), got " + f1);
      pads = padWith([14], [-0.9, 0, 0, 0]);
      frame();
      if (!down.has(65) || !down.has(37) || down.has(75)) bad.push("the stick left should hold A (move) and D-pad left the Left arrow (previous power), nothing else");
      pads = padWith([], [-0.9, 0, 0, 0]);
      if (frame().join() !== "-37") bad.push("letting go of D-pad left should release only the Left arrow, the stick still holds A");
      pads = padWith([15], [-0.9, 0, 0, 0]);
      if (frame().join() !== "+39") bad.push("D-pad right should press the Right arrow (next power)");
      pads = padWith([], [-0.9, 0, 0, 0]);
      frame();
      pads = padWith([], [0.2, 0.3, 0, 0]);
      if (frame().join() !== "-65") bad.push("a stick back inside the dead zone did not release A");
      pads = padWith([], null, { 7: { pressed: false, value: 0.8 } });
      if (frame().join() !== "+81") bad.push("an analog RT pulled past the threshold did not press Q (lunge, the heavy attack)");
      pads = padWith([]);
      if (frame().join() !== "-81") bad.push("letting go of RT did not release Q");
      pads = padWith([], null, { 6: { pressed: false, value: 0.7 } });
      if (frame().join() !== "+69") bad.push("an analog LT pulled past the threshold did not press E (powers, mercy)");
      pads = [];
      if (frame().join() !== "-69") bad.push("a pad that disconnects must release what it held");
      down.add(68); pads = padWith([]);
      if (frame().length || !down.has(68)) bad.push("an idle pad released a key held on the keyboard");
      Object.defineProperty(globalThis, "navigator", { value: undefined, configurable: true, writable: true });
      try { frame(); } catch (e) { bad.push("with no navigator it threw: " + e.message); }
    } finally {
      if (desc) Object.defineProperty(globalThis, "navigator", desc); else delete globalThis.navigator;
    }
    // Every key it can press is one the game reads, so a renamed key does not leave a button dead.
    const mapped = new Set(code.match(/const BUTTONS = (\{[^}]*\})/)[1].match(/"([^"]+)"/g).map(s => s.slice(1, -1)).concat(["a", "d", "w", "s"]));
    const { scenes, sheets } = load(), all = JSON.stringify(scenes.concat(sheets).map(x => x.events)) + ["hub/build.js", "loadout/hubmenu.js", "powers/runtime.js", "mercy/mercy.js"].map(f => fs.readFileSync(path.join(__dirname, "..", f), "utf8")).join("");
    for (const k of mapped) if (!all.includes('\\"' + k + '\\"') && !all.includes('"' + k + '"')) bad.push("the pad presses " + k + " but nothing in the game reads that key");
    return bad;
  }],

  ["Fire Knight: plugged into Combat_Shared (sword hits cost posture, per-boss posture decay, hitboxes scale posture and are directional), named in the fight UI, and his lost-a-life event keeps the bars up", () => {
    const bad = [], { scenes, sheets } = load(), sc = scenes.find(s => s.name === "Fire_Knight_Fight"), sh = sheets.find(s => s.name === "Fire_Knight_Boss");
    if (!sc || !sh) return ["Fire_Knight_Fight or Fire_Knight_Boss not found"];
    const vals = n => Object.fromEntries((sc.objects.find(o => o.name === n) || { variables: [] }).variables.map(v => [v.name, v.value]));
    const fk = vals("Fire_Knight"), hb = vals("FK_Hitbox");
    if (fk.MeleeDamagesPosture !== true) bad.push("Fire_Knight.MeleeDamagesPosture must be true, or sword hits never break his posture");
    if (fk.AimX !== -1 || fk.DeflectAnySide !== 0) bad.push("Fire_Knight needs AimX -1 and DeflectAnySide 0 for directional deflects");
    for (const v of ["PostureRegenDelay", "PostureRegenFull", "PostureRegenEmpty"]) if (typeof fk[v] !== "number") bad.push("Fire_Knight has no " + v + " (per-boss posture decay, docs/balance.md)");
    if (hb.PostureScale !== 1 || hb.Directional !== 1 || hb.SharedDeflect !== 0) bad.push("FK_Hitbox needs PostureScale 1, Directional 1 and SharedDeflect 0, or a deflect adds no posture");
    const groups = Object.fromEntries(sc.objectsGroups.map(g => [g.name, g.objects.map(o => o.name)]));
    if (String(groups.Enemy) !== "Fire_Knight" || String(groups.EnemyHitbox) !== "FK_Hitbox") bad.push("the Enemy and EnemyHitbox groups must hold Fire_Knight and FK_Hitbox");
    const cs = sheets.find(s => s.name === "Combat_Shared");
    let all = ""; walk(cs.events, e => { if (e.type === "BuiltinCommonInstructions::JsCode") all += "\n" + codeOf(e); });
    if (!/Fire_Knight_Fight: \{ obj: "Fire_Knight", name: "The Fire Knight" \}/.test(all)) bad.push("the fight UI (Combat_Shared BOSSES) doesn't know Fire_Knight_Fight, so his bars never show");
    const findC = (list, start) => { for (let i = 0; i < list.length; i++) { if (list[i].type === "BuiltinCommonInstructions::Comment" && list[i].comment.startsWith(start)) return list[i + 1]; const r = list[i].events && findC(list[i].events, start); if (r) return r; } return null; };
    const lost = findC(sh.events, "Lost a life: the Rekindle");
    if (!lost) bad.push("missing the Fire Knight's Rekindle event");
    else if (/"Hide"\},"parameters":\["Enemy_(HP|Posture)_Bar/.test(JSON.stringify(lost.actions))) bad.push("the Fire Knight's Rekindle hides his bars");
    return bad;
  }],

  ["Fire Knight music: his fight starts its own track (PlayMusic at scene start, looping, the other fights' volume), the file is in the repo and a project resource, and it is credited in assets/Music/READ.txt", () => {
    const bad = [], { scenes } = load(), sc = scenes.find(s => s.name === "Fire_Knight_Fight");
    if (!sc) return ["Fire_Knight_Fight not found"];
    const start = sc.events.find(e => e.type === "BuiltinCommonInstructions::Standard" && (e.conditions || []).some(c => c.type.value === "SceneJustBegins") && (e.actions || []).some(a => a.type.value === "PlayMusic"));
    const play = start && start.actions.find(a => a.type.value === "PlayMusic");
    if (!play) return ["the Fire Knight fight plays no music at scene start"];
    const [, file, loop, vol] = play.parameters;
    if (loop !== "yes" || vol !== "30") bad.push("his music loops at volume 30, like the other fights; got " + loop + " / " + vol);
    if (!exists(file)) bad.push("missing " + file);
    const proj = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "Soul Rush.json"), "utf8"));
    if (!proj.resources.resources.some(r => r.name === file && r.kind === "audio")) bad.push(file + " must be an audio resource of the project");
    if (!fs.readFileSync(path.join(__dirname, "..", "..", "assets", "Music", "READ.txt"), "utf8").includes(path.basename(file))) bad.push("credit " + path.basename(file) + " in assets/Music/READ.txt");
    if (/TODO: add a track/.test(JSON.stringify(sc.events))) bad.push("the music TODO comment should be gone");
    return bad;
  }],

  ["Fire Knight fire sounds: his fire moves play his own synthesized sounds (tools/fire_knight/sounds.js), not the shotgun placeholder; each file is a WAV in the repo and an audio resource", () => {
    const bad = [], { sheets } = load(), sh = sheets.find(s => s.name === "Fire_Knight_Boss");
    if (!sh) return ["Fire_Knight_Boss not found"];
    const files = [];
    walk(sh.events, e => { for (const a of e.actions || []) if (a.type.value === "PlaySound") files.push(a.parameters[1]); });
    for (const old of ["assets/Sfx/shotgun.mp3", "assets/Sfx/swing_2_lower.mp3"]) if (files.includes(old)) bad.push("the Fire Knight still plays the placeholder " + old);
    const proj = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "Soul Rush.json"), "utf8"));
    for (const name of ["fire_windup", "flame_wave", "eruption", "overheat", "rekindle"]) {
      const file = "assets/Sfx/fire_knight/" + name + ".wav";
      if (!files.includes(file)) bad.push("the Fire Knight never plays " + file);
      if (!exists(file)) { bad.push("missing " + file + " (node tools/fire_knight/sounds.js)"); continue; }
      const b = fs.readFileSync(path.join(__dirname, "..", "..", file));
      if (b.toString("ascii", 0, 4) !== "RIFF" || b.toString("ascii", 8, 12) !== "WAVE" || b.length < 44 + 44100) bad.push(file + " is not a WAV of at least half a second");
      if (!proj.resources.resources.some(r => r.name === file && r.kind === "audio")) bad.push(file + " must be an audio resource of the project");
    }
    return bad;
  }],

  ["Fire Knight trophy: the ember block always stands in the hub, his sword (Scene Fire_Knight_Fight) is driven into it once he is beaten, drawn behind the block", () => {
    const bad = [], { scenes } = load(), hub = scenes.find(s => s.name === "HUB_Area"), inst = n => (hub.instances || []).filter(i => i.name === n);
    const block = inst("Hub_Ember_Block"), sword = inst("Hub_Relic_Fire_Sword");
    if (block.length !== 1) bad.push("one Hub_Ember_Block in the hub");
    if (sword.length !== 1 || !(sword[0].initialVariables || []).some(v => v.name === "Scene" && v.value === "Fire_Knight_Fight")) bad.push("one Hub_Relic_Fire_Sword with Scene = Fire_Knight_Fight");
    if (block.length === 1 && sword.length === 1 && !(sword[0].zOrder < block[0].zOrder)) bad.push("the sword must be drawn behind the block, so its point sinks into the stone");
    if (!script("HUB_Area", "// Relics.").includes('"Hub_Relic_Fire_Sword"')) bad.push("the relics event must show and hide Hub_Relic_Fire_Sword");
    if (!require("fs").readFileSync(require("path").join(__dirname, "..", "hub", "hub.js"), "utf8").includes("Hub_Relic_Fire_Sword")) bad.push("tools/hub/hub.js must list the trophy too, or the next hub build drops it");
    for (const f of ["ember_block.png", "relic_fire_sword.png"]) if (!exists("assets/backgrounds/hub/" + f)) bad.push("missing assets/backgrounds/hub/" + f + " (node tools/hub/props.js)");
    return bad;
  }],

  ["Cinder blade (the Fire Knight's kill power) and the Flame attack (his mercy gift): built; Cinder blade costs 8% of max HP (not under the 20% floor), burns for 6 s without locking him, has a 20 s cooldown and ends with a lost life; the Flame attack locks him for its swing (Player_Attack_Two, never its last frame), erupts the way he faces at 0.3 s (a hit only on a boss ahead and in reach), is refused mid-action; the events burn, cap the posture and never take the last point (simulated)", () => {
    const code = script("Combat_Shared", "const POWER = {"), bad = [], { POWERS } = require("../powers/powers.js");
    // The flames are drawn with ellipses and circles too: give the stand-in Graphics those (real PIXI has them).
    for (const m of ["drawEllipse", "drawCircle", "lineStyle"]) if (!global.PIXI.Graphics.prototype[m]) global.PIXI.Graphics.prototype[m] = function () { return this; };
    for (const id of ["cinder_blade", "flame_attack"]) { const p = POWERS.find(x => x.id === id); if (!p || !p.built) bad.push(id + " must be built in the registry"); }
    if ((POWERS.find(x => x.id === "cinder_blade") || {}).source.kill !== "Fire_Knight_Fight" || (POWERS.find(x => x.id === "flame_attack") || {}).source.spare !== "Fire_Knight_Fight") bad.push("Cinder blade comes from killing the Fire Knight, the Flame attack from sparing him");
    const make = (slot, over, bossX) => {
      const G = vars({ LoadoutSlot1: slot, LoadoutSlot2: "", LoadoutSlot3: "" });
      const pv = vars(Object.assign({ MaxHealth: 100, Health: 100, SacrificeHP: 0, SacrificedOwed: 0, Lives: 5, CinderLeft: 0, CinderTime: 6, CinderCost: 0.08, CinderFloor: 0.2,
        FlameFire: 0, FlameRange: 230, BossX: bossX === undefined ? 600 : bossX, BossY: 500, BossVulnerable: 1, ComboStep: 0, BurnLeft: 0,
        DeflectDisabled: 0, DeflectQueued: 0, RollQueued: 0, IsDeflecting: 0, ControlsLocked: 0, IsDead: 0, IsDeathblow: 0, IsGrabbed: 0, IsPostureBroken: 0, IsHurt: 0, IsRolling: 0, StabPoison: 0 }, over));
      let anim = "Player_Idle", frameAt = 0, flipped = false; const frames = [];
      const player = obj("Player", { extra: { getVariables: () => pv, getScaleX: () => 2.2, getCenterXInScene: () => 400, getY: () => 450, isFlippedX: () => flipped, setColor() {},
        setAnimationName: n => { anim = n; }, setAnimationFrame: f => { frameAt = f; if (anim === "Player_Attack_Two") frames.push(f); }, pauseAnimation() {}, playAnimation() {}, getPointX: () => 430, getPointY: () => 470 } });
      let pressed = new Set();
      const gd = { evtTools: { input: { wasKeyJustPressed: (sc, k) => pressed.has(k), isKeyPressed: () => false } } };
      const scene = { getName: () => "Fire_Knight_Fight", getObjects: n => n === "Player" ? [player] : [], getElapsedTime: FRAME,
        getLayer: () => ({ getRenderer: () => ({ getRendererObject: () => ({ addChild() {} }) }) }), getGame: () => ({ getVariables: () => G, getGameResolutionHeight: () => 720, getGameResolutionWidth: () => 1280 }) };
      const fn = scriptFn(code);
      const frame = k => { pressed = new Set(k || []); fn(scene, gd); pressed = new Set(); };
      return { frame, run: n => { for (let i = 0; i < n; i++) frame(); }, n: k => pv.get(k).getAsNumber(), b: k => pv.get(k).getAsBoolean(), set: (k, v) => pv.get(k).setNumber(v), anim: () => anim, frames, face: f => { flipped = f; } };
    };
    // Cinder blade: the price, the time, no lock, no change to deflecting; then the end, the cooldown, a lost life, too weak.
    let s = make("cinder_blade"); s.run(2); s.frame(["r"]);
    if (s.n("SacrificeHP") !== 8) bad.push("Cinder blade should cost 8 of 100 max HP as sacrificed HP, got " + s.n("SacrificeHP"));
    if (!(s.n("CinderLeft") > 5.9 && s.n("CinderLeft") <= 6)) bad.push("Cinder blade should run for 6 s, got " + s.n("CinderLeft"));
    if (s.b("ControlsLocked") || s.b("DeflectDisabled")) bad.push("Cinder blade must not lock him or stop his deflect");
    s.run(60 * 5.8); if (!(s.n("CinderLeft") > 0)) bad.push("Cinder blade ended before 6 s");
    s.run(30); if (s.n("CinderLeft") !== 0) bad.push("Cinder blade must end after 6 s");
    s.run(60 * 3); s.frame(["r"]); if (s.n("CinderLeft") !== 0) bad.push("Cinder blade has a 10 s cooldown (it worked again after about 9 s)");
    s.run(60 * 1); s.frame(["r"]); if (!(s.n("CinderLeft") > 5)) bad.push("Cinder blade should work again after 10 s");
    s.set("Lives", 4); s.frame(); if (s.n("CinderLeft") !== 0) bad.push("losing a life must end Cinder blade");
    s = make("cinder_blade", { Health: 25 }); s.run(2); s.frame(["r"]); if (s.n("CinderLeft") !== 0 || s.n("SacrificeHP") !== 0) bad.push("Cinder blade must be refused when it would leave less than 20% of max HP");
    // The Flame attack: locked for the swing, the strike at 0.3 s on a boss ahead and in reach, free again after.
    s = make("flame_attack"); s.run(2); s.frame(["r"]);
    if (!s.b("ControlsLocked") || !s.b("DeflectDisabled") || s.anim() !== "Player_Attack_Two") bad.push("the Flame attack must lock him in Player_Attack_Two, deflect off");
    s.run(12); if (s.n("FlameFire") !== 0) bad.push("the flames come out too early (before 0.3 s)");
    s.run(8); if (s.n("FlameFire") !== 0) bad.push("the hit must not land at the swing (0.3 s): the wave has not reached a boss 200 px away yet");
    s.run(30); if (s.n("FlameFire") !== 1) bad.push("a boss ahead and in reach must be hit when the wave reaches him (FlameFire 1)");
    s.run(30); if (s.b("ControlsLocked") || s.b("DeflectDisabled") || s.anim() !== "Player_Idle") bad.push("after the swing he must be free and idle again");
    { // The hit comes with the wave: a boss at the foot of the player is hit sooner than one at the far end, and one that steps out of the wave before it arrives is missed.
      const when = x => { const q = make("flame_attack", {}, x); q.run(2); q.frame(["r"]); let n = 0; while (q.n("FlameFire") !== 1 && n < 90) { q.frame(); n++; } return n; };
      const near = when(430), far = when(400 + 224);
      if (!(near < far)) bad.push("the flames must reach a near boss before a far one (near " + near + " frames, far " + far + ")");
      if (!(far >= 20)) bad.push("a boss at the far end is hit when the wave gets there, not at the swing (" + far + " frames)");
      const q = make("flame_attack", {}, 600); q.run(2); q.frame(["r"]); q.run(20); q.set("BossX", 1500); q.run(40); if (q.n("FlameFire") !== 0) bad.push("a boss that has left the wave when it arrives is not hit");
      const v = make("flame_attack", {}, 600); v.run(2); v.frame(["r"]); v.run(20); v.set("BossVulnerable", 0); v.run(40); if (v.n("FlameFire") !== 0) bad.push("a boss that cannot be hurt when the wave arrives is not hit");
    }
    if (s.frames.includes(5)) bad.push("the Flame attack must never show Player_Attack_Two's last frame (the movement sheet would end the attack)");
    for (const [why, over, x, face] of [["behind him", {}, 300, false], ["out of reach", {}, 900, false], ["facing away", {}, 600, true], ["a boss that cannot be hurt", { BossVulnerable: 0 }, 600, false]]) {
      s = make("flame_attack", over, x); s.face(face); s.run(2); s.frame(["r"]); s.run(25); if (s.n("FlameFire") !== 0) bad.push("the Flame attack must miss " + why);
    }
    s = make("flame_attack", { IsRolling: 1 }); s.run(2); s.frame(["r"]); if (s.b("ControlsLocked")) bad.push("the Flame attack must be refused mid-action (in a roll)");
    s = make("flame_attack"); s.run(2); s.frame(["r"]); s.run(5); s.set("IsHurt", 1); s.run(30); if (s.n("FlameFire") !== 0 || s.b("ControlsLocked")) bad.push("a hit before the strike spoils it and frees him");
    // The events: Cinder blade sets burning on a hit that counts; the flames hit, burn, cap the posture, flinch and are cleared; burning never takes the last point.
    const { sheets } = load(), cs = sheets.find(x => x.name === "Combat_Shared"), all = JSON.stringify(cs.events);
    let hit = null; walk(cs.events, e => { if (!hit && e.type === "BuiltinCommonInstructions::Standard" && JSON.stringify(e.conditions || []).includes("HasHitThisSwing") && JSON.stringify(e.actions || []).includes("JustHitByPlayer")) hit = e; });
    const child = hit && JSON.stringify(hit.events || []);
    if (!child || !child.includes("Cinder blade, the hit") || !child.includes('"CinderLeft",">","0"') || !child.includes('"BurnLeft","=","Player.Variable(BurnTime)"')) bad.push("the player's hit event needs Cinder blade's child event that sets BurnLeft while CinderLeft runs");
    for (const part of ["Flame attack, the hit", "Flame attack, the posture and the flinch", "Flame attack: clear the request.", "Burning: while", "Burning: its time runs out.",
      "Player.Variable(AttackDamage) * Player.Variable(FlameDamageMult)", "Enemy.Variable(MaxPosture) - 1", "max(Enemy.Variable(Health) - Player.Variable(BurnDPS) * TimeDelta(), min(Enemy.Variable(Health), 1))"])
      if (!all.includes(part.replace(/"/g, '\\"'))) bad.push("Combat_Shared is missing: " + part);
    return bad;
  }],

  ["Fire Knight mercy (hold E at his last kneel): he rises, salutes with his sword, the player nods, the clasped-forearms card shows, he fades and leaves; spared flag set; every pose he takes exists (simulated)", () => {
    const bad = [], { scenes } = load(), sc = scenes.find(s => s.name === "Fire_Knight_Fight");
    const code = script("Combat_Shared", "runtimeScene.__mercy = true;");
    if (!/Fire_Knight_Fight: \{ obj: "Fire_Knight", run: fireKnight/.test(code)) return ["Combat_Shared's mercy event has no Fire Knight entry (node tools/mercy/build.js)"];
    const frames = {}; for (const a of sc.objects.find(o => o.name === "Fire_Knight").animations) frames[a.name] = a.directions[0].sprites.length;
    Object.assign(frames, { Player_Nod: 8, Player_Idle: 1 });
    const mk = vars;
    const poses = [];
    const fig = (name, x, init, anim) => ({ name, x, anim, frame: 0, flipped: false, deleted: false, vs: mk(init), op: 255,
      getVariables() { return this.vs; }, getCenterXInScene() { return this.x; }, getCenterYInScene() { return 500; }, getHeight() { return 256; }, getX() { return this.x; }, setX(x) { this.x = x; },
      getAABBLeft() { return this.x - 14; }, getAABBRight() { return this.x + 14; }, getAABBTop() { return 540; }, getAABBBottom() { return 624; },
      getAnimationName() { return this.anim; }, setAnimationName(a) { if (!(a in frames)) bad.push(name + " is given an animation that does not exist: " + a); this.anim = a; }, pauseAnimation() {}, playAnimation() {},
      setAnimationFrame(f) { if (f >= (frames[this.anim] || 0)) bad.push(this.anim + " has no frame " + f); if (poses[poses.length - 1] !== this.anim) poses.push(this.anim); this.frame = f; },
      getAnimationFrameCount() { return frames[this.anim]; }, flipX(b) { this.flipped = b; }, setOpacity(o) { this.op = o; }, hide() {}, resetTimer() {}, activateBehavior() {}, deleteFromScene() { this.deleted = true; } });
    const boss = fig("Fire_Knight", 700, { Lives: 1, IsPostureBroken: true, Invulnerable: false, StunDuration: 2.5, AIState: "Stunned" }, "FK_kneel");
    const player = fig("Player", 600, { IsDeathblow: false, ControlsLocked: false, IsDead: false, IsPostureBroken: false, DeathblowRange: 200 }, "Player_Idle");
    class Ct { constructor() { this.children = []; this.alpha = 1; } addChild(c) { this.children.push(c); } destroy() { this.gone = true; } }
    class Gr { clear() { return this; } beginFill() { return this; } endFill() { return this; } lineStyle() { return this; } drawCircle() { return this; } drawRect() { return this; } drawRoundedRect() { return this; } arc() { return this; } }
    const keepPIXI = global.PIXI, keepGd = global.gdjs, keepPerf = global.performance;
    global.PIXI = { Container: Ct, Graphics: Gr, Text: class { constructor(t) { this.text = t; this.anchor = { set() {} }; } } };
    const ui = new Ct(), world = new Ct(), cam = { z: 1, x: 640, y: 360, setCameraZoom(z) { this.z = z; }, getCameraZoom() { return this.z; }, setCameraX(x) { this.x = x; }, getCameraX() { return this.x; }, setCameraY(y) { this.y = y; }, getCameraY() { return this.y; } };
    const G = mk({ BossesBeaten: 0 }), keys = new Set(["e"]); let cb = null;
    const scene = { getName: () => "Fire_Knight_Fight", getElapsedTime: FRAME, getObjects: n => n === "Fire_Knight" ? (boss.deleted ? [] : [boss]) : n === "Player" ? [player] : [],
      getLayer: n => Object.assign(Object.create(cam), { getRenderer: () => ({ getRendererObject: () => (n === "UI" ? ui : world) }) }), getAllLayerNames: a => a.push("", "Background", "UI"),
      getGame: () => ({ getVariables: () => G, getGameResolutionWidth: () => 1280, getGameResolutionHeight: () => 720, getSoundManager: () => ({ playSound() {} }) }) };
    let card = null, cardMax = 0, t = 0;
    try {
      global.gdjs = { registerRuntimeScenePostEventsCallback: f => { cb = f; }, evtTools: { input: { isKeyPressed: (s, k) => keys.has(k), wasKeyJustPressed: () => false } } };
      global.performance = { now: () => 0 };
      new Function("runtimeScene", code)(scene); if (!cb) bad.push("the mercy script registered no callback");
      for (; cb && t < 60 * 20 && !boss.deleted; t++) { cb(scene); const c = ui.children.find(x => x.zIndex === 1000002); if (c) { card = c; cardMax = Math.max(cardMax, c.alpha); } }
    } finally { global.PIXI = keepPIXI; global.gdjs = keepGd; global.performance = keepPerf; }
    if (!boss.deleted) bad.push("the Fire Knight did not leave after the farewell (" + (t / 60).toFixed(1) + " s)");
    if (!G.get("BossesBeaten").getChild("Fire_Knight_Fight_Spared").getAsBoolean()) bad.push("sparing him must set BossesBeaten.Fire_Knight_Fight_Spared");
    if (!card || cardMax < 0.99 || !card.gone) bad.push("the clasped-forearms card must fade in fully and be removed again");
    const order = ["FK_kneel", "FK_idle", "FK_defend", "Player_Nod"];
    if (order.some((a, i) => poses.indexOf(a) < 0 || (i && poses.indexOf(a) < poses.indexOf(order[i - 1])))) bad.push("the farewell should go kneel, stand, salute, then the nod; it went " + poses.join(" > "));
    if (!boss.flipped || player.flipped) bad.push("they must face each other (player on his left: he faces left, the player right)");
    return bad;
  }],

  ["the Fire Knight gate is open (his fight is in the game since 2026-11-30): it enters Fire_Knight_Fight, it is not locked, and the construction tape and sign are gone from the hub", () => {
    const HUB = require("../hub/hub.js"), bad = [], { scenes } = load();
    const g = (HUB.gates || []).find(x => x.label === "The Fire Knight");
    if (!g) return ["The Fire Knight is missing from the hub's gates"];
    if (g.scene !== "Fire_Knight_Fight") bad.push("the Fire Knight's gate must enter Fire_Knight_Fight (scene " + JSON.stringify(g.scene) + ")");
    if (g.state === "locked") bad.push("the Fire Knight's gate is still locked in tools/hub/hub.js");
    if (!scenes.some(s => s.name === "Fire_Knight_Fight")) bad.push("the gate's scene Fire_Knight_Fight does not exist");
    const hub = scenes.find(s => s.name === "HUB_Area"), gate = hub.instances.find(i => i.name === "Hub_Gate_Infernal");
    const iv = n => ((gate && gate.initialVariables) || []).find(v => v.name === n);
    if (!gate || !iv("Scene") || iv("Scene").value !== "Fire_Knight_Fight" || (iv("State") && iv("State").value === "locked")) bad.push("the hub scene's infernal gate must carry Scene Fire_Knight_Fight and not be locked (rerun node tools/hub/build.js)");
    for (const n of ["Hub_Construction_Tape_X", "Hub_Construction_Sign"]) if (hub.instances.some(i => i.name === n)) bad.push(n + " still stands at the Fire Knight's gate");
    return bad;
  }],

  ["Samurai phases: three lives, phase 2 singles and 2 petals, phase 3 triples, 5 petals and melee windows, the phase set from his lives", () => {
    const bad = [], { scenes, sheets } = load(), sc = scenes.find(s => s.name === "Samurai_Fight"), sh = sheets.find(s => s.name === "Samurai_Boss");
    const v = n => ((sc.objects.find(o => o.name === "Samurai_NPC").variables.find(x => x.name === n) || {}).value);
    if (v("Lives") !== 3) bad.push("the Samurai starts with " + v("Lives") + " lives, expected 3");
    if (v("MaxPhase") !== 3) bad.push("MaxPhase must be 3 in the fight scene");
    if (v("PetalCountP2") !== 5 || v("PetalCountP3") !== 10) bad.push("petals: phase 2 should be 5 (a half circle) and phase 3 should be 10, double (got " + v("PetalCountP2") + " and " + v("PetalCountP3") + ")");
    if (v("MirrorChance") !== 100) bad.push("in phase 3 every cut, petal cast and tornado is a mirror skill (MirrorChance 100)");
    if (v("MeleeChance") !== 20) bad.push("MeleeChance should be 20");
    const json = JSON.stringify(sh.events);
    if (!json.includes("PetalCountP3")) bad.push("the phase 3 petal branch is missing");
    const tripleEvents = [];
    walk(sh.events, e => { if (JSON.stringify(e.conditions || []).includes("QuickdrawCount")) tripleEvents.push(e); });
    if (!tripleEvents.length || !tripleEvents.every(e => JSON.stringify(e.conditions).includes("\"Phase\",\">=\",\"3\""))) bad.push("triple cuts must be gated to phase 3");
    if (!json.includes("min(Samurai_NPC.Variable(MaxPhase), 4 - Samurai_NPC.Variable(Lives))")) bad.push("the phase after an intermission must come from his lives");
    for (const c of ["Melee window (phases 2 and 3)", "Melee window over"]) if (!json.includes(c)) bad.push("missing the melee event: " + c);
    // Only the three phase 2 petal branches may test Phase = 2; every other aggressive event must also run in phase 3.
    let strayEq2 = 0;
    walk(sh.events, e => { if ((e.conditions || []).some(c => c.type.value === "NumberObjectVariable" && !c.type.inverted && c.parameters[1] === "Phase" && c.parameters[2] === "=" && c.parameters[3] === "2") && !JSON.stringify(e.actions || []).includes("PetalCountP2")) strayEq2++; });
    if (strayEq2) bad.push("a Phase = 2 condition is left on a non-petal event (" + strayEq2 + "): phase 3 would skip it");
    return bad;
  }],

  ["Samurai double dash: a dash strike or wall slash restarts the skill timer, and the offense dash waits after a skill", () => {
    const bad = [], { sheets } = load(), sh = sheets.find(s => s.name === "Samurai_Boss");
    const evs = []; walk(sh.events, e => { evs.push(e); });
    for (const st of ["PassingStrike", "WallSlash"]) {
      const e = evs.find(e => JSON.stringify(e.conditions || []).includes("\"AIState\",\"=\",\"\\\"" + st + "\\\"\"") && JSON.stringify(e.conditions).includes("HasAnimationEnded") && JSON.stringify(e.actions || []).includes("AggroReady"));
      if (!e) { bad.push("no finish event for " + st); continue; }
      if (!JSON.stringify(e.actions).includes("SkillTimer")) bad.push(st + " must restart SkillTimer when it ends, or a dash skill can follow at once");
    }
    const off = evs.find(e => JSON.stringify(e.conditions || []).includes("OffenseDashDelay"));
    if (!off || !JSON.stringify(off.conditions).includes("SkillTimer")) bad.push("the offense dash must wait on SkillTimer after a skill");
    return bad;
  }],

  ["Cat fight UI: the bar stays up through the deathblow that takes the second to last life (its Lives drops to 1 while the deathblow still plays) and hides only for a deathblow that began on the last life", () => {
    const bad = [], code = script("Combat_Shared", "Fight UI layout"), { scenes, sheets } = load(), sc = scenes.find(s => s.name === "Cat_Fight"), sh = sheets.find(s => s.name === "Samurai_Boss");
    let cb = null; const gd = { registerRuntimeScenePostEventsCallback: f => { cb = f; } };
    const pv = vars({ CurseStacks: 0, DesperationMax: 3, Posture: 0, MaxPosture: 100, IsDeathblow: false });
    const player = obj("Player", { extra: { getVariables: () => pv } });
    const bv = vars({ AIState: "Waiting", Lives: 3, BarMode: 0, CardState: 0 }), boss = obj("Cat", { extra: { getVariables: () => bv } });
    const hp = obj("Enemy_HP_Bar"), post = obj("Enemy_Posture_Bar"), name = obj("Enemy_HP_Text"), objs = { Player: [player], Cat: [boss], Enemy_HP_Bar: [hp], Enemy_Posture_Bar: [post], Enemy_HP_Text: [name] };
    const scene = { __fightUI: true, hasLayer: () => true, getName: () => "Cat_Fight", getObjects: n => objs[n] || [], createObject: n => { const o = obj(n); objs[n] = [o]; return o; },
      getGame: () => ({ getGameResolutionWidth: () => 1280, getGameResolutionHeight: () => 720 }), getElapsedTime: FRAME,
      getLayer: () => ({ getRenderer: () => ({ getRendererObject: () => ({ addChild() {} }) }) }) };
    const saved = global.gdjs, savedPixi = global.PIXI; global.gdjs = gd; delete gd.__soulRushFightUI;
    global.PIXI = pixiStandIn();
    try { scriptFn(code)(scene, gd); } finally { global.gdjs = saved; }
    try {
      if (!cb) return ["the fight UI didn't register its layout callback"];
      const step = n => { for (let i = 0; i < n; i++) cb(scene); };
      step(120); if (hp.op < 240) bad.push("phase 1: the bar must show (opacity " + Math.round(hp.op) + ")");
      bv.get("Lives").v = 2; step(60);
      // The boss held at 0.01 HP with a life to spare: the player's deathblow begins while it still has 2, then the life is taken (Lives 1) while it plays.
      pv.get("IsDeathblow").v = true; step(5);
      bv.get("Lives").v = 1; step(90);
      if (hp.op < 240) bad.push("the bar vanished at the change into the last phase (opacity " + Math.round(hp.op) + ")");
      pv.get("IsDeathblow").v = false; step(60);
      if (hp.op < 240) bad.push("the bar must be up in the last phase (opacity " + Math.round(hp.op) + ")");
      // The last deathblow begins on the last life: the block goes.
      pv.get("IsDeathblow").v = true; step(120);
      if (hp.op > 5) bad.push("the final deathblow should hide the block (opacity " + Math.round(hp.op) + ")");
    } finally { delete global.__ringList; global.PIXI = savedPixi; }
    return bad;
  }],
  ["Rooted (in a snare, vine or root): attacking is blocked and only deflecting works: every event that starts or saves an attack needs Player.IsRooted = false, the deflect does not", () => {
    const { sheets } = load(), sh = sheets.find(s => s.name === "Player_Movement"), bad = [];
    const after = prefix => { const k = sh.events.findIndex(e => e.type === "BuiltinCommonInstructions::Comment" && String(e.comment).startsWith(prefix)); return k < 0 ? null : sh.events[k + 1]; };
    const requiresNotRooted = ev => (ev.conditions || []).some(c => c.parameters && c.parameters[0] === "Player" && c.parameters[1] === "IsRooted" && c.parameters[2] === "False" && !c.type.inverted);
    for (const prefix of ["Input buffer: save an attack", "Start an attack, once AttackRecovery", "Saved press after Attack_One", "Saved press after Attack_Two"]) {
      const ev = after(prefix); if (!ev) { bad.push("the event after \"" + prefix + "\" is missing"); continue; }
      if (!requiresNotRooted(ev)) bad.push("\"" + prefix + "...\" must require Player.IsRooted = false (a rooted player must not attack)");
    }
    const d = after("Deflect: raise the sword"); if (!d) bad.push("the deflect event is missing"); else if ((d.conditions || []).some(c => c.parameters && c.parameters[1] === "IsRooted")) bad.push("the deflect must still work while rooted");
    return bad;
  }],
  ["Mercy hides the boss bars at once: with scene.__hideBars (set when E is held through) the HP bar, the posture bar and the name are gone in the very next frame, not faded out", () => {
    const bad = [], code = script("Combat_Shared", "Fight UI layout"), { scenes, sheets } = load(), sc = scenes.find(s => s.name === "Cat_Fight"), sh = sheets.find(s => s.name === "Samurai_Boss");
    let cb = null; const gd = { registerRuntimeScenePostEventsCallback: f => { cb = f; } };
    const pv = vars({ CurseStacks: 0, DesperationMax: 3, Posture: 0, MaxPosture: 100, IsDeathblow: false });
    const player = obj("Player", { extra: { getVariables: () => pv } });
    const bv = vars({ AIState: "Waiting", Lives: 3, BarMode: 0, CardState: 0 }), boss = obj("Cat", { extra: { getVariables: () => bv } });
    const hp = obj("Enemy_HP_Bar"), post = obj("Enemy_Posture_Bar"), name = obj("Enemy_HP_Text"), objs = { Player: [player], Cat: [boss], Enemy_HP_Bar: [hp], Enemy_Posture_Bar: [post], Enemy_HP_Text: [name] };
    const scene = { __fightUI: true, hasLayer: () => true, getName: () => "Cat_Fight", getObjects: n => objs[n] || [], createObject: n => { const o = obj(n); objs[n] = [o]; return o; },
      getGame: () => ({ getGameResolutionWidth: () => 1280, getGameResolutionHeight: () => 720 }), getElapsedTime: FRAME,
      getLayer: () => ({ getRenderer: () => ({ getRendererObject: () => ({ addChild() {} }) }) }) };
    const saved = global.gdjs, savedPixi = global.PIXI; global.gdjs = gd; delete gd.__soulRushFightUI;
    global.PIXI = pixiStandIn();
    try { scriptFn(code)(scene, gd); } finally { global.gdjs = saved; }
    try {
      if (!cb) return ["the fight UI didn't register its layout callback"];
      const step = n => { for (let i = 0; i < n; i++) cb(scene); };
      step(120); if (hp.op < 240) bad.push("the bar must show before the mercy (opacity " + Math.round(hp.op) + ")");
      scene.__hideBars = true; cb(scene);                                            // ONE frame after the E check goes through
      if (hp.op > 1) bad.push("the HP bar must be gone at once (opacity " + Math.round(hp.op) + " one frame later)");
      if (post.op > 1) bad.push("the posture bar must be gone at once (opacity " + Math.round(post.op) + ")");
      if (!name.hidden && name.op > 1) bad.push("the boss name must be gone at once");
      step(60); if (hp.op > 1) bad.push("the bar must stay gone (opacity " + Math.round(hp.op) + ")");
    } finally { global.PIXI = savedPixi; }
    return bad;
  }],
  ["Samurai fakeout: two life marks, the bar stays up through deathblows, goes empty at the second death with the ENEMY DEFEATED card, returns as Two-Shadow; the three sets of cuts lead into phase 2; thousand cuts back at 75%, 50% and 25% with none after the card", () => {
    const bad = [], code = script("Combat_Shared", "Fight UI layout"), { scenes, sheets } = load(), sc = scenes.find(s => s.name === "Samurai_Fight"), sh = sheets.find(s => s.name === "Samurai_Boss");
    let cb = null; const gd = { registerRuntimeScenePostEventsCallback: f => { cb = f; } };
    const pv = vars({ CurseStacks: 0, DesperationMax: 3, Posture: 0, MaxPosture: 100, IsDeathblow: false });
    const player = obj("Player", { extra: { getVariables: () => pv } });
    const bv = vars({ AIState: "Waiting", Lives: 3, BarMode: 0, CardState: 0 }), boss = obj("Samurai_NPC", { extra: { getVariables: () => bv } });
    const hp = obj("Enemy_HP_Bar"), post = obj("Enemy_Posture_Bar"), name = obj("Enemy_HP_Text"), objs = { Player: [player], Samurai_NPC: [boss], Enemy_HP_Bar: [hp], Enemy_Posture_Bar: [post], Enemy_HP_Text: [name] };
    const scene = { __fightUI: true, hasLayer: () => true, getName: () => "Samurai_Fight", getObjects: n => objs[n] || [], createObject: n => { const o = obj(n); objs[n] = [o]; return o; },
      getGame: () => ({ getGameResolutionWidth: () => 1280, getGameResolutionHeight: () => 720 }), getElapsedTime: FRAME,
      getLayer: () => ({ getRenderer: () => ({ getRendererObject: () => ({ addChild() {} }) }) }) };
    const saved = global.gdjs, savedPixi = global.PIXI; global.gdjs = gd; delete gd.__soulRushFightUI;
    global.PIXI = pixiStandIn();
    try { scriptFn(code)(scene, gd); } finally { global.gdjs = saved; }
    try {
      if (!cb) return ["the fight UI didn't register its layout callback"];
      const step = n => { for (let i = 0; i < n; i++) cb(scene); };
      const marks = () => { const g = (scene.__fightUIState || {}).pips; return g ? g.n / 2 : -1; };
      step(120);
      if (hp.op < 240 || name.text !== "The Samurai") bad.push("phase 1: the block must show, named The Samurai");
      if (marks() !== 2) bad.push("phase 1 must show 2 life marks, shows " + marks());
      bv.get("Lives").v = 2; step(60);
      if (marks() !== 1 || hp.op < 240) bad.push("phase 2 must show 1 life mark and the bar (marks " + marks() + ")");
      pv.get("IsDeathblow").v = true; step(90);
      if (hp.op < 240) bad.push("the bar must stay up through a deathblow that costs a life (opacity " + Math.round(hp.op) + ")");
      pv.get("IsDeathblow").v = false;
      bv.get("Lives").v = 1; bv.get("BarMode").v = 1; bv.get("AIState").v = "Intermission"; step(120);
      if (hp.op < 240) bad.push("at the second death the bar must stay up (drawn empty), opacity " + Math.round(hp.op));
      if (marks() !== 0 || name.text !== "The Samurai") bad.push("while 'dead' there are no marks and the name is still The Samurai (marks " + marks() + ", name " + name.text + ")");
      bv.get("CardState").v = 1; step(60);
      if (!scene.__fightUIState.card) bad.push("CardState 1 must put the ENEMY DEFEATED card up");
      bv.get("CardState").v = 2; step(30);
      if (!scene.__fightUIState.card) bad.push("the card is still there while it is slashed");
      bv.get("CardState").v = 0; step(2);
      if (scene.__fightUIState.card) bad.push("CardState 0 must take the card down");
      bv.get("CardState").v = 1; step(30); bv.get("CardState").v = 3; step(90);   // the Shade's corrupted card (glitch, no cut): it must run without an error and stay until CardState 0 takes it down
      if (!scene.__fightUIState.card) bad.push("the corrupted card (CardState 3) must stay until CardState 0");
      bv.get("CardState").v = 0; step(2);
      if (scene.__fightUIState.card) bad.push("CardState 0 must take the corrupted card down");
      bv.get("BarMode").v = 2; bv.get("AIState").v = "Ultimate"; step(30);
      if (name.text !== "Two-Shadow" || marks() !== 1) bad.push("the true form is named Two-Shadow with 1 mark (name " + name.text + ", marks " + marks() + ")");
      bv.get("BarMode").v = 0; pv.get("IsDeathblow").v = true; step(120);
      if (hp.op > 5) bad.push("the true final deathblow still hides the block (opacity " + Math.round(hp.op) + ")");
    } finally { global.PIXI = savedPixi; }
    const val = n => (sc.objects.find(o => o.name === "Samurai_NPC").variables.find(x => x.name === n) || {}).value;
    if (!(val("MirrorDashSpeed") >= 624)) bad.push("the mirror dash must be 20% faster (MirrorDashSpeed 624 or more)");
    if (val("DashFast") !== 1 || !JSON.stringify(sh.events).includes("1 + 0.2 * Samurai_NPC.Variable(DashFast)")) bad.push("the flash step's back dash must run 20% faster by default (DashFast 1 sets the animation speed to 1.2)");
    if (val("UltMaxCasts") !== 3 || val("UltHpStep") !== 25) bad.push("thousand cuts must come at 75%, 50% and 25% (UltMaxCasts 3, UltHpStep 25)");
    if (JSON.stringify(sh.events).includes("\"IntermissionStep\",\"=\",\"6\"")) bad.push("no immediate Thousand Cuts after the card: the card slash leads into the normal end of the intermission (step 3)");
    const json = JSON.stringify(sh.events), json0 = json;
    if (!json.includes("\"Lives\",\"=\",\"2\"")) bad.push("the three sets of cuts must lead into phase 2 (Lives = 2)");
    if (/"Lives","<=","1"\][^]{0,200}"MaxPhase",">=","3"\][^]{0,400}"SweepMode","=","1"/.test(json)) bad.push("the three sets of cuts must no longer run into phase 3");
    for (const s of ["\"CardState\",\"=\",\"1\"", "\"CardState\",\"=\",\"2\"", "\"CardState\",\"=\",\"0\"", "\"BarMode\",\"=\",\"1\"", "\"BarMode\",\"=\",\"2\"", "CardHold", "CardSlashTime"]) if (!json.includes(s)) bad.push("the card sequence is missing " + s);
    if (val("CardHold") !== 2.5) bad.push("the card must hold 2.5 s (CardHold)");
    if (!json.includes("Samurai_Dash_Trail") || !json.includes("GlitchStartX")) bad.push("the mirror must leave a dash line when it phases across");
    if (!json.includes("ShimmerOff")) bad.push("the settled mirror needs its shimmer (ShimmerOff)");
    if (!json.includes("SetEffectDoubleParameter") || !json.includes("\"MirrorStyle\",\"=\",\"1\"")) bad.push("the mirror needs the outline style (MirrorStyle 1: SetEffectDoubleParameter on its Split effect)");
    walk(sh.events, e => { for (const a of e.actions || []) if (a.type.value === "EffectCapability::EffectBehavior::SetEffectDoubleParameter" && (a.parameters.length !== 5 || a.parameters[1] !== "Effect")) bad.push("SetEffectDoubleParameter needs five parameters: object, \"Effect\" (the capability), effect name, parameter name, value"); });
    const mirObj = sc.objects.find(o => o.name === "Samurai_Mirror");
    if (!(mirObj.effects || []).some(e => e.effectType === "RGBSplit" && e.name === "Split")) bad.push("Samurai_Mirror needs an RGBSplit effect named Split");
    if (val("MirrorStyle") !== 1) bad.push("the mirror's outline style should be the default (MirrorStyle 1)");
    if (!json.includes("samurai_hit_animation (1).mp3")) bad.push("the card slash must use his normal attack sound");
    if (!/zIndex = 1000000/.test(script("Combat_Shared", "Desperation glow: when a deflect"))) bad.push("the Desperation blade glow must draw on top of the fighters (zIndex)");
    return bad;
  }],

  ["Samurai tone-down: less melee in phase 3, a calmer mirror outline", () => {
    const bad = [], { scenes, sheets } = load(), sc = scenes.find(s => s.name === "Samurai_Fight"), json = JSON.stringify(sheets.find(s => s.name === "Samurai_Boss").events);
    const v = n => (sc.objects.find(o => o.name === "Samurai_NPC").variables.find(x => x.name === n) || {}).value;
    if (!json.includes("MeleeChanceDrop") || !(v("MeleeChanceDrop") > 0 && v("MeleeChanceDrop") < v("MeleeChance"))) bad.push("phase 3 must have a lower melee chance (MeleeChance minus MeleeChanceDrop, still above 0)");
    if (json.includes("RandomInRange(-2.5, 2.5)")) bad.push("the mirror outline must stay under 1.2 px");
    return bad;
  }],

  ["Samurai phase 3 speed: faster chase and still afterimages that never attack", () => {
    const bad = [], { scenes, sheets } = load(), sh = sheets.find(s => s.name === "Samurai_Boss"), json = JSON.stringify(sh.events);
    for (const name of ["Samurai_Fight"]) {
      const sc = scenes.find(s => s.name === name), v = n => (sc.objects.find(o => o.name === "Samurai_NPC").variables.find(x => x.name === n) || {}).value;
      if (!(v("RunSpeedP3") >= v("RunSpeed") * 1.25)) bad.push(name + ": phase 3 must run at least 25% faster (RunSpeedP3 vs RunSpeed)");
      const im = sc.objects.find(o => o.name === "Samurai_Afterimage");
      if (!im) { bad.push(name + ": Samurai_Afterimage is missing"); continue; }
      if ((im.behaviors || []).length) bad.push("the afterimage must have no behaviours");
      if (sc.objectsGroups.some(g => g.objects.some(o => o.name === "Samurai_Afterimage"))) bad.push("the afterimage must not be in a group (nothing may hit or be hit by it)");
      if (!im.animations.some(a => a.name === "Samurai_Run")) bad.push("the afterimage needs the run animation");
    }
    if (!json.includes("Variable(RunSpeedP3)")) bad.push("phase 3 must set the chase speed from RunSpeedP3");
    if (!json.includes("AfterimageGap") || !json.includes("Samurai_Afterimage") || !json.includes("AfterimageFadeRate")) bad.push("afterimages must spawn by distance (AfterimageGap) and fade (AfterimageFadeRate)");
    if (/Samurai_Afterimage[^]{0,80}Damage/.test(json)) bad.push("an afterimage must not carry damage");
    return bad;
  }],

  ["directional deflecting (every fight): a deflect needs the player to face the boss unless the attack is Directional 0 or the boss has DeflectAnySide; simulated", () => {
    const bad = [], { sheets, scenes } = load(), sh = sheets.find(s => s.name === "Samurai_Boss"), cs = sheets.find(s => s.name === "Combat_Shared");
    // 1. The deflect event: an Or of (Directional = 0) and (FacingOk = 1), each naming EnemyHitbox, so the picked hitboxes survive.
    let deflect = null; walk(cs.events, e => { const c = JSON.stringify(e.conditions || []); if (c.includes("DeflectWindowNow") && c.includes("CollisionNP")) deflect = e; });
    const or = deflect && deflect.conditions.find(c => c.type.value === "BuiltinCommonInstructions::Or" && JSON.stringify(c).includes("FacingOk"));
    if (!or) return ["the deflect event must have an Or of Directional = 0 and FacingOk = 1"];
    if (or.subInstructions.length !== 2 || !or.subInstructions.every(b => JSON.stringify(b).includes("EnemyHitbox") && JSON.stringify(b).includes("\"Player\""))) bad.push("both branches of the facing Or must name EnemyHitbox and Player (an Or keeps only the objects its true branches picked)");
    if (!JSON.stringify(or.subInstructions[0]).includes("\"Directional\",\"=\",\"0\"") || !JSON.stringify(or.subInstructions[1]).includes("\"FacingOk\",\"=\",\"1\"")) bad.push("branch 1 must be Directional = 0, branch 2 FacingOk = 1");
    // 2. Run Combat_Shared's FacingOk events and the Samurai sheet's DeflectAnySide events over a table of situations.
    const ci = cs.events.findIndex(e => e.comment && e.comment.startsWith("Directional deflecting, for every fight"));
    const si = sh.events.findIndex(e => e.comment && e.comment.startsWith("Directional deflecting, the Samurai's part"));
    if (ci < 0 || si < 0) return bad.concat("missing the directional deflecting events");
    const facing = cs.events.slice(ci).filter(e => e.type === "BuiltinCommonInstructions::Standard").slice(0, 5), anySide = sh.events.slice(si).filter(e => e.type === "BuiltinCommonInstructions::Standard").slice(0, 3);
    const run = s => {
      const V = { any: 0, ok: 1 };
      const expr = x => new Function("abs", "return (" + x.split("Player.CenterX()").join(String(s.px)).split("Player.Variable(SeenX)").join(String(s.px)).split("Enemy.CenterX()").join(String(s.bx)).split("Enemy.Variable(AimX)").join(String(s.aim === undefined ? -1 : s.aim)) + ");")(Math.abs);
      const pass = e => e.conditions.every(c => {
        const v = c.type.value, p = c.parameters; let r;
        if (v === "StringObjectVariable") r = s.ai === JSON.parse(p[3]);
        else if (v === "SceneInstancesCount") r = s.mirrors > Number(p[3]);
        else if (v === "NumberObjectVariable") r = p[1] === "DirectionalDeflect" ? s.on !== false : p[1] === "DeflectAnySide" ? V.any === Number(p[3]) : p[1] === "AimX" ? (p[2] === "<" ? (s.aim === undefined ? -1 : s.aim) < Number(p[3]) : (s.aim === undefined ? -1 : s.aim) >= Number(p[3])) : null;
        else if (v === "BuiltinCommonInstructions::CompareNumbers") { const a = expr(p[0]), b = expr(p[2]); r = p[1] === "<" ? a < b : p[1] === ">=" ? a >= b : null; }
        else if (v.endsWith("FlippedX")) r = s.left;
        else throw new Error("the simulation does not know " + v);
        return c.type.inverted ? !r : r;
      });
      for (const e of anySide) if (pass(e)) for (const a of e.actions) V.any = Number(a.parameters[3]);
      for (const e of facing) if (pass(e)) for (const a of e.actions) V.ok = Number(a.parameters[3]);
      return V.ok;
    };
    const base = { px: 500, bx: 800, left: false, ai: "AggroReady", mirrors: 0 };
    const cases = [
      ["facing him (he is on the right, facing right)", {}, 1], ["back to him (facing left)", { left: true }, 0],
      ["he is on the left, facing left", { bx: 200, left: true }, 1], ["he is on the left, facing right", { bx: 200 }, 0],
      ["mirror out, back to the boss (the mirror is not a second boss)", { left: true, mirrors: 1 }, 0], ["mirror out, facing the boss", { mirrors: 1 }, 1], ["intermission, back to him", { left: true, ai: "Intermission" }, 1],
      ["on top of him, back to him", { bx: 520, left: true }, 1], ["dead", { left: true, ai: "Dead" }, 1],
      ["rule switched off (Player.DirectionalDeflect 0)", { left: true, on: false }, 1],
      ["illusion at x 200 is aimed, player (x 500) facing left toward it", { left: true, aim: 200 }, 1], ["illusion at x 200 is aimed, player facing right toward the boss", { aim: 200 }, 0],
      ["illusion at x 900 is aimed, player facing left toward the boss side", { left: true, aim: 900 }, 0]];
    for (const [name, over, want] of cases) { const got = run(Object.assign({}, base, over)); if (got !== want) bad.push(name + ": FacingOk is " + got + ", expected " + want); }
    // 3. Every attack that can hit declares Directional; the Samurai's Judgement Cut, Thousand Cuts and petals and the Leaf Ranger's arrow rain / air volley are 0.
    const want = { Samurai_Fight: { Samurai_Hitbox: 1, Samurai_Judgement_Cut: 0, Thousand_Cuts_Ultimate: 0, PetalTornado: 1, Samurai_Dash_Line: 0, Samurai_Petal: 0 }, Leaf_Ranger_Fight: { Ranger_Hitbox: 1, Ranger_Arrow: 1, Ranger_Diag: 0 }, Gunslinger: { Grenade_Explosion: 0 } };
    for (const [scene, objs] of Object.entries(want)) { const sc = scenes.find(s => s.name === scene); for (const [o, d] of Object.entries(objs)) { const v = ((sc.objects.find(x => x.name === o) || { variables: [] }).variables.find(x => x.name === "Directional") || {}).value; if (v !== d) bad.push(scene + "." + o + " Directional should be " + d + ", is " + v); } }
    return bad;
  }],

  ["Samurai petal counts: 2 in phase 1, 5 in phase 2, 10 (double five) in phase 3", () => {
    const bad = [], { scenes } = load();
    for (const name of ["Samurai_Fight"]) { const s = scenes.find(x => x.name === name).objects.find(o => o.name === "Samurai_NPC"), v = n => (s.variables.find(x => x.name === n) || {}).value;
      if (v("PetalCountP1") !== 2 || v("PetalCountP2") !== 5 || v("PetalCountP3") !== 10) bad.push(name + ": petals must be 2 / 5 / 10 (got " + v("PetalCountP1") + " / " + v("PetalCountP2") + " / " + v("PetalCountP3") + ")"); }
    { const s = scenes.find(x => x.name === "Tutorial_Level").objects.find(o => o.name === "Samurai_NPC"); if ((s.variables.find(x => x.name === "PetalCountP1") || {}).value !== 2) bad.push("Tutorial_Level: phase 1 petals must be 2"); }
    return bad;
  }],

  ["Samurai crossing attack (phase 3): swing, flash to the far side, the mirror swings, then he swings from the other side", () => {
    const bad = [], { scenes, sheets } = load(), sh = sheets.find(s => s.name === "Samurai_Boss"), json = JSON.stringify(sh.events);
    for (const name of ["Samurai_Fight"]) {
      const sc = scenes.find(s => s.name === name), sam = sc.objects.find(o => o.name === "Samurai_NPC"), v = n => (sam.variables.find(x => x.name === n) || {}).value;
      if (!(v("CrossMirrorAt") >= 0.2 && v("CrossMirrorAt") <= 0.6)) bad.push(name + ": the image's telegraph before its lunge (CrossMirrorAt) should be 0.2 to 0.6 s, got " + v("CrossMirrorAt"));
      if (!(v("CrossSamGap") >= 0.4 && v("CrossSamGap") <= 1)) bad.push(name + ": he must swing 0.4 to 1 s after the image, so the player can turn (CrossSamGap " + v("CrossSamGap") + ")");
      const mir = sc.objects.find(o => o.name === "Samurai_Echo"), at = mir.animations.find(a => a.name === "Samurai_Attack");
      if (!at) { bad.push(name + ": the echo needs the Samurai_Attack animation"); continue; }
      if (at.directions[0].sprites.some(s => s.hasCustomCollisionMask)) bad.push(name + ": the mirror's attack must have no collision mask");
    }
    for (const s of ["cross", "Variable(CrossOffset)", "CrossMirrorAt", "CrossSamAt", "Samurai_Echo.PointX(", "Num3", "CrossForce"]) if (!json.includes(s)) bad.push("the crossing attack is missing " + s);
    if (!/"CrossEnabled","=","0"[^]{0,300}"CrossForce","=","0"/.test(json)) bad.push("the old second and third swings must stop when the crossing attacks are on (and when CrossForce is set)");
    let cleanup = null; walk(sh.events, (e, p) => { if (JSON.stringify(e.conditions || []).includes("Samurai_Mirror") && JSON.stringify(e.actions || []).includes("Delete") && JSON.stringify(e.conditions).includes("MirrorPetal")) cleanup = e; });
    if (!cleanup || !JSON.stringify(cleanup.conditions).includes("Cross")) bad.push("the mirror cleanup must leave the crossing attack alone");
    return bad;
  }],

  ["Samurai crossing echo (phase 3): at the landing an echo (Kind 1) is left where he stood, lunges and swings; he swings after it (turn over, CrossSamGap after its swing began) with a fallback if it is gone; he waits for it to fade", () => {
    const bad = [], { scenes, sheets } = load(), sh = sheets.find(s => s.name === "Samurai_Boss"), json = JSON.stringify(sh.events);
    const sc = scenes.find(s => s.name === "Samurai_Fight"), sam = sc.objects.find(o => o.name === "Samurai_NPC"), v = n => (sam.variables.find(x => x.name === n) || {}).value;
    for (const old of ["CrossMirrorDone", "CrossMirrorHold", "CrossImgDash", "CrossImgSide", "CrossImgSpeedNow", "CrossImgDist", "CrossImgTime", "CrossImgDelta"]) if (json.includes(old) || v(old) !== undefined) bad.push(old + " should be gone: the crossing image's state lives on the echo");
    for (const n of ["CrossImgSpeed", "CrossImgAccel", "CrossImgRange", "CrossImgMaxTime", "CrossImgMaxDist", "CrossImgMinGap", "CrossSamGap", "CrossMirrorAt"]) if (!(v(n) > 0)) bad.push("tuning variable " + n + " is missing or not positive");
    let spawn = null; walk(sh.events, e => { if ((e.actions || []).some(x => x.type.value === "Create" && x.parameters[1] === "Samurai_Echo") && JSON.stringify(e.conditions).includes("CrossUseMirror")) spawn = e; });
    if (!spawn) return bad.concat("the crossing landing must create the echo (CrossUseMirror 1, phase 3)");
    const sa = JSON.stringify(spawn.actions); if (!sa.includes('"Kind","=","1"') || !sa.includes("CrossMirrorAt") || !sa.includes('"EchoTurn"')) bad.push("the crossing echo is Kind 1 with Delay CrossMirrorAt and EchoTurn 1");
    let his = null, fallback = null; walk(sh.events, e => { const c = JSON.stringify(e.conditions || []); if (c.includes("CrossSamAt") && c.includes("CrossUseMirror") && c.includes("CrossImgSwingTimer") && JSON.stringify(e.actions || []).includes("Samurai_Hitbox")) his = e; if (c.includes("SceneInstancesCount") && c.includes("CrossSamAt") && JSON.stringify(e.actions || []).includes('"EchoTurn"')) fallback = e; });
    if (!his || !JSON.stringify(his.conditions).includes("EchoTurn")) bad.push("his swing with the echo must wait for its swing (EchoTurn 2) and CrossSamGap after it began (CrossImgSwingTimer)");
    if (!fallback) bad.push("he must swing anyway when the echo is gone (a stun or its life ran out), or the crossing would hang");
    if (!/"Kind","=","1"[^]{0,900}CrossImgSwingTimer|CrossImgSwingTimer[^]{0,200}"Kind","=","1"/.test(json) && !json.includes("CrossImgSwingTimer")) bad.push("the echo's swing must restart his gap timer (CrossImgSwingTimer)");
    let s8 = null; walk(sh.events, e => { const c = JSON.stringify(e.conditions || []); if (c.includes('"SkillStep","=","8"') && c.includes("SceneInstancesCount") && JSON.stringify(e.actions || []).includes('"SkillStep"')) s8 = e; }); if (!s8) bad.push("step 8 must wait until the echo is gone");
    for (const [pad, page] of [[9, 1], [5, 2], [6, 2]]) { const k = "page " + page + " Numpad " + pad; let ke = null; walk(sh.events, e => { if (JSON.stringify(e.conditions || []).includes("Numpad" + pad + "\\") && JSON.stringify(e.conditions).includes('"DebugPage","=","' + page + '"') && JSON.stringify(e.actions || []).includes("CrossForce") && JSON.stringify(e.actions).includes("Samurai_Echo")) ke = e; }); if (!ke) bad.push("debug key " + k + " must also clear echoes"); }
    return bad;
  }],

  ["Samurai dodges (every phase): dodge chance 10/20/40 by phase; in phase 3 each dodge leaves a side-locked echo (Kind 1) that lunges and swings with its own deflectable hitbox; the double dodge takes turns; he waits for the echoes", () => {
    const bad = [], { scenes, sheets } = load(), sh = sheets.find(s => s.name === "Samurai_Boss"), json = JSON.stringify(sh.events);
    const sc = scenes.find(s => s.name === "Samurai_Fight"), sam = sc.objects.find(o => o.name === "Samurai_NPC"), v = n => (sam.variables.find(x => x.name === n) || {}).value;
    if (v("DodgeChanceP1") !== 10 || v("DodgeChanceP2") !== 20 || !(v("DodgeChanceP3") >= 0 && v("DodgeChanceP3") <= 50)) bad.push("dodge chances must be 10 and 20 in phases 1 and 2, and in phase 3 a chance of 0 to 50 before the hit-based dodge takes over, got " + [v("DodgeChanceP1"), v("DodgeChanceP2"), v("DodgeChanceP3")]);
    if (v("DodgeHitsMin") !== 2 || v("DodgeHitsMax") !== 3 || !(v("DodgeDelayP3") > 0 && v("DodgeDelayP3") <= 2) || v("DodgeDelayP12") !== 4) bad.push("phase 3: he dodges after 2 to 3 landed hits (DodgeHitsMin 2, DodgeHitsMax 3) with a short delay (DodgeDelayP3 up to 2 s); phases 1 and 2 keep the 4 s delay");
    if (!/"JustHitByPlayer","True"[^]{0,300}"HitsSinceDodge","\+"/.test(json)) bad.push("every landed hit must count (HitsSinceDodge)");
    if (!/"JustDodgedHit"[^]{0,2500}"HitsSinceDodge","=","0"[^]{0,200}"DodgeHitsNeeded","=","RandomInRange\(Samurai_NPC.Variable\(DodgeHitsMin\), Samurai_NPC.Variable\(DodgeHitsMax\)\)"/.test(json)) bad.push("a dodge must restart the hit count and roll the next number (2 to 3)");
    { const rate = (hits, need) => 100 * Math.min(1, Math.floor(hits / Math.max(1, need))); for (const need of [2, 3]) if (!(rate(need - 1, need) === 0 && rate(need, need) === 100 && rate(need + 2, need) === 100)) bad.push("the phase 3 chance must be 0 below " + need + " hits and 100 from there"); if (!json.includes("min(1, floor(Samurai_NPC.Variable(HitsSinceDodge) / max(1, Samurai_NPC.Variable(DodgeHitsNeeded))))")) bad.push("the phase 3 DodgeChance expression changed: it must be 0 until DodgeHitsNeeded hits and 100 after"); }
    if (!/"DodgeChance","=","Samurai_NPC.Variable\(DodgeChanceP1\)"[^]*"DodgeChance","=","Samurai_NPC.Variable\(DodgeChanceP2\)"[^]*"DodgeChance","=","Samurai_NPC.Variable\(DodgeChanceP3\)/.test(json)) bad.push("DodgeChance must be set from the phase's value");
    for (const old of ["Samurai_DodgeImage", "Samurai_DodgeImage2", "Samurai_DodgeHitbox"]) if (sc.objects.some(o => o.name === old) || json.includes(old)) bad.push(old + " should be gone (replaced by the echo)");
    const echo = sc.objects.find(o => o.name === "Samurai_Echo");
    if (!echo || !echo.animations.some(a => a.name === "Samurai_Attack")) bad.push("the echo needs the Samurai_Attack animation (Kind 1)");
    if (!sc.objects.some(o => o.name === "Samurai_EchoHit")) bad.push("Samurai_EchoHit is missing");
    if (!sc.objectsGroups.find(g => g.name === "EnemyHitbox").objects.some(o => o.name === "Samurai_EchoHit")) bad.push("the echo's swing hitbox must be in the EnemyHitbox group, or it can be neither deflected nor hurt the player");
    for (const n of ["Hold", "Time", "Side", "Order"]) if (echo && !echo.variables.some(x => x.name === n)) bad.push("the echo needs the object variable " + n);
    for (const n of ["DodgeImgPending", "EchoTurn", "EchoHold", "EchoBusy", "DodgeChained", "DodgeChainChance"]) if (v(n) === undefined) bad.push(n + " is not declared on Samurai_NPC");
    if (v("DodgeChainChance") !== 20) bad.push("DodgeChainChance must be 20");
    if (!/"JustDodgedHit"[^]{0,1500}"DodgeImgPending","=","1"/.test(json)) bad.push("a dodge must set DodgeImgPending");
    const spawns = []; walk(sh.events, e => { if ((e.actions || []).some(x => x.type.value === "Create" && x.parameters[1] === "Samurai_Echo") && JSON.stringify(e.conditions).includes("DodgeImgPending")) spawns.push(JSON.stringify(e.conditions)); });
    if (spawns.length !== 2) bad.push("expected a first and a second dodge echo spawn, got " + spawns.length);
    for (const c of spawns) if (!/"Phase",">=","3"/.test(c)) bad.push("dodge echoes are phase 3 only");
    { let inLanding = false; walk(sh.events, e => { if (JSON.stringify(e.conditions || []).includes("FlashIn") && JSON.stringify(e.conditions).includes("HasAnimationEnded") && JSON.stringify(e.events || []).includes("DodgeImgPending") && JSON.stringify(e.events).includes("Samurai_Echo")) inLanding = true; }); if (!inLanding) bad.push("the dodge echo must appear when he has landed (FlashIn finished), not at the teleport"); }
    if (!(v("DodgeImgTell") >= 0.3)) bad.push("DodgeImgTell (the echo's telegraph) is missing or too short");
    // the counter and the skill pick only run when there is no echo; otherwise he waits (DodgeWait) until EchoBusy is 0
    { let counter = null, pick = null; walk(sh.events, e => { const c = JSON.stringify(e.conditions || []), a2 = JSON.stringify(e.actions || []); if (c.includes("SceneInstancesCount") && c.includes("Samurai_Echo") && a2.includes("Attacking") && c.includes("behind")) counter = e; if (c.includes("SceneInstancesCount") && c.includes("Samurai_Echo") && a2.includes("PickSkill") && c.includes("away")) pick = e; });
      if (!counter || !pick) bad.push("the landing's counter and skill pick must only run when there is no echo");
      let rel = 0; walk(sh.events, e => { if (JSON.stringify(e.conditions || []).includes("DodgeWait") && JSON.stringify(e.conditions).includes("EchoBusy") && JSON.stringify(e.actions || []).includes("DodgeRelease")) rel++; }); if (rel !== 1) bad.push("the dodge wait must end when no echo is active (EchoBusy 0), got " + rel); }
    // chain: rolled at the first landing, phase 3, once per dodge; the first echo holds; the second takes its turn
    { let chain = null, forced = null; walk(sh.events, e => { const c = JSON.stringify(e.conditions || []); if (c.includes("DodgeChainChance")) chain = e; if (c.includes('"DodgeChainForce","=","1"') && JSON.stringify(e.actions || []).includes("FlashOut")) forced = e; });
      if (!chain) bad.push("the dodge chain event is missing"); else { const c = JSON.stringify(chain.conditions), a2 = JSON.stringify(chain.actions); if (!/"Phase",">=","3"/.test(c) || !c.includes('"DodgeChained","=","0"')) bad.push("the chain is phase 3 only, once per dodge"); if (!a2.includes("DodgeImgPending") || !a2.includes("away") || !a2.includes("FlashOut") || !a2.includes("EchoHold")) bad.push("the chain must dash away, hold the first echo and leave another echo"); }
      if (!forced) bad.push("Num9 must be able to force the chain (DodgeChainForce)");
      let second = null; walk(sh.events, e => { if ((e.actions || []).some(x => x.type.value === "Create" && x.parameters[1] === "Samurai_Echo") && JSON.stringify(e.conditions).includes('"DodgeChained","=","1"')) second = e; }); if (!second) bad.push("the second echo must appear on the chained landing");
      let start = null; walk(sh.events, e => { const c = JSON.stringify(e.conditions || []); if (c.includes('"Kind","=","1"') && c.includes('"State","=","1"') && c.includes("EchoTurn") && c.includes("EchoHold") && JSON.stringify(e.actions || []).includes('"State"')) start = e; }); if (!start) bad.push("an echo may only lunge on its turn (Order = EchoTurn) and when no chain dash is on (EchoHold 0)");
      let over = null; walk(sh.events, e => { const c = JSON.stringify(e.conditions || []); if (c.includes('"Kind","=","1"') && c.includes('"State","=","4"') && c.includes("HasAnimationEnded") && JSON.stringify(e.actions || []).includes("EchoTurn")) over = e; }); if (!over) bad.push("finishing a swing must give the next echo its turn (EchoTurn + 1)"); }
    // regression: a shared "swing over" event that ignored Kind set State 5 first, so Kind 1's own swing-over (EchoTurn + 1, hitbox delete) never ran and the crossing and the double dodge hung after the first swing
    { let shared = 0; walk(sh.events, e => { const c = JSON.stringify(e.conditions || []), a2 = JSON.stringify(e.actions || []); if (c.includes('"Samurai_Echo","State","=","4"') && c.includes("HasAnimationEnded") && a2.includes('"State","=","5"') && !/"Kind","(=|>=)","(1|2|3)"/.test(c)) shared++; if (c.includes('"Samurai_Echo","State","=","4"') && c.includes("HasAnimationEnded") && a2.includes('"State","=","5"') && /"Kind",">=","2"/.test(c) === false && /"Kind","=","[23]"/.test(c) === false && !/"Kind","=","1"/.test(c)) shared += 0; });
      if (shared) bad.push("an echo swing-over event must be limited by Kind, or it ends Kind 1's swing before its own swing-over event runs (EchoTurn would never advance)");
      let k1 = 0; walk(sh.events, e => { const c = JSON.stringify(e.conditions || []); if (c.includes('"Samurai_Echo","State","=","4"') && c.includes("HasAnimationEnded") && JSON.stringify(e.actions || []).includes('"State","=","5"') && !/"Kind",">=","2"|"Kind","=","[23]"/.test(c)) k1++; });
      if (k1 !== 1) bad.push("exactly one swing-over event may handle Kind 1 (found " + k1 + ")"); }
    // the lunge, run with the real expressions of the Kind 1 move event
    let move = null; walk(sh.events, e => { if ((e.actions || []).some(a => a.type.value === "SetX" && a.parameters[0] === "Samurai_Echo") && JSON.stringify(e.conditions || []).includes('"Kind","=","1"')) move = e; });
    if (!move) return bad.concat("the echo's Kind 1 lunge is missing");
    if (move.actions.some(a => a.type.value === "Create")) bad.push("the lunge itself must not create a hitbox (the dash is harmless, only the swing hurts)");
    const run = (px, samX, side, startX) => {
      const S = { CrossImgSpeed: v("CrossImgSpeed"), CrossImgAccel: v("CrossImgAccel"), CrossImgRange: v("CrossImgRange"), CrossImgMaxTime: v("CrossImgMaxTime"), CrossImgMaxDist: v("CrossImgMaxDist"), CrossImgMinGap: v("CrossImgMinGap") };
      const I = { SpeedNow: 0, Dist: 0, Time: 0, Delta: 0, Side: side }, mir = { x: startX }, dt = 1 / 60;
      const ev = ex => Function("min", "max", "abs", "sign", "TimeDelta", "S", "I", "P", "M", "N", "return " + ex
        .replace(/Samurai_NPC\.Variable\((\w+)\)/g, "S.$1").replace(/Samurai_Echo\.Variable\((\w+)\)/g, "I.$1").replace(/Player\.(CenterX\(\)|Variable\(SeenX\))/g, "P").replace(/Samurai_Echo\.(CenterX|X)\(\)/g, "M.x").replace(/Samurai_NPC\.CenterX\(\)/g, "N"))(Math.min, Math.max, Math.abs, Math.sign, () => dt, S, I, px, mir, samX);
      let f = 0;
      while (f < 600) { f++; if (Math.abs(px - mir.x) <= S.CrossImgRange || I.Time >= S.CrossImgMaxTime || I.Dist >= S.CrossImgMaxDist) break; for (const a of move.actions) { if (a.type.value === "SetX") mir.x = ev(a.parameters[2]); else I[a.parameters[1]] = ev(a.parameters[3]); } }
      return mir.x;
    };
    for (const px of [500, 1100, -3000, 1500]) if (run(px, 1000, -1, 200) > 1000 - v("CrossImgMinGap") + 0.01) bad.push("the echo crossed him (player at " + px + ")");
    if (run(1500, 1000, 1, 1800) < 1000 + v("CrossImgMinGap") - 0.01) bad.push("the right-side echo crossed him");
    if (!/"AimX","=","Samurai_Echo.CenterX\(\)"/.test(json)) bad.push("the echo's swing must aim the directional deflect at itself");
    for (const [k, marks] of [["Numpad + (dodge)", ["NumpadAdd"]], ["page 2 Numpad 7 (double dodge)", ["Numpad7\\", '"DebugPage","=","2"']]]) { let ke = null; walk(sh.events, e => { if (marks.every(m => JSON.stringify(e.conditions || []).includes(m)) && JSON.stringify(e.actions || []).includes("JustDodgedHit")) ke = e; }); if (!ke) bad.push("debug key " + k + " (forced dodge) is missing"); }
    return bad;
  }],

  ["Samurai skill variety: no crossing after crossing in melee range (the crossing no longer restarts the skill timer, a skill is forced next), and the same skill is not picked twice in a row", () => {
    const bad = [], { sheets } = load(), sh = sheets.find(s => s.name === "Samurai_Boss"), json = JSON.stringify(sh.events);
    let end = null; walk(sh.events, e => { if (JSON.stringify(e.conditions || []).includes("CrossLegsLeft") && JSON.stringify(e.actions || []).includes("CooldownTimer")) end = e; });
    if (!end) return bad.concat("the end of the crossing is missing");
    if (JSON.stringify(end.actions).includes("SkillTimer")) bad.push("the end of the crossing must not restart the skill timer (that is what let him chain crossings in melee range)");
    if (!JSON.stringify(end.actions).includes("ForceSkill")) bad.push("the end of the crossing must force the next skill (ForceSkill)");
    let forced = 0; walk(sh.events, e => { const c = JSON.stringify(e.conditions || []); if (c.includes("ForceSkill") && c.includes("AggroReady") && JSON.stringify(e.actions).includes("ForceSkill")) forced++; });
    if (forced !== 2) bad.push("both skill starts (player far, player close) need a ForceSkill copy, got " + forced);
    if (!json.includes("LastSkill")) bad.push("the skill pick must avoid repeating the last skill");
    { let g = null, d = null; walk(sh.events, e => { const c = JSON.stringify(e.conditions || []), x = JSON.stringify(e.actions || []); if (c.includes("PickSkill") && c.includes("GrabPickChance") && x.includes("grab")) g = e; if (c.includes("PickSkill") && c.includes("DashPickChance") && x.includes("DashTell")) d = e; });
      if (!g) bad.push("phase 3 must be able to pick the grab from the skill pick"); else if (!JSON.stringify(g.conditions).includes("GrabCooldownTimer") || !/"Phase",">=","3"/.test(JSON.stringify(g.conditions))) bad.push("the picked grab must respect the grab cooldown and be phase 3");
      if (!d) bad.push("phase 3 must be able to pick the dash strike from the skill pick"); else if (!/"Phase",">=","3"/.test(JSON.stringify(d.conditions))) bad.push("the picked dash strike is phase 3");
      const lay = load().scenes.find(s => s.name === "Samurai_Fight").objects.find(o => o.name === "Samurai_NPC"), v = n => (lay.variables.find(x => x.name === n) || {}).value;
      if (!(v("GrabPickChance") > 0 && v("DashPickChance") > 0 && v("GrabPickChance") + v("DashPickChance") < 100)) bad.push("GrabPickChance and DashPickChance must be set and leave room for the other skills"); }
    return bad;
  }],

  ["Samurai echo, dash kinds (phase 3): his dash strike and wall slash each leave an echo that repeats the attack about a second later, with its own deflectable line; glints; he waits for it; stun clears it; echoes never spawn echoes", () => {
    const bad = [], { scenes, sheets } = load(), sh = sheets.find(s => s.name === "Samurai_Boss"), json = JSON.stringify(sh.events);
    const sc = scenes.find(s => s.name === "Samurai_Fight"), sam = sc.objects.find(o => o.name === "Samurai_NPC"), v = n => (sam.variables.find(x => x.name === n) || {}).value;
    const echo = sc.objects.find(o => o.name === "Samurai_Echo");
    for (const n of ["Samurai_Echo", "Samurai_EchoLine"]) if (!sc.objects.some(o => o.name === n)) bad.push(n + " is missing");
    if (!echo) return bad;
    for (const n of ["Kind", "State", "Fade", "LandX", "Order"]) if (!echo.variables.some(x => x.name === n)) bad.push("the echo needs the object variable " + n);
    if (!sc.objectsGroups.find(g => g.name === "EnemyHitbox").objects.some(o => o.name === "Samurai_EchoLine")) bad.push("the echo's line must be in the EnemyHitbox group (deflectable, hurts the player)");
    if (sc.objectsGroups.some(g => g.objects.some(o => o.name === "Samurai_Echo"))) bad.push("the echo itself must be in no group (nothing may hit it)");
    for (const old of ["Samurai_DashImage", "Samurai_DashImgLine"]) if (sc.objects.some(o => o.name === old) || json.includes(old)) bad.push(old + " should be gone (replaced by the echo)");
    if (!(v("DashImgChance") > 0 && v("DashImgChance") <= 100)) bad.push("DashImgChance must be 1 to 100");
    if (!(v("DashImgDelay") > 0 && v("DashImgDelay") <= 1.5)) bad.push("DashImgDelay (the echo repeats soon after him) must be up to 1.5 s");
    const anim = n => echo.animations.find(a => a.name === n);
    if (!anim("Samurai_Dash_Slash") || !anim("Samurai_Dash_Slash").directions[0].sprites.every(s => s.image.includes("/mirror/"))) bad.push("the echo's wall slash must use the mirror-look frames");
    if (!anim("Samurai_Dash_Tell") || !anim("Samurai_Passing_Dash_Attack") || !anim("Samurai_Dash_QuickDraw")) bad.push("the echo needs the Dash_Tell, Passing_Dash_Attack and Dash_QuickDraw animations");
    const spawns = []; walk(sh.events, e => { if ((e.actions || []).some(x => x.type.value === "Create" && x.parameters[1] === "Samurai_Echo") && JSON.stringify(e.conditions).includes("DashType")) spawns.push(JSON.stringify(e.conditions)); });
    if (spawns.length !== 2) return bad.concat("expected a spawn for the dash strike and one for the wall slash, got " + spawns.length);
    for (const word of ["strike", "wall"]) { const c = spawns.find(x => x.includes(word)); if (!c) { bad.push("no echo for the " + word); continue; } if (!/"Phase",">=","3"/.test(c)) bad.push(word + ": phase 3 only"); if (!c.includes("Samurai_Mirror")) bad.push(word + ": not while a mirror exists (the mirror tornado's own dash)"); if (!c.includes("SceneInstancesCount")) bad.push(word + ": needs the echo count guard"); }
    // an echo's own events never create an echo or start a skill: no event driven by the echo's State creates a Samurai_Echo or sets his AIState
    walk(sh.events, e => { const c = JSON.stringify(e.conditions || []), a2 = JSON.stringify(e.actions || []); if (c.includes('"Samurai_Echo","State"') && (a2.includes('"Create","Samurai_Echo"') || /"Create","","Samurai_Echo"/.test(a2) || a2.includes('"AIState"'))) bad.push("an echo event must not spawn an echo or change his AIState"); });
    { let inTeleport = false; walk(sh.events, e => { if (JSON.stringify(e.actions || []).includes("Samurai_Dash_Trail") && JSON.stringify(e.events || []).includes("Samurai_Echo")) inTeleport = true; }); if (!inTeleport) bad.push("the echo must appear as his dash begins (in the flash step's teleport)"); }
    if (!/"AimX","=","Samurai_Echo.CenterX\(\)"/.test(json)) bad.push("the directional deflect must aim at the echo while its line is out");
    if (!json.includes("Dash_Crescent") || !json.includes("LandX")) bad.push("the wall slash echo needs the crescent line and the landing spot");
    // glints: the dash strike (him and the echo) has the eye glint and no sheathe glint; the wall slash (him and the echo) the sheathe glint and no eye glint
    if (!json.includes("DashImgGlint") || !/"Kind","=","2"[^]{0,400}DashImgGlint|DashImgGlint[^]{0,600}"Kind","=","2"/.test(json)) bad.push("the eye glint is for the dash strike echo (Kind 2) only");
    if (json.includes("WallHold") || json.includes("DashImgHold") || json.includes("WallGlintHold")) bad.push("the wall slash glint plays in full, with no frame hold");
    { let ws = 0; walk(sh.events, e => { const c = JSON.stringify(e.conditions || []), a2 = JSON.stringify(e.actions || []); if (c.includes('"DashWall","=","1"') && a2.includes("Dash_Out_Forward") && !a2.includes("Dash_Tell")) ws++; if (c.includes('"DashWall","=","0"') && !a2.includes("Dash_Tell") && a2.includes("DashTell")) bad.push("a tell start without the tell animation"); });
      if (ws !== 3) bad.push("the offense dash, the picked dash strike and Num6 must skip the eye glint when the dash would end at a wall (DashWall 1), got " + ws); }
    { let ce = null; walk(sh.events, e => { if (JSON.stringify(e.conditions || []).includes('"Kind","=","3"') && JSON.stringify(e.actions || []).includes("Dash_Crescent")) ce = e; }); const sp = ce && ce.conditions.find(c => c.type.value === "Sprite"); if (!sp || Number(sp.parameters[2]) < 10) bad.push("the crescent line must start after the glint frames (frame 10 or later)"); }
    // he waits for the echo (EchoBusy) after the dash strike and the wall slash, and goes back to chasing when none is active
    { let waitEnds = 0; walk(sh.events, e => { if (JSON.stringify(e.conditions || []).includes("HasAnimationEnded") && /PassingStrike|WallSlash/.test(JSON.stringify(e.conditions)) && /"DashWait"/.test(JSON.stringify(e.events || []).replace(/\\"/g, '"'))) waitEnds++; }); if (waitEnds !== 2) bad.push("after the dash strike and the wall slash he must wait for the echo (DashWait), got " + waitEnds);
      let rel = 0; walk(sh.events, e => { if (JSON.stringify(e.conditions || []).includes("DashWait") && JSON.stringify(e.conditions).includes("EchoBusy") && JSON.stringify(e.actions || []).includes("AggroReady")) rel++; }); if (rel !== 1) bad.push("the dash wait must end when no echo is active (EchoBusy 0), got " + rel);
      let busy = 0; walk(sh.events, e => { if ((e.actions || []).some(a => a.type.value === "SetNumberObjectVariable" && a.parameters[1] === "EchoBusy")) busy++; }); if (busy < 2) bad.push("EchoBusy must be computed every frame"); }
    // a stun clears the echo
    { let cleared = 0; walk(sh.events, e => { if (JSON.stringify(e.conditions || []).includes('"IsPostureBroken","True"') && JSON.stringify(e.conditions).includes('"Samurai_Echo"') && JSON.stringify(e.actions || []).includes("Samurai_Echo")) cleared++; }); if (!cleared) bad.push("a stun must clear the echo"); }
    return bad;
  }],

  ["Samurai melee hitboxes are invisible: every event that creates Samurai_Hitbox sets its opacity to 0 (the red Enemy_Test blade was only a visual aid)", () => {
    const bad = [], { sheets } = load();
    for (const name of ["Samurai_Boss", "Tutorial_Samurai_Boss"]) { const sh = sheets.find(s => s.name === name); if (!sh) { bad.push(name + " not found"); continue; }
      walk(sh.events, e => { const cr = (e.actions || []).find(a => a.type.value === "Create" && /^Samurai_(Dodge)?Hitbox$/.test(a.parameters[1])); if (cr && !(e.actions || []).some(a => a.type.value === "OpacityCapability::OpacityBehavior::SetValue" && a.parameters[0] === cr.parameters[1] && a.parameters[3] === "0")) bad.push(name + ": an event creates " + cr.parameters[1] + " without making it invisible"); }); }
    return bad;
  }],

  ["Samurai crossing attacks, round 2: the image faces the player from where it stands, uses the mirror look, phase 2 front-behind-back without images, phase 3 with them", () => {
    const bad = [], { scenes, sheets } = load(), sh = sheets.find(s => s.name === "Samurai_Boss"), json = JSON.stringify(sh.events);
    // the crossing image turns toward the player from its own position (it used to copy the Samurai's, and faced away)
    if (!json.includes("Samurai_Echo.CenterX()")) bad.push("the crossing echo must face the player by comparing with its own position (Samurai_Echo.CenterX())");
    for (const name of ["Samurai_Fight"]) {
      const sc = scenes.find(s => s.name === name), v = n => (sc.objects.find(o => o.name === "Samurai_NPC").variables.find(x => x.name === n) || {}).value;
      const mir = sc.objects.find(o => o.name === "Samurai_Echo"), at = mir.animations.find(a => a.name === "Samurai_Attack"), im = sc.objects.find(o => o.name === "Samurai_Afterimage");
      if (!at || !at.directions[0].sprites.every(s => s.image.includes("/mirror/"))) bad.push(name + ": the echo's attack must use the mirror-look frames");
      if (!im || !im.animations.every(a => a.directions[0].sprites.every(s => s.image.includes("/mirror/")))) bad.push(name + ": the afterimages must use the mirror-look frames");
      if (!(v("CrossSoloAt") >= 0.4 && v("CrossSoloAt") <= 1)) bad.push(name + ": CrossSoloAt should be 0.4 to 1 s");
    }
    if (json.split('"parameters":["Samurai_Hitbox","Opacity","=","0"]').length - 1 < 3) bad.push("the three crossing swing hitboxes must be made invisible with opacity 0 (the hitbox sprite is a full Samurai picture and covered the illusion); Hide was tried and the hits stopped hurting");
    { let forced = -1, p2i = -1; walk(sh.events, (e) => { const c = JSON.stringify(e.conditions || []); const parent = null; }); const evs = []; walk(sh.events, e => { if (e.conditions && JSON.stringify(e.actions || []).includes('"CrossLegsLeft"') && JSON.stringify(e.actions).includes('DashType')) evs.push(JSON.stringify(e.conditions)); }); forced = evs.findIndex(c => c.includes('CrossForce","=","1')); p2i = evs.findIndex(c => c.includes('CrossEnabled","=","1')); if (forced < 0 || p2i < 0 || forced > p2i) bad.push("the forced crossing (debug keys) must be checked before the phase ones, which reset ComboCount"); }
    if (!json.includes('"AimX","=","Samurai_Echo.CenterX()"')) bad.push("the echo's swing must aim the directional deflect at the echo (AimX)");
    for (const s of ["CrossLegsLeft", "CrossUseMirror", "CrossEnabled", "Cross2Split", "CrossForceLegs", "CrossSoloAt"]) if (!json.includes(s)) bad.push("the crossing attacks are missing " + s);
    if (!/"CrossEnabled","=","1"[^]{0,200}"Phase","=","2"|"CrossEnabled","=","1"[^]{0,200}"Phase",">=","2"/.test(json)) bad.push("phase 2 must start the front-behind-back sequence");
    if (!json.includes("\"CrossUseMirror\",\"=\",\"0\"") || !json.includes("\"CrossUseMirror\",\"=\",\"1\"")) bad.push("phase 2 must have no images (CrossUseMirror 0) and phase 3 images (1)");
    return bad;
  }],

  ["posture on a deflect scales with the attack: the Samurai's illusion deflects back half", () => {
    const bad = [], { scenes, sheets } = load(), cs = JSON.stringify(sheets.find(s => s.name === "Combat_Shared").events), sh = JSON.stringify(sheets.find(s => s.name === "Samurai_Boss").events);
    if (!cs.includes("Player.Variable(DeflectPostureDamage) * EnemyHitbox.Variable(PostureScale)")) bad.push("a melee deflect must scale the posture by the hitbox's PostureScale");
    if (!sh.includes("\"PostureScale\",\"=\",\"Samurai_NPC.Variable(IllusionPostureScale)\"")) bad.push("the illusion's swing hitbox must set PostureScale from IllusionPostureScale");
    const want = { Samurai_Fight: ["Samurai_Hitbox", "Samurai_Judgement_Cut", "Thousand_Cuts_Ultimate", "PetalTornado", "Samurai_Dash_Line", "Samurai_Petal"], Leaf_Ranger_Fight: ["Ranger_Hitbox", "Ranger_Arrow", "Ranger_Diag"], Gunslinger: ["Grenade_Explosion"] };
    for (const [scene, objs] of Object.entries(want)) { const sc = scenes.find(s => s.name === scene); for (const o of objs) { const v = (sc.objects.find(x => x.name === o).variables.find(x => x.name === "PostureScale") || {}).value; if (v !== 1) bad.push(scene + "." + o + " PostureScale should be 1 by default"); } }
    const f = scenes.find(s => s.name === "Samurai_Fight").objects.find(o => o.name === "Samurai_NPC").variables.find(v => v.name === "IllusionPostureScale");
    if (!f || f.value !== 0.5) bad.push("IllusionPostureScale must be 0.5");
    return bad;
  }],

  ["tutorial roll lesson: deflecting the petal fails the try instead of passing it", () => {
    const bad = [], { scenes } = load(), tl = scenes.find(s => s.name === "Tutorial_Level");
    if (!tl.variables.some(v => v.name === "TutWrongMove")) bad.push("TutWrongMove is not declared");
    let found = null; walk(tl.events, e => { const c = JSON.stringify(e.conditions || []); if (c.includes('"TutStep","=","2"') && c.includes("DeflectBlocked") && JSON.stringify(e.actions || []).includes("TutFailed")) found = e; });
    if (!found) bad.push("a deflect during step 2 must set TutFailed (the roll lesson)");
    let reset = false; walk(tl.events, e => { if (JSON.stringify(e.actions || []).includes('"Create"') && JSON.stringify(e.actions).includes("TutWrongMove")) reset = true; }); if (!reset) bad.push("TutWrongMove must be reset when a petal is sent");
    return bad;
  }],

  ["balance (hard but fair, docs/balance.md): no placeholder numbers; the player breaks in 4 to 6 hits, a boss in 4 to 8 deflects (or at most 20 sword hits), the deathblow route (deflects) is faster than chipping the HP, no single hit is huge", () => {
    const bad = [], P = JSON.parse(require("fs").readFileSync(require("path").join(__dirname, "..", "..", "Soul Rush.json"), "utf8")), pl = P.objects.find(o => o.name === "Player"), pv = n => (pl.variables.find(x => x.name === n) || {}).value;
    const { scenes } = load();
    const fights = [["Samurai_Fight", "Samurai_NPC", ["AttackDamage", "CutDamage", "TornadoDamage", "PetalDamage", "GrabDamage"]], ["Leaf_Ranger_Fight", "Leaf_Ranger", ["ShotDamage", "StabDamage", "RainDamage", "BeamDamage"]]];
    if (!(pv("MaxHealth") === 100 && pv("MaxPosture") === 100)) bad.push("the balance is written for a player with 100 HP and 100 posture (see docs/balance.md)");
    for (const [scene, boss, dmgs] of fights) {
      const sc = scenes.find(s => s.name === scene), o = sc.objects.find(x => x.name === boss), v = n => (o.variables.find(x => x.name === n) || {}).value;
      const playerBreak = pv("MaxPosture") / v("PostureDamage"), bossBreakHits = v("MaxPosture") / pv("PostureDamage"), bossBreak = v("MaxPosture") / pv("DeflectPostureDamage"), chip = v("MaxHealth") / pv("AttackDamage");
      if (!(playerBreak >= 3.5 && playerBreak <= 6)) bad.push(boss + ": the player's posture should break in 4 to 6 hits, got " + playerBreak.toFixed(1) + " (PostureDamage " + v("PostureDamage") + ")");
      if (!(bossBreak >= 4 && bossBreak <= 8)) bad.push(boss + ": his posture should break in 4 to 8 deflects, got " + bossBreak.toFixed(1));
      if (!(bossBreakHits <= 20)) bad.push(boss + ": his posture should break in at most 20 sword hits, got " + bossBreakHits.toFixed(1));
      if (!(chip > bossBreak)) bad.push(boss + ": chipping his HP (" + chip.toFixed(1) + " hits a life) must be slower than breaking his posture with deflects (" + bossBreak.toFixed(1) + "), or the deathblow is pointless");
      if (v("Health") !== v("MaxHealth")) bad.push(boss + ": Health must start at MaxHealth");
      for (const d of dmgs) { const x = v(d); if (!(x >= 8 && x <= 35)) bad.push(boss + " " + d + " is " + x + ": between 8 and 35 (no placeholder 1, nothing that takes a third of a life... of the 100)"); }
    }
    return bad;
  }],

  ["attacks cost stamina (15 a swing, a saved press that cannot be paid is dropped) and enemy posture decays per boss: a delay, and a rate that scales with his HP", () => {
    const bad = [], fs = require("fs"), path = require("path"), root = path.join(__dirname, "..", ".."), P = JSON.parse(fs.readFileSync(path.join(root, "Soul Rush.json"), "utf8")), pl = P.objects.find(o => o.name === "Player"), pv = n => (pl.variables.find(x => x.name === n) || {}).value;
    const { scenes, sheets } = load(), pm = sheets.find(s => s.name === "Player_Movement"), cs = sheets.find(s => s.name === "Combat_Shared");
    if (pv("AttackStaminaCost") !== 15) bad.push("AttackStaminaCost must be 15 (got " + pv("AttackStaminaCost") + ")");
    let paid = 0; walk(pm.events, e => { const a2 = JSON.stringify(e.actions || []), c = JSON.stringify(e.conditions || []); if (/Player_Attack_(One|Two)/.test(a2) && a2.includes("ComboStep") && c.includes("AttackStaminaCost") && a2.includes("AttackStaminaCost") && a2.includes("StaminaRegenTimer")) paid++; });
    if (paid !== 3) bad.push("the three attack starts (fresh, after Attack_One, after Attack_Two) must need and spend AttackStaminaCost, got " + paid);
    let drop = false; walk(pm.events, e => { const c = JSON.stringify(e.conditions || []); if (c.includes('"AllowCombo","True"') && c.includes("AttackStaminaCost") && JSON.stringify(e.actions || []).includes('"AllowCombo","False"')) drop = true; }); if (!drop) bad.push("a saved attack press that the stamina cannot pay for must be dropped");
    // posture decay: the delay and the rate are per boss, the rate between Empty (0 HP) and Full (full HP)
    let regen = null; walk(cs.events, e => { if (JSON.stringify(e.actions || []).includes("PostureRegenFull") && JSON.stringify(e.actions).includes("TimeDelta") && !JSON.stringify(e.conditions).includes("StabFree")) regen = e; });
    if (!regen) return bad.concat("the enemy posture decay must use PostureRegenFull and PostureRegenEmpty");
    if (!JSON.stringify(regen.conditions).includes("PostureRegenDelay")) bad.push("the enemy posture decay must wait PostureRegenDelay");
    const rate = (o, hp) => { const v = n => (o.variables.find(x => x.name === n) || {}).value; return v("PostureRegenEmpty") + (v("PostureRegenFull") - v("PostureRegenEmpty")) * Math.min(1, Math.max(0, hp / Math.max(1, v("MaxHealth")))); };
    for (const [scene, boss] of [["Samurai_Fight", "Samurai_NPC"], ["Leaf_Ranger_Fight", "Leaf_Ranger"], ["Gunslinger", "Gunslinger_NPC"], ["Tutorial_Level", "Samurai_NPC"]]) { const o = scenes.find(s => s.name === scene).objects.find(x => x.name === boss); for (const n of ["PostureRegenDelay", "PostureRegenFull", "PostureRegenEmpty"]) if (!o.variables.some(x => x.name === n)) bad.push(scene + ": " + boss + " needs " + n); }
    const sam = scenes.find(s => s.name === "Samurai_Fight").objects.find(x => x.name === "Samurai_NPC"), leaf = scenes.find(s => s.name === "Leaf_Ranger_Fight").objects.find(x => x.name === "Leaf_Ranger"), val = (o, n) => (o.variables.find(x => x.name === n) || {}).value;
    if (!(rate(sam, val(sam, "MaxHealth")) > rate(sam, val(sam, "MaxHealth") / 2) && rate(sam, val(sam, "MaxHealth") / 2) > rate(sam, 1))) bad.push("the Samurai's posture must go down faster the higher his HP");
    if (val(leaf, "PostureRegenDelay") !== 0 || !(rate(leaf, val(leaf, "MaxHealth")) > 0 && rate(leaf, val(leaf, "MaxHealth")) <= 0.5 && rate(leaf, 1) <= 0.5)) bad.push("the Leaf Ranger's posture must always be going down (delay 0), very slowly (at most 0.5 a second, 2026-12-07)");
    for (const [scene, boss] of [["Gunslinger", "Gunslinger_NPC"], ["Tutorial_Level", "Samurai_NPC"]]) { const o = scenes.find(s => s.name === scene).objects.find(x => x.name === boss); if (!(val(o, "PostureRegenDelay") === 1.5 && rate(o, 1) === 5 && rate(o, val(o, "MaxHealth")) === 5)) bad.push(scene + ": the old flat decay (5 a second after 1.5 s) must stay as it was"); }
    return bad;
  }],

  ["playtest form script: docs/playtest-form.gs is the generated output of tools/docs/questionnaire.js, and it is valid JavaScript with scales, choices, tick boxes, grids and text", () => {
    const bad = [], fs = require("fs"), path = require("path"), { build } = require("../docs/form_script.js"), q = require("../docs/questionnaire.js");
    const file = path.join(__dirname, "..", "..", "docs", "playtest-form.gs"), have = fs.existsSync(file) ? fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n") : "";
    const want = build();
    if (have !== want) bad.push("docs/playtest-form.gs is out of date: run node tools/docs/form_script.js");
    try { new Function(want); } catch (e) { bad.push("the generated script is not valid JavaScript: " + e.message); }
    const kinds = new Set(); let n = 0; for (const s of q.sections) for (const x of s.questions) { kinds.add(x.kind); n++; if (x.kind === "scale" && !(x.low && x.high)) bad.push("a scale needs both labels: " + x.text); if ((x.kind === "choice" || x.kind === "multi") && !(x.options && x.options.length >= 2)) bad.push("a choice needs options: " + x.text); }
    for (const k of ["scale", "choice", "multi", "short", "long", "grid"]) if (!kinds.has(k)) bad.push("the form has no " + k + " question");
    if (n < 60) bad.push("the questionnaire shrank to " + n + " questions");
    return bad;
  }],

  ["the tutorial Samurai and the real Samurai have separate event sheets", () => {
    const bad = [], { scenes, sheets } = load(), { scenesLinking } = require("./lib");
    const real = sheets.find(s => s.name === "Samurai_Boss"), tut = sheets.find(s => s.name === "Tutorial_Samurai_Boss");
    if (!real || !tut) return ["both Samurai_Boss and Tutorial_Samurai_Boss must exist"];
    const link = n => scenesLinking(n).map(s => s.name || s).sort().join(",");
    if (link("Samurai_Boss") !== "Samurai_Fight") bad.push("Samurai_Boss must be linked by Samurai_Fight only (linked by: " + link("Samurai_Boss") + ")");
    if (link("Tutorial_Samurai_Boss") !== "Tutorial_Level") bad.push("Tutorial_Samurai_Boss must be linked by Tutorial_Level only (linked by: " + link("Tutorial_Samurai_Boss") + ")");
    // The tutorial sheet is pruned: nothing about phases 2 and 3, the mirror, the crossing attacks, the ultimate or the intermissions, but the phase 1 fight is whole.
    let text = ""; const comments = []; walk(tut.events, e => { if (e.comment) comments.push(e.comment); text += JSON.stringify(e.conditions || []) + JSON.stringify(e.actions || []); });
    for (const w of ["Samurai_Mirror", "Samurai_Afterimage", "Thousand_Cuts_Ultimate", "\"PickSkill\"", "\"Intermission\"=", "CrossLegsLeft", "BarMode", "RunSpeedP3"]) if (text.includes(w)) bad.push("the tutorial sheet still mentions " + w);
    for (const c of ["Samurai_Idle Rules", "Samurai_Waiting Rules", "Samurai_AggroReady Rules", "Samurai_Attacking Rules", "Samurai_Cooldown", "Boss: final death", "Boss offense, phase 1:", "Petal cast: on frame", "Dash strike: spawn", "Grab connects", "Directional deflecting"]) if (!comments.some(x => x.startsWith(c))) bad.push("the tutorial sheet lost: " + c);
    { const tl = scenes.find(s => s.name === "Tutorial_Level"); for (const o of ["Samurai_Mirror", "Samurai_Afterimage", "Ult_Deflect_Tell"]) if (tl.objects.some(x => x.name === o)) bad.push("the tutorial scene should not have " + o); }
    if (JSON.stringify(real.events).length < JSON.stringify(tut.events).length * 1.8) bad.push("the real Samurai sheet should be much bigger than the pruned tutorial one");
    return bad;
  }],

  ["Samurai mirror: a separate object nothing can hurt; the paired Judgement Cut (short dash, mirror behind, two cuts left and right, SharedDeflect, one sound); cleanup; debug keys", () => {
    const bad = [], { scenes, sheets } = load(), sc = scenes.find(s => s.name === "Samurai_Fight"), sh = sheets.find(s => s.name === "Samurai_Boss");
    const mir = sc.objects.find(o => o.name === "Samurai_Mirror");
    if (!mir) return ["Samurai_Mirror is not in the fight scene"];
    for (const a of ["Idle", "Samurai_Dash_QuickDraw", "Samurai_Petal_Cast"]) if (!mir.animations.some(x => x.name === a && x.directions[0].sprites.length > 3)) bad.push("the mirror has no " + a + " animation");
    if (mir.animations.some(a => a.directions[0].sprites.some(s => s.hasCustomCollisionMask && s.customCollisionMask.length))) bad.push("the mirror has collision masks");
    for (const g of sc.objectsGroups) if (g.objects.some(o => o.name === "Samurai_Mirror")) bad.push("the mirror is in the group " + g.name + ", so it could be hit");
    const sam = sc.objects.find(o => o.name === "Samurai_NPC"), val = n => (sam.variables.find(x => x.name === n) || {}).value;
    if (!(val("MirrorDashSpeed") * val("MirrorDashTime") <= 220)) bad.push("the mirror dash is " + val("MirrorDashSpeed") * val("MirrorDashTime") + " px, it should only be a short way (220 or less)");
    if (!(val("MirrorCutSpread") > 0.2 && val("MirrorCutSpread") < 0.6)) bad.push("MirrorCutSpread must keep the player inside both cuts when standing still (between 0.2 and 0.6 of a cut width)");
    const next = (s, list = sh.events) => { for (let i = 0; i < list.length; i++) { if (list[i].type === "BuiltinCommonInstructions::Comment" && list[i].comment.startsWith(s)) return list[i + 1]; const r = list[i].events && next(s, list[i].events); if (r) return r; } return null; };
    const draw = next("Mirror Judgement Cut, the draw frame");
    if (!draw) return bad.concat("missing the mirror draw event");
    const j = JSON.stringify(draw.actions);
    if ((j.match(/"value":"Create"/g) || []).length !== 2 || (j.match(/"SharedDeflect","=","1"/g) || []).length !== 2) bad.push("the mirror draw must create exactly two cuts, both SharedDeflect 1");
    if ((j.match(/"value":"PlaySound"/g) || []).length !== 1) bad.push("the paired cuts should play one sound");
    if (!j.includes("Player.Variable(SeenX) - ") || !j.includes("Player.Variable(SeenX) + ")) bad.push("the cuts must land left and right of the player");
    const all = JSON.stringify(sh.events);
    if (!all.includes("Mirror image cleanup")) bad.push("missing the mirror cleanup");
    const cs = JSON.stringify(sheets.find(s => s.name === "Combat_Shared").events);
    if (!(cs.includes("\"SharedDeflect\",\"=\",\"1\"") && cs.includes("\"SharedDeflect\",\"=\",\"0\""))) bad.push("the deflect rule must treat SharedDeflect 1 as not using up the press (and the ranged branch only for SharedDeflect 0)");
    return bad;
  }],

  ["Samurai mirror petal waves: 10 petals in waves of 2, 3 and 5, a wave launches together, one deflect bursts the whole wave", () => {
    const bad = [], { scenes, sheets } = load(), sc = scenes.find(s => s.name === "Samurai_Fight"), sh = sheets.find(s => s.name === "Samurai_Boss");
    const sam = sc.objects.find(o => o.name === "Samurai_NPC"), val = n => (sam.variables.find(x => x.name === n) || {}).value;
    const map = String(val("WaveMap")), count = n => [...map].filter(c => c === String(n)).length;
    if (map.length !== val("MirrorPetalCount") || val("MirrorPetalCount") !== 10) bad.push("WaveMap (" + map + ") must have one entry per petal (10)");
    if (count(1) !== 2 || count(2) !== 3 || count(3) !== 5) bad.push("the waves must be 2, 3 and 5 petals (got " + count(1) + ", " + count(2) + ", " + count(3) + ")");
    if (!(val("WaveGap") >= 0.5)) bad.push("WaveGap is too short for three readable waves");
    if (val("WaveRipple") * 9 > 0.15) bad.push("WaveRipple would stretch a wave over " + (val("WaveRipple") * 9).toFixed(2) + " s, it should launch together");
    const json = JSON.stringify(sh.events);
    for (const part of ["Mirror petal waves, setup", "Mirror petal waves: on frame PetalSpawnFrame", "Wave deflect"]) if (!json.includes(part)) bad.push("missing: " + part);
    if (!json.includes("\"WaveId\",\"=\",\"Samurai_NPC.Variable(MirrorCastId) * 10") || !json.includes("\"SharedDeflect\",\"=\",\"1\"")) bad.push("every wave petal needs a WaveId and SharedDeflect 1");
    if (!json.includes("\"WaveBurstId\",\"=\",\"Samurai_Petal.Variable(WaveId)\"")) bad.push("a deflected wave petal must start the wave burst");
    if (!sc.objects.find(o => o.name === "Samurai_Petal").variables.some(x => x.name === "WaveId")) bad.push("Samurai_Petal needs WaveId");
    return bad;
  }],

  ["Samurai intermission into phase 3: three sets (right to left from the player, left to right, centre then both sides); the single-cut intermission is untouched", () => {
    const bad = [], { sheets } = load(), sh = sheets.find(s => s.name === "Samurai_Boss"), json = JSON.stringify(sh.events);
    for (const part of ["Set 1: three cuts sweep from the player to the left", "Set 2: three cuts sweep from the left of the player to the right", "Set 3, the first cut: straight on top of the player", "Set 3, right after"]) if (!json.includes(part)) bad.push("missing: " + part);
    if (!json.includes("\"SweepMode\",\"=\",\"0\"")) bad.push("the old single-cut launcher must only run when SweepMode is 0");
    if (!json.includes("\"SweepActive\",\"=\",\"0\"")) bad.push("the intermission must not end in the middle of a set");
    if (!json.includes("\"CutsLeft\",\"=\",\"3\"") || !json.includes("\"Lives\",\"<=\",\"1\"")) bad.push("the sweep intermission must be only for his last life and run 3 sets");
    return bad;
  }],

  ["Samurai mirror tornado: both teleport to opposite ends, both cast a tornado at the player; the dash follows sometimes and the mirror dashes through the player too", () => {
    const bad = [], { scenes, sheets } = load(), sc = scenes.find(s => s.name === "Samurai_Fight"), sh = sheets.find(s => s.name === "Samurai_Boss");
    const sam = sc.objects.find(o => o.name === "Samurai_NPC"), val = n => (sam.variables.find(x => x.name === n) || {}).value;
    if (!(val("MirrorEndNear") < 640 && val("MirrorEndFar") > 640 && val("MirrorEndFar") - val("MirrorEndNear") > 700)) bad.push("the two ends must be on opposite sides of the arena, far apart (" + val("MirrorEndNear") + " and " + val("MirrorEndFar") + ")");
    const json = JSON.stringify(sh.events);
    for (const part of ["Mirror tornado, setup", "Mirror tornado, the teleport", "Mirror tornado, the release frame", "Mirror tornado, the cast is over", "Mirror dash, the strike starts", "Mirror dash: its slash line"]) if (!json.includes(part)) bad.push("missing: " + part);
    const rel = [];
    walk(sh.events, e => { if (JSON.stringify(e.actions || []).includes("PetalTornado") && JSON.stringify(e.conditions || []).includes("MirrorTornado")) rel.push(e); });
    // His tornado and the mirror's are made in separate events (two Create actions in one event leave both picked, and the second speed
    // overwrote the first: his tornado went the wrong way), each along sign(MirrorMirX - MirrorSamX), in opposite directions.
    if (rel.length !== 2) bad.push("expected two release events (his, then the mirror's), found " + rel.length);
    for (const e of rel) { const a = JSON.stringify(e.actions); if ((a.match(/"value":"Create"/g) || []).length !== 1) bad.push("each release event must create exactly one tornado"); if (!a.includes("MirrorMirX") || !a.includes("MirrorSamX")) bad.push("the tornado direction must come from the two ends (MirrorMirX, MirrorSamX)"); }
    if (rel.length === 2) {
      if (!(JSON.stringify(rel[0].actions).includes("Samurai_NPC.PointX") && JSON.stringify(rel[1].actions).includes("Samurai_Mirror.PointX"))) bad.push("the first release must be his tornado, the second the mirror's");
      if (JSON.stringify(rel[0].actions).includes("(-sign") === JSON.stringify(rel[1].actions).includes("(-sign")) bad.push("the two tornadoes must go in opposite directions");
    }
    const mir = sc.objects.find(o => o.name === "Samurai_Mirror");
    for (const a of ["Samurai_Tornado_Cast", "Samurai_Passing_Dash_Attack", "Samurai_Dash_Out_Back"]) if (!mir.animations.some(x => x.name === a)) bad.push("the mirror has no " + a + " animation");
    if (!json.includes("\"MirrorStrike\",\"=\",\"0\"")) bad.push("the mirror cleanup must wait while the mirror is on its dash strike (MirrorStrike)");
    for (const k of ["Numpad1", "Numpad2"]) if (!json.includes("\"\\\"" + k + "\\\"\"")) bad.push("missing debug key " + k);
    return bad;
  }],

  ["Desperation feedback: a deflect that needs the extra window flags the blade glow and the icon pulse; the glow lasts 0.3 s then stops; a normal-window deflect shows nothing", () => {
    const bad = [], { sheets } = load(), cs = sheets.find(s => s.name === "Combat_Shared");
    // The deflect event: a child flags DespUsed and DespPulse only when DeflectTimer is past the base DeflectWindow.
    let flag = null;
    walk(cs.events, e => { if (JSON.stringify(e.actions || []).includes("DespUsed") && JSON.stringify(e.actions).includes("DespPulse")) flag = e; });
    if (!flag) return ["missing the event that flags a deflect made in the extra window"];
    const c = flag.conditions[0];
    if (c.type.value !== "CompareObjectTimer" || c.parameters[2] !== ">" || !/Variable\(DeflectWindow\)$/.test(c.parameters[3])) bad.push("the flag must test DeflectTimer > DeflectWindow (the base window, not the widened one)");
    // The glow script, run against stand-ins.
    const code = script("Combat_Shared", "Desperation glow:");
    const pv = vars({ DespUsed: false, DespPulse: false });
    const player = obj("Player", { extra: { getVariables: () => pv, getPointX: () => 300, getPointY: () => 400, getAnimationName() { return this.anim; }, getAnimationFrame: () => 2, setAnimationName(n) { this.anim = n; }, setAnimationFrame(x) { this.frameSet = x; } } });
    player.anim = "Player_Deflect_1";
    const children = [];
    const savedPixi = global.PIXI; let drawn = 0, cleared = 0;
    global.PIXI = { Graphics: function () { this.clear = () => { cleared++; drawn = 0; }; this.beginFill = () => {}; this.drawCircle = () => { drawn++; }; this.endFill = () => {}; } };
    const scene = { getObjects: n => n === "Player" ? [player] : n === "Invisible_Wall" ? walls : [], getTimeManager: TIME,
      getLayer: () => ({ getRenderer: () => ({ getRendererObject: () => ({ addChild: g => children.push(g) }) }) }) };
    const run = () => scriptFn(code)(scene, {});
    try {
      for (let i = 0; i < 5; i++) run();
      if (children.length || drawn) bad.push("the glow drew without a flag");
      if (player.anim !== "Player_Deflect_1") bad.push("without a flag the player's animation must stay as it is, it is " + player.anim);
      pv.get("DespUsed").v = true; run();
      if (pv.get("DespUsed").v) bad.push("the glow must clear DespUsed once it has started");
      if (!children.length || !drawn) bad.push("the glow did not draw after the flag");
      // The blade itself: the player is switched to the teal twin of its deflect animation, on the same frame.
      if (player.anim !== "Player_Deflect_1_Teal" || player.frameSet !== 2) bad.push("the player must switch to Player_Deflect_1_Teal on the same frame (2), is " + player.anim + " frame " + player.frameSet);
      let frames = 1; while (drawn && frames < 120) { run(); frames++; }
      if (frames < 15 || frames > 25) bad.push("the glow lasted " + frames + " frames at 60 fps, expected about 0.3 s (18)");
      if (player.anim !== "Player_Deflect_1_Teal") bad.push("the twin animation must not be switched again and again");
      { // The other deflect animation too.
        const p2 = obj("Player", { extra: { getVariables: () => pv, getPointX: () => 300, getPointY: () => 400, getAnimationName() { return this.anim; }, getAnimationFrame: () => 1, setAnimationName(n) { this.anim = n; }, setAnimationFrame(x) { this.frameSet = x; } } });
        p2.anim = "Player_Deflect_2"; const s2 = Object.assign({}, scene, { getObjects: n => n === "Player" ? [p2] : [] });
        pv.get("DespUsed").v = true; scriptFn(code)(s2, {});
        if (p2.anim !== "Player_Deflect_2_Teal") bad.push("Player_Deflect_2 must switch to Player_Deflect_2_Teal, is " + p2.anim);
        const p3 = obj("Player", { extra: { getVariables: () => pv, getPointX: () => 300, getPointY: () => 400, getAnimationName() { return this.anim; }, getAnimationFrame: () => 1, setAnimationName(n) { this.anim = n; }, setAnimationFrame(x) { this.frameSet = x; } } });
        p3.anim = "Player_Run"; const s3 = Object.assign({}, scene, { getObjects: n => n === "Player" ? [p3] : [] });
        pv.get("DespUsed").v = true; scriptFn(code)(s3, {});
        if (p3.anim !== "Player_Run") bad.push("only a deflect animation may be swapped, a " + p3.anim + " was changed");
      }
      // The project: the twins exist with the same frames, Blade points and timing, their blade pixels are teal, and the old overlay object is gone.
      const fs2 = require("fs"), path2 = require("path"), root2 = path2.join(__dirname, "..", "..");
      const pj = JSON.parse(fs2.readFileSync(path2.join(root2, "Soul Rush.json"), "utf8")), pl = pj.objects.find(o => o.name === "Player");
      if (pj.objects.some(o => o.name === "Player_Blade_Glow")) bad.push("the old overlay object Player_Blade_Glow should be gone");
      const png = require("../bosses/png.js");
      for (const an of ["Player_Deflect_1", "Player_Deflect_2"]) {
        const o = pl.animations.find(x => x.name === an), tw = pl.animations.find(x => x.name === an + "_Teal");
        if (!tw) { bad.push(an + "_Teal is missing on the Player"); continue; }
        const so = o.directions[0], st2 = tw.directions[0];
        if (so.sprites.length !== st2.sprites.length || so.timeBetweenFrames !== st2.timeBetweenFrames || so.looping !== st2.looping) bad.push(an + "_Teal must have the same frames, timing and looping as " + an);
        st2.sprites.forEach((s, i) => {
          if (JSON.stringify(s.points) !== JSON.stringify(so.sprites[i].points)) bad.push(an + "_Teal frame " + (i + 1) + ": the Blade point must match the original");
          const img = png.decode(path2.join(root2, s.image)), src = png.decode(path2.join(root2, so.sprites[i].image)); let teal = 0, changed = 0;
          for (let k = 0; k < img.w * img.h; k++) { const r = img.data[k * 4], g = img.data[k * 4 + 1], b2 = img.data[k * 4 + 2]; if (img.data[k * 4 + 3] === 255 && g > r + 40 && b2 > r + 30) teal++; if (img.data[k * 4] !== src.data[k * 4] || img.data[k * 4 + 1] !== src.data[k * 4 + 1]) changed++; }
          if (teal < 40) bad.push(an + "_Teal frame " + (i + 1) + " has only " + teal + " teal pixels: the blade is not teal");
          if (changed > 140) bad.push(an + "_Teal frame " + (i + 1) + " changes " + changed + " pixels: only the blade should change");
        });
      }
    } finally { global.PIXI = savedPixi; }
    // The icon pulse is read by the fight UI.
    let ui = ""; walk(cs.events, e => { if (e.type === "BuiltinCommonInstructions::JsCode" && codeOf(e).includes("Fight UI layout.")) ui = codeOf(e); });
    if (!/DespPulse[^]*st\.despPulse = 1/.test(ui)) bad.push("the fight UI must pulse the Desperation icon on DespPulse");
    return bad;
  }],

  ["every object an event names exists in its scene (a scene copied without its boss, or a sheet used in a scene lacking the object, shows up in GDevelop as invalid parameters)", () => {
    const bad = [], fs = require("fs"), path = require("path"), { scenes, sheets } = load();
    const root = path.join(__dirname, "..", "..");
    const proj = JSON.parse(fs.readFileSync(path.join(root, "Soul Rush.json"), "utf8"));
    const globals = new Set([...proj.objects.map(o => o.name), ...(proj.objectsGroups || []).map(g => g.name), ...(proj.variables || []).map(v => v.name)]);
    const EXPR = /\b([A-Z][A-Za-z0-9_]*)\.(?:[A-Za-z]+\()/g;
    // Every layout file, including the arena templates (the shared loader skips them).
    for (const file of fs.readdirSync(path.join(root, "layouts")).filter(n => n.endsWith(".json"))) {
      const raw = JSON.parse(fs.readFileSync(path.join(root, "layouts", file), "utf8"));
      const known = new Set([...globals, ...raw.objects.map(o => o.name), ...(raw.objectsGroups || []).map(g => g.name), ...(raw.variables || []).map(v => v.name)]);
      const linked = []; walk(raw.events, e => { if (e.type === "BuiltinCommonInstructions::Link") linked.push(e.target); });
      const lists = [raw.events].concat(linked.map(t => (sheets.find(x => x.name === t) || { events: [] }).events));
      const missing = new Set();
      const note = n => { if (n && !known.has(n)) missing.add(n); };
      for (const list of lists) walk(list, e => {
        if (e.object) note(e.object);
        const scan = i => { const p0 = i.parameters && i.parameters[0];
          if (typeof p0 === "string" && /^[A-Z][A-Za-z0-9_]*$/.test(p0) && p0 !== "True" && p0 !== "False") note(p0);
          for (const p of i.parameters || []) for (const m of String(p).matchAll(EXPR)) note(m[1]);
          (i.subInstructions || []).forEach(scan); };
        for (const i of (e.conditions || []).concat(e.actions || [])) scan(i);
      });
      if (missing.size) bad.push(file + " uses objects it does not have: " + [...missing].join(", "));
    }
    return bad;
  }],

  ["string literals in events are quoted: AIState = \"Intermission\", not = Intermission (a bare word is an invalid expression, the condition never matches and GDevelop says nothing)", () => {
    const bad = [], fs = require("fs"), path = require("path"), root = path.join(__dirname, "..", "..");
    const files = [];
    for (const d of ["externalEvents", "layouts"]) for (const f of fs.readdirSync(path.join(root, d))) if (f.endsWith(".json")) files.push(path.join(root, d, f));
    const STRING_TYPES = new Set(["StringObjectVariable", "SetStringObjectVariable", "StringVariable", "SetStringVariable"]);
    for (const file of files) {
      const j = JSON.parse(fs.readFileSync(file, "utf8")), found = new Set();
      const visit = i => { const p = i.parameters; if (STRING_TYPES.has(i.type && i.type.value) && p && p.length >= 4 && typeof p[3] === "string" && /^[A-Za-z_][A-Za-z0-9_ ]*$/.test(p[3])) found.add(p[1] + " = " + p[3]); (i.subInstructions || []).forEach(visit); };
      walk(j.events || [], e => { (e.conditions || []).forEach(visit); (e.actions || []).forEach(visit); });
      if (found.size) bad.push(path.basename(file) + " has unquoted string values: " + [...found].slice(0, 6).join(", "));
    }
    return bad;
  }],

  ["Leaf Ranger perch and illusion feel: the perch laser leaves from the bow's green star (his centre column, Y + 72), the bolt's knock-off reels on the branch before a slower fall in the falling pose, and a hit on her in the illusion's kneel bleeds like any stun without a flinch", () => {
    const bad = [], { sheets, scenes } = load(), sh = sheets.find(s => s.name === "Leaf_Ranger_Boss"), sc = scenes.find(s => s.name === "Leaf_Ranger_Fight");
    const v = n => (sc.objects.find(o => o.name === "Leaf_Ranger").variables.find(x => x.name === n) || {}).value;
    let aim = null, fall = null;
    walk(sh.events, e => { const a = JSON.stringify(e.actions || []); if (a.includes('"BeamBX","="') && JSON.stringify(e.conditions || []).includes('"\\"Perch\\""')) aim = e; if (JSON.stringify(e.conditions || []).includes('"\\"PerchFall\\""') && a.includes('"SetY"')) fall = e; });
    // The green star of the release frame (sp_atk frame 9, 288x128, origin 144,64) is centred at about (143, 100): his centre column, 36 px down, 72 at 2x.
    if (!aim) bad.push("no perch aim event"); else {
      const p = n => (aim.actions.find(a => a.parameters[1] === n) || { parameters: [] }).parameters[3];
      if (p("BeamBX") !== "Leaf_Ranger.CenterX()") bad.push("the perch laser must start on his centre column (the green star), not " + p("BeamBX"));
      if (p("BeamBY") !== "Leaf_Ranger.Y() + 72") bad.push("the perch laser must start at Y + 72 (the green star at 2x), not " + p("BeamBY"));
    }
    if (!fall) bad.push("no perch fall event"); else {
      const j = JSON.stringify(fall);
      if (!j.includes("Leaf_Ranger.Variable(StateT) - Leaf_Ranger.Variable(PerchHitHold)")) bad.push("the fall must wait PerchHitHold on the branch before it drops");
      if (!j.includes("Leaf_Ranger.Variable(PerchPop)")) bad.push("the fall should pop up a little first (PerchPop)");
      if (!j.includes("Ranger_jump_down")) bad.push("he should fall in the falling pose (Ranger_jump_down)");
      if (!j.includes("Leaf_Ranger.Variable(PerchHitHold) + Leaf_Ranger.Variable(PerchFallTime)")) bad.push("he lands after the reel and the fall together");
      if (!(v("PerchHitHold") >= 0.2) || !(v("PerchFallTime") >= 1)) bad.push("the reel (" + v("PerchHitHold") + " s) and fall (" + v("PerchFallTime") + " s) were too quick to read: at least 0.2 and 1 s (the user, 2026-12-08: 0.7 was still too fast)");
      if (!/landed = q\.age;[\s\S]{0,300}WillDodgeHit"\)\.setBoolean\(false\)/.test(fs.readFileSync(path.join(__dirname, "..", "ranger", "laser_return.js"), "utf8"))) bad.push("the bolt's knock-down must clear a dodge armed before it (it rolled him out of the kneel: no hit, no blood)");
    }
    const ill = fs.readFileSync(path.join(__dirname, "..", "ranger", "illusion.js"), "utf8");
    const open = (ill.match(/if \(run\.stage === "open"\) \{[\s\S]*?finish\(\);/) || [""])[0];
    if (!open) bad.push("no open stage in illusion.js"); else {
      if (open.includes("Ranger_take_hit") || open.includes("pose(")) bad.push("a hit in the illusion's kneel must not re-pose her (the odd flinch): the kneel plays on like any stun");
      if (!/struck\(\)\)[^\n]*blood\(\)/.test(open)) bad.push("a hit in the illusion's kneel must bleed");
    }
    if (!/const found = function[\s\S]*?blood\(\)[\s\S]*?"Ranger_kneel"/.test(ill)) bad.push("finding her bleeds and drops her into the kneel at once");
    // A script's createObject leaves z at 0, behind every backdrop on the Background layer (z 101 to 1000): the illusion's kneel never showed its blood
    // (found in the engine, 2026-12-08). The Create action sets the layer's default z, so a script-made splash must too.
    for (const file of ["ranger/illusion.js", "bosses/cat.js"]) {
      const src = fs.readFileSync(path.join(__dirname, "..", file), "utf8"), parts = src.split('createObject("BloodSprite")').slice(1);
      if (!parts.length) bad.push(file + " no longer makes blood: update this check");
      parts.forEach((p, i) => { if (!/setZOrder\([^)]*getDefaultZOrder\(\)\)/.test(p.slice(0, 500))) bad.push(file + ": blood splash " + (i + 1) + " must take the Background layer's default z (z 0 hides it behind the forest)"); });
    }
    if (!ill.includes('createObject("BloodSprite")')) bad.push("the illusion's blood should be Combat_Shared's BloodSprite splashes");
    return bad;
  }],

  ["Leaf Ranger rolls more and slides less (the user, 2026-12-08): his escape rolls away RollAwayChance % of the time before a slide is tried, and he dodges a swing every 1 to 3", () => {
    const bad = [], { sheets, scenes } = load(), sh = sheets.find(s => s.name === "Leaf_Ranger_Boss"), sc = scenes.find(s => s.name === "Leaf_Ranger_Fight");
    const v = n => (sc.objects.find(o => o.name === "Leaf_Ranger").variables.find(x => x.name === n) || {}).value;
    if (!(v("RollAwayChance") >= 50)) bad.push("RollAwayChance should be at least 50, got " + v("RollAwayChance"));
    if (!(v("RollAwayDist") > 0)) bad.push("RollAwayDist is missing");
    if (!(v("DodgeCooldown") <= 1.5) || !(v("DodgeEvery") <= 2)) bad.push("the dodge should come more often: DodgeCooldown " + v("DodgeCooldown") + ", DodgeEvery " + v("DodgeEvery"));
    const at = sh.events.findIndex(e => e.comment && e.comment.startsWith("Neutral, player crowding him: escape.")), subs = at >= 0 ? sh.events[at + 1].events : [];
    const roll = subs.findIndex(e => e.type === "BuiltinCommonInstructions::Standard" && JSON.stringify(e).includes("RollAwayChance")), slide = subs.findIndex(e => JSON.stringify(e.actions || []).includes('"\\"Slide\\""'));
    if (roll < 0) bad.push("no roll-away in the escape"); else {
      const s = JSON.stringify(subs[roll]);
      if (!s.includes('"\\"Roll\\""') || !s.includes("Ranger_roll") || !s.includes("RollAwayDist")) bad.push("the roll-away must be the Roll state, with room behind him checked");
      if (!(slide > roll)) bad.push("the roll-away must be tried before the slide");
      if (!subs[roll - 1] || subs[roll - 1].type !== "BuiltinCommonInstructions::Comment") bad.push("the roll-away needs its comment");
    }
    if (!JSON.stringify(sh.events).includes('"DodgeEvery","=","RandomInRange(1, 3)"')) bad.push("DodgeEvery should be re-rolled between 1 and 3");
    return bad;
  }],

  ["Leaf Ranger feedback: the slide-through goes well past the player, exactly 1 snare per slide in both phases, laid beside him on the player's side as the slide ends (even a short slide by a wall lays it), at least 2 s (phase 1) and 1.75 s (phase 2) between his actions, he jumps away in phase 1, and dodges more often", () => {
    const bad = [], { sheets, scenes } = load(), sh = sheets.find(s => s.name === "Leaf_Ranger_Boss"), sc = scenes.find(s => s.name === "Leaf_Ranger_Fight");
    const v = n => (sc.objects.find(o => o.name === "Leaf_Ranger").variables.find(x => x.name === n) || {}).value;
    if (v("TrapCountP1") !== 1 || v("TrapCountP2") !== 1) bad.push("snares per slide must be 1 in both phases (got " + v("TrapCountP1") + " and " + v("TrapCountP2") + ")");
    // Playtest: his combos came too fast to hit him. A second more between actions than before (1 and 0.75 s).
    if (!(v("ActionDelayP1") >= 2) || !(v("ActionDelayP2") >= 1.75)) bad.push("the pause between his actions must be at least 2 s in phase 1 and 1.75 s in phase 2 (got " + v("ActionDelayP1") + " and " + v("ActionDelayP2") + ")");
    // The snare drops as he comes out of the slide (Step 1, which every slide reaches, even a short one by a wall), TrapSide px beside him
    // on the side he turns to face (the player's), never mid-slide: after a slide through the player that put it at their feet.
    let trap = null; walk(sh.events, e => { if (!trap && JSON.stringify(e.actions || []).includes('"Ranger_Trap"') && JSON.stringify(e.conditions || []).includes("TrapsLeft")) trap = e; });
    if (!trap) bad.push("no snare trail event"); else {
      const c = JSON.stringify(trap.conditions), sub = JSON.stringify(trap.events || []);
      if (!c.includes('"Step","=","1"') || !c.includes('"\\"Slide\\""')) bad.push("the snare must drop as the escape slide ends (AIState Slide, Step 1)");
      if (c.includes("TrapGap") || c.includes("LastTrapX")) bad.push("the snare must not drop mid-slide (a slide through the player put it at their feet)");
      if (!JSON.stringify(trap.actions).includes('"TrapsLeft","=","0"')) bad.push("one snare per slide: TrapsLeft goes to 0 when it drops");
      for (const [side, want] of [[">=", "+ Leaf_Ranger.Variable(TrapSide)"], ["<", "- Leaf_Ranger.Variable(TrapSide)"]]) {
        const e = (trap.events || []).find(x => JSON.stringify(x.conditions || []).includes('"Player.Variable(SeenX)","' + side + '","Leaf_Ranger.CenterX()"'));
        if (!e || !JSON.stringify(e.actions).includes("clamp(Leaf_Ranger.CenterX() " + want)) bad.push("with the player " + (side === ">=" ? "right" : "left") + " of him the snare must go TrapSide px to that side");
      }
      if (!sub.includes("ArmedR") || !sub.includes("ArmedL")) bad.push("the snare must face the side it is on (ArmedR / ArmedL)");
      if (!(v("TrapSide") >= 60 && v("TrapSide") <= 160)) bad.push("TrapSide should put the snare just beside him (60 to 160 px), is " + v("TrapSide"));
    }
    if (!(v("SlideThrough") >= 250)) bad.push("SlideThrough is too short: he would still end close to the player");
    if (!(v("DodgeCooldown") <= 2)) bad.push("the dodge cooldown should be 2 s or less");
    const json = JSON.stringify(sh.events);
    if (!json.includes("\"SlideGo\"") || !json.includes("Variable(SlideThrough)")) bad.push("the slide toward the player must set SlideGo from SlideThrough");
    if (json.includes("abs(Leaf_Ranger.CenterX() - Leaf_Ranger.Variable(FromX))\",\">=\",\"Leaf_Ranger.Variable(SlideDist)")) bad.push("the slide must end at SlideGo, not a fixed SlideDist");
    if (!json.includes("TrapCountP1") || !json.includes("TrapCountP2")) bad.push("TrapsLeft must come from the phase (TrapCountP1 / TrapCountP2)");
    if (!json.includes("Phase 1, room behind him") || !json.includes("LeapAwayChance")) bad.push("missing the phase 1 jump away");
    return bad;
  }],

  ["Desperation debug key: left Alt toggles the player's last life with every curse stack and gives his old state back (simulated over several frames), and the gate covers it", () => {
    const bad = [], { sheets } = load(), cs = sheets.find(s => s.name === "Combat_Shared");
    const evs = []; walk(cs.events, e => { if (JSON.stringify(e.conditions || []).includes("LAlt")) evs.push(e); });
    if (evs.length !== 3) return ["left Alt needs three events (snapshot, on, off), found " + evs.length];
    // A tiny interpreter for these events: number-variable conditions, SetNumberObjectVariable "=" actions, the key held down for one frame.
    const P = { Lives: 3, CurseStacks: 1, MaxHealth: 80, Health: 50, BaseMaxHealth: 100, CursePercent: 15, BrandFraction: 0, HpFloorPercent: 10, DbgDesperation: 0, DbgSnap: 0, DbgLives: 0, DbgCurse: 0, DbgMaxHealth: 0, DbgHealth: 0, IsDead: false };
    const ev = ex => new Function("P", "max", "min", "round", "pow", "return (" + ex.replace(/Player\.Variable\((\w+)\)/g, "P.$1") + ");")(P, Math.max, Math.min, Math.round, Math.pow);
    const frame = () => { for (const e of evs) {
      const ok = e.conditions.every(c => c.type.value !== "NumberObjectVariable" || ({ "=": (x, y) => x === y })[c.parameters[2]](P[c.parameters[1]], Number(c.parameters[3])));
      if (ok) for (const a of e.actions) P[a.parameters[1]] = ev(a.parameters[3]); } };
    frame();
    if (P.Lives !== 1 || P.CurseStacks !== 4 || P.DbgDesperation !== 1) bad.push("first press: expected Lives 1, CurseStacks 4, on; got " + JSON.stringify(P));
    if (!(P.MaxHealth < 100 && P.Health === P.MaxHealth)) bad.push("first press: max HP must drop like the curse and HP refill");
    frame();
    if (P.Lives !== 3 || P.CurseStacks !== 1 || P.MaxHealth !== 80 || P.Health !== 50 || P.DbgDesperation !== 0) bad.push("second press: must give the old lives, curse, max HP and HP back; got " + JSON.stringify(P));
    frame();
    if (P.Lives !== 1 || P.DbgDesperation !== 1) bad.push("third press: must turn it on again");
    return bad;
  }],

  ["Leaf Ranger, Samurai petals, mirror and opening feedback (2026-11-13): petals draw back before launching, the mirror glitches in, no extra wait after the bow", () => {
    const bad = [], { scenes, sheets } = load(), sh = sheets.find(s => s.name === "Samurai_Boss"), sc = scenes.find(s => s.name === "Samurai_Fight");
    const val = n => (sc.objects.find(o => o.name === "Samurai_NPC").variables.find(x => x.name === n) || {}).value;
    let pull = null, glitch = null, glitchEnd = null;
    walk(sh.events, e => {
      const c = JSON.stringify(e.conditions || []), a = JSON.stringify(e.actions || []);
      if (c.includes("\"State\",\"=\",\"\\\"glint\\\"\"") && a.includes("PetalPullSpeed") && a.includes("\"SetX\"")) pull = e;
      if (c.includes("\"GlitchOn\",\"=\",\"1\"") && c.includes("\"<\"") && a.includes("ChangeColor") === false) glitch = e;
      if (c.includes("\"GlitchOn\",\"=\",\"1\"") && c.includes("\">=\"") && a.includes("ChangeColor")) glitchEnd = e;
    });
    if (!pull) bad.push("a glinting petal must back away from the player (SetX/SetY by PetalPullSpeed)");
    else if (!JSON.stringify(pull.actions).includes("\"-\"")) bad.push("the petal pull must move it away from the player (subtract along its aim)");
    if (!(val("PetalPullSpeed") > 0)) bad.push("PetalPullSpeed must be positive");
    if (!(val("PetalRadius") > 221)) bad.push("petals must start further from the player than before (PetalRadius > 221, got " + val("PetalRadius") + ")");
    if (!glitch) bad.push("the mirror needs a glitch event while it is young (Glitch timer < MirrorGlitchTime)");
    else if (!JSON.stringify(glitch.actions).includes("SetX") || !JSON.stringify(glitch).includes("ChangeColor")) bad.push("the mirror glitch must move (SetX) and tint (ChangeColor)");
    if (!glitchEnd) bad.push("the glitch must end by undoing its shudder and tint");
    else if (!JSON.stringify(glitchEnd.actions).includes("GlitchTargetX") || !JSON.stringify(glitchEnd.actions).includes("255;255;255")) bad.push("the glitch end must land the mirror on GlitchTargetX and clear the tint");
    if (!(val("MirrorGlitchTime") > 0.2 && val("MirrorGlitchTime") <= 0.8)) bad.push("MirrorGlitchTime should be short (0.2 to 0.8 s)");
    const json = JSON.stringify(sc.events);
    if (json.includes("\"IdleTimer\",\"=\",\"1.6\"")) bad.push("the opening must not add a wait after the bow (IdleTimer 0)");
    if (!json.includes("\"IdleTimer\",\"=\",\"0\"")) bad.push("after the bow, IdleTimer must be 0");
    return bad;
  }],

  ["Samurai feedback round 2: Shift+F2 triples in any phase, petals fly with momentum, the mirror glitch runs its own timer, debug keys are real GDevelop keys", () => {
    const bad = [], { scenes, sheets } = load(), sh = sheets.find(s => s.name === "Samurai_Boss"), sc = scenes.find(s => s.name === "Samurai_Fight");
    const json = JSON.stringify(sh.events), val = n => (sc.objects.find(o => o.name === "Samurai_NPC").variables.find(x => x.name === n) || {}).value;
    if (!json.includes("\"DebugTriple\",\"=\",\"1\"")) bad.push("Shift+F2 must set DebugTriple 1");
    if (!json.includes("\"DebugTriple\",\"=\",\"0\"")) bad.push("the draw must clear DebugTriple after a forced triple");
    if (!json.includes("\"NumberObjectVariable\"},\"parameters\":[\"Samurai_NPC\",\"DebugTriple\",\"=\",\"1\"]")) bad.push("the draw must have an event that triples when DebugTriple is 1");
    if (!json.includes("Variable(Mom)") || !json.includes("PetalAccelTime")) bad.push("petals must build speed after launch (Mom, PetalAccelTime)");
    if (!(val("PetalPullSpeed") > 0 && val("PetalPullSpeed") <= 100)) bad.push("the petal draw-back should be subtle (PetalPullSpeed up to 100, got " + val("PetalPullSpeed") + ")");
    if (!(val("PetalSpeed") > 1000)) bad.push("petals should fly faster than before (PetalSpeed > 1000)");
    if (!sc.objects.find(o => o.name === "Samurai_Petal").variables.some(v => v.name === "Mom")) bad.push("Samurai_Petal needs the Mom variable");
    if (!json.includes("\"GlitchStartX\",\"=\",\"Samurai_NPC.X()\"") || !json.includes("\"GlitchTargetX\",\"=\",\"Samurai_Mirror.X()\"")) bad.push("the mirror must start on the Samurai and remember its spawn point (GlitchStartX, GlitchTargetX)");
    if (!json.includes("MirrorPhaseTime")) bad.push("the mirror must phase to its spawn point over MirrorPhaseTime");
    const valid = require("fs").readFileSync(require("path").join(__dirname, "..", "..", "externalEvents", "combat_shared.json"), "utf8");
    if (valid.includes("NumpadDecimal")) bad.push("NumpadDecimal is not a GDevelop key name: a debug key using it never fires");
    return bad;
  }],

  ["Samurai feedback: mirror close like a shadow and in sync, grab timing and hyperarmor, no chained dodges, a posture break removes the cuts", () => {
    const bad = [], { scenes, sheets } = load(), sc = scenes.find(s => s.name === "Samurai_Fight"), sh = sheets.find(s => s.name === "Samurai_Boss"), json = JSON.stringify(sh.events);
    const v = n => (sc.objects.find(o => o.name === "Samurai_NPC").variables.find(x => x.name === n) || {}).value;
    if (!(v("MirrorBehind") <= 60)) bad.push("the mirror must stand close, like a shadow (MirrorBehind " + v("MirrorBehind") + ")");
    if (v("WaveRipple") !== 0) bad.push("each petal wave must launch together (WaveRipple 0), or one side shoots first");
    if (!(v("GrabCooldownMin") >= 12 && v("GrabCooldownMax") > v("GrabCooldownMin"))) bad.push("the grab cooldown must be a varied 12 s or more");
    if (!json.includes("Grab timing: the cooldown timer is held at zero")) bad.push("the grab timer must be held until the fight has started");
    if (!json.includes("GrabCooldownNow")) bad.push("the grab must use the rolled cooldown (GrabCooldownNow)");
    for (const s of ["GrabTell", "GrabReach", "GrabHold", "GrabWhiff"]) if (!json.includes(s)) bad.push("grab state missing: " + s);
    if (!json.includes("Grab hyperarmor")) bad.push("missing the grab hyperarmor event");
    const dodge = JSON.stringify(sh.events.filter(e => e.type === "BuiltinCommonInstructions::Comment" && e.comment.startsWith("Boss: the player swings nearby")).length);
    let dodgeEv = null; const find = (list, st) => { for (let i = 0; i < list.length; i++) { if (list[i].type === "BuiltinCommonInstructions::Comment" && list[i].comment.startsWith(st)) return list[i + 1]; const r = list[i].events && find(list[i].events, st); if (r) return r; } return null; };
    dodgeEv = find(sh.events, "Boss: the player swings nearby");
    if (!dodgeEv || !JSON.stringify(dodgeEv.conditions).includes("GrabTell")) bad.push("he must not decide to dodge during a grab");
    const pb = find(sh.events, "Samurai: posture broke, so cancel its attack");
    if (!pb || !JSON.stringify(pb.actions).includes("Samurai_Judgement_Cut")) bad.push("a posture break must remove the cuts that are out");
    const fsf = find(sh.events, "Flash step finished");
    if (!fsf || !JSON.stringify(fsf.actions).includes("DodgeTimer")) bad.push("landing from a dash must restart the dodge timer (no chained dodges)");
    if (v("MirrorChance") !== 100) bad.push("phase 3: every skill has the mirror (MirrorChance 100)");
    return bad;
  }],

  ["Leaf Ranger slide: away only if it ends WallMargin clear of the wall, else toward the player, else the leap", () => {
    const bad = [], { sheets, scenes } = load(), sheet = sheets.find(s => s.name === "Leaf_Ranger_Boss"), scene = scenes.find(s => s.name === "Leaf_Ranger_Fight");
    if (!sheet || !scene) return ["Leaf_Ranger_Boss or Leaf_Ranger_Fight not found"];
    let parent = null;
    walk(sheet.events, e => { if (!parent && (e.events || []).some(x => x.type === "BuiltinCommonInstructions::Comment" && x.comment.startsWith("Too close to the wall behind him"))) parent = e.events; });
    if (!parent) return ["missing the slide-toward-the-player event"];
    const at = s => parent.findIndex(x => x.type === "BuiltinCommonInstructions::Comment" && x.comment.startsWith(s));
    const away = parent[at("Room behind him") + 1], toward = parent[at("Too close to the wall") + 1], leap = parent[at("Cornered") + 1];
    if (!(at("Room behind him") < at("Too close to the wall") && at("Too close to the wall") < at("Cornered"))) bad.push("order must be slide away, slide toward, then the leap");
    const slideTo = e => JSON.stringify(e.actions).includes("Ranger_slide_in") && JSON.stringify(e.actions).includes("\\\"Slide\\\"");
    if (!slideTo(away) || !slideTo(toward)) bad.push("both slides must enter the Slide state with the slide-in animation");
    if (!JSON.stringify(away.conditions).includes("WallMargin")) bad.push("slide away must keep WallMargin from the walls");
    if (!JSON.stringify(toward.conditions).includes("WallMargin") || !JSON.stringify(toward.conditions).includes("Neutral")) bad.push("slide toward must keep WallMargin and run only when the slide away did not");
    const dir = e => (e.actions.find(a => a.parameters[1] === "MoveDir") || { parameters: [] }).parameters[3];
    if (dir(away) !== "-Leaf_Ranger.Variable(Facing)") bad.push("slide away must move away from the player");
    if (dir(toward) !== "Leaf_Ranger.Variable(Facing)") bad.push("slide toward must move toward the player");
    if (!leap || !JSON.stringify(leap.conditions).includes("Neutral")) bad.push("the leap fallback must stay, and only when no slide started");
    if (!(scene.objects.find(o => o.name === "Leaf_Ranger").variables || []).some(x => x.name === "WallMargin")) bad.push("Leaf_Ranger has no WallMargin variable");
    return bad;
  }],
  ["Necromancer: every rotation letter starts a spell, JustHitByPlayer is cleared after use, a posture break never cuts into his death, Rekindle or intro, and 0 HP gives a deathblow (life and death holds)", () => {
    const bad = [], { sheets, scenes } = load(), sheet = sheets.find(s => s.name === "Necromancer_Boss"), scene = scenes.find(s => s.name === "Boss_Necromancer");
    if (!sheet || !scene) return ["Necromancer_Boss or Boss_Necromancer not found"];
    const necro = scene.objects.find(o => o.name === "Necromancer"), v = n => (necro.variables.find(x => x.name === n) || {}).value;
    // Each letter's start event: AIState Neutral and Code = "<letter>".
    const started = new Set();
    walk(sheet.events, e => { for (const c of e.conditions || []) if (c.type.value === "StringObjectVariable" && c.parameters[1] === "Code" && /^"[A-Z]"$/.test(c.parameters[3]) && (e.actions || []).some(a => a.parameters[1] === "AIState")) started.add(c.parameters[3][1]); });
    for (const rot of ["RotP1", "RotP2"]) for (const ch of String(v(rot))) if (!started.has(ch)) bad.push(rot + " uses " + ch + ", which starts nothing");
    const json = JSON.stringify(sheet.events);
    if (!json.includes('"JustHitByPlayer","False"')) bad.push("his sheet must clear JustHitByPlayer (Combat_Shared never does, so every hit counted again each frame)");
    let pb = null;
    walk(sheet.events, e => { if (!pb && (e.conditions || []).some(c => c.parameters && c.parameters[1] === "JustPostureBroken" && c.parameters[2] === "True")) pb = e; });
    if (!pb) bad.push("missing the posture-broken reaction");
    else for (const st of ["Dead", "Rekindle", "Intro"]) if (!pb.conditions.some(c => c.type.inverted && c.parameters[1] === "AIState" && c.parameters[3] === '"' + st + '"')) bad.push("a posture break must not interrupt " + st);
    for (const hold of ["DeathHold", "LifeHold"]) if (!json.includes('"' + hold + '","=","1"')) bad.push("missing the " + hold + " (0 HP must lead to a deathblow, not straight to the next phase or death)");
    if (v("MeleeDamagesPosture") !== false) bad.push("sword hits must not add the player's full PostureDamage (MeleeDamagesPosture off); his own SwordPosture does it");
    if (v("Lives") !== 2 || !(v("SwordPosture") > 0) || !(v("BoltPosture") > 0)) bad.push("two lives, and posture from sword hits and returned bolts");
    return bad;
  }],

  ["Necromancer phase colours: phase 1 green-tints the graveyard, the Rekindle (BgMix 1) turns the arena, the spells, fireflies and his outline red (simulated)", () => {
    const bad = [], code = script("Necromancer_Boss", "Phase colours");
    const made = n => ({ name: n, c: "", setColor(c) { this.c = c; } });
    const objs = {}, get = n => objs[n] || (objs[n] = [made(n)]);
    const necro = Object.assign(made("Necromancer"), { vs: vars({ BgMix: 0 }), outline: "", getVariables() { return this.vs; }, setEffectStringParameter(e, p, c) { this.outline = c; } });
    objs.Necromancer = [necro];
    const fly = { s: { tint: 0 } }, scene = { __arena: { flies: [fly] }, getObjects: get };
    const fn = new Function("runtimeScene", "gdjs", code);
    const g = s => s.split(";").map(Number);
    fn(scene, {});
    const sky1 = g(get("Grave_Sky")[0].c), sig1 = g(get("Necro_Sigil")[0].c);
    if (!(sky1[1] > sky1[0] && sig1[1] > sig1[0])) bad.push("phase 1 should lean green (sky " + sky1 + ", sigil " + sig1 + ")");
    necro.vs.get("BgMix").setNumber(1);
    fn(scene, {});
    const sky2 = g(get("Grave_Sky")[0].c), sig2 = g(get("Necro_Pillar")[0].c), out = g(necro.outline);
    if (!(sky2[0] > sky2[1] && sig2[0] > sig2[1] && out[0] > out[1])) bad.push("after the Rekindle the arena, spells and outline should be red (sky " + sky2 + ", pillar " + sig2 + ", outline " + out + ")");
    if (((fly.s.tint >> 16) & 255) <= ((fly.s.tint >> 8) & 255)) bad.push("the fireflies should turn red too");
    return bad;
  }],

  ["Necromancer: the fight UI names him, and his scene links the shared sheets before his own", () => {
    const bad = [], { scenes } = load(), fight = scenes.find(s => s.name === "Boss_Necromancer");
    if (!script("Combat_Shared", "Fight UI layout").includes('Boss_Necromancer: { obj: "Necromancer"')) bad.push("the fight UI's boss list must name him");
    const links = (fight.events || []).filter(e => e.type === "BuiltinCommonInstructions::Link").map(e => e.target);
    if (links.join(",") !== "Player_Movement,Combat_Shared,Necromancer_Boss") bad.push("links should be Player_Movement, Combat_Shared, Necromancer_Boss in that order, not " + links);
    const groups = Object.fromEntries((fight.objectsGroups || []).map(g => [g.name, g.objects.map(o => o.name).join(",")]));
    if (groups.Enemy !== "Necromancer" || groups.EnemyHitbox !== "Necro_Bolt,Necro_Hitbox") bad.push("groups: Enemy = Necromancer, EnemyHitbox = Necro_Bolt, Necro_Hitbox");
    return bad;
  }],

  ["Necromancer hub gate: an open gate leads to Boss_Necromancer, in the hub scene and in tools/hub/hub.js", () => {
    const bad = [], { scenes } = load(), hub = scenes.find(s => s.name === "HUB_Area");
    const gate = (hub.instances || []).find(i => (i.initialVariables || []).some(x => x.name === "Scene" && x.value === "Boss_Necromancer"));
    if (!gate) bad.push("no hub gate leads to Boss_Necromancer");
    else if ((gate.initialVariables.find(x => x.name === "State") || {}).value === "locked") bad.push("his gate must be open");
    if (!require("fs").readFileSync(require("path").join(__dirname, "..", "hub", "hub.js"), "utf8").includes('scene: "Boss_Necromancer"')) bad.push("tools/hub/hub.js must have his gate too, or the next hub build drops it");
    return bad;
  }],

  ["Necromancer trophy: the altar always stands in the hub, his staff (Scene Boss_Necromancer) leans on it once he is beaten", () => {
    const bad = [], { scenes } = load(), hub = scenes.find(s => s.name === "HUB_Area"), inst = n => (hub.instances || []).filter(i => i.name === n);
    if (inst("Hub_Necro_Altar").length !== 1) bad.push("one Hub_Necro_Altar in the hub");
    const staff = inst("Hub_Relic_Staff");
    if (staff.length !== 1 || !(staff[0].initialVariables || []).some(v => v.name === "Scene" && v.value === "Boss_Necromancer")) bad.push("one Hub_Relic_Staff with Scene = Boss_Necromancer");
    if (!script("HUB_Area", "// Relics.").includes('"Hub_Relic_Staff"')) bad.push("the relics event must show and hide Hub_Relic_Staff");
    for (const f of ["necro_altar.png", "relic_staff.png"]) if (!exists("assets/backgrounds/hub/" + f)) bad.push("missing assets/backgrounds/hub/" + f + " (node tools/hub/props.js)");
    return bad;
  }],

  ["blood: a hit rolls one of the BloodSprite's animations; fountains are centred on their origin, sprays fly away from it; a hit from the left flies right, from the right is flipped", () => {
    const bad = [], fs = require("fs"), path = require("path"), root = path.join(__dirname, "..", ".."), png = require("../bosses/png.js");
    const P = JSON.parse(fs.readFileSync(path.join(root, "Soul Rush.json"), "utf8")), blood = P.objects.find(o => o.name === "BloodSprite");
    const names = blood.animations.map(a => a.name), n = names.length;
    if (n < 9) bad.push("BloodSprite should have the nine blood splashes, has " + n);
    names.forEach((nm, k) => { if (nm !== "Blood" + (k + 1)) bad.push("animation " + k + " is " + nm + ", expected Blood" + (k + 1) + " (the roll is an index)"); });
    const fountains = new Set([1, 8]); // Blood1 and Blood8 rise straight up; the others spray to the right (tools/fx/blood.js).
    blood.animations.forEach((a, k) => {
      const d = a.directions[0], o = d.sprites[0].originPoint;
      if (d.looping) bad.push(a.name + " loops: it would never end and never be removed");
      if (d.sprites.length < 4) bad.push(a.name + " has only " + d.sprites.length + " frames");
      if (!d.sprites.every(sp => sp.originPoint.x === o.x && sp.originPoint.y === o.y)) bad.push(a.name + ": the origin moves between frames");
      // Where the blood is, in the frame with the most of it, against the origin.
      let best = null;
      for (const sp of d.sprites) { const im = png.decode(path.join(root, sp.image)); let sum = 0, cnt = 0; for (let i = 0; i < im.w * im.h; i++) if (im.data[i * 4 + 3] > 40) { sum += i % im.w; cnt++; } if (!best || cnt > best.cnt) best = { cnt, mean: sum / Math.max(1, cnt) }; }
      if (fountains.has(k + 1)) { if (Math.abs(best.mean - o.x) > 6) bad.push(a.name + " is a fountain but its blood sits " + (best.mean - o.x).toFixed(0) + " px off the origin"); }
      else if (!(best.mean - o.x > 5)) bad.push(a.name + " should spray to the right of its origin, its blood is only " + (best.mean - o.x).toFixed(0) + " px right of it");
    });
    const cs = load().sheets.find(s => s.name === "Combat_Shared"), made = [];
    walk(cs.events, e => { if (JSON.stringify(e.actions || []).includes("\"BloodSprite\"") && JSON.stringify(e.actions).includes("\"Create\"") && JSON.stringify(e.conditions).includes("Player.CenterX()") && !JSON.stringify(e.conditions).includes("SrcX")) made.push(e); });   // The player's own (the shadow's copies, in tools/brand, use RiposteSrcX and EchoX).
    if (made.length !== 2) return bad.concat("expected two events that make blood (hit from the left, hit from the right), found " + made.length);
    const roll = []; walk(cs.events, e => { for (const a of e.actions || []) if (a.parameters[1] === "BloodRoll" && a.parameters[2] === "=") roll.push(a.parameters[3]); });
    if (roll.length !== 8 || roll.some(r => r !== "RandomInRange(0, " + (n - 1) + ")")) bad.push("the roll (the player's, and the copies for Riposte, the echo, Projectile return, Requiem, Poison stab, Kindred and Soul Rush) must be RandomInRange(0, " + (n - 1) + ") for the " + n + " animations, got " + JSON.stringify(roll));
    for (const [e, flip, side] of [[made[0], "no", "-"], [made[1], "yes", "+"]]) {
      const acts = JSON.stringify(e.actions);
      if (!acts.includes("\"SetIndex\"".slice(1, -1)) || !acts.includes("Player.Variable(BloodRoll)")) bad.push("a blood event doesn't play the rolled animation");
      if (!e.actions.some(a => a.type.value.endsWith("FlipX") && a.parameters[2] === flip)) bad.push("the blood from the " + (flip === "no" ? "left" : "right") + " must " + (flip === "no" ? "not " : "") + "be flipped");
      if (!e.actions[0].parameters[2].includes(" " + side + " ")) bad.push("the blood should start on the enemy's near side (" + side + " of the point)");
    }
    const pl = P.objects.find(o => o.name === "Player"); for (const v of ["BloodRoll", "BloodSize"]) if (!pl.variables.some(x => x.name === v)) bad.push("Player has no " + v);
    return bad;
  }],

  ["death menu: after the death fade the player chooses Try again (reload this fight) or Return to the hub; nothing sends them to the hub on its own, and keys in the first second are ignored", () => {
    const bad = [], code = script("Combat_Shared", "Death menu:");
    const { sheets } = load(), cs = sheets.find(s => s.name === "Combat_Shared");
    walk(cs.events, e => { if (e.type === "BuiltinCommonInstructions::Standard" && JSON.stringify(e.actions || []).includes('"Scene"') && JSON.stringify(e.actions).includes("HUB_Area")) bad.push("an event in Combat_Shared still changes scene to the hub by itself"); });
    const saved = global.PIXI; global.PIXI = { Container: function () { this.children = []; this.addChild = c => this.children.push(c); }, Text: function (s, st) { this.text = s; this.style = st; this.anchor = { set() {} }; } };
    try {
      const run = (setup) => {
        const fade = obj("Player_Death_Fade", { vars: { Alpha: setup.alpha } }); let pressed = new Set(), replaced = null, frames = 0, layerChildren = [];
        const scene = { getName: () => "Cat_Fight", hasLayer: () => true, getObjects: n => n === "Player_Death_Fade" && setup.fade !== false ? [fade] : [],
          getTimeManager: TIME,
          getLayer: () => ({ getCameraX: () => 640, getCameraY: () => 360, getRenderer: () => ({ getRendererObject: () => ({ addChild: c => layerChildren.push(c) }) }) }),
          getGame: () => ({ getGameResolutionWidth: () => 1280, getGameResolutionHeight: () => 720 }) };
        const gd = { evtTools: { input: { wasKeyJustPressed: (s, k) => pressed.has(k) }, runtimeScene: { replaceScene: (s, n) => { replaced = n; } } } };
        const fn = scriptFn(code);
        const frame = (...keys) => { pressed = new Set(keys); fn(scene, gd); pressed = new Set(); frames++; };
        return { frame, run: n => { for (let i = 0; i < n; i++) frame(); }, replaced: () => replaced, scene, layerChildren };
      };
      let a = run({ alpha: 100 }); a.run(600); if (a.replaced() || a.layerChildren.length) bad.push("the menu must wait for the black fade (Alpha 170, the overlay is at full darkness)");
      a = run({ fade: false }); a.run(60); if (a.replaced()) bad.push("with no death fade the menu must do nothing");
      a = run({ alpha: 255 }); a.run(3);
      if (a.layerChildren.length !== 1) bad.push("the menu should be drawn once on the UI layer");
      a.frame("f"); a.run(30); if (a.replaced()) bad.push("a key in the first second chose an option");
      a.run(900); if (a.replaced()) bad.push("the player was sent away without choosing (replaced " + a.replaced() + ")");
      const texts = a.scene.__deathMenu.ui.opts.map(o => o.text).join("|"); if (!/> Try again </.test(texts) || !/Return to the hub/.test(texts)) bad.push("the menu should show Try again (picked) and Return to the hub, shows " + texts);
      a.frame("f"); if (a.replaced() !== "Cat_Fight") bad.push("F on Try again should reload the fight (Cat_Fight), got " + a.replaced());
      a = run({ alpha: 255 }); a.run(90); a.frame("s"); a.frame("f"); if (a.replaced() !== "HUB_Area") bad.push("S then F should return to the hub, got " + a.replaced());
      a = run({ alpha: 255 }); a.run(90); a.frame("Down"); a.frame("Up"); a.frame("Return"); if (a.replaced() !== "Cat_Fight") bad.push("Down then Up then Enter should still be Try again, got " + a.replaced());
    } finally { global.PIXI = saved; }
    return bad;
  }],

  ["tutorial fight: only a deathblow takes the Samurai's life, starting the fight does not wipe damage, and \"The Samurai.\" cannot stick", () => {
    const bad = [], { scenes, sheets } = load(), tl = scenes.find(s => s.name === "Tutorial_Level"), cs = sheets.find(s => s.name === "Combat_Shared");
    // 1. The HP floor: outside a deathblow his HP stops at 1; in one it goes to 0.
    let js = "";
    walk(cs.events, e => { if (e.type === "BuiltinCommonInstructions::JsCode" && codeOf(e).includes("Tutorial HP floor")) js = codeOf(e); });
    if (!js) return ["the tutorial HP floor script is not in Combat_Shared"];
    for (const [name, deathblow, want] of [["Tutorial_Level", false, 1], ["Tutorial_Level", true, -40], ["Samurai_Fight", false, -40]]) {
      const player = obj("Player"), boss = obj("Samurai_NPC");
      player.getVariables().get("IsDeathblow").setBoolean(deathblow); boss.getVariables().get("Lives").setNumber(1); boss.getVariables().get("Health").setNumber(-40);
      boss.getVariables().get("MaxPosture").setNumber(80); boss.getVariables().get("Posture").setNumber(60);
      scriptFn(js)({ getName: () => name, getObjects: n => n === "Player" ? [player] : n === "Samurai_NPC" ? [boss] : [] }, {});
      const got = boss.getVariables().get("Health").getAsNumber();
      const full = boss.getVariables().get("Posture").getAsNumber() >= 80;
      if (full !== (want === 1)) bad.push(name + (deathblow ? " in a deathblow" : "") + ": an emptied HP bar must " + (want === 1 ? "" : "not ") + "fill his posture bar");
      if (got !== want) bad.push(name + (deathblow ? " in a deathblow" : "") + ": HP should be " + want + ", is " + got);
    }
    // 1b. His strike clock hangs on him, so a timed Pistol parry shot can count.
    { const samurai = obj("Samurai_NPC", { extra: { getAnimationFrame: () => 0 } }), v = samurai.getVariables();
      v.get("AIState").setString("Attacking"); v.get("AttackSubState").setNumber(3); v.get("SwingPause").setNumber(0.3);
      scriptFn(script("Tutorial_Samurai_Boss", "o.__strikeClock"))({ getObjects: n => n === "Samurai_NPC" ? [samurai] : [] }, {});
      if (!(samurai.__strikeIn >= 0 && samurai.__strikeIn <= 0.35)) bad.push("the tutorial Samurai mid-swing must report a strike within the parry window, got " + samurai.__strikeIn); }
    // 1c. The mercy prompt goes away with the deathblow orb during a roll.
    { let merc = ""; walk(cs.events, e => { if (e.type === "BuiltinCommonInstructions::JsCode" && codeOf(e).includes("__soulRushMercy = true")) merc = codeOf(e); });
      if (!/const can = [^;]*!flag\(pv, "IsRolling"\)/.test(merc)) bad.push("the mercy prompt must hide while he rolls"); }
    // 2. Step 6 wakes him without restoring HP or posture (step 25 does that), and a hit wakes him early.
    const J = x => JSON.stringify(x || []), top = tl.events.filter(e => e.type === "BuiltinCommonInstructions::Standard");
    const at = n => top.filter(e => J(e.conditions).includes('"TutStep","=","' + n + '"'));
    for (const e of at(6)) if (/"Samurai_NPC","(Health|Posture|MaxPosture)","="/.test(J(e.actions))) bad.push("step 6 must not restore him: it wipes the damage done since the fight began");
    if (!at(6).some(e => J(e.conditions).includes('"Health","<"'))) bad.push("a hit during step 6 must wake him");
    if (!at(25).some(e => J(e.actions).includes('"Samurai_NPC","Health","="'))) bad.push("step 25 must restore him as the fight starts");
    if (!at(4).some(e => J(e.conditions).includes("Samurai_Petal_Gather") && J(e.actions).includes("Samurai_Petal_Gather"))) bad.push("step 4 must put his appear animation back if something replaces it");
    // 3. Step 4 moves on even if the appear animation was cut off.
    if (!at(4).some(e => J(e.conditions).includes("TutTimer") && J(e.actions).includes('"TutStep","=","5"'))) bad.push("step 4 needs a time failsafe");
    return bad;
  }],

  ["tutorial curse lesson: after the 3 hits the player drops to 1 HP and is frozen, two curse pages, F wakes him to strike them down (failsafe after 15 s), he is stopped, a Desperation page, then the fight carries on", () => {
    const bad = [], { scenes } = load(), tl = scenes.find(s => s.name === "Tutorial_Level");
    const top = tl.events.filter(e => e.type === "BuiltinCommonInstructions::Standard");
    const J = x => JSON.stringify(x || []);
    const at = n => top.filter(e => J(e.conditions).includes('"TutStep","=","' + n + '"'));
    const text = e => { const a = (e.actions || []).find(x => x.type.value.includes("SetValue")); return a ? a.parameters[3] : ""; };
    // 1. Step 5 done leads into the lesson, not straight to the fight.
    const done = top.find(e => J(e.conditions).includes("TutHits") && J(e.actions).includes('"TutStep","=","20"'));
    if (!done) bad.push("finishing the 3 hits (step 5) must start the curse lesson (TutStep 20)");
    // 2. Step 20: settle, then 1 HP, locked, idle.
    const s20 = at(20)[0];
    if (!s20) return bad.concat("no event for step 20");
    for (const need of ["IsAttacking", "IsRolling", "IsHurt"]) if (!J(s20.conditions).includes(need)) bad.push("step 20 must wait for the player to finish (" + need + ")");
    if (!J(s20.actions).includes('"Health","=","1"')) bad.push("step 20 must set the player's HP to 1");
    if (!J(s20.actions).includes('"ControlsLocked","True"')) bad.push("step 20 must freeze the player (ControlsLocked True)");
    if (!J(s20.actions).includes("Player_Idle")) bad.push("step 20 must put the player in the idle pose");
    // 3. The chain of pages: each waits for F and at least a second.
    const chain = [[21, 22], [22, 23], [24, 25], [25, 6]];   // (25 is the practice powers page: tools/tutorial/build.js)
    for (const [from, to] of chain) {
      const e = at(from).find(x => J(x.actions).includes('"TutStep","=","' + to + '"'));
      if (!e) { bad.push("step " + from + " must lead to step " + to); continue; }
      if (!J(e.conditions).includes("KeyFromTextJustPressed") || !J(e.conditions).includes('f\\"')) bad.push("step " + from + " must wait for F");
      if (!/CompareObjectTimer[^]*>=[^]*1/.test(J(e.conditions))) bad.push("step " + from + " must ignore F for the first second");
    }
    // 4. The page texts: the curse facts are right, lines fit (30 px font on a 1280 px screen), pages say what to press.
    const t21 = text(at(20)[0]), t22 = text(at(21)[0]), t24 = text(at(23).find(e => J(e.actions).includes('"TutStep","=","24"')));
    if (!/5 lives/.test(t21) || !/less max HP/.test(t21)) bad.push("page 1 must say 5 lives, and that the curse takes max HP");
    if (!/DEATHBLOW/.test(t22) || !/one curse stack/.test(t22)) bad.push("page 2 must say a deathblow lifts ONE curse stack");
    for (const [n, t] of [[1, t21], [2, t22], ["Desperation", t24]]) if (/%|\d\d, \d\d/.test(t)) bad.push("page " + n + " must not show percentages or HP numbers: the player sees the bar");
    if (!/DESPERATION/.test(t24) || !/teal/.test(t24)) bad.push("the Desperation page must explain Desperation and the teal flash");
    if (/0\.0\d|up to \d|seconds| s per/.test(t24)) bad.push("the Desperation page must not give the numbers (how much the window widens, the stack cap): they may change and the player does not need them");
    const P = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "Soul Rush.json"), "utf8")), pl = P.objects.find(o => o.name === "Player"), pv = n => (pl.variables.find(x => x.name === n) || {}).value;
    if (pv("Lives") !== 5) bad.push("the lesson's 5 lives no longer match the Player's variables");
    if (!J(s20.actions).includes('"DeflectDisabled","True"')) bad.push("step 20 must block deflecting while the player is frozen (DeflectDisabled True)");
    { const e24 = at(25).find(x => J(x.actions).includes('"TutStep","=","6"')); if (!e24 || !J(e24.actions).includes('"DeflectDisabled","False"')) bad.push("the lesson must allow deflecting again at the end"); }
    { const pm = load().sheets.find(s => s.name === "Player_Movement"); let ok = false; walk(pm.events, e => { if (J(e.actions).includes("Player_Deflect_") && J(e.actions).includes('"IsDeflecting","True"') && J(e.conditions).includes('"DeflectDisabled","False"')) ok = true; }); if (!ok) bad.push("starting a deflect must need DeflectDisabled false (Player_Movement)"); }
    { const stops = at(23).filter(e => J(e.actions).includes('"AIState","=","\\"Inactive\\""') && J(e.conditions).includes("CurseStacks") && !J(e.conditions).includes("CompareObjectTimer")), plain = stops.find(e => !J(e.conditions).includes("ComboCount"));
      if (!plain) bad.push("no stop event at step 23"); else for (const st of ["Attacking", "PetalCast", "DashTell", "PassingStrike", "GrabHold"]) if (!J(plain.conditions).includes(st)) bad.push("the plain stop must wait while he is " + st + " (stopping him mid swing cut his animation short: the after-the-first-swing event handles Attacking)");
      const forceTwo = at(23).find(e => J(e.conditions).includes('"ComboCount","<","2"') && J(e.actions).includes('"ComboCount","=","2"')), wakeE = at(22).find(e => J(e.actions).includes('"ComboCount","=","2"'));
      if (!wakeE) bad.push("one attack is enough: waking him (step 22) must set his ComboCount to 2, so his first swing is the last of the combo");
      if (!forceTwo) bad.push("during step 23 his combo counter must be kept at 2 (a skill he casts first resets it)");
      if (stops.some(e => J(e.conditions).includes("ComboCount"))) bad.push("a stop event that waits on ComboCount runs after the sheet has started his next swing and cuts that animation: the combo must end by itself (ComboCount 2 + 1)"); }
    { const sj = JSON.parse(require("fs").readFileSync(require("path").join(__dirname, "..", "..", "Soul Rush.json"), "utf8")), pl2 = sj.objects.find(o => o.name === "Player"); const ds = pl2.variables.find(v => v.name === "DesperationStep"); if (ds.value !== 0.02) bad.push("DesperationStep should be 0.02 s per stack (the temporary 1 s test value was reverted), it is " + ds.value); }
    if (!at(23).some(e => J(e.conditions).includes('">=","8"') && J(e.actions).includes('"AIState","=","\\"Inactive\\""'))) bad.push("the strike needs an 8 s timeout that stops him whatever he is doing");
    for (const e of [s20, at(21)[0], ...at(23)]) for (const line of text(e).split(' + NewLine() + ')) if (line.length > 62) bad.push("a prompt line is too long for the screen (" + line.length + "): " + line);
    // 5. The strike: the Samurai is only woken at step 22; he is stopped once the curse stack lands, never mid grab; the failsafe takes the last HP.
    const wake = at(22).find(e => J(e.actions).includes('"AIState","=","\\"AggroReady\\""'));
    if (!wake) bad.push("step 22 (F on page 2) must wake the Samurai");
    const stop = at(23).find(e => J(e.actions).includes('"AIState","=","\\"Inactive\\""'));
    if (!stop) bad.push("step 23 must stop the Samurai after the strike");
    else {
      if (!J(stop.conditions).includes("CurseStacks")) bad.push("the Samurai may only be stopped once the curse stack has landed");
      for (const g of ["GrabHold", "GrabReach"]) if (!J(stop.conditions).includes(g)) bad.push("the Samurai must not be stopped mid grab (" + g + ")");
    }
    const fail = at(23).find(e => J(e.conditions).includes('"CompareObjectTimer"') && J(e.actions).includes('"Health","=","0"'));
    if (!fail) bad.push("step 23 needs a failsafe that takes the last HP when he has not landed a hit");
    else if (!J(fail.conditions).includes('">=","15"')) bad.push("the strike failsafe must wait 15 s");
    // 6. The player gets their controls back at the end, and the old fight text returns.
    const last = at(24).find(e => J(e.actions).includes('"TutStep","=","6"'));
    if (last && !J(last.actions).includes('"ControlsLocked","False"')) bad.push("the lesson must give the controls back");
    if (last && !/He fights back now/.test(text(last))) bad.push("after the lesson the \"He fights back now\" text must come back");
    // 7. A comment above every added event.
    const idx = tl.events.indexOf(s20); if (tl.events[idx - 1].type !== "BuiltinCommonInstructions::Comment") bad.push("the lesson events need a comment above each");
    return bad;
  }],

  ["death menu counts the lost attempt in the saved progress (progress.attempts[scene]), once, without touching the rest of the save", () => {
    const bad = [], code = script("Combat_Shared", "Death menu:"), store = { "SoulRush.progress": JSON.stringify({ awakened: { Samurai_Fight: true }, beaten: {}, attempts: { Cat_Fight: 2 } }) };
    const savedLS = global.localStorage, savedPIXI = global.PIXI;
    global.localStorage = { getItem: k => store[k] === undefined ? null : store[k], setItem: (k, v) => { store[k] = v; } };
    global.PIXI = { Container: function () { this.addChild = () => {}; }, Text: function (s, st) { this.text = s; this.style = st; this.anchor = { set() {} }; } };
    try {
      const fade = obj("Player_Death_Fade", { vars: { Alpha: 255 } });
      const scene = { getName: () => "Cat_Fight", hasLayer: () => true, getObjects: n => n === "Player_Death_Fade" ? [fade] : [], getTimeManager: TIME,
        getLayer: () => ({ getCameraX: () => 640, getCameraY: () => 360, getRenderer: () => ({ getRendererObject: () => ({ addChild() {} }) }) }), getGame: () => ({ getGameResolutionWidth: () => 1280, getGameResolutionHeight: () => 720 }) };
      const fn = scriptFn(code), gd = { evtTools: { input: { wasKeyJustPressed: () => false }, runtimeScene: { replaceScene() {} } } };
      for (let i = 0; i < 120; i++) fn(scene, gd);
      const p = JSON.parse(store["SoulRush.progress"]);
      if (p.attempts.Cat_Fight !== 3) bad.push("the lost attempt should make 3 (was 2), got " + p.attempts.Cat_Fight);
      if (!p.awakened.Samurai_Fight) bad.push("the rest of the save was lost");
    } finally { global.localStorage = savedLS; global.PIXI = savedPIXI; }
    return bad;
  }],

  ["cat tree gate extras (hub): a scratch group per lost attempt that disappears when the progress is wiped, a yarn ball that rolls away when the player runs past it and stays on the floor to the right of the gate, a purr only near the gate and only while it is awake (not closed, not beaten)", () => {
    const bad = [], code = script("HUB_Area", "ball.c.rotation"), savedLS = global.localStorage, savedPIXI = global.PIXI;
    const store = { "SoulRush.progress": JSON.stringify({ awakened: {}, beaten: {}, attempts: { Cat_Fight: 3 } }) };
    global.localStorage = { getItem: k => store[k] === undefined ? null : store[k], setItem: (k, v) => { store[k] = v; } };
    { let copies = 0; walk(load().scenes.find(s => s.name === "HUB_Area").events, e => { if (e.type === "BuiltinCommonInstructions::JsCode" && codeOf(e).includes("ball.c.rotation")) copies++; }); if (copies !== 1) bad.push("the cat tree extras script must be in the hub exactly once (a rebuild left " + copies + ": add its comment prefix to OUR_COMMENT in tools/hub/build.js)"); }
    const made = [];
    function Graphics() { this.moves = 0; this.destroyed = false; made.push(this); for (const m of ["beginFill", "endFill", "drawCircle", "lineStyle", "lineTo"]) this[m] = () => {}; this.moveTo = () => { this.moves++; }; this.destroy = () => { this.destroyed = true; }; }
    function Container() { this.kids = []; this.rotation = 0; this.x = 0; this.y = 0; this.addChild = c => this.kids.push(c); }
    global.PIXI = { Graphics, Container };
    try {
      const gate = obj("Hub_Gate_Cat", { vars: { Shown: "active" } }), player = obj("Player", { extra: { getCenterXInScene() { return this.x; } } }), root = new Container(), sounds = [];
      gate.x = 202; gate.y = 400; gate.getZOrder = () => 1100; gate.getLayer = () => "Background";
      const scene = { getObjects: n => n === "Hub_Gate_Cat" ? [gate] : n === "Player" ? [player] : [], getTimeManager: TIME,
        getLayer: layerOf(root), getGame: () => ({ getSoundManager: () => ({ playSound: (f, loop, vol) => sounds.push({ f, vol }) }) }) };
      const fn = scriptFn(code), run = n => { for (let i = 0; i < n; i++) fn(scene, {}); };
      // Far away: scratches yes, purr no, the ball sits still.
      player.x = 1500; run(200);
      const scratch = () => made.filter(g => !g.destroyed && g.moves >= 6 && g.moves % 6 === 0 && g.moves !== 11 && g.moves > 6)[0];
      const live = made.filter(g => !g.destroyed && g.moves > 0), sc3 = live.find(g => g.moves === 18);
      if (!sc3) bad.push("3 lost attempts should draw 3 groups of 3 claw marks (18 strokes), the graphics have " + live.map(g => g.moves).join(", "));
      if (sounds.length) bad.push("the purr must not play with the player far away");
      const ball = root.kids.find(k => k instanceof Container); if (!ball) return bad.concat("no yarn ball was made");
      const x0 = ball.x, floor = 400 + (121 + 1) * 2 - 13;
      if (Math.abs(ball.y - floor) > 1) bad.push("the ball should rest on the floor (y " + floor + "), is at " + ball.y);
      if (ball.x < 202 + 252 || ball.x > 202 + 520) bad.push("the ball should sit right of the gate, x " + ball.x);
      // More attempts show up after a second.
      store["SoulRush.progress"] = JSON.stringify({ awakened: {}, beaten: {}, attempts: { Cat_Fight: 5 } }); run(90);
      if (!made.some(g => !g.destroyed && g.moves === 30)) bad.push("5 attempts should draw 30 strokes");
      if (made.filter(g => !g.destroyed && g.moves === 18).length) bad.push("the old scratches should have been replaced");
      // Walking past: the ball rolls away in the player's direction.
      player.x = 430; for (let i = 0; i < 40; i++) { player.x += 6; fn(scene, {}); }
      if (!(ball.x > x0 + 20)) bad.push("running past the ball should send it rolling (it moved " + Math.round(ball.x - x0) + " px)");
      if (ball.rotation === 0) bad.push("a rolling ball should turn");
      let path = 0, spin = 0;
      for (let i = 0; i < 60 * 20; i++) { player.x = 1500; const x0b = ball.x, r0b = ball.rotation; fn(scene, {}); path += Math.abs(ball.x - x0b); spin += Math.abs(ball.rotation - r0b) * 13; }
      if (path > 5 && spin < path * 0.9) bad.push("the ball must roll (turn by the distance it moves) when it drifts home too: it moved " + Math.round(path) + " px and turned " + Math.round(spin) + " px worth");
      if (ball.x < 202 + 252 - 1 || ball.x > 202 + 520 + 1) bad.push("the ball left its range: " + ball.x);
      // Purr: near the gate, a few seconds, a placeholder file at a low volume; none once the cat is gone.
      sounds.length = 0; player.x = 330; run(60 * 8);
      if (!sounds.length) bad.push("near the gate with the cat on its perch there should be a purr within 8 s");
      if (sounds.length && sounds[0].vol < 36) bad.push("the purr at the gate should be 15% louder than before (37), it is " + sounds[0].vol);
      for (const s of sounds) { if (!/Sfx\/cat\/purr_/.test(s.f)) bad.push("the purr plays " + s.f); if (!(s.vol > 0 && s.vol <= 40)) bad.push("the purr volume " + s.vol + " should be quiet"); }
      sounds.length = 0; gate.getVariables().get("Shown").setString("completed"); run(60 * 12);
      if (sounds.length) bad.push("the cat has gone from the perch: no purr once the gate is completed");
      for (const closed of ["locked", "ready"]) { sounds.length = 0; gate.getVariables().get("Shown").setString(closed); run(60 * 12); if (sounds.length) bad.push("no purr while the gate is closed (" + closed + "): the purr belongs to the awake portal"); }
      gate.getVariables().get("Shown").setString("active");
      // Start over wipes the attempts: the scratches go.
      store["SoulRush.progress"] = JSON.stringify({ awakened: {}, beaten: {} }); run(90);
      if (made.some(g => !g.destroyed && g.moves >= 18)) bad.push("with no attempts left the scratches should be gone");
    } finally { global.localStorage = savedLS; global.PIXI = savedPIXI; }
    return bad;
  }],

  ["debug key L: permanent Desperation (the window at its maximum and every landed deflect flagged as a Desperation deflect), a toggle that the DEBUG_KEYS gate switches off, and blood judged from the wound, not the middle of the enemy", () => {
    const bad = [], { sheets } = load(), cs = sheets.find(s => s.name === "Combat_Shared"), J = x => JSON.stringify(x || []), fs3 = require("fs"), path3 = require("path"), root3 = path3.join(__dirname, "..", "..");
    let win = null, forced = null, toggle = null, blood = 0;
    walk(cs.events, e => {
      for (const a of e.actions || []) if (a.type.value === "SetNumberObjectVariable" && a.parameters[1] === "DeflectWindowNow") win = a.parameters[3];
      if (J(e.actions).includes("DespUsed") && J(e.conditions).includes("DespForced")) forced = e;
      if (J(e.conditions).includes('\\"l\\"') && J(e.actions).includes("DespForced")) toggle = e;
      if (J(e.actions).includes("BloodSprite") && J(e.actions).includes("FlipX") && !J(e.conditions).includes("RiposteSrcX") && !J(e.conditions).includes("EchoX") && !J(e.conditions).includes("ReturnSrcX") && !J(e.conditions).includes("RequiemSrcX") && !J(e.conditions).includes("StabSrcX") && !J(e.conditions).includes("KindredSrcX") && !J(e.conditions).includes("RushSrcX")) for (const c of e.conditions) if (c.type.value === "BuiltinCommonInstructions::CompareNumbers") blood++;
    });
    if (!win || !/DespForced/.test(win) || !/DesperationMax/.test(win)) bad.push("the window must count the stacks as the maximum when DespForced is on: " + win);
    // The window with the real expression: forced and not forced.
    if (win) { const ev = (x, stacks, f) => new Function("P", "min", "max", "return (" + x.replace(/Player\.Variable\((\w+)\)/g, "P.$1") + ");")({ DeflectWindow: 0.25, DesperationStep: 0.02, DesperationMax: 3, CurseStacks: stacks, DespForced: f }, Math.min, Math.max);
      if (Math.abs(ev(win, 0, 0) - 0.25) > 1e-9) bad.push("with no stacks and no forcing the window must be the base 0.25");
      if (Math.abs(ev(win, 1, 0) - 0.27) > 1e-9) bad.push("one stack must still widen it by one step");
      if (Math.abs(ev(win, 0, 1) - 0.31) > 1e-9) bad.push("forced, the window must be as if every stack: 0.25 + 3 x 0.02, is " + ev(win, 0, 1));
      if (Math.abs(ev(win, 9, 1) - 0.31) > 1e-9) bad.push("the window must never exceed the maximum"); }
    if (!forced || !J(forced.actions).includes("DespPulse")) bad.push("with DespForced on, every landed deflect must set DespUsed and DespPulse");
    else if (J(forced.conditions).includes("CompareObjectTimer")) bad.push("the forced flag must not depend on the deflect timing");
    if (!toggle || !J(toggle.actions).includes("1 - Player.Variable(DespForced)")) bad.push("the L key must toggle DespForced (1 - DespForced)");
    const gate = codeOf(cs.events.find(e => e.type === "BuiltinCommonInstructions::JsCode" && codeOf(e).includes("const DEBUG = /")));
    if (!/\|l(\|m)?(\|p)?(\|o\|b)?(\|x)?(\|c)?(\|g\|y)?(\|u)?\)\$\//.test(gate)) bad.push("the DEBUG_KEYS gate must switch off the L key");
    if (!/\| L +\|/.test(fs3.readFileSync(path3.join(root3, "DEBUG_KEYS.md"), "utf8"))) bad.push("DEBUG_KEYS.md must list the L key");
    const P = JSON.parse(fs3.readFileSync(path3.join(root3, "Soul Rush.json"), "utf8")).objects.find(o => o.name === "Player"); if (!P.variables.some(v => v.name === "DespForced")) bad.push("Player needs DespForced");
    if (blood !== 2) bad.push("expected two blood events (a hit from the left and from the right), found " + blood);
    { // GDevelop flips a sprite about its centre: the blood frames' origin must be the centre, or a flipped splash's base jumps away from the wound.
      const pj = JSON.parse(fs3.readFileSync(path3.join(root3, "Soul Rush.json"), "utf8")), bs = pj.objects.find(o => o.name === "BloodSprite"), png3 = require("../bosses/png.js");
      for (const an of bs.animations) for (const s of an.directions[0].sprites) { const im = png3.decode(path3.join(root3, s.image)); if (s.originPoint.x !== im.w / 2 || !s.centerPoint.automatic) { bad.push(an.name + " " + s.image + ": the origin x " + s.originPoint.x + " must be the image centre " + im.w / 2 + " (a flip moves the base otherwise)"); break; } } }
    return bad;
  }],
  ["Brand and Mercy counts: the hub works BrandCount and MercyCount out from the saved progress (kills, spares, the Cat's three outcomes), BossCount from the gate list, and a wipe resets them", () => {
    const code = script("HUB_Area", "Hub gates."), bad = [], HUB = require("../hub/hub.js");
    const wantN = HUB.gates.filter(g => g.scene && g.state !== "locked").length;
    // Runs the hub for a few frames with a saved progress and returns the three globals.
    const run = (beaten, after, loadout) => {
      const gvars = vars(); gvars.get("JustBeaten").setString("");
      const store = { "SoulRush.progress": JSON.stringify({ awakened: {}, beaten, loadout: loadout || null }) };
      global.localStorage = { setItem: (k, v) => { store[k] = v; }, getItem: k => store[k] };
      const player = obj("Player", { extra: { getAnimationName() { return this.anim; } } }), prompt = obj("Hub_Prompt");
      player.x = 100; player.y = 600;
      const scene = { getName: () => "HUB_Area", __cameraFollow: { x: 100, y: 360 }, getObjects: n => ({ Player: [player], Hub_Prompt: [prompt] })[n] || [],
        getTimeManager: TIME,
        getLayer: () => ({ getCameraX: () => 100, getCameraY: () => 360, getRenderer: () => ({ getRendererObject: () => ({ addChild() {} }) }) }),
        getGame: () => ({ getGameResolutionWidth: () => 1280, getGameResolutionHeight: () => 720, getVariables: () => gvars, getSoundManager: () => ({ playSound() {} }) }) };
      const gd = { evtTools: { input: { wasKeyJustPressed: () => false }, runtimeScene: { replaceScene() {} } } };
      const fn = scriptFn(code);
      for (let i = 0; i < 3; i++) fn(scene, gd);
      if (after) { after(scene, gvars); fn(scene, gd); }
      const n = k => gvars.get(k).getAsNumber();
      const s = k => gvars.get(k).getAsString();
      return { brand: n("BrandCount"), mercy: n("MercyCount"), bosses: n("BossCount"), bonus: n("BonusLives"), owned: s("PowersOwned").split(",").filter(Boolean), slots: [s("LoadoutSlot1"), s("LoadoutSlot2"), s("LoadoutSlot3")], dodge: s("LoadoutDodge"), scene: scene };
    };
    const check = (what, got, brand, mercy) => { if (got.brand !== brand || got.mercy !== mercy || got.bosses !== wantN) bad.push(what + ": got brand " + got.brand + ", mercy " + got.mercy + ", bosses " + got.bosses + "; wanted " + brand + ", " + mercy + ", " + wantN); };
    check("nothing beaten", run({}), 0, 0);
    check("one kill", run({ Samurai_Fight: true }), 1, 0);
    check("one spare (beaten and spared)", run({ Samurai_Fight: true, Samurai_Fight_Spared: true }), 0, 1);
    check("a spared flag without the win counts for nothing", run({ Samurai_Fight_Spared: true }), 0, 0);
    check("two kills and two spares", run({ Samurai_Fight: true, Bladekeeper_Fight: true, Leaf_Ranger_Fight: true, Leaf_Ranger_Fight_Spared: true, Gunslinger: true, Gunslinger_Spared: true }), 2, 2);
    check("the Cat killed", run({ Cat_Fight: true }), 1, 0);
    check("the Cat spared", run({ Cat_Fight: true, Cat_Fight_Spared: true }), 0, 1);
    if (run({ Cat_Fight: true, Cat_Fight_Spared: true }).bonus !== 1) bad.push("sparing the Cat should give 1 bonus life");
    if (run({ Cat_Fight: true }).bonus !== 0 || run({ Cat_Fight: true, Cat_Friend: true }).bonus !== 0 || run({ Samurai_Fight: true, Samurai_Fight_Spared: true }).bonus !== 0) bad.push("only sparing the Cat gives a bonus life");
    check("the Cat petted (the pet ending) counts as neither", run({ Cat_Fight: true, Cat_Friend: true }), 0, 0);
    check("a scene that is not a gate boss (the tutorial) counts for nothing", run({ Tutorial_Level: true }), 0, 0);
    check("start over clears the counts", run({ Samurai_Fight: true, Leaf_Ranger_Fight: true, Leaf_Ranger_Fight_Spared: true }, (s, g) => { /* what the bench's Start over does: the saved progress, the BossesBeaten global and the live progress are all wiped */ const bb = g.get("BossesBeaten"); for (const k of Object.keys(bb.getAllChildren())) bb.removeChild(k); s.__hubGates.progress = { awakened: {}, beaten: {} }; }), 0, 0);
    // Powers (phase 4): what the player owns comes from the saved progress and the counts, and the loadout only ever holds built, owned powers.
    const has = (r, id) => r.owned.indexOf(id) >= 0;
    let r = run({ Samurai_Fight: true });
    if (!has(r, "wraith_dash") || has(r, "flash_step") || !has(r, "shadow_echo") || !has(r, "riposte") || has(r, "roll_deflect")) bad.push("a killed Samurai (1 brand) should give the Wraith dash and tier I's Shadow echo and Riposte (the tree picks one) only: " + r.owned);
    r = run({ Samurai_Fight: true, Samurai_Fight_Spared: true });
    if (!has(r, "flash_step") || has(r, "wraith_dash") || !has(r, "poise") || has(r, "shadow_echo")) bad.push("a spared Samurai (1 mercy) should give the Flash step and Poise only: " + r.owned);
    r = run({ Samurai_Fight: true, Samurai_Fight_Spared: true, Leaf_Ranger_Fight: true, Gunslinger: true, Gunslinger_Spared: true, Samurai_Petal: true });
    for (const id of ["flash_step", "decoy", "poison_stab", "pistol_parry", "petal_step", "shadow_echo", "poise", "respite"]) if (!has(r, id)) bad.push("with a spare, a kill, a spare and the Petal step flag, " + id + " should be owned: " + r.owned);
    for (const id of ["wraith_dash", "blood_pact", "bloom"]) if (has(r, id)) bad.push(id + " should not be owned: " + r.owned);
    r = run({ Gunslinger: true }, null, { slots: ["blood_pact", "poise", ""], dodge: "wraith_dash" });
    if (!has(r, "blood_pact")) bad.push("a killed Gunslinger should give Blood pact");
    if (r.slots.join(",") !== "blood_pact,," || r.dodge !== "roll") bad.push("a built, owned active stays in the loadout, but a passive in a slot and a dodge that is not owned or built are taken out; got slots " + JSON.stringify(r.slots) + " and dodge " + r.dodge);
    const kept = r.scene.__hubGates.progress.loadout;
    if (!kept || kept.dodge !== "roll" || kept.slots.length !== 3) bad.push("the hub should keep a tidy loadout in its progress");
    if (!(wantN >= 5)) bad.push("the gate list has only " + wantN + " bosses; the Fire Knight's sealed gate must not count until it has a scene");
    return bad;
  }],
  ["hub build keeps hand-made animations: every animation hub.js lists as handmade is in the scene, and build.js puts it back", () => {
    const bad = [], HUB = require("../hub/hub.js"), { scenes } = load(), hub = scenes.find(s => s.name === "HUB_Area");
    const build = fs.readFileSync(path.join(__dirname, "..", "hub", "build.js"), "utf8");
    if (!build.includes("HUB.handmade") || !build.includes("Object.entries(handmade)")) bad.push("build.js no longer keeps the hand-made animations");
    for (const [name, anims] of Object.entries(HUB.handmade || {})) {
      const o = hub.objects.find(x => x.name === name);
      if (!o) { bad.push(name + " is listed as handmade but is not in the hub scene"); continue; }
      for (const a of anims) {
        const an = (o.animations || []).find(x => x.name === a);
        if (!an) bad.push(name + " has no " + a + " animation, so a rebuild had already lost it");
        else if (an.directions[0].sprites.length < 2) bad.push(name + "'s " + a + " animation has " + an.directions[0].sprites.length + " frame (the generated one): the hand-made one was overwritten");
      }
    }
    return bad;
  }],

  // ---- Phase 2 of docs/design-brand-mercy.md: the HP budget --------------------------------------------------------------
  // A tiny interpreter for the curse events in Combat_Shared: number and boolean variable conditions, CompareNumbers, Once, the Set...ObjectVariable
  // actions (= + -) and nested events in order. Expressions use Player.Variable(X) (P.X) and the global Variable(X) (G.X), max, min and round.
  ["Brand budget (phase 2): the first frame of a fight takes the earned brands off max HP (BrandBudget / N each, never below the floor), adds the Cat's life, skips the tutorial and runs once", () => {
    const code = script("Combat_Shared", "const EXEMPT"), bad = [];
    const run = (sceneName, g, pInit) => {
      const G = vars(g), pv = vars(Object.assign({ BaseMaxHealth: 100, MaxHealth: 100, Health: 100, Lives: 5, BrandBudget: 60, HpFloorPercent: 10, BrandFraction: 0 }, pInit || {}));
      const player = obj("Player", { extra: { getVariables: () => pv } });
      const scene = { getName: () => sceneName, getObjects: n => n === "Player" ? [player] : [], getGame: () => ({ getVariables: () => G }) };
      const fn = new Function("runtimeScene", code); fn(scene); fn(scene);                                  // twice: the second frame must change nothing
      const n = k => pv.get(k).getAsNumber();
      return { max: n("MaxHealth"), hp: n("Health"), lives: n("Lives"), frac: n("BrandFraction") };
    };
    const want = (what, got, max, lives, frac) => { if (got.max !== max || got.hp !== max || got.lives !== lives || got.frac !== frac) bad.push(what + ": got " + JSON.stringify(got) + ", wanted max/hp " + max + ", lives " + lives + ", fraction " + frac); };
    want("no brands", run("Samurai_Fight", { BrandCount: 0, BossCount: 5, BonusLives: 0 }), 100, 5, 0);
    want("2 of 5 brands", run("Samurai_Fight", { BrandCount: 2, BossCount: 5, BonusLives: 0 }), 76, 5, 0.24);
    want("all 5 brands", run("Samurai_Fight", { BrandCount: 5, BossCount: 5, BonusLives: 0 }), 40, 5, 0.6);
    want("5 of 12 brands (a bigger N costs less per brand)", run("Samurai_Fight", { BrandCount: 5, BossCount: 12, BonusLives: 0 }), 75, 5, 0.25);
    want("the Cat's mercy adds a life", run("Cat_Fight", { BrandCount: 1, BossCount: 5, BonusLives: 1 }), 88, 6, 0.12);
    want("the tutorial is practice: no brands, no bonus life", run("Tutorial_Level", { BrandCount: 5, BossCount: 5, BonusLives: 1 }), 100, 5, 0);
    want("a scene opened with no hub counts is unchanged", run("Samurai_Fight", {}), 100, 5, 0);
    want("a very high fraction stops at the HP floor", run("Samurai_Fight", { BrandCount: 5, BossCount: 5, BonusLives: 0 }, { BrandBudget: 200 }), 10, 5, 2);
    return bad;
  }],

  ["Brand budget in the hub: back from a kill the hub counts the new brand after the budget's first frame, so in HUB_Area it applies again when the counts change (full HP stays full, a hurt player is only cut down, the Cat's life is added once); a fight never applies twice", () => {
    const code = script("Combat_Shared", "const EXEMPT"), bad = [];
    const setup = (sceneName, g) => {
      const G = vars(g), pv = vars({ BaseMaxHealth: 100, MaxHealth: 100, Health: 100, Lives: 5, BrandBudget: 60, HpFloorPercent: 10, BrandFraction: 0, BrandStep: 0 });
      const player = obj("Player", { extra: { getVariables: () => pv } });
      const scene = { getName: () => sceneName, getObjects: n => n === "Player" ? [player] : [], getGame: () => ({ getVariables: () => G }) };
      const fn = new Function("runtimeScene", code);
      return { G, frame: () => fn(scene), n: k => pv.get(k).getAsNumber(), pv };
    };
    const hub = setup("HUB_Area", { BrandCount: 1, BossCount: 5, BonusLives: 0 });
    hub.frame();
    if (hub.n("MaxHealth") !== 88) bad.push("hub, 1 brand of 5: max HP should be 88, is " + hub.n("MaxHealth"));
    hub.G.get("BrandCount").setNumber(2); hub.frame();                       // the hub counts the kill we came back from
    if (hub.n("MaxHealth") !== 76) bad.push("hub, the new brand counted: max HP should drop to 76 at once, is " + hub.n("MaxHealth"));
    if (hub.n("Health") !== 76) bad.push("hub, full HP should stay full at the new max (76), is " + hub.n("Health"));
    if (hub.n("BrandFraction") !== 0.24) bad.push("hub, BrandFraction should follow (0.24), is " + hub.n("BrandFraction"));
    hub.pv.get("Health").setNumber(30); hub.G.get("BrandCount").setNumber(3); hub.frame();
    if (hub.n("MaxHealth") !== 64 || hub.n("Health") !== 30) bad.push("hub, a hurt player keeps their HP (30) under the new max (64): got " + hub.n("Health") + " / " + hub.n("MaxHealth"));
    hub.pv.get("Health").setNumber(100); hub.G.get("BrandCount").setNumber(4); hub.frame();
    if (hub.n("Health") !== 52) bad.push("hub, HP above the new max is cut down to it (52), is " + hub.n("Health"));
    hub.G.get("BonusLives").setNumber(1); hub.frame(); hub.frame();
    if (hub.n("Lives") !== 6) bad.push("hub, the Cat's life should be added once (6 lives), got " + hub.n("Lives"));
    const fight = setup("Samurai_Fight", { BrandCount: 1, BossCount: 5, BonusLives: 0 });
    fight.frame(); fight.pv.get("Health").setNumber(20); fight.G.get("BrandCount").setNumber(3); fight.frame();
    if (fight.n("MaxHealth") !== 88 || fight.n("Health") !== 20) bad.push("a fight must not apply again mid-fight: got " + fight.n("Health") + " / " + fight.n("MaxHealth"));
    return bad;
  }],

  ["Curse events (phase 2): a life lost takes max HP by the new formula and a stack that would breach the HP floor is fatal (the design's table at N = 6); the deathblow clears ONE stack and the brands' loss stays", () => {
    const bad = [], { sheets } = load(), cs = sheets.find(s => s.name === "Combat_Shared");
    const find = pred => { let hit = null; walk(cs.events, e => { if (!hit && e.type === "BuiltinCommonInstructions::Standard" && pred(e)) hit = e; }); return hit; };
    const lifeEvent = find(e => (e.actions || []).some(a => a.type.value === "SetNumberObjectVariable" && a.parameters[0] === "Player" && a.parameters[1] === "Lives" && a.parameters[2] === "-"));
    const removal = find(e => (e.conditions || []).some(c => c.parameters && c.parameters[1] === "DeathblowLanded"));
    if (!lifeEvent || !removal) return ["the life-lost or the curse-removal event is missing"];
    const make = P => {
      const ev = ex => new Function("P", "G", "max", "min", "round", "pow", "return (" + ex.replace(/Player\.Variable\((\w+)\)/g, "P.$1") + ");")(P, {}, Math.max, Math.min, Math.round, Math.pow);
      const holds = c => {
        const p = c.parameters, t = c.type.value;
        if (t === "BuiltinCommonInstructions::Once") return true;
        if (t === "NumberObjectVariable") return ({ "=": (x, y) => x === y, "<=": (x, y) => x <= y, ">": (x, y) => x > y, "<": (x, y) => x < y })[p[2]](P[p[1]], ev(p[3]));
        if (t === "BuiltinCommonInstructions::CompareNumbers") return ({ "<": (x, y) => x < y, ">": (x, y) => x > y })[p[1]](ev(p[0]), ev(p[2]));
        if (t === "BooleanObjectVariable") return !!P[p[1]] === (p[2] === "True");
        return true;
      };
      const run = e => {
        if (e.type !== "BuiltinCommonInstructions::Standard" || !(e.conditions || []).every(holds)) return;
        for (const a of e.actions || []) {
          const p = a.parameters;
          if (a.type.value === "SetNumberObjectVariable") { const v = ev(p[3]); P[p[1]] = p[2] === "=" ? v : p[2] === "+" ? P[p[1]] + v : P[p[1]] - v; }
          if (a.type.value === "SetBooleanObjectVariable") P[p[1]] = p[2] === "True";
        }
        for (const k of e.events || []) run(k);
      };
      return run;
    };
    const project = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "Soul Rush.json"), "utf8")), pvar = n => project.objects.find(o => o.name === "Player").variables.find(x => x.name === n).value;
    const FLOOR = pvar("HpFloorPercent");
    const fresh = (brands, n) => ({ Lives: 5, MaxHealth: 0, Health: 0, BaseMaxHealth: 100, CursePercent: 15, CurseStacks: 0, HpFloorPercent: FLOOR, BrandFraction: Math.round(0.6 * brands / n * 10000) / 10000, PendingRally: 0, MaxRally: 0, Posture: 0, BreachDeath: false, DeathblowLanded: false, IsDead: false, BrandDue: 0 });
    // How many curse stacks a player with this many brands (N = 6) can take before the next one is fatal: the design's table.
    const survivable = brands => {
      const P = fresh(brands, 6); P.MaxHealth = P.Health = Math.round(100 * (1 - P.BrandFraction));
      const run = make(P); let stacks = 0;
      for (let i = 0; i < 6; i++) { P.Health = 0; run(lifeEvent); if (P.BreachDeath || P.Lives <= 0) break; stacks++; }
      return stacks;
    };
    for (const [brands, want] of [[0, 4], [1, 4], [2, 4], [3, 4], [4, 3], [5, 2], [6, 1]]) { const got = survivable(brands); if (got !== want) bad.push(brands + " brands: " + got + " curse stacks survivable, wanted " + want + " (the stacks compound; the floor is set so heavy brands cost lives: the early bad ending)"); }
    if (pvar("CursePercent") !== 15 || pvar("BrandBudget") !== 60) bad.push("the ladder above assumes CursePercent 15 and BrandBudget 60: retune HP_FLOOR in tools/budget/build.js with them");
    // The stacks compound: each takes CursePercent of the max HP left (100, 85, 72, 61, 52), and the brands a fixed share of the base.
    for (const [brands, start, want] of [[3, 70, "60,51,43,37"], [0, 100, "85,72,61,52"]]) {
      const P = fresh(brands, 6); P.MaxHealth = P.Health = start; const run = make(P), seen = [];
      for (let i = 0; i < 4; i++) { P.Health = 0; run(lifeEvent); seen.push(P.MaxHealth); }
      if (seen.join() !== want) bad.push(brands + " brands: 4 stacks should leave " + want + " max HP; got " + seen);
    }
    // One life lost with no brands: 85 max HP, one stack, the life counted, HP refilled; and no breach on the normal death.
    const P0 = fresh(0, 5); P0.MaxHealth = 100; P0.Health = 0; make(P0)(lifeEvent);
    if (P0.MaxHealth !== 85 || P0.CurseStacks !== 1 || P0.Lives !== 4 || P0.Health !== 85 || P0.BreachDeath) bad.push("one life lost with no brands: " + JSON.stringify(P0));
    // The deathblow clears exactly one stack and keeps the brands' loss (2 of 5 brands = -24%).
    const P1 = fresh(2, 5); P1.CurseStacks = 3; P1.MaxHealth = 31; P1.Health = 5; P1.DeathblowLanded = true; make(P1)(removal);
    if (P1.CurseStacks !== 2 || P1.MaxHealth !== 55 || P1.Health !== 55 || P1.DeathblowLanded) bad.push("a deathblow with 3 stacks and 2 brands should leave 2 stacks, max/HP 55 (76 x 0.85 x 0.85); got " + JSON.stringify(P1));
    const P2 = fresh(2, 5); P2.MaxHealth = 76; P2.Health = 10; P2.DeathblowLanded = true; make(P2)(removal);
    if (P2.CurseStacks !== 0 || P2.MaxHealth !== 76 || P2.Health !== 76) bad.push("a deathblow with no stacks must keep the brands' loss (max 76) and refill HP; got " + JSON.stringify(P2));
    return bad;
  }],

  ["Sacrificed HP (phase 2): it comes off at once, never kills, and is not added to the rally pool, so rally cannot win it back", () => {
    const bad = [], { sheets } = load(), cs = sheets.find(s => s.name === "Combat_Shared");
    let ev = null; walk(cs.events, e => { if (!ev && e.type === "BuiltinCommonInstructions::Standard" && JSON.stringify(e.conditions || []).includes("SacrificeHP")) ev = e; });
    if (!ev) return ["the sacrificed HP event is missing"];
    const hurt = (hp, cost) => { const P = { Health: hp, SacrificeHP: cost, SacrificedOwed: 0, PendingRally: 7, MaxRally: 9 };
      const val = ex => new Function("P", "max", "min", "return (" + ex.replace(/Player\.Variable\((\w+)\)/g, "P.$1") + ");")(P, Math.max, Math.min);
      if (!(P.SacrificeHP > 0)) return P;
      for (const a of ev.actions) P[a.parameters[1]] = a.parameters[2] === "+" ? P[a.parameters[1]] + val(a.parameters[3]) : val(a.parameters[3]);
      return P; };
    let P = hurt(60, 25); if (P.Health !== 35 || P.SacrificeHP !== 0) bad.push("sacrificing 25 of 60 should leave 35 and clear the request; got " + JSON.stringify(P));
    if (P.PendingRally !== 7 || P.MaxRally !== 9) bad.push("sacrificed HP touched the rally pool: " + JSON.stringify(P));
    if (P.SacrificedOwed !== 25) bad.push("the 25 paid should be owed (Bloom cannot mend it), got " + P.SacrificedOwed);
    P = hurt(10, 500); if (P.Health !== 1) bad.push("sacrificed HP must never kill (leave 1); got " + P.Health);
    if (P.SacrificedOwed !== 9) bad.push("only what was really taken (9) is owed, got " + P.SacrificedOwed);
    P = hurt(10, 0); if (P.Health !== 10) bad.push("no request, no change; got " + P.Health);
    if (/PendingRally|MaxRally/.test(JSON.stringify(ev.actions))) bad.push("the sacrificed HP event writes the rally pool");
    return bad;
  }],

  // ---- Phase 3 of docs/design-brand-mercy.md: the perfect deflect ---------------------------------------------------------
  ["Perfect deflect (phase 3): a deflect in the first PerfectFraction of the base window adds one to PerfectCount (Combat_Shared and the Gunslinger's bullet deflect); a late deflect, and Desperation's extra window, do not; PerfectForced counts every deflect once", () => {
    const bad = [], { scenes, sheets } = load();
    for (const [where, list] of [["Combat_Shared", sheets.find(s => s.name === "Combat_Shared").events], ["the Gunslinger scene", scenes.find(s => s.name === "Gunslinger").events]]) {
      let kids = null;
      walk(list, e => { if (!kids && (e.events || []).some(k => k.type === "BuiltinCommonInstructions::Comment" && String(k.comment).startsWith("Perfect deflect:"))) kids = e.events.filter(k => k.type === "BuiltinCommonInstructions::Standard" && JSON.stringify(k).includes("PerfectCount")); });
      if (!kids || kids.length !== 2) { bad.push(where + ": the two perfect deflect events are missing"); continue; }
      // The count after a deflect that lands t seconds after the sword was raised (DeflectWindow 0.25, so the perfect window is 0.0825 s).
      const run = (t, forced) => {
        const P = { DeflectWindow: 0.25, PerfectFraction: 0.33, PerfectFractionNow: 0.33, PerfectCount: 0, PerfectForced: forced ? 1 : 0 };
        const ev = ex => new Function("P", "return (" + ex.replace(/Player\.Variable\((\w+)\)/g, "P.$1") + ");")(P);
        for (const k of kids) {
          const ok = k.conditions.every(c => c.type.value === "CompareObjectTimer" ? ({ "<=": (a, b) => a <= b, ">": (a, b) => a > b })[c.parameters[2]](t, ev(c.parameters[3])) : P[c.parameters[1]] === Number(c.parameters[3]));
          if (ok) for (const a of k.actions) P[a.parameters[1]] += ev(a.parameters[3]);
        }
        return P.PerfectCount;
      };
      for (const [t, want] of [[0.02, 1], [0.08, 1], [0.09, 0], [0.2, 0], [0.27, 0]]) if (run(t) !== want) bad.push(where + ": a deflect at " + t + " s gave PerfectCount " + run(t) + ", wanted " + want);
      for (const t of [0.02, 0.2, 0.27]) if (run(t, true) !== 1) bad.push(where + ": with PerfectForced a deflect at " + t + " s gave " + run(t, true) + ", wanted exactly 1");
    }
    return bad;
  }],

  ["Perfect deflect mark (phase 3): a gold PERFECT rises above the player once per perfect deflect and is gone after about 0.7 s", () => {
    const code = script("Combat_Shared", "const LIFE = 0.7"), bad = [], saved = global.PIXI;
    const made = [];
    global.PIXI = Object.assign({}, saved, { Text: function (t) { this.text = t; this.anchor = { set() {} }; this.x = 0; this.y = 0; this.alpha = 1; this.destroyed = false; this.destroy = () => { this.destroyed = true; }; made.push(this); } });
    try {
      const pv = vars({ PerfectCount: 0 }), player = obj("Player", { extra: { getVariables: () => pv, getCenterYInScene() { return this.y; } } });
      const root = { children: [], addChild(c) { this.children.push(c); } };
      const scene = { getObjects: n => n === "Player" ? [player] : [], getElapsedTime: FRAME, getLayer: layerOf(root) };
      const fn = new Function("runtimeScene", code), frame = n => { for (let i = 0; i < (n || 1); i++) fn(scene); };
      frame(3); if (made.length) bad.push("a mark appeared with no perfect deflect");
      pv.get("PerfectCount").setNumber(1); frame(); if (made.length !== 1 || made[0].text !== "PERFECT") bad.push("one perfect deflect should make one PERFECT mark, made " + made.length);
      frame(5); if (made.length !== 1) bad.push("the same deflect made another mark");
      const y0 = made[0].y; frame(10); if (!(made[0].y < y0)) bad.push("the mark should rise");
      frame(60); if (!made[0].destroyed) bad.push("the mark should be gone after about 0.7 s");
      pv.get("PerfectCount").setNumber(2); frame(); if (made.length !== 2) bad.push("a second perfect deflect should make a second mark");
      pv.get("PerfectCount").setNumber(0); frame(2); pv.get("PerfectCount").setNumber(1); frame(); if (made.length !== 3) bad.push("after the count was reset, the next perfect deflect should make a mark");
    } finally { global.PIXI = saved; }
    return bad;
  }],

  ["Perfect deflect debug key P (phase 3): it toggles PerfectForced, and the DEBUG_KEYS gate switches it off", () => {
    const bad = [], { sheets } = load(), cs = sheets.find(s => s.name === "Combat_Shared");
    let key = null; walk(cs.events, e => { if (!key && (e.conditions || []).some(c => c.type.value === "KeyFromTextJustPressed" && c.parameters[1] === "\"p\"")) key = e; });
    if (!key) return ["the P key event is missing"];
    if (!JSON.stringify(key.actions).includes("1 - Player.Variable(PerfectForced)")) bad.push("the P key must toggle PerfectForced (1 - PerfectForced)");
    const code = script("Combat_Shared", "const DEBUG_KEYS");
    const input = { isKeyPressed: () => true, wasKeyJustPressed: () => true, wasKeyReleased: () => true };
    new Function("runtimeScene", "gdjs", code.replace("const DEBUG_KEYS = true;", "const DEBUG_KEYS = false;"))({}, { evtTools: { input } });
    if (input.wasKeyJustPressed(null, "p")) bad.push("with the switch off, P still works");
    if (!input.wasKeyJustPressed(null, "a")) bad.push("with the switch off, a normal key was blocked");
    return bad;
  }],

  ["Debug text switch: DEBUG_TEXT false (the repository) hides the fight readout, the hub counter and the Debug moves line while the debug keys still work; true shows them", () => {
    const bad = [], code = script("Combat_Shared", "const DEBUG_KEYS");
    if (!/const DEBUG_TEXT = false;/.test(code)) bad.push("DEBUG_TEXT should be false (the debug text hidden)");
    const run = (src) => { const g = { evtTools: { input: { isKeyPressed: () => true, wasKeyJustPressed: () => true, wasKeyReleased: () => true } } }; new Function("runtimeScene", "gdjs", src)({}, g); return g; };
    const off = run(code);
    if (off.__soulRushDebugTextOff !== true) bad.push("DEBUG_TEXT false should set gdjs.__soulRushDebugTextOff");
    if (!off.evtTools.input.wasKeyJustPressed(null, "p")) bad.push("DEBUG_TEXT false must not turn the debug keys off");
    if (run(code.replace("const DEBUG_TEXT = false;", "const DEBUG_TEXT = true;")).__soulRushDebugTextOff !== false) bad.push("DEBUG_TEXT true should show the debug text");
    if (run(code.replace("const DEBUG_TEXT = false;", "const DEBUG_TEXT = true;").replace("const DEBUG_KEYS = true;", "const DEBUG_KEYS = false;")).__soulRushDebugTextOff !== true) bad.push("DEBUG_KEYS false should hide the debug text too");
    // The readouts read the flag: the counts script hides Debug_UI and the hub counter, and the Debug moves line is empty.
    const counts = script("Combat_Shared", "// Debug counts (docs");
    if (!/if \(gdjs\.__soulRushDebugGate \|\| gdjs\.__soulRushDebugTextOff\) \{ box\.hide\(true\)/.test(counts)) bad.push("the fight readout (Debug_UI) should hide with the flag");
    if (!/c\.visible = !\(gdjs\.__soulRushDebugGate \|\| gdjs\.__soulRushDebugTextOff\)/.test(counts)) bad.push("the hub counter should hide with the flag");
    const pages = script("Combat_Shared", "const TWO_PAGES");
    if (!/gdjs\.__soulRushDebugGate \|\| gdjs\.__soulRushDebugTextOff \? "" : "Debug moves: page "/.test(pages)) bad.push("the Debug moves line should be empty with the flag");
    return bad;
  }],

  // ---- Phase 5 of docs/design-brand-mercy.md: the first Composure passives (the mercy tree) -----------------------------------
  ["Composure (phase 5): Poise (mercy 1) raises stamina regen, Respite (2) refunds stamina on a perfect deflect, Steady hand (3) widens the perfect window, each only above the HP band and never in the tutorial", () => {
    const code = script("Combat_Shared", "Composure (docs"), bad = [];
    // One fight scene: set the mercy count and the player's state, run the script, read the numbers.
    const setup = (mercy, hp, extra, sceneName) => {
      const G = vars({ MercyCount: mercy }), pv = vars(Object.assign({ Health: hp, MaxHealth: 100, ComposureBand: 0.8, StaminaRegenRate: 20, PoiseBonus: 0.5, PerfectFraction: 0.33, SteadyHandBonus: 0.12,
        PerfectCount: 0, Stamina: 50, MaxStamina: 100, RespiteStamina: 15, IsDead: false, ComposureOn: 0, StaminaRegenNow: 20, PerfectFractionNow: 0.33 }, extra || {}));
      pv.get("IsDead").setBoolean(!!(extra && extra.IsDead));
      const player = obj("Player", { extra: { getVariables: () => pv } });
      const scene = { getName: () => sceneName || "Samurai_Fight", getObjects: n => n === "Player" ? [player] : [], getGame: () => ({ getVariables: () => G }) };
      const fn = new Function("runtimeScene", code);
      return { pv, run: () => fn(scene), n: k => pv.get(k).getAsNumber() };
    };
    const check = (what, s, on, regen, frac) => { s.run(); if (s.n("ComposureOn") !== on || Math.abs(s.n("StaminaRegenNow") - regen) > 1e-9 || Math.abs(s.n("PerfectFractionNow") - frac) > 1e-9) bad.push(what + ": got on " + s.n("ComposureOn") + ", regen " + s.n("StaminaRegenNow") + ", window " + s.n("PerfectFractionNow") + "; wanted " + on + ", " + regen + ", " + frac); };
    check("no mercy", setup(0, 100), 0, 20, 0.33);
    check("mercy 1 at full HP: Poise", setup(1, 100), 1, 30, 0.33);
    check("mercy 1 just above the band (81%)", setup(1, 81), 1, 30, 0.33);
    check("mercy 1 below the band (79%)", setup(1, 79), 0, 20, 0.33);
    check("mercy 2: no Steady hand yet", setup(2, 100), 1, 30, 0.33);
    check("mercy 3: Steady hand", setup(3, 100), 1, 30, 0.45);
    check("mercy 3 below the band: no Steady hand", setup(3, 50), 0, 20, 0.33);
    check("the tutorial is practice", setup(3, 100, null, "Tutorial_Level"), 0, 20, 0.33);
    check("a dead player", setup(3, 100, { IsDead: true }), 0, 20, 0.33);
    // Respite: a NEW perfect deflect refunds stamina (capped), only from mercy 2 and above the band.
    let s = setup(2, 100); s.run(); s.pv.get("PerfectCount").setNumber(1); s.run();
    if (s.n("Stamina") !== 65) bad.push("Respite: a perfect deflect at mercy 2 should refund 15 stamina (50 to 65), got " + s.n("Stamina")); s.run();
    if (s.n("Stamina") !== 65) bad.push("Respite refunded again for the same deflect");
    s = setup(2, 100, { Stamina: 95 }); s.run(); s.pv.get("PerfectCount").setNumber(1); s.run(); if (s.n("Stamina") !== 100) bad.push("Respite must not go over the maximum stamina");
    s = setup(1, 100); s.run(); s.pv.get("PerfectCount").setNumber(1); s.run(); if (s.n("Stamina") !== 50) bad.push("Respite works at mercy 1");
    s = setup(2, 60); s.run(); s.pv.get("PerfectCount").setNumber(1); s.run(); if (s.n("Stamina") !== 50) bad.push("Respite works below the HP band");
    s = setup(2, 100, { DashCharges: 0, DashChargesMax: 2 }); s.run(); s.pv.get("PerfectCount").setNumber(1); s.run(); if (s.n("DashCharges") !== 1) bad.push("Respite should also give a dash charge back (0 to 1), got " + s.n("DashCharges"));
    s = setup(2, 100, { DashCharges: 2, DashChargesMax: 2 }); s.run(); s.pv.get("PerfectCount").setNumber(1); s.run(); if (s.n("DashCharges") !== 2) bad.push("Respite must not go over the maximum dash charges");
    // Poise is wired in: the stamina regen event reads StaminaRegenNow.
    const { sheets } = load(), pm = sheets.find(x => x.name === "Player_Movement"); let regen = 0;
    walk(pm.events, e => { for (const a of e.actions || []) if (a.type.value === "SetNumberObjectVariable" && a.parameters[1] === "Stamina" && a.parameters[2] === "+" && /TimeDelta/.test(a.parameters[3])) { regen++; if (!a.parameters[3].includes("StaminaRegenNow")) bad.push("the stamina regen event does not read StaminaRegenNow: " + a.parameters[3]); } });
    if (regen !== 1) bad.push("expected one stamina regen event, found " + regen);
    return bad;
  }],


  ["Halo (mercy tier VI, 2026-12-08): with 6 spared and Halo taken at the altar, composure holds down to half HP (HaloBand 0.5) instead of the usual band; Kindred or fewer spared keep the usual band; the tree lets F take Halo only at 6 spared, and the hub writes MercyCapstone for the fights", () => {
    const code = script("Combat_Shared", "Composure (docs"), bad = [], T = require("../loadout/tree.js");
    const run = (mercy, cap, hp) => {
      const G = vars(Object.assign({ MercyCount: mercy }, cap === null ? {} : { MercyCapstone: cap })), pv = vars({ Health: hp, MaxHealth: 100, ComposureBand: 0.8, HaloBand: 0.5, StaminaRegenRate: 20, PoiseBonus: 0.5, PerfectFraction: 0.33, SteadyHandBonus: 0.12,
        PerfectCount: 0, Stamina: 50, MaxStamina: 100, RespiteStamina: 15, IsDead: false, ComposureOn: 0, StaminaRegenNow: 20, PerfectFractionNow: 0.33 });
      const player = obj("Player", { extra: { getVariables: () => pv } });
      new Function("runtimeScene", code)({ getName: () => "Samurai_Fight", getObjects: n => n === "Player" ? [player] : [], getGame: () => ({ getVariables: () => G }) });
      return pv.get("ComposureOn").getAsNumber();
    };
    if (run(6, "halo", 60) !== 1) bad.push("Halo at 60% HP: composure should hold");
    if (run(6, "halo", 49) !== 0) bad.push("Halo below half HP: composure should go");
    if (run(6, "kindred", 60) !== 0) bad.push("Kindred keeps the usual band (off at 60%)");
    if (run(5, "halo", 60) !== 0) bad.push("Halo needs 6 spared");
    if (run(6, null, 60) !== 0) bad.push("no capstone global: the usual band");
    if (run(6, "", 90) !== 1) bad.push("the usual band still works without Halo");
    const halo = T.TREE[0].choiceId.indexOf("halo");
    if (halo < 0) bad.push("the Mercy tree has no Halo choice");
    else {
      if (!T.treeCanTake(T.TREE, { col: 0, row: 5, pick: halo }, [6, 0])) bad.push("F should take Halo at 6 spared");
      if (T.treeCanTake(T.TREE, { col: 0, row: 5, pick: halo }, [5, 0])) bad.push("Halo must not be taken below 6 spared");
    }
    const hub = script("HUB_Area", "Hub gates");
    if (!/MercyCapstone"\)\.setString\(mercy >= 6/.test(hub)) bad.push("the hub gates script should write MercyCapstone (only at 6 spared)");
    const { project } = load();
    if (!(project.variables || []).some(v => v.name === "MercyCapstone" && v.type === "string")) bad.push("the global string MercyCapstone is not declared");
    return bad;
  }],

  ["Composure buff (the user, 2026-12-08): in a fight scene the Composure script makes Composure_Icon on the UI layer when composure comes on, shows it after the curse flames (and after Desperation when that shows), the Halo look with Halo taken, hides it when composure goes; not made at all while composure is off; the object and its two images exist", () => {
    const code = script("Combat_Shared", "Composure (docs"), bad = [];
    const G = vars({ MercyCount: 1, MercyCapstone: "" }), pv = vars({ Health: 100, MaxHealth: 100, ComposureBand: 0.8, HaloBand: 0.5, StaminaRegenRate: 20, PoiseBonus: 0.5, PerfectFraction: 0.33, SteadyHandBonus: 0.12,
      PerfectCount: 0, Stamina: 50, MaxStamina: 100, RespiteStamina: 15, IsDead: false });
    const player = obj("Player", { extra: { getVariables: () => pv } });
    const curse = obj("Curse_Icon", { extra: { x: 268, y: 57, w: 31 } }), desp = obj("Desperation_Icon"); desp.hidden = true;
    const objs = { Player: [player], Curse_Icon: [curse], Desperation_Icon: [desp] }; let made = 0;
    const scene = { __fightUI: true, hasLayer: n => n === "UI", getName: () => "Samurai_Fight", getElapsedTime: FRAME, getObjects: n => objs[n] || [], getGame: () => ({ getVariables: () => G }),
      createObject: n => { made++; const o = obj(n); o.getAnimationName = function () { return this.anim; }; objs[n] = [o]; return o; } };
    const fn = new Function("runtimeScene", code), icon = () => objs.Composure_Icon && objs.Composure_Icon[0];
    pv.get("Health").setNumber(50); fn(scene);
    if (made) bad.push("no icon should be made while composure is off");
    pv.get("Health").setNumber(100); for (let i = 0; i < 30; i++) fn(scene);
    if (!icon() || icon().hidden) { bad.push("the icon should show while composure is on"); return bad; }
    if (icon().getLayer() !== "UI") bad.push("the icon should be on the UI layer, is on " + icon().getLayer());
    if (Math.abs(icon().x - (268 + 31 + 5)) > 1 || Math.abs(icon().y - 57) > 1) bad.push("the icon should sit just after the curse flames, at " + icon().x + "," + icon().y);
    desp.hidden = false; for (let i = 0; i < 30; i++) fn(scene);
    if (Math.abs(icon().x - (268 + 31 + 5 + 58)) > 1) bad.push("with Desperation showing the icon should move past it, at " + icon().x);
    if (icon().anim !== "") bad.push("without Halo the plain lotus should show, got " + icon().anim);
    G.get("MercyCount").setNumber(6); G.get("MercyCapstone").setString("halo"); fn(scene);
    if (icon().anim !== "Halo") bad.push("with Halo the Halo look should show, got " + icon().anim);
    pv.get("Health").setNumber(40); fn(scene);
    if (!icon().hidden) bad.push("the icon should hide when composure goes");
    if (made !== 1) bad.push("the icon should be made once, made " + made);
    const { project } = load(), o = project.objects.find(x => x.name === "Composure_Icon");
    if (!o || o.animations.map(a => a.name).join() !== ",Halo") bad.push("the global object Composure_Icon with animations '' and Halo is missing");
    for (const f of ["assets/Bars/composure_icon.png", "assets/Bars/composure_halo_icon.png"]) if (!project.resources.resources.some(r => r.file === f) || !exists(f)) bad.push(f + " is not a project image");
    return bad;
  }],

  ["Hub gates stand in the room: every gate's art is inside the hub's side walls and no two gates overlap (the Necromancer's moved right of the Gunslinger's, into the room added 2026-12-08)", () => {
    const bad = [], { scenes } = load(), hub = scenes.find(x => x.name === "HUB_Area");
    const walls = hub.instances.filter(i => i.name === "Invisible_Wall" && i.height > i.width).map(i => i.x).sort((a, b) => a - b);
    const left = walls[0] + 64, right = walls[walls.length - 1];
    const gates = hub.instances.filter(i => /^Hub_Gate_/.test(i.name)).map(i => ({ n: i.name, x0: i.x, x1: i.x + i.width })).sort((a, b) => a.x0 - b.x0);
    if (gates.length < 7) bad.push("expected 7 gates, found " + gates.length);
    for (const g of gates) if (g.x0 < left || g.x1 > right) bad.push(g.n + " (" + g.x0 + "-" + g.x1 + ") is outside the walls (" + left + "-" + right + ")");
    for (let k = 1; k < gates.length; k++) if (gates[k].x0 < gates[k - 1].x1) bad.push(gates[k - 1].n + " and " + gates[k].n + " overlap");
    const crypt = gates.find(g => g.n === "Hub_Gate_Crypt"), desert = gates.find(g => g.n === "Hub_Gate_Desert");
    if (!crypt || !desert || crypt.x0 < desert.x1) bad.push("the Necromancer's gate should stand right of the Gunslinger's");
    return bad;
  }],

  ["Riposte (phase 5, brand tier I since 2026-12-08, a choice against Shadow echo): a NEW perfect deflect sends the player's shadow (1 or more brands with Riposte taken, never in the tutorial or when dead): it appears on a random side of the boss (never through a wall; no shadow when walls are on both sides), its cut sets RiposteStrike once, it fades and is deleted; the events find the boss, take health (never posture) off a vulnerable enemy and clear the flags", () => {
    const code = script("Combat_Shared", "The Brand tree"), bad = [];
    const setup = (brand, extra, sceneName) => {
      const G = vars({ BrandCount: brand, BrandTier1: (extra && extra.tier) || "riposte" }), pv = vars(Object.assign({ PerfectMeleeCount: 0, RiposteFire: 0, RiposteStrike: 0, RiposteX: 0, RiposteSrcX: 0, IsDead: false }, extra || {}));
      pv.get("IsDead").setBoolean(!!(extra && extra.IsDead));
      const player = obj("Player", { extra: { getVariables: () => pv, getCenterXInScene: () => 300, getScaleX: () => 2.2, getY: () => 500, getZOrder: () => 10, getCenterYInScene: () => 500, getHitBoxes: () => [{ vertices: [[280, 460], [320, 460], [320, 540], [280, 540]] }] } });
      const walls = (extra && extra.walls || []).map(w => ({ getHitBoxes: () => [{ vertices: [[w[0], w[1]], [w[2], w[1]], [w[2], w[3]], [w[0], w[3]]] }] }));
      const made = [];
      const scene = { getName: () => sceneName || "Samurai_Fight", getElapsedTime: FRAME, getGame: () => ({ getVariables: () => G }),
        getObjects: n => n === "Player" ? [player] : n === "Invisible_Wall" ? walls : [],
        createObject: n => { const o = { name: n, op: -1, x: 0, y: 0, flip: null, gone: false, anim: "", setAnimationName(a) { this.anim = a; }, setScale() {}, getWidth: () => 120, setX(v) { this.x = v; }, setY(v) { this.y = v; }, setZOrder() {}, flipX(f) { this.flip = f; }, setOpacity(v) { this.op = v; }, deleteFromScene() { this.gone = true; } }; made.push(o); return o; } };
      const fn = new Function("runtimeScene", code);
      return { pv, made, run: () => fn(scene), n: k => pv.get(k).getAsNumber() };
    };
    const perfect = s => { s.run(); s.pv.get("PerfectMeleeCount").setNumber(s.n("PerfectMeleeCount") + 1); s.run(); };
    let s = setup(2); perfect(s); if (s.n("RiposteFire") !== 1) bad.push("2 brands: a perfect deflect should ask for the shadow");
    s = setup(1); perfect(s); if (s.n("RiposteFire") !== 1) bad.push("1 brand with Riposte taken should fire it");
    s = setup(0); perfect(s); if (s.n("RiposteFire") !== 0) bad.push("0 brands must not fire Riposte");
    s = setup(3, { tier: "shadow_echo" }); perfect(s); if (s.n("RiposteFire") !== 0) bad.push("with Shadow echo taken at tier I, no Riposte");
    s = setup(2, null, "Tutorial_Level"); perfect(s); if (s.n("RiposteFire") !== 0) bad.push("no Riposte in the tutorial");
    s = setup(2, { IsDead: true }); perfect(s); if (s.n("RiposteFire") !== 0) bad.push("no Riposte when dead");
    s = setup(2); s.run(); if (s.n("RiposteFire") !== 0 || s.made.length) bad.push("no deflect, no Riposte");
    // The event found the boss (x 600): with both sides clear, the random pick chooses (0 = left, 0.9 = right); the shadow faces the boss and cuts once.
    const spawn = (s, rnd, bx) => { const old = Math.random; Math.random = () => rnd; try { s.run(); s.pv.get("RiposteX").setNumber(bx); s.pv.get("RiposteFire").setNumber(2); s.run(); } finally { Math.random = old; } };
    s = setup(2); perfect(s); spawn(s, 0, 600);
    const sh = s.made[0];
    if (!sh || sh.name !== "Player_Shadow" || sh.anim !== "Strike") bad.push("the shadow should appear (Player_Shadow, Strike)");
    else {
      if (sh.x !== 600 - 80 - 60) bad.push("the shadow should stand 80 px left of the boss (x " + (600 - 80 - 60) + "), got " + sh.x);
      if (sh.flip !== false) bad.push("a shadow left of the boss faces right (no flip)");
      let strikes = 0;
      for (let f = 0; f < 60 && !sh.gone; f++) { s.run(); const v = s.n("RiposteStrike"); if (v === 1) { strikes++; if (s.n("RiposteSrcX") !== 520) bad.push("the cut should say the shadow stood at x 520, got " + s.n("RiposteSrcX")); } s.pv.get("RiposteStrike").setNumber(0); if (v === 1 && f < 6) bad.push("it cut before its slash frame"); }
      if (strikes !== 1) bad.push("the shadow should cut exactly once, cut " + strikes);
      if (!sh.gone) bad.push("the shadow should be deleted after about half a second");
    }
    s = setup(2); perfect(s); spawn(s, 0.9, 600);
    if (!s.made[0] || s.made[0].x !== 600 + 80 - 60 || s.made[0].flip !== true) bad.push("with the random pick on the right, the shadow stands right of the boss, facing left (flipped)");
    // Walls: a wall left of the boss (between x 500 and 530, in the player's height band) rules the left side out whatever the random number; walls on both sides, no shadow.
    s = setup(2, { walls: [[500, 400, 530, 600]] }); perfect(s); spawn(s, 0, 600);
    if (!s.made[0] || s.made[0].x !== 600 + 80 - 60) bad.push("a wall on the left: the shadow must come from the right, got " + (s.made[0] && s.made[0].x));
    s = setup(2, { walls: [[670, 400, 700, 600]] }); perfect(s); spawn(s, 0.9, 600);
    if (!s.made[0] || s.made[0].x !== 600 - 80 - 60) bad.push("a wall on the right: the shadow must come from the left, got " + (s.made[0] && s.made[0].x));
    s = setup(2, { walls: [[500, 400, 530, 600], [670, 400, 700, 600]] }); perfect(s); spawn(s, 0.3, 600);
    if (s.made.length) bad.push("walls on both sides: no shadow should come");
    s = setup(2, { walls: [[0, 700, 2000, 800]] }); perfect(s); spawn(s, 0, 600);
    if (!s.made.length) bad.push("the floor (a wall below the player's body) must not block the shadow");
    s = setup(2); perfect(s); s.run(); s.pv.get("RiposteX").setNumber(600); s.pv.get("RiposteFire").setNumber(2); s.run(); s.pv.get("IsDead").setBoolean(true); s.run();
    if (!s.made[0].gone || s.n("RiposteStrike") !== 0) bad.push("a dead player's shadow must vanish without cutting");
    // Melee only: the perfect-melee events (Combat_Shared's deflect) are conditioned on EnemyHitbox.IsMelee; the Gunslinger's bullets add none.
    { const { sheets: sh2 } = load(); let meleeEvents = 0, other = 0;
      for (const sheet of sh2) walk(sheet.events, e => { if ((e.actions || []).some(a => a.parameters[1] === "PerfectMeleeCount")) { if (sheet.name === "Combat_Shared" && JSON.stringify(e.conditions).includes('"IsMelee","True"')) meleeEvents++; else other++; } });
      if (meleeEvents !== 2 || other) bad.push("PerfectMeleeCount should be added by two melee-only events in Combat_Shared and nowhere else, found " + meleeEvents + " and " + other); }
    // The events: find the boss, then health only (never posture), and the flags are cleared.
    const { sheets } = load(), cs = sheets.find(x => x.name === "Combat_Shared"); let dmg = null, find = null, clearStrike = null, clearFire = null;
    const fxOf = e => { const j = JSON.stringify(e.events || []); return { sounds: (j.split("Sfx/hits/hit_").length - 1), blood: (j.match(/"BloodSprite"/g) || []).length > 0 }; };
    walk(cs.events, e => { for (const a of e.actions || []) {
      if (a.type.value === "SetNumberObjectVariable" && a.parameters[0] === "Enemy" && a.parameters[1] === "Health" && /RiposteMult/.test(a.parameters[3])) dmg = e;
      if (a.parameters[1] === "RiposteX" && a.parameters[3] === "Enemy.CenterX()") find = e;
      if (a.parameters[1] === "RiposteStrike" && a.parameters[3] === "0") clearStrike = e;
      if (a.parameters[1] === "RiposteFire" && a.parameters[3] === "0") clearFire = e; } });
    if (!dmg) bad.push("the Riposte damage event is missing");
    else {
      if (JSON.stringify(dmg.actions).includes("Posture")) bad.push("Riposte must not touch posture");
      if (!JSON.stringify(dmg.conditions).includes("Invulnerable")) bad.push("Riposte must skip an invulnerable enemy");
      if (!JSON.stringify(dmg.conditions).includes("RiposteStrike")) bad.push("the damage waits for the shadow's cut (RiposteStrike)");
      const fx = fxOf(dmg); if (fx.sounds !== 5 || !fx.blood) bad.push("the shadow's cut needs the player's hit sounds (5) and blood, found " + fx.sounds + " sounds, blood " + fx.blood);
      if (!JSON.stringify(dmg.events).includes("RiposteSrcX") || JSON.stringify(dmg.events).includes("Player.CenterX()")) bad.push("the Riposte blood must fly away from the shadow (RiposteSrcX), not from the player");
    }
    if (!find) bad.push("no event tells the shadow where the boss is"); else if (!JSON.stringify(find.actions).includes('"RiposteFire","=","2"')) bad.push("the find event must set RiposteFire to 2");
    if (!clearStrike || !clearFire) bad.push("the Riposte flags are never cleared");
    return bad;
  }],

  ["Shadow echo (phase 5, brand tier I, unless Riposte was taken there): a swing that hits is replayed one second later by a fainter shadow on the spot where the player stood (his facing and attack kept); its slash sets EchoStrike once; not with 0 brands, in the tutorial or when dead; the event takes health only, from an enemy within reach of the spot", () => {
    const code = script("Combat_Shared", "The Brand tree"), bad = [];
    const setup = (brand, sceneName, tier) => {
      const G = vars(Object.assign({ BrandCount: brand }, tier ? { BrandTier1: tier } : {})), pv = vars({ PerfectMeleeCount: 0, RiposteFire: 0, RiposteStrike: 0, RiposteX: 0, EchoStrike: 0, EchoX: 0, IsDead: false, HasHitThisSwing: false });
      const me = { anim: "Player_Attack_Two", flip: false };
      const player = obj("Player", { extra: { getVariables: () => pv, getCenterXInScene: () => me.cx || 300, getScaleX: () => 2.2, getX: () => me.px || 240, getY: () => 500, getZOrder: () => 10, getCenterYInScene: () => 500, getAnimationName: () => me.anim, isFlippedX: () => me.flip, getHitBoxes: () => [] } });
      const made = [];
      const scene = { getName: () => sceneName || "Samurai_Fight", getElapsedTime: FRAME, getGame: () => ({ getVariables: () => G }), getObjects: n => n === "Player" ? [player] : [],
        createObject: n => { const o = { name: n, op: -1, x: 0, y: 0, flip: null, gone: false, anim: "", setAnimationName(a) { this.anim = a; }, setScale() {}, getWidth: () => 120, setX(v) { this.x = v; }, setY(v) { this.y = v; }, setZOrder() {}, flipX(f) { this.flip = f; }, setOpacity(v) { this.op = v; }, deleteFromScene() { this.gone = true; } }; made.push(o); return o; } };
      const fn = new Function("runtimeScene", code);
      return { pv, me, made, run: () => fn(scene), n: k => pv.get(k).getAsNumber(), hit: () => { pv.get("HasHitThisSwing").setBoolean(true); fn(scene); pv.get("HasHitThisSwing").setBoolean(false); fn(scene); } };
    };
    const frames = (s, n) => { let strikes = 0; for (let f = 0; f < n; f++) { s.run(); if (s.n("EchoStrike") === 1) { strikes++; s.pv.get("EchoStrike").setNumber(0); } } return strikes; };
    let s = setup(1); s.run(); s.hit();
    if (frames(s, 50)) bad.push("the echo came before its second");
    if (s.made.length) bad.push("the echo appeared early");
    let st = frames(s, 20);
    if (s.made.length !== 1) bad.push("one second after the hit one echo should appear, found " + s.made.length);
    else {
      const o = s.made[0];
      if (o.anim !== "Strike" || o.x !== 240 || o.y !== 500 || o.flip !== false) bad.push("the echo should stand where the player stood and swing his heavy attack, got " + JSON.stringify([o.anim, o.x, o.y, o.flip]));
      st += frames(s, 60);
      if (st !== 1) bad.push("an echo should cut exactly once, cut " + st);
      if (!o.gone) bad.push("an echo should be deleted after about half a second");
    }
    s = setup(1); s.me.anim = "Player_Attack_One"; s.me.flip = true; s.run(); s.hit(); frames(s, 75);
    if (!s.made[0] || s.made[0].anim !== "Strike1" || s.made[0].flip !== true) bad.push("a light attack facing left should echo as Strike1, flipped");
    s = setup(0); s.run(); s.hit(); frames(s, 100); if (s.made.length) bad.push("no echo without a brand");
    s = setup(1, "Tutorial_Level"); s.run(); s.hit(); frames(s, 100); if (s.made.length) bad.push("no echo in the tutorial");
    s = setup(3, null, "riposte"); s.run(); s.hit(); frames(s, 100); if (s.made.length) bad.push("no echo with Riposte taken at tier I");
    s = setup(1, null, "shadow_echo"); s.run(); s.hit(); frames(s, 100); if (s.made.length !== 1) bad.push("Shadow echo taken at tier I echoes");
    s = setup(1); s.run(); s.hit(); s.pv.get("IsDead").setBoolean(true); frames(s, 100); if (s.made.length) bad.push("a dead player's pending echo must vanish");
    s = setup(1); s.run(); for (let i = 0; i < 8; i++) s.hit(); frames(s, 75); if (s.made.length !== 4) bad.push("at most 4 echoes wait at once, found " + s.made.length);
    s = setup(1); s.run(); s.pv.get("HasHitThisSwing").setBoolean(true); for (let i = 0; i < 5; i++) s.run(); frames(s, 75); if (s.made.length !== 1) bad.push("one swing is one echo however long the flag stays on, found " + s.made.length);
    // The event: health only, within reach, vulnerable, and cleared.
    const { sheets } = load(), cs = sheets.find(x => x.name === "Combat_Shared"); let dmg = null, clear = null;
    const fxOf = e => { const j = JSON.stringify(e.events || []); return { sounds: (j.split("Sfx/hits/hit_").length - 1), blood: j.includes("\"BloodSprite\"") }; };
    walk(cs.events, e => { for (const a of e.actions || []) {
      if (a.type.value === "SetNumberObjectVariable" && a.parameters[0] === "Enemy" && a.parameters[1] === "Health" && /EchoMult/.test(a.parameters[3])) dmg = e;
      if (a.parameters[1] === "EchoStrike" && a.parameters[3] === "0") clear = e; } });
    if (!dmg) bad.push("the echo damage event is missing");
    else {
      const c = JSON.stringify(dmg.conditions);
      if (JSON.stringify(dmg.actions).includes("Posture")) bad.push("an echo must not touch posture");
      if (!c.includes("Invulnerable") || !c.includes("EchoReach") || !c.includes("EchoStrike")) bad.push("the echo damage waits for EchoStrike, needs the boss within EchoReach and skips an invulnerable one");
    }
    if (dmg) { const fx = fxOf(dmg); if (fx.sounds !== 5 || !fx.blood) bad.push("the echo's cut needs the player's hit sounds (5) and blood"); if (!JSON.stringify(dmg.events).includes("EchoX") || JSON.stringify(dmg.events).includes("Player.CenterX()")) bad.push("the echo blood must fly away from the echo (EchoX)"); }
    if (!clear) bad.push("EchoStrike is never cleared");
    return bad;
  }],

  ["Projectile return (phase 5, brand 4): a deflected arrow or thrown blade near the player (gone or HasHit on the frame DeflectBlocked turns true, HP not falling) sends a bolt that flies to the boss and sets ReturnStrike once on arrival; a hit, a far projectile, fewer than 4 brands, the tutorial or a dead player send none; the event takes health only", () => {
    const code = script("Combat_Shared", "The Brand tree"), bad = [];
    const setup = (brand, sceneName) => {
      const G = vars({ BrandCount: brand }), pv = vars({ PerfectMeleeCount: 0, RiposteFire: 0, RiposteStrike: 0, EchoStrike: 0, ReturnStrike: 0, ReturnSrcX: 0, BossX: 900, BossY: 500, Health: 100, DeflectBlocked: false, IsDead: false, HasHitThisSwing: false });
      const player = obj("Player", { extra: { getVariables: () => pv, getCenterXInScene: () => 300, getCenterYInScene: () => 500, getScaleX: () => 2.2, getX: () => 240, getY: () => 500, getZOrder: () => 10, getHitBoxes: () => [] } });
      const lists = { Ranger_Arrow: [], Bladekeeper_Blade: [] }, made = [];
      const scene = { getName: () => sceneName || "Leaf_Ranger_Fight", getElapsedTime: FRAME, getGame: () => ({ getVariables: () => G }), getObjects: n => n === "Player" ? [player] : (lists[n] || []),
        createObject: n => { const o = { name: n, x: 0, y: 0, ang: 0, gone: false, setZOrder() {}, getWidth: () => 48, getHeight: () => 16, setPosition(x, y) { this.x = x; this.y = y; }, setAngle(a) { this.ang = a; }, deleteFromScene() { this.gone = true; } }; made.push(o); return o; } };
      const proj = (name, x, y) => { const hv = vars({ HasHit: false }); const o = { x, y, getVariables: () => hv, getCenterXInScene: () => o.x, getCenterYInScene: () => o.y }; lists[name].push(o); return o; };
      const fn = new Function("runtimeScene", code);
      return { pv, made, lists, proj, run: () => fn(scene), n: k => pv.get(k).getAsNumber() };
    };
    const fly = (s, frames) => { let strikes = 0, src = null; for (let f = 0; f < frames; f++) { s.run(); if (s.n("ReturnStrike") === 1) { strikes++; src = s.n("ReturnSrcX"); s.pv.get("ReturnStrike").setNumber(0); } } return { strikes, src }; };
    const deflect = (s, a) => { s.pv.get("DeflectBlocked").setBoolean(true); a.getVariables().get("HasHit").setBoolean(true); s.run(); };
    // A deflected arrow (HasHit on the frame of the deflect): one bolt, flying at the boss, one strike.
    let s = setup(4), a = s.proj("Ranger_Arrow", 360, 500); s.run(); a.x = 330; s.run(); deflect(s, a);
    if (s.made.length !== 1 || s.made[0].name !== "Player_Return_Shot") bad.push("a deflected arrow should send one bolt, found " + s.made.length);
    else { const r = fly(s, 90); if (r.strikes !== 1) bad.push("the bolt should arrive and strike exactly once, struck " + r.strikes); else if (r.src < 800) bad.push("the bolt should be near the boss when it strikes, was at x " + r.src); if (!s.made[0].gone) bad.push("the bolt must be deleted on arrival"); }
    // The flight is aimed: it flies right, toward the boss at x 900, turned that way.
    s = setup(4); a = s.proj("Ranger_Arrow", 330, 500); s.run(); deflect(s, a); fly(s, 10);
    if (s.made[0] && (Math.abs(s.made[0].ang) > 1 || s.made[0].x < 340)) bad.push("the bolt should fly right, toward the boss at x 900, got x " + s.made[0].x + " angle " + s.made[0].ang);
    // The blade is deleted by its own events on that frame: still a bolt.
    s = setup(4); a = s.proj("Bladekeeper_Blade", 340, 500); s.run(); s.pv.get("DeflectBlocked").setBoolean(true); s.lists.Bladekeeper_Blade.length = 0; s.run();
    if (s.made.length !== 1) bad.push("a deflected blade that vanished on the deflect frame should still send a bolt, found " + s.made.length);
    // Not deflects.
    s = setup(4); a = s.proj("Ranger_Arrow", 340, 500); s.run(); a.getVariables().get("HasHit").setBoolean(true); s.pv.get("Health").setNumber(90); s.run(); if (s.made.length) bad.push("an arrow that hit the player (no deflect) must not be returned");
    s = setup(4); a = s.proj("Ranger_Arrow", 340, 500); s.run(); s.pv.get("Health").setNumber(90); deflect(s, a); if (s.made.length) bad.push("a frame where the player lost HP is not a deflect");
    s = setup(4); a = s.proj("Ranger_Arrow", 900, 500); s.run(); deflect(s, a); if (s.made.length) bad.push("an arrow far from the player was not the one deflected");
    s = setup(3); a = s.proj("Ranger_Arrow", 340, 500); s.run(); deflect(s, a); if (s.made.length) bad.push("no Projectile return under 4 brands");
    s = setup(4, "Tutorial_Level"); a = s.proj("Ranger_Arrow", 340, 500); s.run(); deflect(s, a); if (s.made.length) bad.push("no Projectile return in the tutorial");
    s = setup(4); a = s.proj("Ranger_Arrow", 340, 500); s.run(); deflect(s, a); s.pv.get("IsDead").setBoolean(true); fly(s, 90); if (!s.made[0].gone || s.n("ReturnStrike") !== 0) bad.push("a dead player's bolt must vanish without striking");
    // The events.
    const { sheets } = load(), cs = sheets.find(x => x.name === "Combat_Shared"); let dmg = null, boss = null, clear = null;
    walk(cs.events, e => { for (const a of e.actions || []) {
      if (a.type.value === "SetNumberObjectVariable" && a.parameters[0] === "Enemy" && a.parameters[1] === "Health" && /ReturnMult/.test(a.parameters[3])) dmg = e;
      if (a.parameters[1] === "BossX" && a.parameters[3] === "Enemy.PointX(\"BloodPoint\")") boss = e;
      if (a.parameters[1] === "ReturnStrike" && a.parameters[3] === "0") clear = e; } });
    if (!dmg) bad.push("the return damage event is missing");
    else {
      const c = JSON.stringify(dmg.conditions), j = JSON.stringify(dmg.events || []);
      if (JSON.stringify(dmg.actions).includes("Posture")) bad.push("a returned projectile must not touch posture");
      if (!c.includes("Invulnerable") || !c.includes("ReturnStrike")) bad.push("the return damage waits for ReturnStrike and skips an invulnerable enemy");
      if ((j.split("Sfx/hits/hit_").length - 1) !== 5 || !j.includes("BloodSprite") || !j.includes("ReturnSrcX")) bad.push("the return hit needs the player's hit sounds and blood, from where the bolt was (ReturnSrcX)");
    }
    if (!boss || !JSON.stringify(boss.actions).includes("PointY(\\\"BloodPoint")) bad.push("the boss position (where the bolts fly) must be his BloodPoint, not the frame centre, which sits above his head");
    if (!clear) bad.push("ReturnStrike is never cleared");
    return bad;
  }],

  ["Roll deflect (phase 5, brand tier II since 2026-12-08, was 5): RollDeflectOn from 2 brands (not in the tutorial); the sword can block the Samurai's grab only in the perfect window (it whiffs and costs the boss posture); a dodge gets no bonus (no posture, no perfect count, nothing in the boss kit)", () => {
    const bad = [], code = script("Combat_Shared", "The Brand tree");
    const flag = (brand, sceneName) => { const G = vars({ BrandCount: brand }), pv = vars({ PerfectMeleeCount: 0, RiposteFire: 0, RiposteStrike: 0, EchoStrike: 0, ReturnStrike: 0, RollDeflectOn: 0, Health: 100, IsDead: false, HasHitThisSwing: false, DeflectBlocked: false, BossX: 0, BossY: 0 });
      const player = obj("Player", { extra: { getVariables: () => pv, getCenterXInScene: () => 300, getCenterYInScene: () => 500, getScaleX: () => 2.2, getX: () => 240, getY: () => 500, getZOrder: () => 10, getHitBoxes: () => [] } });
      new Function("runtimeScene", code)({ getName: () => sceneName || "Samurai_Fight", getElapsedTime: FRAME, getGame: () => ({ getVariables: () => G }), getObjects: n => n === "Player" ? [player] : [], createObject: () => null });
      return pv.get("RollDeflectOn").getAsNumber(); };
    if (flag(2) !== 1 || flag(1) !== 0 || flag(2, "Tutorial_Level") !== 0) bad.push("RollDeflectOn should be 1 from 2 brands, and 0 below that and in the tutorial");
    const { sheets } = load(), sb = sheets.find(x => /samurai_boss/i.test(x.name) && !/tutorial/i.test(x.name));
    if (!sb) return bad.concat("Samurai_Boss sheet not found");
    let list = null;
    (function find(l) { if (list) return; for (const ev of l) { if (ev.type === "BuiltinCommonInstructions::Comment" && String(ev.comment).startsWith("Grab connects:")) { list = l; return; } if (ev.events) find(ev.events); } })(sb.events);
    if (!list) return bad.concat("the Grab connects event is gone");
    const at = list.findIndex(ev => ev.type === "BuiltinCommonInstructions::Comment" && String(ev.comment).startsWith("Grab connects:"));
    const mine = list.filter(ev => ev.type === "BuiltinCommonInstructions::Comment" && String(ev.comment).startsWith("Roll deflect:"));
    if (mine.length !== 1) return bad.concat("expected one Roll deflect event in front of the grab (the sword block; a dodge gets no bonus), found " + mine.length);
    const blockAt = list.indexOf(mine[0]) + 1, block = list[blockAt], cj = JSON.stringify(block.conditions), aj = JSON.stringify(block.actions);
    if (!(blockAt < at)) bad.push("the Roll deflect event must come before the event that connects the grab");
    for (const [name, c] of [["IsDeflecting", cj.includes('"IsDeflecting","True"')], ["the perfect window", cj.includes("DeflectWindow) * Player.Variable(PerfectFractionNow)")], ["RollDeflectOn", cj.includes('"RollDeflectOn","=","1"')], ["Iframe false (a roll beats the grab first)", cj.includes('"Iframe","False"')], ["facing", cj.includes("FacingOk")]]) if (!c) bad.push("the sword block needs " + name);
    if (!aj.includes('"AIState","=","\\"GrabWhiff\\""') || !aj.includes("Posture") || !aj.includes("PlaySound") || !aj.includes("Deflect_Spark")) bad.push("a blocked grab whiffs (GrabWhiff), costs the boss posture, with the clash and a spark");
    // A dodge gets nothing: no RollTimer event for it, and the boss kit has no perfect dodge.
    if (JSON.stringify(sb.events).includes("RollDeflectWindow") || JSON.stringify(sb.events).includes('"RollTimer')) bad.push("a dodge must get no bonus from the Samurai's grab events");
    const kit = fs.readFileSync(path.join(__dirname, "..", "bosses", "kit.js"), "utf8");
    if (/perfectDodge|RollDeflect/.test(kit)) bad.push("the boss kit must not give a dodge a bonus");
    return bad;
  }],

  ["Grace (phase 5, mercy 5): hits cost 30% less of the player's own posture above the HP band (PostureTakenNow 0.7), not below it, not under 5 mercy, not in the tutorial; both places where his posture goes up (a hit in Combat_Shared, the Gunslinger's bullet) multiply by it", () => {
    const code = script("Combat_Shared", "Composure (docs"), bad = [];
    const taken = (mercy, hp, sceneName) => {
      const G = vars({ MercyCount: mercy }), pv = vars({ Health: hp, MaxHealth: 100, ComposureBand: 0.8, StaminaRegenRate: 20, PoiseBonus: 0.5, PerfectFraction: 0.33, SteadyHandBonus: 0.12, PerfectCount: 0, Stamina: 50, MaxStamina: 100, RespiteStamina: 15, IsDead: false, ComposureOn: 0, StaminaRegenNow: 20, PerfectFractionNow: 0.33, GraceBonus: 0.3, PostureTakenNow: 1 });
      const player = obj("Player", { extra: { getVariables: () => pv } });
      new Function("runtimeScene", code)({ getName: () => sceneName || "Samurai_Fight", getObjects: n => n === "Player" ? [player] : [], getGame: () => ({ getVariables: () => G }) });
      return pv.get("PostureTakenNow").getAsNumber();
    };
    const near = (a, b) => Math.abs(a - b) < 1e-9;
    if (!near(taken(5, 100), 0.7)) bad.push("5 mercy at full HP: posture taken should be 0.7, got " + taken(5, 100));
    if (!near(taken(4, 100), 1)) bad.push("Grace needs 5 mercy");
    if (!near(taken(5, 60), 1)) bad.push("Grace works only above the HP band");
    if (!near(taken(5, 100, "Tutorial_Level"), 1)) bad.push("no Grace in the tutorial");
    const { sheets, scenes } = load(); let seen = 0;
    const check = (events, from) => walk(events, ev => { for (const a of ev.actions || []) if (a.parameters[0] === "Player" && a.parameters[1] === "Posture" && a.parameters[2] === "+") { seen++; if (a.parameters[3] !== from + ".Variable(PostureDamage) * Player.Variable(PostureTakenNow)") bad.push("a player posture hit must multiply by PostureTakenNow, got " + a.parameters[3]); } });
    check(sheets.find(x => x.name === "Combat_Shared").events, "Enemy"); check(scenes.find(x => x.name === "Gunslinger").events, "Bullet");
    if (seen !== 2) bad.push("expected two places where the player's posture goes up, found " + seen);
    return bad;
  }],

  ["Metal coat (phase 5, the Bladekeeper's mercy gift): ready only with the power owned, a use left (two per playthrough, saved in the progress and wiped with it), alive, outside the tutorial; spending one saves it; the event in front of Player loses a life heals half, clears rally and posture, flinches and knocks the boss back, takes no life and no curse stack", () => {
    const code = script("Combat_Shared", "The Brand tree"), bad = [];
    const mem = {}; const had = global.localStorage;
    global.localStorage = { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); } };
    try {
      const setup = (owned, sceneName) => {
        const G = vars({ BrandCount: 0, PowersOwned: owned }), pv = vars({ PerfectMeleeCount: 0, RiposteFire: 0, RiposteStrike: 0, EchoStrike: 0, ReturnStrike: 0, RollDeflectOn: 0, MetalCoatReady: 0, MetalCoatFire: 0, Health: 100, IsDead: false, HasHitThisSwing: false, DeflectBlocked: false, BossX: 0, BossY: 0 });
        const player = obj("Player", { extra: { getVariables: () => pv, getCenterXInScene: () => 300, getCenterYInScene: () => 500, getScaleX: () => 2.2, getX: () => 240, getY: () => 500, getZOrder: () => 10, getHitBoxes: () => [] } });
        const scene = { getName: () => sceneName || "Bladekeeper_Fight", getElapsedTime: FRAME, getGame: () => ({ getVariables: () => G }), getObjects: n => n === "Player" ? [player] : [], createObject: () => null };
        const fn = new Function("runtimeScene", code);
        return { pv, run: () => fn(scene), n: k => pv.get(k).getAsNumber() };
      };
      const used = () => (JSON.parse(mem["SoulRush.progress"] || "{}").metalCoatUsed || 0);
      let s = setup("poise,metal_coat"); s.run(); if (s.n("MetalCoatReady") !== 1) bad.push("with Metal coat owned and no uses spent it should be ready");
      s = setup("poise"); s.run(); if (s.n("MetalCoatReady") !== 0) bad.push("not ready without the power");
      s = setup("metal_coat", "Tutorial_Level"); s.run(); if (s.n("MetalCoatReady") !== 0) bad.push("no Metal coat in the tutorial");
      s = setup("metal_coat", "HUB_Area"); s.run(); if (s.n("MetalCoatReady") !== 0) bad.push("no Metal coat in the hub");
      s = setup("metal_coat"); s.pv.get("IsDead").setBoolean(true); s.run(); if (s.n("MetalCoatReady") !== 0) bad.push("not ready when dead");
      // Spending: the event sets MetalCoatFire; the script saves one use; two uses end it; a new fight reads the saved count.
      s = setup("metal_coat"); s.run(); s.pv.get("MetalCoatFire").setNumber(1); s.run();
      if (used() !== 1 || s.n("MetalCoatFire") !== 0 || s.n("MetalCoatReady") !== 1) bad.push("one use spent: saved as 1, flag cleared, one left; got used " + used() + ", fire " + s.n("MetalCoatFire") + ", ready " + s.n("MetalCoatReady"));
      s = setup("metal_coat"); s.run(); if (s.n("MetalCoatReady") !== 1) bad.push("a new fight reads the saved count: one use left");
      s.pv.get("MetalCoatFire").setNumber(1); s.run();
      if (used() !== 2 || s.n("MetalCoatReady") !== 0) bad.push("the second use ends it, got used " + used() + ", ready " + s.n("MetalCoatReady"));
      s = setup("metal_coat"); s.run(); if (s.n("MetalCoatReady") !== 0) bad.push("a retry must not bring the uses back (they are saved)");
      mem["SoulRush.progress"] = JSON.stringify({ awakened: {}, beaten: {} });          // Start over wipes the progress.
      s = setup("metal_coat"); s.run(); if (s.n("MetalCoatReady") !== 1) bad.push("Start over wipes the progress, so both uses come back");
    } finally { if (had === undefined) delete global.localStorage; else global.localStorage = had; }
    // The buff icon (a PIXI shield on the UI layer, one pip per use left) and debug key Y (owns Metal coat, gives one use back).
    {
      const savedPixi = global.PIXI, saved2 = global.localStorage, mem2 = {}; let keyY = false; const roots = [], drawn = [], colors = [], rings = []; global.__ringList = rings;
      global.localStorage = { getItem: k => (k in mem2 ? mem2[k] : null), setItem: (k, v) => { mem2[k] = String(v); } };
      global.PIXI = { Graphics: function () { this.visible = true; this.alpha = 1; this.clear = () => { drawn.push("clear"); }; this.destroy = () => { this.destroyed = true; }; if (global.__ringList) global.__ringList.push(this); this.lineStyle = () => {}; this.beginFill = () => {}; this.endFill = () => {}; this.drawPolygon = () => { drawn.push("shield"); }; this.drawCircle = () => { drawn.push("pip"); }; } };
      try {
        const G = vars({ BrandCount: 0, PowersOwned: "" }), pv = vars({ PerfectMeleeCount: 0, RiposteFire: 0, RiposteStrike: 0, EchoStrike: 0, ReturnStrike: 0, RollDeflectOn: 0, MetalCoatReady: 0, MetalCoatFire: 0, Health: 100, IsDead: false, HasHitThisSwing: false, DeflectBlocked: false, BossX: 0, BossY: 0 });
        const player = obj("Player", { extra: { getVariables: () => pv, getCenterXInScene: () => 300, getCenterYInScene: () => 500, getScaleX: () => 2.2, getX: () => 240, getY: () => 500, getZOrder: () => 10, getHitBoxes: () => [], setColor: c => colors.push(c) } });
        const scene = { getName: () => "Bladekeeper_Fight", getElapsedTime: FRAME, getGame: () => ({ getVariables: () => G }), getObjects: n => n === "Player" ? [player] : [], createObject: () => null,
          getLayer: n => ({ getRenderer: () => ({ getRendererObject: () => ({ addChild: c => roots.push([n, c]) }) }) }) };
        const gd = { evtTools: { input: { wasKeyJustPressed: (sc, k) => keyY && k === "y" } } };
        const fn = scriptFn(code), run = () => fn(scene, gd);
        run(); const icon = roots.find(r => r[0] === "UI");
        if (!icon) bad.push("the buff icon should be added to the UI layer"); else if (icon[1].visible) bad.push("no buff icon while the coat is not owned");
        keyY = true; run(); keyY = false; run();
        if (G.get("PowersOwned").getAsString().indexOf("metal_coat") < 0) bad.push("debug key Y should own Metal coat for this fight");
        if (pv.get("MetalCoatReady").getAsNumber() !== 1 || !icon[1].visible) bad.push("after Y the coat is ready and the buff icon shows");
        if (drawn.filter(d => d === "pip").length !== 2) bad.push("the buff icon has a pip per use (2), drew " + drawn.filter(d => d === "pip").length);
        pv.get("MetalCoatFire").setNumber(1); run(); drawn.length = 0; colors.length = 0; for (let f = 0; f < 150; f++) run();
        if (JSON.parse(mem2["SoulRush.progress"] || "{}").metalCoatUsed !== 1) bad.push("a spent use is saved");
        const reds = colors.map(c => Number(c.split(";")[0]));
        if (!colors.length || Math.min(...reds) > 110) bad.push("the steel look should be strong (red down to 110 or less), the darkest was " + Math.min(...reds));
        if (Math.max(...reds.slice(0, 80)) < 230) bad.push("the steel should have a bright shine passing through it");
        if (colors[colors.length - 1] !== "255;255;255") bad.push("the colour must end back at normal, got " + colors[colors.length - 1]);
        if (!drawn.includes("pip") || rings.length !== 3) bad.push("two shockwave rings (and the icon) should exist, found " + rings.length);
        if (rings.slice(1).some(r => !r.destroyed)) bad.push("the shockwave rings must be destroyed at the end");
        keyY = true; run(); keyY = false; run();
        if ((JSON.parse(mem2["SoulRush.progress"] || "{}").metalCoatUsed || 0) !== 0) bad.push("debug key Y gives a use back (the saved count goes down by one)");
        keyY = true; run(); keyY = false; run(); if ((JSON.parse(mem2["SoulRush.progress"] || "{}").metalCoatUsed || 0) !== 0) bad.push("debug key Y never goes below zero used");
        pv.get("MetalCoatFire").setNumber(1); run(); pv.get("MetalCoatFire").setNumber(1); run(); run();
        if (icon[1].visible || pv.get("MetalCoatReady").getAsNumber() !== 0) bad.push("with both uses spent the icon hides and the coat is not ready");
      } finally { global.PIXI = savedPixi; if (saved2 === undefined) delete global.localStorage; else global.localStorage = saved2; }
    }
    // The event.
    const { sheets } = load(), cs = sheets.find(x => x.name === "Combat_Shared"); let at = -1, life = -1, ev = null;
    cs.events.forEach((x, i) => { if (x.type === "BuiltinCommonInstructions::Comment" && String(x.comment).startsWith("Metal coat:")) { at = i; ev = cs.events[i + 1]; } if (x.type === "BuiltinCommonInstructions::Comment" && String(x.comment).startsWith("Player loses a life:")) life = i; });
    if (at < 0) return bad.concat("the Metal coat event is missing");
    if (!(at < life)) bad.push("the Metal coat event must come before Player loses a life, or the life is lost first");
    const c = JSON.stringify(ev.conditions), a = JSON.stringify(ev.actions);
    if (!c.includes('"Health","<=","0"') || !c.includes('"MetalCoatReady","=","1"')) bad.push("it fires on HP 0 with MetalCoatReady");
    if (!a.includes('"Health","=","Player.Variable(MaxHealth) * Player.Variable(MetalCoatHeal)"')) bad.push("it heals MetalCoatHeal of max HP");
    if (a.includes('"Lives"') || a.includes('"CurseStacks"')) bad.push("no life lost and no curse stack taken");
    for (const [what, ok] of [["rally cleared", a.includes('"PendingRally","=","0"')], ["posture cleared", a.includes('"Posture","=","0"')], ["respawn invulnerability", a.includes('"RespawnIframe","True"')], ["a harder hit-stop and shake", a.includes("HitStopBreak") && a.includes("ShakeBreak")], ["the script is told to spend the use", a.includes('"MetalCoatFire","=","1"')], ["it cannot fire twice at once", a.includes('"MetalCoatReady","=","0"')]]) if (!ok) bad.push("Metal coat needs: " + what);
    // The flinch and the slide: a separate event, only for a boss that is not invulnerable (a protected sequence), and not for a grabbed player.
    {
      const fi = cs.events.findIndex(x => x.type === "BuiltinCommonInstructions::Comment" && String(x.comment).startsWith("Metal coat, the flinch:"));
      if (fi < 0) bad.push("the flinch event is missing");
      else {
        const f = cs.events[fi + 1], fc = JSON.stringify(f.conditions), fa = JSON.stringify(f.actions);
        if (!fc.includes('"MetalCoatFire","=","1"') || !fc.includes('"Enemy","Invulnerable","False"') || !fc.includes('"IsGrabbed","False"')) bad.push("the flinch needs MetalCoatFire, an enemy that is not invulnerable, and a player who is not grabbed");
        if (!fa.includes('"Enemy","JustStaggered","True"') || !fa.includes('"KnockLeft"') || !fa.includes('"KnockDir"')) bad.push("the flinch event flinches the boss (JustStaggered) and sets it sliding");
        if (!(fi > at)) bad.push("the flinch event must come after the one that sets MetalCoatFire");
        if (a.includes("JustStaggered") || a.includes("KnockLeft")) bad.push("the main Metal coat event itself must not flinch or slide (the flinch event decides)");
      }
    }
    // In a grab (the Samurai's stab is a direct hit): the same heal but no flinch and no knockback; the first event is for the not-grabbed case.
    if (!c.includes('"IsGrabbed","False"')) bad.push("the full Metal coat event (flinch and slide) is for a player who is not grabbed");
    const gi = cs.events.findIndex(x => x.type === "BuiltinCommonInstructions::Comment" && String(x.comment).startsWith("Metal coat, in a grab:"));
    if (gi < 0) bad.push("the grab version of Metal coat is missing");
    else {
      const g = cs.events[gi + 1], gc = JSON.stringify(g.conditions), ga = JSON.stringify(g.actions);
      if (gc.includes('"IsGrabbed","False"') || !gc.includes('"MetalCoatReady","=","1"')) bad.push("the grab version fires for a grabbed player (and only when ready)");
      if (!ga.includes("MetalCoatHeal") || !ga.includes('"MetalCoatFire","=","1"') || !ga.includes('"RespawnIframe","True"')) bad.push("the grab version still heals, spends the use and gives the invulnerability");
      if (!ga.includes('"IsGrabbed","False"') || !ga.includes('"ControlsLocked","False"') || !ga.includes("Player_Idle")) bad.push("in a grab the coat breaks it: the player is released (IsGrabbed and ControlsLocked off, idle pose)");
      if (!ga.includes('"KnockLeft"') || !ga.includes('"KnockDir"')) bad.push("in a grab the boss slides away as well");
      if (ga.includes("JustStaggered") || /Samurai|Cat_|Bladekeeper|Leaf_Ranger|Gunslinger/.test(ga + gc)) bad.push("the Combat_Shared grab event must not name any one boss (it is linked by every fight), and must not set JustStaggered (the grabbing boss's own sheet handles that)");
      // The Samurai's own event: it drops the grab when the coat forms while he is in GrabHold.
      const samSheet = sheets.find(x => /samurai_boss/i.test(x.name) && !/tutorial/i.test(x.name));
      let breakEv = null, grabConnectAt = -1, breakAt = -1, holdList = null;
      (function find(l) { if (holdList) return; l.forEach((x, i) => { if (!holdList && x.type === "BuiltinCommonInstructions::Comment" && String(x.comment).startsWith("Metal coat, the grab breaks:")) { holdList = l; breakAt = i; breakEv = l[i + 1]; grabConnectAt = l.findIndex(y => y.type === "BuiltinCommonInstructions::Comment" && String(y.comment).startsWith("Grab connects:")); } if (!holdList && x.events) find(x.events); }); })(samSheet.events);
      if (!breakEv) bad.push("the Samurai has no Metal coat, the grab breaks event");
      else {
        const bc = JSON.stringify(breakEv.conditions), ba = JSON.stringify(breakEv.actions);
        if (!bc.includes('"MetalCoatFire","=","1"') || !bc.includes("GrabHold")) bad.push("the grab breaks only when the coat formed (MetalCoatFire) while he is in GrabHold");
        for (const [what, ok] of [["he flinches into Stagger", ba.includes("Samurai_Stagger") && ba.includes("AIState")], ["he is not invulnerable any more", ba.includes('"Invulnerable","False"')], ["the grab cooldown restarts (no instant regrab)", ba.includes("GrabCooldownTimer") && ba.includes("GrabCooldownNow")], ["the warning and hitboxes are cleared", ba.includes("Samurai_Grab_Warning") && ba.includes("Samurai_Hitbox")], ["no dash state is left over (DashType)", ba.includes('"DashType"')], ["the skill step is reset", ba.includes('"SkillStep","=","0"')]]) if (!ok) bad.push("the broken grab needs: " + what);
        if (!(breakAt < grabConnectAt)) bad.push("the grab-break event must come before the grab events");
      }
      // The ultimate: the coat blows the remaining cuts away into petals and sparks (the ultimate's own finish event then restores everything); and the flinch must skip the ultimate and the intermission.
      let ultEv = null, flinchEv = null, finishEv = null;
      walk(samSheet.events, x => {
        const xc = JSON.stringify(x.conditions || []), xa = JSON.stringify(x.actions || []);
        if (xc.includes('"MetalCoatFire","=","1"') && xc.includes("Ultimate")) ultEv = x;
        if (xc.includes("JustStaggered") && xa.includes("Samurai_Stagger")) flinchEv = x;
        if (xc.includes("Thousand_Cuts_Ultimate") && xc.includes('"=","0"') && xc.includes("UltStep")) finishEv = x;
      });
      if (!ultEv) bad.push("the coat must clear the ultimate's remaining cuts");
      else {
        const ua = JSON.stringify(ultEv.actions);
        if (!ua.includes("Thousand_Cuts_Ultimate") || !ua.includes("Samurai_Petal_Pop") || !ua.includes("Deflect_Spark")) bad.push("the cuts vanish in petals and sparks (a flashy burst)");
        if (!ua.includes("Ult_Deflect_Tell")) bad.push("the deflect tell is cleared too");
        if (ua.includes("JustStaggered") || ua.includes('"AIState"') || ua.includes("Invulnerable")) bad.push("the ultimate must be ended only by deleting the cuts, through its own finish event (no state changes here)");
        if (!(JSON.stringify(ultEv.events || []).includes("setBlendMode"))) bad.push("the new sparks are drawn additively");
      }
      if (!finishEv) bad.push("the ultimate's own finish event (no cuts left: unlock, vulnerable) is gone");
      if (!flinchEv) bad.push("the lunge flinch event is gone");
      else { const fcj = JSON.stringify(flinchEv.conditions); for (const st of ["Ultimate", "Intermission", "GrabHold"]) if (!fcj.includes(st)) bad.push("the flinch must be skipped in " + st); }
      // The petals: the coat bursts every Samurai petal still out, using the burst event the petals already have (a pop and the blade removed).
      let petalEv = null, burstEv = null;
      walk(samSheet.events, x => {
        if (x.type === "BuiltinCommonInstructions::Standard" && JSON.stringify(x.conditions || []).includes('"MetalCoatFire","=","1"') && JSON.stringify(x.actions || []).includes("Samurai_Petal")) petalEv = x;
        if (x.type === "BuiltinCommonInstructions::ForEach" && JSON.stringify(x.conditions || []).includes("burst") && JSON.stringify(x.conditions || []).includes("Samurai_Petal") && JSON.stringify(x.actions || []).includes("Samurai_Petal_Pop")) burstEv = x;
      });
      if (!petalEv) bad.push("when the coat forms, the Samurai's petals must burst");
      else if (!JSON.stringify(petalEv.actions).includes("burst") || JSON.stringify(petalEv.actions).includes("PetalTornado")) bad.push("the coat sets every Samurai_Petal to State burst and leaves the tornado alone");
      if (!burstEv) bad.push("the petal burst event (pop and delete) the coat relies on is gone");
      if (!(gi > at)) bad.push("the full event must come before the grab one (it uses up the ready flag first)");
    }
    // The slide: an ease-out over KnockTime, in its own event, while KnockLeft lasts.
    const ki = cs.events.findIndex(x => x.type === "BuiltinCommonInstructions::Comment" && String(x.comment).startsWith("Metal coat, the knockback:"));
    if (ki < 0) bad.push("the knockback slide event is missing");
    else {
      const m = cs.events[ki + 1], mc = JSON.stringify(m.conditions), ma = m.actions.find(x => x.type.value === "SetX");
      if (!mc.includes('"KnockLeft",">","0"')) bad.push("the slide runs only while KnockLeft lasts");
      if (!ma || !/KnockDir/.test(ma.parameters[2]) || !/KnockLeft\) \/ Player\.Variable\(KnockTime/.test(ma.parameters[2]) || !/TimeDelta\(\)/.test(ma.parameters[2])) bad.push("the slide should be an ease-out: speed falls with KnockLeft, times TimeDelta, along KnockDir");
      if (!JSON.stringify(m.actions).includes('"KnockLeft","-","TimeDelta()"')) bad.push("the slide must run down KnockLeft");
    }
    return bad;
  }],

  ["Samurai grab stab blood (the fight's sheet and the tutorial's): the stab spawns blood like every other hit (a random one of the 9 splashes, flying away from him, on the middle of the player's body), not a bare Create at the frame centre that went up from his head", () => {
    const bad = [], { sheets } = load();
    for (const name of ["Samurai_Boss", "Tutorial_Samurai_Boss"]) {
      const sh = sheets.find(x => x.name === name);
      if (!sh) { bad.push(name + " not found"); continue; }
      let stab = null, last = "";
      walk(sh.events, ev => { if (ev.type === "BuiltinCommonInstructions::Comment") { last = String(ev.comment); return; } if (!stab && last.startsWith("Grab: the blade goes in")) stab = ev; last = ""; });
      if (!stab) { bad.push(name + ": the stab event is gone"); continue; }
      if (JSON.stringify(stab.actions).includes('"BloodSprite"')) bad.push(name + ": the stab must not create blood itself (a bare Create has no animation: a fountain going up)");
      const kids = (stab.events || []).filter(c => c.type === "BuiltinCommonInstructions::Standard"), kj = JSON.stringify(kids);
      const makes = kids.filter(c => JSON.stringify(c.actions || []).includes('"BloodSprite"') && JSON.stringify(c.actions).includes('"Create"'));
      if (makes.length !== 2) { bad.push(name + ": expected two blood events (from the left and from the right of the player), found " + makes.length); continue; }
      if (!kj.includes("RandomInRange(0, 8)")) bad.push(name + ": the splash must be rolled (RandomInRange(0, 8))");
      for (const m of makes) {
        const j = JSON.stringify(m.actions), c = JSON.stringify(m.conditions);
        if (!j.includes("Player.Y() + 62 * Player.ScaleY()")) bad.push(name + ": the blood must start on the middle of the player's body (Player.Y() + 62 * ScaleY), not on his head");
        if (!c.includes("Samurai_NPC.CenterX()") || !c.includes("Player.CenterX()")) bad.push(name + ": the side is the Samurai's against the player's");
        if (!j.includes("Player.Variable(BloodRoll)") || !j.includes("FlipX")) bad.push(name + ": the blood plays the rolled splash and flips for a hit from the right");
      }
      const flips = makes.map(m => (m.actions.find(a => a.type.value.endsWith("FlipX")) || { parameters: [] }).parameters[2]);
      if (flips[0] !== "no" || flips[1] !== "yes") bad.push(name + ": the Samurai on the left sprays right (no flip), on the right flipped; got " + JSON.stringify(flips));
      if (!JSON.stringify(makes[0].conditions).includes('"<"') || !JSON.stringify(makes[1].conditions).includes('">="')) bad.push(name + ": the two blood events are the Samurai left of the player, and right of him");
    }
    return bad;
  }],

  ["Requiem's camera zoom takes every layer but the UI (HUB_Shade has Far and Mid layers too, which stayed put and made the zoom look wrong), and its crescent is a filled shape tapering to sharp points", () => {
    const bad = [], src = fs.readFileSync(path.join(__dirname, "..", "powers", "runtime.js"), "utf8").replace(/\r\n/g, "\n");
    const a = src.indexOf("// Requiem's sequence"), seg = src.slice(a, a + 12000);
    if (!seg.includes("getAllLayerNames")) bad.push("the zoom should list every layer of the scene (getAllLayerNames)");
    if (!seg.includes('n !== "UI"')) bad.push("the UI layer must stay out of the zoom");
    if (!seg.includes("__cameraOverride") || !seg.includes("player.getCenterXInScene() - f.x")) bad.push("in a hub scene (HUB_Shade) the zoom must aim the camera at the player through __cameraOverride (it zoomed on the screen centre)");
    if (!seg.includes("drawPolygon") || seg.includes("lineStyle(w, col, al)")) bad.push("the crescent should be a filled polygon with pointed ends, not a stroked line");
    return bad;
  }],
  ["Requiem (phase 6, brand 3): R is refused when he cannot be hurt, is not under 30% HP or is too far (no use spent); otherwise a one-per-fight sequence locks the player and makes him untouchable, zooms the camera in, brings the big shadow, strikes at 0.78 s (RequiemFire) and puts everything back; a dead player aborts it; the event takes the boss to 0 HP only when vulnerable and weak", () => {
    const code = script("Combat_Shared", "const POWER = {"), bad = [], savedPixi = global.PIXI;
    global.__arcPts = [];
    global.PIXI = Object.assign({}, savedPixi, { Text: function (t) { this.text = t; this.x = 0; this.y = 0; }, Graphics: function () { this.alpha = 1; this.clear = () => {}; this.lineStyle = () => {}; this.moveTo = (x, y) => { if (global.__arcPts) global.__arcPts.push([x, y]); }; this.lineTo = (x, y) => { if (global.__arcPts) global.__arcPts.push([x, y]); }; this.beginFill = () => {}; this.endFill = () => {}; this.drawRect = () => {}; this.drawPolygon = pts => { if (global.__arcPts) for (let i = 0; i < pts.length; i += 2) global.__arcPts.push([pts[i], pts[i + 1]]); }; this.destroy = () => { this.destroyed = true; }; } });
    try {
      const make = (sceneName, over) => {
        const G = vars({ LoadoutSlot1: "requiem", LoadoutSlot2: "", LoadoutSlot3: "" });
        const pv = vars(Object.assign({ MaxHealth: 100, Health: 100, ControlsLocked: 0, IsDead: 0, IsDeathblow: 0, IsGrabbed: 0, IsPostureBroken: 0, RespawnIframe: 0, RequiemFire: 0, RequiemSrcX: 0,
          RequiemHpFrac: 0.3, RequiemRange: 260, BossX: 500, BossY: 450, BossHpFrac: 0.2, BossVulnerable: 1 }, over));
        let reset = 0, zoom = 1; const zooms = [], made = [], gfx = [];
        const player = obj("Player", { extra: { getVariables: () => pv, getCenterXInScene: () => 400, getScaleX: () => 2.2, getY: () => 500, getZOrder: () => 10, resetTimer: () => { reset++; } } });
        let pressed = new Set();
        const gd = { evtTools: { input: { wasKeyJustPressed: (s, k) => pressed.has(k), isKeyPressed: () => false } } };
        const scales = [], tm = { scale: 1, getTimeScale: () => tm.scale, setTimeScale: v => { tm.scale = v; scales.push(v); }, getElapsedTime: () => (1000 / 60) * tm.scale };
        const zoomed = new Set(), layerFor = name => ({ getCameraZoom: () => zoom, setCameraZoom: z => { zoom = z; zooms.push(z); zoomed.add(name); }, getRenderer: () => ({ getRendererObject: () => ({ addChild: c => gfx.push(c) }) }) });
        const scene = { getName: () => sceneName, getObjects: n => n === "Player" ? [player] : [], getElapsedTime: FRAME, getTimeManager: () => tm, getLayer: n => layerFor(n),
          createObject: n => { const o = { name: n, gone: false, op: -1, x: 0, y: 0, setAnimationName(a) { this.anim = a; }, pauseAnimation() { this.paused = true; }, setAnimationFrame(i) { (this.frames = this.frames || []).push(i); }, setScale(s) { this.sc = s; }, getWidth: () => 120, setX(v) { this.x = v; }, setY(v) { this.y = v; }, setZOrder() {}, flipX(f) { this.flip = f; }, setOpacity(v) { this.op = v; }, deleteFromScene() { this.gone = true; } }; made.push(o); return o; },
          getGame: () => ({ getVariables: () => G, getGameResolutionHeight: () => 720, getGameResolutionWidth: () => 1280 }) };
        const fn = scriptFn(code);
        const frame = k => { pressed = new Set(k || []); fn(scene, gd); pressed = new Set(); };
        return { frame, run: n => { for (let i = 0; i < n; i++) frame(); }, n: k => pv.get(k).getAsNumber(), pv, made, zooms, gfx, zoomed, tm, scales, reset: () => reset, zoom: () => zoom };
      };
      const msg = s => (s.gfx.length, ""), refused = (over, label) => { const s = make("Samurai_Fight", over); s.run(2); s.frame(["r"]); s.run(3); if (s.n("ControlsLocked") !== 0 || s.made.length) bad.push(label + ": Requiem must be refused"); s.run(120); if (s.n("RequiemFire") !== 0) bad.push(label + ": no strike when refused"); return s; };
      refused({ BossVulnerable: 0 }, "an invulnerable boss"); refused({ BossHpFrac: 0.5 }, "a boss over 30% HP"); refused({ BossX: 900 }, "a far boss");
      // A refused try spends nothing: the same fight can still use it.
      let s = make("Samurai_Fight"); s.run(2); s.pv.get("BossHpFrac").setNumber(0.6); s.frame(["r"]); s.pv.get("BossHpFrac").setNumber(0.2); s.frame(["r"]); s.run(2);
      if (s.n("ControlsLocked") !== 1) bad.push("after a refused try the next R should work (nothing is spent)");
      // The sequence.
      s = make("Samurai_Fight"); s.run(2); s.frame(["r"]);
      if (s.n("ControlsLocked") !== 1 || s.n("RespawnIframe") !== 1 || s.reset() < 1) bad.push("Requiem locks the player and makes him untouchable for its length (RespawnIframe and its timer)");
      let strikeAt = -1, maxZoom = 1, shadow = null;
      if (s.tm.scale > 0.01) bad.push("the game must be frozen (time scale near 0) from the moment Requiem starts, so the boss cannot dash away; it is " + s.tm.scale);
      s.pv.get("HitStopLeft").setNumber(0.4); s.frame(); if (s.n("HitStopLeft") !== 0) bad.push("a hit-stop must not end the freeze early (it is cleared during the sequence)");
      s.tm.scale = 1; s.frame(); if (s.tm.scale > 0.01) bad.push("the freeze is re-asserted every frame, even if something sets the time scale back");
      let frozenAll = true;
      for (let f = 1; f <= 200; f++) { s.frame(); if (s.zoom() > 1.001 && s.tm.scale > 0.01) frozenAll = false; if (strikeAt < 0 && s.n("RequiemFire") === 1) { strikeAt = f / 60; if (s.n("RequiemSrcX") !== 400) bad.push("the strike says where the player stood (RequiemSrcX)"); } maxZoom = Math.max(maxZoom, s.zoom()); shadow = shadow || s.made.find(o => o.name === "Player_Shadow"); if (s.n("RequiemFire") === 1) s.pv.get("RequiemFire").setNumber(0); }
      if (strikeAt < 0.6 || strikeAt > 0.95) bad.push("the strike should come about 0.78 s in (the sequence is slow enough to take in), came at " + strikeAt);
      if (!s.zoomed.has("") || !s.zoomed.has("Background") || s.zoomed.has("UI")) bad.push("every layer but the UI must zoom: the floor and the backdrop are on the Background layer and clipped into the fighters when only the base layer zoomed; zoomed " + JSON.stringify([...s.zoomed]));
      if (maxZoom < 1.25 || maxZoom > 1.36) bad.push("the camera should zoom in about 30%, peaked at " + maxZoom);
      if (!shadow || shadow.anim !== "Strike" || shadow.sc < 2.5) bad.push("the big shadow should cut (Player_Shadow, Strike, 1.6 times the player's scale)");
      if (shadow && shadow.x !== 500 - 95 - 60) bad.push("the shadow stands 95 px from the boss on the player's side (left), got " + shadow.x);
      if (s.zoom() !== 1) bad.push("the camera zoom must go back to normal, is " + s.zoom());
      if (s.tm.scale !== 1) bad.push("the time scale must go back to 1 at the end, is " + s.tm.scale);
      if (!frozenAll) bad.push("the game must stay frozen for the whole sequence");
      if (shadow && (!shadow.paused || !shadow.frames || Math.max(...shadow.frames) !== 5 || shadow.frames[0] !== 0 || shadow.frames.some((v, i, a) => i && v < a[i - 1]))) bad.push("the shadow's frames are stepped by hand (paused animation, frame 0 to 5 in order), since the game time is frozen");
      if (s.n("ControlsLocked") !== 0) bad.push("the player must be free again at the end");
      if (!shadow || !shadow.gone) bad.push("the shadow is deleted at the end");
      if (s.gfx.some(g => g.destroyed === undefined && false)) bad.push("graphics");
      // The script says when the game is frozen (the strike's effect on the boss waits for it), from the start until it unfreezes, also if he dies.
      const q = make("Samurai_Fight"); q.run(2); if (q.n("RequiemFrozen") !== 0) bad.push("RequiemFrozen must be 0 before Requiem"); q.frame(["r"]); q.run(60); if (q.n("RequiemFrozen") !== 1 || q.tm.scale > 0.01) bad.push("RequiemFrozen must be 1 while the game is frozen"); q.run(60 * 2); if (q.n("RequiemFrozen") !== 0 || q.tm.scale !== 1) bad.push("RequiemFrozen must drop when the game unfreezes");
      const dq = make("Samurai_Fight"); dq.run(2); dq.frame(["r"]); dq.run(60); dq.pv.get("IsDead").setNumber(1); dq.run(3); if (dq.n("RequiemFrozen") !== 0) bad.push("a death must drop RequiemFrozen");
      // How long it lasts: still going at 2 s, over by 3 s.
      const len = make("Samurai_Fight"); len.run(2); len.frame(["r"]); len.run(60 * 2); if (len.n("ControlsLocked") !== 1) bad.push("the sequence should still be running at 2 s"); len.run(60 * 1); if (len.n("ControlsLocked") !== 0) bad.push("the sequence should be over by 3 s");
      // Once per fight.
      s.pv.get("BossHpFrac").setNumber(0.1); s.run(2); s.frame(["r"]); s.run(2); if (s.n("ControlsLocked") !== 0 || s.n("RequiemFire") !== 0) bad.push("Requiem works once per fight");
      // Debug U: unlimited and any HP (range and vulnerability still count).
      s = make("Samurai_Fight", { BossHpFrac: 0.9 }); s.run(2); if (s.n("RequiemHpFracNow") !== 0.3) bad.push("normally the damage event checks 30% (RequiemHpFracNow 0.3)");
      s.frame(["r"]); s.run(2); if (s.n("ControlsLocked") !== 0) bad.push("a healthy boss refuses Requiem without the debug key");
      s.frame(["u"]); s.run(2); if (s.n("RequiemHpFracNow") < 5) bad.push("debug U lifts the HP check the damage event reads (RequiemHpFracNow)");
      s.frame(["r"]); s.run(2); if (s.n("ControlsLocked") !== 1) bad.push("with debug U Requiem works on a healthy boss");
      s.run(60 * 3); if (s.n("ControlsLocked") !== 0) bad.push("the debug Requiem sequence should end");
      s.frame(["r"]); s.run(2); if (s.n("ControlsLocked") !== 1) bad.push("with debug U Requiem works again in the same fight");
      s.run(60 * 3); s.frame(["u"]); s.run(2); if (s.n("RequiemHpFracNow") !== 0.3) bad.push("a second U turns the debug off");
      s = make("Samurai_Fight", { BossHpFrac: 0.9, BossVulnerable: 0 }); s.run(2); s.frame(["u"]); s.frame(["r"]); s.run(2); if (s.n("ControlsLocked") !== 0) bad.push("debug U does not make an invulnerable boss a target");
      s = make("Samurai_Fight", { BossHpFrac: 0.9, BossX: 900 }); s.run(2); s.frame(["u"]); s.frame(["r"]); s.run(2); if (s.n("ControlsLocked") !== 0) bad.push("debug U keeps the range limit");
      // Dead: the sequence stops and the camera is restored (the locked flag stays as death set it).
      s = make("Samurai_Fight"); s.run(2); s.frame(["r"]); s.run(10); s.pv.get("IsDead").setNumber(1); s.run(3);
      if (s.zoom() !== 1) bad.push("a dead player's Requiem must restore the camera zoom"); if (s.tm.scale !== 1) bad.push("a dead player's Requiem must unfreeze the game"); s.run(90); if (s.n("RequiemFire") !== 0) bad.push("a dead player's Requiem must not strike");
      // No powers in the tutorial or the hub.
      for (const name of ["Tutorial_Level", "HUB_Area"]) { s = make(name); s.run(2); s.frame(["r"]); s.run(2); if (s.n("ControlsLocked") !== 0) bad.push("no Requiem in " + name); }
    } finally { global.PIXI = savedPixi; }
    // The crescent must cut THROUGH the boss (500, 450) and come from the shadow's side (left of him: x 405), not circle him at a distance.
    {
      const pts = global.__arcPts; delete global.__arcPts;
      if (!pts.length) bad.push("the crescent was never drawn");
      else {
        const near = Math.min(...pts.map(p => Math.hypot(p[0] - 500, p[1] - 450)));
        if (near > 35) bad.push("the crescent should pass through the boss, the closest it came was " + Math.round(near) + " px");
        const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length;
        if (cx > 500) bad.push("the crescent comes from the shadow's side of the boss (his left here), its middle was at x " + Math.round(cx));
        if (Math.max(...pts.map(p => Math.hypot(p[0] - 405, p[1] - 450))) > 125) bad.push("the crescent is centred on the shadow (not far from it)");
      }
    }
    // The events.
    const { sheets } = load(), cs = sheets.find(x => x.name === "Combat_Shared"); let dmg = null, effect = null, info = false, vuln = 0, clear = null;
    walk(cs.events, ev => {
      for (const a of ev.actions || []) {
        if (a.parameters[1] === "RequiemBreak" && a.parameters[3] === "1" && JSON.stringify(ev.conditions).includes("RequiemFire")) dmg = ev;
        if (a.parameters[0] === "Enemy" && a.parameters[1] === "Health" && a.parameters[3] === "1" && JSON.stringify(ev.conditions).includes("RequiemBreak")) effect = ev;
        if (a.parameters[1] === "BossHpFrac" && /Enemy\.Variable\(Health\)/.test(a.parameters[3])) info = true;
        if (a.parameters[1] === "BossVulnerable") vuln++;
        if (a.parameters[1] === "RequiemFire" && a.parameters[3] === "0") clear = ev;
      }
    });
    if (!dmg) bad.push("the Requiem damage event is missing");
    else {
      const c = JSON.stringify(dmg.conditions), j = JSON.stringify(dmg.events || []);
      if (!c.includes("RequiemHpFracNow")) bad.push("the Requiem damage needs a boss at or under RequiemHpFracNow");
      if (c.includes("Invulnerable")) bad.push("the Requiem damage must not need the boss to be vulnerable at the strike (the game is frozen, and R already checked it)");
      if (JSON.stringify(dmg.actions).includes("HitStop")) bad.push("no hit-stop in the Requiem hit: the whole sequence is frozen already, and a hit-stop would end the freeze early");
      if ((j.split("Sfx/hits/hit_").length - 1) !== 5 || !j.includes("BloodSprite") || !j.includes("RequiemSrcX")) bad.push("Requiem's hit has the player's hit sounds and blood, from where he stood (RequiemSrcX)");
    }
    if (!effect) bad.push("the event that applies Requiem's strike to the boss is missing");
    else {
      const da = JSON.stringify(effect.actions);
      if (!JSON.stringify(effect.conditions).includes('"RequiemFrozen","=","0"')) bad.push("the strike takes effect only when the freeze is over");
      if (!da.includes('"Enemy","Posture","=","Enemy.Variable(MaxPosture)"')) bad.push("Requiem must fill the boss's posture, so the posture break puts him in the kneeling stun as soon as time resumes");
      if (!da.includes('"Enemy","Health","=","1"')) bad.push("Requiem leaves the boss at 1 HP: the deathblow (F) finishes the life, so the kneel and the mercy choice always happen");
      const bi = cs.events.findIndex(x => x.type === "BuiltinCommonInstructions::Standard" && JSON.stringify(x.actions || []).includes("JustPostureBroken") && JSON.stringify(x.conditions || []).includes("MaxPosture")), ri = cs.events.indexOf(effect);
      if (bi < 0 || bi < ri) bad.push("the posture-break event must run AFTER Requiem takes effect, in the same frame (it is at " + bi + ", the effect at " + ri + ")");
    }
    if (!info || vuln !== 2) bad.push("the boss info events (BossHpFrac, BossVulnerable 1 and 0) are missing");
    if (!clear) bad.push("RequiemFire is never cleared");
    return bad;
  }],

  ["Debug key C in the hub: the hub gates script keeps the debug dodge (gdjs.__soulRushDebugDodge) instead of rewriting LoadoutDodge from the saved loadout every frame (it showed the Flash step for a moment, then went back to the roll); the altar clears the override; the key itself sets it", () => {
    const bad = [], { scenes, sheets } = load();
    const hub = scenes.find(x => x.name === "HUB_Area");
    let gates = "", altar = "";
    walk(hub.events, ev => { if (ev.type === "BuiltinCommonInstructions::JsCode") { const c = codeOf(ev); if (c.includes('get("LoadoutDodge").setString')) gates += c; if (c.includes("progress.loadout = choose(")) altar += c; } });
    if (!gates.includes('setString(gdjs.__soulRushDebugDodge || st.progress.loadout.dodge)')) bad.push("the hub must write LoadoutDodge as the debug override when there is one, else the saved loadout");
    if (!altar.includes("gdjs.__soulRushDebugDodge = null")) bad.push("the altar must clear the debug dodge when the player changes the loadout, or the altar's choice would be ignored");
    const cs = sheets.find(x => x.name === "Combat_Shared"); let dodge = "";
    walk(cs.events, ev => { if (ev.type === "BuiltinCommonInstructions::JsCode" && codeOf(ev).includes("const order = [")) dodge += codeOf(ev); });
    if (!dodge.includes("gdjs.__soulRushDebugDodge = next")) bad.push("debug key C must remember its choice in gdjs.__soulRushDebugDodge");
    return bad;
  }],

  ["Poison stab's padlock: a lock shows just right of the boss's posture bar while StabPoison lasts, follows its place, fade and hiding, snaps shut as it appears, and is removed when the poison ends", () => {
    const code = script("Combat_Shared", "const POWER = {"), bad = [], savedPixi = global.PIXI;
    const Gfx = function () { this.visible = true; this.rects = []; this.alphas = []; this.alpha = 1; this.clear = () => { this.rects = []; this.alphas = []; }; this.lineStyle = (w, c, a) => { if (a !== undefined) this.alphas.push(a); }; this.moveTo = () => {}; this.lineTo = () => {}; this.beginFill = (c, a) => { this.alphas.push(a); }; this.endFill = () => {}; this.drawRect = (x, y, w, h) => { this.rects.push([x, y, w, h]); }; this.drawCircle = () => {}; this.drawEllipse = () => {}; this.drawPolygon = () => {}; this.destroy = () => { this.destroyed = true; }; };
    global.PIXI = Object.assign({}, savedPixi, { Text: function (t) { this.text = t; this.visible = true; }, Graphics: Gfx });
    try {
      const G = vars({ LoadoutSlot1: "poison_stab", LoadoutSlot2: "", LoadoutSlot3: "" });
      const pv = vars({ MaxHealth: 100, Health: 100, ControlsLocked: 0, IsDead: 0, IsDeathblow: 0, IsGrabbed: 0, IsPostureBroken: 0, StabPoison: 0, BossX: 500, BossY: 450, BossVulnerable: 1 });
      const player = obj("Player", { extra: { getVariables: () => pv, getCenterXInScene: () => 400, getScaleX: () => 2.2, getY: () => 500, getZOrder: () => 10 } });
      const B = { x: 450, y: 663, opacity: 255, hidden: false };
      const bar = { getX: () => B.x, getY: () => B.y, getWidth: () => 380, getHeight: () => 22, getOpacity: () => B.opacity, isHidden: () => B.hidden, getLayer: () => "UI" };
      const added = [];
      const gd = { evtTools: { input: { wasKeyJustPressed: () => false, isKeyPressed: () => false } } };
      const scene = { getName: () => "Leaf_Ranger_Fight", getObjects: n => n === "Player" ? [player] : n === "Enemy_Posture_Bar" ? [bar] : [], getElapsedTime: FRAME,
        getLayer: name => ({ getRenderer: () => ({ getRendererObject: () => ({ addChild: c => added.push([name, c]) }) }) }),
        getGame: () => ({ getVariables: () => G, getGameResolutionHeight: () => 720, getGameResolutionWidth: () => 1280 }) };
      const fn = scriptFn(code);
      const run = n => { for (let i = 0; i < n; i++) fn(scene, gd); };
      const lock = () => scene.__powers && scene.__powers.lock;
      // The lock's body: the biggest rect drawn. Its centre and width.
      const body = () => { const r = lock().gfx.rects.slice().sort((a, b) => b[2] * b[3] - a[2] * a[3])[0]; return { x: r[0] + r[2] / 2, y: r[1] + r[3] / 2, w: r[2] }; };
      run(3); if (lock()) bad.push("no padlock without poison");
      pv.get("StabPoison").setNumber(5); run(1);
      if (!lock()) return ["a padlock should appear while the boss is poisoned"];
      const g = lock().gfx, first = body().w;
      if (!added.some(a => a[0] === "UI" && a[1] === g)) bad.push("the padlock is drawn on the bar's own layer (UI)");
      run(40);
      const b = body();
      if (!(b.x > 830 && b.x < 860)) bad.push("the padlock sits just right of the posture bar (it ends at x 830), got x " + Math.round(b.x));
      if (!(Math.abs(b.y - 674) < 14)) bad.push("the padlock is level with the posture bar (middle y 674), got " + Math.round(b.y));
      B.x = 400; run(1); if (!(body().x < 810)) bad.push("the padlock follows the bar when it moves"); B.x = 450;
      if (!(first > body().w + 0.5)) bad.push("the padlock pops as it appears, then settles (first width " + first + ", settled " + body().w + ")");
      B.opacity = 128; run(1); if (Math.max(...g.alphas) > 0.52) bad.push("the padlock fades with the bar");
      B.opacity = 255; B.hidden = true; run(1); if (g.visible) bad.push("a hidden bar hides the padlock"); B.hidden = false;
      scene.__hideBars = true; run(1); if (g.visible) bad.push("__hideBars (the mercy) hides the padlock"); scene.__hideBars = false;
      run(1); if (!g.visible) bad.push("the padlock comes back with the bar");
      pv.get("StabPoison").setNumber(0); run(2);
      if (lock() || !g.destroyed) bad.push("the padlock is removed when the poison ends");
      pv.get("StabPoison").setNumber(5); run(1); if (!lock() || lock().gfx === g) bad.push("a new poison brings a new padlock");
    } finally { global.PIXI = savedPixi; }
    return bad;
  }],

  ["Poison stab (phase 6, the Leaf Ranger's kill power): R is refused when he cannot be hurt or is out of range (no cooldown spent); otherwise (no animation and no lock: the player stays free) a green charge over his head, an arrow driven in at about 0.18 s (StabFire once), a cooldown of 14 s; a boss that cannot be hurt at the strike takes nothing; the poison shows (drips and a countdown) while StabPoison lasts; the events do a small hit, hold the posture regen timer at zero every frame and count down", () => {
    const code = script("Combat_Shared", "const POWER = {"), bad = [], savedPixi = global.PIXI, texts = [], gfx = [];
    global.PIXI = Object.assign({}, savedPixi, { Text: function (s) { this.text = s; this.x = 0; this.y = 0; this.visible = true; texts.push(this); }, Graphics: function () { this.visible = true; this.cur = null; this.lines = []; this.circles = 0; this.maxCircles = 0; this.history = []; this.clear = () => { if (this.lines.length) this.history.push(this.lines); this.lines = []; this.circles = 0; }; this.lineStyle = () => {}; this.moveTo = (x, y) => { this.cur = [x, y]; }; this.lineTo = (x, y) => { this.lines.push([this.cur, [x, y]]); this.cur = [x, y]; }; this.beginFill = () => {}; this.endFill = () => {}; this.drawCircle = () => { this.circles++; this.maxCircles = Math.max(this.maxCircles, this.circles); }; this.destroy = () => { this.destroyed = true; }; gfx.push(this); } });
    try {
      const make = over => {
        const G = vars({ LoadoutSlot1: "poison_stab", LoadoutSlot2: "", LoadoutSlot3: "" });
        const pv = vars(Object.assign({ MaxHealth: 100, Health: 100, ControlsLocked: 0, IsDead: 0, IsDeathblow: 0, IsGrabbed: 0, IsPostureBroken: 0, StabFire: 0, StabPoison: 0, StabRange: 420, StabSrcX: 0, BossX: 500, BossY: 450, BossVulnerable: 1 }, over));
        const player = obj("Player", { extra: { getVariables: () => pv, getCenterXInScene: () => 400, getScaleX: () => 2.2, getY: () => 500, getZOrder: () => 10 } });
        let pressed = new Set();
        const gd = { evtTools: { input: { wasKeyJustPressed: (s, k) => pressed.has(k), isKeyPressed: () => false } } };
        const root = { addChild() {} };
        const scene = { getName: () => "Leaf_Ranger_Fight", getObjects: n => n === "Player" ? [player] : [], getElapsedTime: FRAME, getLayer: layerOf(root),
          getGame: () => ({ getVariables: () => G, getGameResolutionHeight: () => 720, getGameResolutionWidth: () => 1280 }) };
        const fn = scriptFn(code);
        const frame = k => { pressed = new Set(k || []); fn(scene, gd); pressed = new Set(); };
        return { frame, run: n => { for (let i = 0; i < n; i++) frame(); }, n: k => pv.get(k).getAsNumber(), pv, active: () => !!(scene.__powers && scene.__powers.stab) };
      };
      const refused = (over, label) => { const s = make(over); s.run(2); s.frame(["r"]); const started = s.active(); s.run(90); if (started || s.n("StabFire") !== 0) bad.push(label + ": Poison stab must be refused"); return s; };
      let s = refused({ BossVulnerable: 0 }, "an invulnerable boss"); refused({ BossX: 900 }, "a boss 500 px away (the range is 420)");
      s = make({ BossX: 750 }); s.run(2); s.frame(["r"]); if (!s.active()) bad.push("Poison stab is semi-ranged: a boss 350 px away is in reach");
      // A refused try spends no cooldown.
      s = make({ BossX: 900 }); s.run(2); s.frame(["r"]); s.pv.get("BossX").setNumber(500); s.frame(["r"]); if (!s.active()) bad.push("a refused try must not start the cooldown");
      // The sequence: no lock (the player can act the whole time), a charge over his head, the strike at about 0.18 s.
      s = make(); s.run(2); s.frame(["r"]);
      let strikeAt = -1, fires = 0, lockedEver = s.n("ControlsLocked") !== 0, charged = false;
      for (let f = 1; f <= 120; f++) { s.frame(); if (s.n("StabFire") === 1) { fires++; if (strikeAt < 0) strikeAt = f / 60; if (s.n("StabSrcX") !== 400) bad.push("the strike says where the player stood"); s.pv.get("StabFire").setNumber(0); } if (s.n("ControlsLocked") !== 0) lockedEver = true; if (f === 7) charged = gfx.some(g => g.maxCircles >= 5 && !g.destroyed); }
      if (strikeAt < 0.1 || strikeAt > 0.3) bad.push("the arrow lands about 0.18 s in, landed at " + strikeAt);
      if (fires !== 1) bad.push("one stab is one strike, got " + fires);
      if (lockedEver) bad.push("the stab must not lock the player (no animation, option 1): he can attack, deflect and dash during it");
      if (!charged) bad.push("a green charge (an orb of several circles) should show over his head before the arrow fires");
      if (s.active()) bad.push("the sequence ends by itself once the arrow has dissolved");
      if (gfx.length < 1 || !gfx.some(g => g.destroyed)) bad.push("the arrow graphic is drawn and cleaned up");
      { const flight = gfx.find(g => g.history && g.history.length && g.history[0].length >= 3), first = flight && flight.history[0][0], headTop = 500 + 44 * 2.2;
        if (!first) bad.push("the flying arrow was never drawn");
        else {
          if (!(first[1][1] < headTop - 40)) bad.push("the arrow is fired from above the player's head (its tip on the first frame is higher than the top of his head), its tip starts at y " + Math.round(first[1][1]) + ", his head top is at " + Math.round(headTop));
          const len = Math.hypot(first[1][0] - first[0][0], first[1][1] - first[0][1]); if (Math.abs(len - 63) > 1) bad.push("the arrow is 63 px long (10% shorter than 70), is " + Math.round(len));
        }
        // It DISSOLVES on landing into motes (a burst of circles), and is not left in the boss.
        const burst = Math.max(...gfx.map(g => g.maxCircles || 0)); if (burst < 18) bad.push("the landed arrow should dissolve into a burst of motes (about 20 circles in a frame), the most seen was " + burst);
        if (flight && flight.lines.length) bad.push("the arrow must not stay drawn once it has landed (it dissolves)");
      }
      // A boss lower than the start of the arrow: it comes DOWN at him (a declining angle), the reverse of the old chest-level upward shot.
      { const d = make({ BossY: 700 }); d.run(2); d.frame(["r"]); d.run(60); const fl = gfx.filter(g => g.history && g.history.length && g.history[0].length >= 3).pop(), ln = fl && fl.history[0][0]; if (!ln || !(ln[1][1] > ln[0][1])) bad.push("the arrow descends toward the boss (its tip lower than its tail)"); }
      // The cooldown: 7 s.
      s.frame(["r"]); if (s.active()) bad.push("Poison stab has a cooldown");
      s.run(60 * 7); s.frame(["r"]); if (!s.active()) bad.push("Poison stab works again after 7 s");
      // A boss that becomes invulnerable before the strike takes nothing.
      s = make(); s.run(2); s.frame(["r"]); s.pv.get("BossVulnerable").setNumber(0); s.run(60); if (s.n("StabFire") !== 0) bad.push("a boss that cannot be hurt at the strike takes nothing");
      // Dead: the lock is not left on (death owns it).
      s = make(); s.run(2); s.frame(["r"]); s.run(5); s.pv.get("IsDead").setNumber(1); s.run(3); if (s.n("StabFire") !== 0) bad.push("a dead player's stab must not strike");
      // The poison's look: a countdown while it lasts, hidden when it is over.
      s = make({ StabPoison: 4.2 }); s.run(3);
      const txt = texts.filter(x => /POISON/.test(x.text)).pop();
      if (!txt || !/POISON +4\.\d s/.test(txt.text)) bad.push("a poison countdown shows while StabPoison lasts, got " + JSON.stringify(txt && txt.text));
      s.run(60); { const fxg = gfx.filter(g => g.maxCircles > 0).pop(); if (!fxg || fxg.maxCircles < 8) bad.push("the poison shows a soft aura (4 circles) and rising spores (more circles over time), the most seen was " + (fxg && fxg.maxCircles)); if (fxg && fxg.history.some(h => h.length)) bad.push("no arrow is left stuck in the boss any more (the poison is aura and spores)"); }
      s.pv.get("StabPoison").setNumber(0); s.run(2); if (txt && txt.visible) bad.push("the countdown hides when the poison is over");
      // Debug U: no cooldown (as often as you like); a stab cannot start while one is going.
      s = make(); s.run(2); s.frame(["u"]); s.frame(["r"]); s.run(90); s.frame(["r"]); if (!s.active()) bad.push("with debug U Poison stab has no cooldown");
      s = make(); s.run(2); s.frame(["u"]); s.frame(["r"]); s.run(3); s.frame(["r"]); let locks = 0; for (let f = 0; f < 120; f++) { s.frame(); if (s.n("StabFire") === 1) { locks++; s.pv.get("StabFire").setNumber(0); } } if (locks !== 1) bad.push("a second R during a stab must not start another one (even with debug U), strikes: " + locks);
    } finally { global.PIXI = savedPixi; }
    // The events.
    const { sheets } = load(), cs = sheets.find(x => x.name === "Combat_Shared"); let hit = null, tick = null, clear = null, regen = -1, tickAt = -1;
    cs.events.forEach((ev, i) => {
      const c = JSON.stringify(ev.conditions || []), a = JSON.stringify(ev.actions || []);
      if (ev.type === "BuiltinCommonInstructions::Standard" && c.includes('"StabFire","=","1"') && a.includes("StabPoisonTime")) hit = ev;
      if (ev.type === "BuiltinCommonInstructions::Standard" && c.includes('"StabPoison",">","0"')) { tick = ev; tickAt = i; }
      if (ev.type === "BuiltinCommonInstructions::Standard" && c.includes('"StabFire","=","1"') && a.includes('"StabFire","=","0"')) clear = ev;
      if (ev.type === "BuiltinCommonInstructions::Comment" && String(ev.comment).startsWith("Enemy posture recovers")) regen = i;
    });
    if (!hit) bad.push("the Poison stab hit event is missing");
    else {
      const hj = JSON.stringify(hit.actions), j = JSON.stringify(hit.events || []), c = JSON.stringify(hit.conditions);
      if (!c.includes("Invulnerable")) bad.push("the stab skips an invulnerable boss");
      if (!hj.includes("StabDamageMult") || hj.includes('"Posture"')) bad.push("a small hit: StabDamageMult of his damage, HP only, never posture");
      if (hj.includes("HitStop")) bad.push("no hit-stop freeze frame in the stab's hit (the player keeps fighting while the arrow lands); the shake stays");
      if ((j.split("Sfx/hits/hit_").length - 1) !== 5 || !j.includes("BloodSprite") || !j.includes("StabSrcX")) bad.push("the stab has the player's hit sounds and blood, from where he stood (StabSrcX)");
    }
    if (!tick) bad.push("the poison event (holds the posture regen timer) is missing");
    else {
      const tj = JSON.stringify(tick.actions);
      if (!tj.includes('"Enemy","\\"PostureRegenTimer\\""') && !(tj.includes("ResetObjectTimer") && tj.includes("PostureRegenTimer"))) bad.push("the poison holds the enemy's PostureRegenTimer at zero every frame");
      if (!tj.includes('"StabPoison","-","TimeDelta()"')) bad.push("the poison counts down");
      if (!(tickAt < regen)) bad.push("the poison event must run BEFORE the posture regen event (it is at " + tickAt + ", the regen at " + regen + "), or the regen timer is checked before it is held");
    }
    if (!clear) bad.push("StabFire is never cleared");
    return bad;
  }],

  ["Bloom (phase 6, the Leaf Ranger's mercy gift): R calls an arrow from the top of the screen, at a slant from the side away from the boss, onto the spot where the player stood (no lock), and it flowers; standing in the patch for its whole BloomTime heals exactly BloomHealHP HP whatever the max HP, outside it nothing; sacrificed HP is never mended and what is mended leaves the rally pool; refused at full HP or while a patch is out (no cooldown spent); a 20 s cooldown; the patch is cleaned up", () => {
    const code = script("Combat_Shared", "const POWER = {"), bad = [];
    if (!require("../powers/powers.js").POWERS.find(p => p.id === "bloom").built) bad.push("Bloom must be built in the registry");
    const project = JSON.parse(require("fs").readFileSync(require("path").join(__dirname, "..", "..", "Soul Rush.json"), "utf8"));
    const art = project.objects.find(o => o.name === "Player_Bloom");
    if (!art || !["Grow", "Fly"].every(n => art.animations.some(a => a.name === n))) bad.push("the global object Player_Bloom with Grow and Fly is missing");
    const make = over => {
      const G = vars({ LoadoutSlot1: "bloom", LoadoutSlot2: "", LoadoutSlot3: "" });
      const pv = vars(Object.assign({ MaxHealth: 100, Health: 40, PendingRally: 0, SacrificedOwed: 0, BloomHealHP: 25, BloomTime: 6, BloomRadius: 90, ControlsLocked: 0, IsDead: 0, IsDeathblow: 0, IsGrabbed: 0, IsPostureBroken: 0, StabPoison: 0, BossX: 700 }, over));
      let x = 400; const made = [];
      const player = obj("Player", { extra: { getVariables: () => pv, getCenterXInScene: () => x, getScaleX: () => 2.2, getY: () => 500, getZOrder: () => 10 } });
      let pressed = new Set();
      const gd = { evtTools: { input: { wasKeyJustPressed: (sc, k) => pressed.has(k), isKeyPressed: () => false } } };
      const scene = { getName: () => "Samurai_Fight", getObjects: n => n === "Player" ? [player] : [], getElapsedTime: FRAME, getLayer: () => ({ getCameraY: () => 360, getCameraZoom: () => 1, getRenderer: () => ({ getRendererObject: () => ({ addChild() {} }) }) }),
        getGame: () => ({ getVariables: () => G, getGameResolutionHeight: () => 720, getGameResolutionWidth: () => 1280 }),
        createObject: n => { const o = { name: n, x: 0, y: 0, angle: 0, anim: "", deleted: false, setAngle(v) { this.angle = v; }, tip() { const a = this.angle * Math.PI / 180; return [this.x - 50 * Math.sin(a), this.y - 50 * (1 - Math.cos(a))]; }, setAnimationName(a) { this.anim = a; }, setX(v) { this.x = v; }, setY(v) { this.y = v; }, setZOrder() {}, setOpacity() {}, deleteFromScene() { this.deleted = true; } }; made.push(o); return o; } };
      const fn = scriptFn(code);
      const frame = k => { pressed = new Set(k || []); fn(scene, gd); pressed = new Set(); };
      return { frame, run: n => { for (let i = 0; i < n; i++) frame(); }, n: k => pv.get(k).getAsNumber(), set: (k, v) => pv.get(k).setNumber(v), pv, made, move: v => { x = v; }, active: () => !!(scene.__powers && scene.__powers.bloom) };
    };
    // At full HP, or with only sacrificed HP missing, it is refused and spends nothing.
    let s = make({ Health: 100 }); s.run(2); s.frame(["r"]); if (s.active()) bad.push("Bloom at full HP must be refused");
    s.set("Health", 50); s.frame(["r"]); if (!s.active()) bad.push("a refused Bloom must not start the cooldown");
    s = make({ Health: 70, SacrificedOwed: 30 }); s.run(2); s.frame(["r"]); if (s.active()) bad.push("with only sacrificed HP missing there is nothing to mend");
    // The arrival: from above the top edge of the screen, from the side away from the boss, pointing along its way; no lock and no healing in flight; then 25 HP over 6 s.
    s = make(); s.run(2); s.frame(["r"]);
    const feet = 500 + 80 * 2.2, art1 = s.made[0];
    if (!art1 || art1.name !== "Player_Bloom" || art1.anim !== "Fly") bad.push("the arrow should appear as Fly, got " + JSON.stringify(art1 && [art1.name, art1.anim]));
    const first = art1.tip(); if (!(first[1] < 30 && first[0] < 300)) bad.push("with the boss to the right it should start at the top of the screen, well to the left, tip at " + first.map(Math.round));
    if (!(art1.angle < -10 && art1.angle > -25)) bad.push("it should point down and to the right, a slight slant, got " + art1.angle);
    s.move(520); s.run(12); const mid1 = art1.tip(), line = Math.atan2(mid1[0] - first[0], mid1[1] - first[1]) * 180 / Math.PI;
    if (Math.abs(line + art1.angle) > 0.1) bad.push("it should fly the way it points, flew at " + line.toFixed(1) + " deg while turned " + art1.angle.toFixed(1));
    if (s.n("Health") !== 40 || art1.anim !== "Fly") bad.push("no healing before the arrow is in the ground");
    s.move(400); s.run(26); const down = art1.tip(); if (art1.anim !== "Grow" || art1.angle !== 0 || Math.abs(down[0] - 400) > 0.5 || Math.abs(down[1] - feet) > 0.5) bad.push("it should land upright where he stood at the press (not follow him) and flower, got " + art1.anim + " " + art1.angle + " at " + down.map(Math.round));
    if (s.n("ControlsLocked") !== 0) bad.push("Bloom must not lock the player");
    const mid = s.n("Health"); if (!(mid > 40.5 && mid < 43)) bad.push("the healing is slow: after about 0.3 s in the patch HP should be a little over 40, got " + mid);
    s.run(60 * 7); if (Math.abs(s.n("Health") - 65) > 0.01) bad.push("a whole patch heals exactly 25 HP (40 to 65), got " + s.n("Health").toFixed(2));
    if (s.active() || !art1.deleted) bad.push("the patch must end by itself and delete its arrow");
    // With the boss on the left it comes from the right.
    s = make({ BossX: 100 }); s.run(2); s.frame(["r"]); if (!(s.made[0].angle > 10 && s.made[0].tip()[0] > 500)) bad.push("with the boss to the left it should come from the right, got " + s.made[0].angle + " at " + s.made[0].tip().map(Math.round));
    // A lowered max HP (curse, brands) does not shrink it: 25 HP all the same.
    s = make({ MaxHealth: 70, Health: 20 }); s.run(2); s.frame(["r"]); s.run(60 * 7); if (Math.abs(s.n("Health") - 45) > 0.01) bad.push("at 70 max HP a whole patch must still heal 25 (20 to 45), got " + s.n("Health").toFixed(2));
    // Outside the patch nothing; stepping back in heals again.
    s = make(); s.run(2); s.frame(["r"]); s.move(400 + 91); s.run(60); if (s.n("Health") !== 40) bad.push("outside the patch (91 px away) nothing heals, got " + s.n("Health"));
    s.move(400 - 89); s.run(60); if (!(s.n("Health") > 43)) bad.push("back inside (89 px) it heals again, got " + s.n("Health"));
    // Sacrificed HP stays gone: 100 max, 30 owed, from 60 it can mend only to 70.
    s = make({ Health: 60, SacrificedOwed: 30 }); s.run(2); s.frame(["r"]); s.run(60 * 7); if (Math.abs(s.n("Health") - 70) > 0.01) bad.push("Bloom must stop at max HP less the sacrificed HP (70), got " + s.n("Health"));
    // What is mended leaves the rally pool: HP 40, 55 waiting to be rallied, 5 owed: the pool shrinks as he heals so both together never pass 95.
    s = make({ Health: 40, PendingRally: 55, SacrificedOwed: 5 }); s.run(2); s.frame(["r"]); s.run(60 * 7);
    if (s.n("Health") + s.n("PendingRally") > 95.01) bad.push("healed HP must come out of the rally pool: HP " + s.n("Health").toFixed(1) + " + pool " + s.n("PendingRally").toFixed(1));
    // A full refill (a deathblow, a new life) clears what is owed; and it is never more than what is missing.
    s = make({ Health: 100, SacrificedOwed: 30 }); s.run(2); if (s.n("SacrificedOwed") !== 0) bad.push("a full refill must clear the sacrificed HP owed");
    s = make({ Health: 90, SacrificedOwed: 30 }); s.run(2); if (s.n("SacrificedOwed") !== 10) bad.push("no more can be owed than is missing, got " + s.n("SacrificedOwed"));
    // One patch at a time, a 10 s cooldown, and nothing left after a death.
    s = make({ Health: 10 }); s.run(2); s.frame(["r"]); s.run(60 * 8); s.frame(["r"]); if (s.active()) bad.push("Bloom has a cooldown");
    s.run(60 * 3); s.frame(["r"]); if (!s.active()) bad.push("Bloom works again after 10 s");
    s.run(30); s.pv.get("IsDead").setNumber(1); const at = s.n("Health"); s.run(3); if (s.active() || !s.made[s.made.length - 1].deleted || s.n("Health") !== at) bad.push("a death ends the patch and removes it");
    // Debug U: plantable at full HP (to look at it), but still one patch at a time.
    s = make({ Health: 100 }); s.run(2); s.frame(["u"]); s.frame(["r"]); s.run(5); s.frame(["r"]); if (!s.active() || s.made.length !== 1) bad.push("debug U allows Bloom at full HP, one patch at a time; patches made: " + s.made.length);
    return bad;
  }],

  ["Berserk (phase 6, the Bladekeeper's kill power): R pays 15% of max HP as sacrificed HP (not under the 20% floor) for 8 s with no deflecting and no early end; sword and lunge hits take 1.4x health and never more posture; the Samurai's Thousand Cuts breaks it and it cannot start during them; a hit wins back more rally, never past the pool or max HP; it ends with its time, a death or a lost life, and deflecting comes back; 25 s cooldown", () => {
    const code = script("Combat_Shared", "const POWER = {"), bad = [];
    if (!require("../powers/powers.js").POWERS.find(p => p.id === "berserk").built) bad.push("Berserk must be built in the registry");
    const make = over => {
      const G = vars({ LoadoutSlot1: "berserk", LoadoutSlot2: "", LoadoutSlot3: "" });
      const pv = vars(Object.assign({ MaxHealth: 100, Health: 100, SacrificeHP: 0, SacrificedOwed: 0, Lives: 5, BerserkLeft: 0, BerserkTime: 8, BerserkCost: 0.15, BerserkFloor: 0.2,
        DeflectDisabled: 0, DeflectQueued: 0, DeflectPressed: 0, IsDeflecting: 0, ControlsLocked: 0, IsDead: 0, IsDeathblow: 0, IsGrabbed: 0, IsPostureBroken: 0, StabPoison: 0 }, over));
      const boss = vars({ AIState: "Idle" });
      let color = "255;255;255";
      const player = obj("Player", { extra: { getVariables: () => pv, getScaleX: () => 2.2, setColor: c => { color = c; } } });
      let pressed = new Set();
      const gd = { evtTools: { input: { wasKeyJustPressed: (sc, k) => pressed.has(k), isKeyPressed: () => false } } };
      const scene = { getName: () => "Samurai_Fight", getObjects: n => n === "Player" ? [player] : n === "Samurai_NPC" ? [{ getVariables: () => boss }] : [], getElapsedTime: FRAME,
        getLayer: () => ({ getRenderer: () => ({ getRendererObject: () => ({ addChild() {} }) }) }), getGame: () => ({ getVariables: () => G, getGameResolutionHeight: () => 720 }) };
      const fn = scriptFn(code);
      const frame = k => { pressed = new Set(k || []); fn(scene, gd); pressed = new Set(); };
      return { boss: v => boss.get("AIState").setString(v), frame, run: n => { for (let i = 0; i < n; i++) frame(); }, n: k => pv.get(k).getAsNumber(), b: k => pv.get(k).getAsBoolean(), set: (k, v) => pv.get(k).setNumber(v), pv, color: () => color, msg: () => scene.__powers.msg };
    };
    // The cast: the price, the time, no deflecting, red.
    let s = make(); s.run(2); s.frame(["r"]);
    if (s.n("SacrificeHP") !== 15) bad.push("Berserk should cost 15 of 100 max HP as sacrificed HP, got " + s.n("SacrificeHP"));
    if (!(s.n("BerserkLeft") > 7.9 && s.n("BerserkLeft") <= 8)) bad.push("it should run for 8 s, got " + s.n("BerserkLeft"));
    if (!s.b("DeflectDisabled")) bad.push("no deflecting while it is on");
    if (s.color() === "255;255;255") bad.push("he should be tinted while it is on");
    if (s.n("ControlsLocked") !== 0) bad.push("it must not lock the player");
    // A saved deflect press is dropped and a press says why; R again neither ends it nor pays again (no early end).
    s.pv.get("DeflectQueued").setBoolean(true); s.pv.get("DeflectDisabled").setBoolean(false); s.pv.get("DeflectPressed").setBoolean(true); s.frame();
    if (s.b("DeflectQueued") || !s.b("DeflectDisabled") || !/No deflecting/.test(s.msg())) bad.push("a deflect press in Berserk must be dropped, with a message");
    s.pv.get("DeflectPressed").setBoolean(false);
    s.pv.get("SacrificeHP").setNumber(0); s.run(60); s.frame(["r"]); if (s.n("SacrificeHP") !== 0 || !(s.n("BerserkLeft") > 6)) bad.push("there is no early end and no second cast while it runs");
    // About 8 s in all, then everything is given back.
    s.run(60 * 6.8); if (!(s.n("BerserkLeft") > 0)) bad.push("it ended early, before 8 s");
    s.run(30); if (s.n("BerserkLeft") !== 0 || s.b("DeflectDisabled") || s.color() !== "255;255;255") bad.push("after 8 s it must end: time 0, deflecting back, the tint gone");
    // 12 s from the press.
    s.run(60 * 3); s.frame(["r"]); if (s.n("BerserkLeft") !== 0) bad.push("Berserk has a 12 s cooldown (worked again after about 11 s)");
    s.run(60 * 1); s.frame(["r"]); if (!(s.n("BerserkLeft") > 7)) bad.push("Berserk should work again after 12 s");
    // A death or a lost life ends it.
    s.run(30); s.set("Lives", 4); s.frame(); if (s.n("BerserkLeft") !== 0 || s.b("DeflectDisabled")) bad.push("losing a life must end it");
    s = make(); s.run(2); s.frame(["r"]); s.pv.get("IsDead").setNumber(1); s.frame(); if (s.n("BerserkLeft") !== 0 || s.b("DeflectDisabled")) bad.push("a death must end it");
    // Too weak (30 - 15 < 20), or in the middle of a deflect: refused, nothing spent, no cooldown.
    s = make({ Health: 30 }); s.run(2); s.frame(["r"]); if (s.n("BerserkLeft") !== 0 || s.n("SacrificeHP") !== 0) bad.push("too weak must be refused");
    s.set("Health", 100); s.frame(["r"]); if (!(s.n("BerserkLeft") > 7)) bad.push("a refusal must not start the cooldown");
    s = make({ IsDeflecting: 1 }); s.run(2); s.frame(["r"]); if (s.n("BerserkLeft") !== 0 || s.n("SacrificeHP") !== 0) bad.push("it must not start in the middle of a deflect");
    // The Samurai's Thousand Cuts breaks it as it starts, and it cannot be started during them (nothing spent).
    s = make(); s.run(2); s.frame(["r"]); s.run(30); s.boss("Ultimate"); s.frame();
    if (s.n("BerserkLeft") !== 0 || s.b("DeflectDisabled") || s.color() !== "255;255;255" || !/Thousand Cuts/.test(s.msg())) bad.push("the Thousand Cuts must break the Berserk and give deflecting back");
    s = make(); s.boss("Ultimate"); s.run(2); s.frame(["r"]); if (s.n("BerserkLeft") !== 0 || s.n("SacrificeHP") !== 0) bad.push("it must not start during the Thousand Cuts");
    s.boss("Aggressive"); s.frame(["r"]); if (!(s.n("BerserkLeft") > 7)) bad.push("after the Thousand Cuts it works (no cooldown spent by the refusal)");
    // The hit event: the extra damage and rally are child events of the player's hit.
    const { sheets } = load(), cs = sheets.find(x => x.name === "Combat_Shared");
    let hit = null; walk(cs.events, e => { if (!hit && e.type === "BuiltinCommonInstructions::Standard" && JSON.stringify(e.conditions || []).includes("HasHitThisSwing") && JSON.stringify(e.actions || []).includes("JustHitByPlayer")) hit = e; });
    if (!hit) return bad.concat(["the player's hit event was not found"]);
    const swing = (left, lunging, P, E) => {
      const num = x => Number(new Function("P", "E", "min", "return (" + x.replace(/Player\.Variable\((\w+)\)/g, "P.$1").replace(/Enemy\.Variable\((\w+)\)/g, "E.$1") + ");")(P, E, Math.min));
      const holds = c => {
        const [who, name, op, v] = c.parameters, box = who === "Enemy" ? E : P;
        if (c.type.value === "BooleanObjectVariable") return name === "IsLunging" ? lunging : true;
        if (c.type.value === "NumberObjectVariable") return op === ">" ? box[name] > num(v) : box[name] === num(v);
        return false;
      };
      P.BerserkLeft = left;
      const apply = a => {
        const [who, name, op, v] = a.parameters, box = who === "Enemy" ? E : P;
        if (a.type.value !== "SetNumberObjectVariable" || !["Health", "PendingRally", "Posture"].includes(name)) return;
        box[name] = op === "=" ? num(v) : op === "+" ? box[name] + num(v) : box[name] - num(v);
      };
      hit.actions.forEach(apply);
      const run = list => { for (const e of list) if (e.type === "BuiltinCommonInstructions::Standard") {
        const t = JSON.stringify(e.conditions || []);
        if (t.includes("CompareNumbers") || t.includes("HitSoundRoll")) continue;          // (blood and sounds)
        if ((e.conditions || []).every(holds)) { e.actions.forEach(apply); run(e.events || []); }
      } };
      run(hit.events);
    };
    const fresh = () => [{ AttackDamage: 10, LungeBonusDamage: 6, PostureDamage: 8, BerserkDamageMult: 1.4, BerserkRallyBonus: 0.25, Health: 40, MaxHealth: 100, PendingRally: 20, MaxRally: 20 }, { Health: 200, Posture: 0, MeleeDamagesPosture: 1 }];
    for (const [left, lunging, dmg, healed, label] of [[0, false, 10, 5, "a plain hit"], [3, false, 14, 10, "a Berserk hit"], [0, true, 16, 5, "a plain lunge"], [3, true, 22.4, 10, "a Berserk lunge"]]) {
      const [P, E] = fresh(); swing(left, lunging, P, E);
      if (Math.abs(200 - E.Health - dmg) > 1e-9) bad.push(label + " should take " + dmg + " health, took " + (200 - E.Health));
      if (E.Posture !== 8) bad.push(label + " must add the usual posture (8), added " + E.Posture);
      if (P.Health !== 40 + healed || P.PendingRally !== 20 - healed) bad.push(label + " should win back " + healed + " rally HP, got HP " + P.Health + ", pool " + P.PendingRally);
    }
    let [P, E] = fresh(); P.PendingRally = 7; swing(3, false, P, E); if (P.Health !== 47 || P.PendingRally !== 0) bad.push("Berserk rally must not win back more than the pool holds, got HP " + P.Health + ", pool " + P.PendingRally);
    [P, E] = fresh(); P.Health = 97; swing(3, false, P, E); if (P.Health !== 100) bad.push("Berserk rally must stop at max HP, got " + P.Health);
    return bad;
  }],

  ["Petal step (the Samurai's bonus): R leaves his petals where he stood and he re-forms fast behind the boss, facing it, untouchable on the way; a wall behind puts him on his own side; the boss is asked to flinch once; not in Berserk, nor in the middle of any action; 18 s cooldown; a death cleans it up", () => {
    const code = script("Combat_Shared", "const POWER = {"), bad = [];
    if (!require("../powers/powers.js").POWERS.find(p => p.id === "petal_step").built) bad.push("Petal step must be built in the registry");
    const project = JSON.parse(require("fs").readFileSync(require("path").join(__dirname, "..", "..", "Soul Rush.json"), "utf8"));
    const art = project.objects.find(o => o.name === "Player_Petals");
    if (!art || !art.animations.some(a => a.name === "Burst")) bad.push("the global object Player_Petals with Burst is missing");
    const make = (over, walls, startX) => {
      const G = vars({ LoadoutSlot1: "petal_step", LoadoutSlot2: "", LoadoutSlot3: "" });
      const pv = vars(Object.assign({ MaxHealth: 100, Health: 100, BerserkLeft: 0, BossX: 600, BossY: 450, BossVulnerable: 1, PetalFire: 0, PetalGap: 90, PlayerHits: 0, ControlsLocked: 0, IsDead: 0, IsDeathblow: 0, IsGrabbed: 0,
        IsPostureBroken: 0, RespawnIframe: 0, StabPoison: 0, SacrificeHP: 0 }, over));
      let x = startX === undefined ? 400 : startX, flipped = false, anim = "Player_Attack", op = 255;
      const player = obj("Player", { extra: { getVariables: () => pv, getCenterXInScene: () => x, getX: () => x - 60, setX: v => { x = v + 60; }, getY: () => 500, getScaleX: () => 2.2, getZOrder: () => 10,
        getHitBoxes: () => [{ vertices: [[x - 20, 520], [x + 20, 520], [x + 20, 660], [x - 20, 660]] }], isFlippedX: () => flipped, flipX: v => { flipped = v; }, setAnimationName: n => { anim = n; }, setOpacity: v => { op = v; } } });
      const wallObjs = (walls || []).map(([l, r]) => ({ getHitBoxes: () => [{ vertices: [[l, 0], [r, 0], [r, 720], [l, 720]] }] }));
      let pressed = new Set(); const made = [];
      const gd = { evtTools: { input: { wasKeyJustPressed: (sc, k) => pressed.has(k), isKeyPressed: () => false } } };
      const scene = { getName: () => "Leaf_Ranger_Fight", getObjects: n => n === "Player" ? [player] : n === "Invisible_Wall" ? wallObjs : [], getElapsedTime: FRAME,
        getLayer: () => ({ getRenderer: () => ({ getRendererObject: () => ({ addChild() {} }) }) }), getGame: () => ({ getVariables: () => G, getGameResolutionHeight: () => 720 }),
        createObject: n => { const o = { name: n, x: 0, y: 0, anim: "", deleted: false, flip: null, setAnimationName(a) { this.anim = a; }, setScale() {}, flipX(v) { this.flip = v; }, setX(v) { this.x = v; }, setY(v) { this.y = v; }, setZOrder() {}, deleteFromScene() { this.deleted = true; } }; made.push(o); return o; } };
      const fn = scriptFn(code);
      const frame = k => { pressed = new Set(k || []); fn(scene, gd); pressed = new Set(); };
      return { frame, run: n => { for (let i = 0; i < n; i++) frame(); }, n: k => pv.get(k).getAsNumber(), b: k => pv.get(k).getAsBoolean(), pv, made, x: () => x, flip: () => flipped, anim: () => anim, op: () => op, active: () => !!scene.__powers.petal, msg: () => scene.__powers.msg };
    };
    // Boss to the right: he goes past it, faces back left; petals stay where he was; unseen, then back and free well within half a second.
    let s = make(); s.run(2); s.frame(["r"]);
    const cloud = s.made[0];
    if (!cloud || cloud.name !== "Player_Petals" || cloud.anim !== "Burst" || cloud.x !== 340 || cloud.y !== 500) bad.push("his petals should stay where he stood, got " + JSON.stringify(cloud && [cloud.name, cloud.anim, cloud.x, cloud.y]));
    if (s.op() !== 0 || !s.b("ControlsLocked") || !s.b("IsGrabbed") || !s.b("RespawnIframe")) bad.push("at once he is unseen, locked and untouchable");
    if (s.n("PetalFire") !== 1) bad.push("the boss should be asked to flinch at once");
    s.run(8); if (s.x() !== 690 || s.flip() !== true || s.anim() !== "Player_Petal_Gather" || s.op() !== 255) bad.push("he should re-form 90 px behind the boss, facing it, got x " + s.x() + " flipped " + s.flip() + " " + s.anim() + " opacity " + s.op());
    s.run(16); if (s.b("ControlsLocked") || s.b("IsGrabbed") || s.b("RespawnIframe") || s.anim() !== "Player_Idle") bad.push("within half a second he must be free, idle and hittable again, got " + s.anim());
    if (cloud.deleted) bad.push("the petals he left should fade slowly: still there after 0.4 s");
    s.run(80); if (!cloud.deleted || s.active()) bad.push("the petals must be gone after their fade");
    // From the right of the boss he ends on its left, facing right.
    s = make({}, [], 800); s.run(2); s.frame(["r"]); s.run(30); if (s.x() !== 510 || s.flip() !== false) bad.push("from the right he should end on the left facing right, got " + s.x() + " " + s.flip());
    // A wall behind the boss: beside it on his own side.
    s = make({}, [[640, 704]]); s.run(2); s.frame(["r"]); s.run(30); if (s.x() !== 510 || s.flip() !== false) bad.push("with a wall behind the boss he should come out on his own side, got " + s.x());
    // Respawn invulnerability he already had stays on.
    s = make({ RespawnIframe: 1 }); s.run(2); s.frame(["r"]); s.run(30); if (!s.b("RespawnIframe")) bad.push("it must not cancel respawn invulnerability that was already on");
    // Never over another action: refused, the action untouched, no cooldown spent.
    for (const doing of ["IsAttacking", "AllowCombo", "IsLunging", "IsRolling", "IsDeflecting", "IsHurt", "IsRooted"]) {
      s = make({ [doing]: 1 }); s.run(2); s.frame(["r"]);
      if (s.active() || s.b("ControlsLocked") || !s.b(doing) || s.op() !== 255 || s.x() !== 400 || !/Too busy/.test(s.msg())) bad.push("it must not start while " + doing + " (" + s.msg() + ")");
      s.pv.get(doing).setBoolean(false); s.frame(["r"]); if (!s.active()) bad.push("once " + doing + " is over it should work at once");
    }
    // Berserk and cooldown.
    s = make({ BerserkLeft: 5 }); s.run(2); s.frame(["r"]); if (s.active() || !/Berserk/.test(s.msg())) bad.push("no Petal step in Berserk");
    s.pv.get("BerserkLeft").setNumber(0); s.frame(["r"]); if (!s.active()) bad.push("the refusal must not spend the cooldown");
    s.run(60 * 8); s.frame(["r"]); if (s.active()) bad.push("Petal step has a 9 s cooldown");
    s.run(60 * 2); s.frame(["r"]); if (!s.active()) bad.push("Petal step works again after 9 s");
    // A death on the way: cleaned up, visible.
    s = make(); s.run(2); s.frame(["r"]); s.run(3); s.pv.get("IsDead").setNumber(1); s.frame(); if (s.active() || s.op() !== 255 || !s.made[0].deleted) bad.push("a death must clean it up and show him");
    return bad;
  }],

  ["Petal step's unlock: earned by winning the Samurai fight either unhit or with all three Thousand Cuts passed without a hit; both ways he is hurt are counted; the win saves BossesBeaten.Samurai_Petal only then; the boss flinches (not when invulnerable or kneeling) after the frame's reaction flags are cleared", () => {
    const code = script("Combat_Shared", "const POWER = {"), bad = [];
    const make = name => {
      const G = vars({ LoadoutSlot1: "", LoadoutSlot2: "", LoadoutSlot3: "" });
      const pv = vars({ MaxHealth: 100, Health: 100, PlayerHits: 0, IsDead: 0, BerserkLeft: 0, StabPoison: 0 });
      const boss = vars({ AIState: "Idle", Lives: 3 });
      const player = obj("Player", { extra: { getVariables: () => pv } });
      const gd = { evtTools: { input: { wasKeyJustPressed: () => false, isKeyPressed: () => false } } };
      const scene = { getName: () => name || "Samurai_Fight", getObjects: n => n === "Player" ? [player] : n === "Samurai_NPC" ? [{ getVariables: () => boss }] : [], getElapsedTime: FRAME,
        getLayer: () => ({ getRenderer: () => ({ getRendererObject: () => ({ addChild() {} }) }) }), getGame: () => ({ getVariables: () => G, getGameResolutionHeight: () => 720 }) };
      const fn = scriptFn(code);
      const frame = () => fn(scene, gd);
      const hit = () => { pv.get("PlayerHits").setNumber(pv.get("PlayerHits").getAsNumber() + 1); frame(); };
      const cuts = landed => { boss.get("AIState").setString("Ultimate"); frame(); if (landed) hit(); boss.get("AIState").setString("AggroReady"); frame(); };
      frame();
      return { scene, frame, hit, cuts, pv, earned: () => !!(scene.__petalTrial && scene.__petalTrial.earned) };
    };
    let s = make(); if (!s.earned()) bad.push("unhit so far, a win would earn it");
    s.pv.get("Health").setNumber(60); s.frame(); if (!s.earned()) bad.push("HP paid for a power is not a hit");
    s.hit(); if (s.earned()) bad.push("one hit and no cuts yet: not earned");
    s.cuts(false); s.cuts(false); if (s.earned()) bad.push("two clean Thousand Cuts are not enough");
    s.cuts(false); if (!s.earned()) bad.push("three clean Thousand Cuts earn it even after a hit");
    s.hit(); if (!s.earned()) bad.push("a hit after the three clean casts does not take it away");
    s = make(); s.hit(); s.cuts(false); s.cuts(true); s.cuts(false); s.cuts(false); if (s.earned()) bad.push("a slash that landed means not every Thousand Cuts was deflected");
    s = make(); s.cuts(true); if (s.earned()) bad.push("hit in a Thousand Cuts: neither unhit nor all deflected");
    if (make("Cat_Fight").scene.__petalTrial) bad.push("the trial belongs to the Samurai fight only");
    // The events.
    const { sheets, scenes } = load(), cs = sheets.find(x => x.name === "Combat_Shared");
    const counted = (list, expr) => { let ok = false; walk(list, e => { const a = e.actions || []; if (a.some(x => x.parameters[0] === "Player" && x.parameters[1] === "Health" && x.parameters[2] === "-" && x.parameters[3] === expr) && a.some(x => x.parameters[1] === "PlayerHits" && x.parameters[2] === "+")) ok = true; }); return ok; };
    if (!counted(cs.events, "EnemyHitbox.Variable(Damage)")) bad.push("an attack that hits must count a hit");
    const sam = sheets.find(x => /Samurai/i.test(x.name) && !/Tutorial/i.test(x.name) && counted(x.events, "Samurai_NPC.Variable(GrabDamage)"));
    if (!sam) bad.push("the Samurai's grab stab must count a hit");
    const top = cs.events, at = f => top.findIndex(f);
    const clearAt = at(e => JSON.stringify(e.actions || []).includes('"JustStaggered","False"'));
    const flinchAt = at(e => JSON.stringify(e.conditions || []).includes("PetalFire") && JSON.stringify(e.actions || []).includes("JustStaggered"));
    if (!(clearAt >= 0 && flinchAt > clearAt)) bad.push("the flinch must come after the reaction flags are cleared (clear at " + clearAt + ", flinch at " + flinchAt + ")");
    else if (!["Invulnerable", "IsPostureBroken"].every(n => top[flinchAt].conditions.some(c => c.parameters[0] === "Enemy" && c.parameters[1] === n && c.parameters[2] === "False"))) bad.push("no flinch while the boss is invulnerable or kneeling");
    // The win: run the saving line of the Boss beaten script.
    let winCode = null; walk(cs.events, e => { if (!winCode && e.type === "BuiltinCommonInstructions::JsCode" && codeOf(e).includes("MAX_SETTLE")) winCode = codeOf(e); });
    const lines = (winCode || "").split("\n"), save = lines.findIndex(l => l.includes("Samurai_Petal")), leave = lines.findIndex(l => l.includes("replaceScene"));
    if (save < 0 || !(save < leave)) bad.push("the win must save the Petal step before leaving the scene");
    else for (const [earned, want] of [[true, true], [false, false]]) {
      const flags = vars({}), scene = { __petalTrial: { earned }, getGame: () => ({ getVariables: () => ({ get: () => flags.get("BossesBeaten") }) }) };
      new Function("runtimeScene", lines[save])(scene);
      if (!!flags.get("BossesBeaten").getChild("Samurai_Petal").getAsBoolean() !== want) bad.push("the win should save Samurai_Petal only when earned (earned " + earned + ")");
    }
    return bad;
  }],

  ["Petal counter (the reactive Petal step): R puts the player in a 0.5 s stance where he cannot move, attack, roll or deflect, and is refused in the middle of any action; a caught hit starts the vanish and reappear behind the boss; unused it is wasted; 12 s cooldown; not in Berserk or the Thousand Cuts; every way a boss hurts him has an event in front of it that catches the hit so that it does nothing", () => {
    const code = script("Combat_Shared", "const POWER = {"), bad = [];
    const reg = require("../powers/powers.js").POWERS;
    if (!["petal_step", "petal_counter"].every(id => reg.some(p => p.id === id && p.built && p.source.bonus === "Samurai_Petal"))) bad.push("both petal powers must be built, from the same unlock");
    const make = over => {
      const G = vars({ LoadoutSlot1: "petal_counter", LoadoutSlot2: "", LoadoutSlot3: "" });
      const pv = vars(Object.assign({ BerserkLeft: 0, BossX: 600, BossY: 450, BossVulnerable: 1, PetalFire: 0, PetalGap: 90, PetalGuardLeft: 0, PetalGuardTime: 0.5, PetalSoak: 0, PetalShield: 0, ControlsLocked: 0, IsDead: 0,
        IsDeathblow: 0, IsGrabbed: 0, IsPostureBroken: 0, RespawnIframe: 0, StabPoison: 0, DeflectDisabled: 0, DeflectQueued: 0, RollQueued: 0 }, over));
      const boss = vars({ AIState: "Idle", Lives: 3 });
      let x = 400, op = 255;
      const player = obj("Player", { extra: { getVariables: () => pv, getCenterXInScene: () => x, getX: () => x - 60, setX: v => { x = v + 60; }, getY: () => 500, getScaleX: () => 2.2, setOpacity: v => { op = v; }, isFlippedX: () => false, flipX() {} } });
      let pressed = new Set(); const made = [];
      const gd = { evtTools: { input: { wasKeyJustPressed: (sc, k) => pressed.has(k), isKeyPressed: () => false } } };
      const scene = { getName: () => "Leaf_Ranger_Fight", getObjects: n => n === "Player" ? [player] : n === "Samurai_NPC" ? [{ getVariables: () => boss }] : [], getElapsedTime: FRAME,
        getLayer: () => ({ getRenderer: () => ({ getRendererObject: () => ({ addChild() {} }) }) }), getGame: () => ({ getVariables: () => G, getGameResolutionHeight: () => 720 }),
        createObject: n => { const o = { name: n, deleted: false, setAnimationName() {}, setScale() {}, flipX() {}, setX() {}, setY() {}, setZOrder() {}, deleteFromScene() { this.deleted = true; } }; made.push(o); return o; } };
      const fn = scriptFn(code);
      const frame = k => { pressed = new Set(k || []); fn(scene, gd); pressed = new Set(); };
      return { frame, run: n => { for (let i = 0; i < n; i++) frame(); }, n: k => pv.get(k).getAsNumber(), b: k => pv.get(k).getAsBoolean(), set: (k, v) => pv.get(k).setNumber(v), pv, made, x: () => x, op: () => op, boss: v => boss.get("AIState").setString(v), msg: () => scene.__powers.msg };
    };
    // A stance for half a second: locked, no deflect, his swing dropped, not yet moved or shielded; unused, it is wasted and everything comes back.
    let s = make(); s.run(2); s.frame(["r"]); if (!(s.n("PetalGuardLeft") > 0.45 && s.n("PetalGuardLeft") <= 0.5) || !s.b("ControlsLocked") || !s.b("DeflectDisabled") || s.b("IsGrabbed") || s.made.length || s.x() !== 400) bad.push("R should put him in the stance: locked, no deflect, got guard " + s.n("PetalGuardLeft"));
    s.pv.get("DeflectQueued").setBoolean(true); s.pv.get("RollQueued").setBoolean(true); s.frame(); if (s.b("DeflectQueued") || s.b("RollQueued")) bad.push("a press saved in the stance must be dropped");
    s.run(23); if (!(s.n("PetalGuardLeft") > 0) || !s.b("ControlsLocked")) bad.push("he should still be held after 0.4 s");
    s.run(12); if (s.n("PetalGuardLeft") !== 0 || s.x() !== 400 || s.b("ControlsLocked") || s.b("DeflectDisabled") || !/Nothing/.test(s.msg())) bad.push("after 0.5 s unused it should be over with his controls back, got " + s.n("PetalGuardLeft") + " " + s.msg());
    s.frame(["r"]); if (s.n("PetalGuardLeft") !== 0) bad.push("a wasted counter still has its cooldown");
    s.run(60 * 12); s.frame(["r"]); if (!(s.n("PetalGuardLeft") > 0)) bad.push("it should work again after 12 s");
    // Never over another action: refused, the action untouched, nothing locked, and no cooldown spent.
    for (const doing of ["IsAttacking", "AllowCombo", "IsLunging", "IsRolling", "IsDeflecting", "IsHurt", "IsRooted"]) {
      s = make({ [doing]: 1 }); s.run(2); s.frame(["r"]);
      if (s.n("PetalGuardLeft") !== 0 || s.b("ControlsLocked") || s.b("DeflectDisabled") || !s.b(doing) || !/Too busy/.test(s.msg())) bad.push("it must not start while " + doing + " (guard " + s.n("PetalGuardLeft") + ", " + s.msg() + ")");
      s.pv.get(doing).setBoolean(false); s.frame(["r"]); if (!(s.n("PetalGuardLeft") > 0)) bad.push("once " + doing + " is over it should work at once");
    }
    // The 0.5 s is the Player's own value.
    const built = JSON.parse(require("fs").readFileSync(require("path").join(__dirname, "..", "..", "Soul Rush.json"), "utf8")).objects.find(o => o.name === "Player").variables.find(v => v.name === "PetalGuardTime");
    if (!built || built.value !== 0.5) bad.push("PetalGuardTime should be 0.5 in the project, got " + (built && built.value));
    // A caught hit (as the events leave it): vanish, behind the boss, free again, the shield lowered, the boss asked to flinch.
    s = make(); s.run(2); s.frame(["r"]); s.run(10); s.set("PetalSoak", 1); s.set("PetalShield", 1); s.set("PetalGuardLeft", 0); s.pv.get("IsGrabbed").setBoolean(true); s.frame();
    if (s.op() !== 0 || s.n("PetalSoak") !== 0 || s.n("PetalFire") !== 1 || s.n("PetalShield") !== 1 || !s.made.length) bad.push("a caught hit should make him vanish and ask the boss to flinch");
    s.run(30); if (s.x() !== 690 || s.b("IsGrabbed") || s.b("ControlsLocked") || s.b("RespawnIframe") || s.n("PetalShield") !== 0 || s.op() !== 255) bad.push("he should reappear behind the boss, free and unshielded, got x " + s.x() + " shield " + s.n("PetalShield"));
    // Refusals, and what closes it.
    s = make({ BerserkLeft: 5 }); s.run(2); s.frame(["r"]); if (s.n("PetalGuardLeft") !== 0) bad.push("no counter in Berserk");
    s = make(); s.boss("Ultimate"); s.run(2); s.frame(["r"]); if (s.n("PetalGuardLeft") !== 0) bad.push("no counter in the Thousand Cuts");
    s = make(); s.run(2); s.frame(["r"]); s.run(5); s.boss("Ultimate"); s.frame(); if (s.n("PetalGuardLeft") !== 0 || s.b("DeflectDisabled") || !s.b("ControlsLocked")) bad.push("the Thousand Cuts must end the stance, open his deflect and keep their own lock");
    s = make(); s.run(2); s.frame(["r"]); s.run(5); s.pv.get("IsDead").setNumber(1); s.frame(); if (s.n("PetalGuardLeft") !== 0 || !s.b("ControlsLocked")) bad.push("a death ends the stance and leaves him locked");
    // The events in front of every way he is hurt.
    const { sheets, scenes } = load(), all = sheets.concat(scenes);
    const find = (action) => { const out = []; for (const src of all) (function w(list) { list.forEach((e, i) => { if ((e.actions || []).some(a => action.every((v, k) => a.parameters[k] === v))) out.push({ src: src.name, list, i, e }); if (e.events) w(e.events); }); })(src.events); return out; };
    const catches = find(["Player", "PetalSoak", "=", "1"]);
    const has = (e, who, name, v) => (e.conditions || []).some(c => c.parameters[0] === who && c.parameters[1] === name && (v === undefined || c.parameters.includes(v)));
    for (const c of catches) {
      if (!has(c.e, "Player", "PetalGuardLeft", ">")) bad.push(c.src + ": a catch must need the counter standing");
      if (!c.e.actions.some(a => a.parameters[1] === "IsGrabbed" && a.parameters[2] === "True") || !c.e.actions.some(a => a.parameters[1] === "PetalShield" && a.parameters[3] === "1")) bad.push(c.src + ": a catch must shield him");
      if (c.e.actions.some(a => a.parameters[0] === "Player" && ["Health", "Posture", "IsRooted", "PlayerHits"].includes(a.parameters[1]))) bad.push(c.src + ": a caught hit must do nothing to him");
    }
    // [the hurting action, how many catches it needs somewhere before it in the same list]
    for (const [what, action] of [["an attack", ["Player", "Health", "-", "EnemyHitbox.Variable(Damage)"]], ["a bullet", ["Player", "Health", "-", "Bullet.Damage"]],
      ["the bramble", ["Player", "Health", "-", "Leaf_Ranger.Variable(GraspDamage)"]], ["the snare", ["Player", "RootLeft", "=", "Leaf_Ranger.Variable(TrapRootTime)"]]]) {
      for (const hurt of find(action)) if (!catches.some(c => c.list === hurt.list && c.i < hurt.i)) bad.push(what + " (" + hurt.src + ") has no catch in front of it");
      if (!find(action).length) bad.push(what + " event not found");
    }
    const grabs = all.filter(src => /Samurai/i.test(src.name) && !/Tutorial/i.test(src.name));
    let grabOk = false;
    for (const src of grabs) (function w(list) { const at = f => list.findIndex(f); const catchAt = at(e => (e.actions || []).some(a => a.parameters[1] === "PetalSoak")), blockAt = at(e => has(e, "Player", "RollDeflectOn")), grabAt = at(e => has(e, "Samurai_NPC", "AIState", "\"GrabReach\"") && (e.actions || []).some(a => a.parameters[1] === "IsGrabbed" && a.parameters[2] === "True") && !(e.actions || []).some(a => a.parameters[1] === "PetalSoak"));
      if (catchAt >= 0 && blockAt >= 0 && grabAt >= 0 && blockAt < catchAt && catchAt < grabAt) grabOk = true; list.forEach(e => e.events && w(e.events)); })(src.events);
    if (!grabOk) bad.push("the Samurai's grab needs its catch between the sword's block and the grab");
    for (const [what, action] of [["the bullet", ["Player", "Health", "-", "Bullet.Damage"]], ["the bramble", ["Player", "Health", "-", "Leaf_Ranger.Variable(GraspDamage)"]], ["the snare", ["Player", "RootLeft", "=", "Leaf_Ranger.Variable(TrapRootTime)"]]])
      for (const hurt of find(action)) if (!has(hurt.e, "Player", "PetalShield", "=")) bad.push(what + " must not reach a shielded player");
    return bad;
  }],

  ["Requiem's strike takes effect when the freeze ends: the slash changes nothing on the boss (he holds his pose: no stun, HP or posture while the game is frozen, so nothing that waits for low HP can start); once unfrozen he is at 1 HP and posture broken in one frame, although recovery runs in between and he was not hit lately (it once shaved the full bar a hair under the maximum), for every boss", () => {
    const bad = [], { scenes, sheets } = load(), cs = sheets.find(x => x.name === "Combat_Shared");
    const at = f => cs.events.findIndex(f), text = e => JSON.stringify(e), std = e => e.type === "BuiltinCommonInstructions::Standard";
    const strike = at(e => std(e) && text(e.conditions).includes('"RequiemFire"') && text(e.actions).includes('"RequiemBreak"'));
    const apply = at(e => std(e) && text(e.conditions).includes('"RequiemBreak"') && text(e.actions).includes("MaxPosture"));
    const regen = at(e => std(e) && text(e).includes("PostureRegenEmpty") && !text(e).includes("StabFree"));
    const brk = at(e => std(e) && (e.actions || []).some(a => a.parameters[0] === "Enemy" && a.parameters[1] === "IsPostureBroken" && a.parameters[2] === "True"));
    if (!(strike >= 0 && apply > strike && regen > apply && brk > regen)) return ["expected the strike, then its effect, then posture recovery, then the posture break; got " + [strike, apply, regen, brk]];
    if (cs.events[strike].actions.some(a => a.parameters[0] === "Enemy")) bad.push("the slash itself must not change anything on the boss");
    if (!cs.events[brk].actions.some(a => a.type.value === "PlaySound" && a.parameters[1].includes("posture_broken"))) bad.push("the posture break must sound as it happens");
    // Runs the real events about the boss's posture, from the strike to the break, in sheet order, for one frame.
    const slice = cs.events.slice(strike, brk + 1).filter(e => /"Enemy","(Posture|IsPostureBroken)"|"RequiemBreak"/.test(text(e)));
    const frame = (P, E, timers, dt) => {
      const num = x => Number(new Function("P", "E", "TimeDelta", "min", "max", "clamp", "return (" + String(x).replace(/Player\.Variable\((\w+)\)/g, "P.$1").replace(/Enemy\.Variable\((\w+)\)/g, "E.$1") + ");")(P, E, () => dt, Math.min, Math.max, (v, a, b) => Math.min(b, Math.max(a, v))));
      const box = who => who === "Enemy" ? E : P;
      const cmp = (a, op, b) => op === ">" ? a > b : op === ">=" ? a >= b : op === "<" ? a < b : op === "<=" ? a <= b : a === b;
      const holds = c => {
        const p = c.parameters, t = c.type.value;
        if (p.join().includes("CenterX()")) return false;                       // (the blood splashes: where they fly from)
        const r = t === "NumberObjectVariable" ? cmp(box(p[0])[p[1]], p[2], num(p[3])) : t === "BooleanObjectVariable" ? !!box(p[0])[p[1]] === (p[2] === "True")
          : t === "CompareObjectTimer" ? cmp(timers[p[1].replace(/"/g, "")], p[2], num(p[3])) : t === "BuiltinCommonInstructions::CompareNumbers" ? cmp(num(p[0]), p[1], num(p[2])) : null;
        if (r === null) return t === "BuiltinCommonInstructions::Once";
        return c.type.inverted ? !r : r;
      };
      const run = list => { for (const e of list) {
        if (!std(e) || !(e.conditions || []).every(holds)) continue;
        for (const a of e.actions || []) {
          const p = a.parameters, t = a.type.value;
          if (t === "ResetObjectTimer" && p[0] === "Enemy") timers[p[1].replace(/"/g, "")] = 0;
          else if (t === "SetNumberObjectVariable" && (p[0] === "Enemy" || p[1] === "RequiemBreak")) { const v = num(p[3]), o = box(p[0]); o[p[1]] = p[2] === "=" ? v : p[2] === "+" ? o[p[1]] + v : o[p[1]] - v; }
          else if (t === "SetBooleanObjectVariable" && p[0] === "Enemy") E[p[1]] = p[2] === "True";
        }
        run(e.events || []);
      } };
      run(slice);
    };
    let bosses = 0;
    for (const scene of scenes) {
      if (/Tutorial/.test(scene.name)) continue;
      for (const o of scene.objects) {
        const vars0 = Object.fromEntries((o.variables || []).map(v => [v.name, v.value]));
        if (vars0.PostureRegenDelay === undefined) continue;
        bosses++;
        for (const posture of [0, 40]) {
          const hp = Number(vars0.MaxHealth) * 0.2;
          const E = Object.assign({}, vars0, { Posture: posture, Health: hp, Invulnerable: false, IsPostureBroken: false, JustPostureBroken: false });
          const P = { RequiemFire: 1, RequiemBreak: 0, RequiemFrozen: 1, RequiemHpFracNow: 0.3, StabPoison: 0, HitStopLeft: 0, ShakeLeft: 0, ShakeStrength: 0, ShakeTime: 0.2, ShakeBreak: 8 };
          // Ten seconds since he was last touched, and the frozen game's tiny frames: the strike, then more of the freeze.
          const timers = { PostureRegenTimer: 10, StunTimer: 0 }, tiny = 1 / 60 * 0.0001;
          frame(P, E, timers, tiny); P.RequiemFire = 0; frame(P, E, timers, tiny); frame(P, E, timers, tiny);
          const who = scene.name + " (posture " + posture + " before): ";
          if (E.IsPostureBroken || E.Health !== hp || E.Posture > posture) bad.push(who + "while frozen nothing may change; got HP " + E.Health + ", posture " + E.Posture + ", broken " + E.IsPostureBroken);
          P.RequiemFrozen = 0; frame(P, E, timers, tiny);
          if (!E.IsPostureBroken || E.Posture !== E.MaxPosture || E.Health !== 1 || P.RequiemBreak !== 0) bad.push(who + "when the freeze ends he should be at 1 HP, broken with a full bar; got HP " + E.Health + ", posture " + E.Posture + " of " + E.MaxPosture + ", broken " + E.IsPostureBroken);
        }
      }
    }
    if (bosses < 5) bad.push("expected the five bosses, found " + bosses);
    return bad;
  }],

  ["No debug key may be a control key: every key the player plays with (read from Player_Movement, plus R, E, F, W, S, Escape) is outside the DEBUG_KEYS gate, and no debug script reads one (J, the attack key, was once the unlimited toggle)", () => {
    const bad = [], { sheets } = load(), pm = sheets.find(x => x.name === "Player_Movement"), cs = sheets.find(x => x.name === "Combat_Shared");
    const controls = new Set(["r", "e", "f", "w", "s", "Escape", "Space"]);
    walk(pm.events, ev => { const scan = list => { for (const c of list || []) { if (/KeyFromText|KeyPressed|KeyReleased/.test(c.type.value)) { const k = String(c.parameters[1] || "").split('"').join(""); if (k && !/^F[0-9]+$/.test(k)) controls.add(k); } scan(c.subInstructions); } }; scan(ev.conditions); });
    for (const k of ["a", "d", "j", "k", "q"]) if (!controls.has(k)) bad.push("expected to find the control key " + k + " in Player_Movement");
    const gate = codeOf(cs.events.find(x => x.type === "BuiltinCommonInstructions::JsCode" && codeOf(x).includes("const DEBUG_KEYS")));
    const line = gate.split("\n").find(l => l.includes("const DEBUG = /"));
    const re = new RegExp(line.slice(line.indexOf("/") + 1, line.lastIndexOf("/")));
    for (const k of controls) if (re.test(k)) bad.push("the control key " + k + " is in the debug gate: switching debug keys off would kill it");
    // The debug toggle of the actives: U, and nothing else reads a control key as a toggle.
    const powers = (() => { let c = ""; walk(cs.events, ev => { if (ev.type === "BuiltinCommonInstructions::JsCode" && codeOf(ev).includes("const POWER = {")) c = codeOf(ev); }); return c; })();
    if (!powers.includes('wasKeyJustPressed(runtimeScene, "u")') || powers.includes('wasKeyJustPressed(runtimeScene, "j")')) bad.push("the unlimited-actives toggle must be U, not J");
    return bad;
  }],

  ["Boss debug keys: one numpad layout. Samurai and Leaf Ranger have every move on a page and digit, no old key is left in any sheet, F3 and Numpad - are shared by every fight, Numpad 0 is idle", () => {
    const bad = [], { sheets } = load(), sheet = n => sheets.find(x => x.name === n);
    const keyNames = ev => { const out = []; const scan = l => { for (const c of l || []) { if (/KeyFromText/.test(c.type.value)) out.push(String(c.parameters[1]).split('"').join("")); scan(c.subInstructions); } }; scan(ev.conditions); return out; };
    const pageOf = ev => { const c = (ev.conditions || []).find(c => c.parameters[1] === "DebugPage"); return c ? Number(c.parameters[3]) : 0; };
    // What each page and digit must do, told by something only that event's actions hold.
    const expect = {
      Samurai_Boss: { 1: ["Samurai_Judgement_Cut", "QuickdrawCount", "PetalCast", "Tornado", "Grab", "DashTell|strike", "wall", "MeleePhase", "CrossForce"], 2: ["MirrorCutStart", "MirrorPetalStart", "MirrorTornadoStart", "MirrorTornadoStart", "CrossForce", "CrossForce", "DodgeChainForce", "Lives", "UltsCast"] },
      Leaf_Ranger_Boss: { 1: ["Shot", "Shot", "Shot", "Shot", "Shot", "Stab", "Rain", "Air", "Beam"], 2: ["Wall", "Over", "Slide", "Leaf_Ranger", "Grasp", "Ranger_Poison", "PerchNow", "poison", "entangle"] }
    };
    for (const [name, pages] of Object.entries(expect)) {
      const evs = []; walk(sheet(name).events, ev => { if (keyNames(ev).length) evs.push(ev); });
      for (const page of [1, 2]) pages[page].forEach((mark, i) => {
        const on = evs.filter(ev => keyNames(ev).join() === "Numpad" + (i + 1) && pageOf(ev) === page);
        if (!on.length) bad.push(name + ": nothing on page " + page + ", Numpad " + (i + 1));
        else if (!on.every(ev => new RegExp(mark).test(JSON.stringify([ev.actions, ev.events])))) bad.push(name + ": page " + page + ", Numpad " + (i + 1) + " should do \"" + mark + "\"");
      });
      for (const ev of evs) { const k = keyNames(ev).join("|"); if (!/^(Numpad[0-9]|Add\|NumpadAdd)$/.test(k) && !(name === "Leaf_Ranger_Boss" && k === "Multiply|NumpadMultiply")) bad.push(name + ": a debug key outside the layout: " + k); if (/^Numpad[1-9]$/.test(k) && !pageOf(ev)) bad.push(name + ": " + k + " is not tied to a page"); }
      if (!evs.some(ev => keyNames(ev).join("|") === "Add|NumpadAdd")) bad.push(name + ": no dodge on Numpad +");
      if (!evs.some(ev => keyNames(ev).join() === "Numpad0")) bad.push(name + ": no idle on Numpad 0");
    }
    { const evs = []; walk(sheet("Tutorial_Samurai_Boss").events, ev => { if (keyNames(ev).length) evs.push(keyNames(ev).join("|")); }); if (evs.join() !== "Numpad0") bad.push("the tutorial keeps only Numpad 0, has " + evs.join()); }
    // The next phase: one press, one phase (the phase 3 event comes first and needs two lives, the phase 2 one needs three).
    { const evs = []; walk(sheet("Samurai_Boss").events, ev => { if (keyNames(ev).join() === "Numpad8" && pageOf(ev) === 2) evs.push(JSON.stringify(ev.conditions)); });
      if (evs.length !== 2 || !evs[0].includes('"Samurai_NPC","Lives","=","2"') || !evs[1].includes('"Samurai_NPC","Lives",">=","3"')) bad.push("page 2 Numpad 8 must be: first the phase 3 jump (2 lives), then the phase 2 jump (3 lives), or one press moves two phases"); }
    // Shared, in Combat_Shared.
    const cs = sheet("Combat_Shared"); let f3 = null, minus = null, pages = "";
    walk(cs.events, ev => { const k = keyNames(ev).join("|"); if (k === "F3") f3 = ev; if (k === "Subtract|NumpadSubtract") minus = ev; if (ev.type === "BuiltinCommonInstructions::JsCode" && codeOf(ev).includes("TWO_PAGES")) pages = codeOf(ev); });
    if (!f3 || !JSON.stringify(f3).includes("DebuggerTools::EnableDebugDraw") || !JSON.stringify(f3.actions).includes("1 - Player.Variable(DebugDraw)")) bad.push("F3 must toggle the hitbox drawing in Combat_Shared");
    if (!minus || !JSON.stringify(minus.actions).includes('"Enemy","Health","=","0"') || !JSON.stringify(minus.conditions).includes('"Invulnerable","False"')) bad.push("Numpad - must take a life (HP to 0) from a boss that can be hurt, in Combat_Shared");
    if (!pages) bad.push("the page script is missing");
    else {
      const run = (sceneName, gated) => {
        const pv = vars({ DebugPage: 1 }), player = obj("Player", { extra: { getVariables: () => pv } }), texts = [], saved = global.PIXI;
        global.PIXI = { Text: function () { this.text = ""; texts.push(this); } };
        try {
          let key = false; const scene = { getName: () => sceneName, getObjects: n => n === "Player" ? [player] : [], getGame: () => ({ getGameResolutionWidth: () => 1280 }), getLayer: () => ({ getRenderer: () => ({ getRendererObject: () => ({ addChild() {} }) }) }) };
          const gd = { __soulRushDebugGate: gated, evtTools: { input: { wasKeyJustPressed: (s, k) => key && !gated && k === "NumpadReturn" } } };
          const fn = scriptFn(pages), seen = [];
          for (const press of [false, true, false, true]) { key = press; fn(scene, gd); seen.push(pv.get("DebugPage").getAsNumber()); }
          return { seen: seen.join(), text: texts.length ? texts[0].text : null };
        } finally { global.PIXI = saved; }
      };
      let r = run("Samurai_Fight"); if (r.seen !== "1,2,2,1" || !/page 1 of 2/.test(r.text)) bad.push("Numpad Enter should switch the page and show it, got " + r.seen + " " + r.text);
      r = run("Cat_Fight"); if (r.seen !== "1,1,1,1" || r.text !== null) bad.push("a boss with one page has no page switch and no line");
      r = run("Leaf_Ranger_Fight", true); if (r.seen !== "1,1,1,1" || r.text) bad.push("with DEBUG_KEYS off the page line is empty and the key does nothing");
    }
    // The Leaf Ranger's idle stays: a flag, set and cleared by the toggle, sends a finished move back to Inactive.
    { const leaf = sheet("Leaf_Ranger_Boss"); let back = false, set = false, clear = false;
      walk(leaf.events, ev => { const c = JSON.stringify(ev.conditions || []), a = JSON.stringify(ev.actions || []); if (c.includes('"DebugInactive","True"') && c.includes("Neutral") && a.includes("Inactive")) back = true; if (c.includes('"DebugInactive","False"') && a.includes('"DebugInactive","True"')) set = true; if (a.includes('"DebugInactive","False"')) clear = true; });
      if (!back || !set || !clear) bad.push("the Leaf Ranger must go back to idle after a debug move (back " + back + ", set " + set + ", clear " + clear + ")"); }
    return bad;
  }],

  ["Necromancer's bone gate (tools/hub/necro_gate.js, the user 2026-12-08): white bone round a great skull; closed, fangs fill the mouth and the eyes smoulder; open, the mouth shows the soul vortex and the eyes blaze; beaten, femurs and rope bar it and the eyes are dark; the frame counts match the hub's crypt animations; the crow's perch skull is still at (95, 35)", () => {
    const bad = [], png = require("../bosses/png.js"), D = path.join(__dirname, "..", "..", "assets", "backgrounds", "hub", "necro_gate");
    const hub = load().scenes.find(s => s.name === "HUB_Area"), gate = hub && hub.objects.find(o => o.name === "Hub_Gate_Crypt");
    if (!gate) return ["no Hub_Gate_Crypt in the hub"];
    for (const [state, n] of [["inactive", 8], ["active", 24], ["completed", 8]]) {
      const a = gate.animations.find(x => x.name === state), got = a ? a.directions[0].sprites.length : 0;
      if (got !== n) bad.push(state + ": the hub has " + got + " frames, the generator draws " + n);
      for (let k = 0; k < n; k++) if (!fs.existsSync(path.join(D, state + "_" + String(k).padStart(2, "0") + ".png"))) { bad.push("missing " + state + "_" + k); break; }
    }
    const px = (state, x, y) => { const im = png.decode(path.join(D, state + "_00.png")), p = (y * im.w + x) * 4; return [im.data[p], im.data[p + 1], im.data[p + 2], im.data[p + 3]]; };
    const boneLike = c => c[3] > 0 && c[0] > 140 && Math.abs(c[0] - c[2]) < 50, green = c => c[1] > c[0] + 40 && c[1] > c[2], dark = c => c[0] + c[1] + c[2] < 90;
    if (!boneLike(px("inactive", 64, 100))) bad.push("closed: a fang should fill the middle of the mouth");
    if (!boneLike(px("active", 63, 14))) bad.push("the great skull's crown should be white bone");
    if (boneLike(px("active", 64, 100)) || boneLike(px("active", 64, 92))) bad.push("open: the middle of the mouth should be clear (the vortex), not teeth");
    if (!green(px("active", 56, 30))) bad.push("open: the great skull's eyes should blaze green");
    if (!green(px("inactive", 56, 30)) || green(px("completed", 56, 30)) || !dark(px("completed", 56, 30))) bad.push("the eyes smoulder closed and are dark once beaten");
    const bar = px("completed", 64, 92); if (dark(bar)) bad.push("beaten: the femurs and their lashing should bar the middle of the mouth");
    if (!boneLike(px("inactive", 95, 35))) bad.push("the crow's perch (95, 35) should be on a skull");
    return bad;
  }],

  ["Hub debug key G (behind the DEBUG_KEYS gate): every gate with a scene is awake, the saved progress untouched, a second press undoes it; the gate stays out of Fire Knight-style locked gates", () => {
    const bad = [], { scenes } = load(), hub = scenes.find(x => x.name === "HUB_Area");
    if (!hub) return ["HUB_Area not found"];
    let code = null; walk(hub.events, ev => { if (!code && ev.type === "BuiltinCommonInstructions::JsCode" && codeOf(ev).includes("debugOpen")) code = codeOf(ev); });
    if (!code) return ["the hub gates script has no debugOpen (debug key G)"];
    if (!code.includes('wasKeyJustPressed(runtimeScene, "g")')) bad.push("the hub should read the G key");
    if (!code.includes('if (st.debugOpen && v.get("State").getAsString() !== "locked" && scene')) bad.push("debugOpen must open only gates that are not locked and have a scene");
    const { sheets } = load(), cs = sheets.find(x => x.name === "Combat_Shared"), gate = cs.events.find(x => x.type === "BuiltinCommonInstructions::JsCode" && codeOf(x).includes("const DEBUG_KEYS"));
    if (!codeOf(gate).includes("|g|y")) bad.push("the DEBUG_KEYS gate must switch off the G and Y keys");
    return bad;
  }],

  ["Debug keys O and B and the debug readout: the keys add one to the GLOBAL mercy / brand count and wrap to 0 after every boss; the readout adds two lines to the Debug_UI text after the scene's own text, never piles up, replaces the placeholder TEXT, and the text is hidden when DEBUG_KEYS is off", () => {
    const code = script("Combat_Shared", "__soulRushDebugCounts"), bad = [];
    const make = (text, g, pInit, off) => {
      const G = vars(g), box = obj("Debug_UI"), pv = vars(Object.assign({ PerfectCount: 0, PerfectForced: 0, ComposureOn: 0 }, pInit || {})), player = obj("Player", { extra: { getVariables: () => pv } });
      box.text = text; let cb = null, pressed = new Set();
      const gd = { registerRuntimeScenePostEventsCallback: f => { cb = f; }, evtTools: { input: { wasKeyJustPressed: (s, k) => pressed.has(k) } } };
      if (off) gd.__soulRushDebugGate = true;
      const scene = { getObjects: n => n === "Debug_UI" ? [box] : n === "Player" ? [player] : [], getGame: () => ({ getVariables: () => G }) };
      const fn = scriptFn(code);
      return { G, box, frame(...keys) { pressed = new Set(keys); fn(scene, gd); pressed = new Set(); if (cb) cb(scene); return box.text; }, gd, fn, scene };
    };
    // The keys: the global counts step 1, 2, 3, 4, 5, 0, 1 for 5 bosses; the other count does not move.
    const k = make("", { MercyCount: 0, BrandCount: 0, BossCount: 5 }); const seen = [];
    for (let i = 0; i < 7; i++) { k.frame("o"); seen.push(k.G.get("MercyCount").getAsNumber()); }
    if (seen.join(",") !== "1,2,3,4,5,0,1") bad.push("O counts " + seen.join(",") + ", wanted 1,2,3,4,5,0,1 (wrapping after 5 bosses)");
    if (k.G.get("BrandCount").getAsNumber() !== 0) bad.push("O moved the brand count");
    k.frame("b"); k.frame("b"); if (k.G.get("BrandCount").getAsNumber() !== 2 || k.G.get("MercyCount").getAsNumber() !== 1) bad.push("B should move only the brand count");
    k.frame(); if (k.G.get("MercyCount").getAsNumber() !== 1) bad.push("a frame with no key changed a count");
    // The readout.
    const counts = { BrandCount: 2, MercyCount: 1, BossCount: 5 };
    let r = make("Lives: 3\nStamina: 50", counts, { PerfectCount: 3, PerfectForced: 1, ComposureOn: 1 }); const first = r.frame(), second = r.frame();
    if (first !== "Lives: 3\nStamina: 50\nBrand: 2 / 5 | Mercy: 1 / 5\nPerfect: 3 (forced) | Composure: on") bad.push("the lines should follow the scene's text, got " + JSON.stringify(first));
    if (second !== first) bad.push("the lines piled up on the second frame: " + JSON.stringify(second));
    r = make("TEXT", counts); if (r.frame() !== "Brand: 2 / 5 | Mercy: 1 / 5\nPerfect: 0 | Composure: off") bad.push("the placeholder TEXT should be replaced, got " + JSON.stringify(r.box.text));
    r = make("Lives: 3", counts, null, true); r.frame(); if (!r.box.hidden || r.box.text !== "Lives: 3") bad.push("with DEBUG_KEYS off the text must be hidden and left alone");
    let regs = 0; const gd2 = { registerRuntimeScenePostEventsCallback: () => { regs++; }, evtTools: { input: { wasKeyJustPressed: () => false } } };
    const G2 = vars({ BossCount: 5 }); const sc2 = { getObjects: () => [], getGame: () => ({ getVariables: () => G2 }) };
    scriptFn(code)(sc2, gd2); scriptFn(code)(sc2, gd2); if (regs !== 1) bad.push("the script registered " + regs + " callbacks, wanted 1");
    // The old scene-variable events must be gone (they changed a variable the readout never read).
    const { sheets } = load(), cs = sheets.find(s => s.name === "Combat_Shared"); let old = 0;
    walk(cs.events, e => { for (const a of e.actions || []) if (a.type.value === "SetNumberVariable" && /(Mercy|Brand)Count/.test(a.parameters[0])) old++; });
    if (old) bad.push(old + " event(s) still set the mercy or brand count as a scene variable");
    return bad;
  }],

  // ---- Phase 4 of docs/design-brand-mercy.md: the powers, the loadout and the dodge slot (data first) -------------------------
  ["Powers (phase 4): the registry is sound (unique ids, known kinds and sources, real boss scenes), and equip keeps a power in one slot, only built owned powers of the right kind, the dodge to roll when empty", () => {
    const bad = [], PW = require("../powers/powers.js"), HUB = require("../hub/hub.js"), { scenes } = load();
    const ids = new Set(), sceneNames = new Set(scenes.map(s => s.name));
    const gateScenes = new Set(HUB.gates.filter(g => g.scene).map(g => g.scene));
    for (const p of PW.POWERS) {
      if (ids.has(p.id)) bad.push("duplicate power id " + p.id); ids.add(p.id);
      if (!["active", "passive", "dodge"].includes(p.kind)) bad.push(p.id + " has an unknown kind " + p.kind);
      const keys = Object.keys(p.source); if (keys.length !== 1 || !["kill", "spare", "brand", "mercy", "bonus"].includes(keys[0])) bad.push(p.id + " has a bad source " + JSON.stringify(p.source));
      const s = p.source;
      if (s.kill || s.spare) { const sc = s.kill || s.spare; if (!gateScenes.has(sc) && sc !== "Fire_Knight_Fight") bad.push(p.id + " comes from " + sc + ", which is not a hub gate"); else if (gateScenes.has(sc) && !sceneNames.has(sc)) bad.push(p.id + " comes from " + sc + ", which is not a scene"); }
      if ((s.brand || s.mercy) && !(Number.isInteger(s.brand || s.mercy) && (s.brand || s.mercy) >= 1 && (s.brand || s.mercy) <= 6)) bad.push(p.id + " has a bad count " + JSON.stringify(s));
    }
    // The Brand and Mercy trees of the design: one power per count from 1 to 5.
    // (Brand tier I is a choice of two, both at 1: the tree's brand_tier1 node says which is on.)
    for (const [key, names] of [["brand", [["shadow_echo", "riposte"], "roll_deflect", "requiem", "projectile_return", "last_breath"]], ["mercy", ["poise", "respite", "steady_hand", "light_step", "grace"]]])
      names.forEach((ids, i) => [].concat(ids).forEach(id => { const p = PW.POWERS.find(x => x.id === id); if (!p || p.source[key] !== i + 1) bad.push(id + " should be " + key + " " + (i + 1)); }));
    // equip(): with a test list where two actives and a dodge are built.
    const list = [{ id: "a", kind: "active", built: true, source: {} }, { id: "b", kind: "active", built: true, source: {} }, { id: "c", kind: "active", built: true, source: {} },
      { id: "u", kind: "active", built: false, source: {} }, { id: "p", kind: "passive", built: true, source: {} }, { id: "d1", kind: "dodge", built: true, source: {} }];
    const own = ["a", "b", "c", "u", "p", "d1"];
    let l = PW.EMPTY_LOADOUT;
    l = PW.equip(list, l, own, 0, "a"); l = PW.equip(list, l, own, 1, "b");
    if (l.slots.join(",") !== "a,b,") bad.push("equip: slots should be a,b,empty, got " + l.slots);
    l = PW.equip(list, l, own, 2, "a"); if (l.slots.join(",") !== ",b,a") bad.push("equip: a power moved to another slot must leave the first one, got " + l.slots);
    l = PW.equip(list, l, own, 0, "u"); if (l.slots[0] !== "") bad.push("equip: a power that is not built went in a slot");
    l = PW.equip(list, l, own, 0, "p"); if (l.slots[0] !== "") bad.push("equip: a passive went in a slot");
    l = PW.equip(list, l, ["a", "b"], 0, "c");       // c is built but not in the owned list
    if (l.slots.includes("c")) bad.push("equip: a power that is not owned stayed in a slot");
    l = PW.equip(list, PW.EMPTY_LOADOUT, own, "dodge", "d1"); if (l.dodge !== "d1") bad.push("equip: the dodge slot should take d1");
    l = PW.equip(list, l, own, "dodge", "a"); if (l.dodge !== "roll") bad.push("equip: an active in the dodge slot should fall back to the roll, got " + l.dodge);
    l = PW.equip(list, PW.equip(list, PW.EMPTY_LOADOUT, own, "dodge", "d1"), own, "dodge", ""); if (l.dodge !== "roll") bad.push("equip: emptying the dodge slot should give the roll");
    if (PW.tidy(list, null, own).dodge !== "roll" || PW.tidy(list, undefined, own).slots.length !== 3) bad.push("tidy: a missing loadout should become the empty one");
    return bad;
  }],

  ["Altar talent trees: T on the loadout screen shows Mercy left and Brand right from the counts; WASD move (the four tier VI diamonds too) and change no loadout; T goes back; F or Esc close all; every tier matches the power registry", () => {
    const bad = [], PW = require("../powers/powers.js"), T = require("../loadout/tree.js");
    // The trees show exactly the count powers of the registry, tier by tier.
    for (const [col, key] of [[0, "mercy"], [1, "brand"]]) for (let i = 0; i < 5; i++) {
      const ps = PW.POWERS.filter(x => x.source[key] === i + 1), n = T.TREE[col].nodes[i], shown = n.options || [n];   // a choice node (Brand's tier I) shows two
      if (ps.length !== shown.length || shown.some(o => !ps.some(p => p.id === o.id && p.name === o.name))) bad.push(key + " tier " + (i + 1) + ": the tree shows " + shown.map(o => o.name).join(" or ") + ", the registry has " + ps.map(p => p.name).join(", "));
    }
    // Brand's tier I is a choice: A/D walk Mercy's node and Brand's two; F takes one once it is unlocked; Shadow echo until one is taken.
    let c1 = { col: 0, row: 0, pick: 0 }; const walk1 = []; for (let i = 0; i < 3; i++) { c1 = T.treeMove(c1, 1, 0); walk1.push(c1.col + "/" + c1.pick); }
    if (walk1.join() !== "1/0,1/1,0/0") bad.push("A/D on tier I should walk Mercy's node and Brand's two options, got " + walk1);
    if (!T.treeCanTake(T.TREE, { col: 1, row: 0, pick: 1 }, [0, 1]) || T.treeCanTake(T.TREE, { col: 1, row: 0, pick: 1 }, [0, 0])) bad.push("F takes a tier I option from 1 slain, not before");
    if (T.treePicked(T.TREE[1].nodes[0], {}) !== "shadow_echo" || T.treePicked(T.TREE[1].nodes[0], { brand_tier1: "riposte" }) !== "riposte") bad.push("tier I is Shadow echo until Riposte is taken");
    if (!script("HUB_Area", "Hub gates").includes("BrandTier1\").setString(brand >= 1")) bad.push("the hub gates script should write BrandTier1");
    if (T.treeState(0, 0) !== "next" || T.treeState(2, 3) !== "unlocked" || T.treeState(4, 3) !== "locked") bad.push("node states are wrong");
    let c = { col: 0, row: 5, pick: 0 }; const walk = []; for (let i = 0; i < 4; i++) { c = T.treeMove(c, 1, 0); walk.push(c.col * 2 + c.pick); }
    if (walk.join() !== "1,2,3,0") bad.push("A/D on tier VI should walk the four diamonds, got " + walk);
    const code = script("HUB_Area", "Hub interactions"), saved = global.PIXI, texts = [];
    const Node = function () { this.children = []; this.visible = true; this.addChild = o => { o.parent = this; this.children.push(o); }; this.removeChild = o => { this.children = this.children.filter(x => x !== o); }; for (const m of ["beginFill", "endFill", "drawRect", "drawCircle", "drawPolygon", "lineStyle", "moveTo", "lineTo", "clear"]) this[m] = () => this; this.destroy = () => { this.destroyed = true; }; };
    global.PIXI = Object.assign({}, saved, { Graphics: Node, Container: Node, Text: function (s) { this.text = s; this.destroy = () => {}; texts.push(this); } });
    try {
      const altar = obj("Hub_Altar", { vars: { Action: "loadout" } }), player = obj("Player"), prompt = obj("Hub_Prompt"), dialog = obj("Hub_Dialog");
      altar.x = 500; altar.w = 52; player.x = 500; prompt.hidden = true;
      const gvars = vars(); gvars.get("PowersOwned").setString("poise,respite,steady_hand,shadow_echo,riposte"); gvars.get("MercyCount").setNumber(3); gvars.get("BrandCount").setNumber(2);
      let pressed = new Set(); global.localStorage = { setItem() {}, getItem() {} };
      const root = new Node();
      const progress = { awakened: {}, beaten: {}, loadout: { slots: ["", "", ""], dodge: "roll" } };
      const scene = { __hubGates: { progress }, getName: () => "HUB_Area", getObjects: n => ({ Player: [player], Hub_Altar: [altar], Hub_Prompt: [prompt], Hub_Dialog: [dialog] })[n] || [],
        getTimeManager: TIME, getLayer: layerOf(root),
        getGame: () => ({ getGameResolutionWidth: () => 1280, getGameResolutionHeight: () => 720, getVariables: () => gvars }) };
      const gd = { evtTools: { input: { wasKeyJustPressed: (s, k) => pressed.has(k) }, runtimeScene: { replaceScene() {} } } };
      const fn = scriptFn(code), frame = (...keys) => { prompt.hidden = true; pressed = new Set(keys); fn(scene, gd); pressed = new Set(); };
      const locked = () => player.getVariables().get("ControlsLocked").getAsBoolean(), view = () => scene.__hubInteract && scene.__hubInteract.menu;
      const shows = s => texts.some(t => String(t.text).includes(s));
      frame(); frame(); frame("f"); frame();
      if (!shows("T talent trees")) bad.push("the loadout screen should say T opens the trees");
      frame("t");
      if (root.children.length !== 2) { bad.push("T should add the tree screen, got " + root.children.length + " things"); return bad; }
      for (const s of ["MERCY", "BRAND", "3 spared", "2 slain", "Poise", "Grace", "Shadow echo", "Roll deflect", "Kindred", "Soul Rush", "Passive. Stamina comes back faster."]) if (!shows(s)) bad.push("the tree screen should show " + s);
      frame("d"); if (!shows("Passive. A shadow repeats each swing")) bad.push("D should move to the Brand tree");
      if (!shows("Shadow echo   (taken)")) bad.push("tier I should be Shadow echo until Riposte is taken");
      frame("d"); frame("f");
      if ((progress.treePicks || {}).brand_tier1 !== "riposte") bad.push("F on Riposte at tier I should take it (progress.treePicks.brand_tier1), got " + JSON.stringify(progress.treePicks));
      if (root.children.length !== 2 || !shows("Riposte   (taken)")) bad.push("taking a tier I option keeps the trees open and shows it taken");
      frame("s"); frame("s"); if (!shows("Requiem   (needs 3 slain)")) bad.push("a locked talent should say what it needs");
      if (progress.loadout.slots.join("") !== "" || progress.loadout.dodge !== "roll") bad.push("moving in the trees must not change the loadout");
      frame("t"); if (root.children.length !== 1 || !locked()) bad.push("T should go back to the loadout screen");
      frame("t"); frame("Escape"); frame();
      if (root.children.length || locked()) bad.push("Esc in the trees should close everything and free the player, " + root.children.length + " left");
    } finally { global.PIXI = saved; }
    return bad;
  }],

  ["Altar loadout screen (phase 4, slots and choices 2026-12-08): F opens it and locks the player; four slots (three powers, the dodge); F or a click on a slot opens its choices, F or a click puts one in and it is saved at once; a power in another slot is shown and refused; Esc goes back, then closes and frees the player", () => {
    const code = script("HUB_Area", "Hub interactions"), bad = [], saved = global.PIXI, texts = [];
    const Node = function () { this.children = []; this.visible = true; this.addChild = o => { o.parent = this; this.children.push(o); }; this.removeChild = o => { o.parent = null; this.children = this.children.filter(x => x !== o); }; for (const m of ["beginFill", "endFill", "drawRect", "drawCircle", "drawPolygon", "lineStyle", "moveTo", "lineTo", "clear"]) this[m] = () => this; this.destroy = () => { this.destroyed = true; }; };
    global.PIXI = Object.assign({}, saved, { Graphics: Node, Container: Node, Text: function (s) { this.text = s; this.destroy = () => { this.destroyed = true; }; texts.push(this); } });
    try {
      const altar = obj("Hub_Altar", { vars: { Action: "loadout" } }), player = obj("Player"), prompt = obj("Hub_Prompt"), dialog = obj("Hub_Dialog");
      altar.x = 500; altar.w = 52; player.x = 500; prompt.hidden = true;
      const gvars = vars(); gvars.get("PowersOwned").setString("blood_pact,poison_stab,flash_step,poise");
      let pressed = new Set(), mouse = [0, 0], released = false; const store = {};
      global.localStorage = { setItem: (k, v) => { store[k] = v; }, getItem: k => store[k] };
      const root = new Node();
      const scene = { __hubGates: { progress: { awakened: {}, beaten: {}, loadout: { slots: ["", "", ""], dodge: "roll" } } }, getName: () => "HUB_Area",
        getObjects: n => ({ Player: [player], Hub_Altar: [altar], Hub_Prompt: [prompt], Hub_Dialog: [dialog] })[n] || [],
        getTimeManager: TIME, getLayer: layerOf(root),
        getGame: () => ({ getGameResolutionWidth: () => 1280, getGameResolutionHeight: () => 720, getVariables: () => gvars }) };
      const gd = { evtTools: { input: { wasKeyJustPressed: (s, k) => pressed.has(k), getCursorX: (s, l) => l === "UI" ? mouse[0] : -1, getCursorY: (s, l) => l === "UI" ? mouse[1] : -1, isMouseButtonReleased: (s, b) => b === "Left" && released }, runtimeScene: { replaceScene() {} } } };
      const fn = scriptFn(code), frame = (...keys) => { prompt.hidden = true; pressed = new Set(keys); fn(scene, gd); pressed = new Set(); released = false; };
      const click = (x, y) => { mouse = [x, y]; released = true; frame(); };
      const loadout = () => scene.__hubGates.progress.loadout, m = () => scene.__hubTalk && scene.__hubTalk.menu;
      const locked = () => player.getVariables().get("ControlsLocked").getAsBoolean(), live = () => texts.filter(t => !t.destroyed).map(t => String(t.text));
      const ids = () => m().list.map(c => c.id).join(",");
      frame(); frame(); frame("f"); frame();
      if (!m() || !locked() || !live().includes("THE ALTAR")) { bad.push("F at the altar should open the screen and lock the player (" + !!m() + " " + locked() + " " + live().slice(0, 3) + ")"); return bad; }
      for (const s of ["Power 1", "Power 2", "Power 3", "Dodge", "Empty", "Roll"]) if (!live().includes(s)) bad.push("the slots screen should show " + s);
      if (!live().some(t => /Always on:  .*Poise/.test(t))) bad.push("an owned passive should be listed under Always on");
      if (live().filter(t => t === "Empty").length !== 3) bad.push("the three power slots should start empty");
      // Slot 1: F opens the choices (nothing, then the owned actives), the cursor on what is in it; D and F put Poison stab in.
      frame("f"); if (!m().pick || ids() !== ",blood_pact,poison_stab" && ids() !== ",poison_stab,blood_pact") { bad.push("F on slot 1 should open its choices (empty and the two actives), got " + (m().list && ids())); return bad; }
      if (m().cursor !== 0) bad.push("the cursor should start on what is in the slot (empty)");
      const k = m().list.findIndex(c => c.id === "poison_stab");
      for (let i = 0; i < k; i++) frame("d");
      frame("f"); if (loadout().slots[0] !== "poison_stab" || m().pick) bad.push("F on a choice should put it in and go back to the slots, got " + JSON.stringify(loadout().slots));
      if (!/poison_stab/.test(store["SoulRush.progress"] || "")) bad.push("the loadout was not saved when changed");
      if (!live().includes("Poison stab") || !live().includes("PS")) bad.push("the slot should show the power's name and initials");
      // Slot 2: Poison stab is in slot 1, so it shows so and F refuses it (the bug: a second slot used to take it from the first).
      frame("d"); frame("f"); for (let i = 0; i < k; i++) frame("d");
      if (!live().some(t => /Poison stab  \(slot 1\)/.test(t))) bad.push("a power in another slot should say which");
      frame("f"); if (loadout().slots.join(",") !== "poison_stab,," || !m().pick) bad.push("a power in another slot must be refused (the choices stay), got " + JSON.stringify(loadout().slots));
      frame("Escape"); if (m().pick || !locked()) bad.push("Esc in the choices should go back to the slots");
      // The dodge: F, D, F gives the Flash step.
      frame("d"); frame("d"); if (m().slot !== 3) bad.push("D should walk to the dodge slot, at " + m().slot);
      frame("f"); if (ids() !== "roll,flash_step") bad.push("the dodge slot offers roll and the Flash step, got " + ids());
      frame("d"); frame("f"); if (loadout().dodge !== "flash_step") bad.push("the dodge slot should take the Flash step, got " + loadout().dodge);
      // The mouse: a click on slot 3 opens it, a click on a choice puts it in.
      click(690, 250); if (!m().pick || m().slot !== 2) bad.push("a click on slot 3 should open its choices (slot " + m().slot + ", open " + m().pick + ")");
      const b = m().list.findIndex(c => c.id === "blood_pact"), n = m().list.length, row = 640 + (b - (n - 1) / 2) * 132;
      click(row, 470); if (loadout().slots[2] !== "blood_pact") bad.push("a click on Blood pact should put it in slot 3, got " + JSON.stringify(loadout().slots));
      // An empty choice clears a slot.
      frame("a"); frame("a"); frame("f"); frame("a"); frame("a"); frame("a");
      while (m().list[m().cursor].id !== "") frame("a");
      frame("f"); if (loadout().slots[0] !== "") bad.push("the empty choice should clear the slot, got " + JSON.stringify(loadout().slots));
      frame("Escape"); frame();
      if (locked() || m()) bad.push("Esc on the slots should close the screen and free the player");
      if (root.children.length) bad.push("closing should remove the screen, " + root.children.length + " left");
    } finally { global.PIXI = saved; }
    return bad;
  }],

  ["Altar menu rules (phase 4): a slot offers nothing (or the roll) and every built, owned power of its kind; the choices say which other slot holds one, and choosing it there is refused; initials and where a power came from", () => {
    const bad = [], PW = require("../powers/powers.js"), M = require("../loadout/menu.js");
    const list = [{ id: "a", name: "Pistol parry", kind: "active", built: true, source: { spare: "Gunslinger" } }, { id: "b", name: "Requiem", kind: "active", built: true, source: { brand: 3 } }, { id: "x", name: "X", kind: "active", built: false, source: {} },
      { id: "d", name: "D", kind: "dodge", built: true, source: { kill: "Samurai_Fight" } }, { id: "p", name: "P", kind: "passive", built: true, source: {} }];
    const own = ["a", "b", "x", "d", "p"];
    if (M.candidates(list, own, 0).join(",") !== ",a,b") bad.push("slot 1 should offer nothing, a, b: " + M.candidates(list, own, 0));
    if (M.candidates(list, own, 3).join(",") !== "roll,d") bad.push("the dodge slot should offer roll, d: " + M.candidates(list, own, 3));
    if (M.candidates(list, ["a"], 1).join(",") !== ",a") bad.push("only owned powers are offered");
    let l = M.choose(list, PW.EMPTY_LOADOUT, own, 0, "a");
    if (l.slots.join(",") !== "a,,") bad.push("choose should put a in slot 1, got " + l.slots);
    const pl = M.pickList(list, l, own, 1);
    if (JSON.stringify(pl.map(c => [c.id, c.other, c.current])) !== JSON.stringify([["", -1, true], ["a", 0, false], ["b", -1, false]])) bad.push("slot 2's list should mark a as in slot 1: " + JSON.stringify(pl));
    if (M.pickList(list, l, own, 0).find(c => c.id === "a").other !== -1) bad.push("a power is not 'in another slot' in its own slot");
    if (M.choose(list, l, own, 1, "a") !== l) bad.push("choosing a power that sits in another slot must be refused");
    l = M.choose(list, l, own, 1, "b"); l = M.choose(list, l, own, 0, ""); if (l.slots.join(",") !== ",b,") bad.push("the empty choice should clear a slot, got " + l.slots);
    if (M.choose(list, l, own, 2, "x") !== l) bad.push("a power that is not built is refused");
    l = M.choose(list, l, own, 3, "d"); if (l.dodge !== "d") bad.push("the dodge slot takes d");
    if (M.initials("Pistol parry") !== "PP" || M.initials("Requiem") !== "R") bad.push("initials: PP and R");
    const labels = { Gunslinger: "the Gunslinger", Samurai_Fight: "the Samurai" };
    if (M.sourceLine(list[0], labels) !== "A gift from the Gunslinger, spared" || M.sourceLine(list[1], labels) !== "The Brand tree, tier 3" || M.sourceLine(list[3], labels) !== "Taken from the Samurai, slain") bad.push("source lines are wrong: " + [0, 1, 3].map(i => M.sourceLine(list[i], labels)));
    return bad;
  }],

  // Power energy (tools/powers/runtime.js): 20 at the start of every fight, each power costs some, a deathblow gives 10 back up to 20.
  ["Power energy: a fight starts at 20; each use takes the power's cost (Blood pact 2) and the readout shows what is left; with too little, R does nothing and says so; a deathblow gives 10 back once, never above 20; debug key U makes powers free; every active has a cost", () => {
    const code = script("Combat_Shared", "const POWER = {"), bad = [], saved = global.PIXI, texts = [];
    global.PIXI = Object.assign({}, saved, { Text: function (t) { this.text = t; this.x = 0; this.y = 0; texts.push(this); } });
    try {
      const G = vars({ LoadoutSlot1: "blood_pact", LoadoutSlot2: "", LoadoutSlot3: "" });
      const pv = vars({ MaxHealth: 100, Health: 100, Stamina: 20, MaxStamina: 100, SacrificeHP: 0, BloodPactCost: 0.15, BloodPactFloor: 0.2, ControlsLocked: 0, IsDead: 0, IsDeathblow: 0, IsGrabbed: 0, IsPostureBroken: 0 });
      const player = obj("Player", { extra: { getVariables: () => pv } });
      let pressed = new Set();
      const gd = { evtTools: { input: { wasKeyJustPressed: (s, k) => pressed.has(k), isKeyPressed: () => false } } };
      const scene = { getName: () => "Samurai_Fight", getObjects: n => n === "Player" ? [player] : [], getElapsedTime: FRAME,
        getLayer: layerOf({ addChild() {} }), getGame: () => ({ getVariables: () => G, getGameResolutionHeight: () => 720 }) };
      const fn = scriptFn(code), frame = keys => { pressed = new Set(keys || []); fn(scene, gd); pressed = new Set(); }, run = n => { for (let i = 0; i < n; i++) frame(); };
      const energy = () => scene.__powers.energy, hud = () => (texts[texts.length - 1] || { text: "" }).text;
      run(2);
      if (energy() !== 20) bad.push("a fight should start with 20 energy, has " + energy());
      frame(["r"]); run(2);
      if (energy() !== 18 || pv.get("SacrificeHP").getAsNumber() !== 15) bad.push("Blood pact should take 2 energy (and its HP): energy " + energy());
      if (!/Energy 18 \/ 20/.test(hud())) bad.push("the readout should show the energy left, got " + JSON.stringify(hud()));
      for (let i = 0; i < 9; i++) { run(100); frame(["r"]); }
      if (energy() !== 0) bad.push("ten Blood pacts should use all 20, left " + energy());
      const paid = pv.get("SacrificeHP").getAsNumber(); run(100); frame(["r"]); run(1);
      if (pv.get("SacrificeHP").getAsNumber() !== paid || energy() !== 0) bad.push("with no energy R must do nothing");
      if (!/Not enough energy/.test(hud())) bad.push("with no energy the readout should say so, got " + JSON.stringify(hud()));
      pv.get("IsDeathblow").setBoolean(true); run(30);
      if (energy() !== 10) bad.push("a deathblow should give 10 back once (however long it lasts), has " + energy());
      pv.get("IsDeathblow").setBoolean(false); run(2); pv.get("IsDeathblow").setBoolean(true); run(2); pv.get("IsDeathblow").setBoolean(false); run(2);
      pv.get("IsDeathblow").setBoolean(true); run(2); pv.get("IsDeathblow").setBoolean(false); run(2);
      if (energy() !== 20) bad.push("energy must never go above 20, has " + energy());
      frame(["u"]); run(100); frame(["r"]); run(2);
      if (energy() !== 20) bad.push("with debug key U powers should be free, energy " + energy());
      // Every active has a cost, Requiem the most.
      const costs = {}; for (const m of code.matchAll(/name: "([^"]+)", cooldown: [\d.]+, cost: (\d+),/g)) costs[m[1]] = +m[2];
      for (const n of ["Poison stab", "Requiem", "Bloom", "Berserk", "Petal step", "Petal counter", "Pistol parry", "Zoomies", "Decoy", "Cinder blade", "Flame attack", "Blood pact"]) if (!(costs[n] > 0)) bad.push(n + " has no energy cost");
      if (Math.max(...Object.values(costs)) !== costs.Requiem) bad.push("Requiem should cost the most");
    } finally { global.PIXI = saved; }
    return bad;
  }],

  ["Powers in a fight (phase 4, slice 2): R uses the selected power, Blood pact pays a part of max HP as sacrificed HP and refills stamina (not when too weak, not on cooldown, not while locked), a tap of E selects the next, the tutorial and hub have none, debug key X equips it", () => {
    const code = script("Combat_Shared", "const POWER = {"), bad = [], saved = global.PIXI;
    const texts = [];
    global.PIXI = Object.assign({}, saved, { Text: function (t) { this.text = t; this.x = 0; this.y = 0; texts.push(this); } });
    try {
      const make = (sceneName, slot1, extra) => {
        const G = vars({ LoadoutSlot1: slot1 || "", LoadoutSlot2: (extra && extra.slot2) || "", LoadoutSlot3: "" });
        const pv = vars(Object.assign({ MaxHealth: 100, Health: 100, Stamina: 20, MaxStamina: 100, SacrificeHP: 0, BloodPactCost: 0.15, BloodPactFloor: 0.2,
          ControlsLocked: 0, IsDead: 0, IsDeathblow: 0, IsGrabbed: 0, IsPostureBroken: 0 }, extra && extra.p));
        const player = obj("Player", { extra: { getVariables: () => pv } });
        let pressed = new Set(), held = new Set();
        const gd = { evtTools: { input: { wasKeyJustPressed: (s, k) => pressed.has(k), isKeyPressed: (s, k) => held.has(k) } } };
        const root = { addChild() {} };
        const scene = { getName: () => sceneName, getObjects: n => n === "Player" ? [player] : [], getElapsedTime: FRAME,
          getLayer: layerOf(root), getGame: () => ({ getVariables: () => G, getGameResolutionHeight: () => 720 }) };
        const fn = scriptFn(code);
        const frame = (opts) => { pressed = new Set((opts && opts.press) || []); held = new Set((opts && opts.hold) || []); fn(scene, gd); pressed = new Set(); };
        const run = (n, opts) => { for (let i = 0; i < n; i++) frame(opts); };
        const n = k => pv.get(k).getAsNumber(), hud = () => (texts[texts.length - 1] || { text: "" }).text;
        return { frame, run, n, G, pv, hud, scene, texts: () => texts };
      };
      let s = make("Samurai_Fight", "");
      s.run(3, { press: ["r"] }); if (s.n("SacrificeHP") !== 0 || s.n("Stamina") !== 20) bad.push("R with nothing equipped did something");
      s = make("Samurai_Fight", "blood_pact"); s.run(2);
      if (!/^R  Blood pact/.test(s.hud())) bad.push("the readout should say R  Blood pact, got " + JSON.stringify(s.hud()));
      s.frame({ press: ["r"] });
      if (s.n("Stamina") !== 100 || s.n("SacrificeHP") !== 15) bad.push("Blood pact should refill stamina and sacrifice 15 HP, got stamina " + s.n("Stamina") + ", sacrifice " + s.n("SacrificeHP"));
      if (!/Blood pact  -15 HP/.test(s.hud())) bad.push("the readout should show the cost, got " + JSON.stringify(s.hud()));
      s.pv.get("Stamina").setNumber(10); s.pv.get("SacrificeHP").setNumber(0);
      s.frame({ press: ["r"] }); if (s.n("SacrificeHP") !== 0) bad.push("Blood pact worked again at once (it has a cooldown)");
      s.run(100); s.frame({ press: ["r"] }); if (s.n("SacrificeHP") !== 15 || s.n("Stamina") !== 100) bad.push("Blood pact should work again after its cooldown");
      // Too weak: 30 HP minus a 15 HP cost leaves 15, under the floor of 20% of max.
      s = make("Samurai_Fight", "blood_pact", { p: { Health: 30 } }); s.run(2); s.frame({ press: ["r"] });
      if (s.n("SacrificeHP") !== 0 || s.n("Stamina") !== 20) bad.push("Blood pact worked when it would leave under the floor");
      if (!/Too weak/.test(s.hud())) bad.push("the readout should say too weak, got " + JSON.stringify(s.hud()));
      s.pv.get("Health").setNumber(100); s.frame({ press: ["r"] }); if (s.n("SacrificeHP") !== 15) bad.push("a refused Blood pact must not start the cooldown");
      // The player cannot act.
      for (const flag of ["ControlsLocked", "IsDead", "IsDeathblow", "IsGrabbed", "IsPostureBroken"]) { s = make("Samurai_Fight", "blood_pact", { p: { [flag]: 1 } }); s.run(2); s.frame({ press: ["r"] }); if (s.n("SacrificeHP") !== 0) bad.push("Blood pact worked while " + flag); }
      // No powers in the tutorial or the hub.
      for (const name of ["Tutorial_Level", "HUB_Area"]) { s = make(name, "blood_pact"); s.run(2); s.frame({ press: ["r"] }); if (s.n("SacrificeHP") !== 0) bad.push("Blood pact worked in " + name); }
      // E: a tap selects the next filled slot; a long hold (the mercy) does not.
      s = make("Samurai_Fight", "blood_pact", { slot2: "blood_pact" }); s.run(2);
      if (!/tap E/.test(s.hud())) bad.push("with two powers the readout should say tap E, got " + JSON.stringify(s.hud()));
      if (s.scene.__powers.sel !== 0) bad.push("the first filled slot should be selected at the start, got " + s.scene.__powers.sel);
      s.run(5, { hold: ["e"] }); s.frame();
      if (s.scene.__powers.sel !== 1) bad.push("a tap of E should select the next slot, got " + s.scene.__powers.sel);
      s.run(5, { hold: ["e"] }); s.frame();
      if (s.scene.__powers.sel !== 0) bad.push("a second tap should wrap to the first slot, got " + s.scene.__powers.sel);
      s.run(90, { hold: ["e"] }); s.frame();
      if (s.scene.__powers.sel !== 0) bad.push("holding E for 1.5 s (the mercy) must not change the selection, got " + s.scene.__powers.sel);
      // Right / Left arrow (the controller's D-pad): next / previous on the press, wrapping; held, it does not repeat.
      s.frame({ press: ["Left"] });
      if (s.scene.__powers.sel !== 1) bad.push("Left from the first slot should wrap to the last, got " + s.scene.__powers.sel);
      s.run(30, { hold: ["Left"] });
      if (s.scene.__powers.sel !== 1) bad.push("holding Left must not keep switching, got " + s.scene.__powers.sel);
      s.frame({ press: ["Right"] });
      if (s.scene.__powers.sel !== 0) bad.push("Right from the last slot should wrap to the first, got " + s.scene.__powers.sel);
      s = make("Samurai_Fight", "blood_pact"); s.run(2); s.frame({ press: ["Right"] });
      if (s.scene.__powers.sel !== 0) bad.push("with one power, Right must keep it selected, got " + s.scene.__powers.sel);
      // Debug X equips Blood pact in slot 1.
      s = make("Samurai_Fight", ""); s.frame({ press: ["x"] }); if (s.G.get("LoadoutSlot1").getAsString() !== "blood_pact") bad.push("debug X should equip Blood pact in slot 1 first");
      s.frame({ press: ["x"] }); if (s.G.get("LoadoutSlot1").getAsString() !== "requiem") bad.push("a second debug X should equip Requiem, got " + s.G.get("LoadoutSlot1").getAsString());
      s.frame({ press: ["x"] }); if (s.G.get("LoadoutSlot1").getAsString() !== "poison_stab") bad.push("a third debug X should equip Poison stab");
      s.frame({ press: ["x"] }); if (s.G.get("LoadoutSlot1").getAsString() !== "bloom") bad.push("a fourth debug X should equip Bloom");
      s.frame({ press: ["x"] }); if (s.G.get("LoadoutSlot1").getAsString() !== "berserk") bad.push("a fifth debug X should equip Berserk");
      s.frame({ press: ["x"] }); if (s.G.get("LoadoutSlot1").getAsString() !== "petal_step") bad.push("a sixth debug X should equip Petal step");
      s.frame({ press: ["x"] }); if (s.G.get("LoadoutSlot1").getAsString() !== "petal_counter") bad.push("a seventh debug X should equip Petal counter");
      s.frame({ press: ["x"] }); if (s.G.get("LoadoutSlot1").getAsString() !== "pistol_parry") bad.push("an eighth debug X should equip Pistol parry");
      s.frame({ press: ["x"] }); if (s.G.get("LoadoutSlot1").getAsString() !== "zoomies") bad.push("a ninth debug X should equip Zoomies");
      s.frame({ press: ["x"] }); if (s.G.get("LoadoutSlot1").getAsString() !== "decoy") bad.push("a tenth debug X should equip Decoy");
      s.frame({ press: ["x"] }); if (s.G.get("LoadoutSlot1").getAsString() !== "cinder_blade") bad.push("an eleventh debug X should equip Cinder blade");
      s.frame({ press: ["x"] }); if (s.G.get("LoadoutSlot1").getAsString() !== "flame_attack") bad.push("a twelfth debug X should equip the Flame attack");
      s.frame({ press: ["x"] }); if (s.G.get("LoadoutSlot1").getAsString() !== "blood_pact") bad.push("a thirteenth debug X should go round to Blood pact");
    } finally { global.PIXI = saved; }
    return bad;
  }],

  ["Zoomies (the Cat's pet ending): owned only after the pet ending; R puts the cat behind the player, it bows, then sprints across the arena the way he faces and hits once as it passes a boss that can be hurt (a miss if the boss is the other way); no lock; the events take HP and add posture without filling it", () => {
    const code = script("Combat_Shared", "const POWER = {"), bad = [], PW = require("../powers/powers.js");
    const own = beaten => PW.owned(PW.POWERS, beaten, { brand: 0, mercy: 0 }).indexOf("zoomies") >= 0;
    if (!own({ Cat_Fight: true, Cat_Friend: true })) bad.push("the pet ending should give Zoomies");
    if (own({ Cat_Fight: true }) || own({ Cat_Fight: true, Cat_Fight_Spared: true })) bad.push("neither killing nor sparing the Cat gives Zoomies");
    const make = (over) => {
      const G = vars({ LoadoutSlot1: "zoomies", LoadoutSlot2: "", LoadoutSlot3: "" });
      const init = Object.assign({ MaxHealth: 100, Health: 100, BossX: 700, BossY: 450, BossVulnerable: 1 }, ...["ControlsLocked", "IsDead", "IsDeathblow", "IsGrabbed", "IsPostureBroken", "DeflectDisabled", "ZoomiesFire", "BerserkLeft", "PetalGuardLeft", "PetalSoak"].map(n => ({ [n]: 0 })), over);
      const pv = vars(init);
      const player = obj("Player", { extra: { getVariables: () => pv, getCenterXInScene: () => (over && over.PX) || 400, getScaleX: () => 2.2, getY: () => 500, getZOrder: () => 10, isFlippedX: () => !!(over && over.FacingLeft) } });
      const cat = { xs: [], anims: [], flip: null, gone: false };
      let pressed = new Set();
      const gd = { evtTools: { input: { wasKeyJustPressed: (sc, k) => pressed.has(k), isKeyPressed: () => false } } };
      const scene = { getName: () => "Samurai_Fight", getObjects: n => n === "Player" ? [player] : [], getElapsedTime: FRAME, getLayer: () => Object.assign({ getRenderer: () => ({ getRendererObject: () => ({ addChild() {} }) }) }, over && over.CamX ? { getCameraX: () => over.CamX, getCameraWidth: () => 1280 } : {}),
        createObject: n => n !== "Player_Cat" ? null : { setAnimationName: a => cat.anims.push(a), pauseAnimation() {}, setAnimationFrame() {}, setScale() {}, flipX: v => { cat.flip = v; }, setPosition: x => cat.xs.push(x), setZOrder() {}, setOpacity() {}, deleteFromScene: () => { cat.gone = true; } },
        getGame: () => ({ getVariables: () => G, getGameResolutionHeight: () => 720, getGameResolutionWidth: () => 1280 }) };
      const fn = scriptFn(code);
      const frame = k => { pressed = new Set(k || []); fn(scene, gd); pressed = new Set(); };
      const play = () => { let hits = 0, at = null, locked = false; for (let i = 0; i < 150; i++) { frame(); if (pv.get("ZoomiesFire").getAsNumber() === 1) { hits++; at = cat.xs[cat.xs.length - 1]; pv.get("ZoomiesFire").setNumber(0); } if (pv.get("ControlsLocked").getAsNumber()) locked = true; } return { hits, at, locked }; };
      return { frame, play, cat, pv, active: () => !!(scene.__powers && scene.__powers.zoomies) };
    };
    const saved = global.PIXI; global.PIXI = {};
    try {
      { // A wide arena (HUB_Shade): the player stands far from x 0, and the cat runs until it leaves the SCREEN, not until x passes the game's width (it used to vanish at once).
        const s = make({ PX: 1400, BossX: 1700, CamX: 1500 }); s.frame(); s.frame(["r"]);
        const r = s.play(); if (r.hits !== 1) bad.push("in a wide arena the cat must still reach a boss 300 px ahead (hits " + r.hits + ")");
      }
      for (const [left, bossX, label] of [[0, 700, "facing right"], [1, 150, "facing left"]]) {
        const s = make({ FacingLeft: left, BossX: bossX }); s.frame(); s.frame(["r"]);
        const behind = 400 + (left ? 120 : -120);
        if (s.cat.xs[0] !== behind) bad.push(label + ": the cat should appear behind him at " + behind + ", was " + s.cat.xs[0]);
        const r = s.play();
        if (r.hits !== 1 || Math.abs(r.at - bossX) > 25) bad.push(label + ": one hit as it passes the boss, got " + r.hits + " at " + r.at);
        if (r.locked) bad.push(label + ": the player must stay free");
        if (s.cat.flip !== !!left) bad.push(label + ": the cat faces the way it runs");
        if (s.cat.anims.join() !== "Bow,Dash") bad.push(label + ": the bow, then the dash, got " + s.cat.anims);
        const end = s.cat.xs[s.cat.xs.length - 1];
        if (!s.cat.gone || s.active() || (left ? end > 0 : end < 1280)) bad.push(label + ": it should run off the far side and be removed, ended at " + end);
        s.frame(["r"]); if (s.active()) bad.push(label + ": Zoomies has a cooldown");
      }
      { const h = make(); h.frame(); h.frame(["r"]); h.play(); if (h.pv.get("PistolParried").getAsNumber() !== 1) bad.push("a hit should also cut off what a flinch cannot (the stun)"); }
      let s = make({ BossX: 150 }); s.frame(); s.frame(["r"]); if (s.play().hits !== 0) bad.push("a boss behind the cat's path is missed");
      s = make({ BossVulnerable: 0 }); s.frame(); s.frame(["r"]); if (s.active()) bad.push("refused on a boss that cannot be hurt");
      s = make(); s.frame(); s.frame(["r"]); s.pv.get("BossVulnerable").setNumber(0); if (s.play().hits !== 0) bad.push("a boss that turned invulnerable takes nothing");
    } finally { global.PIXI = saved; }
    const events = JSON.stringify(load().sheets.find(x => x.name === "Combat_Shared").events);
    for (const part of ["Zoomies, the hit", "Zoomies, the posture", "Zoomies: clear the request.", "Zoomies, the stun", "Zoomies, bleeding: while", "Zoomies, bleeding: its time runs out.", "max(Enemy.Variable(Health) - Player.Variable(BleedDPS) * TimeDelta(), min(Enemy.Variable(Health), 1))", "Player.Variable(BleedTime)", "ZoomiesPostureFrac), Enemy.Variable(MaxPosture) - 1)"]) if (!events.includes(part)) bad.push("Combat_Shared is missing: " + part);
    // Bleeding's look: drops and an icon left of the HP bar while Player.BleedLeft runs, on any boss; gone afterwards, and at once with a mercy.
    const made = [], Gfx = function () { const g = this; g.calls = 0; for (const m of ["clear", "beginFill", "endFill", "drawCircle", "drawEllipse", "drawPolygon"]) g[m] = () => { if (m.startsWith("draw")) g.calls++; }; g.destroy = () => { g.gone = true; }; made.push(g); };
    for (const bossName of ["Samurai_NPC", "Leaf_Ranger", "Gunslinger_NPC", "Fire_Knight", "Cat", "Bladekeeper", "Shade"]) {
      made.length = 0; global.PIXI = { Graphics: Gfx };
      try {
        const G = vars({ LoadoutSlot1: "", LoadoutSlot2: "", LoadoutSlot3: "" }), pv = vars({ BleedLeft: 2, BossX: 700, BossY: 450, BossVulnerable: 1, IsDead: 0, IsDeathblow: 0 });
        const player = obj("Player", { extra: { getVariables: () => pv, getCenterXInScene: () => 400, getScaleX: () => 2.2, getY: () => 500 } });
        let hidden = false;
        const bar = { getX: () => 360, getY: () => 680, getWidth: () => 560, getHeight: () => 26, getLayer: () => "UI", isHidden: () => false }, bossVars = vars({ Lives: 2, IsPostureBroken: 0, AIState: "Neutral" }), boss = { isHidden: () => hidden, getVariables: () => bossVars };
        const scene = { getName: () => "Cat_Fight", getObjects: n => n === "Player" ? [player] : n === "Enemy_HP_Bar" ? [bar] : n === bossName ? [boss] : [], getElapsedTime: FRAME, getLayer: () => ({ getRenderer: () => ({ getRendererObject: () => ({ addChild() {} }) }) }),
          getGame: () => ({ getVariables: () => G, getGameResolutionHeight: () => 720, getGameResolutionWidth: () => 1280 }) };
        const fn = scriptFn(code), gd = { evtTools: { input: { wasKeyJustPressed: () => false, isKeyPressed: () => false } } };
        for (let i = 0; i < 40; i++) fn(scene, gd);
        const q = scene.__powers.bleed;
        if (!q || !q.drops.length || !q.icon || !q.icon.visible || !q.icon.calls) { bad.push(bossName + ": it should drip and show the icon"); continue; }
        hidden = true; for (let i = 0; i < 90; i++) fn(scene, gd); if (q.drops.length) bad.push(bossName + ": no new drops while it is hidden");
        pv.get("BleedLeft").setNumber(0); for (let i = 0; i < 150; i++) fn(scene, gd);
        if (scene.__powers.bleed || made.some(g => !g.gone)) bad.push(bossName + ": the overlay and the icon go when the bleeding ends");
        // Anything that changes the fight cuts it at once: nothing carries over.
        hidden = false;
        for (const [why, set, undo, frames] of [
          ["a posture break", () => bossVars.get("IsPostureBroken").setNumber(1), () => bossVars.get("IsPostureBroken").setNumber(0), 1],
          ["a lost life", () => bossVars.get("Lives").setNumber(1), () => bossVars.get("Lives").setNumber(2), 1],
          ["a deathblow", () => pv.get("IsDeathblow").setNumber(1), () => pv.get("IsDeathblow").setNumber(0), 1],
          ["an intermission", () => bossVars.get("AIState").setString("Intermission"), () => bossVars.get("AIState").setString("Neutral"), 1],
          ["a long protected stretch", () => pv.get("BossVulnerable").setNumber(0), () => pv.get("BossVulnerable").setNumber(1), 55]]) {
          pv.get("BossVulnerable").setNumber(1); pv.get("BleedLeft").setNumber(6); for (let i = 0; i < 30; i++) fn(scene, gd);
          made.length = 0; const live = scene.__powers.bleed; set(); for (let i = 0; i < frames; i++) fn(scene, gd);
          if (!live || scene.__powers.bleed || pv.get("BleedLeft").getAsNumber() !== 0 || !live.gfx.gone || !live.icon.gone) bad.push(bossName + ": " + why + " should cut the bleeding at once");
          undo();
        }
        pv.get("BossVulnerable").setNumber(1); pv.get("BleedLeft").setNumber(6); for (let i = 0; i < 10; i++) fn(scene, gd);
        pv.get("BossVulnerable").setNumber(0); for (let i = 0; i < 30; i++) fn(scene, gd);
        if (!scene.__powers.bleed) bad.push(bossName + ": a short dodge must not end the bleeding");
        pv.get("BossVulnerable").setNumber(1);
        pv.get("BleedLeft").setNumber(2); scene.__hideBars = true; fn(scene, gd);
        if (pv.get("BleedLeft").getAsNumber() !== 0 || scene.__powers.bleed) bad.push(bossName + ": a mercy ends the bleeding at once");
      } finally { global.PIXI = saved; }
    }
    return bad;
  }],

  ["Pistol parry (the Gunslinger's mercy gift): R is refused mid-action, on a boss that cannot be hurt or out of range; otherwise a locked 0.31 s hipshot (Player_Pistol) the way he faces (a miss if the boss is behind), the shot on the press, then the controls come back; a hit during it gives the controls back; only a shot inside the normal deflect's window touches the boss (posture, and a flinch or, mid-chain, a stagger out of that swing only); a bad shot has no extra lock", () => {
    const code = script("Combat_Shared", "const POWER = {"), bad = [];
    const clocks = [["Samurai_Boss", "Samurai_NPC"], ["Leaf_Ranger_Boss", "Leaf_Ranger"], ["Gunslinger", "Gunslinger_NPC"], ["Fire_Knight_Boss", "Fire_Knight"]].map(([where, boss]) => script(where, 'getObjects("' + boss + '") || [])[0];\nif (o && !o.__strikeClock)'));
    if (!require("../powers/powers.js").POWERS.find(p => p.id === "pistol_parry").built) bad.push("Pistol parry must be built in the registry");
    const make = (over, scene_, others) => {
      const G = vars({ LoadoutSlot1: "pistol_parry", LoadoutSlot2: "", LoadoutSlot3: "" });
      const names = ["ControlsLocked", "IsDead", "IsDeathblow", "IsGrabbed", "IsPostureBroken", "IsAttacking", "AllowCombo", "IsLunging", "IsRolling", "IsDeflecting", "IsHurt", "IsRooted", "RollQueued", "DeflectQueued", "DeflectDisabled", "ComboStep", "PistolFire", "PistolHit", "PistolTimed", "PistolParried", "BerserkLeft", "PetalGuardLeft", "PetalSoak"];
      const init = { MaxHealth: 100, Health: 100, PistolRange: 840, DeflectWindow: 0.25, PerfectFractionNow: 0.33, BossX: 600, BossY: 450, BossVulnerable: 1 };
      for (const n of names) init[n] = 0;
      const pv = vars(Object.assign(init, over)), seen = { anim: "Player_Idle", flip: null };
      const player = obj("Player", { extra: { getVariables: () => pv, getCenterXInScene: () => 400, getScaleX: () => 2.2, getY: () => 500, getZOrder: () => 10, flipX: v => { seen.flip = v; }, isFlippedX: () => !!(over && over.FacingLeft), setAnimationName: n => { seen.anim = n; }, setAnimationFrame() {}, playAnimation() {} } });
      let pressed = new Set();
      const gd = { evtTools: { input: { wasKeyJustPressed: (sc, k) => pressed.has(k), isKeyPressed: () => false } } };
      const scene = { getName: () => scene_ || "Samurai_Fight", getObjects: n => n === "Player" ? [player] : (others && others[n]) || [], getElapsedTime: FRAME, getLayer: () => ({ getRenderer: () => ({ getRendererObject: () => ({ addChild() {} }) }) }),
        getGame: () => ({ getVariables: () => G, getGameResolutionHeight: () => 720, getGameResolutionWidth: () => 1280 }) };
      const fn = scriptFn(code);
      for (const c of clocks) scriptFn(c)(scene, gd);   // each event-sheet boss's own sheet hangs its strike clock on it (tools/powers/clocks)
      const frame = k => { pressed = new Set(k || []); fn(scene, gd); pressed = new Set(); };
      const tick = () => { for (const c of clocks) scriptFn(c)(scene, gd); };   // (the boss sheets run theirs every frame too)
      return { frame, tick, run: n => { for (let i = 0; i < n; i++) frame(); }, n: k => pv.get(k).getAsNumber(), pv, seen, active: () => !!(scene.__powers && scene.__powers.pistol) };
    };
    const saved = global.PIXI;
    global.PIXI = {};
    try {
      for (const [over, label] of [[{ BossVulnerable: 0 }, "an invulnerable boss"], [{ BossX: 1300 }, "a boss 900 px away"], [{ IsAttacking: 1 }, "an attack"], [{ IsRolling: 1 }, "a roll"], [{ IsDeflecting: 1 }, "a deflect"], [{ IsHurt: 1 }, "a hit reaction"]]) {
        const s = make(over); s.run(2); s.frame(["r"]); if (s.active()) bad.push(label + ": Pistol parry must be refused"); s.run(30); if (s.n("PistolFire") !== 0) bad.push(label + ": no shot");
      }
      // A refused try spends no cooldown.
      let s = make({ BossX: 1300 }); s.run(2); s.frame(["r"]); s.pv.get("BossX").setNumber(600); s.frame(["r"]); if (!s.active()) bad.push("a refused try must not start the cooldown");
      // The hipshot: locked, no deflect, the pose, facing the boss; the shot at about 0.12 s; free again at about 0.36 s.
      s = make({ BossX: 200, FacingLeft: 1 }); s.run(2); s.frame(["r"]);
      if (s.n("ControlsLocked") !== 1 || s.n("DeflectDisabled") !== 1) bad.push("the shot locks him and shuts deflecting");
      if (s.seen.anim !== "Player_Pistol") bad.push("he plays Player_Pistol, got " + s.seen.anim);
      let shotAt = -1, bangs = 0, hits = 0, freeAt = -1;
      for (let f = 1; f <= 60; f++) {
        s.frame();
        if (s.n("PistolFire") === 1) { bangs++; if (shotAt < 0) shotAt = f / 60; s.pv.get("PistolFire").setNumber(0); }
        if (s.n("PistolHit") === 1) { hits++; s.pv.get("PistolHit").setNumber(0); }
        if (freeAt < 0 && s.n("ControlsLocked") === 0) freeAt = f / 60;
      }
      if (bangs !== 1 || hits !== 0) bad.push("an untimed shot is one bang and no hit on him, got " + bangs + " and " + hits);
      if (shotAt > 0.04) bad.push("the shot comes about 0.03 s in (the second game frame), came at " + shotAt);
      s = make({ BossX: 1200 }); s.run(2); s.frame(["r"]); if (!s.active()) bad.push("the shot reaches 800 px: about the whole arena");
      s = make({ BossX: 200, FacingLeft: 1 }); s.run(2); s.frame(["r"]); s.run(60);
      if (freeAt < 0.28 || freeAt > 0.37) bad.push("a mistimed shot frees him as the draw ends (about 0.31 s), was free at " + freeAt);
      if (s.n("DeflectDisabled") !== 0 || s.seen.anim !== "Player_Idle" || s.active()) bad.push("afterwards: deflect open, idle, sequence over");
      // The cooldown: 10 s.
      s.frame(["r"]); if (s.active()) bad.push("Pistol parry has a cooldown");
      s.run(60 * 10); s.frame(["r"]); if (!s.active()) bad.push("Pistol parry works again after 10 s");
      // His back to the boss: the shot goes the way he faces, misses, and still spends the cooldown. He is never turned round.
      for (const [bossX, left, label] of [[200, 0, "facing right, boss on the left"], [600, 1, "facing left, boss on the right"]]) {
        const w = make({ BossX: bossX, FacingLeft: left }); w.run(2); w.frame(["r"]);
        if (!w.active()) bad.push(label + ": he can still shoot");
        w.run(60);
        if (w.n("PistolFire") !== 1 || w.n("PistolHit") !== 0 || w.n("PistolTimed") !== 0) bad.push(label + ": the gun fires and hits nothing");
        if (w.seen.flip !== null) bad.push(label + ": the shot must not turn him");
        w.frame(["r"]); if (w.active()) bad.push(label + ": the wasted shot spends the cooldown");
      }
      // A boss that cannot be hurt at the shot: a bang, no hit.
      s = make(); s.run(2); s.frame(["r"]); s.pv.get("BossVulnerable").setNumber(0); s.run(12); if (s.n("PistolHit") !== 0 || s.n("PistolFire") !== 1) bad.push("a boss that turned invulnerable: the gun fires, nothing is hit");
      // The shot leaves on the press; a hit right after it still gives the controls back.
      s = make(); s.run(2); s.frame(["r"]); if (s.n("PistolFire") !== 1) bad.push("the shot leaves on the press, like a deflect raised at once"); s.pv.get("IsHurt").setNumber(1); s.run(30); if (s.n("ControlsLocked") !== 0 || s.n("DeflectDisabled") !== 0) bad.push("a hit during the shot gives the controls back");
      // A grab keeps its own lock.
      s = make(); s.run(2); s.frame(["r"]); s.run(2); s.pv.get("IsGrabbed").setNumber(1); s.run(30); if (s.n("ControlsLocked") !== 1) bad.push("a grab during the shot keeps him locked");
      s = make({}, "HUB_Area"); s.run(2); s.frame(["r"]); if (s.active()) bad.push("no Pistol parry in the hub");
    } finally { global.PIXI = saved; }
    // The timing: only a shot that lands within PistolWindow before the strike is timed. A boss object stands in for each wind-up.
    global.PIXI = {};
    try {
      const timed = (name, bossVars, extra) => {
        const bv = vars(bossVars), seen = {}, boss = obj(name, { extra: Object.assign({ getVariables: () => bv, setAnimationName: n => { seen.anim = n; }, setAnimationFrame: f => { seen.frame = f; } }, extra) });
        const s = make({ DeflectWindow: 0.35 }, "Samurai_Fight", { [name]: [boss] }); s.run(2); s.frame(["r"]); s.run(6);   // (a wide window: these cases test WHICH wind-ups are clocked)
        return { timed: s.n("PistolTimed") === 1, hit: s.n("PistolHit") === 1, parried: s.n("PistolParried") === 1, bv, seen };
      };
      const sam = over => Object.assign({ AIState: "Attacking", ComboCount: 2, AttackSubState: 3, SkillStep: 0, SwingPause: 0.5, DashType: "" }, over);
      const swing = since => timed("Samurai_NPC", sam({}), { getAnimationFrame: () => 3, getTimerElapsedTimeInSeconds: () => since });
      let r = swing(0.3); if (!r.timed || !r.hit || !r.parried) bad.push("a shot 0.2 s before the Samurai's swing is timed");
      // Mid-chain: no flinch (the chain goes on), the boss reels out of that swing, and the next one can be shot at once.
      {
        let reels = 0;
        const boss = obj("Samurai_NPC", { extra: { __strikeClock: true, __strikeIn: 0.05, __moreHits: true, __parryReel: () => { reels++; } } });
        const s = make({}, "Samurai_Fight", { Samurai_NPC: [boss] }); s.run(2);
        for (let hit = 1; hit <= 3; hit++) {
          if (hit === 3) boss.__moreHits = false;
          s.pv.get("PistolTimed").setNumber(0); s.frame(["r"]); s.run(2);
          if (s.n("PistolTimed") !== 1) bad.push("hit " + hit + " of a chain must be shootable");
          if ((s.n("PistolHit") === 1) !== (hit === 3)) bad.push("only the chain's last hit flinches (hit " + hit + ")");
          if (reels !== Math.min(hit, 2)) bad.push("a mid-chain shot makes him reel (hit " + hit + ", reels " + reels + ")");
          s.run(30);
        }
      }
      // The Samurai's and the Fire Knight's reel: the shot swing is cut off, then the next one of the same chain starts.
      {
        const reel = (name, bossVars, extra) => {
          const bv = vars(bossVars), seen = {}, boss = obj(name, { extra: Object.assign({ getVariables: () => bv, setAnimationName: n => { seen.anim = n; }, setAnimationFrame: f => { seen.frame = f; } }, extra) });
          const s = make({ DeflectWindow: 0.35 }, "Samurai_Fight", { [name]: [boss] }); s.run(2); s.frame(["r"]); s.run(3);
          return { bv, seen, later: () => { for (let i = 0; i < 40; i++) { s.frame(); s.tick(); } } };
        };
        const sam = reel("Samurai_NPC", { AIState: "Attacking", AttackSubState: 3, ComboCount: 0, SwingPause: 0.5 }, { getAnimationFrame: () => 3, getTimerElapsedTimeInSeconds: () => 0.3 });
        if (sam.bv.get("AttackSubState").getAsNumber() !== 9 || sam.seen.anim !== "Samurai_Stagger") bad.push("a shot on the Samurai's first swing: he staggers and the swing is never dealt");
        sam.later();
        if (sam.bv.get("ComboCount").getAsNumber() !== 1 || sam.bv.get("AttackSubState").getAsNumber() !== 1 || sam.seen.anim !== "Samurai_Attack") bad.push("after the reel the Samurai goes on with his second swing");
        const fk = reel("Fire_Knight", { AIState: "Combo", Step: 0, StateT: 0.5, Kind: "C" }, { getAnimationFrame: () => 2, getAnimationName: () => "FK_2_atk" });
        if (fk.bv.get("AIState").getAsString() !== "Reel" || fk.seen.anim !== "FK_take_hit") bad.push("a shot on the Fire Knight's first combo hit: he staggers");
        fk.later();
        if (fk.bv.get("AIState").getAsString() !== "Combo" || fk.bv.get("Step").getAsNumber() !== 1 || fk.seen.anim !== "FK_2_atk" || fk.seen.frame !== 5) bad.push("after the reel the Fire Knight's combo resumes past the first hit");
      }
      r = swing(0.0); if (r.timed || r.hit) bad.push("a shot 0.5 s before the swing is too early: nothing happens to him");
      r = timed("Samurai_NPC", sam({ AIState: "AggroReady" }), { getAnimationFrame: () => 0 }); if (r.timed) bad.push("nothing winding up: not timed");
      r = timed("Samurai_NPC", sam({ AIState: "GrabReach", SkillStep: 1 }), { getAnimationFrame: () => 0 }); if (r.timed) bad.push("a grab cannot be parried");
      r = timed("Samurai_NPC", sam({ AIState: "Quickdraw", SkillStep: 1 }), { getAnimationFrame: () => 5 }); if (!r.timed) bad.push("the quickdraw is timed shortly before the cut leaves him");
      r = timed("Leaf_Ranger", { AIState: "Air", Step: 1, AirKind: "poison", StateT: 0 }, { getAnimationFrame: () => 3 });
      if (!r.timed || r.bv.get("Step").getAsNumber() !== 3 || r.bv.get("AirKind").getAsString() !== "" || r.seen.anim !== "Ranger_jump_down") bad.push("a timed shot on the Ranger's air arrow: it is never loosed and he comes down");
      const gun = over => Object.assign({ AIPaused: 0, IsPostureBroken: 0, IsDashing: 0, StunSniperActive: 0, StunSniperShotDone: 0, FanShotsLeft: 0, HasFired: 0, WeaponFireTime: 1.12, WeaponAnimTime: 0.9, GunAnimSpeedNow: 1 }, over);
      r = timed("Gunslinger_NPC", gun({}), { getAnimationName: () => "attack_shotgun" });
      if (!r.timed || r.bv.get("WeaponAnimTime").getAsNumber() !== 0 || r.seen.frame !== 0) bad.push("a timed shot makes the Gunslinger start his wind-up over");
      r = timed("Gunslinger_NPC", gun({ FanShotsLeft: 3, FanNextGap: 0.15 }), { getAnimationName: () => "attack_pistol", getTimerElapsedTimeInSeconds: () => 0 });
      if (!r.timed || r.bv.get("FanShotsLeft").getAsNumber() !== 0) bad.push("a timed shot ends the Gunslinger's fan");
      r = timed("Gunslinger_NPC", gun({ WeaponAnimTime: 0.1 }), { getAnimationName: () => "attack_shotgun" }); if (r.timed || r.bv.get("WeaponAnimTime").getAsNumber() !== 0.1) bad.push("an early shot leaves the Gunslinger alone");
      // The Fire Knight (tools/powers/clocks/fire_knight.js): his blows by state, step and frame; the Flame Wave has super armour, so a timed shot snuffs it.
      const fk = (state, step, frame, kind) => timed("Fire_Knight", { AIState: state, Step: step, StateT: 0.5, Kind: kind || "" }, { getAnimationFrame: () => frame });
      r = fk("Slash", 0, 2); if (!r.timed) bad.push("a shot 0.12 s before the Fire Knight's slash is timed");
      r = fk("Slash", 0, 0); if (!r.timed) bad.push("the Fire Knight's slash is 0.24 s off at frame 0: timed");
      r = fk("Combo", 2, 12); if (!r.timed) bad.push("the Fire Knight's third combo hit is timed");
      r = fk("Combo", 3, 15, "C"); if (r.timed) bad.push("a combo with no eruption has nothing left after its third hit");
      r = fk("Combo", 3, 18, "E"); if (!r.timed) bad.push("the Fire Knight's eruption is timed");
      r = fk("Dash", 0, 1); if (!r.timed) bad.push("the Fire Knight's dash is timed in its crouch");
      r = fk("Flame", 1, 2); if (r.timed || r.bv.get("AIState").getAsString() !== "Flame") bad.push("a shot 0.7 s before the Flame Wave is early and leaves it alone");
      r = fk("Flame", 1, 9);
      if (!r.timed || r.bv.get("AIState").getAsString() !== "Stagger" || r.bv.get("Step").getAsNumber() !== 0 || r.seen.anim !== "FK_take_hit") bad.push("a timed shot snuffs the Fire Knight's Flame Wave and he reels");
      r = fk("Overheat", 0, 9); if (r.timed || r.bv.get("AIState").getAsString() !== "Overheat") bad.push("the Overheat is rolled away from, never parried");
      r = fk("Neutral", 0, 3); if (r.timed) bad.push("the Fire Knight standing in Neutral: not timed");
      r = timed("Cat", {}, { __strikeIn: 0.2 }); if (!r.timed) bad.push("the Cat's own clock is read");
      r = timed("Bladekeeper", {}, { __strikeIn: -1 }); if (r.timed) bad.push("no strike coming: not timed");
      r = timed("Shade", {}, { __strikeIn: 0.2 }); if (!r.timed) bad.push("the Shade's own clock is read");
      // The dash strike is invulnerable right up to the blow: a shot there still counts, as a deflect would.
      {
        const bv = vars({ AIState: "PassingStrike", SkillStep: 1, Invulnerable: 1 });
        const boss = obj("Samurai_NPC", { extra: { getVariables: () => bv, getAnimationFrame: () => 1, getTimerElapsedTimeInSeconds: () => 0 } });
        const s = make({ BossVulnerable: 0 }, "Samurai_Fight", { Samurai_NPC: [boss] }); s.run(2); s.frame(["r"]); s.run(3);
        if (s.n("PistolTimed") !== 1 || bv.get("Invulnerable").getAsBoolean()) bad.push("a shot at the invulnerable dash strike must count and open him to it");
      }
      // The window is the normal deflect's (0.25 s).
      for (const [strike, want] of [[0.05, true], [0.2, true], [0.4, false]]) {
        const s = make({}, "Samurai_Fight", { Samurai_NPC: [obj("Samurai_NPC", { extra: { __strikeClock: true, __strikeIn: strike } })] }); s.run(2); s.frame(["r"]); s.run(3);
        if ((s.n("PistolTimed") === 1) !== want) bad.push("a strike " + strike + " s off must " + (want ? "" : "not ") + "be timed");
        s.run(24); if (s.n("ControlsLocked") !== 0 || s.seen.anim !== "Player_Idle") bad.push("0.45 s after any shot he is free and idle, got " + s.seen.anim);
      }
    } finally { global.PIXI = saved; }
    // The kit: a move says when it strikes, and a timed shot cuts it off even when a flinch could not.
    {
      const kit = fs.readFileSync(path.join(__dirname, "..", "bosses", "kit.js"), "utf8");
      for (const need of ["k.telegraph", "__strikeIn", "PistolParried"]) if (!kit.includes(need)) bad.push("the boss kit needs " + need);
      for (const [file, least] of [["cat.js", 7], ["bladekeeper.js", 4], ["shade.js", 6]]) { const n = fs.readFileSync(path.join(__dirname, "..", "bosses", file), "utf8").split("k.telegraph(").length - 1; if (n < least) bad.push(file + " must time its attacks, found " + n); }
    }
    // The requests are cleared by PistolTimed (every counted shot sets it; a mid-chain one sets no PistolHit): left standing, it adds posture every frame.
    {
      const cs0 = load().sheets.find(x => x.name === "Combat_Shared");
      const clear = cs0.events.find(ev => JSON.stringify(ev.actions || []).includes('"PistolTimed","=","0"'));
      if (!clear || !JSON.stringify(clear.conditions).includes('"PistolTimed","=","1"')) bad.push("the clear event must run on PistolTimed");
    }
    // The animation and the events.
    const pl = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "Soul Rush.json"), "utf8")).objects.find(o => o.name === "Player");
    const anim = pl.animations.find(a => a.name === "Player_Pistol");
    if (!anim || anim.directions[0].sprites.length !== 6 || anim.directions[0].looping) bad.push("the Player needs Player_Pistol: 6 frames, not looping");
    const { sheets } = load(), cs = sheets.find(x => x.name === "Combat_Shared"); let hit = null, at = -1, playerHit = -1;
    cs.events.forEach((ev, i) => {
      const c = JSON.stringify(ev.conditions || []), a = JSON.stringify(ev.actions || []);
      if (ev.type === "BuiltinCommonInstructions::Standard" && c.includes('"PistolHit","=","1"') && a.includes("JustStaggered")) { hit = ev; at = i; }
      if (ev.type === "BuiltinCommonInstructions::Standard" && c.includes("HasHitThisSwing") && a.includes("JustHitByPlayer")) playerHit = i;
    });
    if (!hit) bad.push("the Pistol parry hit event is missing");
    else {
      const c = JSON.stringify(hit.conditions), a = JSON.stringify(hit.actions);
      if (!c.includes("Invulnerable") || !c.includes("IsPostureBroken")) bad.push("the hit skips an invulnerable or kneeling boss");
      if (a.includes('"Posture"')) bad.push("a shot adds no posture unless it is timed");
      const t = cs.events.find(ev => ev.type === "BuiltinCommonInstructions::Standard" && JSON.stringify(ev.conditions || []).includes('"PistolTimed","=","1"'));
      const ta = JSON.stringify((t && t.actions) || []), tc = JSON.stringify((t && t.conditions) || []);
      if (!ta.includes("PistolPostureFrac") || ta.includes("Enemy.Variable(MaxPosture) - 1") || !ta.includes("min(Enemy.Variable(Posture) + Enemy.Variable(MaxPosture) * Player.Variable(PistolPostureFrac), Enemy.Variable(MaxPosture))")) bad.push("a timed shot adds PistolPostureFrac of the bar and may fill it to the maximum: that breaks the boss");
      if (!ta.includes("PostureRegenTimer")) bad.push("the posture recovery timer is reset");
      if (!tc.includes("Invulnerable") || !tc.includes("IsPostureBroken")) bad.push("the timed hit skips an invulnerable or kneeling boss");
      const pl2 = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "Soul Rush.json"), "utf8")).objects.find(o => o.name === "Player");
      const num = n => Number((pl2.variables.find(v => v.name === n) || {}).value);
      if (!(num("PistolPostureFrac") * 80 > num("DeflectPostureDamage"))) bad.push("a timed shot must add more posture than a deflect");
      if (num("PistolRange") !== 840) bad.push("the range is 840");
      if (a.includes('"Health"')) bad.push("no HP damage");
      if (!(at > playerHit)) bad.push("the flinch must come after the player's hit event, or the reaction flags clear it");
    }
    if (!JSON.stringify(cs.events).includes("assets/Sfx/pistol.mp3")) bad.push("the shot has its bang");
    return bad;
  }],

  ["Pistol parry against a kit boss's combo: each mid-chain shot cuts off that swing only (no hitbox for it), and the combo goes on to its last hit", () => {
    const bad = [], { Scene, bossScript, arenaOffset } = require("./sim");
    for (const [sceneName, bossName, sheet, move] of [["Cat_Fight", "Cat", "Cat_Boss", "swipeA"], ["Bladekeeper_Fight", "Bladekeeper", "Bladekeeper_Boss", "combo"], ["HUB_Shade", "Shade", "Shade_Boss", "combo"]]) {
      const run = shoot => {
        const json = load().scenes.find(s => s.name === sceneName), sc = new Scene(json, sceneName), OX = arenaOffset(json);
        const boss = sc.spawn(bossName, OX + 700, 657); sc.spawn("Player", OX + 600, 457);
        const fn = new Function("runtimeScene", "gdjs", bossScript(sheet));
        boss.vars.get("Lives").setNumber(1);
        const step = () => { sc.time += 1 / 60; for (const n of ["JustPostureBroken", "JustRecovered", "JustHitPlayer", "JustDodgedHit", "JustLostLife", "JustDied", "JustDeflected", "JustStaggered", "JustHitByPlayer"]) boss.vars.get(n).setBoolean(false); fn(sc, {}); };
        step(); const kit = sc.__bossKit; kit.force(move);
        let reels = 0, armed = true, f = 0;
        for (; f < 600 && kit.script !== null; f++) {
          step();
          const near = boss.__strikeIn >= 0 && boss.__strikeIn <= 0.05;
          if (shoot && near && armed && boss.__moreHits) { boss.__parryReel(); reels++; armed = false; }
          if (!near) armed = true;
        }
        return { reels, hits: sc.created[bossName + "_Hitbox"] || 0, ended: f < 600 };
      };
      const plain = run(false), shot = run(true);
      if (plain.hits < 2) bad.push(bossName + " " + move + " should be a chain, got " + plain.hits + " hits");
      if (!shot.ended) bad.push(bossName + ": the move never ended after the reels");
      if (shot.reels !== plain.hits - 1 || shot.hits !== 1) bad.push(bossName + ": every hit but the last must be shot off (" + plain.hits + " hits, " + shot.reels + " reels, " + shot.hits + " left)");
    }
    return bad;
  }],

  ["Dodge slot (phase 4, slice 4): the roll events read their numbers from the Player (DodgeSpeed, DodgeIframe, DodgeStamina), nothing else hard-codes 400, 0.32 or 30", () => {
    const bad = [], { sheets } = load(), pm = sheets.find(s => s.name === "Player_Movement");
    const found = { start: 0, cost: 0, iframe: 0, move: 0 };
    walk(pm.events, e => {
      for (const c of e.conditions || []) {
        if (c.type.value === "NumberObjectVariable" && c.parameters[1] === "Stamina" && c.parameters[2] === ">=" && (e.actions || []).some(a => JSON.stringify(a.parameters).includes("RollTimer"))) { found.start++; if (c.parameters[3] !== "Player.Variable(DodgeStamina)") bad.push("the roll needs " + c.parameters[3] + " stamina to start, not DodgeStamina"); }
        if (c.type.value === "CompareObjectTimer" && JSON.stringify(c.parameters).includes("RollTimer") && c.parameters[2] === ">=") { found.iframe++; if (c.parameters[3] !== "Player.Variable(DodgeIframeActive)") bad.push("the i-frames end after " + c.parameters[3] + ", not DodgeIframeActive"); }
      }
      for (const a of e.actions || []) {
        if (a.type.value === "SetNumberObjectVariable" && a.parameters[1] === "Stamina" && a.parameters[2] === "-" && (e.actions || []).some(x => JSON.stringify(x.parameters).includes("RollTimer"))) { found.cost++; if (a.parameters[3] !== "Player.Variable(DodgeStamina)") bad.push("the roll costs " + a.parameters[3] + ", not DodgeStamina"); }
        if (a.type.value === "SetX" && a.parameters[0] === "Player" && (e.conditions || []).some(c => JSON.stringify(c.parameters).includes("IsRolling"))) { found.move++; if (a.parameters[2] !== "Player.Variable(DodgeSpeed) * TimeDelta()") bad.push("the roll moves " + a.parameters[2] + ", not DodgeSpeed");
          if (!(e.conditions || []).some(c => c.type.value === "CompareObjectTimer" && c.parameters[2] === "<" && c.parameters[3] === "Player.Variable(DodgeMoveTime)")) bad.push("the roll's move must stop after DodgeMoveTime seconds (RollTimer < DodgeMoveTime)"); }
      }
    });
    if (found.start !== 1 || found.cost !== 1 || found.iframe !== 1 || found.move !== 2) bad.push("expected the roll's start, cost, i-frame end and two moves, found " + JSON.stringify(found));
    return bad;
  }],

  ["Dodge slot (phase 4, slice 4): the roll, the Flash step (charges, falls back to the roll) and the Wraith dash (HP, falls back to the roll) write the numbers for the next press and pay for the dodge that started; Light step; no dashes in the tutorial, but the hub has them; debug key C", () => {
    const code = script("Combat_Shared", "const order = [\"roll\""), bad = [], saved = global.PIXI;
    global.PIXI = Object.assign({}, saved, { Text: function (t) { this.text = t; this.x = 0; this.y = 0; } });
    try {
      const make = (sceneName, dodge, extra) => {
        const G = vars({ LoadoutDodge: dodge, MercyCount: (extra && extra.mercy) || 0 });
        const pv = vars(Object.assign({ MaxHealth: 100, Health: 100, SacrificeHP: 0, BloodPactFloor: 0.2, IsRolling: 0, ComposureOn: 0,
          DodgeSpeed: 400, DodgeIframe: 0.32, DodgeStamina: 30, DodgeSpeedBase: 400, DodgeIframeBase: 0.32, DodgeStaminaBase: 30, BerserkLeft: 0, BerserkDodgeDiscount: 0.5,
          DashSpeedFlash: 640, DashIframeFlash: 0.36, DashChargesMax: 2, DashCharges: 2, DashRecharge: 3, DashSpeedWraith: 520, DashIframeWraith: 0.46, WraithCost: 0.06,
          LightStepDashBonus: 0.5, LightStepRollBonus: 0.25 }, extra && extra.p));
        const player = obj("Player", { extra: { getVariables: () => pv } });
        let pressed = new Set();
        const gd = { registerRuntimeScenePostEventsCallback() {}, evtTools: { input: { wasKeyJustPressed: (s, k) => pressed.has(k) } } };
        const scene = { getName: () => sceneName, getObjects: n => n === "Player" ? [player] : [], getElapsedTime: FRAME,
          getLayer: () => ({ getRenderer: () => ({ getRendererObject: () => ({ addChild() {} }) }) }), getGame: () => ({ getVariables: () => G, getGameResolutionHeight: () => 720 }) };
        const fn = scriptFn(code);
        const frame = (...keys) => { pressed = new Set(keys); fn(scene, gd); pressed = new Set(); };
        const n = k => pv.get(k).getAsNumber();
        // A press: the numbers are read by the roll event, which then sets IsRolling for a short while.
        const roll = () => { frame(); pv.get("IsRolling").setBoolean(true); frame(); pv.get("IsRolling").setBoolean(false); frame(); };
        return { G, pv, frame, n, roll };
      };
      const near = (a, b) => Math.abs(a - b) < 1e-6;
      // The roll.
      let s = make("Samurai_Fight", "roll"); s.frame();
      if (s.n("DodgeSpeed") !== 400 || !near(s.n("DodgeIframe"), 0.32) || s.n("DodgeStamina") !== 30) bad.push("the roll should be 400 px/s, 0.32 s, 30 stamina, got " + s.n("DodgeSpeed") + ", " + s.n("DodgeIframe") + ", " + s.n("DodgeStamina"));
      // The Flash step: faster, no stamina, a charge each; with none left the press is a roll again; the charges come back.
      s = make("Samurai_Fight", "flash_step"); s.frame();
      if (s.n("DodgeSpeed") !== 640 || !near(s.n("DodgeIframe"), 0.36) || s.n("DodgeStamina") !== 0) bad.push("the Flash step should be 640 px/s, 0.36 s, no stamina, got " + s.n("DodgeSpeed") + ", " + s.n("DodgeIframe") + ", " + s.n("DodgeStamina"));
      s.roll(); if (Math.abs(s.n("DashCharges") - 1) > 0.05) bad.push("a Flash step should take one charge (2 to 1), got " + s.n("DashCharges"));
      s.roll(); if (s.n("DashCharges") >= 1) bad.push("a second Flash step should take another charge, got " + s.n("DashCharges"));
      if (s.n("DodgeSpeed") !== 400 || s.n("DodgeStamina") !== 30) bad.push("with no charge left the press should be a plain roll (400, 30), got " + s.n("DodgeSpeed") + ", " + s.n("DodgeStamina"));
      for (let i = 0; i < 60 * 3.2; i++) s.frame(); if (s.n("DashCharges") < 1 || s.n("DodgeSpeed") !== 640) bad.push("after 3 s a charge should be back (the Flash step again), got " + s.n("DashCharges"));
      for (let i = 0; i < 60 * 10; i++) s.frame(); if (s.n("DashCharges") !== 2) bad.push("the charges should stop at the maximum, got " + s.n("DashCharges"));
      // The roll while in Flash step mode with a charge does not spend stamina; a roll pressed with no charge is paid in stamina by the event (DodgeStamina 30).
      // The Wraith dash: the longest i-frames, HP instead of stamina.
      s = make("Samurai_Fight", "wraith_dash"); s.frame();
      if (s.n("DodgeSpeed") !== 520 || !near(s.n("DodgeIframe"), 0.46) || s.n("DodgeStamina") !== 0) bad.push("the Wraith dash should be 520 px/s, 0.46 s, no stamina, got " + s.n("DodgeSpeed") + ", " + s.n("DodgeIframe") + ", " + s.n("DodgeStamina"));
      s.roll(); if (s.n("SacrificeHP") !== 6) bad.push("a Wraith dash should sacrifice 6 HP (6% of 100), got " + s.n("SacrificeHP"));
      s.pv.get("Health").setNumber(25); s.frame(); if (s.n("DodgeSpeed") !== 400 || s.n("DodgeStamina") !== 30) bad.push("a Wraith dash that would leave under the floor (25 - 6 < 20) should be a roll");
      // Light step (mercy 4, above the band): charges back faster, the roll cheaper.
      s = make("Samurai_Fight", "roll", { mercy: 4, p: { ComposureOn: 1 } }); s.frame(); if (s.n("DodgeStamina") !== 22.5) bad.push("Light step: the roll should cost 22.5, got " + s.n("DodgeStamina"));
      s = make("Samurai_Fight", "roll", { mercy: 4, p: { ComposureOn: 0 } }); s.frame(); if (s.n("DodgeStamina") !== 30) bad.push("Light step must not work below the band");
      s = make("Samurai_Fight", "flash_step", { mercy: 4, p: { ComposureOn: 1, DashCharges: 0 } }); for (let i = 0; i < 60 * 2; i++) s.frame(); if (s.n("DashCharges") < 0.99) bad.push("Light step: a charge should be back after 2 s (3 s / 1.5), got " + s.n("DashCharges"));
      s = make("Samurai_Fight", "flash_step", { mercy: 3, p: { ComposureOn: 1, DashCharges: 0 } }); for (let i = 0; i < 60 * 2; i++) s.frame(); if (s.n("DashCharges") >= 1) bad.push("without Light step a charge should not be back after 2 s, got " + s.n("DashCharges"));
      // Berserk: no dashes (the Flash step and the Wraith dash are the plain roll, nothing paid for them), and the roll costs half (15).
      s = make("Samurai_Fight", "roll", { p: { BerserkLeft: 5 } }); s.frame(); if (!near(s.n("DodgeStamina"), 15)) bad.push("in Berserk the roll should cost 15 stamina, got " + s.n("DodgeStamina"));
      for (const dash of ["flash_step", "wraith_dash"]) {
        s = make("Samurai_Fight", dash, { p: { BerserkLeft: 5 } }); s.frame();
        if (s.n("DodgeSpeed") !== 400 || !near(s.n("DodgeIframe"), 0.32) || !near(s.n("DodgeStamina"), 15)) bad.push("in Berserk the " + dash + " must be a plain half-price roll (400, 0.32, 15), got " + [s.n("DodgeSpeed"), s.n("DodgeIframe"), s.n("DodgeStamina")]);
        s.roll(); if (s.n("SacrificeHP") !== 0 || s.n("DashCharges") !== 2) bad.push("a roll in Berserk must cost no HP and no dash charge (" + dash + ")");
        s.pv.get("BerserkLeft").setNumber(0); s.frame(); if (s.n("DodgeStamina") !== 0 || s.n("DodgeSpeed") === 400) bad.push("after Berserk the " + dash + " must be back");
      }
      s = make("Samurai_Fight", "flash_step", { p: { BerserkLeft: 5, DashCharges: 0 } }); for (let i = 0; i < 20; i++) s.frame(); if (s.n("DashCharges") > 0.2) bad.push("Berserk must not speed the dash charges up, got " + s.n("DashCharges"));
      // The tutorial has the roll; the hub has the loadout's dodge (2026-11-25).
      s = make("Tutorial_Level", "flash_step"); s.frame(); if (s.n("DodgeSpeed") !== 400 || s.n("DodgeStamina") !== 30) bad.push("the tutorial should have the plain roll, got " + s.n("DodgeSpeed"));
      s = make("HUB_Area", "flash_step"); s.frame(); if (s.n("DodgeSpeed") !== 640 || s.n("DodgeStamina") !== 0) bad.push("the hub should have the loadout's Flash step (640 px/s in this test, no stamina), got " + s.n("DodgeSpeed"));
      // Debug C cycles roll, Flash step, Wraith dash.
      s = make("Samurai_Fight", "roll"); const seen = []; for (let i = 0; i < 4; i++) { s.frame("c"); seen.push(s.G.get("LoadoutDodge").getAsString()); }
      if (seen.join(",") !== "flash_step,wraith_dash,roll,flash_step") bad.push("C cycles " + seen.join(",") + ", wanted flash_step,wraith_dash,roll,flash_step");
    } finally { global.PIXI = saved; }
    return bad;
  }],


  ["Dash effects (phase 4): the Flash step and the Wraith dash draw the Samurai's speed lines (gold, green), growing with the dash, placed like his, fading smoothly over 0.3 s (not in steps); the roll draws nothing; the images and the global object exist", () => {
    const code = script("Combat_Shared", "const FADE = 0.3"), bad = [];
    const created = [];
    const mk = () => ({ anim: "", x: 0, y: 0, w: 0, h: 0, op: -1, z: 99, flip: null, deleted: false, flipX(v) { this.flip = v; }, setAnimationName(n) { this.anim = n; }, setX(v) { this.x = v; }, setY(v) { this.y = v; }, setWidth(v) { this.w = v; }, setHeight(v) { this.h = v; },
      setOpacity(v) { this.op = v; }, setZOrder(v) { this.z = v; }, deleteFromScene() { this.deleted = true; } });
    const player = obj("Player", { extra: { getCenterYInScene() { return this.y; } } });
    const dodge = { active: "" };
    const scene = { __dodge: dodge, getObjects: n => n === "Player" ? [player] : [], getElapsedTime: FRAME, createObject: n => { if (n !== "Player_Dash_Trail") return null; const o = mk(); created.push(o); return o; } };
    const fn = new Function("runtimeScene", code);
    const reset = () => { created.length = 0; scene.__dashFx = null; player.x = 500; player.y = 600; dodge.active = ""; };
    const dash = (kind, frames, step) => { dodge.active = kind; for (let i = 0; i < frames; i++) { player.x += step; fn(scene); } };
    reset(); dash("roll", 20, 6); fn(scene); if (created.length) bad.push("the plain roll drew a trail");
    // The Flash step, rightwards: 20 frames of 10 px.
    reset(); dash("flash_step", 20, 10); const t = created[0];
    if (created.length !== 1 || !t) { bad.push("a Flash step should make one trail, made " + created.length); return bad; }
    if (t.anim !== "Flash") bad.push("the Flash step's trail should be the Flash animation, got " + t.anim);
    if (t.x !== 500 + 10 || Math.abs(t.w - 190) > 0.001) bad.push("the trail should start where the dash did (x 510) and be 190 px wide, got x " + t.x + ", width " + t.w);
    if (t.y !== 575 || t.h !== 50) bad.push("the trail should be 50 high, centred on the player (top 25 above, y 575), got y " + t.y + ", height " + t.h);
    if (t.z !== 0) bad.push("the trail should sit behind the player, z " + t.z);
    if (t.flip !== true) bad.push("a dash to the right should flip the image (its bright end is on the left, and must lead), got " + t.flip);
    // The dash ends: five steps, then gone.
    dodge.active = ""; const ops = []; for (let i = 0; i < 24; i++) { fn(scene); ops.push(t.deleted ? "gone" : t.op); }
    const seq = ops.filter((v, i) => i === 0 || v !== ops[i - 1]).join(",");
    const vals = ops.filter(v => v !== "gone");
    if (ops[ops.length - 1] !== "gone" || ops.indexOf("gone") < 16 || ops.indexOf("gone") > 21) bad.push("the trail should be gone after about 0.3 s (frame 18), it went at frame " + ops.indexOf("gone"));
    if (vals.some((v, i) => i > 0 && v > vals[i - 1])) bad.push("the fade must never get brighter again: " + seq);
    if (new Set(vals).size < 12) bad.push("the fade should be smooth (many different opacities), got only " + new Set(vals).size + ": " + seq);
    if (vals[0] < 200) bad.push("the fade should start near full opacity, got " + vals[0]);
    // Leftwards, and the Wraith dash.
    reset(); dash("wraith_dash", 15, -10); const w = created[0];
    if (!w || w.anim !== "Wraith") bad.push("the Wraith dash's trail should be the Wraith animation, got " + (w && w.anim));
    else if (w.flip !== false) bad.push("a dash to the left should not flip the image, got " + w.flip);
    else if (w.x !== 500 - 150 || Math.abs(w.w - 140) > 0.001) bad.push("a leftward dash's trail starts at its smaller x (350) and is 140 wide (from 490), got x " + w.x + ", width " + w.w);
    // A second dash after the first made its own trail.
    dodge.active = ""; for (let i = 0; i < 20; i++) fn(scene); dash("flash_step", 5, 10); if (created.length !== 2) bad.push("a new dash should make a new trail, " + created.length + " made");
    // The assets: the two recoloured sheets, registered, and the global object with both animations.
    const project = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "Soul Rush.json"), "utf8"));
    for (const f of ["dash_trail_flash.png", "dash_trail_wraith.png"]) { const rel = "assets/Player/Dash/" + f; if (!exists(rel)) bad.push(rel + " is missing"); const res = project.resources.resources.find(r => r.name === rel); if (!res) bad.push(rel + " is not registered"); else if (res.smoothed !== true) bad.push(rel + " should be smoothed (it is stretched over a dash)"); }
    const po = project.objects.find(o => o.name === "Player_Dash_Trail");
    if (!po) bad.push("the global object Player_Dash_Trail is missing");
    else if (po.animations.map(a => a.name).join(",") !== "Flash,Wraith,Shade") bad.push("Player_Dash_Trail should have the animations Flash, Wraith and Shade (the Shade's violet), has " + po.animations.map(a => a.name));
    return bad;
  }],

  ["Dash timing (phase 4): a dash moves for DashMoveTime only (the roll for its whole length), the player is invisible during it, and after DashEndTime the roll is ended at once (idle pose, visible, free to act); an interrupted dash shows him again", () => {
    const code = script("Combat_Shared", "const order = [\"roll\""), bad = [], saved = global.PIXI;
    global.PIXI = Object.assign({}, saved, { Text: function (t) { this.text = t; this.x = 0; this.y = 0; } });
    try {
      const make = (dodge) => {
        const G = vars({ LoadoutDodge: dodge, MercyCount: 0 });
        const pv = vars({ MaxHealth: 100, Health: 100, SacrificeHP: 0, BloodPactFloor: 0.2, IsRolling: 0, ComposureOn: 0, DodgeSpeed: 400, DodgeMoveTime: 99, DodgeIframe: 0.32, DodgeStamina: 30,
          DodgeSpeedBase: 400, DodgeMoveTimeBase: 99, DodgeIframeBase: 0.32, DodgeStaminaBase: 30, DashSpeedFlash: 3300, DashIframeFlash: 0.36, DashChargesMax: 2, DashCharges: 2, DashRecharge: 3,
          DashSpeedWraith: 2900, DashIframeWraith: 0.46, WraithCost: 0.06, DashMoveTime: 0.09, DashEndTime: 0.12, LightStepDashBonus: 0.5, LightStepRollBonus: 0.25 });
        const player = obj("Player", { extra: { getVariables: () => pv } }); player.op = 255; player.anim = "Player_Roll";
        const gd = { registerRuntimeScenePostEventsCallback() {}, evtTools: { input: { wasKeyJustPressed: () => false } } };
        const scene = { getName: () => "Samurai_Fight", getObjects: n => n === "Player" ? [player] : [], getElapsedTime: FRAME,
          getLayer: () => ({ getRenderer: () => ({ getRendererObject: () => ({ addChild() {} }) }) }), getGame: () => ({ getVariables: () => G, getGameResolutionHeight: () => 720 }) };
        const fn = scriptFn(code);
        return { pv, player, frame: () => fn(scene, gd), rolling: () => pv.get("IsRolling").getAsBoolean(), n: k => pv.get(k).getAsNumber() };
      };
      // The numbers the roll events read.
      let s = make("roll"); s.frame(); if (s.n("DodgeMoveTime") !== 99) bad.push("the roll should move for its whole length (DodgeMoveTime 99), got " + s.n("DodgeMoveTime"));
      s = make("flash_step"); s.frame(); if (s.n("DodgeMoveTime") !== 0.09 || s.n("DodgeSpeed") !== 3300) bad.push("the Flash step should move 3300 px/s for 0.09 s, got " + s.n("DodgeSpeed") + " for " + s.n("DodgeMoveTime"));
      s = make("wraith_dash"); s.frame(); if (s.n("DodgeMoveTime") !== 0.09 || s.n("DodgeSpeed") !== 2900) bad.push("the Wraith dash should move 2900 px/s for 0.09 s, got " + s.n("DodgeSpeed") + " for " + s.n("DodgeMoveTime"));
      // A Flash step: the press starts the roll; the player vanishes at once, and is back, idle and no longer rolling, after 0.12 s.
      s = make("flash_step"); s.frame(); s.pv.get("IsRolling").setBoolean(true); s.frame();
      if (s.player.op !== 0) bad.push("the player should vanish when a dash starts, opacity " + s.player.op);
      for (let i = 0; i < 4; i++) s.frame(); if (s.player.op !== 0 || !s.rolling()) bad.push("he should still be gone and rolling 0.07 s in");
      for (let i = 0; i < 6; i++) s.frame();
      if (s.player.op !== 255) bad.push("he should be back after 0.12 s, opacity " + s.player.op);
      if (s.rolling()) bad.push("the dash should end the roll at once (IsRolling off) so he is free to act");
      if (s.player.anim !== "Player_Idle") bad.push("after a dash he should be in the idle pose, got " + s.player.anim);
      // The plain roll is left alone: visible, and it ends by its own animation.
      s = make("roll"); s.frame(); s.pv.get("IsRolling").setBoolean(true); for (let i = 0; i < 30; i++) s.frame();
      if (s.player.op !== 255 || !s.rolling() || s.player.anim !== "Player_Roll") bad.push("the plain roll must stay visible and keep rolling, got opacity " + s.player.op + ", rolling " + s.rolling() + ", " + s.player.anim);
      // A dash interrupted (a posture break ends the roll): he is shown again.
      s = make("wraith_dash"); s.frame(); s.pv.get("IsRolling").setBoolean(true); s.frame(); s.frame(); s.pv.get("IsRolling").setBoolean(false); s.frame();
      if (s.player.op !== 255) bad.push("an interrupted dash must show the player again, opacity " + s.player.op);
    } finally { global.PIXI = saved; }
    return bad;
  }],

  ["Dodge numbers are frozen while a dodge is going (a second Flash step used to turn into a roll's 400 px/s mid-dash), the i-frames use the length copied at the start, and the player never leaves the arena (the outer walls hold every frame; a dodge also stops at the hub's stairs)", () => {
    const code = script("Combat_Shared", "const order = [\"roll\""), bad = [], saved = global.PIXI;
    global.PIXI = Object.assign({}, saved, { Text: function (t) { this.text = t; this.x = 0; this.y = 0; } });
    try {
      let cb = null;
      const walls = [
        // A rect: { l, r, t, b }. The side walls beside the arena, and the floor under it.
        { l: -64, r: 0, t: 0, b: 720 }, { l: 1280, r: 1344, t: 0, b: 720 }, { l: 0, r: 1344, t: 660, b: 700 }
      ].map(w => ({ getHitBoxes: () => [{ vertices: [[w.l, w.t], [w.r, w.t], [w.r, w.b], [w.l, w.b]] }] }));
      const make = (dodge, p) => {
        const G = vars({ LoadoutDodge: dodge, MercyCount: 0 });
        const pv = vars(Object.assign({ MaxHealth: 100, Health: 100, SacrificeHP: 0, BloodPactFloor: 0.2, IsRolling: 0, ComposureOn: 0, DodgeSpeed: 400, DodgeMoveTime: 99, DodgeIframe: 0.32, DodgeIframeActive: 0.32, DodgeStamina: 30,
          DodgeSpeedBase: 400, DodgeMoveTimeBase: 99, DodgeIframeBase: 0.32, DodgeStaminaBase: 30, DashSpeedFlash: 3300, DashIframeFlash: 0.36, DashChargesMax: 2, DashCharges: 2, DashRecharge: 3,
          DashSpeedWraith: 2900, DashIframeWraith: 0.46, WraithCost: 0.06, DashMoveTime: 0.09, DashEndTime: 0.12, LightStepDashBonus: 0.5, LightStepRollBonus: 0.25 }, p));
        // The player: a 20 px wide, 60 px high body whose x is its centre.
        const player = obj("Player", { extra: { getVariables: () => pv, getHitBoxes() { return [{ vertices: [[this.x - 10, 560], [this.x + 10, 560], [this.x + 10, 620], [this.x - 10, 620]] }]; }, getX() { return this.x; } } });
        player.x = 640; player.op = 255;
        const gd = { registerRuntimeScenePostEventsCallback: f => { cb = f; }, evtTools: { input: { wasKeyJustPressed: () => false } } };
        const scene = { getName: () => "Samurai_Fight", getObjects: n => n === "Player" ? [player] : n === "Invisible_Wall" ? walls : [], getElapsedTime: FRAME,
          getLayer: () => ({ getRenderer: () => ({ getRendererObject: () => ({ addChild() {} }) }) }), getGame: () => ({ getVariables: () => G, getGameResolutionHeight: () => 720 }) };
        const fn = scriptFn(code);
        return { pv, player, scene, frame: () => fn(scene, gd), n: k => pv.get(k).getAsNumber(), rolling: v => pv.get("IsRolling").setBoolean(v) };
      };
      // Frozen numbers: a Flash step with ONE charge left is paid at the start, so the next press would be a roll; the dash must not turn into one.
      let s = make("flash_step", { DashCharges: 1 }); s.frame();
      if (s.n("DodgeSpeed") !== 3300) bad.push("before the press the Flash step numbers should be ready, got " + s.n("DodgeSpeed"));
      s.rolling(true); s.frame(); s.frame();
      if (s.n("DashCharges") >= 1) bad.push("the dash should have taken the last charge, got " + s.n("DashCharges"));
      if (s.n("DodgeSpeed") !== 3300 || s.n("DodgeMoveTime") !== 0.09) bad.push("the numbers must stay the dash's while it goes (3300, 0.09), got " + s.n("DodgeSpeed") + ", " + s.n("DodgeMoveTime"));
      if (Math.abs(s.n("DodgeIframeActive") - 0.36) > 1e-9) bad.push("the i-frames of the dash should be copied at its start (0.36), got " + s.n("DodgeIframeActive"));
      for (let i = 0; i < 10; i++) s.frame();           // The dash ends (0.12 s).
      if (s.n("DodgeSpeed") !== 400 || s.n("DodgeMoveTime") !== 99 || s.n("DodgeStamina") !== 30) bad.push("after the dash the numbers should be the roll's for the next press, got " + s.n("DodgeSpeed") + ", " + s.n("DodgeMoveTime") + ", " + s.n("DodgeStamina"));
      if (Math.abs(s.n("DodgeIframeActive") - 0.36) > 1e-9) bad.push("the dash's i-frame length must stay until the next dodge starts, got " + s.n("DodgeIframeActive"));
      // The second dash of two: it must also keep the dash numbers while it goes (charges 2, then 1, then 0 during the second).
      s = make("flash_step"); s.frame(); s.rolling(true); s.frame(); for (let i = 0; i < 10; i++) s.frame(); s.frame();
      s.rolling(true); s.frame(); s.frame();
      if (s.n("DodgeSpeed") !== 3300 || s.n("DodgeMoveTime") !== 0.09) bad.push("the SECOND dash must keep 3300 px/s for 0.09 s while it goes (it used to fall to a roll's), got " + s.n("DodgeSpeed") + ", " + s.n("DodgeMoveTime"));
      // A Wraith dash whose HP cost pushes the next one under the floor keeps its numbers too.
      s = make("wraith_dash", { Health: 27 }); s.frame(); s.rolling(true); s.frame(); s.pv.get("Health").setNumber(21); s.frame();
      if (s.n("DodgeSpeed") !== 2900) bad.push("the Wraith dash must keep 2900 px/s while it goes even when its cost leaves little HP, got " + s.n("DodgeSpeed"));
      // The arena: a dodge started at x 1200 is clamped under the right wall (1280), one started at 100 over the left (0); the floor is ignored; nothing when not rolling.
      s = make("flash_step"); s.player.x = 1200; s.frame(); cb(s.scene); s.rolling(true); s.frame();
      s.player.x = 1350; cb(s.scene); if (s.player.x !== 1270) bad.push("a dash past the right wall should be put back at 1270 (its right edge on the wall), got " + s.player.x);
      s.player.x = 1200; cb(s.scene); if (s.player.x !== 1200) bad.push("inside the arena the player must not move, got " + s.player.x);
      s = make("flash_step"); s.player.x = 100; s.frame(); cb(s.scene); s.rolling(true); s.frame();
      s.player.x = -40; cb(s.scene); if (s.player.x !== 10) bad.push("a dash past the left wall should be put back at 10, got " + s.player.x);
      // Hugging a wall: 10 px from it, the first frame of the dash already throws him 55 px through it, before the script has seen the dash start.
      s = make("flash_step"); s.player.x = 22; s.frame(); cb(s.scene); s.rolling(true); s.player.x = -33; cb(s.scene); if (s.player.x !== 10) bad.push("hugging the left wall (10 px away) and dashing at it must stop at the wall (x 10), got " + s.player.x);
      s = make("flash_step"); s.player.x = 1258; s.frame(); cb(s.scene); s.rolling(true); s.player.x = 1313; cb(s.scene); if (s.player.x !== 1270) bad.push("hugging the right wall and dashing at it must stop at the wall (x 1270), got " + s.player.x);
      // The arena's outer walls hold ALWAYS, not only mid-dash. (Escapes found in play, mostly on the right: turning round beside the wall moves his off-centre
      // collision box about 25 px, which can leave its middle past the wall's face; the clamp then took that wall for one BEHIND him and ignored it. And the
      // frame a dash ends, it is no longer rolling.)
      s = make("flash_step"); s.player.x = 1200; s.frame(); cb(s.scene); s.player.x = 1283; cb(s.scene); if (s.player.x !== 1270) bad.push("standing with his middle past the right wall's face, he must be put back at 1270, got " + s.player.x);
      s.rolling(true); s.frame(); s.player.x = 1338; cb(s.scene); if (s.player.x !== 1270) bad.push("a dash from there must still stop at the wall, got " + s.player.x);
      s = make("flash_step"); s.player.x = 1250; s.frame(); cb(s.scene); s.player.x = 1400; cb(s.scene); if (s.player.x !== 1270) bad.push("moved past the right wall while not rolling (the frame a dash ends), he must be put back, got " + s.player.x);
      s = make("flash_step"); s.player.x = 100; s.frame(); cb(s.scene); s.player.x = -3; cb(s.scene); if (s.player.x !== 10) bad.push("the same at the left wall (x 10), got " + s.player.x);
      s = make("flash_step"); s.player.x = 640; s.frame(); cb(s.scene); s.player.x = 900; cb(s.scene); if (s.player.x !== 900) bad.push("inside the arena he is never moved, got " + s.player.x);
      // The hub's staircases (Ruins_Tiles pieces, seen only through their AABB): a dash stops at the lowest step's face; the floor piece under his feet (its top a
      // hair above them) and the ceiling piece are not walls.
      {
        const tile = (l, tp, w, h) => ({ getAABBLeft: () => l, getAABBRight: () => l + w, getAABBTop: () => tp, getAABBBottom: () => tp + h });
        const tiles = [tile(-64, 619, 4640, 64), tile(-64, -32, 4640, 128), tile(900, 556, 288, 64), tile(964, 492, 192, 64), tile(-64, 556, 192, 64)];
        const stairs = x => { const q = make("flash_step"); const base = q.scene.getObjects; q.scene.getObjects = n => n === "Ruins_Tiles" ? tiles : base(n); q.player.x = x; q.frame(); cb(q.scene); q.rolling(true); return q; };
        let q = stairs(700); q.player.x = 1000; cb(q.scene); if (q.player.x !== 890) bad.push("a dash into the right-hand stairs must stop at the lowest step's face (x 890), got " + q.player.x);
        q = stairs(300); q.player.x = 60; cb(q.scene); if (q.player.x !== 138) bad.push("a dash into the left-hand stairs must stop at the step's face (x 138), got " + q.player.x);
        q = stairs(700); q.rolling(false); q.player.x = 1000; cb(q.scene); if (q.player.x !== 1000) bad.push("the stairs only stop a dodge: walking onto them is allowed, got " + q.player.x);
        q = stairs(500); q.player.x = 800; cb(q.scene); if (q.player.x !== 800) bad.push("a dash along the open floor must not be stopped by the floor or ceiling pieces, got " + q.player.x);
      }
    } finally { global.PIXI = saved; }
    return bad;
  }],

  ["Dash speed lines sit on the player's body, not on his 120x80 frame (whose centre is about 20 px above his body)", () => {
    const code = script("Combat_Shared", "const FADE = 0.3"), bad = [];
    const made = [];
    const mk = () => ({ x: 0, y: 0, w: 0, h: 0, setAnimationName() {}, setX(v) { this.x = v; }, setY(v) { this.y = v; }, setWidth(v) { this.w = v; }, setHeight(v) { this.h = v; }, setOpacity() {}, setZOrder() {}, deleteFromScene() {} });
    // The frame centre is (600, 620); the body (collision box) is x 590 to 610 around 600, y 640 to 680.
    const player = obj("Player", { extra: { getCenterYInScene() { return 620; }, getHitBoxes() { return [{ vertices: [[this.x - 10, 640], [this.x + 10, 640], [this.x + 10, 680], [this.x - 10, 680]] }]; } } });
    player.x = 600;
    const dodge = { active: "flash_step" };
    const scene = { __dodge: dodge, getObjects: n => n === "Player" ? [player] : [], getElapsedTime: FRAME, createObject: n => { const o = mk(); made.push(o); return o; } };
    const fn = new Function("runtimeScene", code);
    fn(scene); player.x = 700; fn(scene);
    const t = made[0];
    if (!t) return ["no trail was made"];
    if (t.y !== 660 - 25 || t.h !== 50) bad.push("the trail should be centred on the body (y 660), 50 high: top 635, got top " + t.y + ", height " + t.h);
    if (t.x !== 600 || Math.abs(t.w - 100) > 0.001) bad.push("the trail should run from the body's x at the start (600) to its x now (700), got x " + t.x + ", width " + t.w);
    return bad;
  }],
  ["Mercy (Bladekeeper): she hops back, the two walk up to each other, the fist bump picture comes up with her line, 1.5 s later the screen fades to black and goes straight to the hub; also with a wall behind her", () => {
    const bad = [], { mercyRun } = require("./bosses.test.js"), LINE = "You son of a wonderful mother, I'm in.";
    for (const [why, hisX, herX] of [["in the open", 600, 690], ["with a wall behind her", 1080, 1150], ["with the other wall behind her", 200, 130]]) {
      const r = mercyRun("Bladekeeper_Fight", "Bladekeeper", "Bladekeeper_Boss", (bv, p, boss) => { bv.get("Lives").setNumber(1); bv.get("IsPostureBroken").setBoolean(true); p.x = hisX; boss.x = herX; });
      try {
        const dir = Math.sign(herX - hisX);
        let shown = -1, said = -1, gone = -1, picture = null, apart = 0, gapAtPicture = 0, inside = true, coil = 0, coilGap = 0, struck = "", early = "", endGap = 0;
        let uncovered = "";
        const poses = () => r.player.getAnimationName() + " " + r.player.getAnimationFrame() + " + " + r.boss.getAnimationName() + " " + r.boss.getAnimationFrame();
        for (let i = 0; i < 60 * 20 && gone < 0; i++) {
          r.frame(i < 70);
          if (!r.sc.list("Bladekeeper_FistBump")[0] && poses() === "Player_Attack_Two 1 + cast 0") { coil++; coilGap = Math.max(coilGap, (r.boss.x - r.player.x) * dir); }
          if (!r.sc.list("Bladekeeper_FistBump")[0] && /Player_Attack_One|atk1/.test(poses())) early = poses();
          if (shown >= 0 && gone < 0 && !r.boss.deleted && poses() !== "Player_Attack_One 2 + atk1 3") struck = poses();
          if (shown < 0) { apart = Math.max(apart, (r.boss.x - r.player.x) * dir); if (r.boss.x < 119 || r.boss.x > 1161 || r.player.x < 30 || r.player.x > 1250) inside = false; }
          const found = r.sc.list("Bladekeeper_FistBump")[0];
          if (found && shown < 0) { shown = i; picture = found; gapAtPicture = (r.boss.x - r.player.x) * dir; if (!(found.scale > 1)) bad.push(why + ": the panel should pop in from bigger than its size"); }
          if (said < 0 && r.texts.some(t => t.text === LINE)) said = i;
          if (shown >= 0 && i > shown + 10 && gone < 0 && !r.boss.deleted && !uncovered) {
            // On screen, through the mercy camera: the strike poses reach from 1 px behind his centre to 138 px ahead, 77 px up from the floor
            // (hers lies inside that). The panel's picture covers 360 px either side of its middle and 140 above and below.
            const cam = r.sc.__mercyView, floor = 657, sx = x => 640 + (x - cam.x) * cam.zoom, sy = y => 360 + (y - cam.y) * cam.zoom;
            if (!cam) uncovered = "the mercy camera does not say where it looks (scene.__mercyView)";
            else {
              const xs = [sx(r.player.x - dir * 20), sx(r.player.x + dir * 138), sx(r.boss.x + dir * 29), sx(r.boss.x - dir * 53)], top = sy(floor - 77), bottom = sy(floor);
              if (Math.min(...xs) < picture.x - 360 || Math.max(...xs) > picture.x + 360 || top < picture.y - 140 || bottom > picture.y + 140) uncovered = "they stick out of the panel: x " + Math.round(Math.min(...xs)) + " to " + Math.round(Math.max(...xs)) + ", y " + Math.round(top) + " to " + Math.round(bottom) + ", panel middle " + Math.round(picture.x) + ", " + Math.round(picture.y);
            }
          }
          if (shown >= 0 && !r.boss.deleted) endGap = (r.boss.x - r.player.x) * dir;
          if (r.boss.deleted) gone = i;
        }
        if (shown < 0 || said < 0 || gone < 0) { bad.push(why + ": picture, line and end expected, got frames " + [shown, said, gone].join(", ")); continue; }
        if (apart < 270) bad.push(why + ": they should be about 280 px apart before the walk (got " + Math.round(apart) + ")");
        if (!(gapAtPicture >= 95 && gapAtPicture <= 112.5)) bad.push(why + ": the panel should cut in as they are about to meet, still apart (95 to 112 px, got " + Math.round(gapAtPicture) + ")");
        if (Math.abs(endGap - 80) > 3) bad.push(why + ": under the panel they should finish 80 px apart, each on their own side (got " + Math.round(endGap) + ")");
        if (early) bad.push(why + ": a strike pose showed before the panel covered it: " + early);
        if (!inside) bad.push(why + ": one of them left the arena");
        if (coil < 30 || coil > 48) bad.push(why + ": about half a second of the wind-up pose (his Player_Attack_Two 1, her cast 0) expected before the panel, got " + coil + " frames");
        if (!(coilGap > gapAtPicture + 15)) bad.push(why + ": they should wind up short of each other and lunge in (wind-up gap " + Math.round(coilGap) + ", at the bump " + Math.round(gapAtPicture) + ")");
        if (uncovered) bad.push(why + ": " + uncovered);
        if (struck) bad.push(why + ": under the panel both should hold the strike pose, saw " + struck);
        if (picture.scale !== 1) bad.push(why + ": after the pop the panel should be at its own size");
        if (!(said > shown)) bad.push(why + ": her line should come after the picture");
        const wait = (gone - said) / 60;
        if (wait < 2.6 || wait > 2.85) bad.push(why + ": 1.5 s with the line and a 1.2 s fade expected before the end, got " + wait.toFixed(2) + " s");
        if (!r.sc.__blackedOut) bad.push(why + ": the screen is black at the end, so the hub must load without a second fade");
        if (picture.deleted || !r.sc.list("Bladekeeper_FistBump").length) bad.push(why + ": the picture must stay up under the black");
      } finally { r.restore(); }
    }
    return bad;
  }],
  ["Fire Knight debug idle (Numpad 0): while on he starts no move of his own, a move key does that one move and he goes back to idle (also the phase 2 backstep, which otherwise dashes straight back in, and the Overheat); off again he fights", () => {
    const bad = [], fsx = require("fs"), file = f => JSON.parse(fsx.readFileSync(require("path").join(__dirname, "../..", f), "utf8"));
    const sheet = file("externalEvents/fire_knight_boss.json"), scene = file("layouts/fire_knight_fight.json");
    // The sheet's own state events, run by a small stand-in: variables, keys and number comparisons are real, every cooldown has run out,
    // and animations count as finished (and their frames as reached) when the test says so.
    const run = (vars, pressed, dist, over) => {
      const val = x => { const t = String(x).split("abs(Player.Variable(SeenX) - Fire_Knight.CenterX())").join(String(dist)).replace(/Fire_Knight\.Variable\((\w+)\)/g, (m, n) => String(vars[n] || 0)); try { return Function("return (" + t + ")")(); } catch (e) { return NaN; } };
      const cmp = (a, op, b) => op === "=" ? a === b : op === ">=" ? a >= b : op === "<=" ? a <= b : op === ">" ? a > b : op === "<" ? a < b : a !== b;
      const holds = c => {
        const t = c.type.value, p = c.parameters; let r = false;
        if (t === "BuiltinCommonInstructions::Or") r = c.subInstructions.some(holds);
        else if (t === "KeyFromTextJustPressed") r = pressed === p[1].replace(/"/g, "");
        else if (t === "StringObjectVariable" && p[0] === "Fire_Knight") r = cmp(vars[p[1]], p[2], p[3].replace(/"/g, ""));
        else if (t === "NumberObjectVariable" && p[0] === "Fire_Knight") r = cmp(vars[p[1]] || 0, p[2], val(p[3]));
        else if (t === "BooleanObjectVariable" && p[0] === "Fire_Knight") r = !!vars[p[1]] === (p[2] === "True");
        else if (t === "BuiltinCommonInstructions::CompareNumbers") r = cmp(val(p[0]), p[1], val(p[2]));
        else if (t === "CompareObjectTimer") r = true;
        else if (t.endsWith("HasAnimationEnded") || t === "Sprite") r = !!over;
        return c.type.inverted ? !r : r;
      };
      const walk = list => { for (const e of list) {
        if (e.type !== "BuiltinCommonInstructions::Standard" || !(e.conditions || []).every(holds)) continue;
        for (const a of e.actions || []) {
          const p = a.parameters;
          if (p[0] !== "Fire_Knight") continue;
          const pick = /^SubStr\(Fire_Knight\.VariableString\((\w+)\), Fire_Knight\.Variable\((\w+)\), 1\)$/.exec(p[3]);   // the next move of his rotation
          if (a.type.value === "SetStringObjectVariable") vars[p[1]] = p[3].startsWith('"') ? p[3].replace(/"/g, "") : pick ? String(vars[pick[1]]).charAt(vars[pick[2]] || 0) : "";
          else if (a.type.value === "SetNumberObjectVariable") { const v = val(p[3]); if (!Number.isNaN(v)) vars[p[1]] = p[2] === "+" ? (vars[p[1]] || 0) + v : p[2] === "-" ? (vars[p[1]] || 0) - v : v; }
          else if (a.type.value === "SetBooleanObjectVariable") vars[p[1]] = p[2] === "True";
        }
        if (e.events) walk(e.events);
      } };
      walk(sheet.events);
    };
    const fresh = () => { const v = {}; for (const x of scene.objects.find(o => o.name === "Fire_Knight").variables) v[x.name] = x.value; return Object.assign(v, { AIState: "Neutral", Lives: 2, Phase: 1 }); };
    if (fresh().DebugIdle !== 0) bad.push("the Fire Knight needs a DebugIdle variable that starts at 0");
    const frames = (v, n, dist, over) => { const seen = new Set(); for (let i = 0; i < n; i++) { run(v, null, dist, over); seen.add(v.AIState); } return [...seen]; };
    // Control: without debug idle he does start a move up close.
    let v = fresh(); const control = []; for (let i = 0; i < 4; i++) { run(v, null, 150, false); control.push(v.AIState); }
    if (control.every(x => x === "Neutral")) bad.push("without debug idle he should attack up close (the stand-in found no move)");
    // On: nothing of his own, near, crowded, far, or with full Heat.
    v = fresh(); run(v, "Numpad0", 150, false); frames(v, 4, 150, true);   // a move he began that same frame finishes first
    for (const [dist, heat] of [[150, 0], [60, 0], [700, 0], [150, 100]]) { v.Heat = heat; const seen = frames(v, 20, dist, false); if (seen.join() !== "DebugIdle") bad.push("debug idle at " + dist + " px, Heat " + heat + ": he left it (" + seen.join(", ") + ")"); }
    v.Heat = 0;
    // One key, one move, back to idle.
    for (const [key, state, phase] of [["Numpad1", "Slash", 1], ["Numpad2", "Combo", 1], ["Numpad3", "Combo", 2], ["Numpad4", "Flame", 1], ["Numpad5", "Dash", 2], ["NumpadAdd", "Backstep", 1], ["NumpadAdd", "Backstep", 2], ["Numpad6", "Overheat", 1]]) {
      v.Phase = phase; v.AIState = "DebugIdle"; v.Heat = 0; run(v, key, 150, false);
      if (v.AIState !== state) { bad.push(key + " in debug idle should start " + state + " (phase " + phase + "), got " + v.AIState); continue; }
      const seen = frames(v, 12, 150, true);
      if (state === "Overheat") { v.StateT = 99; seen.push(...frames(v, 3, 150, true)); }
      const extra = seen.filter(x => x !== state && x !== "DebugIdle" && x !== "Neutral" && !(state === "Overheat" && x === "Vent"));
      if (v.AIState !== "DebugIdle" || extra.length) bad.push("after " + state + " (phase " + phase + ") he should be back in debug idle with no other move, got " + v.AIState + (extra.length ? " after " + extra.join(", ") : ""));
    }
    // Off: he fights again.
    v.AIState = "DebugIdle"; run(v, "Numpad0", 150, false); const after = frames(v, 4, 150, false);
    if (v.DebugIdle !== 0 || v.AIState === "DebugIdle") bad.push("a second Numpad 0 should switch debug idle off (states: " + after.join(", ") + ")");
    return bad;
  }],

  ["Powers find every boss through ONE list (runtime.js KIT_BOSSES and SHEET_BOSSES, currentBoss()): each kit boss is in it, and no other list of bosses is typed out", () => {
    const bad = [], src = fs.readFileSync(path.join(__dirname, "..", "powers", "runtime.js"), "utf8");
    const m = src.match(/const KIT_BOSSES = (\[[^\]]*\]), SHEET_BOSSES = (\[[^\]]*\]);/);
    if (!m) return ["runtime.js should declare KIT_BOSSES and SHEET_BOSSES"];
    const kit = JSON.parse(m[1]), sheet = JSON.parse(m[2]);
    for (const id of ["cat", "bladekeeper", "shade"]) { const o = require("../bosses/" + id + ".def.js").object; if (!kit.includes(o)) bad.push(o + " (a kit boss) is missing from KIT_BOSSES"); }
    for (const o of ["Samurai_NPC", "Leaf_Ranger", "Gunslinger_NPC", "Fire_Knight"]) if (!sheet.includes(o)) bad.push(o + " is missing from SHEET_BOSSES");
    const lists = src.split("\n").filter(l => !/KIT_BOSSES = /.test(l) && (l.match(/"(Cat|Bladekeeper|Shade|Samurai_NPC|Leaf_Ranger|Gunslinger_NPC|Fire_Knight)"/g) || []).length >= 3);
    for (const l of lists) bad.push("a list of bosses typed out again (use currentBoss()): " + l.trim().slice(0, 100));
    return bad;
  }],

  ["No event expression uses a ternary (a ? b : c): GDevelop expressions have none, so such a condition or action never works", () => {
    const bad = [], { scenes, sheets } = load();
    for (const s of scenes.concat(sheets)) walk(s.events || [], e => {
      for (const i of (e.conditions || []).concat(e.actions || [])) for (const p of i.parameters || []) {
        const bare = String(p).replace(/"(?:[^"\\]|\\.)*"/g, '""');   // text inside quotes may hold anything
        if (/\?[^:]*:/.test(bare)) bad.push(s.name + ": " + i.type.value + "(" + String(p).slice(0, 80) + ")");
      }
    });
    return bad;
  }],

  ["Arenas: tools/arenas/build.js run again changes nothing (the templates keep what the editor owns, folders and scenes keep their places)", () => {
    const bad = [], os = require("os"), { execFileSync } = require("child_process"), root = path.join(__dirname, "..", "..");
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "soulrush-arenas-"));
    try {
      const files = ["Soul Rush.json", "layouts/leaf_ranger_fight.json", "layouts/template_forest.json", "layouts/template_ruins.json", "layouts/template_graveyard.json"];
      const images = [...new Set(require("../arenas/arenas.js").flatMap(a => a.items.map(i => i.img)))];
      for (const f of files.concat(images)) { fs.mkdirSync(path.dirname(path.join(tmp, f)), { recursive: true }); fs.copyFileSync(path.join(root, f), path.join(tmp, f)); }
      execFileSync(process.execPath, [path.join(__dirname, "..", "arenas", "build.js"), tmp], { stdio: "pipe" });
      const norm = f => JSON.stringify(JSON.parse(fs.readFileSync(f, "utf8")));
      for (const f of files) if (norm(path.join(root, f)) !== norm(path.join(tmp, f))) bad.push(f + " changes when the arenas are rebuilt");
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
    return bad;
  }],

  ["Boss kit: defined ONCE, in Combat_Shared (gdjs.__soulRushBossKit); the Cat, Bladekeeper and Shade sheets take it from there instead of carrying a copy, and every scene links Combat_Shared before them", () => {
    const bad = [], { scenes, sheets } = load(), { scenesLinking } = require("./lib");
    const codes = s => { const out = []; walk(s.events, e => { if (e.type === "BuiltinCommonInstructions::JsCode") out.push(codeOf(e)); }); return out; };
    const cs = sheets.find(s => s.name === "Combat_Shared"), kit = codes(cs).filter(c => /function makeKit\(/.test(c));
    if (kit.length !== 1 || !/gdjs\.__soulRushBossKit = /.test(kit[0] || "")) bad.push("Combat_Shared should define the kit once, as gdjs.__soulRushBossKit (found " + kit.length + ")");
    for (const name of ["Cat_Boss", "Bladekeeper_Boss", "Shade_Boss"]) {
      const sh = sheets.find(s => s.name === name), c = codes(sh).join("\n");
      if (/function makeKit\(/.test(c)) bad.push(name + " still carries its own copy of the kit");
      if (!c.includes("const makeKit = gdjs.__soulRushBossKit")) bad.push(name + " should take the kit from Combat_Shared");
      for (const sc of scenesLinking(name)) {
        const links = []; walk(sc.events, e => { if (e.type === "BuiltinCommonInstructions::Link") links.push(e.target); });
        if (!(links.indexOf("Combat_Shared") >= 0 && links.indexOf("Combat_Shared") < links.indexOf(name))) bad.push(sc.name + " must link Combat_Shared before " + name);
      }
    }
    return bad;
  }],

  ["Pistol parry asks the boss (boss.__strikeIn, boss.__parryCut): the Samurai, Leaf Ranger, Gunslinger and Fire Knight say it from their own sheets (tools/powers/clocks), and runtime.js reads none of their insides", () => {
    const bad = [], src = fs.readFileSync(path.join(__dirname, "..", "powers", "runtime.js"), "utf8");
    for (const inside of ["AttackSubState", "SwingPause", "TripleGap", "CrossSamAt", "RainDelay", "GraspDelay", "AirKind", "FanShotsLeft", "StunSniperActive", "WeaponFireTime", "FK_take_hit"])
      if (src.includes(inside)) bad.push("runtime.js reads " + inside + ": a boss's clock belongs in its own sheet (tools/powers/clocks)");
    for (const [where, boss] of [["Samurai_Boss", "Samurai_NPC"], ["Leaf_Ranger_Boss", "Leaf_Ranger"], ["Gunslinger", "Gunslinger_NPC"], ["Fire_Knight_Boss", "Fire_Knight"], ["Tutorial_Samurai_Boss", "Samurai_NPC"]]) {
      try { const c = script(where, "tools/powers/clocks/") || ""; if (!c) bad.push(where + " has no clock"); } catch (e) { bad.push(where + ": " + e.message); }
    }
    return bad;
  }],

  ["Build helpers (tools/bosses/lib.js): removeBlocks drops each comment and the events it opens, insertAfter puts new events after an anchor's block and refuses a missing anchor", () => {
    const bad = [], L = require("../bosses/lib.js"), ev = n => ({ type: "BuiltinCommonInstructions::Standard", n });
    const list = [L.comment("Anchor: a"), ev(1), L.comment("Mine: old"), ev(2), L.comment("Other"), ev(3), L.comment("Mine: older"), ev(4)];
    if (L.removeBlocks(list, "Mine:") !== 2 || list.length !== 4 || list.some(e => e.n === 2 || e.n === 4)) bad.push("removeBlocks should drop both Mine blocks and nothing else");
    if (L.removeBlocks(list, /^Oth/) !== 1 || list.length !== 2) bad.push("removeBlocks should take a RegExp");
    const at = L.insertAfter(list, "Anchor:", [L.comment("Mine: new"), ev(5)]);
    if (at !== 0 || list[2].comment !== "Mine: new" || list[3].n !== 5) bad.push("insertAfter should put the block after the anchor's comment and event");
    let threw = ""; try { L.insertAfter(list, "Nowhere:", [], "run x first"); } catch (e) { threw = e.message; }
    if (threw !== "run x first") bad.push("insertAfter should throw the given message when the anchor is missing");
    return bad;
  }],
  ["Build helpers (tools/bosses/lib.js): replaceBlocks puts rebuilt events back where the old ones were, and after the anchor's block when there were none", () => {
    const bad = [], L = require("../bosses/lib.js"), ev = n => ({ type: "BuiltinCommonInstructions::Standard", n });
    const list = [L.comment("Anchor: a"), ev(1), L.comment("Other"), ev(2), L.comment("Mine: old"), ev(3), L.comment("Last"), ev(4)];
    L.replaceBlocks(list, "Mine:", "Anchor:", [L.comment("Mine: new"), ev(5)]);
    if (list.map(e => e.n || e.comment).join("|") !== "Anchor: a|1|Other|2|Mine: new|5|Last|4") bad.push("the new block should take the old one's place");
    L.replaceBlocks(list, "Fresh:", "Anchor:", [L.comment("Fresh: x"), ev(6)]);
    if (list[2].comment !== "Fresh: x" || list[3].n !== 6 || list.some(e => e.heldPlace)) bad.push("a first build should go after the anchor's block and leave no marker");
    return bad;
  }],
  ["Poison stab wears off: if the enemy was not hit while it lasted (its posture never rose), its posture recovers at once, with no new delay; a hit during it (or after it) brings the usual delay back; the free recovery never adds to the usual one", () => {
    const bad = [], { sheets } = load(), cs = sheets.find(x => x.name === "Combat_Shared"), text = e => JSON.stringify(e);
    const at = f => cs.events.findIndex(e => e.type === "BuiltinCommonInstructions::Standard" && f(text(e.conditions || []), text(e.actions || [])));
    const start = at((c, a) => c.includes('"StabFire","=","1"') && a.includes("StabPoisonTime"));
    if (!(start >= 0) || !["StabLive\",\"=\",\"1", "StabHit\",\"=\",\"0", "StabFree\",\"=\",\"0", "StabMark\",\"=\",\"Enemy.Variable(Posture)"].every(s => text(cs.events[start].actions).includes(s))) bad.push("a new poison clears StabHit and StabFree, sets StabLive and marks the posture");
    const watch = at((c, a) => c.includes('"StabPoison",">","0"') && c.includes('"Enemy","Posture",">"') && a.includes('"StabHit","=","1"'));
    const tick = at((c, a) => c.includes('"StabPoison",">","0"') && a.includes("PostureRegenTimer") && a.includes('"StabPoison","-","TimeDelta()"'));
    const ended = at((c, a) => c.includes('"StabLive","=","1"') && c.includes('"StabPoison","<=","0"') && a.includes("1 - Player.Variable(StabHit)"));
    const rise = at((c, a) => c.includes('"StabFree","=","1"') && c.includes('"Enemy","Posture",">"') && a.includes('"StabFree","=","0"'));
    const free = at((c, a) => c.includes('"StabFree","=","1"') && c.includes("PostureRegenDelay") && a.includes("PostureRegenEmpty"));
    if ([watch, tick, ended, rise, free].some(i => i < 0)) return ["missing: " + JSON.stringify({ watch, tick, ended, rise, free })];
    if (!(watch < tick && tick < ended && ended < rise && rise < free)) bad.push("order: the watch, the tick, the worn-off check, the end of the free recovery, then the free recovery; got " + [watch, tick, ended, rise, free]);
    const fc = text(cs.events[free].conditions);
    if (!fc.includes('"<="')) bad.push("the free recovery runs only while the usual one would not (timer <= delay), or the two add up");
    if (!fc.includes('"IsPostureBroken","False"') || !fc.includes('"Posture",">","0"')) bad.push("the free recovery needs posture above 0 and no posture break");
    if (!text(cs.events[tick].actions).includes('"StabMark","=","Enemy.Variable(Posture)"')) bad.push("the tick marks the posture it saw, so only a rise counts as a hit");
    return bad;
  }],

  ["The player's posture break: he goes down on one knee (Player_Stunned) for the stun, and a hit or another pose cannot stand him up: the kneel is put back after the hit reaction ends; the animation is Player_Idle again when the stun ends", () => {
    const bad = [], { sheets } = load(), pm = sheets.find(x => x.name === "Player_Movement"), text = e => JSON.stringify(e);
    const start = pm.events.find(e => text(e.conditions || []).includes('"IsPostureBroken","True"') && text(e.conditions).includes("Once") && text(e.actions || []).includes("posture_broken"));
    if (!start) return ["the posture break start event is missing"];
    if (!text(start.actions).includes("Player_Stunned") || text(start.actions).includes("Player_Idle")) bad.push("the break starts the kneel (Player_Stunned), not the idle pose");
    const holdAt = pm.events.findIndex(e => text(e.conditions || []).includes('"IsPostureBroken","True"') && text(e.conditions).includes('"!=","\\"Player_Stunned\\""'));
    const hold = pm.events[holdAt];
    if (!hold || !text(hold.actions).includes("Player_Stunned")) bad.push("while broken, any other pose is put back to Player_Stunned");
    const hitEnd = pm.events.findIndex(e => e.type.endsWith("Comment") && (e.comment || "").startsWith("Hit reaction finished"));
    if (hold && holdAt < hitEnd) bad.push("the kneel must be put back after 'Hit reaction finished' (it sets the idle pose first, which would flash for a frame)");
    if (text(pm.events).includes("Player_Pet")) bad.push("the posture break should no longer use Player_Pet (the Cat-petting kneel)");
    const end = pm.events.find(e => text(e.conditions || []).includes("StunTimer") && text(e.actions || []).includes('"IsPostureBroken","False"'));
    if (!end || !text(end.actions).includes("Player_Idle")) bad.push("when the stun ends he stands up (Player_Idle)");
    if (!end || !text(end.actions).includes('"IsHurt","False"')) bad.push("a hit taken while stunned must not stay on him: the recovery clears IsHurt, or he cannot move until hit again");
    return bad;
  }],
  ["Decoy and the event-sheet bosses: a boss's chase and its distance checks (when to walk in, strike, dash, cast) read where he believes the player is, not the real player: no PointX(Center) of the Player is left in the Samurai's sheet, and the Distance conditions that remain are the dodges and the grab", () => {
    const bad = [], fs = require("fs"), path = require("path"), root = path.join(__dirname, "..", "..");
    const read = f => fs.readFileSync(path.join(root, f), "utf8");
    const sam = read("externalEvents/samurai_boss.json");
    if (sam.includes('Player.PointX(\\"Center\\")')) bad.push("the Samurai's chase still reads the real player's PointX(Center)");
    for (const [f, most] of [["externalEvents/samurai_boss.json", 4], ["layouts/gunslinger.json", 0], ["externalEvents/fire_knight_boss.json", 0]]) {
      const j = JSON.parse(read(f)); let n = 0, conv = 0;
      (function w(a) { for (const e of a) { for (const c of e.conditions || []) { if (c.type.value === "Distance" && c.parameters[1] === "Player") n++; if (JSON.stringify(c).includes("sqrt(pow(Player.Variable(SeenX)")) conv++; } if (e.events) w(e.events); } })(j.events || []);
      if (n > most) bad.push(f + ": " + n + " Distance conditions still measure to the real player (at most " + most + ")");
      if (most < 4 && conv < 1) bad.push(f + ": its distance checks should go through the decoy");
      if (f.includes("samurai") && conv < 5) bad.push("the Samurai's distance checks should go through the decoy, found " + conv);
    }
    return bad;
  }],
  ["Player_Stunned (tools/fx/player_stunned.js): the Player object has it, not looping, as long as the stun (StunTimer in player_movement.json), every frame's image registered and on disk with a hurtbox as wide as the idle one, and the middle of it is the kneel (at least 7 px lower than the idle)", () => {
    const bad = [], root = path.join(__dirname, "..", ".."), png = require("../bosses/png.js");
    const P = JSON.parse(fs.readFileSync(path.join(root, "Soul Rush.json"), "utf8")), pl = P.objects.find(o => o.name === "Player");
    const a = pl.animations.find(x => x.name === "Player_Stunned");
    if (!a) return ["the Player has no Player_Stunned animation (node tools/fx/player_stunned.js --install)"];
    const d = a.directions[0], { SEQUENCE, FRAME_TIME } = require("../fx/player_stunned.js");
    if (d.looping) bad.push("Player_Stunned must not loop (it sags in and rises at the end)");
    if (d.sprites.length !== SEQUENCE.length || Math.abs(d.timeBetweenFrames - FRAME_TIME) > 1e-9) bad.push("Player_Stunned is out of date with the script (rerun --install)");
    let stun = null;
    walk(JSON.parse(fs.readFileSync(path.join(root, "externalEvents", "player_movement.json"), "utf8")).events, e => (e.conditions || []).forEach(c => {
      if (c.type.value === "CompareObjectTimer" && c.parameters[0] === "Player" && c.parameters[1] === '"StunTimer"' && c.parameters[2] === ">") stun = [null, c.parameters[3]]; }));
    if (!stun) bad.push("player_movement.json has no StunTimer > N check to time the animation against");
    else if (Math.abs(d.sprites.length * d.timeBetweenFrames - Number(stun[1])) > 0.05) bad.push("Player_Stunned lasts " + (d.sprites.length * d.timeBetweenFrames).toFixed(2) + " s, the stun " + stun[1] + " s");
    const res = new Set(P.resources.resources.map(r => r.name)), idleXs = pl.animations.find(x => x.name === "Player_Idle").directions[0].sprites[0].customCollisionMask[0].map(v => v.x), xs = m => m ? [Math.min(...m[0].map(v => v.x)), Math.max(...m[0].map(v => v.x))].join() : "";
    for (const s of d.sprites) {
      if (!res.has(s.image)) bad.push(s.image + " is not registered in the project's resources");
      if (!fs.existsSync(path.join(root, s.image))) bad.push(s.image + " is missing on disk");
      if (!s.hasCustomCollisionMask || xs(s.customCollisionMask) !== [Math.min(...idleXs), Math.max(...idleXs)].join()) bad.push(s.image + " should have a hurtbox as wide as the idle one");
    }
    const top = file => { const im = png.decode(path.join(root, file)); for (let y = 0; y < im.h; y++) for (let x = 0; x < im.w; x++) if (im.data[(y * im.w + x) * 4 + 3]) return y; return im.h; };
    const slumped = d.sprites[Math.floor(d.sprites.length / 2)].image;
    if (fs.existsSync(path.join(root, slumped)) && top(slumped) - top("assets/Player/Player_Idle.png") < 7) bad.push("the middle frame should be the kneel, at least 7 px lower than the idle");
    return bad;
  }],
  ["Player stun shows Player_Stunned: the posture break plays it, standing still and the rooted struggle wait until the stun is over (or they would cover the kneel), and any other pose during the stun goes back to it", () => {
    const bad = [], P = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "externalEvents", "player_movement.json"), "utf8"));
    const after = c => { const i = P.events.findIndex(e => e.type.endsWith("Comment") && (e.comment || "").startsWith(c)); return i < 0 ? null : P.events[i + 1]; };
    const has = (e, v, val) => (e.conditions || []).some(c => c.type.value === "BooleanObjectVariable" && c.parameters[0] === "Player" && c.parameters[1] === v && c.parameters[2] === val);
    const plays = e => (e.actions || []).filter(a => a.type.value === "AnimatableCapability::AnimatableBehavior::SetName" && a.parameters[0] === "Player").map(a => a.parameters[3]);
    const brk = after("Posture broken: drop the attack");
    if (!brk || !has(brk, "IsPostureBroken", "True") || plays(brk).join() !== '"Player_Stunned"') bad.push("the posture break event must play Player_Stunned");
    for (const c of ["Standing still: go to the idle pose", "Rooted and not attacking"]) { const e = after(c); if (!e || !has(e, "IsPostureBroken", "False")) bad.push("'" + c + "' must not run while the player is stunned (IsPostureBroken False)"); }
    const back = after("Player kneel:");
    if (!back || !has(back, "IsPostureBroken", "True") || plays(back).join() !== '"Player_Stunned"') bad.push("any other pose during the stun must go back to Player_Stunned");
    const iHit = P.events.indexOf(after("Hit reaction finished")), iBack = P.events.indexOf(back);
    if (back && iBack < iHit) bad.push("the back-to-the-kneel event must come after 'Hit reaction finished' (it sets the idle pose first)");
    return bad;
  }],
  ["Brand of a kill, at once (tools/budget): a hub gate's fight, and the tutorial as practice, set BrandStep (BrandBudget / N; the gate count when the hub has none); the cut that takes a boss's last life sets BrandDue, and the curse removal adds it to BrandFraction before it works out max HP, so the HP bar shrinks in the frame HP refills", () => {
    const bad = [], code = script("Combat_Shared", "const EXEMPT"), { sheets } = load(), cs = sheets.find(s => s.name === "Combat_Shared");
    const gates = require("../hub/hub.js").gates.filter(g => g.scene && g.state !== "locked").map(g => g.scene);
    const start = (sceneName, g) => {
      const G = vars(g), pv = vars({ BaseMaxHealth: 100, MaxHealth: 100, Health: 100, Lives: 5, BrandBudget: 60, HpFloorPercent: 10, BrandFraction: 0, BrandStep: 0 });
      const player = obj("Player", { extra: { getVariables: () => pv } });
      new Function("runtimeScene", code)({ getName: () => sceneName, getObjects: n => n === "Player" ? [player] : [], getGame: () => ({ getVariables: () => G }) });
      return { step: pv.get("BrandStep").getAsNumber(), frac: pv.get("BrandFraction").getAsNumber(), max: pv.get("MaxHealth").getAsNumber() };
    };
    if (gates.length < 2) bad.push("the hub should have boss gates");
    for (const sc of gates) { const r = start(sc, { BrandCount: 0, BossCount: 5 }); if (r.step !== 0.12) bad.push(sc + ": a kill should brand for 0.6 / 5 = 0.12, got " + r.step); }
    let r = start("Tutorial_Level", { BrandCount: 3, BossCount: 5 });
    if (r.step !== 0.12 || r.frac !== 0 || r.max !== 100) bad.push("the tutorial: a kill brands (0.12) but the earned brands do not count; got " + JSON.stringify(r));
    r = start("Tutorial_Level", {}); if (r.step !== Math.round(0.6 / gates.length * 10000) / 10000) bad.push("with no hub counts N is the gate count, got " + r.step);
    for (const sc of ["HUB_Shade", "HUB_Area", "Template_Forest"]) if (start(sc, { BossCount: 5 }).step !== 0) bad.push(sc + ": a kill there is no brand");
    let cut = null, removal = null;
    walk(cs.events, e => {
      if (e.type !== "BuiltinCommonInstructions::Standard") return;
      const c = JSON.stringify(e.conditions || []);
      if (c.includes('"IsDeathblow","True"') && c.includes('"DeathblowStep","=","1"')) cut = e;
      if (!removal && (e.conditions || []).some(k => k.parameters && k.parameters[1] === "DeathblowLanded")) removal = e;
    });
    if (!cut || !removal) return bad.concat(["the deathblow cut or the curse removal event is missing"]);
    const kill = (cut.events || []).find(e => JSON.stringify(e.conditions || []).includes('"Enemy","Lives","<=","1"'));
    if (!kill || !JSON.stringify(kill.actions).includes('"Player","BrandDue","=","Player.Variable(BrandStep)"')) bad.push("the cut on a boss's last life must set BrandDue to BrandStep");
    const run = P => {
      const val = ex => new Function("P", "max", "min", "round", "pow", "return (" + ex.replace(/Player\.Variable\((\w+)\)/g, "P.$1") + ");")(P, Math.max, Math.min, Math.round, Math.pow);
      for (const a of removal.actions) { const p = a.parameters;
        if (a.type.value === "SetNumberObjectVariable") { const v = val(p[3]); P[p[1]] = p[2] === "=" ? v : p[2] === "+" ? P[p[1]] + v : P[p[1]] - v; }
        if (a.type.value === "SetBooleanObjectVariable") P[p[1]] = p[2] === "True"; }
      return P;
    };
    const base = { BaseMaxHealth: 100, HpFloorPercent: 10, CursePercent: 15, PendingRally: 0, MaxRally: 0, DeathblowLanded: true };
    let P = run(Object.assign({}, base, { CurseStacks: 1, BrandFraction: 0.24, BrandDue: 0.12, MaxHealth: 61, Health: 3 }));
    if (Math.abs(P.BrandFraction - 0.36) > 1e-9 || P.MaxHealth !== 64 || P.Health !== 64 || P.BrandDue !== 0 || P.CurseStacks !== 0) bad.push("a kill with 2 brands and a stack: 3 brands, the stack lifted, max/HP 64, BrandDue used up; got " + JSON.stringify(P));
    P = run(Object.assign({}, base, { CurseStacks: 1, BrandFraction: 0, BrandDue: 0.1, MaxHealth: 85, Health: 40 }));
    if (P.MaxHealth !== 90 || P.Health !== 90) bad.push("the tutorial's kill after the curse lesson (one stack, N = 6): max/HP 90; got " + JSON.stringify(P));
    P = run(Object.assign({}, base, { CurseStacks: 0, BrandFraction: 0.24, BrandDue: 0, MaxHealth: 76, Health: 10 }));
    if (P.MaxHealth !== 76 || Math.abs(P.BrandFraction - 0.24) > 1e-9) bad.push("a deathblow that is not a kill brands nothing; got " + JSON.stringify(P));
    return bad;
  }],

  ["Mercy in the tutorial is practice: holding E at the Samurai's last kneel plays his farewell (with the fight's bow) and he leaves, Player.SparedBoss tells the lesson, and nothing is saved as a mercy", () => {
    const bad = [], { mercyRun } = require("./bosses.test.js");
    const r = mercyRun("Tutorial_Level", "Samurai_NPC", null, (bv) => { bv.get("Lives").setNumber(1); bv.get("IsPostureBroken").setBoolean(true); });
    try {
      for (let i = 0; i < 75; i++) r.frame(true);
      if (!r.player.vars.get("SparedBoss").getAsBoolean()) bad.push("E held through should set Player.SparedBoss");
      for (let i = 0; i < 60 * 20 && !r.boss.deleted; i++) r.frame(false);
      if (!r.boss.deleted) bad.push("he should leave after his farewell");
      if (r.spared()) bad.push("the tutorial must not save a mercy (BossesBeaten.Tutorial_Level_Spared)");
      if (JSON.stringify(r.sc.globals.getChild("BossesBeaten").kids).includes("true")) bad.push("the tutorial saved something in BossesBeaten");
    } finally { r.restore(); }
    const { scenes } = load(), anim = (sc, a) => scenes.find(s => s.name === sc).objects.find(o => o.name === "Samurai_NPC").animations.find(x => x.name === a);
    const mine = anim("Tutorial_Level", "Samurai_Bow"), real = anim("Samurai_Fight", "Samurai_Bow");
    if (!mine || JSON.stringify(mine) !== JSON.stringify(real)) bad.push("the tutorial's Samurai needs the fight's Samurai_Bow (node tools/tutorial/build.js)");
    return bad;
  }],

  ["Tutorial, the choice (tools/tutorial/build.js): his posture breaks on his last life, the game stops on one short page (kill and brand, spare and mercy; no numbers) while his kneel waits, then the player chooses; a kill shows the brand page once the brand has taken its HP, a spare shows the mercy page once he is gone; the fade to the hub waits (HoldVictory) until the last page is read", () => {
    const bad = [], { scenes, sheets } = load(), tl = scenes.find(s => s.name === "Tutorial_Level"), J = x => JSON.stringify(x || []);
    const top = tl.events.filter(e => e.type === "BuiltinCommonInstructions::Standard");
    const from = n => top.filter(e => J(e.conditions).includes('"TutStep","=","' + n + '"'));
    const goes = (e, n) => e && J(e.actions).includes('"TutStep","=","' + n + '"');
    if (J(tl.events).includes("Press F for a deathblow")) bad.push("the old 'press F' hint should be gone: the choice lesson replaces it");
    if (!(tl.variables || []).some(v => v.name === "HoldVictory")) bad.push("Tutorial_Level must declare HoldVictory");
    const startE = from(7).find(e => goes(e, 30));
    if (!startE || !J(startE.conditions).includes('"Samurai_NPC","IsPostureBroken","True"') || !J(startE.conditions).includes('"Samurai_NPC","Lives","<=","1"') || !J(startE.conditions).includes('"IsDeathblow","False"')) bad.push("step 7 starts the lesson when his posture breaks on his last life, not mid-deathblow");
    else { if (!J(startE.actions).includes('"ControlsLocked","True"') || !J(startE.actions).includes('"HoldVictory","=","1"') || !J(startE.actions).includes("THE CHOICE")) bad.push("the lesson start freezes the player, holds the fade and shows THE CHOICE"); }
    const waitE = top.find(e => J(e.conditions).includes('"TutStep",">=","30"') && J(e.conditions).includes('"TutStep","<=","34"'));
    if (!waitE || !J(waitE.actions).includes('"Samurai_NPC","\\"StunTimer\\""') || !J(waitE.actions).includes('"Samurai_NPC","\\"KneelTimer\\""')) bad.push("his kneel must not run out during the pages, the choice or the spare (StunTimer and KneelTimer held)");
    if (startE && (!J(startE.actions).includes("[F] Kill") || !J(startE.actions).includes("Hold [E] Spare"))) bad.push("the page says F kills and holding E spares");
    const open = from(30).find(e => goes(e, 32));
    if (!open || !J(open.conditions).includes('\\"f\\"') || !J(open.actions).includes('"ControlsLocked","False"')) bad.push("the page read (F) gives the controls back to choose");
    const spared = from(32).find(e => goes(e, 34)), killed = from(32).find(e => goes(e, 33)), early = from(7).find(e => goes(e, 33));
    if (!spared || !J(spared.conditions).includes('"SparedBoss","True"')) bad.push("a spare (Player.SparedBoss) goes to step 34");
    if (!killed || !J(killed.conditions).includes('"AIState","=","\\"Dead\\""')) bad.push("a kill (he is Dead) goes to step 33");
    if (!early || !J(early.actions).includes('"HoldVictory","=","1"')) bad.push("a kill before the lesson could start still holds the fade and goes to step 33");
    const brand = from(33).find(e => goes(e, 35)), mercy = from(34).find(e => goes(e, 36));
    if (!brand || !J(brand.conditions).includes('"BrandFraction",">","0"') || !J(brand.conditions).includes('"IsDeathblow","False"') || !J(brand.actions).includes("THE BRAND")) bad.push("the brand page comes once the brand has taken its HP");
    if (!mercy || !J(mercy.conditions).includes('"Samurai_NPC","=","0"') || !J(mercy.actions).includes("MERCY")) bad.push("the mercy page comes once he is gone");
    const shown = e => (e.actions || []).filter(a => a.type.value.endsWith("SetValue")).map(a => a.parameters[3]).join(" ");
    for (const e of [startE, brand, mercy]) if (e && /%|\d/.test(shown(e))) bad.push("the lesson's pages show no numbers: " + shown(e));
    for (const e of [brand, mercy]) if (e && !shown(e).includes("In a real fight")) bad.push("the brand and mercy pages say a real fight is different (this is practice)");
    // Then two pages on powers (testers never used them: nothing told them): what they are and where they are picked, then R, a tap of E and energy.
    const toPowers = top.find(e => J(e.conditions).includes('"TutStep",">=","35"') && J(e.conditions).includes('"TutStep","<=","36"'));
    if (!goes(toPowers, 37) || !J(toPowers.conditions).includes('\\"f\\"') || !shown(toPowers).includes("POWERS") || !shown(toPowers).includes("altar")) bad.push("F on the brand or mercy page shows the first powers page (what a power is, the altar in the hub)");
    const page2 = from(37).find(e => goes(e, 38));
    if (!page2 || !J(page2.conditions).includes('\\"f\\"') || !/energy/i.test(shown(page2))) bad.push("F on the first powers page shows the second: energy");
    // Practice: after the curse lesson, a page says three random powers are theirs for the fight (R uses, a tap of E switches); the script gives three different ones from the pool at step 25 only.
    const toTry = top.find(e => J(e.conditions).includes('"TutStep","=","24"') && J(e.actions).includes("Tutorial_Prompt"));
    if (!goes(toTry, 25) || !J(toTry.actions).includes("POWERS TO TRY") || !J(toTry.actions).includes("Press R to use one. Tap E to switch.") || !J(toTry.actions).includes('"ControlsLocked","True"')) bad.push("the curse lesson's last page leads to step 25, the practice page (Press R to use one, Tap E to switch), the player still frozen");
    const fight = from(25).find(e => goes(e, 6));
    if (!fight || !J(fight.conditions).includes('\\"f\\"') || !J(fight.actions).includes('"ControlsLocked","False"') || !J(fight.actions).includes("He fights back now")) bad.push("F on the practice page gives the controls back and starts the fight (step 6, \"He fights back now\")");
    let pick = null; walk(tl.events, e => { if (e.type === "BuiltinCommonInstructions::JsCode" && codeOf(e).includes("__tutorialPowers")) pick = codeOf(e); });
    if (!pick) bad.push("no script gives the practice powers");
    else {
      const run = step => { const gv = {}, vv = { TutStep: step }; const sc = { getVariables: () => ({ has: k => k in vv, get: k => ({ getAsNumber: () => vv[k] }) }), getGame: () => ({ getVariables: () => ({ get: k => ({ setString: s => { gv[k] = s; } }) }) }) }; scriptFn(pick)(sc, {}); return { gv, sc }; };
      let r = run(24); if (Object.keys(r.gv).length || r.sc.__tutorialPowers) bad.push("the practice powers must wait for step 25");
      r = run(25); const ids = [1, 2, 3].map(n => r.gv["LoadoutSlot" + n]).join(",");
      if (ids !== "pistol_parry,bloom,flame_attack") bad.push("the practice powers are Pistol parry, Bloom and Flame attack, got " + ids);
      if (r.sc.__tutorialPowers !== true) bad.push("step 25 must switch the powers on in this scene");
    }
    if (!/runtimeScene\.__tutorialPowers === true/.test(codeOf(sheets.find(s => s.name === "Combat_Shared").events.find(e => e.type === "BuiltinCommonInstructions::JsCode" && codeOf(e).includes("const EXEMPT = [\"Tutorial_Level\", \"HUB_Area\"], ENERGY_MAX")) || {}))) bad.push("the powers script must run in the tutorial once the scene sets __tutorialPowers");
    const end = from(38).find(e => goes(e, 8));
    if (!goes(end, 8) || !J(end.actions).includes('"HoldVictory","=","0"') || !J(end.conditions).includes('\\"f\\"')) bad.push("F on the last page ends the tutorial and lets the fade go");
    // Every lesson event has its comment above it.
    tl.events.forEach((e, i) => { if (e.type === "BuiltinCommonInstructions::Standard" && J(e.conditions).match(/"TutStep","(=|>=)","3\d"/) && !(tl.events[i - 1] && tl.events[i - 1].type.endsWith("Comment"))) bad.push("a lesson event without a comment above it (event " + i + ")"); });
    // The Boss beaten script waits while HoldVictory is 1.
    const cs = sheets.find(s => s.name === "Combat_Shared"); let code = null;
    walk(cs.events, e => { const c = e.type === "BuiltinCommonInstructions::JsCode" ? codeOf(e) : ""; if (c.includes("runtimeScene.__victory")) code = c; });
    const { Scene } = require("./sim");
    for (const holdIt of [1, 0]) {
      const sc = new Scene(tl, "Tutorial_Level"); let left = null, t = 0;
      const game = sc.getGame.bind(sc); sc.getGame = () => Object.assign(game(), { getSceneData: () => ({ objectsGroups: [{ name: "Enemy", objects: [{ name: "Samurai_NPC" }] }] }) });
      sc.getTimeManager = () => ({ getElapsedTime: FRAME, getTimeScale: () => 1 });
      const fn = scriptFn(code), gd = { evtTools: { runtimeScene: { replaceScene: (s, to) => { left = to; } } } }, saved = global.PIXI;
      global.PIXI = { Graphics: function () { for (const m of ["beginFill", "drawRect", "endFill"]) this[m] = () => this; } };
      sc.hasLayer = () => false; sc.getLayer = () => ({ getCameraX: () => 0, getCameraY: () => 0, getRenderer: () => ({ getRendererObject: () => ({ addChild() {} }) }) });
      try {
        const sam = sc.spawn("Samurai_NPC", 600, 657); sam.vars.get("Lives").setNumber(1); fn(sc, gd); sc.remove(sam);
        sc.getVariables().get("HoldVictory").setNumber(holdIt);
        while (!left && t < 10) { t += 1 / 60; fn(sc, gd); }
      } finally { global.PIXI = saved; }
      if (holdIt && left) bad.push("with HoldVictory 1 the fight must not fade to the hub");
      if (!holdIt && left !== "HUB_Area") bad.push("with HoldVictory 0 the usual fade to the hub must happen");
    }
    return bad;
  }],

  ["main menu: the game starts in Main_Menu over the concept art; Continue only with a save (to the hub); New Game to the tutorial with a fresh save, asking first (No picked) over a save; Exit quits; its own track loops and fades out on leaving; every choice clicks quietly (No and Esc lower), moving swooshes", () => {
    const bad = [], { project, scenes } = load(), menu = scenes.find(s => s.name === "Main_Menu");
    if (project.firstLayout !== "Main_Menu") bad.push("the game starts in " + project.firstLayout + ", not Main_Menu");
    if (!menu) return bad.concat("no Main_Menu scene");
    const art = (menu.objects.find(o => o.name === "Menu_Art") || { animations: [] }).animations.flatMap(a => a.directions[0].sprites.map(s => s.image));
    if (!art.length || !art.every(exists)) bad.push("Menu_Art's image is missing: " + JSON.stringify(art));
    const inst = menu.instances.find(i => i.name === "Menu_Art"), W = project.properties.windowWidth, H = project.properties.windowHeight;
    if (!inst || inst.x > 0 || inst.y > 0 || inst.x + inst.width < W || inst.y + inst.height < H) bad.push("the art doesn't cover the screen");
    if (!project.layouts.some(l => l.referenceTo === "/layouts/main_menu")) bad.push("Main_Menu isn't registered in the project");
    const code = script("Main_Menu", "New Game"), fn = scriptFn(code);
    const savedStore = global.localStorage, savedPIXI = global.PIXI, savedPads = global.navigator;
    const node = () => ({ x: 0, y: 0, alpha: 1, text: "", style: {}, addChild() {}, beginFill() {}, drawRect() {}, drawPolygon() {}, endFill() {} });
    global.PIXI = { Sprite: function () { return node(); }, Container: function () { return node(); }, Graphics: function () { return node(); }, Text: function (t, style) { return Object.assign(node(), { text: t, style: Object.assign({}, style) }); } };
    // One menu run: `start` is the save (or null), `keys` one key name per frame (null = no key). Returns where it went and the save after.
    const run = (start, keys) => {
      const store = start === null ? {} : { "SoulRush.progress": start };
      global.localStorage = { setItem: (k, v) => { store[k] = v; }, getItem: k => (k in store ? store[k] : null) };
      const gv = vars(); gv.get("BossesBeaten").kids.Samurai_Fight = { v: true };
      let went = null, stopped = false, frame = 0, pressed = null;
      const channels = {}, data = { HUB_Area: { sceneData: { stopSoundsOnStartup: true } }, Tutorial_Level: { sceneData: { stopSoundsOnStartup: true } } };
      const clicks = [];
      const sm = { playSound: (file, loop, volume) => clicks.push({ file, volume }), getSoundOnChannel: c => channels[c] || null, playSoundOnChannel: (file, c, loop, volume) => { channels[c] = { file, loop, volume: volume / 100, plays: ((channels[c] || {}).plays || 0) + 1, playing: () => true, setVolume(v) { this.volume = v; } }; } };
      const scene = { getTimeManager: TIME, getLayer: () => ({ getRenderer: () => ({ getRendererObject: () => node() }), setCameraZoom() {} }),
        getGame: () => ({ getVariables: () => gv, getGameResolutionWidth: () => 1280, getGameResolutionHeight: () => 720, getSoundManager: () => sm, getImageManager: () => ({ getPIXITexture: () => ({}) }), getSceneAndExtensionsData: n => data[n] }) };
      const gd = { evtTools: { input: { wasKeyJustPressed: (s, k) => k === pressed, getCursorX: () => 0, getCursorY: () => 0, isMouseButtonReleased: () => false },
        runtimeScene: { replaceScene: (s, name) => { went = name; }, stopGame: () => { stopped = true; } } } };
      const rows = () => scene.__menu.items.map(i => i.label);
      const seen = [];
      // A key on one frame, then a few frames with none; then time for the fade out.
      const frames = [null].concat(...keys.map(k => [k, null, null])).concat(Array(90).fill(null));
      for (const k of frames) { pressed = k; fn(scene, gd); seen.push(rows().join("/") + (scene.__menu.asking ? "?" : "")); frame++; if (went || stopped) break; }
      return { went, stopped, save: store["SoulRush.progress"], seen, gv, menu: scene.__menu, channels, data, clicks: clicks.map(c => c.file.replace(/^.*\//, "").replace(".wav", "")).join(","), loud: clicks.filter(c => c.volume > 50).length };
    };
    try {
      const SAVE = "{\"awakened\":{\"Samurai_Fight\":true},\"beaten\":{\"Samurai_Fight\":true}}";
      const SND = (code.match(/"sounds":({[^}]*})/) || [])[1], sounds = SND ? JSON.parse(SND) : null;
      if (!sounds) bad.push("couldn't read the menu's sounds from its CFG");
      else for (const k of ["select", "back", "move"]) {
        if (!exists(sounds[k])) bad.push("menu sound missing: " + sounds[k]);
        if (!project.resources.resources.some(x => x.name === sounds[k] && x.kind === "audio")) bad.push("menu sound not registered: " + sounds[k]);
      }
      const MUS = (code.match(/"music":({[^}]*})/) || [])[1], music = MUS ? JSON.parse(MUS) : null;
      if (!music) bad.push("couldn't read the menu's music from its CFG");
      else {
        if (music.file === require("../hub/hub.js").music.file) bad.push("the menu should play its own track, not the hub's");
        if (!exists(music.file)) bad.push("menu music missing: " + music.file);
        if (!project.resources.resources.some(x => x.name === music.file && x.kind === "audio" && x.preloadAsSound)) bad.push("menu music not registered (preloaded as a sound): " + music.file);
      }
      let r = run(null, ["Return", "Return"]);
      if (r.clicks !== "select,select") bad.push("New Game then Tailored should click select twice, got: " + r.clicks);
      if (!r.seen.some(s => s === "Tailored/Free/Back")) bad.push("New Game should ask how to play (Tailored/Free/Back), rows seen: " + r.seen.slice(0, 6));
      const nm = music && r.channels[music.channel];
      if (!nm || nm.file !== music.file || !nm.loop || nm.plays !== 1) bad.push("the menu should start its track once, looping: " + JSON.stringify(nm));
      if (!nm || nm.volume > 0.001) bad.push("New Game should fade the menu music out with the screen");
      if (r.data.Tutorial_Level.sceneData.stopSoundsOnStartup !== true || r.data.HUB_Area.sceneData.stopSoundsOnStartup !== true) bad.push("New Game changed a scene's Stop sounds on startup");
      if (r.seen[0] !== "New Game/Controls/Exit") bad.push("with no save the rows should be New Game/Controls/Exit, got " + r.seen[0]);
      if (r.went !== "Tutorial_Level") bad.push("New Game with no save went to " + r.went + ", not Tutorial_Level");
      if (!r.save || JSON.stringify(JSON.parse(r.save)) !== "{\"awakened\":{},\"beaten\":{},\"mode\":\"tailored\"}") bad.push("New Game then Tailored didn't write a fresh tailored save: " + r.save);
      const fr = run(null, ["Return", "Down", "Return"]);
      if (fr.went !== "Tutorial_Level" || !fr.save || JSON.parse(fr.save).mode !== "free") bad.push("New Game then Free should start the tutorial with mode free (went " + fr.went + ", save " + fr.save + ")");
      const bk = run(null, ["Return", "Down", "Down", "Return"]);
      if (bk.went || bk.save || bk.menu.choosing) bad.push("Back on the mode screen should return to the menu without starting (went " + bk.went + ", save " + bk.save + ")");
      const es = run(null, ["Return", "Escape"]);
      if (es.went || es.save || es.menu.choosing) bad.push("Esc on the mode screen should return to the menu without starting");
      if (Object.keys(r.gv.get("BossesBeaten").kids).length) bad.push("New Game left BossesBeaten set");
      r = run(SAVE, ["Return"]);
      if (r.seen[0] !== "Continue/New Game/Controls/Exit") bad.push("with a save the rows should be Continue/New Game/Controls/Exit, got " + r.seen[0]);
      if (r.went !== "HUB_Area" || r.save !== SAVE) bad.push("Continue should go to HUB_Area and keep the save (went " + r.went + ")");
      const cm = music && r.channels[music.channel];
      if (!cm || cm.volume > 0.001) bad.push("Continue should fade the menu music out with the screen (the hub plays its own)");
      if (r.data.HUB_Area.sceneData.stopSoundsOnStartup !== true) bad.push("Continue changed the hub's Stop sounds on startup");
      r = run(SAVE, ["Down", "Return", "Return"]);
      if (!r.seen.some(s => s === "No/Yes?")) bad.push("New Game over a save didn't ask first");
      if (r.went || r.save !== SAVE) bad.push("answering No still started a new game (went " + r.went + ")");
      if (r.menu.asking) bad.push("No didn't close the question");
      if (r.clicks !== "move,select,back") bad.push("Down, New Game, then No should swoosh, click select, then back, got: " + r.clicks);
      if (r.loud) bad.push("a menu click is played above volume 50; they should be quiet");
      r = run(SAVE, ["Down", "Return", "Escape"]);
      if (r.menu.asking || r.went) bad.push("Esc didn't close the question");
      if (r.clicks !== "move,select,back") bad.push("Esc out of the question should click back, got: " + r.clicks);
      r = run(SAVE, ["Down", "Return", "Down", "Return", "Return"]);
      if (r.clicks !== "move,select,move,select,select") bad.push("Down, New Game, Down, Yes, Tailored should swoosh and click each time, got: " + r.clicks);
      if (r.went !== "Tutorial_Level" || JSON.stringify(JSON.parse(r.save)) !== "{\"awakened\":{},\"beaten\":{},\"mode\":\"tailored\"}") bad.push("Yes should wipe the save and go to Tutorial_Level (went " + r.went + ", save " + r.save + ")");
      // Controls: two pages (controller, keyboard and mouse) over the menu; the rows hold still, left / right switches, confirm or Esc closes.
      for (const id of ["controls", "controlsKeys"]) {
        const f = (code.match(new RegExp('"' + id + '":"([^"]+)"')) || [])[1];
        if (!f || !exists(f) || !project.resources.resources.some(x => x.name === f && x.kind === "image")) bad.push("the " + id + " picture is missing or not registered: " + f);
        else if (!JSON.stringify(menu.objects.find(o => o.name === "Controls_Art") || {}).includes(f)) bad.push("Controls_Art must hold " + f + ", so it is loaded with the scene");
      }
      let cs = run(null, ["Down", "Return", "Down"]);
      if (cs.menu.page !== 1 || cs.menu.row !== 1 || cs.went || cs.stopped) bad.push("Controls with no gamepad should open the keyboard page and hold the menu still (page " + cs.menu.page + ", row " + cs.menu.row + ")");
      for (const [keys, page] of [[["Right"], 0], [["a"], 0], [["d", "d"], 1]]) {
        cs = run(null, ["Down", "Return"].concat(keys));
        if (cs.menu.page !== page) bad.push(keys + " on the controls should show page " + page + ", got " + cs.menu.page);
      }
      for (const k of ["Return", "Escape"]) {
        cs = run(null, ["Down", "Return", k]);
        if (cs.menu.page !== -1 || cs.went || cs.stopped || cs.save) bad.push(k + " should close the controls and stay in the menu");
      }
      r = run(SAVE, ["Up", "Return"]);
      if (!r.stopped || r.went) bad.push("Exit didn't quit the game");
      if (r.clicks !== "move,select") bad.push("Up to Exit should swoosh, then click once, got: " + r.clicks);
    } finally { global.localStorage = savedStore; global.PIXI = savedPIXI; global.navigator = savedPads; }
    return bad;
  }],
  ["Leaf Ranger, laser return: a deflected laser (the ground beam, Kind laser, or the perch's) sends a bolt from the player at him that knocks him down when it lands (the kneel on the ground, the fall off the branch), with PerchPostureDamage posture; a laser that hit, or a deflected arrow, sends nothing", () => {
    const bad = [], { Scene } = require("./sim"), json = load().scenes.find(x => x.name === "Leaf_Ranger_Fight"), sheet = load().sheets.find(x => x.name === "Leaf_Ranger_Boss");
    let ev = null; walk(sheet.events, e => { if (!ev && e.type === "BuiltinCommonInstructions::JsCode" && codeOf(e).includes("tools/ranger/laser_return.js")) ev = e; });
    if (!ev) return ["no laser return script on Leaf_Ranger_Boss (node tools/ranger/build.js)"];
    // The sheet's side: the ground beam marks its hitbox and clears DeflectBlocked as it fires; the perch's old knock-off-at-once event is gone.
    let beam = null, perchOld = false; walk(sheet.events, e => { const j = JSON.stringify(e); if (!beam && (e.conditions || []).some(c => c.parameters[1] === "AIState" && c.parameters[3] === '"Beam"') && j.includes('"Create"') && j.includes("Ranger_Hitbox")) beam = j; if (j.includes('"Kind","=","\\"perch\\""') && j.includes('"HasHit","True"') && e.type !== "BuiltinCommonInstructions::JsCode") perchOld = true; });
    if (!beam || !beam.includes('"Ranger_Hitbox","Kind","=","\\"laser\\""') || !beam.includes('"Player","DeflectBlocked","False"')) bad.push("the ground beam must set its hitbox Kind \"laser\" and clear Player.DeflectBlocked as it fires");
    if (perchOld) bad.push("the perch's own deflect event (knocked off at once) must be gone: the bolt does it when it lands");
    const savedPixi = global.PIXI, G = function () { for (const m of ["clear", "lineStyle", "moveTo", "lineTo", "beginFill", "endFill", "drawCircle"]) this[m] = () => this; this.destroy = () => {}; };
    global.PIXI = Object.assign({}, savedPixi, { Graphics: G });
    try {
    const run = (state, kind, deflected) => {
      const fn = new Function("runtimeScene", "gdjs", codeOf(ev)), sc = new Scene(json, "Leaf_Ranger_Fight");
      const player = sc.spawn("Player", 300, 481), ranger = sc.spawn("Leaf_Ranger", 900, state === "Perch" ? 206 : 533), hb = sc.spawn("Ranger_Hitbox", 600, 600), pv = player.vars, rv = ranger.vars;
      rv.get("AIState").setString(state); rv.get("Posture").setNumber(10); rv.get("Invulnerable").setBoolean(state === "Perch");
      hb.vars.get("Kind").setString(kind); hb.vars.get("HasHit").setBoolean(true); pv.get("DeflectBlocked").setBoolean(deflected);
      const frame = () => { sc.time += 1 / 60; fn(sc, {}); };
      return { sc, player, ranger, hb, rv, pv, frame, st: () => rv.get("AIState").getAsString(), R: n => rv.get(n).getAsNumber() };
    };
    for (const [label, state, kind, after, anim] of [["ground beam", "Beam", "laser", "PerchStun", "Ranger_kneel"], ["perch laser", "Perch", "perch", "PerchFall", "Ranger_take_hit"]]) {
      const r = run(state, kind, true); r.frame();
      if (r.st() !== "LaserHit") { bad.push(label + ": a deflect should start the bolt (state LaserHit), state " + r.st()); continue; }
      if (r.sc.list("Ranger_Hitbox").length) bad.push(label + ": the laser's hitbox is used up");
      const q = r.sc.__laserReturn.shot; if (!q || Math.abs(q.x - 300) > 120) bad.push(label + ": the bolt should leave from the player");
      let landed = -1, lastD = Infinity, closer = true;
      for (let i = 1; i <= 60 && landed < 0; i++) { const s = r.sc.__laserReturn.shot; if (s && s.landed < 0) { const d = Math.hypot(900 - s.x, r.ranger.y + 80 - s.y); if (d > lastD) closer = false; lastD = d; } r.frame(); if (r.st() !== "LaserHit") landed = i; }
      if (!closer) bad.push(label + ": the bolt should fly straight at him");
      if (landed < 3) bad.push(label + ": the bolt should take a moment to fly (it landed on frame " + landed + ")");
      if (landed < 0) { bad.push(label + ": the bolt never landed"); continue; }
      if (r.st() !== after || r.ranger.anim !== anim) bad.push(label + ": when it lands he should go down (" + after + ", " + anim + "), got " + r.st() + ", " + r.ranger.anim);
      if (r.R("Posture") !== 45) bad.push(label + ": he takes PerchPostureDamage (35) posture, posture " + r.R("Posture"));
      if (state === "Perch" && r.rv.get("Invulnerable").getAsBoolean()) bad.push("perch laser: knocked off the branch he can be hit again");
      if (state === "Beam" && !(r.pv.get("ShakeLeft").getAsNumber() > 0)) bad.push("ground beam: the knockdown shakes the screen");
      for (let i = 0; i < 30; i++) r.frame(); if (r.sc.__laserReturn.shot) bad.push(label + ": the bolt's ring should be gone after a moment");
    }
    for (const [label, state, kind, deflected] of [["a ground beam that hit the player", "Beam", "laser", false], ["a deflected arrow", "Shot", "", true]]) {
      const r = run(state, kind, deflected); for (let i = 0; i < 20; i++) r.frame();
      if (r.sc.__laserReturn.shot || r.st() !== state || r.R("Posture") !== 10) bad.push(label + " must send nothing back (state " + r.st() + ")");
    }
    const c = run("Beam", "laser", true); c.frame(); c.rv.get("AIState").setString("Dead");
    for (let i = 0; i < 40; i++) c.frame(); if (c.st() !== "Dead" || c.sc.__laserReturn.shot || c.R("Posture") !== 10) bad.push("a bolt in flight when he dies (or another state takes him) does nothing and is gone");
    } finally { global.PIXI = savedPixi; }
    return bad;
  }],
  ["Samurai, phase 3 (the two shadows: he is very mobile): his posture recovers 50% slower than in phase 2, at any HP, and the cut is made once (not again every frame)", () => {
    const bad = [], { scenes } = load(), o = scenes.find(x => x.name === "Samurai_Fight").objects.find(x => x.name === "Samurai_NPC");
    const v0 = Object.fromEntries(o.variables.map(v => [v.name, v.value]));
    if (v0.PostureRegenScaleP3 !== 0.5) bad.push("PostureRegenScaleP3 should be 0.5, is " + v0.PostureRegenScaleP3);
    const loss = (phase, hpFrac) => {
      const E = Object.assign({}, v0, { Phase: phase, Posture: 60, Health: v0.MaxHealth * hpFrac, IsPostureBroken: false, AIState: "Aggressive" }), P = { StabFree: 0 }, timers = { PostureRegenTimer: 5 };
      const sim = samuraiPosture(E, P, timers); for (let i = 0; i < 60; i++) sim.step();
      return { lost: 60 - E.Posture, E, sim };
    };
    for (const hp of [1, 0.5, 0.1]) {
      const p2 = loss(2, hp), p3 = loss(3, hp);
      if (!(p2.lost > 0)) { bad.push("in phase 2 his posture should recover (" + hp * 100 + "% HP)"); continue; }
      if (Math.abs(p3.lost / p2.lost - 0.5) > 0.02) bad.push("at " + hp * 100 + "% HP phase 3 should recover half as fast as phase 2: " + p3.lost.toFixed(2) + " against " + p2.lost.toFixed(2) + " in a second");
    }
    const r = loss(3, 1); if (Math.abs(r.E.PostureRegenFull - v0.PostureRegenFull * 0.5) > 1e-9 || Math.abs(r.E.PostureRegenEmpty - v0.PostureRegenEmpty * 0.5) > 1e-9) bad.push("the cut must be made once: Full " + r.E.PostureRegenFull + ", Empty " + r.E.PostureRegenEmpty);
    return bad;
  }],
  ["Samurai, Thousand Cuts: while the ultimate runs (AIState Ultimate) his posture does not go down at all, even after the recovery delay and with a poison stab's free recovery on; once it is over it recovers again", () => {
    const bad = [], { scenes } = load(), o = scenes.find(x => x.name === "Samurai_Fight").objects.find(x => x.name === "Samurai_NPC");
    const v0 = Object.fromEntries(o.variables.map(v => [v.name, v.value]));
    const E = Object.assign({}, v0, { Phase: 3, Posture: 60, Health: v0.MaxHealth * 0.7, IsPostureBroken: false, AIState: "Ultimate" }), P = { StabFree: 1 }, timers = { PostureRegenTimer: 5 };
    const sim = samuraiPosture(E, P, timers);
    if (!sim.own.some(e => JSON.stringify(e.conditions).includes('"AIState","=","\\"Ultimate\\""'))) bad.push("the Samurai sheet needs an event that holds his posture while AIState is Ultimate");
    // The hold must come after the event that starts the ultimate (same sheet, same frame), so the frame it starts already holds the timer.
    const sheet = load().sheets.find(x => x.name === "Samurai_Boss"), idx = f => sheet.events.findIndex(f), J = e => JSON.stringify(e);
    const start = idx(e => (e.actions || []).some(a => a.parameters[1] === "AIState" && a.parameters[3] === '"Ultimate"')), hold = idx(e => J(e.conditions || []).includes('"AIState","=","\\"Ultimate\\""') && J(e.actions || []).includes("PostureRegenTimer"));
    if (!(start >= 0 && hold > start)) bad.push("the hold (event " + hold + ") must come after the ultimate's start (event " + start + ") on the Samurai sheet");
    sim.step(0);                                                                   // the frame it starts: the sheet sets AIState, then the hold runs
    for (let i = 0; i < 60 * 6; i++) sim.step();
    if (E.Posture !== 60) bad.push("during the ultimate (6 s) his posture should hold at 60, it is " + E.Posture.toFixed(2));
    if (P.StabFree) bad.push("a poison stab's free recovery must not run under the held timer");
    E.AIState = "AggroReady";
    for (let i = 0; i < 60 * (v0.PostureRegenDelay + 1); i++) sim.step();
    if (!(E.Posture < 60)) bad.push("after the ultimate his posture should recover again (PostureRegenDelay s on), it is " + E.Posture);
    return bad;
  }],
  ["Cinder blade burns on the player's chest: the glow sits inside his own hurtbox (the idle frame's collision mask), at chest height, facing right and facing left (mirrored), whatever his scale", () => {
    const bad = [], src = fs.readFileSync(require("path").join(__dirname, "..", "powers", "runtime.js"), "utf8").replace(/\r\n/g, "\n");
    const a = src.indexOf("const CHEST_FRAME"), b = src.indexOf("\n  };", src.indexOf("const chestAt", a)) + 5;
    if (a < 0 || b < 5) return ["runtime.js has no chestAt (the Cinder blade's spot)"];
    const cin = src.slice(src.indexOf("if (st.cinder) {"), src.indexOf("// Burning (Cinder blade"));
    if (!cin.includes("chestAt()") || cin.includes("bladeAt()")) bad.push("the Cinder blade's glow must be drawn at chestAt(), not at the blade");
    const idle = load().project.objects.find(o => o.name === "Player").animations.find(x => x.name === "Player_Idle").directions[0].sprites[0], m = idle.customCollisionMask[0];
    const l = Math.min(...m.map(v => v.x)), r = Math.max(...m.map(v => v.x)), t = Math.min(...m.map(v => v.y)), W = 120;
    for (const S of [1, 1.3, 2]) for (const left of [false, true]) {
      const player = { getX: () => 400, getY: () => 300, getScaleX: () => S, isFlippedX: () => left };
      const [x, y] = new Function("player", src.slice(a, b) + "\nreturn chestAt();")(player);
      const x0 = 400 + (left ? W - r : l) * S, x1 = 400 + (left ? W - l : r) * S, y0 = 300 + (t + 8) * S, y1 = 300 + (t + 22) * S;
      if (!(x >= x0 && x <= x1 && y >= y0 && y <= y1)) bad.push((left ? "facing left" : "facing right") + ", scale " + S + ": the glow is at " + x.toFixed(1) + ", " + y.toFixed(1) + ", outside his chest (" + x0 + " to " + x1 + ", " + y0 + " to " + y1 + ")");
    }
    return bad;
  }],
["Kindred (mercy tier VI, 2026-12-08): with 6 spared and Kindred taken, 4 perfect deflects fill the gauge and the next one asks for a spirit; the events' answer sends a spared boss's gold spirit (a shuffled bag: no repeat before each has come) that strikes on its frame; a lapsed request keeps the gauge full; 3 uses a fight; off with Halo, below 6 spared and in the tutorial; the events take a share of max HP but never the last point and make the boss flinch; the spirits and the tree's choice exist", () => {
    const code = script("Combat_Shared", "Kindred (the Mercy tree"), bad = [];
    const run = (opts) => {
      const G = vars({ MercyCount: opts.mercy === undefined ? 6 : opts.mercy, MercyCapstone: opts.cap === undefined ? "kindred" : opts.cap });
      const flags = { Samurai_Fight_Spared: true, Cat_Fight_Spared: true };
      const beaten = { hasChild: k => k in flags, getChild: k => ({ getAsBoolean: () => !!flags[k] }) };
      const G2 = { has: k => k === "BossesBeaten" || G.has(k), get: k => k === "BossesBeaten" ? beaten : G.get(k) };
      const pv = vars({ PerfectCount: 0, IsDead: false, KindredNeed: 4, KindredMaxUses: 3, KindredFire: 0, KindredX: 0, KindredY: 0, KindredStrike: 0, KindredSrcX: 0 });
      const player = obj("Player", { extra: { getVariables: () => pv, x: 300, getCenterYInScene() { return 400; } } });
      const made = [];
      const scene = { getName: () => opts.scene || "Samurai_Fight", getElapsedTime: FRAME, getObjects: n => n === "Player" ? [player] : [], getGame: () => ({ getVariables: () => G2 }),
        createObject: n => { const o = obj(n, { extra: { flipX() {}, pauseAnimation() {}, getCenterYInScene() { return this.y; }, deleteFromScene() { this.gone = true; } } }); made.push(o); return o; } };
      const fn = new Function("runtimeScene", code);
      let fires = 0, strikes = 0;
      const frame = () => {
        fn(scene);
        if (pv.get("KindredFire").getAsNumber() === 1) { fires++; if (opts.lapse && fires === 1) pv.get("KindredFire").setNumber(0); else { pv.get("KindredX").setNumber(500); pv.get("KindredY").setNumber(380); pv.get("KindredFire").setNumber(2); } }
        if (pv.get("KindredStrike").getAsNumber() === 1) { strikes++; pv.get("KindredStrike").setNumber(0); }
      };
      const deflect = () => { pv.get("PerfectCount").setNumber(pv.get("PerfectCount").getAsNumber() + 1); frame(); for (let i = 0; i < 150; i++) frame(); };
      frame();                                                  // the scene starts
      return { deflect, made, stat: () => ({ fires, strikes }) };
    };
    let r = run({});
    for (let i = 0; i < 4; i++) r.deflect();
    if (r.made.length) bad.push("4 perfect deflects only fill the gauge: no spirit yet, got " + r.made.length);
    r.deflect();
    if (r.made.length !== 1) bad.push("the 5th perfect deflect should send one spirit, got " + r.made.length);
    else {
      if (!/^Kindred_(Samurai|Cat)$/.test(r.made[0].name)) bad.push("the spirit should be a spared boss (Samurai or Cat), got " + r.made[0].name);
      if (r.made[0].x <= 500 - 400 || !r.made[0].gone) bad.push("the spirit should stand by the boss and be gone after its blow");
    }
    if (r.stat().strikes !== 1) bad.push("the spirit should strike once, struck " + r.stat().strikes);
    for (let i = 0; i < 5; i++) r.deflect();
    if (r.made.length !== 2 || r.made[0].name === r.made[1].name) bad.push("the second spirit should be the other spared boss (the bag), got " + r.made.map(o => o.name).join());
    for (let i = 0; i < 15; i++) r.deflect();
    if (r.made.length !== 3) bad.push("3 uses a fight, got " + r.made.length);
    r = run({ lapse: true });
    for (let i = 0; i < 5; i++) r.deflect();
    if (r.made.length) bad.push("a request the events let lapse sends no spirit");
    r.deflect();
    if (r.made.length !== 1) bad.push("after a lapse the gauge stays full: the next perfect deflect should send the spirit, got " + r.made.length);
    for (const [why, opts] of [["with Halo", { cap: "halo" }], ["below 6 spared", { mercy: 5 }], ["in the tutorial", { scene: "Tutorial_Level" }], ["in the hub", { scene: "HUB_Area" }]]) {
      const q = run(opts); for (let i = 0; i < 8; i++) q.deflect();
      if (q.stat().fires || q.made.length) bad.push("no Kindred " + why);
    }
    const { sheets, project } = load(), cs = sheets.find(x => x.name === "Combat_Shared"), acts = [];
    walk(cs.events, e => { if (JSON.stringify(e.conditions || []).includes("KindredStrike")) for (const a of e.actions || []) acts.push(a); });
    const hp = acts.find(a => a.parameters[0] === "Enemy" && a.parameters[1] === "Health");
    if (!hp || !hp.parameters[3].includes("max(min(Enemy.Variable(Health), 1)") || !hp.parameters[3].includes("KindredFrac")) bad.push("the strike should take KindredFrac of max HP and never the last point");
    if (!acts.some(a => a.type.value === "SetBooleanObjectVariable" && a.parameters[1] === "JustStaggered")) bad.push("the strike should make the boss flinch (JustStaggered)");
    for (const n of ["Samurai", "Ranger", "FireKnight", "Gunslinger", "Bladekeeper", "Cat", "Necromancer"]) {
      const o = project.objects.find(x => x.name === "Kindred_" + n);
      if (!o || !o.animations.length || o.animations[0].name !== "strike") { bad.push("the global object Kindred_" + n + " with a strike animation is missing"); continue; }
      for (const sp of o.animations[0].directions[0].sprites) if (!exists(sp.image) || !project.resources.resources.some(r => r.file === sp.image)) { bad.push(sp.image + " is not a project image"); break; }
    }
    const T = require("../loadout/tree.js"), k = T.TREE[0].choiceId.indexOf("kindred");
    if (k < 0 || !T.treeCanTake(T.TREE, { col: 0, row: 5, pick: k }, [6, 0])) bad.push("F should take Kindred at 6 spared");
    return bad;
  }],
["Soul Rush (brand tier VI, 2026-12-08): with 6 slain and Soul Rush taken, a dodge timed like a perfect deflect (the touch: a live attack within the perfect window of the dodge's start) gives one shard per dodge, up to 3; a perfect Wraith dash gives its HP back; with 3 shards the next swing near the boss crosses him and asks for the rush strike, spending them; out of range it is a plain swing; off with Reap, below 6 slain, in the tutorial and once the Shade steals the powers; the deflect waits for 0 shards; the events and the hub's BrandCapstone exist", () => {
    const code = script("Combat_Shared", "Soul Rush (the Brand tree"), bad = [];
    const run = (opts) => {
      const G = vars({ BrandCount: opts.brand === undefined ? 6 : opts.brand, BrandCapstone: opts.cap === undefined ? "soul_rush" : opts.cap });
      const pv = vars({ IsDead: false, IsRolling: false, IsAttacking: false, SoulShards: 0, SoulShardsNeed: 3, SoulDodgeTouch: 0, SoulRushRange: 450, SoulRushGap: 90, SoulRushMult: 4, RushStrike: 0, RushSrcX: 0,
        BossX: opts.bossX === undefined ? 600 : opts.bossX, BossVulnerable: 1, MaxHealth: 100, Health: 80, WraithCost: 0.05, SacrificedOwed: 5 });
      let flip = false;
      const player = obj("Player", { extra: { getVariables: () => pv, x: 300, getCenterYInScene() { return 400; }, flipX(v) { flip = v; }, setColor() {} } });
      const scene = { getName: () => opts.scene || "Samurai_Fight", getElapsedTime: FRAME, getObjects: n => n === "Player" ? [player] : [], getGame: () => ({ getVariables: () => G }),
        createObject: n => obj(n, { extra: { flipX() {}, setWidth() {}, setHeight() {}, deleteFromScene() {} } }), __powersStolen: !!opts.stolen, __dodge: { active: "" } };
      const fn = new Function("runtimeScene", code);
      fn(scene);
      const dodge = (kind, touches) => {
        pv.get("IsRolling").setBoolean(true); scene.__dodge.active = kind; fn(scene);
        for (let i = 0; i < touches; i++) { pv.get("SoulDodgeTouch").setNumber(1); fn(scene); }
        pv.get("IsRolling").setBoolean(false); scene.__dodge.active = ""; fn(scene);
      };
      const swing = () => { pv.get("IsAttacking").setBoolean(true); fn(scene); const s = pv.get("RushStrike").getAsNumber(); pv.get("RushStrike").setNumber(0); pv.get("IsAttacking").setBoolean(false); fn(scene); return s; };
      return { pv, player, dodge, swing, flip: () => flip };
    };
    let r = run({});
    r.dodge("roll", 0);
    if (r.pv.get("SoulShards").getAsNumber() !== 0) bad.push("a dodge through nothing gives no shard");
    r.dodge("roll", 3);
    if (r.pv.get("SoulShards").getAsNumber() !== 1) bad.push("one dodge gives one shard however long it touches, got " + r.pv.get("SoulShards").getAsNumber());
    r.dodge("wraith_dash", 1);
    if (r.pv.get("Health").getAsNumber() !== 85 || r.pv.get("SacrificedOwed").getAsNumber() !== 0) bad.push("a perfect Wraith dash should give its 5 HP back and owe nothing, health " + r.pv.get("Health").getAsNumber() + ", owed " + r.pv.get("SacrificedOwed").getAsNumber());
    r.dodge("flash_step", 1);
    if (r.pv.get("Health").getAsNumber() !== 85) bad.push("only the Wraith dash gets HP back");
    r.dodge("roll", 1);
    if (r.pv.get("SoulShards").getAsNumber() !== 3) bad.push("shards stop at 3, got " + r.pv.get("SoulShards").getAsNumber());
    const x0 = r.player.x;
    if (r.swing() !== 1) bad.push("with 3 shards a swing near the boss should be a rush strike");
    if (r.pv.get("SoulShards").getAsNumber() !== 0) bad.push("the rush spends the shards");
    if (Math.abs(r.player.x - (x0 + (600 + 90 - x0))) > 1) bad.push("the rush should put him 90 px past the boss, at " + r.player.x);
    if (!r.flip()) bad.push("past the boss on his right, the player should face left (flipped) toward him");
    if (r.swing() !== 0) bad.push("without shards a swing is a swing");
    r = run({ bossX: 2000 });
    for (let i = 0; i < 3; i++) r.dodge("roll", 1);
    if (r.swing() !== 0 || r.pv.get("SoulShards").getAsNumber() !== 3) bad.push("out of range the swing is plain and the shards are kept");
    for (const [why, opts] of [["with Reap", { cap: "reap" }], ["below 6 slain", { brand: 5 }], ["in the tutorial", { scene: "Tutorial_Level" }], ["once the Shade steals the powers", { stolen: true }]]) {
      const q = run(opts); for (let i = 0; i < 3; i++) q.dodge("roll", 1);
      if (q.pv.get("SoulShards").getAsNumber() !== 0 || q.swing() !== 0) bad.push("no Soul Rush " + why);
    }
    const { sheets, project } = load(), cs = sheets.find(x => x.name === "Combat_Shared"), pm = sheets.find(x => x.name === "Player_Movement");
    let touch = null, strike = null;
    walk(cs.events, e => { const A = JSON.stringify(e.actions || []), C = JSON.stringify(e.conditions || []); if (A.includes('"SoulDodgeTouch","=","1"')) touch = C; if (C.includes("RushStrike") && A.includes("SoulRushMult")) strike = A; });
    if (!touch || !touch.includes("EnemyHitbox") || !touch.includes('"Iframe","True"') || !touch.includes('"HasHit","False"')) bad.push("the touch event should be a live EnemyHitbox on the player while Iframe is on");
    if (!touch || !touch.includes('RollTimer') || !touch.includes('"<=","Player.Variable(DeflectWindow) * Player.Variable(PerfectFractionNow)"')) bad.push("the perfect dodge should be timed like the perfect deflect: RollTimer within DeflectWindow times PerfectFractionNow");
    if (!strike || strike.includes("Posture")) bad.push("the rush strike should take health only");
    let deflect = null; for (let i = 0; i < pm.events.length - 1; i++) if (String(pm.events[i].comment || "").startsWith("Deflect: raise the sword")) deflect = pm.events[i + 1];
    if (!deflect || !JSON.stringify(deflect.conditions).includes('"SoulShards","=","0"')) bad.push("the deflect should wait for 0 shards");
    if (!(project.variables || []).some(v => v.name === "BrandCapstone" && v.type === "string")) bad.push("the global string BrandCapstone is not declared");
    if (!/BrandCapstone"\)\.setString\(brand >= 6/.test(script("HUB_Area", "Hub gates"))) bad.push("the hub gates script should write BrandCapstone (only at 6 slain)");
    return bad;
  }],

  ["The hub keeps the whole save (2026-12-08): loading the progress keeps every saved key (the capstones, shadeDefeated, metalCoatUsed), not only the gates and the loadout, since the hub saves that object back whole", () => {
    const hub = script("HUB_Area", "Hub gates"), bad = [];
    if (!/st\.progress = Object\.assign\(\{\}, p \|\| \{\}/.test(hub)) bad.push("the hub should load the progress with Object.assign({}, p || {}, ...), keeping the keys it does not know");
    return bad;
  }],
["Last breath (brand tier V, 2026-12-08): from 5 slain, once a fight, the trigger leaves the player a shadow held at 1 HP; 3 hits of his own blade (or a deathblow) bring the soul back at LastBreathHeal of max HP with no life lost; the time (5 s) stops while the boss cannot be hit and, run out, takes his HP to 0; the failure event adds one extra curse stack before the life loss and keeps Metal coat out; the trigger comes after Metal coat; off below 5 slain, in the tutorial and once the Shade steals the powers", () => {
    const code = script("Combat_Shared", "Last breath (the Brand tree"), bad = [];
    const run = (opts) => {
      const G = vars({ BrandCount: opts.brand === undefined ? 5 : opts.brand });
      const pv = vars({ IsDead: false, Health: 50, MaxHealth: 100, HasHitThisSwing: false, IsDeathblow: false, BossVulnerable: 1, LastBreathReady: 0, LastBreathFire: 0, LastBreathOn: 0, LastBreathHits: 3, LastBreathTime: 5, LastBreathHeal: 0.3 });
      const player = obj("Player", { extra: { getVariables: () => pv, getCenterYInScene() { return 400; }, setColor() {} } });
      const scene = { getName: () => opts.scene || "Samurai_Fight", getElapsedTime: FRAME, getObjects: n => n === "Player" ? [player] : [], getGame: () => ({ getVariables: () => G }), __powersStolen: !!opts.stolen };
      const fn = new Function("runtimeScene", code);
      fn(scene);
      const frames = n => { for (let i = 0; i < n; i++) fn(scene); };
      const fire = () => { pv.get("Health").setNumber(1); pv.get("LastBreathFire").setNumber(1); fn(scene); };
      const hit = () => { pv.get("HasHitThisSwing").setBoolean(true); fn(scene); pv.get("HasHitThisSwing").setBoolean(false); fn(scene); };
      return { pv, fn, frames, fire, hit, n: k => pv.get(k).getAsNumber() };
    };
    let r = run({});
    if (r.n("LastBreathReady") !== 1) bad.push("ready at 5 slain");
    r.fire();
    if (r.n("LastBreathOn") !== 1 || r.n("LastBreathReady") !== 0) bad.push("the trigger should start the shadow and spend the use");
    r.pv.get("Health").setNumber(20); r.frames(1);
    if (r.n("Health") !== 1) bad.push("the shadow is held at 1 HP, got " + r.n("Health"));
    r.hit(); r.hit();
    if (r.n("LastBreathOn") !== 1) bad.push("2 hits are not enough");
    r.hit();
    if (r.n("LastBreathOn") !== 0 || r.n("Health") !== 30) bad.push("3 hits bring the soul back at 30% of max HP, on " + r.n("LastBreathOn") + ", health " + r.n("Health"));
    r.frames(10);
    if (r.n("LastBreathReady") !== 0) bad.push("once a fight");
    r = run({}); r.fire();
    r.pv.get("IsDeathblow").setBoolean(true); r.frames(1);
    if (r.n("LastBreathOn") !== 0) bad.push("a deathblow brings the soul back");
    r = run({}); r.fire();
    r.pv.get("BossVulnerable").setNumber(0); r.frames(600);
    if (r.n("Health") !== 1 || r.n("LastBreathOn") !== 1) bad.push("the time stops while the boss cannot be hit");
    r.pv.get("BossVulnerable").setNumber(1); r.frames(280);
    if (r.n("Health") !== 1) bad.push("4.7 s in, the soul is still out");
    r.frames(30);
    if (r.n("Health") !== 0) bad.push("out of time, his HP should go to 0 (the failure and life loss events do the rest), got " + r.n("Health"));
    for (const [why, opts] of [["below 5 slain", { brand: 4 }], ["in the tutorial", { scene: "Tutorial_Level" }], ["once the Shade steals the powers", { stolen: true }]]) {
      if (run(opts).n("LastBreathReady") !== 0) bad.push("no Last breath " + why);
    }
    const cs = load().sheets.find(x => x.name === "Combat_Shared").events, at = p => cs.findIndex(e => String(e.comment || "").startsWith(p));
    const fail = at("Last breath, the soul fails"), tear = at("Last breath, the soul tears out"), coat = at("Metal coat: the Bladekeeper"), grab = at("Metal coat, in a grab"), life = at("Player loses a life");
    if (!(fail >= 0 && fail < coat)) bad.push("the failure event should come before Metal coat");
    if (!(tear > coat && tear > grab && tear < life)) bad.push("the trigger should come after Metal coat and before Player loses a life");
    const fa = JSON.stringify(cs[fail + 1].actions);
    if (!fa.includes('"CurseStacks","+","1"') || !fa.includes('"MetalCoatReady","=","0"')) bad.push("the failure should add one curse stack and keep Metal coat out");
    const ta = JSON.stringify(cs[tear + 1].actions);
    if (!ta.includes('"Health","=","1"') || !ta.includes('"RespawnIframe","True"') || !ta.includes('"LastBreathFire","=","1"')) bad.push("the trigger should leave him at 1 HP with the respawn invulnerability and fire the script");
    return bad;
  }],
];
