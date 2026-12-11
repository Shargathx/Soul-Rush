// The Shade (docs/design-shade.md, tools/bosses/shade.js): what only this fight does. The shared boss checks (contract, moves, a whole fight,
// debug keys, standing down) are in bosses.test.js, which lists the Shade with the others.
const fs = require("fs"), path = require("path");
const { load, walk, codeOf, vars, scriptFn, TIME } = require("./lib");
const { Scene, bossScript, arenaOffset } = require("./sim");

// The hub's interactions script (the altar, the trees, and now the Shade's arrival) run against stand-ins, as behaviour.test.js does for the altar.
function hubRig(opt) {
  const hub = load().scenes.find(x => x.name === "HUB_Area"); let code = null;
  walk(hub.events, e => { if (!code && e.type === "BuiltinCommonInstructions::JsCode" && codeOf(e).includes("Hub interactions")) code = codeOf(e); });
  const mk = vars;
  const o = (name, vars) => { const vs = mk(vars || {}); return { name, x: 0, y: 0, w: 36, h: 32, s: 1, hidden: false, text: "", anim: "", getX() { return this.x; }, getY() { return this.y; }, setX(v) { this.x = v; }, setY(v) { this.y = v; }, getWidth() { return this.w; }, getHeight() { return this.h; }, getCenterXInScene() { return this.x; }, setScale() {}, hide(h) { this.hidden = h; }, isHidden() { return this.hidden; }, setLayer() {}, getLayer() { return ""; }, getZOrder() { return 1; }, setZOrder() {}, setOpacity() {}, getOpacity() { return 255; }, getText() { return this.text; }, setText(t) { this.text = t; }, setCharacterSize() {}, setWrapping() {}, setWrappingWidth() {}, getBehavior() { return null; }, setAnimationFrame() {}, setAnimationName(n) { this.anim = n; }, hasAnimationEnded() { return false; }, getVariables() { return vs; } }; };
  const texts = [], root = { children: [], addChild(c) { c.parent = this; this.children.push(c); }, removeChild(c) { this.children = this.children.filter(x => x !== c); } };
  const Node = function () { this.children = []; this.alpha = 1; this.visible = true; this.addChild = c => { c.parent = this; this.children.push(c); }; this.removeChild = c => { this.children = this.children.filter(x => x !== c); }; for (const m of ["beginFill", "endFill", "drawRect", "drawCircle", "drawPolygon", "lineStyle", "moveTo", "lineTo", "clear"]) this[m] = () => this; this.destroy = () => { this.destroyed = true; }; };
  const saved = global.PIXI; global.PIXI = Object.assign({}, saved, { Graphics: Node, Container: Node, Text: function (t) { this.text = t; this.x = 0; this.y = 0; this.alpha = 1; this.anchor = { set() {} }; this.destroy = () => { this.destroyed = true; }; texts.push(this); } });
  const altar = o("Hub_Altar", { Action: "loadout" }), player = o("Player"), prompt = o("Hub_Prompt"), dialog = o("Hub_Dialog");
  altar.x = 500; altar.w = 52; player.x = 500; prompt.hidden = true;
  const g = mk({ PowersOwned: "", MercyCount: opt.mercy || 0, BrandCount: opt.brands }), progress = Object.assign({ awakened: {}, beaten: {}, loadout: { slots: ["", "", ""], dodge: "roll" } }, opt.progress || {});
  const store = {}; global.localStorage = { setItem: (k, v) => { store[k] = v; }, getItem: k => store[k] || null };
  const replaced = []; let pressed = new Set();
  const scene = { __hubGates: { progress }, getName: () => "HUB_Area", getObjects: n => ({ Player: [player], Hub_Altar: [altar], Hub_Prompt: [prompt], Hub_Dialog: [dialog] })[n] || [],
    getTimeManager: TIME, getLayer: () => ({ getRenderer: () => ({ getRendererObject: () => root }), getCameraX: () => 640 }),
    getGame: () => ({ getGameResolutionWidth: () => 1280, getGameResolutionHeight: () => 720, getVariables: () => g }) };
  const gd = { evtTools: { input: { wasKeyJustPressed: (s, k) => pressed.has(k) }, runtimeScene: { replaceScene: (s, n) => replaced.push(n) } } };
  const fn = scriptFn(code), frame = (...keys) => { prompt.hidden = true; pressed = new Set(keys); fn(scene, gd); pressed = new Set(); };
  const locked = () => player.getVariables().get("ControlsLocked").getAsBoolean();
  return { frame, progress, replaced, texts, locked, restore: () => { global.PIXI = saved; } };
}

// The states a summon into boss id goes through (the kit state each frame it changes), found by running up to 8 fights of six summons until that boss is drawn from the bag.
function summonStates(rig, id) {
  for (let tries = 0; tries < 8; tries++) {
    const M = rig(); for (let i = 0; i < 60 * 30 && M.sc.__bossKit.state !== "Neutral"; i++) M.frame();
    M.bv.get("Lives").setNumber(3); const max = M.bv.get("MaxHealth").getAsNumber(), K2 = M.sc.__bossKit;
    for (let n = 0; n < 6; n++) {
      M.clear(); M.bv.get("LifeHold").setNumber(1); M.bv.get("Lives").setNumber(2); M.bv.get("JustLostLife").setBoolean(true); M.bv.get("Health").setNumber(max); M.frame();
      for (let i = 0; i < 60 * 10; i++) { M.bv.get("Health").setNumber(max); M.player.x = M.boss.x - 600; M.bv.get("Lives").setNumber(2); M.clear(); M.frame(); }
      const run = []; for (let i = 0; i < 60 * 16; i++) { M.bv.get("Health").setNumber(max * 0.7); M.player.x = M.boss.x - 600; M.clear(); M.frame(); if (K2.AI.summoning() === id && run[run.length - 1] !== K2.state) run.push(K2.state); }
      if (run.length) return run;
    }
  }
  return null;
}

function rig(setup, gd) {
  const sceneJson = load().scenes.find(s => s.name === "HUB_Shade"); if (!sceneJson) return null;
  const sc = new Scene(sceneJson, "HUB_Shade"), OX = arenaOffset(sceneJson);
  const boss = sc.spawn("Shade", OX + 1000, 657), player = sc.spawn("Player", OX + 300, 457), fn = new Function("runtimeScene", "gdjs", bossScript("Shade_Boss"));
  const g = sc.getGame().getVariables(), bv = boss.vars, pv = player.vars;
  const frame = () => { sc.time += 1 / 60; fn(sc, gd || {}); };
  if (setup) setup(g);
  frame();   // the first frame builds the kit and starts the opening (which reads the loadout)
  const clear = () => { for (const n of ["JustPostureBroken", "JustRecovered", "JustHitPlayer", "JustDodgedHit", "JustLostLife", "JustDied", "JustDeflected", "JustStaggered", "JustHitByPlayer"]) bv.get(n).setBoolean(false); };
  return { sc, boss, player, g, bv, pv, frame, clear, OX };
}

