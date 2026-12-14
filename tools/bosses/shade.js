// The Shade: the player's own shadow (docs/design-shade.md), three lives. Its script, joined to tools/bosses/kit.js by tools/bosses/build.js.
// Everything tunable is a variable on the Shade object (tools/bosses/shade.def.js), so a playtest can change it in the editor.
//
// Lives 3 and 2 are the visible Shade: a base moveset of combos and a lunge (only from range), a wraith dash that closes a gap from time to time, plus an attack borrowed from
// each power the player has equipped (cinder blade: flame waves; requiem: a long-telegraphed wide cut; poison stab: gloom bolts that lock the player's posture; decoy: phantoms
// that strike in turn; berserk: a rage; blood pact: it pays HP for a rush of lunges). Every 1 to 3 swings the player makes near it, it REACTS (Combat_Shared cancels the swing):
// most often a parry (the Sekiro way: a deflect, then a counter at once, so a player who swings again is hit), otherwise a wraith dash out of the way. When the second life goes
// it FAKES its defeat (the Samurai's ENEMY DEFEATED card), rises, drains the player of every brand power (the loadout, the passives, the brand's HP cost) and fights on as the
// shadow within, with the last life and every one of those powers. Winning ends the game (the ending is at the bottom of this file).
// How it fights fair: every attack holds a wind-up pose you can read and is a hitbox you can deflect.
function shadeAI(k) {
  const lives = () => Math.round(k.num("Lives")), phase = () => (lives() >= 3 ? 1 : lives() === 2 ? 2 : 3);
  const byPhase = (a, b, c) => (phase() === 1 ? a : phase() === 2 ? b : (c === undefined ? b : c));
  let rageUntil = -1, lockLeft = 0, lockHeld = 0, known = null, lastWraith = -99;
  const raging = () => k.t < rageUntil;
  const dmg = n => k.num(n) * (raging() ? 1.2 : 1);
  const fast = x => x * (raging() ? 0.7 : 1);              // berserk: every wind-up is shorter
  const swish = () => k.sfxPick(["assets/Sfx/sword_swing_01.wav", "assets/Sfx/swing_2_lower.mp3", "assets/Sfx/SwordSwing_1.wav"], 50);
  const clang = () => k.sfx("assets/Sfx/sword_clash_01.wav", 60);
  const bars = hide => { for (const n of ["Enemy_HP_Bar", "Enemy_Posture_Bar"]) for (const b of k.scene.getObjects(n)) b.hide(hide); };
  const clamp = x => Math.max(k.CFG.minX, Math.min(k.CFG.maxX, x));
  const G = () => k.scene.getGame().getVariables();
  // Whatever the player was doing when the fakeout began (a roll, a lunge, a swing, a deathblow's run) must not carry on while he is held, or push him on when he is let go: every
  // action flag and drift is cleared (the petal step's release does the same), and the platformer behaviour's own speed is zeroed.
  function calm() {
    const Q = k.player(); if (!Q) return;
    const pv = Q.getVariables();
    for (const n of ["IsAttacking", "IsRolling", "IsDeflecting", "IsLunging", "IsHurt", "AllowCombo", "RollQueued", "DeflectQueued"]) if (pv.has(n)) pv.get(n).setBoolean(false);
    for (const n of ["ComboStep", "LungeLeft", "KnockLeft"]) if (pv.has(n)) pv.get(n).setNumber(0);
    const pb = Q.getBehavior && Q.getBehavior("PlatformerObject"); if (pb && pb.setCurrentSpeed) pb.setCurrentSpeed(0);
  }
  let lockPlayer = false;                                   // the player's controls stay locked all through the fakeout (tick() locks them every frame: the player's own deathblow finishing gives them back in Combat_Shared)
  let held = null;                                          // the player held where he stands during the fakeout: { x, hit } (hit: in his Player_Hit pose), applied in tick()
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
  // Space skips the line being said (`during` runs each frame it is up, to hold a pose). A skipped line goes at once, with no pause after it.
  const input = () => (gdjs && gdjs.evtTools && gdjs.evtTools.input) || null;
  const skipped = () => { const i = input(); return !!i && i.wasKeyJustPressed(k.scene, "Space"); };
  function* speak(who, text, extra, during) {
    say(who, text);
    let skip = false;
    for (let t = 0, d = 1.3 + text.length * 0.045 + (extra || 0); t < d && !skip; t += k.dt) { if (during) during(); yield; skip = skipped(); }
    hush();
    for (let t = 0; t < 0.25 && !skip; t += k.dt) { if (during) during(); yield; skip = skipped(); }
  }
  // The tell of an attack that can be deflected: a YELLOW glint at the Shade's eye (the Eye point of its frame) while the wind-up pose is held. No sliding, no tint: the glint is the only warning.
  // The glint is the Cat's pixel-art Yellow one (object Shade_Glint, tools/fx/cat_glint.js), played once over the wind-up (its speed is stretched to `secs`, so it peaks
  // midway and has shrunk away as the swing starts). The kit removes it with the other fx when the fight ends; cleanup() drops it if the move is cut off.
  // The red warning (the Samurai's grab warning symbol): above one whose attack cannot be deflected, only dodged.
  let warnFx = null, noDeflectUntil = -1;
  function warnOn(x, topY) { warnOff(); warnFx = k.spawnFx("Shade_Warning", x - 25, topY - 50); if (warnFx) { warnFx.o.setAnimationName("Warning"); warnFx.o.setScale(2.5); warnFx.o.setPosition(x - 25, topY - 50); if (warnFx.o.setZOrder && k.o.getZOrder) warnFx.o.setZOrder(k.o.getZOrder() + 2); } }
  function warnOff() { if (warnFx) { k.dropFx(warnFx); warnFx = null; } }
  let glint = null, marks = null;                             // the glint being shown, and the Graphics of a move's floor marking (cleanup() removes both if the move is cut off)
  // opt: show() holds the pose (default: this frame of the Shade), eye() where the glint is (default: the Shade's Eye point), extra(g, u) draws more (Requiem's floor strip; u is 0 to 1).
  function* tell(secs, anim, frame, opt) {
    opt = opt || {};
    const e0 = opt.eye ? opt.eye() : k.point("Eye");
    glint = k.fxOnce("Shade_Glint", "Yellow", e0[0], e0[1]);
    if (glint) glint.once.dt = Math.max(0.01, secs / glint.once.n);
    let root = null; if (opt.extra) { try { root = typeof PIXI !== "undefined" ? k.scene.getLayer("").getRenderer().getRendererObject() : null; } catch (e) { root = null; } }
    const g = root ? new PIXI.Graphics() : null; if (g) { g.zIndex = 940000; root.addChild(g); marks = g; }
    for (let t = 0; t < secs; t += k.dt) {
      if (opt.show) opt.show(); else k.show(anim, frame);
      if (glint) { const e = opt.eye ? opt.eye() : k.point("Eye"); glint.o.setPosition(e[0], e[1]); }
      if (g) { g.clear(); opt.extra(g, Math.min(1, t / secs)); }
      yield;
    }
    if (g) { g.destroy(); marks = null; }
    if (glint) { k.dropFx(glint); glint = null; }
  }

  // ---- Pieces ---------------------------------------------------------------------------------------------------------
  function* approach(stop, max) { yield* k.walkTo(k.px, k.num("RunSpeed") * byPhase(1, 1.1, 1.2), "run", stop, max); }
  // A hit box in front of its blade. dy is up from its feet; the sword swings at chest height.
  const blade = (damage, w, dy, h, life, extra) => Object.assign({ dmg: damage, dx: 15, w: w || 125, dy: dy === undefined ? -100 : dy, h: h || 85, life: life || 0.15 }, extra || {});
  // One slash animation, a hitbox on each frame in `hits`: the wind-up pose is held for `windup` s with the yellow glint at its eye (the tell), then the swing, on the spot:
  // the Shade does not move with its attacks (it used to slide through the player). Chained swings use short wind-ups, so the combo flows.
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
          k.facePlayer();
        yield* tell(windup, anim, 0);
        swish();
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
  // Close the distance to the player until his centre is within `reach` px (a dash that landed long, or a player who backed off), so the next swing can connect.
  function* closeIn(reach) {
    k.facePlayer(); const d = k.dist();
    if (d > reach) yield* k.glide(clamp(k.x + k.dirToPlayer() * (d - reach)), Math.min(0.16, 0.05 + (d - reach) / 2400), "out", u => k.show("run", Math.floor(u * 4) % 10));
  }
  const ROLL_TIME = 0.4, WRAITH_BACK = 300, WRAITH_IN = 340, LUNGE_MAX = 440, LUNGE_MIN = 320;      // how far a wraith dash and a lunge can go: fixed lengths, never across the arena. A lunge is for RANGE: never from closer than LUNGE_MIN
  const step = px => k.glide(clamp(k.x + k.facing * px), 0.1, "out", u => k.show("run", Math.floor(u * 4)));

  // ---- Moves ---------------------------------------------------------------------------------------------------------
  // Combo: two slashes (three from the second life), stepping in between.
  function* combo() {
    k.setState("Combo");
    yield* approach(135, 1.8); if (k.dist() > 330) return;
    const w = fast(byPhase(0.3, 0.22, 0.17)), D = dmg("SlashDamage");
    yield* slash("atk1", w, { 1: blade(D) }, true);
    yield* slash("atk2", w * 0.6, { 2: blade(D, 150, -105, 100, 0.22) }, phase() >= 2);            // chained: a shorter glint, then the next swing (atk2 is ONE sweep: one hit, at its arc)
    if (phase() >= 2) yield* slash("atk1", w * 0.5, { 1: blade(dmg("FinisherDamage"), 150, -110, 100) });
    yield* k.idleFor(byPhase(0.7, 0.45, 0.35));
  }
  // Lunge: a crouch and a glint (the tell), then a long dash through where the player stood, blade first. Deflect it, or roll out of its way.
  function* lunge(rush) {
    k.setState(rush ? "Pact" : "Lunge"); k.facePlayer();
    if (k.dist() > LUNGE_MAX - 60) yield* approach(LUNGE_MAX - 140, 1.4);     // too far for one lunge: it runs in first (a lunge is never longer than LUNGE_MAX)
    k.facePlayer();
    const wind = fast(byPhase(0.5, 0.4, 0.34)), dir = k.dirToPlayer();
    k.telegraph(wind + 0.2);
    yield* tell(wind, "lunge", 0);
    swish();
    const to = clamp(k.x + dir * Math.min(LUNGE_MAX, Math.max(0, Math.abs(k.px() - k.x) - 75))), dur = Math.max(0.2, Math.abs(to - k.x) / k.num("LungeSpeed"));      // it stops in front of the player: the blade reaches him from there
    const box = k.hitbox(Object.assign({ dmg: dmg("LungeDamage"), life: dur + 0.12 }, { dx: 0, w: 150, dy: -105, h: 90 }));
    yield* k.glide(to, dur, "out", u => k.show("lunge", 1 + Math.min(8, Math.floor(u * 9))));
    yield* k.play("lunge", { from: 10 });
    if (box) k.dropHit(box);
    if (!rush) yield* k.idleFor(byPhase(0.7, 0.5, 0.4));
  }
  // The Wraith dash: a fast streak that is half see-through, invulnerable while it lasts, with a trail of violet bits. It is the Shade's own (whatever the player carries), and it
  // costs it nothing. It is used two ways: to close a gap before an attack (wraithIn), and as a dodge (a reaction, below).
  // It works the way the player's does (tools/powers/dashfx.js): it vanishes, crosses at once, and appears at the far end, with the Samurai's speed lines (Player_Dash_Trail, animation
  // "Shade": the same lines in violet) growing along the way and then fading over TRAIL_FADE seconds.
  const trails = [], TRAIL_FADE = 0.3, TRAIL_H = 50;
  function placeTrail(r, sx, ex) { const t = r.o; if (t.flipX && ex !== sx) t.flipX(ex > sx); t.setX(Math.min(sx, ex)); t.setY(k.y - 70 - TRAIL_H / 2); t.setWidth(Math.max(4, Math.abs(ex - sx))); t.setHeight(TRAIL_H); }
  function* wraith(to, dur) {
    k.invuln(true); lastWraith = k.t;
    const sx = k.x, r = k.spawnFx("Player_Dash_Trail", sx, k.y - 70 - TRAIL_H / 2);
    if (r) { r.o.setAnimationName("Shade"); r.o.setOpacity(255); if (r.o.setZOrder && k.o.getZOrder) r.o.setZOrder(k.o.getZOrder() - 1); placeTrail(r, sx, sx); }
    for (let i = 0; i < 8; i++) bit(sx + k.rand(-30, 30), k.y - k.rand(15, 115), k.rand(-60, 60), -k.rand(10, 90), k.rand(0.3, 0.55), k.rand(3, 6));
    k.o.setOpacity(0);                                                // gone while it crosses
    yield* k.glide(to, dur, "out", () => { if (r) placeTrail(r, sx, k.x); });
    k.o.setOpacity(255); k.invuln(false);
    for (let i = 0; i < 8; i++) bit(k.x + k.rand(-30, 30), k.y - k.rand(15, 115), k.rand(-60, 60), -k.rand(10, 90), k.rand(0.3, 0.55), k.rand(3, 6));
    if (r) { placeTrail(r, sx, k.x); trails.push({ r, age: 0 }); }
  }
  function* wraithIn(stop) {                                         // toward the player, ending about `stop` px from him (at most WRAITH_IN px)
    k.facePlayer(); const d = k.dist();
    if (d > stop + 40) yield* wraith(clamp(k.x + k.dirToPlayer() * Math.min(WRAITH_IN, d - stop)), 0.12);
    k.facePlayer();
  }

  // ---- Borrowed from the player's powers ----------------------------------------------------------------------------------
  // Cinder blade: the blade is lit. Three slashes, each followed by a burst of embers on the floor ahead of it (roll out of the burst, or deflect the slash).
  function* cinder() {
    k.setState("Cinder"); yield* approach(150, 1.8); if (k.dist() > 330) return;
    const D = dmg("CinderDamage");
    k.tint("255;170;90");
    for (let i = 0; i < 3; i++) {
      // atk2 is the one long sweep whose cut is on frame 2 (as in the combo); atk1's is on frame 1. A hitbox on the wrong frame could be deflected before the blade got there.
      yield* slash(i === 1 ? "atk2" : "atk1", fast(byPhase(0.5, 0.4, 0.3)) * (i ? 0.7 : 1), i === 1 ? { 2: blade(D, 150, -105, 100, 0.22) } : { 1: blade(D, 150, -105, 100) }, i < 2);
      // Then the flame runs on from the Shade along the floor, the Fire Knight's way: it starts AT him (the glow at his blade is the tell) and a front of fire runs forward, a hitbox
      // riding it. Slash, flame, slash, flame: deflect each in turn. The next slash waits for most of the flame to be gone.
      fireWave(D);
      yield* k.wait(EMBER_WARN + 0.3);
    }
    k.tint(); yield* k.idleFor(byPhase(0.9, 0.7, 0.5));
  }
  // Requiem: the cut that ends a life. A long, readable wind-up (the figure goes pale and still), then one cut: the crescent leaves the Shade and runs out to the arena's wall, clearing that
  // whole half of the room (the floor is marked all the way). Deflect it (a perfect deflect breaks it open), or roll clear; it leaves the Shade open for a long moment.
  function* requiem() {
    k.setState("Requiem"); yield* approach(200, 1.6); k.facePlayer();
    k.telegraph(fast(0.7) + 0.3 + 0.07);
    // The area it will cut is marked on the floor while the glint swells: a violet strip with motes rising off it (a player can see where NOT to stand).
    const NEAR = 330, wall = k.facing > 0 ? k.CFG.maxX : k.CFG.minX, A = { from: -20, to: Math.max(NEAR, Math.abs(wall - k.x)) }, sx = () => (k.facing > 0 ? k.x + A.from : k.x - A.to), w = A.to - A.from;
    yield* tell(fast(0.7), "special", 0, { extra: (g, u) => {
      g.beginFill(0x9a5aff, 0.12 + 0.3 * u); g.drawRect(sx(), k.y - 10, w, 10); g.endFill();
      g.beginFill(0xe3c8ff, 0.2 + 0.5 * u); g.drawRect(sx(), k.y - 3, w, 3); g.endFill();
      for (let i = 0; i < 9; i++) { const q = (u * 1.7 + i / 9) % 1; g.beginFill(0xd9b8ff, (1 - q) * 0.8 * u); g.drawCircle(sx() + w * ((i * 0.37 + 0.11) % 1), k.y - 6 - q * 70, 2); g.endFill(); }
    } });
    yield* k.play("special", { from: 4, to: 7, speed: 0.9 });                       // the sword is drawn back (frames 4 to 7 of the deathblow), then the cut itself (frame 8)
    swish(); clang();
    yield* k.play("special", { from: 8, on: { 8: () => {
      burst(18);
      cutWaves.push({ dir: k.facing, x: k.x + k.facing * 20, end: wall, t: 0, y: k.y, box: null });   // the crescent leaves the Shade and runs out until the wall: it clears that whole half of the room
    } } });
    yield* k.idleFor(byPhase(1.2, 1.0, 0.8));
  }
  // The cut's own picture (the deathblow's arc is dark on a dark floor): a bright violet crescent that sweeps out over 0.3 s, and sparks off the floor. Both are advanced in tick().
  const worldRoot = () => { try { return typeof PIXI !== "undefined" ? k.scene.getLayer("").getRenderer().getRendererObject() : null; } catch (e) { return null; } };
  let fxG = null, sweeps = [], sparks = [], bits = [], puffs = [], waves = [], flames = [];
  const cutWaves = [], CUT_SPEED = 1100, CUT_W = 90, CUT_SCALE = 1.35;   // Requiem's wave along the floor: a violet crescent standing up, with a hitbox riding it
  function fxLayer() { if (!fxG) { const r = worldRoot(); if (!r) return null; fxG = new PIXI.Graphics(); fxG.zIndex = 930000; r.addChild(fxG); } return fxG; }
  function sweepFx() { sweeps.push({ t: 0, x: k.x + k.facing * 40, y: k.y - 75, dir: k.facing }); }
  // Violet petals (the Shade's version of the petal step's pink ones): a drifting bit with a little gravity, a fade and a diamond shape. The fade-out lifts them off the Shade,
  // the re-forming sends them rushing in to where it appears.
  const PETAL = [0x9a5aff, 0xb26bff, 0xe3c8ff, 0x6a3ab8];
  // Purple mist (the summon hand-over), in pixel art: hard-edged square blocks on a PIX grid, a few flat purples, no soft edges. A burst (mistBurst) throws a lot of them out from the body at once, the way
  // the Shade "explodes" into it and the ghost does; mist adds a few more per frame while it fades. Blocks shrink in steps and flicker out at the end.
  const TRACE_LEN = 150;
  const MIST = [0x3a1a78, 0x4a2490, 0x6a3ab8, 0x8a4fe0, 0xa070f0, 0xc4a3ff], PIX = 4;
  const mistCol = () => MIST[Math.floor(k.rand(0, MIST.length))], mistSize = (a, b) => PIX * Math.floor(k.rand(a, b));
  function mist(x, n) { for (let i = 0; i < n; i++) puffs.push({ x: x + k.rand(-45, 45), y: k.y - k.rand(10, 170), vx: k.rand(-70, 70), vy: -k.rand(40, 170), drag: 1, t: 0, life: k.rand(0.2, 0.4), s: mistSize(1.5, 4.5), col: mistCol() }); }
  function mistBurst(x, n) { for (let i = 0; i < n; i++) { const a = k.rand(0, Math.PI * 2), sp = k.rand(80, 380); puffs.push({ x: x + Math.cos(a) * k.rand(0, 25), y: k.y - 80 + Math.sin(a) * k.rand(0, 40), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 30, drag: 4, t: 0, life: k.rand(0.25, 0.45), s: mistSize(2, 6), col: mistCol() }); } }
  function bit(x, y, vx, vy, life, size, g, col) { bits.push({ x, y, vx, vy, t: 0, life, size, g: g || 0, col: col !== undefined ? col : PETAL[Math.floor(k.rand(0, PETAL.length))] }); }
  // Cinder's flame wave: it lights up beyond the blade (WARN s: a glow on the floor, the tell), then a front of fire runs forward along the floor from there, a hitbox riding on it
  // (as the Fire Knight's flames move out from him), flames standing up behind the front and fading, embers flying off. The wave is advanced and drawn in tickFx.
  const EMBER_W = 120, EMBER_WARN = 0.18, TONGUES = 10, TONGUE_DELAY = 0.05, TRAVEL = (TONGUES - 1) * TONGUE_DELAY, FRONT0 = 60, FRONT1 = 366, FLAME_LIFE = 0.34;
  function fireWave(dmgAmount) {
    const dir = k.facing, room = dir > 0 ? k.CFG.maxX + 60 - k.x : k.x - (k.CFG.minX - 60);       // it runs out at the arena's edge
    flames.push({ sx: k.x, dir, t: 0, seed: Math.random() * 100, dmg: dmgAmount, tongues: Array.from({ length: TONGUES }, (_, i) => ({ off: FRONT0 + (FRONT1 - FRONT0) * i / (TONGUES - 1), delay: i * TONGUE_DELAY, h: k.rand(80, 120) * (1 - i * 0.03), w: k.rand(15, 20) })), f1: Math.max(FRONT0 + 40, Math.min(FRONT1, room)), box: null });
  }
  // The shockwave: a half ring on the floor around the Shade, in the crescent of the Requiem cut, flattened so it glides along the ground. It never goes below the floor line.
  function shockwave() { waves.push({ t: 0, x: k.x, y: k.y - 2 }); }
  const WAVE_T = 0.5, WAVE_R0 = 50, WAVE_R1 = 440, waveR = u => WAVE_R0 + (WAVE_R1 - WAVE_R0) * (1 - (1 - u) * (1 - u));
  function burst(n) { for (let i = 0; i < n; i++) sparks.push({ x: k.x + k.facing * k.rand(0, 330), y: k.y - 4, vx: k.rand(-60, 160) * k.facing, vy: -k.rand(120, 420), t: 0, life: k.rand(0.3, 0.6) }); }
  function tickFx() {
    for (let i = trails.length - 1; i >= 0; i--) {                    // the dash's lines fade (an ease-out, like the player's)
      const f = trails[i]; f.age += k.dt;
      if (f.age >= TRAIL_FADE || !k.fx.includes(f.r)) { k.dropFx(f.r); trails.splice(i, 1); } else f.r.o.setOpacity(Math.round(255 * Math.pow(1 - f.age / TRAIL_FADE, 1.6)));
    }
    const trailing = k.shots.some(r => r.trail);
    if (!trailing && !sweeps.length && !sparks.length && !bits.length && !puffs.length && !waves.length && !flames.length && !cutWaves.length) { if (fxG) fxG.clear(); return; }
    const g = fxLayer(); if (!g) { sweeps = []; sparks = []; bits = []; puffs = []; waves = []; flames = []; cutWaves.length = 0; return; }
    g.clear();
    // The Gunslinger ghost's pellets leave the pistol parry's tracer streak behind them (runtime.js): orange glow, gold, white core, thinning to a tail; it follows the pellet.
    for (const r of k.shots) if (r.trail) {
      const sp = Math.hypot(r.vx, r.vy) || 1, len = Math.min(TRACE_LEN, Math.hypot(r.o.getX() - r.sx, r.o.getY() - r.sy)), ux = r.vx / sp, uy = r.vy / sp, x1 = r.o.getX(), y1 = r.o.getY();
      const nx = -uy, ny = ux;                                                         // (filled quads, no stroked lines: the Shade draws only polygons)
      for (let i = 0; i < 6; i++) { const a = i / 6, b = (i + 1) / 6, fa = 1 - a;
        for (const [w, col, al] of [[7, 0xf08028, 0.35], [3, 0xffd65a, 0.8], [1.5, 0xfffce6, 1]]) { const h0 = w * (1 - a * 0.8) / 2, h1 = w * (1 - b * 0.8) / 2, ax = x1 - ux * len * a, ay = y1 - uy * len * a, bx2 = x1 - ux * len * b, by2 = y1 - uy * len * b;
          g.beginFill(col, al * fa); g.drawPolygon([ax + nx * h0, ay + ny * h0, bx2 + nx * h1, by2 + ny * h1, bx2 - nx * h1, by2 - ny * h1, ax - nx * h0, ay - ny * h0]); g.endFill(); } }
    }
    for (const c of cutWaves.slice()) {                               // Requiem's crescent: one shape, CUT_SCALE times the first small one, with sharp points, moving one way until it is past the wall
      c.t += k.dt; if (c.t < 0) continue;
      if (c.x0 === undefined) c.x0 = c.x;
      const dist = Math.abs(c.end - c.x0), reach = dist + 160, front = c.t * CUT_SPEED, fx = c.x0 + c.dir * front, bx = c.x0 + c.dir * Math.min(front, dist);
      if (!c.box) { c.box = k.hitbox({ dmg: dmg("RequiemDamage"), dx: 0, w: CUT_W, dy: -135, h: 150, life: reach / CUT_SPEED + 0.3, follow: false, x: bx - CUT_W / 2, directional: 0, shared: true }); }
      if (c.box && k.hits.indexOf(c.box) >= 0) { c.box.fixedX = bx - CUT_W / 2; k.placeHit(c.box); }
      if (front >= reach) { if (c.box && k.hits.indexOf(c.box) >= 0) k.dropHit(c.box); cutWaves.splice(cutWaves.indexOf(c), 1); continue; }
      const R = 85 * CUT_SCALE, th = 20 * CUT_SCALE, cx = fx - c.dir * 70 * CUT_SCALE, cy = c.y - 75, fade = Math.max(0, Math.min(1, (reach - front) / 120)), pts = [], inner = [], core = [], core2 = [];
      for (let a = -1.2; a <= 1.2001; a += 0.15) {                      // thick in the middle, tapering to a point at both ends
        const x = Math.cos(a) * c.dir, y = Math.sin(a), w = th * Math.cos(a / 1.2 * Math.PI / 2);
        pts.push(cx + x * R, cy + y * R * 0.95); inner.unshift(cx + x * (R - w), cy + y * (R - w) * 0.95);
        core.push(cx + x * (R - w * 0.25), cy + y * (R - w * 0.25) * 0.95); core2.unshift(cx + x * (R - w * 0.6), cy + y * (R - w * 0.6) * 0.95);
      }
      g.beginFill(0xb26bff, 0.85 * fade); g.drawPolygon(pts.concat(inner)); g.endFill();
      g.beginFill(0xffffff, 0.9 * fade); g.drawPolygon(core.concat(core2)); g.endFill();
      g.beginFill(0x9a5aff, 0.3 * fade); g.drawRect(Math.min(c.x0, bx), c.y - 6, Math.abs(bx - c.x0), 6); g.endFill();     // a glow left along the floor
      if (Math.random() < 0.6) bit(bx + k.rand(-10, 10), c.y - k.rand(5, 140), k.rand(-30, 30) - c.dir * 40, -k.rand(20, 90), k.rand(0.25, 0.5), k.rand(2, 4));
    }
    for (const s of sweeps.slice()) {
      s.t += k.dt; const u = s.t / 0.3; if (u >= 1) { sweeps.splice(sweeps.indexOf(s), 1); continue; }
      const R = 90 + 250 * (1 - (1 - u) * (1 - u)), th = 34 * (1 - u) + 4, pts = [], inner = [];
      for (let a = -1.35; a <= 1.35; a += 0.15) { const ang = a, x = Math.cos(ang) * s.dir, y = Math.sin(ang); pts.push(s.x + x * R, s.y + y * R * 0.8); inner.unshift(s.x + x * (R - th), s.y + y * (R - th) * 0.8); }
      g.beginFill(0xb26bff, 0.85 * (1 - u)); g.drawPolygon(pts.concat(inner)); g.endFill();
      const core = [], core2 = [];
      for (let a = -1.3; a <= 1.3; a += 0.15) { const x = Math.cos(a) * s.dir, y = Math.sin(a); core.push(s.x + x * (R - th * 0.25), s.y + y * (R - th * 0.25) * 0.8); core2.unshift(s.x + x * (R - th * 0.6), s.y + y * (R - th * 0.6) * 0.8); }
      g.beginFill(0xffffff, 0.9 * (1 - u)); g.drawPolygon(core.concat(core2)); g.endFill();
    }
    for (const f of flames.slice()) {
      f.t += k.dt; const base = k.y - 2, tt = f.t - EMBER_WARN, span = f.f1 - FRONT0;
      if (tt >= TRAVEL + FLAME_LIFE) { flames.splice(flames.indexOf(f), 1); continue; }
      const front = FRONT0 + span * Math.max(0, Math.min(1, tt / TRAVEL)), at = off => f.sx + f.dir * off;
      if (tt < 0) {                                                     // the tell: the floor glows where the flame will start, growing, with embers lifting
        const u = f.t / EMBER_WARN, gx = at(FRONT0) - EMBER_W / 2;
        g.beginFill(0xff6a1a, 0.18 + 0.4 * u); g.drawRect(gx, base - 5, EMBER_W, 5); g.endFill();
        g.beginFill(0xffd34a, 0.3 + 0.5 * u); g.drawRect(gx + EMBER_W * 0.1, base - 2, EMBER_W * 0.8, 2); g.endFill();
        if (Math.random() < 0.5) bit(gx + k.rand(0, EMBER_W), base - 4, k.rand(-15, 15), -k.rand(30, 80), 0.4, k.rand(1.5, 3), 0, Math.random() < 0.5 ? 0xff8a2a : 0xffd34a);
        continue;
      }
      if (!f.box) { f.box = k.hitbox({ dmg: f.dmg, dx: 0, w: EMBER_W, dy: -100, h: 100, life: TRAVEL + 0.12, follow: false, x: at(front) - EMBER_W / 2, directional: 0, shared: true, melee: false }); k.sfx("assets/Sfx/slash_flesh_01.wav", 35); }
      if (f.box && k.hits.indexOf(f.box) >= 0 && tt < TRAVEL + 0.12) { f.box.fixedX = at(front) - EMBER_W / 2; k.placeHit(f.box); }   // the hitbox rides the front
      // The Flame attack's look (the player's power, tools/powers/runtime.js): tongues of fire leap up one after another away from him, each a three-layer flame (dark red, orange,
      // yellow) that rises, flickers and falls, with a scorch glow along the ground under them.
      const glow = Math.max(0, 1 - tt / (TRAVEL + FLAME_LIFE));
      g.beginFill(0xff6a1c, 0.25 * glow); g.drawEllipse(at((FRONT0 + f.f1) / 2), base, (f.f1 - FRONT0) / 2 + 20, 8); g.endFill();
      for (const t of f.tongues) {
        if (t.off > f.f1 + 0.5) continue;
        const u = (tt - t.delay) / FLAME_LIFE; if (u <= 0 || u >= 1) continue;
        const h = t.h * Math.sin(Math.PI * Math.min(1, u * 1.6)) * (1 - u * 0.35), flick = Math.sin((f.t + t.off) * 40) * 3, fade = u < 0.7 ? 1 : (1 - u) / 0.3, cx = at(t.off);
        for (const [m, col, al] of [[1, 0xb01e0e, 0.75], [0.7, 0xff6a1c, 0.9], [0.4, 0xffd25a, 0.95]]) { g.beginFill(col, al * fade); g.drawPolygon([cx - t.w * m, base, cx + t.w * m, base, cx + flick * m, base - h * (0.55 + 0.45 * m)]); g.endFill(); }
        if (Math.random() < 0.35) bit(cx + k.rand(-8, 8), base - h * k.rand(0.5, 0.9), k.rand(-20, 20), -k.rand(60, 130), k.rand(0.3, 0.6), k.rand(1.4, 2.6), 0, Math.random() < 0.5 ? 0xffb04a : 0xff6a1c);
      }
    }
    for (const w of waves.slice()) {
      w.t += k.dt; const u = w.t / WAVE_T; if (u >= 1) { waves.splice(waves.indexOf(w), 1); continue; }
      const R = waveR(u), th = 46 * (1 - u) + 5, a0 = 0.06, a1 = Math.PI - 0.06, outer = [], inner = [], coreO = [], coreI = [];
      for (let a = a0; a <= a1 + 0.001; a += 0.12) {                     // the upper half only (sin a >= 0), thick at the top and thin at its feet: a crescent lying on the floor
        const c = Math.cos(a), sn = Math.sin(a), t = th * Math.sin(a) + 1;
        outer.push(w.x + c * R, w.y - sn * R * 0.5); inner.unshift(w.x + c * (R - t), w.y - sn * (R - t) * 0.5);
        coreO.push(w.x + c * (R - t * 0.25), w.y - sn * (R - t * 0.25) * 0.5); coreI.unshift(w.x + c * (R - t * 0.6), w.y - sn * (R - t * 0.6) * 0.5);
      }
      g.beginFill(0xb26bff, 0.85 * (1 - u)); g.drawPolygon(outer.concat(inner)); g.endFill();
      g.beginFill(0xffffff, 0.9 * (1 - u)); g.drawPolygon(coreO.concat(coreI)); g.endFill();
    }
    for (const m of puffs.slice()) {
      m.t += k.dt; if (m.t >= m.life) { puffs.splice(puffs.indexOf(m), 1); continue; }
      const u = m.t / m.life, d = Math.max(0, 1 - (m.drag || 0) * k.dt); m.vx *= d; m.vy *= d; m.x += m.vx * k.dt; m.y += m.vy * k.dt;
      if (u > 0.7 && (Math.floor(m.t * 40) & 1)) continue;                              // flickers out
      const s = Math.max(PIX, Math.round(m.s * (1 - u * 0.7) / PIX) * PIX);
      g.beginFill(m.col, 1); g.drawRect(Math.round(m.x / PIX) * PIX, Math.round(m.y / PIX) * PIX, s, s); g.endFill();
    }
    for (const b of bits.slice()) {
      b.t += k.dt; if (b.t >= b.life) { bits.splice(bits.indexOf(b), 1); continue; }
      b.vy += b.g * k.dt; b.x += b.vx * k.dt; b.y += b.vy * k.dt;
      const f = 1 - b.t / b.life, sz = b.size * (0.5 + 0.5 * f);
      g.beginFill(b.col, Math.min(1, f * 1.6)); g.drawPolygon([b.x, b.y - sz, b.x + sz * 0.6, b.y, b.x, b.y + sz, b.x - sz * 0.6, b.y]); g.endFill();
    }
    for (const p of sparks.slice()) {
      p.t += k.dt; if (p.t >= p.life) { sparks.splice(sparks.indexOf(p), 1); continue; }
      p.vy += 900 * k.dt; p.x += p.vx * k.dt; p.y += p.vy * k.dt;
      g.beginFill(0xe3c8ff, 1 - p.t / p.life); g.drawCircle(p.x, p.y, 2.5 * (1 - p.t / p.life) + 0.8); g.endFill();
    }
  }

  // Poison stab: gloom bolts, spears of shadow: one in the first life, two in the second, three as the shadow within. They form above its head almost together (SPEAR_GAP apart):
  // a violet orb draws each one tip to tail (the object Shade_Spear, tools/fx/shade_throw.js), and while it forms and hangs it keeps turning to face the player's chest. Each one hangs for
  // the hold, then the bolt leaves from where it hung, along the way it was facing, so the volley flies out one spear after another, SPEAR_FLY_GAP (0.3 s) apart, enough time to deflect each in turn. A bolt that lands locks the player's posture
  // for PoisonLock seconds (it cannot recover; see tick). They can be deflected, and Projectile return sends them back.
  const SPEAR_DRAW = 0.02, SPEAR_FADE = 0.08, SPEAR_DRAWN = 15, SPEAR_HANG = 17, SPEAR_FORM = SPEAR_DRAWN * SPEAR_DRAW + 2 * SPEAR_FADE, SPEAR_GAP = 0.1, SPEAR_FLY_GAP = 0.3;   // (the frames of tools/fx/shade_throw.js; GAP: one starts forming this long after the one before, FLY_GAP: one leaves this long after the one before)
  let spears = [];                                                                 // the spears being formed: { i, fx, ang, fired }
  const spearFrame = age => age < SPEAR_DRAWN * SPEAR_DRAW ? Math.floor(age / SPEAR_DRAW) : age < SPEAR_FORM ? SPEAR_DRAWN + Math.floor((age - SPEAR_DRAWN * SPEAR_DRAW) / SPEAR_FADE) : SPEAR_HANG;
  // The player's chest, from his sprite: the frame is 80 rows tall with the head at row 43 and the feet at row 80, so row 58 is the chest. (getAABBTop would NOT do: it gave the
  // whole frame's top, and a "40% down" aim then flew over his head.) The same way Poison stab finds his head: getY() is the frame's top, times his scale.
  function chestY() {
    const P = k.player(); if (!P) return k.y - 60;
    return P.getY() + 58 * (P.getScaleY ? P.getScaleY() : P.getScaleX());
  }
  function fireSpear(s, x, y) {
    s.fired = true; if (s.fx) { k.dropFx(s.fx); s.fx = null; }
    const sp = k.num("GloomSpeed");
    k.shoot({ object: "Gloom_Bolt", x, y, vx: Math.cos(s.ang) * sp, vy: Math.sin(s.ang) * sp, angle: s.ang * 180 / Math.PI, dmg: dmg("GloomDamage"), anim: "Fly", scale: 2.2, life: 3, poison: true });
    for (let j = 0; j < 5; j++) bit(x, y, k.rand(-90, 90), k.rand(-90, 90), k.rand(0.2, 0.4), k.rand(1.5, 3), 0, 0xd596ff);
    k.sfxPick(["assets/Sfx/dashswoosh.mp3"], 40);
  }
  function* gloom() {
    k.setState("Gloom"); k.facePlayer();
    if (k.dist() < 200) yield* wraith(clamp(k.x - k.dirToPlayer() * 220), 0.12);   // crowded: a wraith dash back to get room first
    const n = byPhase(1, 2, 3), hold = fast(0.4), fireAt = SPEAR_FORM + hold;
    k.telegraph(fireAt);
    spears = []; for (let i = 0; i < n; i++) spears.push({ i, fx: null, ang: undefined, fired: false });
    let t = 0;
    yield* k.idleFor(10, () => {                                        // (it stands in its idle while the spears are made)
      t += k.dt; k.facePlayer();
      for (const s of spears) {
        const age = t - s.i * SPEAR_GAP; if (age < 0 || s.fired) continue;
        const x = k.x, y = k.y - 105 - 28 * s.i, target = Math.atan2(chestY() - y, k.px() - x);   // stacked above the head, each facing the chest
        if (s.ang === undefined) s.ang = target; else { let d = target - s.ang; d = Math.atan2(Math.sin(d), Math.cos(d)); s.ang += d * Math.min(1, k.dt * 18); }   // (eased, so it never jerks)
        if (!s.fx) { s.fx = k.spawnFx("Shade_Spear", x, y); if (s.fx) { s.fx.o.pauseAnimation(); s.fx.o.setAnimationName("Form"); s.fx.o.setScale(2.2); if (s.fx.o.setZOrder && k.o.getZOrder) s.fx.o.setZOrder(k.o.getZOrder() + 1); } }
        if (s.fx) { s.fx.o.setPosition(x, y); s.fx.o.setAngle(s.ang * 180 / Math.PI); s.fx.o.setAnimationFrame(spearFrame(age)); }
        if (t >= fireAt + s.i * SPEAR_FLY_GAP) fireSpear(s, x, y);   // they leave one after another, SPEAR_FLY_GAP apart (the later ones hang a little longer)
      }
      // The tell: the yellow glint at its eye while the first spear hangs.
      if (t >= SPEAR_FORM && !glint && !spears[0].fired) { const e = k.point("Eye"); glint = k.fxOnce("Shade_Glint", "Yellow", e[0], e[1]); if (glint) glint.once.dt = Math.max(0.01, hold / glint.once.n); }
      if (glint) { const e = k.point("Eye"); glint.o.setPosition(e[0], e[1]); if (spears[0].fired) { k.dropFx(glint); glint = null; } }
      return spears.every(s => s.fired);
    });
    if (glint) { k.dropFx(glint); glint = null; }
    spears = [];
    yield* k.idleFor(byPhase(0.8, 0.6, 0.45));
  }
  // Decoy: it slips away (a roll back) and leaves two phantoms of itself, which come at the player one after the other, then it returns behind him.
  const phantoms = [];
  function dropPhantoms() { for (const f of phantoms.splice(0)) k.dropFx(f); k.o.hide(false); }
  function* phantomStrike(f, from, delay) {
    yield* k.wait(delay);
    const o = f.o, dir = k.realX() >= from ? 1 : -1, tx = clamp(k.realX() - dir * 130);
    o.flipX(dir < 0); o.setOpacity(200); o.setAnimationName("run");
    for (let t = 0, d = 0.28; t < d; t += k.dt) { yield; o.setX(from + (tx - from) * Math.min(1, t / d)); o.setAnimationFrame(Math.floor(t * 14) % 10); }
    o.setAnimationName("atk1"); o.setAnimationFrame(0);
    // The game takes the side an attack comes from to be where the BOSS stands (the real Shade is hidden, somewhere else): AimX says where this one comes from, so a
    // deflect needs the player to face the phantom that strikes, and not the place the Shade was last seen.
    k.set("AimX", o.getX());
    yield* tell(0.3, "atk1", 0, { show: () => { o.setAnimationFrame(0); }, eye: () => [o.getX() + dir * 9, k.y - 81] });
    swish();
    o.setAnimationFrame(1); k.hitbox({ dmg: dmg("PhantomDamage"), dx: 0, w: 130, dy: -100, h: 85, life: 0.15, follow: false, x: dir > 0 ? tx + 10 : tx - 140 });
    yield* k.wait(0.3); o.setOpacity(0); k.set("AimX", -1);
  }
  function* phantomsMove() {
    k.setState("Phantoms"); k.facePlayer(); k.invuln(true);
    // It dissolves where it stands (no roll), and two phantoms of it take shape, one each side of the player, a fixed stretch away from him.
    const px = k.realX(), spots = [clamp(px - 260), clamp(px + 260)];
    for (const x of spots) { const f = k.spawnFx("Shade_Image", x, k.y); if (!f) continue; f.o.setScale(2.2); f.o.setAnimationName("idle"); f.o.setAnimationFrame(0); f.o.pauseAnimation(); f.o.setOpacity(0); f.o.flipX(x > px); phantoms.push(f); }
    const FADE = 0.35;
    for (let t = 0; t < FADE; t += k.dt) { k.o.setOpacity(Math.round(255 * (1 - t / FADE))); for (const f of phantoms) f.o.setOpacity(Math.round(150 * t / FADE)); k.show("idle", 0); yield; }
    k.o.hide(true); k.o.setOpacity(255); k.invuln(false); k.telegraph(0.7);
    for (let i = 0; i < phantoms.length; i++) yield* phantomStrike(phantoms[i], spots[i], i ? 0.15 : 0.45);
    // It forms again behind the player, on the side with room.
    const back = k.realX() > (k.CFG.minX + k.CFG.maxX) / 2 ? -1 : 1;
    k.x = clamp(k.realX() + back * 150); k.facePlayer(); k.o.hide(false); k.o.setOpacity(0); dropPhantoms();
    for (let t = 0; t < 0.25; t += k.dt) { k.o.setOpacity(Math.round(255 * t / 0.25)); k.show("idle", 0); yield; }
    k.o.setOpacity(255);
    yield* k.idleFor(byPhase(0.8, 0.6, 0.4));
  }
  // Berserk: it roars (the arms go up) and for BerserkTime seconds every wind-up is shorter and every hit harder. Open to be hit while it roars.
  function* berserk() {
    k.setState("Berserk"); k.facePlayer(); k.tint("255;120;120");
    yield* k.play("raise", { to: 2, speed: 0.6 }); k.sfx("assets/Sfx/posture_broken.mp3", 60); yield* k.hold("raise", 2, 0.5);   // the blade goes up and it roars
    rageUntil = k.t + k.num("BerserkTime"); yield* k.idleFor(0.25);
  }
  // Blood pact: it opens a cut across its own chest (PactCost of its HP, never its last point), flares red and lunges twice with no pause.
  function* pact() {
    k.setState("Pact"); k.facePlayer();
    k.set("Health", Math.max(1, k.num("Health") - k.num("PactCost")));
    k.tint("255;60;60"); yield* k.hold("raise", 1, 0.45); k.tint();
    yield* lunge(true); yield* step(-30); yield* lunge(true); yield* k.idleFor(byPhase(1.0, 0.8, 0.6));
  }

  // ---- Reactions ------------------------------------------------------------------------------------------------------
  // The reaction to a swing the player is about to land (watch() arms it every 1 to 3 attacks when he is attacking close, and Combat_Shared cancels the swing): most often a
  // PARRY, the Sekiro way: it deflects the swing, and goes straight into a counter, so a player who swings again gets hit instead. Otherwise a wraith dash out of the way.
  function* dodge() {
    k.invuln(true); k.setFlag("WillDodgeHit", false); lastDodge = k.t; k.facePlayer();
    if (Math.random() < k.num("ParryChance")) { yield* parry(); return; }
    yield* wraith(clamp(k.x - k.facing * WRAITH_BACK), 0.12);
    yield* k.idleFor(0.15);
  }
  function* parry() {
    const at = [k.x + k.facing * 75, k.y - 95];
    k.sfx("assets/Sfx/sword_clash_01.wav", 75); k.sfx("assets/Sfx/deflect_clash_lower_echo.wav", 55);
    for (let i = 0; i < 16; i++) bit(at[0], at[1], k.rand(-260, 260), -k.rand(30, 260), k.rand(0.25, 0.5), k.rand(2, 4), 700, Math.random() < 0.5 ? 0xfff0c0 : 0xe3c8ff);
    const pp = k.pv("Posture"), pm = k.pv("MaxPosture");                                  // the player's swing is turned aside: it costs him some posture
    if (pp && pm) pp.setNumber(Math.min(pm.getAsNumber() - 1, pp.getAsNumber() + k.num("ParryPosture")));
    yield* k.play("deflect");
    k.invuln(false);
    yield* counter();
  }
  // The follow-up: at once, before the player has recovered from the swing it turned aside. A quick combo, or (about one time in three) one of its special attacks.
  function* counter() {
    k.setState("Counter"); k.facePlayer();
    yield* closeIn(120);
    const D = dmg("CounterDamage"), special = Math.random() < 0.35 ? borrowed() : null;
    if (special && special !== "berserk") { yield* MOVE[special](); return; }
    const w = fast(byPhase(0.16, 0.13, 0.1));
    yield* slash("atk1", w, { 1: blade(D) }, true);
    yield* slash("atk2", w * 0.7, { 2: blade(D, 150, -105, 100, 0.22) }, phase() >= 2);
    if (phase() >= 2) yield* slash("atk1", w * 0.6, { 1: blade(dmg("FinisherDamage"), 150, -110, 100) });
    yield* k.idleFor(byPhase(0.7, 0.5, 0.4));
  }
  function* stagger() { k.clearHits(); yield* k.play("hit"); yield* k.wait(0.1); }
  function* stunned() { k.invuln(false); yield* k.play("kneel"); while (true) { k.show("kneel", k.CFG.anims.kneel.n - 1); yield; } }   // one held frame: nothing moves, so nothing clips
  function* recover() { yield* k.play("rise"); yield* k.idleFor(0.2); }
  // A life is gone. The first one: staggered, then it leaps to the far side. The second one is the fakeout (transform).
  function* lifeLost(wasDown) {
    summon = null; bandDone = 0;                                            // a lost life ends a summon; the bands start over
    k.invuln(true); k.clearShots(); k.set("Posture", 0); k.setFlag("IsPostureBroken", false);
    if (lives() <= 1) { yield* transform(wasDown); return; }
    if (wasDown) yield* k.play("rise"); else yield* k.play("hit");
    const away = k.dirToPlayer() * -1, room = away > 0 ? k.CFG.maxX - k.x : k.x - k.CFG.minX, to = clamp(k.x + (room >= 300 ? away : -away) * 300);   // a fixed hop back (the other way if a wall is behind it)
    yield* wraith(to, 0.12); k.invuln(true);                                  // a wraith dash back (not a roll)
    k.facePlayer(); yield* k.idleFor(0.5);
    k.invuln(false); dodgeEvery = 3; dodgeCount = 0;
  }
  function* died(held) {
    summon = null;
    k.invuln(true); k.clearShots(); bars(true);
    k.sfx("assets/Sfx/body_fall_01.wav", 55);
    yield* k.play("death", { onEach: f => { if (f < 7) k.x = clamp(k.x - k.facing * 6); } });     // the whole fall (a kneeling Shade too), and it is thrown back a little
    yield* ending();
  }
  // ---- The ending (bleak, on purpose; docs/design-shade.md) --------------------------------------------------------------
  // The Shade is down, and speaks: it mocks the player's win (no praise, no thanks: 2026-12-07, it was too warm) and tells him the strength was never his. Then it takes the rest: his strength streams
  // across, he fades, and it stands where he stood. Black, a card, and F goes back to the hub (the Shade is then counted as beaten: it does not come again).
  const END_LINES = ["So. You won.", "Don't look so proud. None of it was you.", "Every blade you swung was mine. Every deflect. Every kill.", "You were a shell I wore to get here. A slow one.", "Stand still. I'm taking it back."];
  function* ending() {
    const last = k.CFG.anims.death.n - 1, P = k.player(), lock = b => { const v = k.pv("ControlsLocked"); if (v) v.setBoolean(b); };
    const hold = function* (secs) { for (let t = 0; t < secs; t += k.dt) { k.show("death", last); yield; } };
    lock(true); k.scene.__ending = true;
    yield* hold(1.8);
    for (const line of END_LINES) yield* speak("The Shade", line, 0, () => k.show("death", last));
    // It takes the rest of him.
    const flow = drain(3.4, true);
    for (let r = flow.next(); !r.done; r = flow.next()) { k.show("death", last); yield; }
    if (P) { P.hide(true); P.setOpacity(255); }
    const at = P ? P.getCenterXInScene() : k.x;
    k.x = clamp(at); k.o.setOpacity(255); k.tint();
    yield* k.play("rise");
    for (let t = 0; t < 2.2; t += k.dt) { k.show("idle", Math.floor(t / 0.09) % k.CFG.anims.idle.n); yield; }
    // Black, and the card.
    const top = uiRoot(); let black = null, card = [];
    if (top) { black = new PIXI.Graphics(); black.beginFill(0x000000, 1); black.drawRect(-100, -100, 1500, 900); black.endFill(); black.zIndex = 2000000; black.alpha = 0; top.addChild(black); }
    for (let t = 0; t < 1.6; t += k.dt) { if (black) black.alpha = Math.min(1, t / 1.6); yield; }
    if (black) black.alpha = 1;
    k.scene.__blackedOut = true;
    const W = k.scene.getGame().getGameResolutionWidth(), H = k.scene.getGame().getGameResolutionHeight();
    const word = (txt, y, size, fill) => { if (!top) return null; const t = new PIXI.Text(txt, { fontFamily: "Georgia, serif", fontSize: size, fill, letterSpacing: 6 }); if (t.anchor) t.anchor.set(0.5); t.x = W / 2; t.y = y; t.zIndex = 2000001; t.alpha = 0; top.addChild(t); card.push(t); return t; };
    const won = word("YOU WON?", H * 0.42, 64, 0xd9c27a), then = word("The shadow walks on.", H * 0.42 + 70, 28, 0x9a86c8), ask = word("A / D to choose    F to confirm", H * 0.92, 18, 0x6f6878);
    // After the card: New Game+ (a new run in the hub, the active powers kept: gdjs.__soulRushNewGamePlus, tools/ngplus) or the main menu (Continue there goes to the hub).
    const CHOICES = [["New Game+", "ngplus"], ["Main menu", "menu"]], rowText = CHOICES.map((c, i) => word(c[0], H * (0.70 + 0.07 * i), 30, 0xd9c27a));
    // The card reads "YOU WON", and a beat later a "?" fades in slowly at its end (2026-12-07: the Shade doubts the win). Two copies of "YOU WON?" on the same spot:
    // the first masked to "YOU WON" (shown as usual), the second masked to the "?" alone and faded in. Same Text twice, so nothing shifts; the masks meet where
    // "YOU WON" ends (a Text of it measured in the same style, then dropped). Without masks (no Graphics) the card just shows "YOU WON?".
    let doubt = null;
    if (won && top && PIXI.Graphics) {
      try {
        const probe = new PIXI.Text("YOU WON", won.style), edge = (probe.width || 0) + 1, full = won.width || 0; if (probe.destroy) probe.destroy();
        if (edge > 1 && full > edge) {
          const left = won.x - full / 2, veil = (x0, x1) => { const g = new PIXI.Graphics(); g.beginFill(0xffffff, 1); g.drawRect(x0, won.y - 80, x1 - x0, 160); g.endFill(); top.addChild(g); card.push(g); return g; };
          won.mask = veil(left - 20, left + edge);
          doubt = word("YOU WON?", won.y, 64, 0xd9c27a); if (doubt) doubt.mask = veil(left + edge, left + full + 20);
        }
      } catch (e) { doubt = null; }
    }
    for (let t = 0; t < 4.0; t += k.dt) {
      if (won) won.alpha = Math.min(1, t / 1.2);
      if (doubt) doubt.alpha = Math.min(1, Math.max(0, (t - 2.2) / 1.6));
      yield;
    }
    for (let t = 0; t < 2.0; t += k.dt) { if (then) then.alpha = Math.min(1, t / 1.2); yield; }
    let pick = 0;
    const showRows = function (a) { rowText.forEach(function (r, i) { if (!r) return; r.text = i === pick ? "> " + CHOICES[i][0] + " <" : CHOICES[i][0]; r.alpha = a * (i === pick ? 1 : 0.6); }); };
    for (let t = 0; t < 1.0; t += k.dt) { const a = Math.min(1, t / 1.0); if (ask) ask.alpha = a * 0.8; showRows(a); yield; }
    // The Shade is beaten for good: the hub will not call it again.
    try { const key = "SoulRush.progress", saved = JSON.parse(localStorage.getItem(key) || "null") || { awakened: {}, beaten: {} }; saved.shadeDefeated = true; saved.ending = "shade"; localStorage.setItem(key, JSON.stringify(saved)); } catch (e) { /* no storage (a test, a private window) */ }
    const input = gdjs && gdjs.evtTools && gdjs.evtTools.input;
    const pressed = function (names) { return !!input && names.some(function (n) { return input.wasKeyJustPressed(k.scene, n); }); };
    while (true) {
      yield;
      if (pressed(["a", "d", "w", "s", "Left", "Right", "Up", "Down"])) { pick = 1 - pick; showRows(1); }
      if (pressed(["f", "Return"])) break;
    }
    for (const c of card) if (c.destroy) c.destroy();
    if (black && black.destroy) black.destroy();
    if (CHOICES[pick][1] === "ngplus" && typeof gdjs.__soulRushNewGamePlus === "function") gdjs.__soulRushNewGamePlus(k.scene.getGame());
    if (gdjs && gdjs.evtTools && gdjs.evtTools.runtimeScene) gdjs.evtTools.runtimeScene.replaceScene(k.scene, CHOICES[pick][1] === "menu" ? "Main_Menu" : "HUB_Area", false);
    while (true) yield;
  }
  function* idle() { k.clearHits(); while (true) yield* k.play("idle"); }

  // What the player has equipped when the fight opens decides what it borrows (the drain later takes the player's, not this list).
  const NAMES = { cinder_blade: "cinder", requiem: "requiem", poison_stab: "gloom", decoy: "phantoms", berserk: "berserk", blood_pact: "pact" };
  function readLoadout() {
    const g = G();
    known = [1, 2, 3].map(i => g.get("LoadoutSlot" + i).getAsString()).filter(id => NAMES[id]).map(id => NAMES[id]);
  }

  // ---- The opening ------------------------------------------------------------------------------------------------------
  // Both stand. The Shade speaks (the bars stay hidden: "Bow" is one of the states the fight UI hides them in), then the fight starts.
  const LINES = ["You carried me through every fight.", "Every kill gave me more of you.", "Now let me show you what you built."];
  function* intro() {
    k.invuln(true); k.setState("Bow"); k.facePlayer(); bars(false);
    readLoadout();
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
      const max = Math.max(n("BaseMaxHealth") * n("HpFloorPercent") / 100, Math.round(n("BaseMaxHealth") * Math.pow(1 - n("CursePercent") / 100, n("CurseStacks"))));
      pv.get("MaxHealth").setNumber(max); pv.get("Health").setNumber(max);
    }
  }
  function restore() { const game = k.scene.getGame(); if (game.__shadeStash) { const g = G(); for (const n in game.__shadeStash) g.get(n).setString(game.__shadeStash[n]); game.__shadeStash = null; } }
  // Motes of the player's strength stream from him to the Shade: violet sparks along curved paths for DRAIN seconds.
  // The middle of the Shade's drawn body in its current frame (the Body point, shade.def.js; the engine applies the flip and the scale). A stand-in without points: just above the floor.
  function bodyAt() { const o = k.o; return o && o.getPointX ? [o.getPointX("Body"), o.getPointY("Body")] : [k.x, k.y - 12]; }
  // intoBody (the ending, the Shade lying on the floor): they flow into its body (the frame's Body point, spread a little along it), not into the air above its feet.
  function* drain(secs, intoBody) {
    let root = null; try { root = typeof PIXI !== "undefined" ? k.scene.getLayer("").getRenderer().getRendererObject() : null; } catch (e) { root = null; }
    const g = root ? new PIXI.Graphics() : null; if (g) { g.zIndex = 950000; root.addChild(g); }
    const P = k.player(), motes = [];
    for (let t = 0; t < secs; t += k.dt) {
      if (g && P) {
        if (motes.length < 70 && Math.random() < 0.9) motes.push({ t: 0, sp: 0.55 + Math.random() * 0.5, a: Math.random() * 6.28, r: 20 + Math.random() * 40, dx: (Math.random() - 0.5) * 50, dy: (Math.random() - 0.5) * 10 });
        g.clear();
        const to = intoBody ? bodyAt() : null;
        for (const m of motes.slice()) {
          m.t += k.dt * m.sp; if (m.t >= 1) { motes.splice(motes.indexOf(m), 1); continue; }
          const x0 = P.getCenterXInScene(), y0 = P.getY() + P.getHeight() - 70, x1 = to ? to[0] + m.dx : k.x, y1 = to ? to[1] + m.dy : k.y - 70, u = m.t, bend = Math.sin(u * Math.PI) * m.r * (to ? 0.6 : 1);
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
    lock(true); lockPlayer = true; k.set("Health", 0.01);
    { const Q = k.player(); held = { x: Q ? Q.getX() : 0, hit: false, look: k.x }; calm(); }                // the player stands where he is until the drain is over
    // It falls. The card (Combat_Shared) says it is over.
    yield* k.play("death", { onEach: f => { if (f < 7) k.x = clamp(k.x - k.facing * 5); } });
    k.set("CardState", 1); k.sfx("assets/Sfx/posture_broken.mp3", 80);
    yield* k.wait(2.4);
    // The card is corrupted (CardState 3: glitching letters, torn bands, a red and cyan split, a collapse to a line; no sound), not cut in half like the Samurai's. The Shade stays down
    // until the glitch has ended (about 0.75 s), THEN it rises.
    k.set("CardState", 3);
    for (let t = 0; t < 0.8; t += k.dt) { k.show("death", k.CFG.anims.death.n - 1); yield; }
    // It fades away where it lies (the petal step's dissolve, in violet), is gone for a beat, and re-forms near the player, on the side away from his closest wall.
    const last = k.CFG.anims.death.n - 1, OUT = 0.7, GAP = 220;
    for (let t = 0; t < OUT; t += k.dt) {
      k.show("death", last); k.o.setOpacity(Math.round(255 * (1 - t / OUT)));
      for (let i = 0; i < 2; i++) bit(k.x + k.rand(-90, 90), k.y - k.rand(5, 60), k.rand(-30, 30), -k.rand(40, 130), k.rand(0.6, 1.2), k.rand(3, 6), -20);
      yield;
    }
    k.o.setOpacity(0);
    for (let t = 0; t < 0.3; t += k.dt) { k.show("death", last); yield; }
    {
      const Q = k.player(), px = Q ? Q.getCenterXInScene() : k.x, wallLeft = px - k.CFG.minX < k.CFG.maxX - px;
      k.x = clamp(px + (wallLeft ? GAP : -GAP)); k.facePlayer(); if (held) held.look = k.x;                  // the player turns to face it as it forms                                                  // the player is between the wall and the Shade
      for (let i = 0; i < 18; i++) { const a = k.rand(0, 6.28), d = k.rand(60, 120), x = k.x + Math.cos(a) * d, y = k.y - 8 - Math.abs(Math.sin(a)) * d * 0.7; bit(x, y, (k.x - x) / 0.35, (k.y - 45 - y) / 0.35, 0.35, k.rand(3, 6)); }   // rushing in from a half disc above the floor
    }
    for (let t = 0; t < 0.35; t += k.dt) { k.show("death", last); k.o.setOpacity(Math.round(255 * t / 0.35)); yield; }
    k.o.setOpacity(255);
    for (let f = last; f >= 3; f--) yield* k.hold("death", f, 0.07);          // up off the floor: the fall played backwards
    yield* k.play("rise"); k.facePlayer();
    yield* k.wait(0.5);
    yield* speak("The Shade", "Did you think it was your strength?");
    yield* speak("The Shade", "It was always mine.", 0.2);
    // The drain: arms up, the player's strength streams across.
    k.set("CardState", 0);
    if (held) held.hit = true;                                                  // while it takes his strength he reels in his hit pose
    let spin = 0;
    const flow = drain(3.2);
    for (let r = flow.next(); !r.done; r = flow.next()) { spin += k.dt; k.show("raise", 1 + Math.floor(spin / 0.25) % 3); yield; }
    steal();
    k.set("TrueForm", 1); k.set("Lives", 1); k.set("Health", k.num("MaxHealth")); k.set("Posture", 0);
    k.sfx("assets/Sfx/deflect_clash_lower_echo.wav", 80);
    // The siphon ends with a shockwave: a crescent ring on the floor around the Shade (shockwave()), expanding. When its front reaches the player he is knocked away from the Shade
    // (to KNOCK px from it, at most the arena's edge) in his hit pose, to give some room before the fight goes on.
    shockwave();
    if (held) {
      const Q = k.player(), KNOCK = 420, T = 0.35, cx = Q ? Q.getCenterXInScene() : k.x, dir = cx >= k.x ? 1 : -1, from = held.x, shift = Q ? clamp(k.x + dir * KNOCK) - cx : 0;
      let hitAt = null;
      for (let t = 0; t < WAVE_T + 0.1; t += k.dt) {                          // the ring is drawn in tickFx; the player moves once its front has reached him
        if (hitAt === null && waveR(Math.min(1, t / WAVE_T)) >= Math.abs(cx - k.x)) hitAt = t;
        if (hitAt !== null) { const u = Math.min(1, (t - hitAt) / T); held.x = from + shift * (1 - (1 - u) * (1 - u)); }
        yield;
      }
      held.x = from + shift;
    }
    calm(); held = null; { const Q = k.player(); if (Q && Q.setAnimationName) { Q.setAnimationName("Player_Idle"); Q.playAnimation(); } }
    yield* k.wait(0.3);
    k.set("BarMode", 0); lockPlayer = false; lock(false);                    // the last mark comes up, under its true name
    k.facePlayer(); k.invuln(false); dodgeEvery = 3; dodgeCount = 0;
  }

  // ---- Summons (docs/design-shade.md, "The rotation") ---------------------------------------------------------------------------------
  // On lives 3 and 2 the Shade mostly fights as himself. When his HP falls into a new band of the life (75-51, 50-26, 25-1 %; a hit that skips a band still gives ONE summon) he calls
  // up a slain boss, drawn from a shuffled bag (every boss comes up before any repeats): the boss's ghost does the boss's attack (BOSS_MOVES, built one boss at a time), then he fights on
  // as himself. A normal stun does nothing to it (the state lives here, not in the move: the move carries on after the stun, a parry or a flinch). A lost life or his death ends it. The
  // shadow within (the last life) does not summon: open in the design. Bosses with no summon built yet are not in BOSSES, so they never come up.
  const BOSSES = {
    ranger: { moves: ["ghostVolley"] },
    bladekeeper: { moves: ["ghostLeap"] },
    samurai: { moves: ["ghostQuickdraw"] },
    fireknight: { moves: ["ghostFlame"] },
    gunslinger: { moves: ["ghostShotgun"] },
    cat: { moves: ["ghostClaws"] }
  };
  const BOSS_MOVES = {};
  let summon = null, bandDone = 0, summonBag = [];
  const hpBand = () => { const f = k.num("Health") / Math.max(1, k.num("MaxHealth")) * 100; return f > 75 ? 0 : f > 50 ? 1 : f > 25 ? 2 : 3; };
  // Is a new band reached, with nothing else going on (a kneeling Shade at the edge of a life does not summon)?
  function wantSummon() {
    if (summon || phase() > 2 || k.flag("IsPostureBroken") || k.num("Health") <= 1) return false;
    const b = hpBand(); if (b <= bandDone) return false;
    bandDone = b; return true;
  }
  function startSummon() {
    if (!summonBag.length) summonBag = Object.keys(BOSSES).sort(() => Math.random() - 0.5);
    const id = summonBag.pop();
    summon = { id, moves: BOSSES[id].moves, n: 0 };
  }
  // The lead-in to a morph: two quick slashes when the player is near (LEAD_REACH), and the morph follows at once (no recovery after the second swing, no neutral beat), so a
  // combo flows into the summon. Far off, it morphs at once.
  const LEAD_REACH = 300;
  function* leadIn() {
    k.setState("Combo"); k.facePlayer();
    if (k.dist() > LEAD_REACH) return;
    yield* approach(135, 0.4);
    const w = fast(byPhase(0.3, 0.22, 0.17)) * 0.8, D = dmg("SlashDamage");
    yield* slash("atk1", w, { 1: blade(D) }, true);
    yield* slash("atk2", w * 0.6, { 2: blade(D, 150, -105, 100, 0.22) });
  }
  // One turn of the summon (one move per call of the director, so the director's pace is kept).
  function* summonTurn() {
    k.facePlayer(); k.setFlag("WillDodgeHit", false);
    const name = summon.moves[summon.n++];
    yield* BOSS_MOVES[name]();
    if (summon && summon.n >= summon.moves.length) summon = null;                 // (a move cut off counts as done: the next turn finds nothing left)
  }

  // ---- The blade garden: the Shade's own power (the Bladekeeper's special, no longer her summon: hers is the leap) ----------------------------------------------------
  // Blade garden: the blade is driven into the floor (the deathblow's cut), a long pause with the floor glinting either side, then blades burst out of the floor GARDEN_REACH px each way.
  // A red glint above his head (the warning, the Cat's red one: a danger), then the cut into the floor, a very short beat, and then violet blades burst out of the floor outward from him, the
  // nearest first, GARDEN_REACH px each way. It cannot be deflected (the deflect is taken off the player while the blades are up: a roll or a jump clears it).
  const GARDEN_REACH = 330, GARDEN_WARN = 0.6, GARDEN_CUT_FRAME = 8, GARDEN_UP = 0.35, GARDEN_BLADES = 18, GARDEN_HURT_H = 40;
  function* garden() {
    k.setState("Garden"); yield* approach(210, 1.6); k.facePlayer();
    const warn = fast(GARDEN_WARN);
    k.telegraph(warn + 0.3);
    warnOn(k.x, k.y - 143);
    for (let t = 0; t < warn; t += k.dt) { k.show("special", 3); yield; }
    warnOff();
    swish(); clang();
    // One smooth motion: the cut plays on from frame 4 and the blades come up out of the floor during its late frames (GARDEN_CUT_FRAME, where the blade lands), so the swing runs straight into them;
    // the blades keep rising and sinking while the cut finishes and he settles back to idle.
    const root = worldRoot(), g = root ? new PIXI.Graphics() : null; if (g) { g.zIndex = 940000; root.addChild(g); marks = g; }
    const cx = k.x, last = k.CFG.anims.special.n - 1; let bt = -1;                 // bt: seconds since the blades started (-1: not yet)
    // Blade n (0 nearest) stands off px from him and is h px tall at bt: it rises, the farthest a beat after the nearest, and sinks again.
    const bladeOff = n => 40 + n * ((GARDEN_REACH - 40) / (GARDEN_BLADES - 1));
    const bladeH = n => { const u = Math.max(0, Math.min(1, (bt - n * 0.012) / GARDEN_UP)), up = u < 0.4 ? u / 0.4 : Math.max(0, 1 - (u - 0.4) / 0.6) * 0.9 + 0.1 * (u < 1 ? 1 : 0); return 120 * up * (0.8 + 0.2 * ((n * 7) % 3) / 2); };
    // The hurt rides the blades: one hitbox a side covers only the blades standing at least GARDEN_HURT_H px tall, so it runs outward with them and the floor behind
    // them (and his own body) is safe: a roll through the blades lands the player where they have already sunk. Made when the band first stands, dropped when it has sunk.
    const boxes = { "-1": null, "1": null }, done = { "-1": false, "1": false };
    const hurt = () => {
      for (const side of [-1, 1]) {
        if (done[side]) continue;
        let lo = Infinity, hi = -Infinity, top = 0;
        for (let n = 0; n < GARDEN_BLADES; n++) { const h = bladeH(n); if (h < GARDEN_HURT_H) continue; lo = Math.min(lo, bladeOff(n)); hi = Math.max(hi, bladeOff(n)); top = Math.max(top, h); }
        let r = boxes[side];
        if (lo > hi) { if (r) { k.dropHit(r); boxes[side] = null; done[side] = true; } continue; }
        if (!r || k.hits.indexOf(r) < 0) {
          if (r) { done[side] = true; continue; }                                  // (it was dropped from outside: a stun or a lost life cleared it)
          r = boxes[side] = k.hitbox({ dmg: dmg("GardenDamage"), dx: 0, w: 1, dy: -top, h: top, life: GARDEN_UP + 0.4, follow: false, x: cx, directional: 0, shared: true });
          if (!r) { done[side] = true; continue; }
        }
        r.w = hi - lo + 18; r.fixedX = side > 0 ? cx + lo - 9 : cx - hi - 9; r.h = top; r.dy = -top; k.placeHit(r);
      }
    };
    const blades = () => {
      if (bt < 0) return;
      if (Math.abs(k.realX() - cx) < GARDEN_REACH + 20) for (const n of ["IsDeflecting", "DeflectQueued"]) { const v = k.pv(n); if (v) v.setBoolean(false); }   // no deflect: only a roll (or a jump) answers it
      hurt();
      if (g) {
        g.clear();
        for (let n = 0; n < GARDEN_BLADES; n++) for (const side of [-1, 1]) {
          const h = bladeH(n), x = cx + side * bladeOff(n);
          if (h < 2) continue;
          g.beginFill(0xb26bff, 0.92); g.drawPolygon([x - 9, k.y, x, k.y - h, x + 9, k.y]); g.endFill();
          g.beginFill(0xf4ecff, 0.9); g.drawPolygon([x - 3, k.y, x, k.y - h * 0.9, x + 3, k.y]); g.endFill();
        }
      }
      if (bt < 0.15) for (let i = 0; i < 2; i++) bit(cx + k.rand(-GARDEN_REACH, GARDEN_REACH), k.y - 4, k.rand(-30, 30), -k.rand(60, 200), k.rand(0.2, 0.4), k.rand(2, 4));
      bt += k.dt;
    };
    for (let f = 4; f <= last; f++) {
      k.show("special", f);
      if (f === GARDEN_CUT_FRAME) bt = 0;
      for (let left = k.frameTime("special", f); left > 0; left -= k.dt) { blades(); yield; }
    }
    for (let ft = 0, f = 0; bt >= 0 && bt < GARDEN_UP + 0.25;) {                    // the cut is over: idle while the blades finish
      k.show("idle", f); ft += k.dt; if (ft >= k.frameTime("idle", f)) { ft = 0; f = (f + 1) % k.CFG.anims.idle.n; }
      blades(); yield;
    }
    if (g) { g.destroy(); marks = null; }
    yield* k.idleFor(fast(0.9));                                                    // the garden leaves him open
  }

  // ---- Ghost summons (docs/design-shade.md): the Shade vanishes, a ghost of a slain boss (the boss's own frames, translucent violet) does one of that boss's attacks, then it is gone and the Shade is back.
  // The attack's shots and hitboxes are the Shade's (this script), fired on the frame of the boss's own animation where its attack leaves.
  let ghost = null;
  const GHOST_ALPHA = 200, GHOST_FADE = 0.2, GHOST_TINT = "205;175;255";   // every ghost is tinted with GHOST_TINT, whoever it is
  const MORPH_OUT = 0.08, MORPH_IN = 0.1;   // the morph (the hand-over into a ghost) is quick, so it flows on from a combo: the Shade goes in MORPH_OUT s, the ghost forms in MORPH_IN s (leaving and coming back keep GHOST_FADE)
  function ghostSet(g, a) { g.a = a; g.o.setOpacity(Math.round(a)); }
  function* ghostFadeTo(g, to, secs, mx) { const from = g.a; for (let t = 0; t < secs; t += k.dt) { if (mx !== undefined) mist(mx, 3); ghostSet(g, from + (to - from) * Math.min(1, t / secs)); yield; } ghostSet(g, to); }
  // The Shade dissolves where it stands (motes rise off it) and, later, forms again at x.
  function* shadeAway() {
    k.invuln(true); k.clearHits(); mistBurst(k.x, 26);
    for (let t = 0; t < MORPH_OUT; t += k.dt) { k.o.setOpacity(Math.round(255 * Math.pow(1 - t / MORPH_OUT, 1.5))); k.show("idle", 0); mist(k.x, 3); yield; }
    k.o.hide(true); k.o.setOpacity(255);
  }
  function* shadeBack(x) {
    k.x = clamp(x); k.facePlayer(); k.o.hide(false); k.o.setOpacity(0); mistBurst(k.x, 22);
    for (let t = 0; t < GHOST_FADE; t += k.dt) { k.o.setOpacity(Math.round(255 * Math.pow(t / GHOST_FADE, 0.7))); k.show("idle", 0); mist(k.x, 3); yield; }
    k.o.setOpacity(255); k.invuln(false);
  }
  // Step a ghost's animation from frame a to frame b, DT s per frame; on[f] runs as frame f is shown.
  function* ghostFrames(g, anim, a, b, dt, on) {
    g.o.setAnimationName(anim); g.o.pauseAnimation();
    for (let f = a; f <= b; f++) { g.o.setAnimationFrame(f); if (on && on[f]) on[f](); for (let t = 0; t < dt; t += k.dt) yield; }
  }
  // Leaf Ranger: his volley. The ghost stands 560 px from the player on the side with room and shoots three arrows with his own shot animation (Ranger_2_atk: the arrow leaves on frame 8): the
  // first after the whole draw (a glint at his eye while he draws), the next two after a short re-draw, so they leave about 0.35 s apart, each at the height of the player's body.
  const RANGER_DT = 0.07, RANGER_RELEASE = 8, RANGER_UP = 124;
  function* ghostVolley() {
    k.setState("Ghost"); k.facePlayer();
    const px = k.realX(), side = k.CFG.maxX - px > px - k.CFG.minX ? 1 : -1, gx = clamp(px + side * 560), dir = gx > px ? -1 : 1;
    yield* shadeAway();
    const g = k.spawnFx("Ghost_Ranger", gx, k.y - RANGER_UP); if (!g) { yield* shadeBack(k.x); return; }
    ghost = g; g.o.setScale(2); g.o.flipX(dir < 0); g.o.setColor(GHOST_TINT); g.o.setAnimationName("shot"); g.o.pauseAnimation(); g.o.setAnimationFrame(0); ghostSet(g, 0);
    if (g.o.setZOrder && k.o.getZOrder) g.o.setZOrder(k.o.getZOrder());
    k.set("AimX", gx);                                                              // the arrows come from the ghost: a deflect has to face it
    k.telegraph(MORPH_IN + RANGER_RELEASE * RANGER_DT);
    yield* ghostFadeTo(g, GHOST_ALPHA, MORPH_IN, gx);
    const loose = () => { swish(); k.shoot({ object: "Ghost_Arrow", x: gx + dir * 64, y: k.y - 64, vx: dir * k.num("GhostArrowSpeed"), vy: 0, dmg: dmg("GhostArrowDamage"), anim: dir > 0 ? "FlyR" : "FlyL", scale: 2, life: 3 }); };
    for (let i = 0; i < 3; i++) {
      yield* ghostFrames(g, "shot", i ? 4 : 0, RANGER_RELEASE, RANGER_DT, { [RANGER_RELEASE]: loose });
    }
    yield* ghostFrames(g, "shot", RANGER_RELEASE + 1, 14, RANGER_DT);
    yield* ghostFadeTo(g, 0, GHOST_FADE, gx); k.dropFx(g); ghost = null; k.set("AimX", -1);
    yield* shadeBack(gx);
    yield* k.idleFor(fast(0.6));
  }
  BOSS_MOVES.ghostVolley = ghostVolley;

  // ---- The other four ghosts: the Samurai, the Fire Knight, the Gunslinger and the Cat. Each is the boss's own sheet (copied by ghostObjects in shade.def.js) at the scale of its fight scene.
  // spec: scale = how big it is drawn, native = which way the sheet faces (1 right, -1 left), up = from the origin point down to the floor under the feet (at scale),
  // cc = the body's centre column in the frame, W = the frame's width, ox0 = the origin point's column. ghostPlace puts the BODY CENTRE at x whichever way it is flipped.
  const GHOSTS = {
    samurai: { obj: "Ghost_Samurai", scale: 8 / 3, native: 1, up: 76, cc: 45.5, W: 96, ox0: 52.5 },
    fireknight: { obj: "Ghost_FireKnight", scale: 2, native: 1, up: 126, cc: 129.5, W: 288, ox0: 144 },
    gunslinger: { obj: "Ghost_Gunslinger", scale: 0.543, native: -1, up: 139, cc: 197, W: 256, ox0: 0 },
    cat: { obj: "Ghost_Cat", scale: 7, native: 1, up: 0, cc: 14.5, W: 32, ox0: 16 },
    bladekeeper: { obj: "Ghost_Bladekeeper", scale: 2, native: 1, up: 0, cc: 142, W: 288, ox0: 144 }
  };
  function ghostPlace(g, bx) {
    const S = g.spec, sgn = g.sgn;
    g.o.setX(bx - (S.cc - S.ox0) * S.scale * sgn);
    if (g.o.getCenterXInScene) g.o.setX(g.o.getX() + bx - (g.o.getCenterXInScene() + sgn * (S.cc - S.W / 2) * S.scale));   // (the engine knows where a flipped sprite's centre is)
    g.bx = bx;
  }
  function ghostMake(S, bx, dir, anim, frame) {
    const g = k.spawnFx(S.obj, bx, k.y - S.up); if (!g) return null;
    g.spec = S; g.sgn = dir === S.native ? 1 : -1; ghost = g;
    g.o.setScale(S.scale); g.o.flipX(g.sgn < 0); g.o.setColor(GHOST_TINT); g.o.setAnimationName(anim); g.o.pauseAnimation(); g.o.setAnimationFrame(frame || 0);
    if (g.o.setZOrder && k.o.getZOrder) g.o.setZOrder(k.o.getZOrder());
    ghostPlace(g, bx); ghostSet(g, 0); return g;
  }
  function ghostFace(g, dir) { g.sgn = dir === g.spec.native ? 1 : -1; g.o.flipX(g.sgn < 0); ghostPlace(g, g.bx); }
  // Where a ghost stands: DIST px from the player on the side with room, and which way it faces to look at him.
  function ghostLane(dist) { const px = k.realX(), side = k.CFG.maxX - px > px - k.CFG.minX ? 1 : -1, gx = clamp(px + side * dist); return { px, side, gx, dir: gx > px ? -1 : 1 }; }
  // The Shade goes (in mist), the ghost forms out of it: returns the ghost, or null (the Shade is back at once).
  function* ghostArrive(S, L, anim, frame, tellSecs) {
    k.setState("Ghost"); k.facePlayer();
    yield* shadeAway();
    const g = ghostMake(S, L.gx, L.dir, anim, frame); if (!g) { yield* shadeBack(k.x); return null; }
    mistBurst(L.gx, 26);
    k.set("AimX", L.gx); k.telegraph(MORPH_IN + tellSecs);                         // the attacks come from the ghost: a deflect has to face it
    yield* ghostFadeTo(g, GHOST_ALPHA, MORPH_IN, L.gx);
    return g;
  }
  function* ghostLeave(g) {
    const bx = g.bx; mistBurst(bx, 26); yield* ghostFadeTo(g, 0, GHOST_FADE, bx); k.dropFx(g); ghost = null; k.set("AimX", -1);
    yield* shadeBack(bx); yield* k.idleFor(fast(0.6));
  }

  // Samurai: two quick draws. The ghost crouches with a hand on the hilt (the red glint of the blade), then dashes through where the player stands to the far side and cuts (Samurai_Passing_Dash_Attack),
  // then turns and does it again. The cut covers the whole lane the dash crosses for a moment: roll through it, jump it, or deflect it facing the ghost.
  const QD_HOLD = 0.55, QD_DASH = 0.16, QD_DIST = 460;
  function* ghostQuickdraw() {
    const L = ghostLane(QD_DIST), g = yield* ghostArrive(GHOSTS.samurai, L, "draw", 3, QD_HOLD); if (!g) return;
    let dir = L.dir;
    for (let pass = 0; pass < 2; pass++) {
      k.set("AimX", g.bx); k.telegraph(QD_HOLD);
      yield* ghostFrames(g, "draw", 3, 8, QD_HOLD / 6);                              // down in the stance; the blade's red glint at the end is the tell
      const from = g.bx, to = clamp(2 * k.realX() - from);
      k.hitbox({ dmg: dmg("QuickdrawDamage"), dx: 0, w: Math.max(40, Math.abs(to - from)), dy: -118, h: 118, life: QD_DASH + 0.1, follow: false, x: Math.min(from, to), directional: 1 });
      swish(); clang();
      g.o.setAnimationName("pass"); g.o.pauseAnimation();
      for (let t = 0; t < QD_DASH; t += k.dt) { ghostMove(g, from + (to - from) * Math.min(1, t / QD_DASH)); g.o.setAnimationFrame(Math.min(3, Math.floor(t / QD_DASH * 4))); yield; }
      ghostMove(g, to);
      yield* ghostFrames(g, "pass", 4, 10, 0.06);                                    // the follow-through, sheathing
      dir = -dir; ghostFace(g, dir);
      if (pass === 0) yield* k.wait(0.25);
    }
    yield* ghostLeave(g);
  }
  function ghostMove(g, bx) { ghostPlace(g, bx); }
  BOSS_MOVES.ghostQuickdraw = ghostQuickdraw;

  // Fire Knight: the flame wave. The ghost stands close (130 px: his sword is a melee one) and lights his sword (FK_sp_atk), swings it over and the ground erupts in front of him on frame 12: the Shade's own flame wave
  // (fireWave) runs out from there along the floor, so each flame can be deflected or rolled.
  const FLAME_RELEASE = 12, FLAME_DT = 0.07, FLAME_DIST = 130, FLAME_BURST = 240;
  function* ghostFlame() {
    const L = ghostLane(FLAME_DIST), g = yield* ghostArrive(GHOSTS.fireknight, L, "blast", 0, FLAME_RELEASE * FLAME_DT); if (!g) return;
    // the eruption itself hurts too (the sword's burst in front of the ghost), and the wave runs on from it
    const release = () => { k.x = L.gx; k.facing = L.dir; swish(); k.hitbox({ dmg: dmg("GhostFlameDamage"), dx: 0, w: FLAME_BURST, dy: -130, h: 130, life: 0.25, follow: false, x: L.dir > 0 ? L.gx : L.gx - FLAME_BURST, directional: 1 }); fireWave(dmg("GhostFlameDamage")); };
    yield* ghostFrames(g, "blast", 0, 17, FLAME_DT, { [FLAME_RELEASE]: release });
    yield* k.wait(0.45);                                                               // the wave is still running out
    yield* ghostLeave(g);
  }
  BOSS_MOVES.ghostFlame = ghostFlame;

  // Gunslinger: the shotgun. The ghost stands 380 px away, raises it (his eyes go red on frames 12 and 13: the tell) and fires on frame 14: five pellets in a 60 degree cone (short range),
  // aimed at the player's chest, so at this distance one or two reach him.
  const SG_FIRE = 14, SG_DT = 0.07, SG_DIST = 380, SG_MUZZLE = 83, SG_UP = 76, SG_PELLETS = 5, SG_SPREAD = 60;
  function* ghostShotgun() {
    const L = ghostLane(SG_DIST), g = yield* ghostArrive(GHOSTS.gunslinger, L, "shotgun", 0, 0.4 + (SG_FIRE - 11) * SG_DT); if (!g) return;
    const fire = () => {
      warnOff(); noDeflectUntil = k.t + 0.7;                                          // it cannot be deflected: only dodged
      const mx = L.gx + L.dir * SG_MUZZLE, my = k.y - SG_UP;
      swish(); k.sfx("assets/Sfx/deflect_clash_lower_echo.wav", 55);
      for (let i = 0; i < SG_PELLETS; i++) {                                           // every pellet at the player: each at a point of his body, so all of them would hit
        const a = Math.atan2(chestY() + (i - (SG_PELLETS - 1) / 2) * 8 - my, L.px - mx), v = k.num("GhostPelletSpeed");
        k.shoot({ object: "Ghost_Pellet", x: mx, y: my, vx: Math.cos(a) * v, vy: Math.sin(a) * v, dmg: dmg("GhostPelletDamage"), life: 0.45, angle: a * 180 / Math.PI, trail: true, sx: mx, sy: my });
      }
    };
    warnOn(L.gx, k.y - 160);
    yield* k.wait(0.4);
    yield* ghostFrames(g, "shotgun", 11, 18, SG_DT, { [SG_FIRE]: fire });
    yield* ghostLeave(g);
  }
  BOSS_MOVES.ghostShotgun = ghostShotgun;

  // Cat: the claw flurry. The ghost pounces from 360 px away over to just in front of the player (its pounce animation, an arc), lands and claws three times (atk1 to atk3), a claw hitbox in front
  // on the middle frame of each swipe.
  const CAT_DIST = 360, POUNCE_T = 0.55, CLAW_DT = 0.07, CLAW_GAP = 0.1, CLAW_REACH = 170;
  function* ghostClaws() {
    const L = ghostLane(CAT_DIST), g = yield* ghostArrive(GHOSTS.cat, L, "pounce", 0, POUNCE_T + 0.3); if (!g) return;
    const land = clamp(L.px + L.side * 110), from = g.bx, y0 = g.o.getY();
    g.o.setAnimationName("pounce"); g.o.pauseAnimation();
    for (let t = 0; t < POUNCE_T; t += k.dt) { const u = Math.min(1, t / POUNCE_T); ghostMove(g, from + (land - from) * u); g.o.setY(y0 - 4 * 170 * u * (1 - u)); g.o.setAnimationFrame(Math.min(7, Math.floor(u * 8))); yield; }
    ghostMove(g, land); g.o.setY(y0); k.set("AimX", land);
    const wind = [0.4, 0.28];                                                           // the Cat's own "A" combo: two high swipes (atk1, atk2), a held wind-up pose, the strike from frame 1
    for (const [n, anim] of ["atk1", "atk2"].entries()) {
      ghostFace(g, land > L.px ? -1 : 1); const dir = g.sgn * g.spec.native;
      const kind = n ? "Diagonal" : "Horizontal";
      const claw = () => { swish(); k.fxOnce("Shade_Slash", kind, land + dir * 94.5, k.y - 60, dir < 0); k.hitbox({ dmg: dmg("GhostClawDamage"), dx: 0, w: 118, dy: -118, h: 112, life: 0.16, follow: false, x: dir > 0 ? land + 10 : land - 10 - 118, directional: 1 }); };
      k.set("AimX", land); k.telegraph(wind[n]);
      yield* ghostFrames(g, anim, 0, 0, wind[n]);
      yield* ghostFrames(g, anim, 1, 3, CLAW_DT, { 1: claw });
      yield* k.wait(0.04);
    }
    yield* ghostLeave(g);
  }
  BOSS_MOVES.ghostClaws = ghostClaws;

  // Bladekeeper: her leap (her air strike). The ghost starts 420 px away, leaps up in an arc to hang above the player's side (her jump frames), hangs a moment (airAtk, the tell), then dives
  // blade first at where the player stands and lands in a slash: a hitbox where she lands, on the frame the dive ends.
  const LEAP_DIST = 420, LEAP_H = 250, LEAP_UP = 0.5, LEAP_HANG = 0.6, LEAP_DIVE = 0.34, LEAP_BOX = 150;
  function* ghostLeap() {
    const L = ghostLane(LEAP_DIST), g = yield* ghostArrive(GHOSTS.bladekeeper, L, "jump", 0, LEAP_UP + LEAP_HANG + LEAP_DIVE); if (!g) return;
    const y0 = g.o.getY(), from = g.bx, over = clamp(L.px + L.side * 140);
    g.o.setAnimationName("jump"); g.o.pauseAnimation();
    for (let t = 0; t < LEAP_UP; t += k.dt) { const u = Math.min(1, t / LEAP_UP); ghostMove(g, from + (over - from) * u); g.o.setY(y0 - LEAP_H * Math.sin(u * Math.PI / 2)); g.o.setAnimationFrame(1 + Math.min(8, Math.floor(u * 9))); yield; }
    ghostMove(g, over); g.o.setY(y0 - LEAP_H); ghostFace(g, over > L.px ? -1 : 1); g.o.setAnimationName("dive"); g.o.pauseAnimation(); k.set("AimX", over);
    for (let t = 0; t < LEAP_HANG; t += k.dt) { g.o.setAnimationFrame(t < LEAP_HANG * 0.5 ? 0 : 1); g.o.setY(y0 - LEAP_H + Math.sin(t * 14) * 4); yield; }
    const tx = clamp(k.realX()), sy = g.o.getY(); ghostFace(g, tx > over ? 1 : -1);
    swish();
    for (let t = 0; t < LEAP_DIVE; t += k.dt) { const u = Math.min(1, t / LEAP_DIVE); ghostMove(g, over + (tx - over) * u); g.o.setY(sy + (y0 - sy) * u * u); g.o.setAnimationFrame(2 + Math.min(3, Math.floor(u * 4))); yield; }
    ghostMove(g, tx); g.o.setY(y0); k.set("AimX", tx); clang();
    k.hitbox({ dmg: dmg("GhostDiveDamage"), dx: 0, w: LEAP_BOX, dy: -100, h: 100, life: 0.2, follow: false, x: tx - LEAP_BOX / 2, directional: 0 });
    yield* ghostFrames(g, "dive", 6, 7, 0.12);
    yield* ghostLeave(g);
  }
  BOSS_MOVES.ghostLeap = ghostLeap;

  // ---- The director ----------------------------------------------------------------------------------------------------
  const BASE = { 1: ["combo", "lunge", "combo"], 2: ["combo", "lunge", "combo", "lunge"], 3: ["combo", "lunge", "combo", "lunge", "combo"] };
  // Every third move is borrowed: from what the player carries (a bag, each once before any repeats), and as the shadow within from every power there is.
  const ALL = ["cinder", "requiem", "gloom", "phantoms", "berserk", "pact", "garden"];
  let bag = [];
  function borrowed() {
    const pool = phase() === 3 ? ALL : (known || []);
    if (!pool.length) return null;
    bag = bag.filter(n => pool.includes(n)); if (!bag.length) bag = pool.slice().sort(() => Math.random() - 0.5);
    return bag.pop();
  }
  const MOVE = { combo, lunge: () => lunge(false), cinder, requiem, gloom, phantoms: phantomsMove, berserk, pact, garden };
  function* director() {
    if (k.state === "Intro") yield* intro();
    if (k.debugIdle) { k.setState("DebugIdle"); k.facePlayer(); yield* k.idleFor(0.1); return; }   // debug idle (Numpad 0): no moves of its own, only the one a debug key starts
    k.setState("Neutral"); k.facePlayer();
    if (summon && summon.n >= summon.moves.length) summon = null;                 // its last move was cut off
    if (!summon && wantSummon()) { startSummon(); yield* leadIn(); }               // a new summon: no neutral beat, a combo flows straight into the morph
    if (summon) { yield* summonTurn(); return; }
    yield* k.idleFor(fast(byPhase(0.4, 0.25, 0.18)));
    if (!summon && wantSummon()) { startSummon(); yield* leadIn(); yield* summonTurn(); return; }   // (a band reached during that beat)
    const list = BASE[phase()], every = phase() === 3 ? 2 : 3;
    let pick = (rot % every === every - 1 ? borrowed() : null) || list[rot % list.length]; rot++;
    if (pick === "lunge" && k.dist() < LUNGE_MIN) pick = "combo";               // a lunge is for range: up close it fights with the blade
    if ((pick === "combo" || pick === "cinder") && k.dist() > 330 && k.t - lastWraith > 4 && Math.random() < 0.5) { k.setState("Wraith"); yield* wraithIn(150); }   // from time to time a wraith dash closes the gap
    k.setFlag("WillDodgeHit", false);
    yield* MOVE[pick]();
    yield* k.idleFor(fast(byPhase(0.5, 0.3, 0.2)));
  }

  restore();
  const moves = { ghostVolley, ghostQuickdraw, ghostFlame, ghostShotgun, ghostClaws, ghostLeap, garden, summon: function* () { if (!summon) { startSummon(); yield* leadIn(); } while (summon) yield* summonTurn(); }, combo, lunge: () => lunge(false), wraith: () => { k.setState("Wraith"); return wraithIn(150); }, cinder, requiem, gloom, phantoms: phantomsMove, berserk, pact, dodge, stagger, lifeLost };
  return {
    forceOk: () => !(ghost || k.state === "Ghost"),                         // a debug key cannot cut into a ghost summon (it would leave the Shade hidden)
    summoning: () => (summon ? summon.id : null),                           // which boss is summoned now (the tests read it)
    director, idle, died, lifeLost, stunned, recover, stagger, dodge, moves,
    canStagger: s => ["Neutral", "Combo", "Lunge", "Cinder", "Gloom", "Pact", "Garden"].indexOf(s) >= 0,
    cleanup() { warnOff(); if (ghost) { k.dropFx(ghost); ghost = null; k.o.hide(false); k.invuln(false); k.set("AimX", -1); } lockPlayer = false; flames = []; if (marks) { marks.destroy(); marks = null; } if (glint) { k.dropFx(glint); glint = null; } for (const s of spears) if (s.fx) k.dropFx(s.fx); spears = []; k.set("AimX", -1); dropPhantoms(); k.o.setOpacity(255); if (!raging()) k.tint(); },
    // Each frame: berserk's red while it lasts, and the posture lock a gloom bolt put on the player (his posture holds at its highest until the time is up).
    tick() {
      tickFx();
      if (k.t < noDeflectUntil) for (const n of ["IsDeflecting", "DeflectQueued"]) { const v = k.pv(n); if (v) v.setBoolean(false); }
      if (lockPlayer) { const v = k.pv("ControlsLocked"); if (v) v.setBoolean(true); }
      if (held) { const Q = k.player(); if (Q) { calm(); if (Q.setX) Q.setX(held.x); if (held.look !== undefined && Q.flipX) Q.flipX(held.look < Q.getCenterXInScene());   /* he faces the Shade */ if (held.hit && Q.getAnimationName && Q.getAnimationName() !== "Player_Hit") { Q.setAnimationName("Player_Hit"); Q.playAnimation(); } } }
      if (rageUntil > 0 && k.t >= rageUntil) { rageUntil = -1; k.tint(); } else if (raging() && ["Neutral", "Combo", "Lunge", "Counter"].indexOf(k.state) >= 0) k.tint("255;130;130");
      const P = k.player(), post = k.pv("Posture"), broken = k.pv("IsPostureBroken");
      // A posture break uses the lock up (2026-12-07): it held his posture at its highest, so when the stun ended and set it back to 0 the lock put the full bar
      // back and he was broken again, stun after stun. A bolt that lands while he is down locks nothing either.
      if (lockLeft > 0 && broken && broken.getAsBoolean()) { lockLeft = 0; lockHeld = 0; if (P && P.setColor) P.setColor("255;255;255"); }
      if (lockLeft > 0 && P && post) {
        lockLeft -= k.dt; lockHeld = Math.max(lockHeld, post.getAsNumber()); post.setNumber(lockHeld);
        if (P.setColor) P.setColor(lockLeft > 0 ? "170;255;190" : "255;255;255");
        if (lockLeft <= 0) lockHeld = 0;
      }
    },
    // Dodge decision, the Leaf Ranger's way: every DodgeEvery-th swing near it (2 to 4, re-rolled after each dodge) is dodged by a roll back, so the player can't count it out.
    watch(F) {
      if (F && F.hit) {
        k.setFlag("JustHitByPlayer", false);
        // Get-hit reaction: a plain hit only makes it flinch when it is doing nothing (Neutral, between moves). A swing, cast or dash in progress is NOT broken by it: only the
        // lunge (Q, which flags JustStaggered in Combat_Shared) and Requiem (posture break) interrupt a move. Not while it cannot be hurt or is on its knees.
        if (k.state === "Neutral" && !k.flag("Invulnerable") && !k.flag("IsPostureBroken")) k.interrupt(stagger(), "Stagger");
      }
      if (F && F.hitPlayer && k.shots.some(r => r.poison && r.o.getVariables().get("HasHit").getAsBoolean())) { lockLeft = k.num("PoisonLock"); lockHeld = 0; }   // a gloom bolt landed
      if (k.pflag("AttackPressed") && k.realDist() < 230 && ["Neutral", "Combo", "Lunge", "Cinder", "Gloom", "Pact"].indexOf(k.state) >= 0 && !k.flag("WillDodgeHit") && !k.flag("Invulnerable") && k.t - lastDodge >= k.num("DodgeCooldown")) {
        dodgeCount++;
        if (dodgeCount >= dodgeEvery) { k.setFlag("WillDodgeHit", true); dodgeCount = 0; dodgeEvery = Math.floor(k.rand(1, 4)); wantDodge = k.t; }
      }
      if (k.flag("WillDodgeHit") && k.t - wantDodge > 1.2 && k.state !== "Dodge") k.setFlag("WillDodgeHit", false);
    }
  };
}
