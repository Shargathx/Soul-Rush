// The Shade: the player's own shadow (docs/design-shade.md), three lives. Its script, joined to tools/bosses/kit.js by tools/bosses/build.js.
// Everything tunable is a variable on the Shade object (tools/bosses/shade.def.js), so a playtest can change it in the editor.
//
// Lives 3 and 2 are the visible Shade: a base moveset of slashes, a lunge and a roll through the player, plus an attack borrowed from each power the
// player has equipped (phase 2 adds more of them). When the second life goes it FAKES its defeat (the Samurai's ENEMY DEFEATED card), rises,
// drains the player of every brand power (the loadout, the passives, the brand's HP cost) and fights on as the shadow within, with the last life
// and every one of those powers. Winning ends the game (the ending is at the bottom of this file).
// How it fights fair: every attack holds a wind-up pose you can read and is a hitbox you can deflect.
function shadeAI(k) {
  const lives = () => Math.round(k.num("Lives")), phase = () => (lives() >= 3 ? 1 : lives() === 2 ? 2 : 3);
  const byPhase = (a, b, c) => (phase() === 1 ? a : phase() === 2 ? b : (c === undefined ? b : c));
  const dmg = n => k.num(n);
  const swish = () => k.sfxPick(["assets/Sfx/sword_swing_01.wav", "assets/Sfx/swing_2_lower.mp3", "assets/Sfx/SwordSwing_1.wav"], 50);
  const clang = () => k.sfx("assets/Sfx/sword_clash_01.wav", 60);
  const bars = hide => { for (const n of ["Enemy_HP_Bar", "Enemy_Posture_Bar"]) for (const b of k.scene.getObjects(n)) b.hide(hide); };
  const clamp = x => Math.max(k.CFG.minX, Math.min(k.CFG.maxX, x));
  const G = () => k.scene.getGame().getVariables();
  let dodgeCount = 0, dodgeEvery = 3, lastDodge = -99, wantDodge = 0, rot = 0;

  // ---- Speech: a dark bar near the top of the screen with the speaker's name (the UI layer), for the opening and the ending. -------------------------
  let said = null;
  const uiRoot = () => { try { return typeof PIXI !== "undefined" ? k.scene.getLayer("UI").getRenderer().getRendererObject() : null; } catch (e) { return null; } };
  function say(who, text) {
    const top = uiRoot(); if (!top) return;
    if (said) hush();
    const W = k.scene.getGame().getGameResolutionWidth(), you = who === "You";
    const box = new PIXI.Graphics(); box.beginFill(0x05030a, 0.86); box.drawRoundedRect(W / 2 - 400, 70, 800, 86, 8); box.endFill();
    box.lineStyle(2, you ? 0x9aa6c4 : 0x7a3ad0, 0.9); box.drawRoundedRect(W / 2 - 400, 70, 800, 86, 8); box.zIndex = 1700000; top.addChild(box);
    const name = new PIXI.Text(who.toUpperCase(), { fontFamily: "Georgia, serif", fontSize: 15, fill: you ? 0xaab4d0 : 0xb070ff, letterSpacing: 4 });
    name.x = W / 2 - 380; name.y = 80; name.zIndex = 1700001; top.addChild(name);
    const line = new PIXI.Text(text, { fontFamily: "Georgia, serif", fontSize: 26, fill: you ? 0xe8ecf6 : 0xf0e6ff, wordWrap: true, wordWrapWidth: 760 });
    line.x = W / 2 - 380; line.y = 106; line.zIndex = 1700001; top.addChild(line);
    said = [box, name, line];
  }
  function hush() { if (said) for (const o of said) if (o.destroy) o.destroy(); said = null; }
  function* speak(who, text, extra) { say(who, text); yield* k.wait(1.3 + text.length * 0.045 + (extra || 0)); hush(); yield* k.wait(0.25); }

  // ---- Pieces ---------------------------------------------------------------------------------------------------------
  function* approach(stop, max) { yield* k.walkTo(k.px, k.num("RunSpeed") * byPhase(1, 1.1, 1.2), "run", stop, max); }
  // A hit box in front of its blade. dy is up from its feet; the sword swings at chest height.
  const blade = (damage, w, dy, h, life, extra) => Object.assign({ dmg: damage, dx: 15, w: w || 125, dy: dy === undefined ? -100 : dy, h: h || 85, life: life || 0.15 }, extra || {});
  // One slash animation: hold the wind-up pose (the tell), then play it, a hitbox on each frame in `hits`.
  function* slash(anim, windup, hits) {
    const first = Math.min(...Object.keys(hits).map(Number));
    k.telegraph(windup + (first > 1 ? k.duration(anim, 1, first - 1) : 0));
    k.facePlayer(); yield* k.hold(anim, 0, windup); swish();
    const on = {}; for (const f of Object.keys(hits)) on[f] = () => k.hitbox(hits[f]);
    yield* k.play(anim, { from: 1, on });
  }
  const ROLL_TIME = 0.4;
  const rollFrame = u => k.show("roll", Math.min(11, Math.floor(u * 12)));
  const step = px => k.glide(clamp(k.x + k.facing * px), 0.1, "out", u => k.show("run", Math.floor(u * 4)));

  // ---- Moves ---------------------------------------------------------------------------------------------------------
  // Combo: two slashes (three from the second life), stepping in between.
  function* combo() {
    k.setState("Combo");
    yield* approach(135, 1.8); if (k.dist() > 330) return;
    const w = byPhase(0.42, 0.32, 0.26), D = dmg("SlashDamage");
    yield* slash("atk1", w, { 1: blade(D) });
    yield* k.wait(byPhase(0.16, 0.1, 0.08));                 // hold the end of the first slash a moment: the tell that a second is coming
    yield* step(36);
    yield* slash("atk2", w * 0.65, { 1: blade(D), 3: blade(D, 135) });
    if (phase() >= 2) { yield* step(30); yield* slash("atk1", w * 0.6, { 1: blade(dmg("FinisherDamage"), 150, -110, 100) }); }
    yield* k.idleFor(byPhase(0.7, 0.45, 0.35));
  }
  // Lunge: a crouch and a glint (the tell), then a long dash through where the player stood, blade first. Deflect it, or roll out of its way.
  function* lunge() {
    k.setState("Lunge"); k.facePlayer();
    const wind = byPhase(0.55, 0.45, 0.38), dir = k.dirToPlayer();
    k.tint("255;150;150"); k.telegraph(wind + 0.2);
    yield* k.hold("lunge", 0, wind);
    k.tint(); swish();
    const to = clamp(k.px() + dir * 60), dur = Math.max(0.2, Math.abs(to - k.x) / k.num("LungeSpeed"));
    const box = k.hitbox(Object.assign({ dmg: dmg("LungeDamage"), life: dur + 0.12 }, { dx: 0, w: 150, dy: -105, h: 90 }));
    yield* k.glide(to, dur, "out", u => k.show("lunge", 1 + Math.min(8, Math.floor(u * 9))));
    yield* k.play("lunge", { from: 10 });
    if (box) k.dropHit(box);
    yield* k.idleFor(byPhase(0.7, 0.5, 0.4));
  }
  // Roll through the player and cut from behind. The roll has i-frames; the cut after it has the usual tell, just short.
  function* rollThrough() {
    k.setState("Roll"); k.facePlayer();
    const dir = k.dirToPlayer(), to = clamp(k.px() + dir * 170);
    k.invuln(true);
    yield* k.glide(to, ROLL_TIME, "inout", rollFrame);
    k.invuln(false); k.facePlayer();
    yield* slash("atk1", byPhase(0.3, 0.22, 0.18), { 1: blade(dmg("RollDamage")) });
    yield* k.idleFor(0.5);
  }

  // ---- Reactions ------------------------------------------------------------------------------------------------------
  function* dodge() {
    k.invuln(true); k.setFlag("WillDodgeHit", false); lastDodge = k.t; k.facePlayer();
    const to = clamp(k.x - k.facing * 330);
    yield* k.glide(to, ROLL_TIME, "inout", rollFrame);
    k.invuln(false); yield* k.idleFor(0.2);
  }
  function* stagger() { k.clearHits(); yield* k.play("hit"); yield* k.wait(0.1); }
  function* stunned() { k.invuln(false); yield* k.play("kneel"); while (true) { k.show("kneel", k.CFG.anims.kneel.n - 1); yield; } }   // one held frame: nothing moves, so nothing clips
  function* recover() { yield* k.play("rise"); yield* k.idleFor(0.2); }
  // A life is gone. The first one: staggered, then it leaps to the far side. The second one is the fakeout (transform).
  function* lifeLost(wasDown) {
    k.invuln(true); k.clearShots(); k.set("Posture", 0); k.setFlag("IsPostureBroken", false);
    if (lives() <= 1) { yield* transform(wasDown); return; }
    if (wasDown) yield* k.play("rise"); else yield* k.play("hit");
    const to = k.px() < (k.CFG.minX + k.CFG.maxX) / 2 ? k.CFG.maxX - 120 : k.CFG.minX + 120;
    yield* k.glide(to, 0.5, "inout", u => k.show("roll", Math.min(11, Math.floor(u * 12))));
    k.facePlayer(); yield* k.idleFor(0.5);
    k.invuln(false); dodgeEvery = 3; dodgeCount = 0;
  }
  function* died(held) {
    k.invuln(true); k.clearShots(); bars(true);
    k.sfx("assets/Sfx/body_fall_01.wav", 55);
    yield* k.play("death", { from: held ? 4 : 0 });
    while (true) { k.show("death", k.CFG.anims.death.n - 1); yield; }
  }
  function* idle() { k.clearHits(); while (true) yield* k.play("idle"); }

  // ---- The opening ------------------------------------------------------------------------------------------------------
  // Both stand. The Shade speaks (the bars stay hidden: "Bow" is one of the states the fight UI hides them in), then the fight starts.
  const LINES = ["You carried me through every fight.", "Every kill gave me more of you.", "Now let me show you what you built."];
  function* intro() {
    k.invuln(true); k.setState("Bow"); k.facePlayer(); bars(false);
    const lock = b => { const v = k.pv("ControlsLocked"); if (v) v.setBoolean(b); };
    lock(true);
    yield* k.idleFor(1.4);
    for (const line of LINES) { k.facePlayer(); yield* speak("The Shade", line); }
    lock(false); k.facePlayer();
    k.setState("Neutral"); k.invuln(false);
  }

  // ---- The fakeout and the shadow within ----------------------------------------------------------------------------------
  // The stash lives on the game object (not a saved variable): a retry in this scene finds the real values again (see restore()).
  function powers() {
    const g = G(), ids = ["LoadoutSlot1", "LoadoutSlot2", "LoadoutSlot3", "LoadoutDodge"];
    return { g, ids };
  }
  // The shadow takes everything: the equipped powers, the passives (scene.__powersStolen, which the brand script checks) and the HP the brands cost.
  function steal() {
    const { g, ids } = powers(), game = k.scene.getGame(), P = k.player();
    if (!game.__shadeStash) { game.__shadeStash = {}; for (const n of ids) game.__shadeStash[n] = g.get(n).getAsString(); }
    for (const n of ids) g.get(n).setString(n === "LoadoutDodge" ? "roll" : "");
    k.scene.__powersStolen = true;
    if (P) {
      const pv = P.getVariables(), n = x => pv.get(x).getAsNumber();
      pv.get("BrandFraction").setNumber(0);                                            // the brands' HP cost is given back: base max HP less the curse stacks only
      const max = Math.max(n("BaseMaxHealth") * n("HpFloorPercent") / 100, Math.round(n("BaseMaxHealth") * (1 - n("CurseStacks") * n("CursePercent") / 100)));
      pv.get("MaxHealth").setNumber(max); pv.get("Health").setNumber(max);
    }
  }
  function restore() { const game = k.scene.getGame(); if (game.__shadeStash) { const g = G(); for (const n in game.__shadeStash) g.get(n).setString(game.__shadeStash[n]); game.__shadeStash = null; } }
  // Motes of the player's strength stream from him to the Shade: violet sparks along curved paths for DRAIN seconds.
  function* drain(secs) {
    let root = null; try { root = typeof PIXI !== "undefined" ? k.scene.getLayer("").getRenderer().getRendererObject() : null; } catch (e) { root = null; }
    const g = root ? new PIXI.Graphics() : null; if (g) { g.zIndex = 950000; root.addChild(g); }
    const P = k.player(), motes = [];
    for (let t = 0; t < secs; t += k.dt) {
      if (g && P) {
        if (motes.length < 70 && Math.random() < 0.9) motes.push({ t: 0, sp: 0.55 + Math.random() * 0.5, a: Math.random() * 6.28, r: 20 + Math.random() * 40 });
        g.clear();
        for (const m of motes.slice()) {
          m.t += k.dt * m.sp; if (m.t >= 1) { motes.splice(motes.indexOf(m), 1); continue; }
          const x0 = P.getCenterXInScene(), y0 = P.getCenterYInScene(), x1 = k.x, y1 = k.y - 100, u = m.t, bend = Math.sin(u * Math.PI) * m.r;
          g.beginFill(0x9a5aff, 1 - u * 0.4); g.drawCircle(x0 + (x1 - x0) * u + Math.cos(m.a) * bend, y0 + (y1 - y0) * u - Math.abs(Math.sin(m.a)) * bend, 3 - u * 1.5); g.endFill();
        }
      }
      if (P && P.setColor) { const f = Math.max(0.35, 1 - t / secs * 0.65), c = Math.round(255 * f); P.setColor(c + ";" + c + ";" + Math.min(255, c + 25)); }
      yield;
    }
    if (g) g.destroy();
    if (P && P.setColor) P.setColor("255;255;255");
  }
  function* transform(wasDown) {
    const lock = b => { const v = k.pv("ControlsLocked"); if (v) v.setBoolean(b); };
    k.set("BarMode", 1); bars(false);                                         // the marks go: "Dead" for the card
    lock(true); k.set("Health", 0.01);
    // It falls. The card (Combat_Shared) says it is over.
    yield* k.play("death", { from: wasDown ? 3 : 0, to: 7 });
    k.set("CardState", 1); k.sfx("assets/Sfx/posture_broken.mp3", 80);
    yield* k.wait(2.4);
    // Then it rises, the card is cut in half, and the lights go.
    k.set("CardState", 2); k.sfx("assets/Sfx/judgement_cut.wav", 60);
    yield* k.play("rise"); k.facePlayer();
    yield* k.wait(0.5);
    yield* speak("The Shade", "Did you think it was your strength?");
    yield* speak("The Shade", "It was always mine.", 0.2);
    // The drain: arms up, the player's strength streams across.
    k.set("CardState", 0);
    let spin = 0;
    const flow = drain(3.2);
    for (let r = flow.next(); !r.done; r = flow.next()) { spin += k.dt; k.show("cast", Math.floor(spin / 0.12) % 8); yield; }
    steal();
    k.set("TrueForm", 1); k.set("Lives", 1); k.set("Health", k.num("MaxHealth")); k.set("Posture", 0);
    k.sfx("assets/Sfx/deflect_clash_lower_echo.wav", 80);
    yield* k.wait(0.6);
    k.set("BarMode", 0); lock(false);                                         // the last mark comes up, under its true name
    k.facePlayer(); k.invuln(false); dodgeEvery = 3; dodgeCount = 0;
  }

  // ---- The director ----------------------------------------------------------------------------------------------------
  const ROT = { 1: ["combo", "lunge", "roll", "combo"], 2: ["combo", "lunge", "combo", "roll", "lunge"], 3: ["combo", "lunge", "roll", "lunge", "combo", "roll"] };
  function* director() {
    if (k.state === "Intro") yield* intro();
    if (k.debugIdle) { k.setState("DebugIdle"); k.facePlayer(); yield* k.idleFor(0.1); return; }   // debug idle (Numpad 0): no moves of its own, only the one a debug key starts
    k.setState("Neutral"); k.facePlayer();
    yield* k.idleFor(byPhase(0.4, 0.25, 0.18));
    const list = ROT[phase()]; let pick = list[rot++ % list.length];
    k.setFlag("WillDodgeHit", false);
    if (pick === "combo") yield* combo();
    else if (pick === "lunge") yield* lunge();
    else if (pick === "roll") yield* rollThrough();
    yield* k.idleFor(byPhase(0.5, 0.3, 0.2));
  }

  restore();
  const moves = { combo, lunge, roll: rollThrough, dodge, stagger, lifeLost };
  return {
    director, idle, died, lifeLost, stunned, recover, stagger, dodge, moves,
    canStagger: s => ["Neutral", "Combo", "Lunge"].indexOf(s) >= 0,
    cleanup() { k.o.hide(false); },
    // Dodge decision, the Leaf Ranger's way: every DodgeEvery-th swing near it (2 to 4, re-rolled after each dodge) is dodged by a roll back, so the player can't count it out.
    watch(F) {
      if (F && F.hit) k.setFlag("JustHitByPlayer", false);
      if (k.pflag("AttackPressed") && k.realDist() < 230 && k.state === "Neutral" && !k.flag("WillDodgeHit") && !k.flag("Invulnerable") && k.t - lastDodge >= k.num("DodgeCooldown")) {
        dodgeCount++;
        if (dodgeCount >= dodgeEvery) { k.setFlag("WillDodgeHit", true); dodgeCount = 0; dodgeEvery = Math.floor(k.rand(2, 5)); wantDodge = k.t; }
      }
      if (k.flag("WillDodgeHit") && k.t - wantDodge > 1.2 && k.state !== "Dodge") k.setFlag("WillDodgeHit", false);
    }
  };
}
