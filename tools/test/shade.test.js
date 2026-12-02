// The Shade (docs/design-shade.md, tools/bosses/shade.js): what only this fight does. The shared boss checks (contract, moves, a whole fight,
// debug keys, standing down) are in bosses.test.js, which lists the Shade with the others.
const { load } = require("./lib");
const { Scene, bossScript, arenaOffset } = require("./sim");

function rig(setup) {
  const sceneJson = load().scenes.find(s => s.name === "HUB_Shade"); if (!sceneJson) return null;
  const sc = new Scene(sceneJson, "HUB_Shade"), OX = arenaOffset(sceneJson);
  const boss = sc.spawn("Shade", OX + 1000, 657), player = sc.spawn("Player", OX + 300, 457), fn = new Function("runtimeScene", "gdjs", bossScript("Shade_Boss"));
  const g = sc.getGame().getVariables(), bv = boss.vars, pv = player.vars;
  const frame = () => { sc.time += 1 / 60; fn(sc, {}); };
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
    const modes = [], cards = []; let hpBack = null;
    for (let i = 0; i < 60 * 25 && R.bv.get("TrueForm").getAsNumber() !== 1; i++) {
      R.clear(); R.frame();
      const m = R.bv.get("BarMode").getAsNumber(), c = R.bv.get("CardState").getAsNumber();
      if (modes[modes.length - 1] !== m) modes.push(m); if (cards[cards.length - 1] !== c) cards.push(c);
      if (R.bv.get("Lives").getAsNumber() !== 1) bad.push("a life came back during the fakeout");
    }
    if (R.bv.get("TrueForm").getAsNumber() !== 1) return ["never became the shadow within"];
    for (let i = 0; i < 60 * 3; i++) { R.clear(); R.frame(); }
    if (modes.join() !== "1" ) bad.push("BarMode should go to 1 while the card shows, got " + modes.join());
    if (cards.join() !== "0,1,2,0") bad.push("the card should show, be cut and go (0,1,2,0), got " + cards.join());
    if (R.bv.get("BarMode").getAsNumber() !== 0) bad.push("the bar should come back (BarMode 0)");
    for (const n of ["LoadoutSlot1", "LoadoutSlot2", "LoadoutSlot3"]) if (R.g.get(n).getAsString() !== "") bad.push(n + " should be emptied");
    if (R.g.get("LoadoutDodge").getAsString() !== "roll") bad.push("the dodge should be the plain roll");
    if (!R.sc.__powersStolen) bad.push("scene.__powersStolen should be set (the passives check it)");
    if (p("BrandFraction").getAsNumber() !== 0) bad.push("the brands' HP cost should be given back");
    if (p("MaxHealth").getAsNumber() !== 85 || p("Health").getAsNumber() !== 85) bad.push("max HP should be 85 (100 less one curse stack), is " + p("MaxHealth").getAsNumber() + " and HP " + p("Health").getAsNumber());
    if (R.bv.get("Lives").getAsNumber() !== 1) bad.push("it should have its last life");
    if (R.bv.get("Health").getAsNumber() !== R.bv.get("MaxHealth").getAsNumber()) bad.push("it starts the last life at full HP");
    if (p("ControlsLocked").getAsBoolean()) bad.push("the player should be free again");
    return bad;
  }],
  ["Shade: once it has drained the player, every brand passive (Riposte, Shadow echo, Projectile return, Roll deflect) reads as off", () => {
    const cs = JSON.stringify(load().sheets.find(s => s.name === "Combat_Shared").events), n = (cs.match(/__powersStolen/g) || []).length;
    return n >= 4 ? [] : ["the brand script should check runtimeScene.__powersStolen in its four places, found " + n];
  }],
  ["Shade: it borrows only the powers the player has equipped (nothing when none, every power as the shadow within), and the dodge slot sets how its roll goes", () => {
    const bad = [], BORROWED = { Cinder: "cinder_blade", Requiem: "requiem", Needle: "poison_stab", Phantoms: "decoy", Berserk: "berserk" };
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
    for (const s of ["Requiem", "Needle"]) if (!two.has(s)) bad.push("with Requiem and Poison stab equipped it never used " + s);
    for (const s of ["Cinder", "Phantoms", "Berserk"]) if (two.has(s)) bad.push("it used " + s + " without the power");
    const all = seen([], "roll", true).states; for (const s of Object.keys(BORROWED)) if (!all.has(s)) bad.push("as the shadow within it never used " + s);
    if (seen([], "roll").minOpacity < 255) bad.push("the plain roll should not turn it see-through");
    if (seen([], "flash_step").minOpacity >= 255) bad.push("with the Flash step its roll should be a see-through streak");
    return bad;
  }],
  ["Shade: a needle that lands locks the player's posture for PoisonLock seconds (it cannot recover), and only then", () => {
    const R = rig(); if (!R) return [];
    const bad = [], post = R.pv.get("Posture");
    for (let i = 0; i < 60 * 30 && R.sc.__bossKit.state !== "Neutral"; i++) R.frame();
    R.sc.__bossKit.force("needles");
    let landed = false;
    for (let i = 0; i < 60 * 6 && !landed; i++) { R.clear(); R.frame(); const b = R.sc.list("Shade_Bolt")[0]; if (b) { b.vars.get("HasHit").setBoolean(true); R.bv.get("JustHitPlayer").setBoolean(true); landed = true; } }
    if (!landed) return ["no needle was ever shot"];
    post.setNumber(40); R.frame();
    post.setNumber(10); R.frame();
    if (post.getAsNumber() < 40) bad.push("the player's posture recovered while it was locked (" + post.getAsNumber() + ")");
    for (let i = 0; i < 60 * 6; i++) { R.clear(); R.frame(); }
    post.setNumber(5); R.frame();
    if (post.getAsNumber() !== 5) bad.push("the lock should end after PoisonLock seconds");
    return bad;
  }],
  ["Shade: no mercy (the hold-E spare is refused for NoMercy 1) and no automatic fade to the hub when it dies", () => {
    const bad = [], cs = JSON.stringify(load().sheets.find(s => s.name === "Combat_Shared").events);
    if (!/NoMercy/.test(cs)) bad.push("Combat_Shared does not check NoMercy");
    if (!/HUB_Shade/.test(cs)) bad.push("Combat_Shared's victory event does not leave HUB_Shade alone");
    const v = load().project.objects.length ? load().scenes.find(s => s.name === "HUB_Shade").objects.find(o => o.name === "Shade").variables.find(x => x.name === "NoMercy") : null;
    if (!v || v.value !== 1) bad.push("the Shade should start with NoMercy 1");
    return bad;
  }]
];
