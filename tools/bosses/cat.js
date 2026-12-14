// The Cat: a quick orange tabby with three lives. Its script, joined to tools/bosses/kit.js by tools/bosses/build.js.
// Everything tunable is a variable on the Cat object (listed in tools/bosses/cat.def.js), so a playtest can change it in the editor.
//
// Lives are its phases: with 3 left it stalks, swipes and pounces; with 2 it also digs under the floor and comes up beneath the
// player and spins a flurry of claws; with 1 it rears up for a heavy maul and its dashes come in threes. Each time a life goes
// (a deathblow, or its HP running out) it is knocked flat, and comes back from the ghost-cat halo with a hiss.
//
// How it fights fair: every attack has a held wind-up pose you can read, and every strike is a melee hitbox you can deflect
// (each deflect adds posture to it). The dash through you and the dig's eruption are best rolled. The pounce is a GRAB: it cannot be deflected.
function catAI(k) {
  const lives = () => Math.round(k.num("Lives")), phase = () => 4 - Math.max(1, Math.min(3, lives())); // 1, 2, 3
  const byPhase = (a, b, c) => (phase() === 1 ? a : phase() === 2 ? b : c);
  const dmg = n => k.num(n);
  const SLASH_LIFT = 25;                                 // a slash is drawn this far above the cat's front or back point
  const BODY = { dx: -70, w: 140, dy: -100, h: 100 };
  const LAND = { dx: -130, w: 260, dy: -130, h: 130 };   // the pounce's landing: the wide, tall area around the cat where its grab catches
  const cry = kind => { const l = k.CFG.sfx && k.CFG.sfx[kind]; if (l && l.length) k.sfxPick(l, kind === "hiss" ? 60 : 55); };
  const swish = () => k.sfxPick(["assets/Sfx/sword_swing_01.wav", "assets/Sfx/dashswoosh.mp3", "assets/Sfx/SwordSwing_1.wav"], 45);
  const bars = hide => { for (const n of ["Enemy_HP_Bar", "Enemy_Posture_Bar"]) for (const b of k.scene.getObjects(n)) b.hide(hide); };
  const mounds = [];
  let wantDodge = 0, dodgeCount = 0, dodgeEvery = 3, lastDodge = -99, rot = 0;

  // ---- Small pieces ---------------------------------------------------------------------------------------------------
  // Run to within `stop` px of the player (up to `max` s). The cat is fast: it is the player who has to read it.
  function* chase(stop, max) { yield* k.walkTo(k.px, k.num("RunSpeed") * byPhase(1, 1.1, 1.25), "run", stop, max); }
  // Stalking: a walk in the first life, a low crawl once it means it.
  function* prowl(max) { yield* k.walkTo(k.px, k.num("WalkSpeed") * byPhase(1, 0.85, 0.85), byPhase("walk", "crawl", "crawl"), 240, max); }
  const clampX = x => Math.max(k.CFG.minX, Math.min(k.CFG.maxX, x));
  const behind = () => (k.px() - k.x) * k.facing < 0;      // the player is behind the cat (it faces away from him)
  // A wind-up you can read: the cat flushes red, the area it is about to hit pulses on the floor (red: claws and kicks, deflect
  // them; orange: the body or the ground, roll them), and the pose is held for secs. Returns the zone, which the strike's hitbox adopts.
  function* windup(anim, frame, secs, spec, kind, tell) {
    const z = spec ? k.zoneOn(spec, kind) : null;
    if (anim) k.show(anim, frame);
    if (tell) glint("Yellow");                             // the first hit of a move: a glint at the eye, then the pose is held as before
    yield* k.wait(secs);
    return z;
  }
  // The tell: a star glint at the cat's eye (the Eye point on its frame). Yellow starts a move, Red is for the dangerous ones.
  function glint(color) { const p = k.point("Eye"); k.fxOnce("Cat_Glint", color, p[0], p[1]); }
  // One swipe: hold the wind-up pose (the telegraph), then the strike frames with a hitbox in front.
  function* swing(anim, windupT, low, reach, kind, tell, more) {
    k.facePlayer();
    const spec = { dmg: dmg("SwipeDamage"), dx: 10, w: reach || 110, dy: low ? -62 : -118, h: low ? 62 : 112, life: 0.16 };
    k.telegraph(windupT, more);
    const z = yield* windup(anim, 0, windupT, spec, undefined, tell);
    swish();
    yield* k.play(anim, { from: 1, on: { 1: () => { claws(k.hitbox(Object.assign({ zone: z }, spec)), dmg("BleedSwipe")); if (kind) clawSlash(kind); } } });
    yield* k.wait(0.04);
  }
  // The red claw streaks drawn over a swipe so it can be seen (tools/fx/cat_slash.js), centred on the swipe's hitbox, a little
  // longer than it. Kinds: Horizontal, Vertical, Diagonal, CrossX, CrossPlus (a combo mixes them).
  // The slash is centred on the cat's front point (Point2) or, for a kick, its back point (Point): both are points on its sprite frames.
  function clawSlash(kind, behind, lift, scale) { const p = k.point(behind ? "Point" : "Point2"); k.fxOnce("Cat_Slash", kind, p[0], p[1] - (lift === undefined ? SLASH_LIFT : lift), behind ? k.facing > 0 : k.facing < 0, scale); }
  // A cloud of dust where the cat lands from a leap (tools/fx/cat_dust.js): its bottom edge sits on the floor, centred under the cat.
  function landDust(scale) { k.fxOnce("Cat_Dust", "Puff", k.x, k.y, false, scale); }

  // ---- Bleed ---------------------------------------------------------------------------------------------------------
  // The Cat's CLAWS build the player's bleed meter (0 to BleedMax) when they land: a hitbox made with claws(...) adds its amount once it has hurt him
  // (a deflected or dodged one adds nothing). Body hits (the pounce, the dash, the eruption) add nothing. The meter only drains, BleedDecay a second,
  // whatever he does. Full, it bursts: BleedDamage flat HP at once, which rally cannot win back, and the meter starts over. The grab bursts it at once.
  const bleed = { meter: 0, hits: null, lives: null, flash: 0, t: 0, gfx: null, text: null };
  function claws(rec, amount) { if (rec) rec.bleed = amount; return rec; }
  function bleedOut() {
    const P = k.player(); if (!P) return;
    bleed.meter = 0; bleed.flash = 0.9;
    pset("Health", pnum("Health") - dmg("BleedDamage"));      // flat, and not in PendingRally: it cannot be won back
    pset("ShakeLeft", pnum("ShakeTime")); pset("ShakeStrength", Math.max(pnum("ShakeStrength"), pnum("ShakeBreak")));
    k.sfx("assets/Sfx/stab_flesh_01.wav", 70);
    for (const side of [-1, 1]) {                              // blood both ways
      const b = k.scene.createObject("BloodSprite"); if (!b) continue;
      if (b.setLayer) b.setLayer("Background"); { const bg = k.scene.getLayer("Background"); if (bg && bg.getDefaultZOrder) b.setZOrder(bg.getDefaultZOrder()); }   // as the Create action does: z 0 is behind the backdrops
      b.setPosition(k.realX() + side * 10, P.getY() + 60 * (P.getScaleY ? P.getScaleY() : 1));
      if (b.setAnimationIndex) b.setAnimationIndex(Math.floor(k.rand(0, 9))); if (b.setScale) b.setScale(k.rand(1.2, 1.5)); if (b.flipX) b.flipX(side > 0);
    }
  }
  // Run every frame before the kit drops spent hitboxes. Combat_Shared has already run: a hitbox it used up that hurt him raised Player.PlayerHits
  // (a deflect or a Petal counter uses the box up without raising it).
  function bleedWatch() {
    const hits = pnum("PlayerHits"), lives = pnum("Lives");
    let landed = bleed.hits === null ? 0 : Math.max(0, hits - bleed.hits);
    if (bleed.lives !== null && lives < bleed.lives) { bleed.meter = 0; landed = 0; }   // a lost life starts him fresh
    bleed.hits = hits; bleed.lives = lives;
    bleed.meter = Math.max(0, bleed.meter - dmg("BleedDecay") * k.dt);
    for (const r of k.hits) {
      if (r.spent || !r.o.getVariables().get("HasHit").getAsBoolean()) continue;
      r.spent = true;
      if (landed > 0) { landed--; if (r.bleed && !k.pflag("IsDead")) bleed.meter += r.bleed; }
    }
    if (bleed.meter >= dmg("BleedMax")) bleedOut();
  }
  // The meter, top left under his bars: a blood drop and a dark red bar, there only while it holds something; it throbs near full, and a burst
  // flashes the bar and writes BLEED beside it.
  function bleedDraw() {
    bleed.t += k.dt; bleed.flash = Math.max(0, bleed.flash - k.dt);
    if (typeof PIXI === "undefined" || !PIXI.Graphics) return;
    const show = (bleed.meter > 0.5 || bleed.flash > 0) && !k.scene.__hideBars && !k.pflag("IsDead") && ["Dead", "Spared", "Petting", "Idle"].indexOf(k.state) < 0;
    if (!bleed.gfx) {
      if (!show || bleed.broken) return;
      try {
        const root = k.scene.getLayer(k.scene.hasLayer && k.scene.hasLayer("UI") ? "UI" : "").getRenderer().getRendererObject();
        bleed.gfx = new PIXI.Graphics(); bleed.gfx.zIndex = 800000; root.addChild(bleed.gfx);
        bleed.text = new PIXI.Text("BLEED", { fontFamily: "Georgia, serif", fontSize: 16, fill: 0xff5a5a, stroke: 0x000000, strokeThickness: 3 }); bleed.text.zIndex = 800001; root.addChild(bleed.text);
      } catch (e) { bleed.gfx = null; bleed.broken = true; return; }   // (never retried: each try would leave another drawing behind)
    }
    const g = bleed.gfx, x = 34, y = 142, w = 150, h = 9, full = Math.min(1, bleed.meter / dmg("BleedMax")), burst = bleed.flash / 0.9;
    const throb = full >= 0.65 ? 0.5 + 0.5 * Math.abs(Math.sin(bleed.t * 7)) : 0;
    if (g.clear) g.clear();
    g.visible = show; bleed.text.visible = show && burst > 0; bleed.text.alpha = Math.min(1, burst * 2); bleed.text.x = x + w + 8; bleed.text.y = y - 5;
    if (!show) return;
    g.beginFill(0x000000, 0.7); g.drawRect(x - 2, y - 2, w + 4, h + 4); g.endFill();
    g.beginFill(0x2a0a0c, 1); g.drawRect(x, y, w, h); g.endFill();
    g.beginFill(throb > 0.75 ? 0xe03038 : 0xa01820, 1); g.drawRect(x, y, w * full, h); g.endFill();
    if (burst > 0) { g.beginFill(0xff4048, burst); g.drawRect(x, y, w, h); g.endFill(); }
    const dx = 25, dy = y + 6, r = 6 * (1 + 0.18 * throb + 0.4 * burst);   // the drop
    g.beginFill(0x000000, 0.85); g.drawPolygon([dx, dy - r * 2.4, dx + r + 1, dy - r * 0.3, dx - r - 1, dy - r * 0.3]); g.drawCircle(dx, dy, r + 1.5); g.endFill();
    g.beginFill(0x9a0f18, 1); g.drawPolygon([dx, dy - r * 2, dx + r * 0.92, dy - r * 0.4, dx - r * 0.92, dy - r * 0.4]); g.drawCircle(dx, dy, r); g.endFill();
  }

  // ---- Moves ---------------------------------------------------------------------------------------------------------
  // Swipes: a combo of 2 or 3 claws, the last one slower. A is high-high, B is low-low, C ends in the spinning double sweep.
  function* swipes(kind) {
    if (kind === "B") { yield* hindKick(); return; }
    k.setState("Swipe");
    yield* chase(120, 1.8);
    if (k.dist() > 260) return;
    const w = byPhase(0.4, 0.32, 0.24);
    const combos = { A: ["atk1", "atk2"], C: ["atk1", "atk2", "atk5"] };
    const slashes = { A: ["Horizontal", "Diagonal"], C: ["CrossX", "CrossPlus"] };   // C is the crossed pair, to compare (Vertical is made but not used right now)   // the claw streaks drawn over each swipe (the spin has none yet)
    const list = combos[kind];
    for (let i = 0; i < list.length; i++) {
      const a = list[i], last = i === list.length - 1 && list.length > 2;
      if (a === "atk5") { // The spin: claws out on both sides at once, so it is deflected like any other swing but cannot be dodged by stepping behind.
        k.facePlayer();
        const spec = { dmg: dmg("SwipeDamage") + 4, dx: -110, w: 220, dy: -118, h: 112, life: 0.2, directional: 0 };
        k.telegraph(w + 0.12, i < list.length - 1);
        yield* k.chain((function* () {
          const z = yield* windup("atk5", 0, w + 0.12, spec); swish();
          yield* k.play("atk5", { from: 1, on: { 1: () => { claws(k.hitbox(Object.assign({ zone: z }, spec)), dmg("BleedSpin")); clawSlash("Horizontal"); clawSlash("Horizontal", true); } } });
        })(), "hurt");
      } else yield* k.chain(swing(a, i ? w * 0.7 : w, a === "atk3" || a === "atk4", 118, slashes[kind][i], i === 0, i < list.length - 1), "hurt");
    }
    yield* k.idleFor(k.rand(0.35, 0.6));
  }
  // Hind kick (the B swipes): the cat can only kick what is BEHIND it. With the player in front it first crouches and leaps over him,
  // landing past him and facing away; then it holds the back-turned pose (the zone behind it pulses) and kicks, twice if he is still there.
  function* hindKick() {
    k.setState("Swipe");
    let leapt = false;
    if (!behind()) yield* chase(190, 1.8);                    // (already facing away from him: no turning round to run at him)
    if (k.dist() > 330) return;
    if (!behind()) {
      k.facePlayer();
      yield* windup("pounce", 0, 0.3, null, null, true);     // the crouch: it is about to jump over you (the yellow flash)
      leapt = true;
      const land = clampX(k.px() + k.facing * 75);          // lands 75 px past him: he is then inside the kick (25 to 125 px behind it), so he has to roll or deflect
      cry("meow");
      yield* k.arc(land, 160, 0.42, u => k.show("pounce", 2 + Math.min(3, Math.floor(u * 4))));
      yield* k.hold("pounce", 6, 0.1);
    }
    const w = byPhase(0.42, 0.34, 0.26);
    for (let i = 0; i < 2; i++) {
      if (!behind()) break;                                  // he got round to the front: nothing to kick
      const anim = i ? "atk4" : "atk3", spec = { dmg: dmg("SwipeDamage") + 2, dx: -125, w: 100, dy: -95, h: 80, life: 0.18 };
      k.telegraph((i ? w * 0.7 : w) + k.frameTime(anim, 1), i === 0);
      yield* k.chain((function* () {
        const z = yield* windup(anim, 0, i ? w * 0.7 : w, spec, undefined, i === 0 && !leapt); swish();
        yield* k.play(anim, { from: 1, on: { 2: () => { claws(k.hitbox(Object.assign({ zone: z }, spec)), dmg("BleedSwipe")); clawSlash("Horizontal", true, 20); } } });
        yield* k.wait(0.04);
      })(), "hurt");
    }
    yield* k.idleFor(k.rand(0.35, 0.6));
  }
  // Two attacks share the leap. In the first life it is the POUNCE: a yellow glint, a crouch, and the landing is a hit that can be deflected from any side.
  // From the second life on it is the GRAB: a hiss and a red glare (its own tell). Caught, he is pinned on his back and
  // mauled (two claws, GrabDamage between them) and bleeds at once. No hitbox, so a normal deflect does nothing: roll or dash clear of the landing. Like the Samurai's grab,
  // the sword stops it only with Roll deflect, in the perfect window, and a standing Petal counter lets it close on petals. Metal coat breaks the pin.
  const GRAB = { reach: LAND.w / 2 + 20, open: 0.25, slam: 0.25, claws: [0.45, 0.85], bleed: 1.02, hop: 1.15, paws: 48 };   // paws: how far in front of itself the cat claws
  const LEAP_HEIGHT = 55;
  // Where the claws land: the Claws point on the knight's frames (Player_Death; move it in GDevelop's point editor). Without it, low on his middle.
  function clawSpot() { const P = k.player(); return P && P.getPointX ? [P.getPointX("Claws"), P.getPointY("Claws")] : [k.realX(), k.CFG.ground - 18]; }
  let pinned = null;                                       // while it holds the player: what release() has to put back
  const pnum = n => { const v = k.pv(n); return v ? v.getAsNumber() : 0; };
  const pset = (n, x) => { const v = k.pv(n); if (v) v.setNumber(x); };
  const pbool = (n, b) => { const v = k.pv(n); if (v) v.setBoolean(b); };
  // What the landing meets: null (nothing to catch), "petals" (Petal counter), "blocked" (Roll deflect's perfect block) or "caught".
  function tryGrab(at) {
    const P = k.player();
    if (!P || Math.abs(k.realX() - at) > GRAB.reach || ["Iframe", "RespawnIframe", "IsDead", "IsDeathblow", "IsGrabbed"].some(k.pflag)) return null;
    if (pnum("PetalGuardLeft") > 0) { pset("PetalSoak", 1); pset("PetalShield", 1); pset("PetalGuardLeft", 0); pbool("IsGrabbed", true); pbool("IsHurt", false); return "petals"; }   // (the powers script takes it from here)
    const since = P.getTimerElapsedTimeInSeconds ? P.getTimerElapsedTimeInSeconds("DeflectTimer") : null;
    if (k.pflag("IsDeflecting") && pnum("FacingOk") === 1 && pnum("RollDeflectOn") === 1 && since !== null && since <= pnum("DeflectWindow") * pnum("PerfectFractionNow")) return "blocked";
    return "caught";
  }
  // The sword stops it: posture on the cat, a perfect deflect for the player, the clash and a spark; the cat is thrown back and left open.
  function* blocked() {
    const P = k.player();
    k.set("Posture", Math.min(k.num("MaxPosture"), k.num("Posture") + pnum("DeflectPostureDamage"))); k.o.resetTimer("PostureRegenTimer");
    pbool("DeflectBlocked", true); pset("PerfectCount", pnum("PerfectCount") + 1);
    pset("HitStopLeft", Math.max(pnum("HitStopLeft"), pnum("HitStopDeflect"))); pset("ShakeLeft", pnum("ShakeTime")); pset("ShakeStrength", Math.max(pnum("ShakeStrength"), pnum("ShakeDeflect")));
    k.sfx("assets/Sfx/deflect_clash_mid_echo.wav", 51);
    const spark = k.scene.createObject("Deflect_Spark");
    if (spark) { spark.setPosition(P.getPointX ? P.getPointX("Blade") : k.realX(), P.getPointY ? P.getPointY("Blade") : k.CFG.ground - 90); if (spark.setAnimationIndex) spark.setAnimationIndex(Math.floor(k.rand(0, 3))); if (spark.setBlendMode) spark.setBlendMode(1); }
    yield* k.arc(clampX(k.x - k.facing * 170), 70, 0.3, u => k.show(u < 0.5 ? "jumpUp" : "jumpDown", Math.min(3, Math.floor((u < 0.5 ? u * 2 : (u - 0.5) * 2) * 4))));
    yield* k.play("stop", { speed: 0.6 }); yield* k.idleFor(0.7);   // the punish window
  }
  // One claw into the pinned player: damage that can be rallied back, his blood, the sound and a shake.
  function claw(n) {
    const P = k.player(), hurt = dmg("GrabDamage") / GRAB.claws.length;
    pset("Health", pnum("Health") - hurt); pset("PendingRally", pnum("PendingRally") + hurt); pset("MaxRally", pnum("PendingRally")); if (P.resetTimer) P.resetTimer("RallyTimer");
    pset("HitStopLeft", Math.max(pnum("HitStopLeft"), pnum("HitStopHit"))); pset("ShakeLeft", pnum("ShakeTime")); pset("ShakeStrength", Math.max(pnum("ShakeStrength"), pnum(n ? "ShakeBreak" : "ShakeHit")));
    if (!n) pset("PlayerHits", pnum("PlayerHits") + 1);
    k.setFlag("JustHitPlayer", true);
    const spot = clawSpot();
    k.sfx("assets/Sfx/slash_flesh_01.wav", 85); k.fxOnce("Cat_Slash", n ? "CrossX" : "Diagonal", spot[0], spot[1], k.facing < 0);
    // The blood: as for the Samurai's grab stab (tools/fx/grab_blood.js), a splash flying away from the attacker, from where the claws landed.
    const blood = k.scene.createObject("BloodSprite");
    if (blood) {
      const left = k.facing > 0;                             // the cat faces right, so it is on the left of him: the blood flies right, unflipped
      if (blood.setLayer) blood.setLayer("Background");
      { const bg = k.scene.getLayer("Background"); if (bg && bg.getDefaultZOrder) blood.setZOrder(bg.getDefaultZOrder()); }   // as the Create action does: z 0 is behind the backdrops
      blood.setPosition(spot[0] + (left ? -10 : 10), spot[1]);
      if (blood.setAnimationIndex) blood.setAnimationIndex(Math.floor(k.rand(0, 9)));
      if (blood.setScale) blood.setScale(k.rand(1, 1.4));
      if (blood.flipX) blood.flipX(!left);
    }
  }
  // The knight on his back: the death animation's frames, stepped by hand (0 standing, 9 flat).
  function knight(frame) { const P = k.player(); if (!P) return; if (P.getAnimationName() !== "Player_Death") P.setAnimationName("Player_Death"); P.setAnimationFrame(Math.max(0, Math.min(9, frame))); if (P.pauseAnimation) P.pauseAnimation(); }
  // Lets go, however the pin ends (it is also part of the kit's cleanup, so any interrupt does it).
  function release() {
    if (!pinned) return;
    const was = pinned; pinned = null; k.invuln(false); k.y = k.CFG.ground;
    if (k.o.setZOrder) k.o.setZOrder(was.z);
    const P = k.player(); if (!P) return;
    if (!k.pflag("IsDead")) { pbool("IsGrabbed", false); pbool("ControlsLocked", false); P.setAnimationName("Player_Idle"); }
    if (P.playAnimation) P.playAnimation();               // (never left paused: the death waits for its animation to end)
  }
  function* pin() {
    const P = k.player(), lives = pnum("Lives");
    pinned = { z: k.o.getZOrder ? k.o.getZOrder() : 0 };
    // He lets go of whatever he was doing.
    pbool("IsGrabbed", true); pbool("ControlsLocked", true);
    for (const n of ["IsAttacking", "IsDeflecting", "IsRolling", "IsLunging", "IsHurt", "AllowCombo", "RollQueued", "DeflectQueued"]) pbool(n, false);
    pset("ComboStep", 0);
    k.invuln(true);                                       // as the Samurai in his grab: nothing breaks the pin from outside
    if (k.o.setZOrder && P.getZOrder) k.o.setZOrder(P.getZOrder() + 1);
    k.sfx("assets/Sfx/body_fall_01.wav", 85); cry("hiss");
    // Someone else ended it: Metal coat released him, or the claws took a life.
    const over = () => !k.pflag("IsGrabbed") || pnum("Lives") < lives;
    let t = 0, n = 0, bled = false;
    while (t < GRAB.hop) {
      knight(Math.floor(t / GRAB.slam * 10));
      k.x = clawSpot()[0] - k.facing * GRAB.paws; k.y = k.CFG.ground;   // on the floor, just short of the spot, its front paws on it
      k.show("dig", Math.floor(t / 0.06) % k.CFG.anims.dig.n);              // low over him, the front paws working (the rearing scratch pose clawed the air)
      if (n < GRAB.claws.length && t >= GRAB.claws[n]) claw(n++);
      yield; t += k.dt;
      if (over()) { release(); yield* k.play("hurt"); yield* k.wait(0.3); return; }
      if (!bled && t >= GRAB.bleed) { bled = true; bleedOut(); }     // the grab bleeds at once, whatever the meter (not if the pin was broken first)
    }
    // It hops off backwards (or to the other side if there is no room), and he gets up.
    let to = clampX(k.x - k.facing * 200); if (Math.abs(to - k.x) < 120) to = clampX(k.x + k.facing * 200);
    cry("meow");
    yield* k.arc(to, LEAP_HEIGHT, 0.4, u => { knight(Math.floor((1 - u) * 10)); k.show(u < 0.5 ? "jumpUp" : "jumpDown", Math.min(3, Math.floor((u < 0.5 ? u * 2 : (u - 0.5) * 2) * 4))); });
    release(); k.facePlayer(); landDust();
    yield* k.play("stop", { speed: 1.2 }); yield* k.idleFor(0.3);
  }
  function* pounce(times) {
    const grab = phase() >= 2;                                // the first life's pounce is a plain hit
    k.setState("Pounce");
    for (let n = 0; n < (times || 1); n++) {
      k.facePlayer();
      const hiss = n ? 1.8 : byPhase(1.15, 1.35, 1.6), crouch = byPhase(0.3, 0.25, 0.2), dur = 0.4;
      k.telegraph((grab ? k.duration("aggress") / hiss : 0) + 0.14 + crouch + dur);   // the landing is the hit
      if (grab) { cry("hiss"); yield* k.play("aggress", { speed: hiss }); }          // THE GRAB'S TELL: a hiss, fur up...
      k.facePlayer();
      const target = clampX(k.px() + k.facing * -20);                  // fixed from the glare on: the zone shows where it will land
      const land = k.zoneOn({ dx: 0, w: LAND.w, dy: LAND.dy, h: LAND.h, follow: false, x: target - LAND.w / 2 }, "body");
      glint(grab ? "Red" : "Yellow"); if (!grab) k.show("pounce", 0);
      yield* k.wait(0.14);                                             // ...then the red glare: a grab, no deflecting it (yellow: the pounce, deflect it)
      yield* k.hold("pounce", 0, 0.06); yield* k.hold("pounce", 1, crouch); // the crouch: nothing moves for a moment
      cry("meow"); swish();
      // A low, flat leap in the stretched sprint frames. (Not the pounce row's leap frames 2 to 5: one draws the cat much smaller, and they paint it up to
      // 147 px above its feet, on top of the arc.) Nothing hurts in the air or at the push-off.
      yield* k.arc(target, LEAP_HEIGHT, dur, u => k.show("dash", Math.min(k.CFG.anims.dash.n - 1, Math.floor(u * k.CFG.anims.dash.n))));
      landDust(1.3);
      if (!grab) {                                            // THE POUNCE: the landing is the hit (it takes over the zone that showed where), deflected from any side
        k.hitbox(Object.assign({ dmg: dmg("PounceDamage"), life: 0.25, kind: "body", zone: land, directional: 0 }, LAND));
        yield* k.hold("pounce", 6, 0.12);
        yield* k.hold("pounce", 7, byPhase(0.7, 0.55, 0.4));  // landed: a gap to punish
        continue;
      }
      if (k.lure && Math.abs(k.lure.d.x - target) <= GRAB.reach) k.fool();   // it closes on the decoy (a grab has no hitbox to do it)
      if (land) land.hit = true;                            // the zone flashes while the grab is live
      let caught = null, open = 0;
      while (open < GRAB.open && !caught) { k.show("pounce", open < 0.12 ? 6 : 7); caught = tryGrab(target); if (!caught) { yield; open += k.dt; } }
      k.zoneOff(land);
      if (caught === "caught") { yield* pin(); return; }     // (a catch ends the move: no second pounce on a player getting up)
      if (caught === "blocked") { yield* blocked(); return; }
      yield* k.hold("pounce", 7, byPhase(0.7, 0.55, 0.4)); // landed: a gap to punish
      if (caught === "petals") return;
    }
  }
  // The zoomies: a play bow (rear up, tail high: the tell), then a sprint through the player to the far wall and a skid.
  // The body is the weapon, so it is best rolled through (a deflect timed at contact still works). In the last life it turns and comes back.
  function* zoomies() {
    k.setState("Zoomies");
    k.facePlayer(); let dir = k.facing;                   // the lane is chosen here and locked: dodging round him during the bow changes nothing
    {
      const far0 = dir > 0 ? k.CFG.maxX : k.CFG.minX;   // the lane it will run down pulses while it plays the bow
      const lane = k.zoneOn({ dx: 0, w: Math.abs(far0 - k.x), dy: -100, h: 100, follow: false, x: Math.min(k.x, far0) }, "body");
      k.telegraph(k.duration("bowPlay") / byPhase(1, 1.15, 1.3) + k.dist() / k.num("DashSpeed"));
      glint("Yellow"); yield* k.play("bowPlay", { speed: byPhase(1, 1.15, 1.3) }); k.zoneOff(lane);
    }
    const passes = byPhase(1, 1, 2);
    for (let n = 0; n < passes; n++) {
      if (n) { dir = -dir; k.face(dir); }                   // the second pass comes straight back the way it went (it does not look for the player)
      const far = dir > 0 ? k.CFG.maxX : k.CFG.minX; cry("meow");
      const box = k.hitbox(Object.assign({ dmg: dmg("DashDamage"), life: 2, kind: "body" }, BODY));
      let f = 0, ft = 0;
      while ((far - k.x) * dir > 0) {
        yield; k.x = k.x + dir * k.num("DashSpeed") * k.dt; ft += k.dt; if (ft >= 0.06) { ft = 0; f = (f + 1) % 5; } k.show("dash", f);
      }
      k.dropHit(box);
      k.face(-dir); yield* k.play("stop", { speed: 1.2 });
      if (n < passes - 1) yield* k.idleFor(0.25);
    }
    yield* k.idleFor(byPhase(0.8, 0.6, 0.5));
  }
  // Dig: the cat paws a hole and vanishes; a mound creeps under the player and, after a beat that shows it stopping, the cat
  // erupts from it straight up. Roll out from over the mound (a deflect at the eruption works too). (Life 2 and 1.)
  function* burrow() {
    k.setState("Burrow");
    k.facePlayer(); yield* k.play("dig", { speed: 1 });
    k.invuln(true); k.o.hide(true);
    const m = k.spawnFx("Cat_Mound", k.x, k.CFG.ground); if (m) { mounds.push(m); m.o.setAnimationName("Rise"); m.o.setAnimationFrame(0); m.o.pauseAnimation(); }
    let x = k.x, t = 0, boom = null; const follow = byPhase(1.5, 1.4, 1.1), freeze = 0.55;
    const speed = Math.max(k.num("MoundSpeed"), Math.abs(k.px() - x) / (follow * 0.55));   // however far away he is, it gets there with time to spare
    while (t < follow + freeze) {
      yield; t += k.dt; const going = t < follow;
      if (!going && !boom) boom = k.zoneOn({ dx: 0, w: 130, dy: -290, h: 290, follow: false, x: x - 65 }, "body"); // it has stopped: this is where it comes up
      if (going) { const d = k.px() - x; x += Math.sign(d) * Math.min(Math.abs(d), speed * k.dt); }
      if (m) { m.o.setPosition(x, k.CFG.ground); const shake = going ? 0 : Math.sin(t * 90) * 3; m.o.setX(x + shake); m.o.setAnimationFrame(going ? (Math.floor(t * 8) % 2) : 2 + (Math.floor(t * 20) % 2)); }
    }
    k.o.setX(x); k.o.hide(false); k.invuln(false); k.face(k.dirToPlayer());   // (not k.x: that clamps to the arena and he came up short of a player standing near a wall)
    if (m) { mounds.splice(mounds.indexOf(m), 1); k.dropFx(m); }
    cry("hiss");
    k.hitbox({ dmg: dmg("BurrowDamage"), dx: 0, w: 130, dy: -290, h: 290, life: 0.32, follow: false, x: k.x - 65, directional: 0, kind: "body", zone: boom });
    // Straight up and straight down: jumpUp 0 to 2, then jumpDown 1 to 3 (jumpDown 0 is a flat, stretched pose that flashed between the two).
    yield* k.arc(k.x, 230, 0.55, u => k.show(u < 0.5 ? "jumpUp" : "jumpDown", u < 0.5 ? Math.min(2, Math.floor(u * 6)) : 1 + Math.min(2, Math.floor((u - 0.5) * 6))));
    landDust();
    const rest = byPhase(0.8, 0.7, 0.6); yield* k.hold("jumpDown", 3, 0.1);       // a beat to land, then he settles (the skid, then idle) instead of staying frozen
    yield* k.play("stop", { speed: 1.2 }); yield* k.idleFor(Math.max(0.1, rest - 0.1 - k.duration("stop") / 1.2));
  }
  // Claw flurry: rears up, then three spinning swipes on both sides. One deflect stops all of them (shared).
  function* flurry() {
    k.setState("Flurry"); k.facePlayer();
    yield* chase(100, 2.2);
    const fspec = { dmg: dmg("ScratchDamage"), dx: -150, w: 300, dy: -190, h: 190, life: 0.2, directional: 0, shared: true };
    const fz = k.zoneOn(fspec);
    k.telegraph(k.duration("rear", 0, 4) / 0.8 + 0.3);
    yield* k.play("rear", { to: 4, speed: 0.8 });      // rising on the hind legs
    k.show("rear", 5); glint("Red"); yield* k.wait(0.3);   // stood up: the red glint (a dangerous one), THEN the claws
    cry("hiss");
    for (let n = 0; n < 3; n++) {
      swish();
      claws(k.hitbox(Object.assign({}, fspec, n === 0 ? { zone: fz } : {})), dmg("BleedFlurry"));
      const round = ["Horizontal", "Diagonal", "CrossX"][n]; clawSlash(round); clawSlash(round, true);   // claws out on both sides
      yield* k.play("scratch", { speed: 1.1, to: 3 });
    }
    yield* k.play("rear", { from: 11, to: 15, speed: 1 }); // dropping back down
    yield* k.idleFor(0.5);
  }
  // Maul (last life): rises high on its hind legs, roaring (a long, readable tell), then slams down in front of it.
  function* maul() {
    k.setState("Maul"); k.facePlayer();
    yield* chase(160, 1.4);
    cry("hiss");
    const mspec = { dmg: dmg("MaulDamage"), dx: 0, w: 250, dy: -210, h: 210, life: 0.22 };
    const mz = k.zoneOn(mspec);
    k.telegraph(k.duration("rear", 0, 7) / 0.55 + 0.3);
    yield* k.play("rear", { to: 7, speed: 0.55 });     // up, up, up
    glint("Red"); yield* k.wait(0.3);                   // stood up: the red glint (the most dangerous move), THEN the slam
    swish(); cry("meow");
    claws(k.hitbox(Object.assign({ zone: mz }, mspec)), dmg("BleedMaul")); clawSlash("CrossX", false, 90, 1.9);   // the big one
    yield* k.play("rear", { from: 8, to: 12, speed: 1.1 });
    yield* k.hold("rear", 13, byPhase(1, 1, 0.9));      // the slam leaves it open
    yield* k.play("rear", { from: 14, to: 15 });
  }
  // A hiss that shakes the player's timing: the fur goes up and the cat waits a random beat before the next move.
  function* hissFeint() { k.setState("Hiss"); k.facePlayer(); cry("hiss"); yield* k.play("aggress"); yield* k.wait(k.rand(0.1, 0.45)); }

  // ---- Reactions ------------------------------------------------------------------------------------------------------
  // Back-flip away from a swing it dodged (a free, safe hop; the player's swing hit nothing).
  function* dodge() {
    k.invuln(true); k.setFlag("WillDodgeHit", false); lastDodge = k.t; k.facePlayer();
    const to = Math.max(k.CFG.minX, Math.min(k.CFG.maxX, k.x - k.facing * 300));
    yield* k.arc(to, 150, 0.45, u => k.show(u < 0.5 ? "jumpUp" : "jumpDown", Math.min(3, Math.floor((u < 0.5 ? u * 2 : (u - 0.5) * 2) * 4))));
    k.invuln(false); yield* k.idleFor(0.25);
  }
  function* stagger() { k.clearHits(); yield* k.play("hurt"); yield* k.wait(0.15); }
  // Stunned: it sits down heavily, lies down, and dozes: the loaf, then asleep, over and over until it wakes.
  function* stunned() {
    k.invuln(false);
    for (const m of mounds.splice(0)) k.dropFx(m); k.o.hide(false);
    yield* k.play("sitDown"); yield* k.play("rest_in");
    while (true) { yield* k.play("rest"); yield* k.play("dream"); }
  }
  function* recover() { yield* k.play("sitUp"); yield* k.idleFor(0.25); }
  // A life is gone: knocked flat, a beat on the floor, then back from the ghost halo somewhere else, with a hiss.
  function* lifeLost(wasDown) {
    k.invuln(true); k.clearShots(); k.set("Posture", 0); k.setFlag("IsPostureBroken", false);
    k.o.hide(false); cry("meow");
    if (wasDown) k.show("death", 4); else yield* k.play("death", { to: 4 }); // already flat if it was stunned
    yield* k.wait(0.7);
    const side = k.px() < 640 ? k.CFG.maxX - 130 : k.CFG.minX + 130;
    k.x = side; k.facePlayer();
    yield* k.play("spawn", { speed: 0.9 });
    yield* k.play("sit", { to: 3 });                          // a smug wash after the comeback
    yield* k.play("aggress"); cry("hiss");
    k.invuln(false); dodgeEvery = 3; dodgeCount = 0;
    yield* k.wait(0.4);
  }
  function* died(held) {
    k.invuln(true); k.clearShots(); bars(true); k.o.hide(false);
    for (const m of mounds) k.dropFx(m);
    cry("meow");
    yield* k.play("death", { from: held ? 4 : 0 });
    while (true) { k.show("death", 11); yield; }
  }
  function* idle() { k.clearHits(); k.face(k.facing); while (true) { yield* k.play("idle"); } }
  // The opening, and the hidden ending. The cat hisses, then walks toward the player. Nothing can hurt it yet. If the player never
  // attacks, it sits down in front of him and a prompt (F) comes up: F kneels him to pet it, the fight ends in peace, and the cat joins
  // him (BossesBeaten.Cat_Friend, which the hub reads to put the cat in the hall). The first swing, lunge or hit on it turns it hostile for
  // good: it hisses again and the fight begins.
  const PROMPT_DELAY = 3;                                  // seconds from sitting down to the F prompt showing
  let provokedYet = false, prompt = null, hearts = [], sitSince = 1e9;
  const promptReady = () => k.t - sitSince >= PROMPT_DELAY;
  const provoked = () => provokedYet || (provokedYet = k.pflag("AttackPressed") || k.pflag("IsAttacking") || k.pflag("IsLunging") || k.flag("JustHitByPlayer") || k.num("Health") < k.num("MaxHealth"));
  const layer = () => (k.scene.getLayer ? k.scene.getLayer("").getRenderer().getRendererObject() : null);
  function showPrompt(on) {
    if (typeof PIXI === "undefined" || !layer()) return;
    if (on && !prompt) {
      const c = new PIXI.Container(), g = new PIXI.Graphics();
      g.beginFill(0x000000, 0.65); g.drawRoundedRect(-17, -17, 34, 34, 7); g.endFill(); g.lineStyle(2, 0xd9c27a, 1); g.drawRoundedRect(-17, -17, 34, 34, 7);
      const t = new PIXI.Text("F", { fontFamily: "Georgia, serif", fontSize: 22, fill: 0xffffff }); if (t.anchor) t.anchor.set(0.5);
      c.addChild(g); c.addChild(t); c.zIndex = 1000000; layer().addChild(c); prompt = c;
    }
    if (prompt) { prompt.visible = !!on; if (on) { prompt.x = k.x; prompt.y = k.CFG.ground - 250 + Math.sin(k.t * 4) * 4; } }
  }
  function floatHeart() {
    if (typeof PIXI === "undefined" || !layer()) return;
    // Hearts rise from the space BETWEEN the knight and the cat, at the height of his hand, in a few sizes.
    const h = new PIXI.Graphics(), sc = k.rand(0.9, 1.7); h.beginFill(k.pick([0xe0485c, 0xff6f86, 0xf2899b]), 1); h.drawCircle(-4, -3, 5); h.drawCircle(4, -3, 5); h.drawPolygon([-9, -1, 9, -1, 0, 10]); h.endFill();
    if (h.scale && h.scale.set) h.scale.set(sc);
    h.x = (k.x + k.realX()) / 2 + k.rand(-22, 22); h.y = k.CFG.ground - 100 + k.rand(-15, 15); h.zIndex = 1000001; layer().addChild(h); hearts.push({ g: h, t: 0, dx: k.rand(-14, 14), ph: k.rand(0, 6.28) });
  }
  function tickHearts() { for (const h of hearts.slice()) { h.t += k.dt; h.g.y -= 60 * k.dt; h.g.x += h.dx * k.dt + Math.sin(h.t * 5 + h.ph) * 0.6; h.g.alpha = Math.max(0, 1 - h.t / 1.6); if (h.t > 1.6) { h.g.destroy(); hearts.splice(hearts.indexOf(h), 1); } } }
  function tidyUi() { showPrompt(false); for (const h of hearts.splice(0)) h.g.destroy(); if (prompt) { prompt.destroy(); prompt = null; } }
  function* angry() { showPrompt(false); k.facePlayer(); cry("hiss"); yield* k.play("aggress"); k.invuln(false); }
  // The scene both gentle endings share (the pet ending and the mercy): the knight steps up, kneels and strokes the cat, and the screen fades to black.
  function* petScene() {
    const P = k.player(), pv = P.getVariables();
    for (const n of ["IsAttacking", "IsDeflecting", "IsRolling", "IsLunging", "AllowCombo"]) pv.get(n).setBoolean(false);
    pv.get("ControlsLocked").setBoolean(true); pv.get("Iframe").setBoolean(true);
    const dir = k.x >= k.realX() ? 1 : -1; P.flipX(dir < 0); k.face(-dir);
    const setAnim = n => { if (P.getAnimationName() !== n) { P.setAnimationName(n); P.setAnimationFrame(0); P.playAnimation(); } };
    // The cat is drawn IN FRONT of the knight from here on: his reaching arm is behind its body, which hides the rough parts.
    if (k.o.setZOrder && P.getZOrder) k.o.setZOrder(P.getZOrder() + 1);
    // Step to the cat (close: the reaching hand ends inside the cat's outline), then kneel. At a mercy he may be right on top of it, so he
    // steps back as well as up; against a wall with no room on his side, he goes round to the other.
    let side = dir; if (k.x - side * 96 < 40 || k.x - side * 96 > 1240) side = -side;
    const spot = k.x - side * 96;
    let t = 0; while (Math.abs(k.realX() - spot) > 1 && t < 2) { yield; t += k.dt; setAnim("Player_Run"); const d = spot - k.realX(); P.flipX(d < 0); P.setX(P.getX() + Math.sign(d) * Math.min(Math.abs(d), 330 * k.dt)); }
    P.flipX(side < 0); k.face(-side);
    setAnim("Player_Pet");
    // He kneels (3 frames, then holds) while the cat lies down in front of him; only then does the arm come out.
    t = 0; let f = 0, ft = 0; const lie = k.CFG.anims.rest_in.n;
    while (f < lie) { yield; t += k.dt; ft += k.dt; setAnim("Player_Pet"); k.show("rest_in", f); if (ft >= k.frameTime("rest_in", f)) { ft = 0; f++; } }
    t = 0; while (t < 0.4) { yield; t += k.dt; setAnim("Player_Pet"); k.show("rest_in", lie - 1); }
    t = 0; let beat = 0;
    while (t < 3.2) { yield; t += k.dt; setAnim("Player_PetStroke"); const nm = t < 1.6 ? "rest" : "dream"; k.show(nm, Math.floor(t * 7) % k.CFG.anims[nm].n); if (t > 0.5) { beat += k.dt; if (beat > 0.3) { beat = 0; floatHeart(); } } tickHearts(); }
    // Fade to black, then the hub: the fight counts as won, and the cat is a friend.
    let fade = 0, overlay = null;
    // The black goes on the UI layer, over the HP and stamina bars too (on the game's own layer they stayed on top of it).
    const top = k.scene.hasLayer && k.scene.hasLayer("UI") ? k.scene.getLayer("UI").getRenderer().getRendererObject() : layer();
    if (typeof PIXI !== "undefined" && top) { overlay = new PIXI.Graphics(); overlay.beginFill(0x000000, 1); overlay.drawRect(-100, -100, 1500, 900); overlay.endFill(); overlay.zIndex = 2000000; overlay.alpha = 0; top.addChild(overlay); }
    while (fade < 1.2) { yield; fade += k.dt; tickHearts(); if (overlay) overlay.alpha = Math.min(1, fade / 1.2); }
  }
  // Mercy (hold E at the last kneel, tools/mercy): the same scene. Combat_Shared has already saved Cat_Fight_Spared; the cat is then removed
  // behind the black, and the victory event takes the fight back to the hub.
  function* spared() {
    k.invuln(true); k.clearShots(); for (const m of mounds.splice(0)) k.dropFx(m); k.o.hide(false);
    yield* petScene();
    k.scene.__blackedOut = true;                           // the screen is black: the victory event goes straight to the hub, with no second wait and fade
    tidyUi(); k.finish();
    while (true) yield;
  }
  function* petting() {
    showPrompt(false); k.setState("Petting");
    yield* petScene();
    const g = k.scene.getGame().getVariables(), bb = g.get("BossesBeaten");
    bb.getChild("Cat_Fight").setBoolean(true); bb.getChild("Cat_Friend").setBoolean(true); g.get("JustBeaten").setString("Cat_Fight");
    tidyUi();
    if (typeof gdjs !== "undefined" && gdjs.evtTools && gdjs.evtTools.runtimeScene) gdjs.evtTools.runtimeScene.replaceScene(k.scene, "HUB_Area", false);
    k.friend = true;
    while (true) yield;
  }
  function* intro() {
    k.invuln(true); k.facePlayer(); k.setState("Intro");
    yield* k.idleFor(1.5, provoked);                                                  // breathing room: it stands there, tail twitching
    if (!provoked()) { cry("hiss"); yield* k.play("aggress", { until: provoked }); }  // then it hisses at you...
    while (true) {
      if (provoked()) { yield* angry(); return; }
      if (k.dist() > 230) { // ...and RUNS over, to bait an attack
        k.setState("Curious"); showPrompt(false);
        const came = yield* k.walkTo(k.px, k.num("RunSpeed"), "run", 170, 4, provoked);
        if (came && !provoked()) yield* k.play("stop", { speed: 1.2 });              // a skid, then it sits
        continue;
      }
      k.setState("Befriend"); k.facePlayer(); showPrompt(false); sitSince = k.t;       // the F prompt waits PROMPT_DELAY seconds after it sits down
      const input = typeof gdjs !== "undefined" && gdjs.evtTools && gdjs.evtTools.input;
      let f = 0, ft = 0;                                                                // sitting in front of you, the tail wagging; F is read every frame
      while (!provoked() && k.dist() <= 260) {
        yield; ft += k.dt; if (ft >= 0.14) { ft = 0; f = (f + 1) % 8; } k.show("sit", f); k.facePlayer();
        if (promptReady()) showPrompt(true);
        if (promptReady() && input && input.wasKeyJustPressed(k.scene, "f")) { yield* petting(); return; }   // F does nothing until the prompt shows
      }
    }
  }

  // ---- The director ----------------------------------------------------------------------------------------------------
  // A fixed rotation per life, with the player's distance deciding the opening when he stands right on it.
  const ROT = { 1: ["prowl", "A", "pounce", "B", "zoom", "pounce"], 2: ["A", "burrow", "pounce", "flurry", "B", "zoom", "C"], 3: ["C", "maul", "zoom", "burrow", "pounce", "flurry", "maul", "C"] };
  function* director() {
    if (k.state === "Intro") { k.setState("Intro"); yield* intro(); }
    if (k.debugIdle) { k.setState("DebugIdle"); k.facePlayer(); yield* k.idleFor(0.1); return; }   // debug idle (Numpad 0): no moves of its own, only the one a debug key starts
    k.setState("Neutral"); k.facePlayer();
    yield* k.idleFor(byPhase(0.35, 0.22, 0.12));
    const list = ROT[phase()]; let pick = list[rot++ % list.length];
    if (k.dist() < 150 && pick === "prowl") pick = "A"; // crowded: claw first
    if (pick === "prowl") { k.setState("Stalk"); yield* prowl(1.6); pick = k.dist() < 300 ? "A" : "pounce"; }
    k.setFlag("WillDodgeHit", false);
    if (phase() >= 2 && pick === "B" && Math.random() < 0.4) yield* hissFeint();   // (not before a pounce: the hiss is the pounce's own tell)
    if (pick === "A" || pick === "B" || pick === "C") yield* swipes(pick);
    else if (pick === "pounce") yield* pounce(phase() === 3 ? 2 : 1);
    else if (pick === "zoom") yield* zoomies();
    else if (pick === "burrow") yield* burrow();
    else if (pick === "flurry") yield* flurry();
    else if (pick === "maul") yield* maul();
    yield* k.idleFor(byPhase(0.55, 0.35, 0.2));
  }

  // Every move by name, for the debug keys and the tests (kit.force).
  const moves = { swipeA: () => swipes("A"), swipeB: hindKick, swipeC: () => swipes("C"), pounce: () => pounce(phase() === 3 ? 2 : 1), zoom: zoomies, burrow, flurry, maul, hiss: hissFeint, dodge, stagger, lifeLost };
  return {
    director, idle, died, lifeLost, stunned, recover, stagger, dodge, spared, moves, peaceful: () => !provokedYet, bleed: () => bleed,   // (the tests read the meter)
    canStagger: s => ["Neutral", "Stalk", "Swipe", "Hiss"].indexOf(s) >= 0,
    cleanup() { release(); for (const m of mounds.splice(0)) k.dropFx(m); k.o.hide(false); k.o.setOpacity && k.o.setOpacity(255); tidyUi(); },
    tick() { bleedDraw(); if (k.state === "Befriend") { showPrompt(k.dist() <= 260 && !provokedYet && promptReady()); } tickHearts(); },
    // Dodge decision, the Leaf Ranger's way: every DodgeEvery-th swing near it (2 to 4, re-rolled after each dodge) is dodged,
    // so a player can't count it out. The dodge itself happens when Combat_Shared flags that swing as dodged.
    watch() {
      bleedWatch();
      if (!provokedYet) provoked();                       // latched every frame: a swing is only flagged for one
      if (k.pflag("AttackPressed") && k.realDist() < 230 && (k.state === "Neutral" || k.state === "Stalk") && !k.flag("WillDodgeHit") && !k.flag("Invulnerable") && k.t - lastDodge >= k.num("DodgeCooldown")) {
        dodgeCount++;
        if (dodgeCount >= dodgeEvery) { k.setFlag("WillDodgeHit", true); dodgeCount = 0; dodgeEvery = Math.floor(k.rand(2, 5)); wantDodge = k.t; }
      }
      if (k.flag("WillDodgeHit") && k.t - wantDodge > 1.2 && k.state !== "Dodge") k.setFlag("WillDodgeHit", false);
    }
  };
}