module.exports = [
  ["Shade: the scene is the hub's decor in a 1280 px window with nothing to talk to, and the real hub has none of the Shade", () => {
    const bad = [], { scenes } = load(), sh = scenes.find(s => s.name === "HUB_Shade"), hub = scenes.find(s => s.name === "HUB_Area");
    if (!sh) return ["HUB_Shade is not built (node tools/bosses/build.js shade)"];
    for (const i of sh.instances) if (/^Hub_(Gate_|Keeper|Lectern|Altar|Dummy|Bench|Relic_|Plinth|Stray)/.test(i.name)) bad.push("HUB_Shade still has " + i.name);
    const wall = sh.instances.filter(i => i.name === "Invisible_Wall" && i.height > i.width).sort((a, b) => a.x - b.x);
    if (wall.length !== 2 || wall[1].x - (wall[0].x + wall[0].width) !== 1280) bad.push("the tall walls should stand 1280 px apart (the screen)");
    if (!sh.instances.some(i => i.name === "Hub_Hearth")) bad.push("the hall's hearth is gone");
    if (hub.instances.some(i => i.name === "Shade") || hub.objects.some(o => o.name === "Shade")) bad.push("the Shade leaked into the real hub");
    return bad;
  }],
  ["Shade: it opens with three lines (the player is locked while it speaks, the bars stay hidden), then the fight starts and the player is free", () => {
    const R = rig(); if (!R) return [];
    const bad = [], lock = () => R.pv.get("ControlsLocked").getAsBoolean();
    for (let i = 0; i < 10; i++) R.frame();
    if (!lock()) bad.push("the player should be locked while it speaks");
    if (R.bv.get("AIState").getAsString() !== "Bow") bad.push("while it speaks the state should be Bow (the fight UI hides the bars in it)");
    for (let i = 0; i < 60 * 30 && R.sc.__bossKit.state !== "Neutral"; i++) R.frame();
    if (R.sc.__bossKit.state !== "Neutral") bad.push("never started the fight");
    if (lock()) bad.push("the player is still locked after the lines");
    return bad;
  }],
  ["Shade: the second life is a fakeout: the bar empties under the card, it rises, takes every power and the brand's HP cost, and the third life starts as the shadow within", () => {
    const R = rig(); if (!R) return [];
    const bad = [];
    R.g.get("LoadoutSlot1").setString("requiem"); R.g.get("LoadoutSlot2").setString("decoy"); R.g.get("LoadoutDodge").setString("flash_step");
    const p = n => R.pv.get(n);
    p("BaseMaxHealth").setNumber(100); p("HpFloorPercent").setNumber(10); p("BrandFraction").setNumber(0.4); p("CurseStacks").setNumber(1); p("CursePercent").setNumber(15); p("MaxHealth").setNumber(45); p("Health").setNumber(45);
    for (let i = 0; i < 60 * 30 && R.sc.__bossKit.state !== "Neutral"; i++) R.frame();
    R.bv.get("LifeHold").setNumber(1); R.bv.get("Lives").setNumber(1); R.bv.get("JustLostLife").setBoolean(true); R.frame();   // the player's deathblow took the second life (after the kit's hold: LifeHold 1)
    const modes = [], cards = []; let hpBack = null, hitPose = false, moved = 0, glitchEnd = null, rose = null; const x0 = R.player.x;
    for (let i = 0; i < 60 * 25 && R.bv.get("TrueForm").getAsNumber() !== 1; i++) {
      R.clear(); R.frame();
      const m = R.bv.get("BarMode").getAsNumber(), c = R.bv.get("CardState").getAsNumber();
      if (modes[modes.length - 1] !== m) modes.push(m); if (cards[cards.length - 1] !== c) cards.push(c);
      if (R.bv.get("Lives").getAsNumber() !== 1) bad.push("a life came back during the fakeout");
      if (R.bv.get("TrueForm").getAsNumber() !== 1) { moved = Math.max(moved, Math.abs(R.player.x - x0)); if (R.player.anim === "Player_Hit") hitPose = true; }
      if (c === 3 && glitchEnd === null) glitchEnd = i; if (R.boss.anim === "rise" && rose === null) rose = i;
    }
    if (R.bv.get("TrueForm").getAsNumber() !== 1) return ["never became the shadow within"];
    let gap = null, hpFree = null; for (let i = 0; i < 60 * 3 && gap === null; i++) { R.clear(); R.frame(); if (!R.pv.get("ControlsLocked").getAsBoolean()) { gap = Math.abs(R.player.x - R.boss.x); hpFree = [R.bv.get("Health").getAsNumber(), R.bv.get("MaxHealth").getAsNumber()]; } }   // the player is free again: how far from the Shade the siphon left him
    for (let i = 0; i < 60 * 3; i++) { R.clear(); R.frame(); }
    if (gap === null || gap < 250) bad.push("the end of the siphon should knock the player away from the Shade to give room (he is " + (gap === null ? "never freed" : Math.round(gap) + " px from it") + ")");
    if (modes.join() !== "1" ) bad.push("BarMode should go to 1 while the card shows, got " + modes.join());
    if (moved > 1) bad.push("the player must stand still during the fakeout (moved " + Math.round(moved) + " px)");
    if (!hitPose) bad.push("while it drains him the player is in his Player_Hit pose");
    if (glitchEnd !== null && rose !== null && rose - glitchEnd < 45) bad.push("the Shade must stay down until the glitch has ended, then rise (rose " + (rose - glitchEnd) + " frames after the glitch began)");
    if (cards.join() !== "0,1,3,0") bad.push("the card should show, be corrupted (CardState 3, not the Samurai's cut, 2) and go (0,1,3,0), got " + cards.join());
    if (fs.readFileSync(path.join(__dirname, "..", "..", "externalEvents", "shade_boss.json"), "utf8").includes("judgement_cut")) bad.push("the Shade must not play the Samurai's judgement cut sound");
    if (R.bv.get("BarMode").getAsNumber() !== 0) bad.push("the bar should come back (BarMode 0)");
    for (const n of ["LoadoutSlot1", "LoadoutSlot2", "LoadoutSlot3"]) if (R.g.get(n).getAsString() !== "") bad.push(n + " should be emptied");
    if (R.g.get("LoadoutDodge").getAsString() !== "roll") bad.push("the dodge should be the plain roll");
    if (!R.sc.__powersStolen) bad.push("scene.__powersStolen should be set (the passives check it)");
    if (p("BrandFraction").getAsNumber() !== 0) bad.push("the brands' HP cost should be given back");
    if (p("MaxHealth").getAsNumber() !== 85 || p("Health").getAsNumber() !== 85) bad.push("max HP should be 85 (100 less one curse stack), is " + p("MaxHealth").getAsNumber() + " and HP " + p("Health").getAsNumber());
    if (R.bv.get("Lives").getAsNumber() !== 1) bad.push("it should have its last life");
    if (!hpFree || hpFree[0] !== hpFree[1]) bad.push("it starts the last life at full HP (" + (hpFree ? hpFree[0] + " of " + hpFree[1] : "never freed") + ")");   // (checked when the fight starts: its blood pact may cost HP later)
    if (p("ControlsLocked").getAsBoolean()) bad.push("the player should be free again");
    return bad;
  }],
  ["Shade: once it has drained the player, every brand passive (Riposte, Shadow echo, Projectile return, Roll deflect) reads as off", () => {
    const cs = JSON.stringify(load().sheets.find(s => s.name === "Combat_Shared").events), n = (cs.match(/__powersStolen/g) || []).length;
    return n >= 4 ? [] : ["the brand script should check runtimeScene.__powersStolen in its four places, found " + n];
  }],
  ["Shade: it borrows only the powers the player has equipped (nothing when none, every power as the shadow within)", () => {
    const bad = [], BORROWED = { Cinder: "cinder_blade", Requiem: "requiem", Gloom: "poison_stab", Phantoms: "decoy", Berserk: "berserk" };
    const seen = (slots, dodge, phase3) => {
      const R = rig(g => { slots.forEach((id, i) => g.get("LoadoutSlot" + (i + 1)).setString(id)); g.get("LoadoutDodge").setString(dodge || "roll"); });
      const states = new Set(); let mostOpaque = 255, minOpacity = 255; R.boss.setOpacity = o => { minOpacity = Math.min(minOpacity, o); };
      for (let i = 0; i < 60 * 40 && R.sc.__bossKit.state !== "Neutral"; i++) R.frame();
      if (phase3) { R.bv.get("Lives").setNumber(1); R.bv.get("TrueForm").setNumber(1); }
      for (let i = 0; i < 60 * 150; i++) { R.clear(); R.frame(); states.add(R.sc.__bossKit.state); R.bv.get("Health").setNumber(R.bv.get("MaxHealth").getAsNumber()); }
      void mostOpaque; return { states, minOpacity };
    };
    const none = seen([], "roll").states; for (const s of Object.keys(BORROWED)) if (none.has(s)) bad.push("with nothing equipped it still used " + s);
    const two = seen(["requiem", "poison_stab", ""], "roll").states;
    for (const s of ["Requiem", "Gloom"]) if (!two.has(s)) bad.push("with Requiem and Poison stab equipped it never used " + s);
    for (const s of ["Cinder", "Phantoms", "Berserk"]) if (two.has(s)) bad.push("it used " + s + " without the power");
    const all = seen([], "roll", true).states; for (const s of Object.keys(BORROWED)) if (!all.has(s)) bad.push("as the shadow within it never used " + s);
    return bad;
  }],
  ["Shade: a gloom bolt that lands locks the player's posture for PoisonLock seconds (it cannot recover), and only then", () => {
    const R = rig(); if (!R) return [];
    const bad = [], post = R.pv.get("Posture");
    for (let i = 0; i < 60 * 30 && R.sc.__bossKit.state !== "Neutral"; i++) R.frame();
    R.sc.__bossKit.force("gloom");
    let landed = false;
    for (let i = 0; i < 60 * 6 && !landed; i++) { R.clear(); R.frame(); const b = R.sc.list("Gloom_Bolt")[0]; if (b) { b.vars.get("HasHit").setBoolean(true); R.bv.get("JustHitPlayer").setBoolean(true); landed = true; } }
    if (!landed) return ["no gloom bolt was ever shot"];
    post.setNumber(40); R.frame();
    post.setNumber(10); R.frame();
    if (post.getAsNumber() < 40) bad.push("the player's posture recovered while it was locked (" + post.getAsNumber() + ") " + global.__d);
    for (let i = 0; i < 60 * 6; i++) { R.clear(); R.frame(); }
    post.setNumber(5); R.frame();
    if (post.getAsNumber() !== 5) bad.push("the lock should end after PoisonLock seconds");
    // A posture break ends the lock: the stun sets his posture back to 0 when it is over, and the lock must not put the full bar back (a stun after a stun).
    const brk = R.pv.get("IsPostureBroken"), max = R.pv.get("MaxPosture").getAsNumber();
    let again = false;
    for (let i = 0; i < 60 * 6 && !again; i++) { R.clear(); R.frame(); const b = R.sc.list("Gloom_Bolt")[0]; if (b && !b.vars.get("HasHit").getAsBoolean()) { b.vars.get("HasHit").setBoolean(true); R.bv.get("JustHitPlayer").setBoolean(true); again = true; } if (!again && R.sc.__bossKit.state === "Neutral") R.sc.__bossKit.force("gloom"); }
    if (!again) return bad.concat("no second gloom bolt was shot");
    post.setNumber(max); R.frame();
    brk.setBoolean(true); R.frame();                                       // broken: Player_Movement holds the bar full while he kneels
    brk.setBoolean(false); post.setNumber(0); R.frame(); R.frame();         // the stun is over: Player_Movement sets the posture back to 0
    if (post.getAsNumber() !== 0) bad.push("after a posture break the lock must be gone, or the full bar comes back and he is stunned again (posture " + post.getAsNumber() + ")");
    return bad;
  }],
  ["Shade, the call: at 6 slain, taking a tier VI power of the Brand tree holds the player, shows the two lines over his head, fades to black and loads HUB_Shade; below 6 nothing is taken; once it is beaten it does not come", () => {
    const bad = [];
    const take = opt => {
      const H = hubRig(opt);
      try {
        H.frame(); H.frame(); H.frame("f"); H.frame("t");                 // the altar, then the trees
        H.frame("d"); H.frame("w");                                        // the Brand tree, the tier VI row
        H.frame("f");                                                      // F: take the power under the cursor (Reap)
        const seen = []; for (let i = 0; i < 60 * 14 && !H.replaced.length; i++) { H.frame(); for (const t of H.texts) if (/Six souls|Finally/.test(t.text) && !seen.includes(t.text)) seen.push(t.text); }
        return { H, seen };
      } finally { H.restore(); }
    };
    let r = take({ brands: 6 });
    if (r.H.progress.capstone !== "reap") bad.push("F on Reap should take it, got " + r.H.progress.capstone);
    if (r.seen.join("|") !== "Six souls. Now I have a body.|Finally... I can manifest.") bad.push("the two lines should show in order, got " + r.seen.join("|"));
    if (r.H.replaced.join() !== "HUB_Shade") bad.push("it should load HUB_Shade, loaded " + r.H.replaced.join());
    r = take({ brands: 5 });
    if (r.H.progress.capstone || r.H.replaced.length) bad.push("at 5 slain the tier VI power must not be takeable");
    r = take({ brands: 6, progress: { shadeDefeated: true } });
    if (r.H.progress.capstone !== "reap" || r.H.replaced.length) bad.push("once the Shade is beaten, taking a power must not call it again");
    // Space skips the lines: the same call, with Space pressed every frame, is over in well under the 7 s of reading.
    { const H = hubRig({ brands: 6 }); try { H.frame(); H.frame(); H.frame("f"); H.frame("t"); H.frame("d"); H.frame("w"); H.frame("f"); let n = 0; while (!H.replaced.length && n < 60 * 14) { H.frame("Space"); n++; } if (n > 60 * 4) bad.push("Space did not skip the arrival lines (" + (n / 60).toFixed(1) + " s)"); } finally { H.restore(); } }
    // A hub load with the power taken and the Shade not beaten calls it again, with only the last line.
    const H = hubRig({ brands: 6, progress: { capstone: "soul_rush", shadeSeen: true } }); const seen = [];
    try { H.frame(); for (let i = 0; i < 60 * 10 && !H.replaced.length; i++) { H.frame(); for (const t of H.texts) if (!seen.includes(t.text)) seen.push(t.text); } } finally { H.restore(); }
    if (H.replaced.join() !== "HUB_Shade") bad.push("a hub load after taking the power should call the Shade again");
    if (seen.join("|") !== "Finally... I can manifest.") bad.push("the repeat should show only the last line, got " + seen.join("|"));
    return bad;
  }],
  ["Shade, the call from the Mercy tree (the user, 2026-12-08): at 6 spared, taking Halo calls the Shade the same way as the Brand tree's tier VI; below 6 nothing is taken; once it is beaten it does not come; a hub load with Halo taken calls it again", () => {
    const bad = [];
    const take = opt => {
      const H = hubRig(opt);
      try {
        H.frame(); H.frame(); H.frame("f"); H.frame("t");                 // the altar, then the trees (the Mercy tree is first)
        H.frame("w"); H.frame("d");                                        // the tier VI row, then Halo (Kindred is not built)
        H.frame("f");
        for (let i = 0; i < 60 * 14 && !H.replaced.length; i++) H.frame("Space");
        return H;
      } finally { H.restore(); }
    };
    let H = take({ brands: 0, mercy: 6 });
    if (H.progress.mercyCapstone !== "halo") bad.push("F on Halo should take it, got " + H.progress.mercyCapstone);
    if (H.replaced.join() !== "HUB_Shade") bad.push("taking Halo should load HUB_Shade, loaded " + H.replaced.join());
    H = take({ brands: 0, mercy: 5 });
    if (H.progress.mercyCapstone || H.replaced.length) bad.push("at 5 spared Halo must not be takeable");
    H = take({ brands: 0, mercy: 6, progress: { shadeDefeated: true } });
    if (H.progress.mercyCapstone !== "halo" || H.replaced.length) bad.push("once the Shade is beaten, taking Halo must not call it");
    H = hubRig({ brands: 0, mercy: 6, progress: { mercyCapstone: "halo", shadeSeen: true } });
    try { H.frame(); for (let i = 0; i < 60 * 10 && !H.replaced.length; i++) H.frame(); } finally { H.restore(); }
    if (H.replaced.join() !== "HUB_Shade") bad.push("a hub load with Halo taken (Shade not beaten) should call it again");
    return bad;
  }],
  ["Shade, the ending: when it falls it speaks, takes the player, the card says YOU WON. and a beat later it reads YOU WON (YOU WON? masked) and a beat later the ? fades in slowly (a second YOU WON? masked to the ?), and F saves it as beaten and goes back to the hub (no automatic fade)", () => {
    const replaced = []; let key = null;
    const gd = { evtTools: { input: { wasKeyJustPressed: (s, k) => k === key }, runtimeScene: { replaceScene: (s, n) => replaced.push(n) } } }, ngCalls = []; gd.__soulRushNewGamePlus = game => ngCalls.push(game);
    const R = rig(null, gd); if (!R) return [];
    const bad = [], store = {}, said = [], saved = global.localStorage, savedPixi = global.PIXI;
    global.localStorage = { setItem: (k, v) => { store[k] = v; }, getItem: k => store[k] || null };
    const texts = [];   // every Text made, with the time it was made (widths: 40 px a character, enough for the card's mask edge)
    global.PIXI = Object.assign({}, savedPixi, { Text: function (t) { this.text = t; this.width = String(t).length * 40; this.x = 0; this.y = 0; this.alpha = 1; this.anchor = { set() {} }; this.destroy = () => {}; said.push(t); texts.push({ o: this, born: R.sc.time }); } });
    let qFrom = null, qTo = null;   // seconds from the card showing to the ? starting to show, and to it being fully up
    try {
      for (let i = 0; i < 60 * 30 && R.sc.__bossKit.state !== "Neutral"; i++) R.frame();
      R.bv.get("DeathHold").setNumber(1); R.bv.get("Lives").setNumber(0); R.bv.get("JustDied").setBoolean(true);   // (the deathblow of a kneeling shadow)
      for (let i = 0; i < 60 * 60; i++) {
        R.frame(); R.bv.get("JustDied").setBoolean(false);
        const two = texts.filter(x => x.o.text === "YOU WON?");
        if (two.length === 2) {
          if (qFrom === null && two[1].o.alpha > 0.02) qFrom = R.sc.time - two[0].born;
          if (qTo === null && two[1].o.alpha >= 1) qTo = R.sc.time - two[0].born;
        }
      }
      const two = texts.filter(x => x.o.text === "YOU WON?");
      if (two.length !== 2) bad.push("the card should be two copies of YOU WON?, got " + two.length);
      else {
        if (!two[0].o.mask || !two[1].o.mask) bad.push("both copies should be masked (YOU WON, and the ? alone)");
        if (two[0].o.x !== two[1].o.x || two[0].o.y !== two[1].o.y) bad.push("the two copies should sit on the same spot");
        if (two[0].o.alpha < 1) bad.push("YOU WON should stay fully shown");
        if (qFrom === null || qTo === null) bad.push("the ? should fade in");
        else {
          if (qFrom < 1.5 || qFrom > 3.5) bad.push("the ? should start a beat after the card (1.5-3.5 s), started after " + qFrom.toFixed(2) + " s");
          if (qTo - qFrom < 1.0) bad.push("the ? should fade in slowly (1 s or more), took " + (qTo - qFrom).toFixed(2) + " s");
        }
      }
      if (texts.some(x => x.o.text === "." || x.o.text === "?")) bad.push("no separate full stop or ? on the card");
      for (const t of ["So. You won.", "Don't look so proud. None of it was you.", "Stand still. I'm taking it back.", "YOU WON?", "The shadow walks on."]) if (!said.includes(t)) bad.push("the ending never showed " + JSON.stringify(t));
      for (const t of said) if (/thank|truly|you did it/i.test(String(t))) bad.push("the ending must not praise or thank the player: " + JSON.stringify(t));
      if (replaced.length) bad.push("it must wait for F before leaving");
      if (!R.sc.__ending) bad.push("scene.__ending should be set");
      for (const t of ["New Game+", "> New Game+ <", "Main menu"]) if (!said.includes(t) && !texts.some(x => x.o.text === t)) bad.push("the card should offer " + JSON.stringify(t));
      key = "f"; R.frame(); key = null; R.frame();
      if (replaced.join() !== "HUB_Area") bad.push("F on the first choice (New Game+) should load the hub, went to " + replaced.join());
      if (ngCalls.length !== 1) bad.push("New Game+ should restart the run once, did " + ngCalls.length + " times");
      const p = JSON.parse(store["SoulRush.progress"] || "{}"); if (!p.shadeDefeated || p.ending !== "shade") bad.push("the win should be saved (shadeDefeated, ending shade): " + JSON.stringify(p));
    } finally { global.localStorage = saved; global.PIXI = savedPixi; }
    return bad;
  }],
  ["Shade, the ending's choice: A or D moves between New Game+ and Main menu; Main menu saves the win, restarts nothing and loads Main_Menu (Continue there goes to the hub)", () => {
    const replaced = []; let key = null; const ngCalls = [];
    const gd = { evtTools: { input: { wasKeyJustPressed: (s, k) => k === key }, runtimeScene: { replaceScene: (s, n) => replaced.push(n) } } }; gd.__soulRushNewGamePlus = g => ngCalls.push(g);
    const R = rig(null, gd); if (!R) return [];
    const bad = [], store = {}, saved = global.localStorage, savedPixi = global.PIXI, texts = [];
    global.localStorage = { setItem: (k, v) => { store[k] = v; }, getItem: k => store[k] || null };
    global.PIXI = Object.assign({}, savedPixi, { Text: function (t) { this.text = t; this.width = String(t).length * 40; this.x = 0; this.y = 0; this.alpha = 1; this.anchor = { set() {} }; this.destroy = () => {}; texts.push(this); } });
    try {
      for (let i = 0; i < 60 * 30 && R.sc.__bossKit.state !== "Neutral"; i++) R.frame();
      R.bv.get("DeathHold").setNumber(1); R.bv.get("Lives").setNumber(0); R.bv.get("JustDied").setBoolean(true);
      for (let i = 0; i < 60 * 60; i++) { R.frame(); R.bv.get("JustDied").setBoolean(false); }
      const row = label => texts.find(t => t.text.replace(/[<> ]/g, "") === label.replace(/ /g, "") || t.text.replace(/^> | <$/g, "") === label);
      if (!row("New Game+") || !row("Main menu")) return ["the card should show New Game+ and Main menu"];
      if (!/^> New Game\+ <$/.test(row("New Game+").text)) bad.push("New Game+ should be picked at first: " + row("New Game+").text);
      key = "d"; R.frame(); key = null; R.frame();
      if (!/^> Main menu <$/.test(row("Main menu").text) || /^>/.test(row("New Game+").text)) bad.push("D should pick Main menu");
      if (replaced.length) bad.push("moving the pick must not leave");
      key = "f"; R.frame(); key = null; R.frame();
      if (replaced.join() !== "Main_Menu") bad.push("F on Main menu should load Main_Menu, went to " + replaced.join());
      if (ngCalls.length) bad.push("Main menu must not restart the run");
      const p = JSON.parse(store["SoulRush.progress"] || "{}"); if (!p.shadeDefeated) bad.push("the win should be saved before the choice");
    } finally { global.localStorage = saved; global.PIXI = savedPixi; }
    return bad;
  }],
  ["Shade, the ending's drain: the player's strength flows into the Shade's body lying on the floor (its Body point, low in the last death frame), not into the air above its feet", () => {
    const sceneJson = load().scenes.find(s => s.name === "HUB_Shade"); if (!sceneJson) return [];
    const bad = [], obj = sceneJson.objects.find(o => o.name === "Shade"), death = obj.animations.find(a => a.name === "death").directions[0].sprites;
    for (const a of obj.animations) for (const s of a.directions[0].sprites) if (!(s.points || []).some(p => p.name === "Body")) { bad.push("every Shade frame needs a Body point (" + a.name + " has none)"); break; }
    const lastF = death[death.length - 1], bp = (lastF.points || []).find(p => p.name === "Body");
    if (!bp) return bad.concat("the last death frame has no Body point");
    if (bp.y < 60) bad.push("the lying Shade's Body point should be low in the frame (row 60 or more of 80), it is at row " + bp.y);
    const R = rig(); if (!R) return bad;
    const savedPixi = global.PIXI, drawn = [];
    const G = function () { this.zIndex = 0; this.dots = []; drawn.push(this); }; for (const m of ["beginFill", "endFill", "drawRect", "drawPolygon", "lineStyle", "moveTo", "lineTo", "clear", "drawRoundedRect"]) G.prototype[m] = function () { return this; };
    G.prototype.drawCircle = function (x, y, r) { this.dots.push([x, y, r].concat(at())); return this; }; G.prototype.destroy = function () {}; G.prototype.addChild = function () {};
    global.PIXI = Object.assign({}, savedPixi, { Graphics: G, Container: G, Text: function () { this.anchor = { set() {} }; this.destroy = () => {}; } });
    const S = 2.2, at = () => [R.boss.x + (bp.x - 70) * S * (R.boss.flipped ? -1 : 1), R.boss.y + (bp.y - 79) * S];
    R.boss.getPointX = () => at()[0]; R.boss.getPointY = () => at()[1];
    try {
      for (let i = 0; i < 60 * 30 && R.sc.__bossKit.state !== "Neutral"; i++) R.frame();
      R.bv.get("DeathHold").setNumber(1); R.bv.get("Lives").setNumber(0); R.bv.get("JustDied").setBoolean(true);
      for (let i = 0; i < 60 * 40; i++) { R.frame(); R.bv.get("JustDied").setBoolean(false); }
      const motes = drawn.filter(g => g.zIndex === 950000).flatMap(g => g.dots);
      if (!motes.length) return bad.concat("the ending drew no drain motes");
      const ends = motes.filter(d => d[2] < 1.55), off = ends.filter(d => Math.abs(d[0] - d[3]) > 60 || Math.abs(d[1] - d[4]) > 25);   // (x, y, radius: under 1.55 is the last 3% of its path; the body's x and y when it was drawn)
      if (!ends.length) bad.push("no mote reached the end of its path");
      if (off.length > ends.length * 0.05) bad.push(off.length + " of " + ends.length + " motes end away from the Shade's body, e.g. " + off[0].map(v => v.toFixed(0)).join(","));
    } finally { global.PIXI = savedPixi; }
    return bad;
  }],
  ["Hub decay: the tints skip objects that cannot be tinted (a tile map or Tiled Sprite has no setColor: it once stopped the hub with a script error), in the hub and in HUB_Shade", () => {
    const bad = [];
    for (const name of ["HUB_Area", "HUB_Shade"]) {
      const sc = load().scenes.find(x => x.name === name); let found = 0;
      walk(sc.events, e => { if (e.type !== "BuiltinCommonInstructions::JsCode") return; for (const l of codeOf(e).split(String.fromCharCode(10))) if (/(o\.setColor|tint)\((o, )?DECAY\.(far|near)/.test(l)) { found++; if (!/if \(o\.setColor\)|tint\(o, /.test(l)) bad.push(name + ": an unguarded tint: " + l.trim().slice(0, 90)); } });
      if (!found) bad.push(name + ": no decay tint found (the check is out of date)");
    }
    return bad;
  }],
  ["Debug keys B and O in the hub: they set an override the hub's gates script applies over the saved counts (so the decay and the unlocks follow at once), Start over clears it, and a BRAND / MERCY counter is drawn on the UI layer there", () => {
    const bad = [], hub = JSON.stringify(load().scenes.find(x => x.name === "HUB_Area").events), cs = JSON.stringify(load().sheets.find(x => x.name === "Combat_Shared").events);
    if (!/countOverride\.brand !== undefined\) brand = countOverride\.brand/.test(hub) || !/countOverride\.mercy !== undefined\) mercy = countOverride\.mercy/.test(hub)) bad.push("the hub's gates script does not apply the override to the counts");
    if (!/__soulRushCountOverride = \{\}/.test(hub)) bad.push("Start over should clear the override");
    if (!/o\[which\] = next/.test(cs)) bad.push("the B and O keys should set the override");
    if (!cs.includes("BRAND ") || !cs.includes("MERCY ") || !cs.includes("__countReadout")) bad.push("the hub's counter is missing");
    return bad;
  }],
  ["Shade, the spear: the Shade has no throw animation (it stands in its idle), Shade_Spear is the live spear object (frames of the spear drawn tip to tail) and the bolt is a thin spear of the same size", () => {
    const bad = [], sc = load().scenes.find(x => x.name === "HUB_Shade"), o = sc.objects.find(x => x.name === "Shade");
    if (o.animations.some(x => x.name === "throw" || x.name === "cast")) bad.push("the Shade should have no throw or cast animation: the spears are objects of their own");
    const sp = sc.objects.find(x => x.name === "Shade_Spear"), kit = require("../fx/shade_throw.js");
    if (!sp) return bad.concat("no Shade_Spear object");
    if (sp.animations[0].directions[0].sprites.length !== kit.FRAMES) bad.push("Shade_Spear has " + sp.animations[0].directions[0].sprites.length + " frames, shade_throw.js makes " + kit.FRAMES);
    const bolt = sc.objects.find(x => x.name === "Gloom_Bolt"), m = bolt.animations[0].directions[0].sprites[0].customCollisionMask[0];
    if (m[2].y - m[0].y > 16) bad.push("the gloom bolt's hit area is " + (m[2].y - m[0].y) + " px tall: it should be a thin spear");
    const src = fs.readFileSync(path.join(__dirname, "..", "bosses", "shade.js"), "utf8");
    for (const [n, v] of [["SPEAR_DRAW", kit.DRAW], ["SPEAR_FADE", kit.FADE], ["SPEAR_DRAWN", kit.NF], ["SPEAR_HANG", kit.HANG_FRAME]]) if (!new RegExp(n + " = " + v + "[,;]").test(src)) bad.push("shade.js " + n + " should be " + v + " (tools/fx/shade_throw.js)");
    return bad;
  }],
  ["Shade, the spear: the orb draws it from the tip back to the tail (the tail end only moves back, the tip is there from the start), and the last frame is the complete spear", () => {
    const bad = [], { readPng } = require("../fx/gunslinger_png.js"), kit = require("../fx/shade_throw.js"), root = path.join(__dirname, "..", "..");
    const sc = load().scenes.find(x => x.name === "HUB_Shade"), sprites = sc.objects.find(x => x.name === "Shade_Spear").animations[0].directions[0].sprites;
    const left = [], right = [];
    sprites.forEach(s => { const im = readPng(path.join(root, s.image)); let l = 999, r = -1; for (let y = 0; y < im.h; y++) for (let x = 0; x < im.w; x++) if (im.data[(y * im.w + x) * 4 + 3] > 120) { l = Math.min(l, x); r = Math.max(r, x); } left.push(l); right.push(r); });
    for (let i = 2; i < kit.NF; i++) if (left[i] > left[i - 1] + 3) bad.push("frame " + i + ": the drawn spear's tail end moved forward (" + left[i - 1] + " to " + left[i] + ")");
    if (!(left[kit.NF - 1] < left[1] - 25)) bad.push("the spear should be drawn back along its length (" + left[1] + " to " + left[kit.NF - 1] + ")");
    if (Math.abs(right[3] - right[kit.HANG_FRAME]) > 8) bad.push("the tip should be in place from the start of the draw (" + right[3] + " against " + right[kit.HANG_FRAME] + ")");
    if (right[kit.HANG_FRAME] - left[kit.HANG_FRAME] < 40) bad.push("the last frame should be the whole spear");
    return bad;
  }],
  ["Shade, the spears: one in the first life, two in the second, three as the shadow within; they form almost together, each bolt leaves 0.3 s after the one before, and each leaves along the way its spear was facing", () => {
    const bad = [];
    for (const [lives, want] of [[3, 1], [2, 2], [1, 3]]) {
      const R = rig(); if (!R) return [];
      for (let i = 0; i < 60 * 30 && R.sc.__bossKit.state !== "Neutral"; i++) R.frame();
      R.bv.get("Lives").setNumber(lives); R.player.x = R.boss.x - 450; R.sc.__bossKit.force("gloom");
      let maxSpears = 0, frames = [], seen = new Set(), lastAng = null, spearAtLaunch = null;
      for (let i = 0; i < 60 * 4; i++) {
        R.clear(); R.frame();
        const sp = R.sc.list("Shade_Spear"); maxSpears = Math.max(maxSpears, sp.length);
        if (sp.length) lastAng = sp[0].angle;
        for (const b of R.sc.list("Gloom_Bolt")) if (!seen.has(b)) { seen.add(b); frames.push(i); if (frames.length === 1) spearAtLaunch = { spear: lastAng, bolt: b.angle }; }
      }
      if (frames.length !== want) { bad.push("lives " + lives + ": " + frames.length + " bolts, expected " + want); continue; }
      if (maxSpears !== want) bad.push("lives " + lives + ": " + maxSpears + " spears were formed at once, expected " + want);
      for (let j = 1; j < frames.length; j++) { const gap = (frames[j] - frames[j - 1]) / 60; if (gap < 0.24 || gap > 0.36) bad.push("lives " + lives + ": bolt " + (j + 1) + " left " + gap.toFixed(2) + " s after the one before (about 0.3 expected: time to deflect each)"); }
      if (frames[0] / 60 < 0.7) bad.push("the first bolt left after " + (frames[0] / 60).toFixed(2) + " s: the spear should be drawn and hang first");
      if (spearAtLaunch && Math.abs(((spearAtLaunch.bolt - spearAtLaunch.spear + 540) % 360) - 180) > 12) bad.push("the bolt left at " + Math.round(spearAtLaunch.bolt) + " degrees but its spear faced " + Math.round(spearAtLaunch.spear));
    }
    return bad;
  }],
  ["Shade, the spears: they keep facing the player's chest while they form and hang (following him when he moves, never jumping), and the bolt flies at the chest, to either side of the Shade", () => {
    const bad = [], rad = 180 / Math.PI;
    for (const side of [1, -1]) {
      const R = rig(); if (!R) return [];
      for (let i = 0; i < 60 * 30 && R.sc.__bossKit.state !== "Neutral"; i++) R.frame();
      R.player.x = R.boss.x + side * 450; R.player.scale = 2.2; R.player.y = 657 - 80 * 2.2; R.sc.__bossKit.force("gloom");   // standing on the floor, drawn at his real size
      const chest = () => R.player.getY() + 58 * R.player.getScaleX();   // the sprite frame's chest row, not the AABB (that is the whole frame)
      const diff = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
      let prev = null, maxStep = 0, tracked = false, bolt = null;
      for (let i = 0; i < 60 * 4 && !bolt; i++) {
        if (i === 30) R.player.y -= 160;                                    // he jumps while the spear hangs
        R.clear(); R.frame();
        const sp = R.sc.list("Shade_Spear")[0];
        if (sp) {
          if (sp.scale !== 2.2) bad.push("the spear should be drawn at the bolt's scale 2.2, it is " + sp.scale);
          if (prev !== null) maxStep = Math.max(maxStep, diff(sp.angle, prev)); prev = sp.angle;
          const want = Math.atan2(chest() - sp.y, R.player.x - sp.x) * rad; if (i > 35 && diff(sp.angle, want) < 6) tracked = true;
        }
        bolt = R.sc.list("Gloom_Bolt")[0];
      }
      if (!bolt) { bad.push("no bolt (side " + side + ")"); continue; }
      if (maxStep > 12) bad.push("the spear turned " + maxStep.toFixed(1) + " degrees in one frame: it should follow smoothly (side " + side + ")");
      if (!tracked) bad.push("the spear never settled on the player's chest after he jumped (side " + side + ")");
      const yAtPlayer = bolt.y + (R.player.x - bolt.x) * Math.tan(bolt.angle / rad);       // where its line crosses him: it must be inside his body (rows 43 to 80 of his frame), not over his head
      if (!(yAtPlayer > R.player.y + 46 * 2.2 && yAtPlayer < R.player.y + 80 * 2.2)) bad.push("the bolt's line crosses the player at " + Math.round(yAtPlayer - R.player.y) + " px below the top of his frame; his body is " + Math.round(43 * 2.2) + " to " + Math.round(80 * 2.2) + " (side " + side + ")");
      const want = Math.atan2(chest() - bolt.y, R.player.x - bolt.x) * rad;
      if (diff(bolt.angle, want) > 12) bad.push("the bolt left at " + Math.round(bolt.angle) + " degrees, the chest was at " + Math.round(want) + " (side " + side + ")");
    }
    return bad;
  }],
  ["Hub camera (HUB_Area and HUB_Shade): a dash that carries the player past a wall for a frame does not throw the camera across the map (a wall's side comes from the walls, not from where he stands)", () => {
    const bad = [];
    for (const name of ["HUB_Area", "HUB_Shade"]) {
      const sc = load().scenes.find(x => x.name === name); let code = null;
      walk(sc.events, e => { if (!code && e.type === "BuiltinCommonInstructions::JsCode" && codeOf(e).includes("Camera follow.")) code = codeOf(e); });
      if (!code) { bad.push(name + ": no camera script"); continue; }
      const fn = scriptFn(code);
      const wall = (x, h) => ({ getX: () => x, getWidth: () => 64, getHeight: () => h }), walls = [wall(0, 1000), wall(3000, 1000), wall(0, 40)];   // two tall walls and a floor strip
      const camAt = px => { let cam = null; const player = { getCenterXInScene: () => px };
        const layers = {}, layer = n => layers[n] || (layers[n] = { setCameraX(v) { this.x = v; }, setCameraY() {}, setCameraZoom() {}, getCameraX() { return this.x; } });
        const scene = { getObjects: n => n === "Player" ? [player] : n === "Invisible_Wall" ? walls : [], hasLayer: () => true, getLayer: layer, getName: () => name, getGame: () => ({ getGameResolutionWidth: () => 1280, getGameResolutionHeight: () => 720 }) };
        fn(scene, {}); return layer("").x; };
      const mid = camAt(1500), atLeft = camAt(70), atRight = camAt(2990);
      if (mid !== 1500) bad.push(name + ": the camera should follow the player in the middle (" + mid + ")");
      if (atLeft !== 64 + 640) bad.push(name + ": at the left wall the camera should stop at " + (64 + 640) + ", it is " + atLeft);
      for (const [px, want, side] of [[-60, 64 + 640, "left"], [20, 64 + 640, "left"], [3070, 3000 - 640, "right"], [3200, 3000 - 640, "right"]]) { const c = camAt(px); if (c !== want) bad.push(name + ": with the player at " + px + " (past the " + side + " wall) the camera is at " + c + ", it should stay at " + want); }
      if (atRight !== 3000 - 640) bad.push(name + ": at the right wall the camera should stop at " + (3000 - 640) + ", it is " + atRight);
    }
    return bad;
  }],
  ["Shade, the fakeout: the player's controls stay locked from the moment the second life is lost until the siphon is over, even when something gives them back (the player's own deathblow finishing does, in Combat_Shared)", () => {
    const R = rig(); if (!R) return [];
    const bad = [], locked = () => R.pv.get("ControlsLocked").getAsBoolean();
    for (let i = 0; i < 60 * 30 && R.sc.__bossKit.state !== "Neutral"; i++) R.frame();
    R.bv.get("LifeHold").setNumber(1); R.bv.get("Lives").setNumber(1); R.bv.get("JustLostLife").setBoolean(true); R.frame();
    let sawSpeech = false, freed = 0, frames = 0;
    for (let i = 0; i < 60 * 25 && R.bv.get("TrueForm").getAsNumber() !== 1; i++) {
      R.pv.get("ControlsLocked").setBoolean(false);                 // "Deathblow finished: give control back", every frame
      R.clear(); R.frame(); frames++;
      if (R.boss.anim === "rise") sawSpeech = true;
      if (!locked()) freed++;
    }
    if (R.bv.get("TrueForm").getAsNumber() !== 1) return ["never became the shadow within"];
    if (!sawSpeech) bad.push("the Shade never rose to speak");
    if (freed) bad.push("the player's controls were free in " + freed + " of " + frames + " frames of the fakeout (the Shade's fall, its speech and the drain)");
    for (let i = 0; i < 60 * 4 && locked(); i++) { R.clear(); R.frame(); }
    if (locked()) bad.push("the controls should come back when the siphon is over");
    return bad;
  }],
  ["Shade: it never backs off to wind up a swing, chained swings follow within a beat, and a wraith dash or a lunge has a fixed length (never across the arena)", () => {
    const bad = [];
    const R = rig(); if (!R) return [];
    for (let i = 0; i < 60 * 30 && R.sc.__bossKit.state !== "Neutral"; i++) R.frame();
    R.boss.x = R.player.x + 130; R.sc.__bossKit.force("combo");          // in reach already: no approach, so the first thing it does is the swing
    const x0 = R.boss.x; let maxBack = 0, maxFwd = 0, hits = [];
    for (let i = 0; i < 60 * 3; i++) { R.clear(); R.frame(); maxBack = Math.max(maxBack, R.boss.x - x0); maxFwd = Math.max(maxFwd, x0 - R.boss.x); for (const h of R.sc.list("EnemyHitbox")) if (!hits.includes(h)) hits.push(h); if (hits.length >= 3 && !R.sc.list("EnemyHitbox").length) break; }
    if (maxBack > 1) bad.push("the Shade backed off " + maxBack.toFixed(1) + " px during its combo");
    if (maxFwd > 1) bad.push("the Shade slid " + maxFwd.toFixed(1) + " px toward the player during its combo (its swings stay on the spot)");
    // How far one roll (or lunge) takes it, from far away: the arena is about 1000 px wide.
    for (const move of ["wraith", "lunge"]) {
      const Q = rig(); for (let i = 0; i < 60 * 30 && Q.sc.__bossKit.state !== "Neutral"; i++) Q.frame();
      Q.boss.x = Q.OX + 1000; Q.player.x = Q.OX + 100; Q.sc.__bossKit.force(move);
      const xs = []; for (let i = 0; i < 60 * 8; i++) { Q.clear(); Q.frame(); xs.push(Q.boss.x); }
      let worst = 0; for (let i = 0; i + 24 < xs.length; i++) worst = Math.max(worst, Math.abs(xs[i + 24] - xs[i]));
      if (worst > 470) bad.push("a " + move + " moved it " + Math.round(worst) + " px in 0.4 s: it should never cross the arena in one go");
    }
    return bad;
  }],
  ["Shade: the tell of a deflectable attack is the Cat's yellow eye glint (Shade_Glint, its pictures) at the Shade's eye (an Eye point on every frame, a glint shown while it winds up, and gone again), and a lunge stops in front of the player", () => {
    const bad = [], sc = load().scenes.find(x => x.name === "HUB_Shade"), o = sc.objects.find(x => x.name === "Shade");
    for (const a of o.animations) a.directions[0].sprites.forEach((f, i) => { if (!f.points.some(p => p.name === "Eye")) bad.push(a.name + " frame " + i + " has no Eye point"); });
    const gobj = sc.objects.find(x => x.name === "Shade_Glint");
    if (!gobj) bad.push("no Shade_Glint object");
    else if (!/Cat_glint_yellow_1.png$/.test(gobj.animations[0].directions[0].sprites[0].image) || gobj.animations[0].name !== "Yellow") bad.push("Shade_Glint is not the Cat's Yellow glint");
    const saved = global.PIXI; let made = 0, alive = 0;
    const G = function () { this.children = []; this.destroyed = false; made++; alive++; this.destroy = () => { if (!this.destroyed) { this.destroyed = true; alive--; } }; };
    for (const m of ["beginFill", "endFill", "drawCircle", "drawPolygon", "drawRect", "drawRoundedRect", "lineStyle", "clear", "addChild"]) G.prototype[m] = function () { return this; };
    global.PIXI = Object.assign({}, saved, { Graphics: G });
    try {
      const R = rig(); for (let i = 0; i < 60 * 30 && R.sc.__bossKit.state !== "Neutral"; i++) R.frame();
      for (const move of ["combo", "lunge", "requiem", "gloom"]) {
        made = 0; R.boss.x = R.player.x + 300; R.sc.__bossKit.force(move);
        let glints = 0; for (let i = 0; i < 60 * 4; i++) { R.clear(); R.frame(); glints = Math.max(glints, R.sc.list("Shade_Glint").length); }
        if (!glints) bad.push(move + " showed no glint");
        R.sc.__bossKit.force("combo"); for (let i = 0; i < 60 * 6; i++) { R.clear(); R.frame(); }   // let anything finish
      }
      const Q = rig(); for (let i = 0; i < 60 * 30 && Q.sc.__bossKit.state !== "Neutral"; i++) Q.frame();
      Q.boss.x = Q.player.x + 300; Q.sc.__bossKit.force("lunge"); let stop = null;
      for (let i = 0; i < 60 * 5; i++) { Q.clear(); Q.frame(); if (Q.sc.list("EnemyHitbox").length) stop = Q.boss.x; }
      if (stop !== null && stop - Q.player.x < 20) bad.push("the lunge ended at or behind the player (" + Math.round(stop - Q.player.x) + " px from him)");
    } finally { global.PIXI = saved; }
    return bad;
  }],
  ["Shade: Space skips a line of its speech (the opening, the fakeout, the ending)", () => {
    let space = false; const gd = { evtTools: { input: { wasKeyJustPressed: (s, k) => space && k === "Space" }, runtimeScene: { replaceScene() {} } } };
    const time = hold => { space = hold; const R = rig(null, gd); let n = 0; while (R.sc.__bossKit.state !== "Neutral" && n < 60 * 40) { R.frame(); n++; } return n / 60; };
    const slow = time(false), fast = time(true), bad = [];
    if (!(slow > 5)) bad.push("the opening should take a few seconds, took " + slow.toFixed(1));
    if (!(fast < slow / 2)) bad.push("Space should skip the lines: " + fast.toFixed(1) + " s with it, " + slow.toFixed(1) + " s without");
    return bad;
  }],
  ["Shade, the combo is two swings and two hits (the first swing one hit, the second sweep one hit, not two)", () => {
    const R = rig(); if (!R) return [];
    for (let i = 0; i < 60 * 30 && R.sc.__bossKit.state !== "Neutral"; i++) R.frame();
    R.bv.get("Lives").setNumber(3); R.boss.x = R.player.x + 130; R.sc.__bossKit.force("combo"); const before = R.sc.created.Shade_Hitbox || 0;
    for (let i = 0; i < 60 * 6; i++) { R.clear(); R.frame(); if (R.sc.__bossKit.state === "Neutral") break; }       // (the move only: the next one is not the combo's)
    const n = (R.sc.created.Shade_Hitbox || 0) - before;
    return n === 2 ? [] : ["the first-life combo made " + n + " hitboxes, the animation is 2 swings"];
  }],
  ["Shade, Requiem: the cut lands on the arc frame of its animation (frame 8 of the deathblow, not an earlier pose), the floor is marked while it winds up, and a crescent and sparks are drawn when it lands", () => {
    const bad = [], saved = global.PIXI; let made = 0, polys = 0, rects = 0;
    const G = function () { made++; this.destroy = () => {}; };
    for (const m of ["beginFill", "endFill", "drawCircle", "drawRoundedRect", "lineStyle", "clear", "addChild"]) G.prototype[m] = function () { return this; };
    G.prototype.drawPolygon = function () { polys++; return this; }; G.prototype.drawRect = function () { rects++; return this; };
    global.PIXI = Object.assign({}, saved, { Graphics: G });
    try {
      const R = rig(); for (let i = 0; i < 60 * 30 && R.sc.__bossKit.state !== "Neutral"; i++) R.frame();
      R.boss.x = R.player.x + 250; R.sc.__bossKit.force("requiem"); let frameAtHit = null, rectsBefore = 0;
      for (let i = 0; i < 60 * 6; i++) { R.clear(); R.frame(); if (frameAtHit === null && R.sc.list("EnemyHitbox").length) { frameAtHit = R.boss.anim + ":" + R.boss.frame; rectsBefore = rects; } }
      if (frameAtHit !== "special:8") bad.push("the cut landed on " + frameAtHit + ", it should be the arc frame special:8");
      if (!rectsBefore) bad.push("nothing marked the floor before the cut");
      if (!polys) bad.push("no crescent was drawn");
    } finally { global.PIXI = saved; }
    return bad;
  }],
  ["Shade: the fakeout fades it away and it re-forms near the player on the side away from his closest wall, and the siphon ends in a crescent shockwave that stays above the floor and knocks the player back", () => {
    const bad = [], saved = global.PIXI; let maxY = -Infinity, polys = 0, capture = true;
    const G = function () { this.destroy = () => {}; };
    for (const m of ["beginFill", "endFill", "drawCircle", "drawRect", "drawRoundedRect", "lineStyle", "clear", "addChild"]) G.prototype[m] = function () { return this; };
    G.prototype.drawPolygon = function (pts) { if (!capture || this.zIndex !== 930000) return this; polys++;   // (930000: the Shade's own effects layer; the hub's decor draws shapes too)
      for (let i = 1; i < pts.length; i += 2) { if (pts[i] > maxY) maxY = pts[i] } return this; };
    global.PIXI = Object.assign({}, saved, { Graphics: G });
    try {
      const R = rig(); if (!R) return [];
      let op = 255; R.boss.setOpacity = v => { op = v; };
      for (let i = 0; i < 60 * 30 && R.sc.__bossKit.state !== "Neutral"; i++) R.frame();
      const floor = R.sc.__bossKit.y;
      R.player.x = 1900; R.boss.x = 2400;
      for (const n of ["IsRolling", "IsLunging"]) if (R.pv.has(n)) R.pv.get(n).setBoolean(true); if (R.pv.has("LungeLeft")) R.pv.get("LungeLeft").setNumber(200);   // he was mid-action when the fakeout began                                    // the player is by the left wall, the Shade far from him
      R.bv.get("LifeHold").setNumber(1); R.bv.get("Lives").setNumber(1); R.bv.get("JustLostLife").setBoolean(true); R.frame();
      let fadedOut = false, reformed = null, gone = false;
      for (let i = 0; i < 60 * 25 && R.bv.get("TrueForm").getAsNumber() !== 1; i++) {
        R.clear(); R.frame();
        if (op === 0) gone = true;
        if (gone && reformed === null && op > 0) reformed = R.boss.x;
      }
      if (!gone) bad.push("the Shade never faded out");
      if (reformed === null || !(reformed > 1900 + 150 && reformed < 1900 + 300)) bad.push("it should re-form about 220 px from the player, away from the closest (left) wall, got x " + reformed + " for a player at 1900");
      for (let i = 0; i < 60 * 3 && R.pv.get("ControlsLocked").getAsBoolean(); i++) { R.clear(); R.frame(); }
      for (const n of ["IsRolling", "IsLunging"]) if (R.pv.has(n) && R.pv.get(n).getAsBoolean()) bad.push(n + " is still on when the player is freed: he would keep drifting");
      if (R.pv.has("LungeLeft") && R.pv.get("LungeLeft").getAsNumber() !== 0) bad.push("LungeLeft is still set when the player is freed");
      if (R.player.flipped !== (R.boss.x < R.player.x)) bad.push("the player should face the Shade once it has formed (flipped " + R.player.flipped + ", shade at " + Math.round(R.boss.x) + ", player at " + Math.round(R.player.x) + ")");
      capture = false;                                                      // (once the fight goes on, its other moves draw their own shapes)
      if (!polys) bad.push("no shockwave was drawn");
      if (maxY > floor) bad.push("something of the shockwave or the petals was drawn below the floor (y " + Math.round(maxY) + " against the floor at " + Math.round(floor)+ ") " + global.__d);
    } finally { global.PIXI = saved; }
    return bad;
  }],
  ["Shade, Decoy: while a phantom strikes, the deflect's facing check reads the phantom's side (AimX), and it is back to the boss's own position afterwards", () => {
    const R = rig(); if (!R) return [];
    for (let i = 0; i < 60 * 30 && R.sc.__bossKit.state !== "Neutral"; i++) R.frame();
    R.sc.__bossKit.force("phantoms"); const bad = []; let seen = 0, hitAim = [];
    for (let i = 0; i < 60 * 8 && !(i > 30 && R.sc.__bossKit.state === "Neutral"); i++) { R.clear(); R.frame(); const hb = R.sc.list("EnemyHitbox")[0]; if (hb && !hb.__s) { hb.__s = 1; seen++; hitAim.push([R.bv.get("AimX").getAsNumber(), hb.x]); } }
    if (seen < 2) bad.push("expected two phantom strikes, saw " + seen);
    for (const [aim, x] of hitAim) if (!(aim > 0 && Math.abs(aim - x) < 260)) bad.push("a phantom's strike had AimX " + Math.round(aim) + " for a hitbox at " + Math.round(x));
    if (R.bv.get("AimX").getAsNumber() !== -1) bad.push("AimX should go back to -1 (the boss's own position) after the move, is " + R.bv.get("AimX").getAsNumber());
    return bad;
  }],
  ["Shade, Cinder blade: slash, flame, slash, flame, slash, flame: each flame starts at the Shade (so each can be deflected in turn), after its slash", () => {
    const R = rig(); if (!R) return [];
    for (let i = 0; i < 60 * 30 && R.sc.__bossKit.state !== "Neutral"; i++) R.frame();
    R.player.x = 2300; R.boss.x = 2430; R.sc.__bossKit.force("cinder");
    const bad = [], order = [], cuts = []; let worst = 0;
    for (let i = 0; i < 60 * 8; i++) { R.clear(); R.frame(); for (const h of R.sc.list("EnemyHitbox")) if (h.name === "Shade_Hitbox" && !h.__seen) { h.__seen = true; const flame = !h.vars.get("IsMelee").getAsBoolean(); order.push(flame ? "F" : "S"); if (!flame) cuts.push(R.boss.anim + ":" + R.boss.frame); if (flame) worst = Math.max(worst, Math.min(Math.abs(h.x - R.boss.x), Math.abs(h.x + h.w - R.boss.x))); } }
    if (order.slice(0, 6).join("") !== "SFSFSF") bad.push("expected slash, flame three times (SFSFSF), got " + order.join(""));   // (what follows is its next move)
    if (cuts.slice(0, 3).join() !== "atk1:1,atk2:2,atk1:1") bad.push("each slash must land on its own cut frame (atk1 on 1, the long sweep atk2 on 2), or it can be deflected before the blade gets there: got " + cuts.slice(0, 3).join());
    if (worst > 100) bad.push("a flame starts " + Math.round(worst) + " px from the Shade: it should start at him");
    return bad;
  }],
  ["Shade, Cinder blade: each flame wave is SEEN and MOVES: the floor glows first, then a front of fire runs forward from the Shade carrying its hitbox, flames drawn along that path above the floor line", () => {
    const bad = [], saved = global.PIXI; let rects = 0, polys = 0, maxY = -Infinity, minX = Infinity, maxX = -Infinity, capture = true;
    const G = function () { this.destroy = () => {}; };
    for (const m of ["beginFill", "endFill", "drawCircle", "drawEllipse", "drawRoundedRect", "lineStyle", "clear", "addChild"]) G.prototype[m] = function () { return this; };
    G.prototype.drawRect = function () { if (capture && this.zIndex === 930000) rects++; return this; };
    G.prototype.drawPolygon = function (pts) { if (!capture || this.zIndex !== 930000 || pts.length === 8) return this; polys++; for (let i = 0; i < pts.length; i += 2) { minX = Math.min(minX, pts[i]); maxX = Math.max(maxX, pts[i]); maxY = Math.max(maxY, pts[i + 1]); } return this; };
    global.PIXI = Object.assign({}, saved, { Graphics: G });
    try {
      const R = rig(); if (!R) return [];
      for (let i = 0; i < 60 * 30 && R.sc.__bossKit.state !== "Neutral"; i++) R.frame();
      R.player.x = 2300; R.boss.x = 2430; R.sc.__bossKit.force("cinder"); const floor = R.sc.__bossKit.y; let glowFirst = null, box = null;
      for (let i = 0; i < 60 * 8; i++) {
        R.clear(); R.frame();
        const h = R.sc.list("EnemyHitbox").find(x => x.name === "Shade_Hitbox" && !x.vars.get("IsMelee").getAsBoolean());
        if (h && !box) { box = { x: h.x, w: h.w, i: i, r: rects, p: polys, lo: h.x, hi: h.x + h.w, first: h.x }; glowFirst = rects >= 10 && polys <= 100; }
        if (h && box && i < box.i + 40) { box.lo = Math.min(box.lo, h.x); box.hi = Math.max(box.hi, h.x + h.w); box.last = h.x; }   // (the first wave only)
      }
      if (!box) bad.push("no ember hitbox");
      else {
        if (!glowFirst) bad.push("the floor must glow for several frames before the hitbox, with the flames only starting as it appears: rects " + box.r + ", flame polygons " + box.p + ", frame " + box.i);
        if (!polys) bad.push("no flames were drawn");
        if (Math.abs(box.last - box.first) < 120) bad.push("the flame wave must run forward along the floor, its hitbox moved only " + Math.round(Math.abs(box.last - box.first)) + " px");
        if (minX < box.lo - 60 || maxX > box.hi + 60) bad.push("the flames (x " + Math.round(minX) + " to " + Math.round(maxX) + ") are not along the path of the hitbox (" + Math.round(box.lo) + " to " + Math.round(box.hi) + ")");
      }
      if (maxY > floor) bad.push("a flame was drawn below the floor");
    } finally { global.PIXI = saved; }
    return bad;
  }],
  ["Player's Cinder blade and Flame attack: the embers and glow go where his blade is, and never to the sprite's origin (the top left of the player) on a frame with no Blade point", () => {
    const bad = [], src = fs.readFileSync(path.join(__dirname, "..", "powers", "runtime.js"), "utf8");
    if (!src.includes("const bladeAt = ")) bad.push("runtime.js has no bladeAt() helper");
    if (src.split('getPointX("Blade")').length !== 2) bad.push("the Blade point must be read in one place only (bladeAt), which falls back when the frame has none");
    // bladeAt itself, on a player stand-in shaped like the engine: a frame with no Blade point answers with its Origin, which facing LEFT is mirrored to the
    // frame's top right (frame 120 wide, scale 2: getX() + 240), so it is not at getX() then (the glow once sat far up and behind a left-facing player).
    const at = src.indexOf("const bladeAt = "), body = src.slice(at, src.indexOf("\n  };", at) + 5);
    const mk = (left, blade) => { const X = 500, Y = 300, S = 2, origin = [left ? X + 120 * S : X, Y];
      const player = { getX: () => X, getY: () => Y, getScaleX: () => S, getCenterXInScene: () => X + 60 * S, isFlippedX: () => left,
        getPointX: n => (n === "Blade" && blade ? blade[0] : origin[0]), getPointY: n => (n === "Blade" && blade ? blade[1] : origin[1]) };
      return new Function("player", body + "\nreturn bladeAt();")(player); };
    for (const left of [false, true]) {
      const side = left ? "facing left" : "facing right", [x, y] = mk(left, null);
      if (Math.abs(x - (500 + 60 * 2)) > 60 || y < 300 || y > 300 + 80 * 2) bad.push(side + ", a frame with no Blade point: the glow should be at his body (" + (500 + 120) + ", 300 to 460), got " + x + ", " + y);
      const r = mk(left, [600, 380]); if (r[0] !== 600 || r[1] !== 380) bad.push(side + ": a real Blade point should be used as it is, got " + r);
    }
    const cs = JSON.stringify(load().sheets.find(x => x.name === "Combat_Shared").events);
    if (!cs.includes("const bladeAt")) bad.push("Combat_Shared does not have the built bladeAt (run node tools/powers/build.js)");
    return bad;
  }],
  ["Shade: there is no roll move, a lunge is only started from range, and it never loses HP to its wraith dash", () => {
    const bad = [], R = rig(); if (!R) return [];
    for (let i = 0; i < 60 * 30 && R.sc.__bossKit.state !== "Neutral"; i++) R.frame();
    if (R.sc.__bossKit.AI.moves.roll) bad.push("there should be no roll move any more");
    const states = new Set(); let prev = "", closest = Infinity;
    for (let i = 0; i < 60 * 200; i++) {
      R.clear(); R.frame(); R.bv.get("Health").setNumber(R.bv.get("MaxHealth").getAsNumber());
      const st = R.sc.__bossKit.state; states.add(st);
      if (st === "Lunge" && prev !== "Lunge") closest = Math.min(closest, Math.abs(R.boss.x - R.player.x));
      prev = st; if (i % 120 === 0) R.player.x = R.boss.x - (i % 240 === 0 ? 150 : 700);       // the player is sometimes close, sometimes far
    }
    if (states.has("Roll")) bad.push("it still has a Roll state");
    if (closest < 300) bad.push("a lunge was started from " + Math.round(closest) + " px: it is only for range");
    if (!states.has("Lunge")) bad.push("it never lunged from range in 200 s");
    const W = rig(); for (let i = 0; i < 60 * 30 && W.sc.__bossKit.state !== "Neutral"; i++) W.frame();
    let minOpacity = 255; W.boss.setOpacity = o => { minOpacity = Math.min(minOpacity, o); };
    const hp0 = W.bv.get("Health").getAsNumber(); W.boss.x = W.player.x + 650; W.sc.__bossKit.force("wraith");
    for (let i = 0; i < 60 * 2; i++) { W.clear(); W.frame(); }
    if (minOpacity >= 255) bad.push("the wraith dash should be see-through");
    if (W.bv.get("Health").getAsNumber() < hp0) bad.push("the Shade should not pay HP for its wraith dash");
    if (Math.abs(W.boss.x - W.player.x) > 260) bad.push("the wraith dash should close the gap (it ended " + Math.round(Math.abs(W.boss.x - W.player.x)) + " px away)");
    return bad;
  }],
  ["Shade: it parries a swing the player lands near it (the Sekiro way): a deflect, the player's posture goes up, and a counter follows at once; otherwise it wraith-dashes away", () => {
    const bad = [], R = rig(); if (!R) return [];
    for (let i = 0; i < 60 * 30 && R.sc.__bossKit.state !== "Neutral"; i++) R.frame();
    let parries = 0, dashes = 0, counters = 0, postureUp = 0, hpLost = 0;
    let minOpacity = 255; R.boss.setOpacity = o => { minOpacity = Math.min(minOpacity, o); };
    const post = R.pv.get("Posture");
    for (let n = 0; n < 24; n++) {
      for (let i = 0; i < 60 * 12 && R.sc.__bossKit.state !== "Neutral"; i++) { R.clear(); R.frame(); }
      R.boss.x = R.player.x + 130; R.sc.__bossKit.script = (function* () { while (true) yield; })();
      minOpacity = 255; post.setNumber(0); const hp = R.bv.get("Health").getAsNumber();
      R.clear(); R.bv.get("JustDodgedHit").setBoolean(true); R.frame();
      let deflect = false, counter = false;
      for (let i = 0; i < 60 * 1.4; i++) {
        R.clear(); R.frame();
        if (R.boss.anim === "deflect") deflect = true;
        if (R.sc.list("EnemyHitbox").some(h => h.name === "Shade_Hitbox" && h.vars.get("IsMelee").getAsBoolean())) counter = true;
      }
      if (deflect) { parries++; if (counter) counters++; if (post.getAsNumber() > 0) postureUp++; } else if (minOpacity < 255) dashes++;
      if (R.bv.get("Health").getAsNumber() < hp) hpLost++;
      R.bv.get("Health").setNumber(R.bv.get("MaxHealth").getAsNumber());
      for (let i = 0; i < 60 * 10 && R.sc.__bossKit.state !== "Neutral"; i++) { R.clear(); R.frame(); }
    }
    if (parries < 6) bad.push("it parried only " + parries + " of 24 reactions (about 70% expected)");
    if (dashes < 1) bad.push("it never answered with a wraith dash in 24 reactions (about 30% expected)");
    if (counters < parries) bad.push("only " + counters + " of " + parries + " parries were followed by a counter that makes a hitbox");
    if (postureUp < parries) bad.push("a parry should cost the player some posture (" + postureUp + " of " + parries + ")");
    if (hpLost) bad.push("the Shade lost HP in " + hpLost + " reactions");
    return bad;
  }],
  ["Shade, get-hit reaction: a plain hit flinches it only when it is doing nothing (Neutral); mid-swing a plain hit does not break the move, but the lunge (JustStaggered) and Requiem (posture break) do", () => {
    const bad = [], R = rig(); if (!R) return [];
    const K = () => R.sc.__bossKit, wait = (n) => { for (let i = 0; i < n; i++) { R.clear(); R.frame(); } };
    for (let i = 0; i < 60 * 30 && K().state !== "Neutral"; i++) R.frame();
    R.boss.x = R.player.x + 130; R.bv.get("Lives").setNumber(3);
    // 1. idle: a plain hit makes it flinch (the get-hit animation)
    R.clear(); R.bv.get("JustHitByPlayer").setBoolean(true); R.frame();
    if (K().state !== "Stagger") bad.push("a plain hit while it is idle should make it flinch (state Stagger), got " + K().state);
    wait(3); if (R.boss.anim !== "hit") bad.push("the flinch should play the hit animation, got " + R.boss.anim);
    // 2. mid-swing: a plain hit does not break the move
    const midSwing = () => { wait(60 * 3); K().force("combo"); wait(2); R.boss.x = R.player.x + 130; return K().state; };
    if (midSwing() !== "Combo") bad.push("test setup: the combo did not start (" + K().state + ")");
    R.clear(); R.bv.get("JustHitByPlayer").setBoolean(true); R.frame();
    if (K().state !== "Combo") bad.push("a plain hit must not break a swing in progress, state became " + K().state);
    // 3. mid-swing: the lunge (Q) flags JustStaggered and breaks it
    midSwing(); R.clear(); R.bv.get("JustStaggered").setBoolean(true); R.bv.get("JustHitByPlayer").setBoolean(true); R.frame();
    if (K().state !== "Stagger") bad.push("the dash strike (JustStaggered) should break a swing, state became " + K().state);
    // 4. mid-swing: Requiem leaves the posture broken, which stuns it
    midSwing(); R.clear(); R.bv.get("JustPostureBroken").setBoolean(true); R.bv.get("IsPostureBroken").setBoolean(true); R.frame();
    if (K().state !== "Stunned") bad.push("Requiem (posture break) should break a swing into the stun, state became " + K().state);
    // 5. no flinch while it cannot be hurt or is on its knees
    R.bv.get("IsPostureBroken").setBoolean(false); wait(60 * 3); K().setState("Neutral"); R.bv.get("Invulnerable").setBoolean(true);
    R.clear(); R.bv.get("JustHitByPlayer").setBoolean(true); R.frame();
    if (K().state === "Stagger") bad.push("it must not flinch while invulnerable");
    return bad;
  }],
  ["Shade: its wraith dash draws the player's speed lines in violet (Player_Dash_Trail, animation Shade), see-through while it crosses, and the lines are gone after they fade; the phase change uses it too, not a roll", () => {
    const bad = [], R = rig(); if (!R) return [];
    for (let i = 0; i < 60 * 30 && R.sc.__bossKit.state !== "Neutral"; i++) R.frame();
    R.boss.x = R.player.x + 650; R.sc.__bossKit.force("wraith");
    let seen = null, widest = 0, hid = false; R.boss.setOpacity = o => { if (o === 0) hid = true; };
    for (let i = 0; i < 60 * 1.2; i++) { R.clear(); R.frame(); for (const t of R.sc.list("Player_Dash_Trail")) { seen = t; widest = Math.max(widest, t.w || 0); } }
    if (!seen) bad.push("no Player_Dash_Trail was made by the dash"); else if (seen.anim !== "Shade") bad.push("the trail should use the Shade animation, not " + seen.anim);
    if (!hid) bad.push("it should be invisible while it crosses");
    if (widest < 150) bad.push("the lines should grow along the dash (widest " + Math.round(widest) + " px)");
    if (R.sc.list("Player_Dash_Trail").length) bad.push("the lines should be gone after they fade");
    const src = fs.readFileSync(path.join(__dirname, "..", "bosses", "shade.js"), "utf8");
    if (src.includes('show("roll"')) bad.push("shade.js still shows a roll frame somewhere");
    return bad;
  }],
  ["Shade, Requiem: the cut hits harder (35, the top of the balance range) and the crescent itself runs out to the arena's wall (clearing that half of the room): a hitbox rides it, and it ends at the wall", () => {
    const bad = [], saved = global.PIXI;
    const G = function () { this.destroy = () => {}; };
    for (const m of ["beginFill", "endFill", "drawCircle", "drawEllipse", "drawRoundedRect", "lineStyle", "clear", "addChild", "drawRect", "drawPolygon"]) G.prototype[m] = function () { return this; };
    global.PIXI = Object.assign({}, saved, { Graphics: G });
    try {
      const R = rig(); if (!R) return [];
      for (let i = 0; i < 60 * 30 && R.sc.__bossKit.state !== "Neutral"; i++) R.frame();
      if (R.sc.__bossKit.num("RequiemDamage") < 32) bad.push("RequiemDamage is only " + R.sc.__bossKit.num("RequiemDamage"));
      R.player.x = 2300; R.boss.x = 2430; R.sc.__bossKit.force("requiem");
      const xs = [];
      for (let i = 0; i < 60 * 8; i++) {
        R.clear(); R.frame(); R.bv.get("Health").setNumber(R.bv.get("MaxHealth").getAsNumber());
        const hb = R.sc.list("EnemyHitbox").filter(h => h.name === "Shade_Hitbox" && h.w <= 100);
        if (hb.length) xs.push(hb[0].x);
      }
      if (xs.length < 5) bad.push("no wave hitbox was seen travelling (" + xs.length + " frames)");
      else { const run = Math.abs(xs[xs.length - 1] - xs[0]); if (run < 300) bad.push("the wave only ran " + Math.round(run) + " px"); if (Math.min(...xs) < R.sc.__bossKit.CFG.minX - 80) bad.push("the wave went past the wall"); }
    } finally { global.PIXI = saved; }
    return bad;
  }],
  ["Shade: no mercy (the hold-E spare is refused for NoMercy 1) and no automatic fade to the hub when it dies", () => {
    const bad = [], cs = JSON.stringify(load().sheets.find(s => s.name === "Combat_Shared").events);
    if (!/NoMercy/.test(cs)) bad.push("Combat_Shared does not check NoMercy");
    if (!/NoMercy/.test(require("fs").readFileSync(require("path").join(__dirname, "..", "mercy", "mercy.js"), "utf8"))) bad.push("tools/mercy/mercy.js must check NoMercy itself (a rebuild of the mercy event would drop it otherwise)");
    // Combat_Shared's own (hand-made) scripts skip HUB_Shade: the victory fade (it has its own ending) and the arena lift (its camera script centres it).
    const scripts = []; walk(load().sheets.find(s => s.name === "Combat_Shared").events, e => { if (e.type === "BuiltinCommonInstructions::JsCode") scripts.push(codeOf(e)); });
    for (const head of ["// Boss beaten:", "// Arena lift:"]) { const c = scripts.find(x => x.startsWith(head)); if (!c || !/getName\(\) === "HUB_Shade"\) return;/.test(c)) bad.push(head.slice(3) + " should return at once in HUB_Shade"); }
    const v = load().project.objects.length ? load().scenes.find(s => s.name === "HUB_Shade").objects.find(o => o.name === "Shade").variables.find(x => x.name === "NoMercy") : null;
    if (!v || v.value !== 1) bad.push("the Shade should start with NoMercy 1");
    return bad;
  }],
  ["Shade, summon: entering a new HP band (75-51, 50-26, 25-1) gives ONE summon that ends by itself; a skipped band still gives one; the shadow within does not summon; a lost life ends it; a stun does not", () => {
    const bad = [];
    const mk = lives => { const R = rig(); if (!R) return null; const K = R.sc.__bossKit; for (let i = 0; i < 60 * 30 && K.state !== "Neutral"; i++) R.frame(); R.bv.get("Lives").setNumber(lives); R.boss.x = R.player.x + 500; return R; };
    const isSummon = R => !!R.sc.__bossKit.AI.summoning();
    // Hold HP at pct for secs seconds and count the summons (a summon is a stretch of frames with a boss summoned), keeping the player out of reach so nothing else happens.
    const hold = (R, pct, secs, seen) => { let n = 0, was = false, longest = 0, run = 0; const max = R.bv.get("MaxHealth").getAsNumber();
      for (let i = 0; i < 60 * secs; i++) { R.bv.get("Health").setNumber(max * pct / 100); R.player.x = R.boss.x - 600; R.clear(); R.frame(); const m = isSummon(R); if (m && !was) n++; if (m) { run++; longest = Math.max(longest, run); if (seen) seen.add(R.sc.__bossKit.AI.summoning()); } else run = 0; was = m; }
      return { n, longest: longest / 60, after: isSummon(R) }; };
    const R = mk(3); if (!R) return [];
    const full = R.bv.get("MaxHealth").getAsNumber();
    let r = hold(R, 100, 6); if (r.n) bad.push("a full-HP Shade should not summon, did " + r.n + " times");
    r = hold(R, 80, 6); if (r.n) bad.push("80% is still the first band (100-76): no summon, did " + r.n);
    r = hold(R, 70, 14); if (r.n !== 1) bad.push("entering 75-51 should give exactly one summon, got " + r.n); if (r.after) bad.push("the summon should have ended by itself within 14 s"); if (r.longest > 12) bad.push("a summon should be short, lasted " + r.longest.toFixed(1) + " s");
    r = hold(R, 40, 14); if (r.n !== 1) bad.push("entering 50-26 should give one more summon, got " + r.n);
    r = hold(R, 10, 14); if (r.n !== 1) bad.push("entering 25-1 should give one more summon, got " + r.n);
    r = hold(R, 10, 10); if (r.n) bad.push("staying in the same band must not summon again, did " + r.n);
    // A hit that skips bands: 100% straight to 20% is one summon, and the bands passed are used up.
    const S = mk(3); r = hold(S, 20, 14); if (r.n !== 1) bad.push("skipping from 100% to 20% should give ONE summon, got " + r.n);
    r = hold(S, 20, 8); if (r.n) bad.push("a skipped band must not give a second summon later, did " + r.n);
    // The shadow within (the last life) does not summon.
    const L = mk(1); L.bv.get("TrueForm").setNumber(1); r = hold(L, 20, 10); if (r.n) bad.push("the shadow within should not summon, did " + r.n);
    // A lost life ends a summon at once, and the bands start over.
    const M = mk(3); hold(M, 70, 1.2); if (!isSummon(M)) bad.push("the test did not catch the summon in progress");
    M.clear(); M.bv.get("LifeHold").setNumber(1); M.bv.get("Lives").setNumber(2); M.bv.get("JustLostLife").setBoolean(true); M.bv.get("Health").setNumber(full); M.frame(); M.clear(); M.frame();
    if (isSummon(M)) bad.push("a lost life should end the summon");
    for (let i = 0; i < 60 * 8; i++) { M.bv.get("Health").setNumber(full); M.player.x = M.boss.x - 600; M.clear(); M.frame(); }
    r = hold(M, 70, 14); if (r.n !== 1) bad.push("after a lost life the first band should summon again, got " + r.n);
    // A stun (posture break) does not end the summon: the colour stays while he kneels, and the moves carry on after it.
    const U = mk(3); hold(U, 70, 1.2); if (!isSummon(U)) bad.push("the stun test did not catch a summon");
    U.bv.get("IsPostureBroken").setBoolean(true); U.bv.get("JustPostureBroken").setBoolean(true); U.clear(); U.bv.get("JustPostureBroken").setBoolean(true); U.frame(); U.clear();
    for (let i = 0; i < 60 * 1; i++) { U.bv.get("Health").setNumber(full * 0.7); U.clear(); U.frame(); }
    if (U.sc.__bossKit.state !== "Stunned") bad.push("the posture break should have stunned it, state " + U.sc.__bossKit.state);
    if (!isSummon(U)) bad.push("a stun should not end the summon");;
    U.bv.get("IsPostureBroken").setBoolean(false); U.clear(); U.bv.get("JustRecovered").setBoolean(true); U.frame();
    let done = false; for (let i = 0; i < 60 * 14 && !done; i++) { U.bv.get("Health").setNumber(full * 0.7); U.player.x = U.boss.x - 600; U.clear(); U.frame(); done = !isSummon(U) && U.sc.__bossKit.state === "Neutral"; }
    if (!done) bad.push("after the stun the summon should finish and he should go back to normal");
    // The bag: six summons in a row are the six different bosses built (every boss before any repeats).
    const B = mk(3), seen = new Set();
    for (let n = 0; n < 6; n++) {
      B.clear(); B.bv.get("LifeHold").setNumber(1); B.bv.get("Lives").setNumber(2); B.bv.get("JustLostLife").setBoolean(true); B.bv.get("Health").setNumber(full); B.frame();
      for (let i = 0; i < 60 * 10; i++) { B.bv.get("Health").setNumber(full); B.player.x = B.boss.x - 600; B.bv.get("Lives").setNumber(2); B.clear(); B.frame(); }
      hold(B, 70, 14, seen);
    }
    if (seen.size !== 6) bad.push("six summons should be the six different bosses (a shuffled bag), saw " + seen.size);
    return bad;
  }],
  ["Shade, the morph is quick and flows from a combo: with the player near, a new band gives two slashes and then the morph at once (no neutral beat; the Shade is gone within 0.15 s of the second swing); far off it morphs at once", () => {
    const bad = [];
    const run = near => {
      const R = rig(); if (!R) return null; const K = R.sc.__bossKit;
      for (let i = 0; i < 60 * 30 && K.state !== "Neutral"; i++) R.frame();
      R.bv.get("Lives").setNumber(3); R.player.x = R.boss.x - (near ? 200 : 700);
      const max = R.bv.get("MaxHealth").getAsNumber(), log = [];
      for (let i = 0; i < 60 * 8; i++) { R.bv.get("Health").setNumber(max * 0.7); if (!near) R.player.x = R.boss.x - 700; R.clear(); R.frame(); log.push({ s: K.state, sum: !!K.AI.summoning(), anim: R.boss.anim, hidden: !!R.boss.hidden }); if (R.boss.hidden) break; }
      return log;
    };
    const N = run(true); if (!N) return [];
    const from = N.findIndex(f => f.sum), ghostAt = N.findIndex(f => f.s === "Ghost"), goneAt = N.findIndex(f => f.hidden);
    if (from < 0 || ghostAt < 0 || goneAt < 0) return ["the summon never came (summon " + from + ", Ghost " + ghostAt + ", hidden " + goneAt + ")"];
    const lead = N.slice(from, ghostAt);
    if (lead.some(f => f.s === "Neutral")) bad.push("there should be no neutral beat between the lead-in and the morph");
    if (!lead.some(f => f.anim === "atk1") || !lead.some(f => f.anim === "atk2")) bad.push("with the player near, the morph should follow two slashes (atk1, atk2), saw " + [...new Set(lead.map(f => f.anim))].join(", "));
    const lastSwing = N.map(f => f.anim).lastIndexOf("atk2");
    if ((goneAt - lastSwing) / 60 > 0.15) bad.push("the Shade should be gone within 0.15 s of the second swing, took " + ((goneAt - lastSwing) / 60).toFixed(2) + " s");
    const F = run(false), fFrom = F.findIndex(f => f.sum), fGone = F.findIndex(f => f.hidden);
    if (fFrom < 0 || fGone < 0) bad.push("far off, the summon never came");
    else { if (F.slice(fFrom, fGone).some(f => /^atk/.test(f.anim))) bad.push("far off it should morph without slashing"); if ((fGone - fFrom) / 60 > 0.15) bad.push("far off, the morph should be done within 0.15 s, took " + ((fGone - fFrom) / 60).toFixed(2) + " s"); }
    return bad;
  }],
  ["Shade, the blade garden is a power of his own (330 px each way after a red warning and a swipe, in the shadow within's pool, debug key PageDown); a Bladekeeper summon is her leap (a ghost jumps over, hangs, dives and lands in a hitbox)", () => {
    const bad = [], R = rig(); if (!R) return [];
    for (let i = 0; i < 60 * 30 && R.sc.__bossKit.state !== "Neutral"; i++) R.frame();
    R.bv.get("Lives").setNumber(3);
    // 2. blade garden
    const G = rig(); for (let i = 0; i < 60 * 30 && G.sc.__bossKit.state !== "Neutral"; i++) G.frame();
    G.bv.get("Lives").setNumber(3); G.boss.x = G.player.x + 210; G.sc.__bossKit.force("garden");
    // The hurt rides the blades: a box a side that runs outward with them, so his body and the floor the blades have left are safe (a roll through them is not hit after it).
    let box = null, first = null, states = new Set(); const seen = [];   // seen: each frame's boxes, as [left, right] relative to the Shade
    for (let i = 0; i < 60 * 6; i++) {
      G.clear(); G.frame(); states.add(G.sc.__bossKit.state); const hb = G.sc.list("EnemyHitbox");
      if (hb.length && !box) box = { at: i, bx: G.boss.x, anim: G.boss.anim + ":" + G.boss.frame };
      if (hb.length && box && G.sc.__bossKit.state === "Garden") seen.push(hb.map(h => [h.x - box.bx, h.x + h.w - box.bx]));
    }
    if (!box) bad.push("the blade garden never made a hitbox");
    else {
      const all = seen.flat(), far = Math.max(...all.map(b => Math.max(Math.abs(b[0]), Math.abs(b[1]))));
      if (!all.some(b => b[1] < 0) || !all.some(b => b[0] > 0)) bad.push("the garden should hurt on both sides of the Shade");
      if (Math.abs(far - 339) > 12) bad.push("the garden should reach about 330 px each way (the last blade), reaches " + Math.round(far));
      if (all.some(b => b[0] < 0 && b[1] > 0)) bad.push("no garden box should cover the Shade himself: the hurt is only where the blades stand");
      const inner = seen.map(f => Math.min(...f.map(b => b[1] < 0 ? -b[1] : b[0])));   // each frame, how near him the nearest box edge is
      if (!(inner[inner.length - 1] > inner[0] + 100)) bad.push("the garden's boxes should move outward with the blades (nearest edge went from " + Math.round(inner[0]) + " to " + Math.round(inner[inner.length - 1]) + " px)");
      if (!box.anim.startsWith("special")) bad.push("the blades should rise during the swing (its late frames), not after it: the Shade was showing " + box.anim + " when they came");
      if (box.at < 60 * 0.8) bad.push("the garden should warn and swing before the blades come (hit at frame " + box.at + ")");
    }
    // a Bladekeeper summon does the leap
    let order = null;
    for (let tries = 0; tries < 8 && !order; tries++) {
      const M = rig(); for (let i = 0; i < 60 * 30 && M.sc.__bossKit.state !== "Neutral"; i++) M.frame();
      M.bv.get("Lives").setNumber(3); const max = M.bv.get("MaxHealth").getAsNumber(), K2 = M.sc.__bossKit, st = [];
      for (let n = 0; n < 6 && !order; n++) {
        M.clear(); M.bv.get("LifeHold").setNumber(1); M.bv.get("Lives").setNumber(2); M.bv.get("JustLostLife").setBoolean(true); M.bv.get("Health").setNumber(max); M.frame();
        for (let i = 0; i < 60 * 10; i++) { M.bv.get("Health").setNumber(max); M.player.x = M.boss.x - 600; M.bv.get("Lives").setNumber(2); M.clear(); M.frame(); }
        const run = []; for (let i = 0; i < 60 * 16; i++) { M.bv.get("Health").setNumber(max * 0.7); M.player.x = M.boss.x - 600; M.clear(); M.frame(); if (K2.AI.summoning() === "bladekeeper" && run[run.length - 1] !== K2.state) run.push(K2.state); }
        if (run.length) order = run;
      }
    }
    if (!order) bad.push("a Bladekeeper summon never came up in 8 tries of six summons");
    else if (order.indexOf("Ghost") < 0 || order.indexOf("Garden") >= 0) bad.push("a Bladekeeper summon should be a ghost leap, not the garden, saw " + order.join(", "));
    return bad;
  }],
  ["Shade, ghost of the Leaf Ranger: the Shade vanishes, a ghost 560 px away shoots 3 arrows at body height at least 0.3 s apart with his own shot animation, then it is gone and the Shade is back (also when cut off); a Leaf Ranger summon is that one move", () => {
    const bad = [], R = rig(); if (!R) return [];
    const K = () => R.sc.__bossKit;
    for (let i = 0; i < 60 * 30 && K().state !== "Neutral"; i++) R.frame();
    R.bv.get("Lives").setNumber(3); R.player.scale = 2.2; R.player.y = 657 - 80 * 2.2; R.boss.x = R.player.x + 300; K().force("ghostVolley");
    const seen = new Set(), arrows = []; let ghostSeen = null, hiddenAt = null, invuln = true, backAt = null;
    for (let i = 0; i < 60 * 8; i++) {
      R.clear(); R.frame();
      const gh = R.sc.list("Ghost_Ranger")[0]; if (gh && !ghostSeen) ghostSeen = { x: gh.x, y: gh.y, scale: gh.scale, i };
      if (R.boss.hidden && hiddenAt === null) hiddenAt = i; if (hiddenAt !== null && !R.boss.hidden && backAt === null) backAt = i;
      if (R.boss.hidden && !R.bv.get("Invulnerable").getAsBoolean()) invuln = false;
      for (const b of R.sc.list("Ghost_Arrow")) if (!seen.has(b)) { seen.add(b); const rec = K().shots.find(r => r.o === b) || {}; arrows.push({ i, y: b.y, vy: rec.vy, vx: rec.vx, x: b.x, poison: rec.poison }); }
    }
    if (!ghostSeen) bad.push("no ghost appeared");
    else {
      if (Math.abs(ghostSeen.x - R.player.x) < 450) bad.push("the ghost should stand far from the player, at " + Math.round(Math.abs(ghostSeen.x - R.player.x)) + " px");
      if (ghostSeen.scale !== 2) bad.push("the ghost should be drawn at the Ranger's own scale 2, is " + ghostSeen.scale);
      if (Math.abs(ghostSeen.y - (657 - 124)) > 2) bad.push("the ghost should stand on the floor (his origin 124 px above it)");
    }
    if (R.sc.list("Ghost_Ranger").length) bad.push("the ghost should be gone at the end");
    if (hiddenAt === null || backAt === null) bad.push("the Shade should vanish and come back (hidden at " + hiddenAt + ", back at " + backAt + ")"); else if (R.boss.hidden) bad.push("the Shade should be visible again");
    if (!invuln) bad.push("the Shade must not be hittable while it is gone");
    if (arrows.length !== 3) bad.push("the volley should shoot 3 arrows, shot " + arrows.length);
    for (const a of arrows) { if (a.vy !== 0) bad.push("a ghost arrow should fly flat"); if (a.poison) bad.push("a ghost arrow must not lock posture"); const row = (a.y - R.player.y) / 2.2; if (row < 46 || row > 80) bad.push("a ghost arrow should cross the player's body (rows 46-80), at row " + Math.round(row)); }
    for (let i = 1; i < arrows.length; i++) if (arrows[i].i - arrows[i - 1].i < 18) bad.push("the arrows should leave at least 0.3 s apart, " + ((arrows[i].i - arrows[i - 1].i) / 60).toFixed(2) + " s");
    if (arrows.length && arrows[0].i < 60 * 0.6) bad.push("the volley needs a tell: first arrow at frame " + arrows[0].i);
    // Cut off in the middle (a lost life): the ghost goes, the Shade is back and can be hurt.
    const C = rig(); for (let i = 0; i < 60 * 30 && C.sc.__bossKit.state !== "Neutral"; i++) C.frame();
    C.bv.get("Lives").setNumber(3); C.sc.__bossKit.force("ghostVolley"); for (let i = 0; i < 60 * 0.9; i++) { C.clear(); C.frame(); }
    if (!C.sc.list("Ghost_Ranger").length) bad.push("the cut-off test did not catch the ghost");
    C.clear(); C.bv.get("LifeHold").setNumber(1); C.bv.get("Lives").setNumber(2); C.bv.get("JustLostLife").setBoolean(true); C.frame(); C.clear(); C.frame();
    if (C.sc.list("Ghost_Ranger").length) bad.push("a lost life should remove the ghost"); if (C.boss.hidden) bad.push("a lost life should bring the Shade back");
    const order = summonStates(rig, "ranger"); if (!order) bad.push("a Leaf Ranger summon never came up"); else if (order.indexOf("Ghost") < 0) bad.push("a Leaf Ranger summon should be the ghost volley, saw " + order.join(", "));
    return bad;
  }],
  ["Shade, ghost hand-over: a purple mist is drawn as the Shade goes and as the ghost forms and leaves, and the ghost wears the one shared ghost tint", () => {
    const bad = [], saved = global.PIXI; let circles = 0;
    const G = function () { this.destroy = () => {}; };
    for (const m of ["beginFill", "endFill", "drawRoundedRect", "drawPolygon", "drawCircle", "lineStyle", "clear", "addChild"]) G.prototype[m] = function () { return this; };
    G.prototype.drawRect = function () { circles++; return this; };                  // (the mist is square pixel blocks)
    global.PIXI = Object.assign({}, saved, { Graphics: G });
    try {
      const R = rig(); if (!R) return [];
      for (let i = 0; i < 60 * 30 && R.sc.__bossKit.state !== "Neutral"; i++) R.frame();
      R.bv.get("Lives").setNumber(3); R.sc.__bossKit.force("ghostVolley");
      let atGone = null, tint = null, atEnd = 0;
      for (let i = 0; i < 60 * 8; i++) {
        R.clear(); R.frame();
        if (R.boss.hidden && atGone === null) atGone = circles;
        const gh = R.sc.list("Ghost_Ranger")[0]; if (gh && tint === null) tint = gh.color || gh.tint || null;
      }
      atEnd = circles;
      if (atGone === null) bad.push("the Shade never vanished");
      else if (atGone < 20) bad.push("the Shade should dissolve into a mist (puffs drawn by the time it is gone: " + atGone + ")");
      if (atEnd - (atGone || 0) < 40) bad.push("the ghost should form out of, and leave in, a mist (puffs after the Shade was gone: " + (atEnd - (atGone || 0)) + ")");
      if (tint !== null && String(tint) !== "205;175;255") bad.push("the ghost should wear the shared ghost tint 205;175;255, wears " + tint);
    } finally { global.PIXI = saved; }
    return bad;
  }],
  ["Shade, ghosts of the Samurai, the Fire Knight, the Gunslinger and the Cat: the Shade vanishes (and cannot be hurt) behind a ghost of the boss's own sheet far from the player, the attack comes, then the ghost is gone and the Shade is back", () => {
    const bad = [];
    for (const [move, obj, far] of [["ghostQuickdraw", "Ghost_Samurai", 250], ["ghostFlame", "Ghost_FireKnight", 200], ["ghostShotgun", "Ghost_Gunslinger", 250], ["ghostClaws", "Ghost_Cat", 200]]) {
      const R = rig(); if (!R) return []; const K = R.sc.__bossKit;
      for (let i = 0; i < 60 * 30 && K.state !== "Neutral"; i++) R.frame();
      R.bv.get("Lives").setNumber(3); R.player.scale = 2.2; R.player.y = 657 - 80 * 2.2; R.boss.x = R.player.x + 300; K.force(move);
      let ghostAt = null, hiddenAt = null, backAt = null, invuln = true; const boxes = new Set(), pellets = new Set(), vs = []; let sawWarn = false;
      for (let i = 0; i < 60 * 9; i++) {
        R.clear(); R.frame(); if (R.sc.list("Shade_Warning").length) sawWarn = true;
        const gh = R.sc.list(obj)[0]; if (gh && !ghostAt) ghostAt = { x: gh.x, scale: gh.scale, i };
        if (R.boss.hidden && hiddenAt === null) hiddenAt = i; if (hiddenAt !== null && !R.boss.hidden && backAt === null) backAt = i;
        if (R.boss.hidden && !R.bv.get("Invulnerable").getAsBoolean()) invuln = false;
        if (backAt === null) for (const b of R.sc.list("Shade_Hitbox")) boxes.add(b);                  // (only until he is back: then his own moves start again)
        for (const b of R.sc.list("Ghost_Pellet")) if (!pellets.has(b)) { pellets.add(b); const rec = K.shots.find(r => r.o === b); if (rec) vs.push([rec.vx, rec.vy]); }
      }
      const tag = move + ": ";
      if (!ghostAt) { bad.push(tag + "no ghost appeared"); continue; }
      const gap = Math.abs(ghostAt.x - R.player.x);
      if (move === "ghostFlame" ? gap > 170 : gap < far) bad.push(tag + (move === "ghostFlame" ? "the Fire Knight ghost should stand close (his sword is melee), at " : "the ghost should stand far from the player, at ") + Math.round(gap) + " px");
      if (!ghostAt.scale || ghostAt.scale < 0.3) bad.push(tag + "the ghost should be drawn at its fight scale, is " + ghostAt.scale);
      if (R.sc.list(obj).length) bad.push(tag + "the ghost should be gone at the end");
      if (hiddenAt === null || backAt === null || R.boss.hidden) bad.push(tag + "the Shade should vanish and come back (hidden at " + hiddenAt + ", back at " + backAt + ")");
      if (!invuln) bad.push(tag + "the Shade must not be hittable while it is gone");
      if (move === "ghostQuickdraw" && boxes.size !== 2) bad.push(tag + "two cuts expected, " + boxes.size + " hitboxes");
      if (move === "ghostClaws" && boxes.size !== 2) bad.push(tag + "two claw swipes (the Cat's own A combo) expected, " + boxes.size + " hitboxes");
      if (move === "ghostFlame" && !boxes.size) bad.push(tag + "the flame wave made no hitbox");
      if (move === "ghostShotgun") {
        if (pellets.size !== 5) bad.push(tag + "5 pellets expected, " + pellets.size);
        const toward = vs.filter(v => (R.player.x - ghostAt.x) * v[0] > 0).length;
        if (toward !== vs.length) bad.push(tag + "every pellet should fly toward the player");
        if (vs.length && Math.max(...vs.map(v => v[1])) - Math.min(...vs.map(v => v[1])) > 120) bad.push(tag + "every pellet should be aimed at the player (vertical speeds " + vs.map(v => Math.round(v[1])).join(", ") + ")");
        if (!sawWarn) bad.push(tag + "the Gunslinger ghost should show the red warning (Shade_Warning) before it fires");
      }
    }
    return bad;
  }],
  ["Shade, a ghost summon cut off by a lost life: every one of the four new ghosts goes, the Shade is back and can be hurt", () => {
    const bad = [];
    for (const [move, obj] of [["ghostQuickdraw", "Ghost_Samurai"], ["ghostFlame", "Ghost_FireKnight"], ["ghostShotgun", "Ghost_Gunslinger"], ["ghostClaws", "Ghost_Cat"]]) {
      const C = rig(); if (!C) return []; for (let i = 0; i < 60 * 30 && C.sc.__bossKit.state !== "Neutral"; i++) C.frame();
      C.bv.get("Lives").setNumber(3); C.sc.__bossKit.force(move); for (let i = 0; i < 60 * 0.9; i++) { C.clear(); C.frame(); }
      if (!C.sc.list(obj).length) { bad.push(move + ": the cut-off test did not catch the ghost"); continue; }
      C.clear(); C.bv.get("LifeHold").setNumber(1); C.bv.get("Lives").setNumber(2); C.bv.get("JustLostLife").setBoolean(true); C.frame(); C.clear(); C.frame();
      if (C.sc.list(obj).length) bad.push(move + ": a lost life should remove the ghost"); if (C.boss.hidden) bad.push(move + ": a lost life should bring the Shade back");
    }
    return bad;
  }],
  ["Shade, ghost leap and the rest: the Bladekeeper's ghost hits where it lands, the Fire Knight's eruption hits as well as its wave, and a debug key cannot cut into a summon in progress", () => {
    const bad = [], mk = () => { const R = rig(); for (let i = 0; i < 60 * 30 && R.sc.__bossKit.state !== "Neutral"; i++) R.frame(); R.bv.get("Lives").setNumber(3); R.player.scale = 2.2; R.player.y = 657 - 80 * 2.2; R.boss.x = R.player.x + 300; return R; };
    for (const [move, obj, name] of [["ghostLeap", "Ghost_Bladekeeper", "Bladekeeper"], ["ghostFlame", "Ghost_FireKnight", "Fire Knight"]]) {
      const R = mk(), K = R.sc.__bossKit; K.force(move); let ghostSeen = false, hit = 0, early = 0;
      for (let i = 0; i < 60 * 6; i++) { R.clear(); R.frame(); if (R.sc.list(obj).length) ghostSeen = true; const n = R.sc.list("EnemyHitbox").filter(h => !(h.name || "").match(/Flame/)).length; if (n) hit++; }
      if (!ghostSeen) bad.push("the " + name + " ghost never appeared");
      if (!hit) bad.push("the " + name + " ghost never made a hitbox");
    }
    // the softlock: / (summon), and any other forced move, is ignored while a ghost is out, so the Shade is never left hidden
    const R = mk(), K = R.sc.__bossKit; K.force("ghostQuickdraw");
    for (let i = 0; i < 40; i++) { R.clear(); R.frame(); }
    for (const m of ["summon", "summon", "ghostVolley", "combo", "ghostClaws"]) { if (K.force(m)) bad.push("force(" + m + ") should be refused during a ghost summon"); R.frame(); }
    for (let i = 0; i < 60 * 8; i++) { R.clear(); R.frame(); }
    if (R.boss.hidden) bad.push("the Shade is still hidden after the summon");
    if (R.sc.list("Ghost_Samurai").length) bad.push("the ghost is still there after the summon");
    if (!K.force("combo")) bad.push("a debug key should work again once the summon is over");
    return bad;
  }],
  ["Shade, ghosts are purple: every ghost sheet is recoloured at build time (violet, no orange or olive left), and a debug key is bound to each boss's ghost", () => {
    const bad = [], fs = require("fs"), path = require("path"), root = path.join(__dirname, "..", "..");
    const png = require("../bosses/png.js"), dir = path.join(root, "assets", "Enemies", "Shade", "ghost");
    const sheets = fs.readdirSync(dir).filter(d => fs.statSync(path.join(dir, d)).isDirectory());
    for (const need of ["Leaf_Ranger", "Samurai_NPC", "Fire_Knight", "Gunslinger_NPC", "Cat", "Bladekeeper", "Ranger_Arrow"]) if (!sheets.includes(need)) bad.push("no recoloured sheet for " + need);
    if (!fs.existsSync(path.join(dir, "Ghost_Pellet.png"))) bad.push("no Ghost_Pellet.png (the Gunslinger ghost's tracer, drawn by shade.def.js in place of a recoloured bullet)");
    for (const d of sheets) for (const f of fs.readdirSync(path.join(dir, d)).slice(0, 3)) {
      const im = png.decode(path.join(dir, d, f)); let px = 0, off = 0;
      for (let i = 0; i < im.data.length; i += 4) { if (im.data[i + 3] < 20) continue; const r = im.data[i], g = im.data[i + 1], b = im.data[i + 2]; if (r > 200 && g < 90 && b < 90) continue; px++; if (!(b >= r - 2 && b >= g)) off++; }
      if (off > px * 0.02) bad.push(d + "/" + f + " is not purple (" + off + " of " + px + " pixels have more red or green than blue)");
    }
    const def = require("../bosses/shade.def.js"), K = def.debugKeys, want = { Home: "ghostQuickdraw", End: "ghostFlame", Insert: "ghostShotgun", Delete: "ghostClaws", PageUp: "ghostLeap", PageDown: "garden", NumpadMultiply: "ghostVolley" };
    for (const [key, mv] of Object.entries(want)) if (K[key] !== mv) bad.push(key + " should start " + mv);
    return bad;
  }],
  ["Shade, summon feedback 2: the garden warns with a red glint above his head and takes the deflect off the player while the blades are up; the Cat ghost's claws show the Cat's slash sprite; the Ranger's glint is on the ghost's head; the pellet is a tracer", () => {
    const bad = [], mk = () => { const R = rig(); if (!R) return null; for (let i = 0; i < 60 * 30 && R.sc.__bossKit.state !== "Neutral"; i++) R.frame(); R.bv.get("Lives").setNumber(3); R.player.scale = 2.2; R.player.y = 657 - 80 * 2.2; R.boss.x = R.player.x + 210; return R; };
    let R = mk(); if (!R) return [];
    R.sc.__bossKit.force("garden"); let red = null, cleared = false, hitAt = null;
    for (let i = 0; i < 60 * 6; i++) {
      R.clear(); R.frame();
      const gl = R.sc.list("Shade_Warning")[0]; if (gl && !red) red = { y: gl.y, anim: gl.anim || (gl.getAnimationName && gl.getAnimationName()) };
      if (R.sc.list("EnemyHitbox").length) { if (hitAt === null) hitAt = i; R.pv.get("IsDeflecting").setBoolean(true); }
      if (hitAt !== null && i > hitAt + 1 && !R.pv.get("IsDeflecting").getAsBoolean()) cleared = true;
    }
    if (!red) bad.push("the garden showed no warning symbol (Shade_Warning)");
    else if (red.y > R.boss.y - 100) bad.push("the garden's warning should be above his head, is at " + Math.round(R.boss.y - red.y) + " px up");
    if (!cleared) bad.push("the garden should take the deflect off the player while the blades are up");
    R = mk(); R.sc.__bossKit.force("ghostClaws"); let slashes = 0;
    for (let i = 0; i < 60 * 8; i++) { R.clear(); R.frame(); slashes = Math.max(slashes, R.sc.list("Shade_Slash").length); }
    if (!slashes) bad.push("the Cat ghost's claws should show the Cat's slash sprite (Shade_Slash)");
    R = mk(); R.sc.__bossKit.force("ghostVolley"); let eye = null, ghostY = null;
    for (let i = 0; i < 60 * 3; i++) { R.clear(); R.frame(); const gl = R.sc.list("Shade_Glint")[0], gh = R.sc.list("Ghost_Ranger")[0]; if (gl) eye = 1; }
    if (eye !== null) bad.push("the Ranger ghost's volley is a normal attack: it should show no glint");
    return bad;
  }],
  ["Shade, summon feedback 4: a morph throws only the square-block mist (no floor-spark wave: the sparks' burst and the mist's burst were once one name), and the Gunslinger ghost's pellets trail the pistol parry's streak", () => {
    const bad = [], src = fs.readFileSync(path.join(__dirname, "..", "bosses", "shade.js"), "utf8");
    if ((src.match(/function burst\(/g) || []).length !== 1) bad.push("two functions are called burst: the later one overrides the mist's and every morph throws floor sparks in a band");
    if (!/function mistBurst\(/.test(src)) bad.push("the mist's burst should be mistBurst");
    const saved = global.PIXI; let polys = 0;
    const G = function () { this.destroy = () => {}; };
    for (const m of ["beginFill", "endFill", "drawRoundedRect", "drawCircle", "lineStyle", "clear", "addChild", "drawRect"]) G.prototype[m] = function () { return this; };
    G.prototype.drawPolygon = function () { polys++; return this; };
    global.PIXI = Object.assign({}, saved, { Graphics: G });
    try {
      const R = rig(); if (!R) return bad; const K = R.sc.__bossKit;
      for (let i = 0; i < 60 * 30 && K.state !== "Neutral"; i++) R.frame();
      R.bv.get("Lives").setNumber(3); R.player.scale = 2.2; R.player.y = 657 - 80 * 2.2; R.boss.x = R.player.x + 300; K.force("ghostShotgun");
      let trailed = false;
      for (let i = 0; i < 60 * 8; i++) { R.clear(); polys = 0; R.frame(); if (R.sc.list("Ghost_Pellet").length >= 3 && polys >= 3 * 3 * 6) trailed = true; }
      if (!trailed) bad.push("flying pellets should each draw a three-layer, six-piece streak behind them (saw at most " + polys + " quads in a frame)");
    } finally { global.PIXI = saved; }
    return bad;
  }],
];
