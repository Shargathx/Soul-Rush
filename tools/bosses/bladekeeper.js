// The Bladekeeper: a blade dancer in metal and shadow, two lives. Its script, joined to tools/bosses/kit.js by tools/bosses/build.js.
// Everything tunable is a variable on the Bladekeeper object (tools/bosses/bladekeeper.def.js), so a playtest can change it in the editor.
//
// Life 1: slash combos, a thrown knife, a roll through the player, a guard that punishes mashing, a diving strike.
// Life 2 adds a third slash to the combo and a fan of three knives, plants blade traps and cuts the blade garden: the ground
// erupts in blades for a wide stretch around her. Each life is a phase.
//
// How it fights fair: every attack holds a wind-up pose you can read and is a hitbox you can deflect (a deflect adds posture to
// her). The roll, the dive and the garden are best avoided by rolling too; the garden is the one that makes you move.
function bladekeeperAI(k) {
  const lives = () => Math.round(k.num("Lives")), phase = () => (lives() <= 1 ? 2 : 1);
  const byPhase = (a, b) => (phase() === 1 ? a : b);
  const dmg = n => k.num(n);
  const BODY = { dx: -50, w: 140, dy: -100, h: 100 };
  const swish = () => k.sfxPick(["assets/Sfx/sword_swing_01.wav", "assets/Sfx/swing_2_lower.mp3", "assets/Sfx/SwordSwing_1.wav"], 50);
  const clang = () => k.sfx("assets/Sfx/sword_clash_01.wav", 60);
  const bars = hide => { for (const n of ["Enemy_HP_Bar", "Enemy_Posture_Bar"]) for (const b of k.scene.getObjects(n)) b.hide(hide); };
  const clamp = x => Math.max(k.CFG.minX, Math.min(k.CFG.maxX, x));
  const traps = [];
  const GUARD_CHANCE = [0.10, 0.25, 0.55, 0.85], GUARDABLE = ["Neutral", "Combo", "Throw", "Trap"];
  let hitStreak = 0, lastHitT = -99, dodgeCount = 0, dodgeEvery = 3, lastDodge = -99, wantDodge = 0, rot = 0;

  // ---- Pieces ---------------------------------------------------------------------------------------------------------
  function* approach(stop, max) { yield* k.walkTo(k.px, k.num("RunSpeed") * byPhase(1, 1.15), "run", stop, max); }
  // A hit box in front of her blade. dy is up from her feet; the sword swings at chest height.
  const blade = (damage, w, dy, h, life, extra) => Object.assign({ dmg: damage, dx: 10, w: w || 125, dy: dy === undefined ? -118 : dy, h: h || 80, life: life || 0.15 }, extra || {});
  // One slash animation: hold the wind-up pose (the tell), then play it, a hitbox on each frame in `hits`.
  function* slash(anim, windup, hits, more) {
    const frames = Object.keys(hits).map(Number).sort((a, b) => a - b), first = frames[0];
    let at = 0, from = 1, wound = false;                      // at: the next hit still to come
    const coming = (i, secs) => k.telegraph(secs, more || i + 1 < frames.length);
    const on = {};
    frames.forEach((f, i) => { on[f] = () => { at = i + 1; k.hitbox(hits[f]); if (i + 1 < frames.length) coming(i + 1, k.duration(anim, f, frames[i + 1] - 1)); }; });
    coming(0, windup + (first > 1 ? k.duration(anim, 1, first - 1) : 0));
    for (;;) {
      try {
        if (!wound) {
          k.facePlayer(); yield* k.hold(anim, 0, windup); swish();
          wound = true;
        }
        yield* k.play(anim, { from, on }); return;
      } catch (e) {                                           // a Pistol parry: reel, then play on past the blow that was shot
        if (e !== k.REEL) throw e;
        const f = frames[at]; if (f !== undefined) delete on[f];
        yield* k.reel("hit");
        if (++at >= frames.length) return;
        from = f + 1; wound = true; coming(at, k.duration(anim, from, frames[at] - 1));
      }
    }
  }
  // The roll plays as the pack made it: its 7 frames at their own speed, over the whole slide, with nothing else shown before it
  // (a held first frame, or another animation, made the start look jerky).
  const ROLL_TIME = 0.35;
  const rollFrame = u => k.show("roll", Math.min(6, Math.floor(u * 7)));
  const step = px => k.glide(clamp(k.x + k.facing * px), 0.1, "out", u => k.show("run", Math.floor(u * 4)));

  // ---- Moves ---------------------------------------------------------------------------------------------------------
  // Combo: two slashes (three in life 2), stepping in between. The last is a rising cut that reaches higher.
  function* combo() {
    k.setState("Combo");
    yield* approach(135, 1.8); if (k.dist() > 320) return;
    const w = byPhase(0.42, 0.3), D = dmg("SlashDamage");
    yield* slash("atk1", w, { 1: blade(D) }, true);
    yield* k.wait(byPhase(0.16, 0.1));                       // hold the end of the first slash a moment: the tell that a second is coming
    yield* step(36);
    yield* slash("atk2", w * 0.65, { 1: blade(D), 4: blade(D, 135) }, phase() === 2);
    if (phase() === 2) { yield* step(30); yield* slash("atk3", w * 0.7, { 1: blade(D), 8: blade(D, 140, -126, 90), 12: blade(dmg("FinisherDamage"), 150, -150, 140) }); }
    yield* k.idleFor(byPhase(0.7, 0.45));
  }
  // Throw: a knife at her own height, flying straight. Life 2: three, one after another (each takes its own deflect).
  function* throwKnife() {
    k.setState("Throw"); k.facePlayer();
    const n = byPhase(1, 3);
    for (let i = 0; i < n; i++) {
      k.facePlayer();
      k.telegraph(k.duration("cast", 0, 1) / (i ? 1.4 : 1));
      yield* k.play("cast", { speed: i ? 1.4 : 1, on: { 2: () => {
        k.sfxPick(["assets/Sfx/dashswoosh.mp3"], 40);
        k.shoot({ x: k.x + k.facing * 64, y: k.y - 78, vx: k.facing * k.num("KnifeSpeed"), vy: 0, dmg: dmg("ThrowDamage"), anim: "Fly", scale: 3, flip: k.facing < 0, life: 3 });
      } } });
      // Between knives she hops back, so the fan of three comes from three places.
      if (i < n - 1) yield* k.arc(clamp(k.x - k.facing * 90), 60, 0.3, u => k.show(u < 0.5 ? "jumpUp" : "jumpDown", Math.min(2, Math.floor((u < 0.5 ? u * 2 : (u - 0.5) * 2) * 3))));
    }
    yield* k.idleFor(byPhase(0.7, 0.4));
  }
  // Roll through the player and cut from behind. The roll has i-frames; the cut after it has the usual tell, just short.
  function* rollThrough() {
    k.setState("Roll"); k.facePlayer();
    const dir = k.dirToPlayer(), to = clamp(k.px() + dir * 150);
    k.invuln(true);
    yield* k.glide(to, ROLL_TIME, "inout", rollFrame);
    k.invuln(false); k.facePlayer();
    yield* slash("atk1", byPhase(0.3, 0.2), { 1: blade(dmg("SlashDamage")) });
    yield* k.idleFor(0.5);
  }
  // Guard (the armor): the blade across her body. Nothing hurts her while it is up. She only raises it in answer to being hit: after the
  // 1st hit that connects there is a 10% chance, after the 2nd 25%, the 3rd 55%, the 4th or later 85% (GUARD_CHANCE; the count restarts
  // after a guard or 5 s without a hit). If you swing at her while it is up she answers at once; if you don't, she lowers it and lunges.
  // Standing off and deflecting is the way to beat it.
  function* guard(reactive) {
    k.setState("Guard");
    if (!reactive) yield* approach(240, 1.5);
    k.facePlayer();
    yield* k.play("defend", { to: 1 });
    k.invuln(true);
    let t = 0, struck = false; const hold = byPhase(1.2, 0.95);
    while (t < hold) {
      yield; t += k.dt; k.show("defend", 2 + (Math.floor(t * 8) % 8));
      if (k.pflag("IsAttacking") && k.realDist() < 240) { struck = true; break; }
    }
    k.invuln(false);
    if (struck) {
      clang(); k.facePlayer();
      const s = k.scene.createObject("Deflect_Spark"); if (s) { s.setPosition(k.x + k.facing * 56, k.y - 80); s.setAnimationIndex(Math.floor(Math.random() * 3)); s.setBlendMode(1); }
      yield* slash("atk2", 0.1, { 1: blade(dmg("CounterDamage")), 4: blade(dmg("CounterDamage"), 135) });
    } else {
      yield* k.play("defend", { from: 10 });
      yield* step(110);
      yield* slash("atk1", 0.25, { 1: blade(dmg("SlashDamage")) });
    }
    yield* k.idleFor(0.5);
  }
  // Air strike: back-flips away and up, hangs a moment (the tell), then dives at where the player stood, blade first.
  function* airStrike() {
    k.setState("Air"); k.facePlayer();
    const H = 250, x0 = k.x, x1 = clamp(k.x - k.facing * 250);
    let t = 0; k.air = true;
    while (t < 0.5) { yield; t += k.dt; const u = Math.min(1, t / 0.5); k.x = x0 + (x1 - x0) * u; k.y = k.CFG.ground - H * Math.sin(u * Math.PI / 2); k.show("jump", 1 + Math.min(8, Math.floor(u * 9))); }
    k.facePlayer(); t = 0;
    const hang = byPhase(0.55, 0.4);
    k.telegraph(hang + 0.34);                                // the dive's end
    while (t < hang) { yield; t += k.dt; k.show("airAtk", t < hang * 0.5 ? 0 : 1); k.y = k.CFG.ground - H + Math.sin(t * 14) * 4; k.facePlayer(); }
    const sx = k.x, sy = k.y, tx = clamp(k.px() + k.facing * -10), dur = 0.34;
    swish(); const box = k.hitbox(Object.assign({ dmg: dmg("DiveDamage"), life: dur + 0.15, passDecoy: true }, BODY));   // she dives at a Decoy, but is not confused by it (the user's call)
    t = 0;
    while (t < dur) { yield; t += k.dt; const u = Math.min(1, t / dur); k.x = sx + (tx - sx) * u; k.y = sy + (k.CFG.ground - sy) * u * u; k.show("airAtk", 2 + Math.min(3, Math.floor(u * 4))); }
    k.x = tx; k.y = k.CFG.ground; k.air = false;
    yield* k.hold("airAtk", 6, 0.12); k.dropHit(box);
    yield* k.hold("airAtk", 7, 0.12);
    yield* k.play("jump", { from: 16 });
    yield* k.idleFor(byPhase(0.6, 0.4));
  }
  // Trap: she hops and slams a knife into the floor at the player's feet. It arms, then goes off as a fan of blades when he
  // is close or when its time is up. Life 2 sets two. They stay while she fights on.
  function* trap() {
    k.setState("Trap"); k.facePlayer();
    const n = byPhase(1, 2);
    for (let i = 0; i < n; i++) {
      k.facePlayer();
      const spot = clamp(k.px() + (i ? (Math.random() < 0.5 ? -1 : 1) * 230 : 0));
      yield* k.play("trapCast", { speed: i ? 1.3 : 1, on: { 3: () => launchTrap(spot) } });
    }
    yield* k.idleFor(byPhase(0.8, 0.5));
  }
  function launchTrap(x) {
    const fx = k.spawnFx("Bladekeeper_Trap", k.x, k.y - 90); if (!fx) return;
    fx.o.setScale(3); fx.o.setAnimationName("Throw"); fx.o.setAnimationFrame(0); fx.o.pauseAnimation();
    traps.push({ fx, x0: k.x + k.facing * 40, y0: k.y - 120, x1: x, t: 0, mode: "fly", boom: 0 });
  }
  // The blade garden (life 2): she drives her blade into the floor, holds it there (a long, readable tell, the ground glints),
  // and blades burst out of the floor all around her.
  function* garden() {
    k.setState("Garden"); k.facePlayer();
    yield* approach(210, 1.6);
    k.facePlayer();
    k.telegraph(k.duration("special", 0, 2) / 0.9 + 0.55);
    yield* k.play("special", { to: 2, speed: 0.9 });
    yield* k.wait(0.55);                                   // the pause: the blade is in the floor, nothing has happened yet
    swish(); clang();
    yield* k.play("special", { from: 3, to: 8, on: { 3: () => k.hitbox({ dmg: dmg("GardenDamage"), dx: -205, w: 410, dy: -118, h: 118, life: 0.5, follow: false, x: k.x - 205, directional: 0, shared: true }) } });
    yield* k.play("special", { from: 9 });
    yield* k.idleFor(0.9);                        // the garden leaves her open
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
  // A life is gone: staggered, then she leaps to the far side of the arena and holds the guard pose a moment. No hits meanwhile.
  function* lifeLost(wasDown) {
    k.invuln(true); k.clearShots(); k.set("Posture", 0); k.setFlag("IsPostureBroken", false); clearTraps();
    if (wasDown) yield* k.play("rise"); else yield* k.play("hit"); // up from the kneel, or staggered
    const to = k.px() < 640 ? k.CFG.maxX - 120 : k.CFG.minX + 120;
    yield* k.arc(to, 220, 0.95, u => k.show("jump", Math.min(19, Math.floor(u * 20))));
    k.facePlayer(); yield* k.play("defend");
    k.invuln(false); dodgeEvery = 3; dodgeCount = 0;
  }
  function* died(held) {
    k.invuln(true); k.clearShots(); clearTraps(); bars(true);
    k.sfx("assets/Sfx/body_fall_01.wav", 55);
    yield* k.play("death", { from: held ? 5 : 0 });
    while (true) { k.show("death", 11); yield; }
  }
  function* idle() { k.clearHits(); while (true) yield* k.play("idle"); }
  function* intro() {
    k.invuln(true); k.facePlayer();
    yield* k.play("idle", { loops: 3, speed: 0.8 });       // she stands there, scarf moving, as if you were not worth drawing for
    k.facePlayer(); yield* k.play("defend", { to: 1 }); yield* k.wait(0.35); yield* k.play("defend", { from: 10 }); // then the guard salute
    k.invuln(false);
  }
  function clearTraps() { for (const t of traps.splice(0)) k.dropFx(t.fx); }

  // ---- The director ----------------------------------------------------------------------------------------------------
  const ROT = { 1: ["combo", "throw", "roll", "combo", "air", "throw"], 2: ["trap", "combo", "garden", "throw", "roll", "air", "trap", "garden", "combo"] };
  function* director() {
    if (k.state === "Intro") { k.setState("Intro"); yield* intro(); }
    if (k.debugIdle) { k.setState("DebugIdle"); k.facePlayer(); yield* k.idleFor(0.1); return; }   // debug idle (Numpad 0): no moves of her own, only the one a debug key starts
    k.setState("Neutral"); k.facePlayer();
    yield* k.idleFor(byPhase(0.4, 0.22));
    const list = ROT[phase()]; let pick = list[rot++ % list.length];
    if (k.dist() < 120 && pick === "throw") pick = "combo"; // crowded: a knife would be wasted
    k.setFlag("WillDodgeHit", false);
    if (pick === "combo") yield* combo();
    else if (pick === "throw") yield* throwKnife();
    else if (pick === "roll") yield* rollThrough();
    else if (pick === "guard") yield* guard();
    else if (pick === "air") yield* airStrike();
    else if (pick === "trap") yield* trap();
    else if (pick === "garden") yield* garden();
    yield* k.idleFor(byPhase(0.5, 0.3));
  }

  // ---- Traps, each frame ------------------------------------------------------------------------------------------------
  function tickTraps() {
    for (const t of traps.slice()) {
      const o = t.fx.o;
      if (t.mode === "fly") {
        t.t += k.dt; const u = Math.min(1, t.t / 0.45);
        o.setPosition(t.x0 + (t.x1 - t.x0) * u, t.y0 + (k.CFG.ground - t.y0) * u - 90 * Math.sin(u * Math.PI));
        if (u >= 1) { t.mode = "armed"; t.t = 0; o.setPosition(t.x1, k.CFG.ground); o.setAnimationName("Land"); o.setAnimationFrame(0); }
      } else if (t.mode === "armed") {
        t.t += k.dt; o.setAnimationFrame(Math.min(2, Math.floor(t.t / 0.1)));
        // Blinks while it waits, so it can be seen against the floor; the last half second it blinks fast.
        const late = t.t > k.num("TrapLife") - 0.5; o.hide(Math.floor(t.t * (late ? 16 : 5)) % 2 === 1 && t.t > 0.5);
        if (t.t >= k.num("TrapArm") && (Math.abs(k.realX() - t.x1) < 95 || t.t >= k.num("TrapLife"))) {
          t.mode = "boom"; t.t = 0; o.hide(false); o.setAnimationName("Detonate"); o.setAnimationFrame(0);
          k.sfx("assets/Sfx/stab_flesh_01.wav", 55);
          k.hitbox({ passDecoy: true, dmg: dmg("TrapDamage"), dx: 0, w: 250, dy: -125, h: 125, life: 0.25, follow: false, x: t.x1 - 125, directional: 0 });
        }
      } else if (t.mode === "boom") {
        t.t += k.dt; o.setAnimationFrame(Math.min(4, Math.floor(t.t / 0.06)));
        if (t.t > 0.4) { traps.splice(traps.indexOf(t), 1); k.dropFx(t.fx); }
      }
    }
  }

  // Mercy (the player held E at her last kneel): she rises and hops back, the two walk up to each other, WIND UP (a held coil, from their own
  // animations) and lunge at each other. Just BEFORE they meet (CUT px apart, still coiled), a comic panel of the fist bump (Bladekeeper_FistBump, drawn by tools/fx/fist_bump.js) snaps
  // over THE TWO OF THEM, on the UI layer, and covers them (the strike poses are not a real fist bump: the panel is what shows it). It follows
  // them through the mercy camera. Her line comes up above it, and LINE_HOLD seconds later the screen fades to black and the hub loads. Nothing
  // can hurt either of them meanwhile.
  const LINE = "You son of a wonderful mother, I'm in.", APART = 280, READY = 130, CUT = 112, MEET = 80, WALK = 130, WIND_UP = 0.5, LUNGE = 0.18, PICTURE_HOLD = 0.5, LINE_HOLD = 1.5, FADE = 1.2;
  // The panel: its pop (from this size down to 1); what it is centred on (lead: world px from his centre toward her, the middle of the two strike
  // poses; rise: above the floor); the screen limits of its middle, which keep it on screen; and how far above its middle her line sits.
  const PANEL = { from: 1.22, pop: 0.12, lead: 55, rise: 40, minX: 390, maxX: 890, minY: 250, maxY: 535, line: 215 };
  // The wind-up and the strike, as [animation, frame]. His attack frames are held still: Player_Attack_One stops on its third frame, because on its
  // last one Player_Movement would take the swing as over and put him back to idle.
  const HER_COIL = ["cast", 0], HER_STRIKE = ["atk1", 3], HIS_COIL = ["Player_Attack_Two", 1], HIS_STRIKE = ["Player_Attack_One", 2];
  function* spared() {
    k.invuln(true); k.clearAll();
    const P = k.player(), prun = n => { if (P.getAnimationName() !== n) P.setAnimationName(n); P.playAnimation(); };
    yield* k.hold("kneel", k.CFG.anims.kneel.n - 1, 0.6);
    k.face(k.dirToPlayer());
    yield* k.play("rise", { speed: 0.8 });
    // The panel. Where it goes: over the two of them as the screen shows them, through the mercy camera (Combat_Shared leaves it in scene.__mercyView).
    const spot = () => {
      const cam = k.scene.__mercyView || { x: 640, y: 360, zoom: 1 };
      const his = P ? P.getCenterXInScene() : k.x, toHer = k.x >= his ? 1 : -1;
      const within = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
      return { x: within(640 + (his + toHer * PANEL.lead - cam.x) * cam.zoom, PANEL.minX, PANEL.maxX), y: within(360 + (k.CFG.ground - PANEL.rise - cam.y) * cam.zoom, PANEL.minY, PANEL.maxY) };
    };
    let picture = null, box = null, said = null, cutAt = 0;
    const follow = () => {                                                          // every frame the panel is up: its place, its pop, her line
      const at = spot(), t = k.t - cutAt;
      if (picture) { picture.o.setPosition(at.x, at.y); picture.o.setScale(t >= PANEL.pop ? 1 : PANEL.from + (1 - PANEL.from) * (t / PANEL.pop)); }
      for (const o of [box, said]) if (o) { o.x = at.x; o.y = at.y - PANEL.line; }
    };
    const cut = () => {
      const at = spot(); cutAt = k.t; picture = k.spawnFx("Bladekeeper_FistBump", at.x, at.y);
      if (picture) { picture.o.setLayer("UI"); picture.o.setZOrder(1500000); }
      follow(); k.sfx("assets/Sfx/sword_clash_01.wav", 38);
    };
    if (P) {
      // Room for the walk: she hops back to APART px from him. With a wall behind her she gets as far as it allows, and he steps back for the rest.
      const dir = P.getCenterXInScene() > k.x ? -1 : 1;                         // dir: from him to her (1: she is on his right)
      const herX = clamp(P.getCenterXInScene() + dir * APART), hisX = herX - dir * APART;
      if (Math.abs(herX - k.x) > 1) yield* k.arc(herX, 90, 0.55, u => k.show("jump", Math.min(19, Math.floor(u * 20))));
      const moveHim = (tx, speed) => { const d = tx - P.getCenterXInScene(); if (Math.abs(d) <= 1) return false; P.flipX(d < 0); P.setX(P.getX() + Math.sign(d) * Math.min(Math.abs(d), speed * k.dt)); prun("Player_Run"); return true; };
      for (let t = 0; t < 3 && moveHim(hisX, 330); t += k.dt) { k.show("idle", 0); yield; }
      k.face(-dir); P.flipX(dir < 0); prun("Player_Idle");
      yield* k.idleFor(0.3);
      // A few steps towards each other, stopping just short (READY px apart), halfway.
      const mid = (k.x + P.getCenterXInScene()) / 2, a = k.CFG.anims.run;
      let f = 0, ft = 0;
      for (let t = 0; t < 4; t += k.dt) {
        const hers = mid + dir * READY / 2 - k.x, walking = moveHim(mid - dir * READY / 2, WALK);
        if (Math.abs(hers) <= 1 && !walking) break;
        k.x = k.x + Math.sign(hers) * Math.min(Math.abs(hers), WALK * k.dt);
        ft += k.dt; if (ft >= k.frameTime("run", f)) { ft = 0; f = (f + 1) % a.n; }
        k.show("run", f); yield;
      }
      P.flipX(dir < 0);
      const pose = ([n, f]) => { if (P.getAnimationName() !== n) P.setAnimationName(n); P.pauseAnimation(); P.setAnimationFrame(f); };   // held every frame
      // The wind-up: both coil, and hold it.
      for (let t = 0; t < WIND_UP; t += k.dt) { pose(HIS_COIL); k.show(HER_COIL[0], HER_COIL[1]); yield; }
      // The lunge into each other: they dash in still coiled (the strike poses reach past each other long before the two meet, so they are only
      // ever shown under the panel). CUT px apart the panel cuts in, and the rest of the lunge happens under it.
      const hers0 = k.x, his0 = P.getCenterXInScene();
      for (let t = 0; t < LUNGE;) {
        t += k.dt; const u = Math.min(1, t / LUNGE), e = u * u;
        k.x = hers0 + (mid + dir * MEET / 2 - hers0) * e; P.setX(P.getX() + (his0 + (mid - dir * MEET / 2 - his0) * e - P.getCenterXInScene()));
        if (!picture && Math.abs(k.x - P.getCenterXInScene()) <= CUT) cut(); else follow();
        const [his, hers] = picture ? [HIS_STRIKE, HER_STRIKE] : [HIS_COIL, HER_COIL];
        pose(his); k.show(hers[0], hers[1]); if (u < 1) yield;
      }
    }
    if (!picture) cut();
    // The two stay frozen in the strike under the panel.
    const frozen = function* (s, each) { for (let t = 0; t < s; t += k.dt) { if (P) { if (P.getAnimationName() !== HIS_STRIKE[0]) P.setAnimationName(HIS_STRIKE[0]); P.pauseAnimation(); P.setAnimationFrame(HIS_STRIKE[1]); } k.show(HER_STRIKE[0], HER_STRIKE[1]); follow(); if (each) each(t); yield; } };
    let top = null;
    try { if (typeof PIXI !== "undefined") top = k.scene.getLayer("UI").getRenderer().getRendererObject(); } catch (e) { /* no renderer */ }
    yield* frozen(PICTURE_HOLD);
    if (top) {
      box = new PIXI.Graphics(); box.beginFill(0x05070c, 0.82); box.drawRoundedRect(-340, -33, 680, 66, 8); box.endFill(); box.zIndex = 1600000; top.addChild(box);
      said = new PIXI.Text(LINE, { fontFamily: "Georgia, serif", fontSize: 28, fill: 0xf2ead8 });
      if (said.anchor) said.anchor.set(0.5); said.zIndex = 1600001; top.addChild(said);
      follow();
    }
    yield* frozen(LINE_HOLD);
    let black = null;
    if (top) { black = new PIXI.Graphics(); black.beginFill(0x000000, 1); black.drawRect(-100, -100, 1500, 900); black.endFill(); black.zIndex = 2000000; black.alpha = 0; top.addChild(black); }
    yield* frozen(FADE, t => { if (black) black.alpha = Math.min(1, t / FADE); });
    if (black) black.alpha = 1;
    k.scene.__blackedOut = true;                           // the screen is black: the victory event goes straight to the hub, with no second wait and fade
    k.finished = true; k.o.deleteFromScene(k.scene);      // not k.finish(): the picture stays up under the black until the hub loads
  }

  const moves = { combo, throw: throwKnife, roll: rollThrough, guard: () => guard(false), air: airStrike, trap, garden, dodge, stagger, lifeLost };
  return {
    director, idle, died, lifeLost, stunned, recover, stagger, dodge, moves, spared,
    canStagger: s => ["Neutral", "Combo", "Throw", "Guard"].indexOf(s) >= 0,
    cleanup() { k.o.hide(false); },
    tick() { tickTraps(); },
    // Dodge decision, the Leaf Ranger's way: every DodgeEvery-th swing near her (2 to 4, re-rolled after each dodge) is dodged by a
    // roll back, so the player can't count it out.
    watch(F) {
      if (F && F.hit) {                                   // a player hit connected: maybe raise the guard
        k.setFlag("JustHitByPlayer", false);
        if (k.t - lastHitT > 5) hitStreak = 0;
        lastHitT = k.t; hitStreak++;
        if (GUARDABLE.indexOf(k.state) >= 0 && Math.random() < GUARD_CHANCE[Math.min(hitStreak, GUARD_CHANCE.length) - 1]) {
          hitStreak = 0; k.interrupt((function* () { yield* guard(true); })(), "Guard");
        }
      }
      if (k.pflag("AttackPressed") && k.realDist() < 230 && k.state === "Neutral" && !k.flag("WillDodgeHit") && !k.flag("Invulnerable") && k.t - lastDodge >= k.num("DodgeCooldown")) {
        dodgeCount++;
        if (dodgeCount >= dodgeEvery) { k.setFlag("WillDodgeHit", true); dodgeCount = 0; dodgeEvery = Math.floor(k.rand(2, 5)); wantDodge = k.t; }
      }
      if (k.flag("WillDodgeHit") && k.t - wantDodge > 1.2 && k.state !== "Dodge") k.setFlag("WillDodgeHit", false);
    }
  };
}
