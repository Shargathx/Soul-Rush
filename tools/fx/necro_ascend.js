// The Ascend: the Necromancer rises over the ritual dais in the middle of the arena, out of reach of the sword, and rains bolts.
// tools/fx/necro_ascend_install.js puts this text in a script event near the top of the Necromancer_Boss sheet; these heading comments
// stay out of the sheet. It is not run by node.
//   When: every AscendEveryP1 (phase 2: AscendEveryP2) seconds he spends in Neutral (the first after AscendFirst), not in debug idle.
//         Numpad 9 (behind the DEBUG_KEYS gate) starts it now, from Neutral or debug idle.
//   1. "out": he fades out where he stands (AscendFade seconds) ...
//   2. "rise": ... and fades back in over the middle of the dais, rising AscendHeight px over AscendRise seconds; the pentagram flares.
//   3. "hover": for AscendTimeP1 (P2) seconds he hangs there, bobbing, facing the player, and every AscendGapP1 (P2) seconds casts:
//        a ring: AscendRingP1 (P2) bolts fanned down over the arena (from above: any deflect stops one), turning a little each time;
//        an aimed bolt at the player (deflect it facing him), and in phase 2 a second one just after.
//      He cannot be hurt by the sword or the powers (Invulnerable), but a deflected bolt flies back up to him: BoltReturnDamage and
//      BoltPosture, as on the ground. Enough of them break his posture: he falls out of the sky, stunned.
//   4. "land": he sinks back to the floor (AscendLand seconds) and carries on from Neutral.
//   If anything else takes him out of the Ascend (a posture break, a lost life, the death hold, the mercy), he drops to the floor.
// Deflected bolts: while he is up there (and until they arrive), a bolt turned back at him is flown home by this script (State "home"),
// because his sheet's own return only lands on him when he can be hurt.
const necros = runtimeScene.getObjects("Necromancer");
if (!necros.length) return;
const o = necros[0], v = o.getVariables(), V = n => v.get(n), num = n => V(n).getAsNumber();
const dt = runtimeScene.getElapsedTime() / 1000;
const st = o.__asc || (o.__asc = { clock: 0, first: true, key: false, phase: null, t: 0, lift: 0, ring: 0, cast: 0, drop: false });
const players = runtimeScene.getObjects("Player"), player = players[0];
const state = V("AIState").getAsString(), p2 = num("Phase") >= 2;
const ground = num("GroundY"), DAIS_X = 640, cx = () => (o.getAABBLeft() + o.getAABBRight()) / 2, cy = () => (o.getAABBTop() + o.getAABBBottom()) / 2;
const sm = runtimeScene.getGame().getSoundManager();
const sound = (f, vol, pitch) => { try { sm.playSound("assets/Sfx/necro/" + f + ".wav", false, vol, pitch || 1); } catch (e) { /* no sound */ } };
const spark = (x, y) => { const s = runtimeScene.createObject("Necro_Spark"); if (!s) return; s.setPosition(x, y); s.setZOrder(30); s.setAnimationName("Burst"); s.setAnimationFrame(0); if (s.setScale) s.setScale(3); };
const glowOf = () => runtimeScene.getObjects("Grave_Glow_Dais");
// The dais rises with him: its stone, its glow and the four brazier flames on it move up by the lift, and he stands on its top
// (DAIS_STEP px above the floor line), so his own lift is a little more than the dais's.
const DAIS_STEP = 51, daisParts = st.dais || (st.dais = ["Grave_Dais", "Grave_Glow_Dais", "Grave_Glow_Flame"].flatMap(n => runtimeScene.getObjects(n))
  .filter(p => p.getX() > DAIS_X - 220 && p.getX() < DAIS_X + 200 && p.getY() > 400).map(p => ({ p, y: p.getY() })));
const setY = y => { const lift = ground - y, height = num("AscendHeight") || 1; o.setY(ground - lift * (1 + DAIS_STEP / height)); for (const d of daisParts) d.p.setY(d.y - lift); };
const face = () => { if (!player) return; const left = player.getVariables().get("SeenX").getAsNumber() < cx(); V("Facing").setNumber(left ? -1 : 1); o.flipX(!left); };
const bolt = (x, y, ang, speed, dmg, directional) => {
  const b = runtimeScene.createObject("Necro_Bolt"); if (!b) return null;
  b.setPosition(x, y); b.setZOrder(20); b.setAnimationName("Fly"); b.setAnimationFrame(0); if (b.setScale) b.setScale(2);
  const bv = b.getVariables();
  bv.get("Kind").setString("bolt"); bv.get("State").setString("fly"); bv.get("Life").setNumber(0); bv.get("HasHit").setBoolean(false); bv.get("IsMelee").setBoolean(false);
  bv.get("SharedDeflect").setNumber(0); bv.get("Directional").setNumber(directional); bv.get("PostureScale").setNumber(1); bv.get("Damage").setNumber(dmg);
  bv.get("Ang").setNumber(ang); bv.get("Vx").setNumber(Math.cos(ang) * speed); bv.get("Vy").setNumber(Math.sin(ang) * speed);
  return b;
};

// ---- Bolts turned back at him while he is up: fly them home and land them ---------------------------------------------------------
for (const b of runtimeScene.getObjects("Necro_Bolt")) {
  const bv = b.getVariables(), bs = bv.get("State").getAsString();
  if (bs === "back" && st.phase) bv.get("State").setString("home");
  if (bv.get("State").getAsString() !== "home") continue;
  const dx = cx() - b.getX(), dy = cy() - b.getY(), d = Math.hypot(dx, dy), sp = num("BoltSpeed") * 1.3;
  if (d > 36) { const a = Math.atan2(dy, dx); bv.get("Ang").setNumber(a); b.setX(b.getX() + Math.cos(a) * sp * dt); b.setY(b.getY() + Math.sin(a) * sp * dt); continue; }
  spark(b.getX(), b.getY()); sound("necro_impact", 75, 0.8);
  const shielded = ["Intro", "Rekindle", "Dead", "Blink"].indexOf(state) >= 0 || (V("Invulnerable").getAsBoolean() && state !== "Ascend");
  if (!shielded && !V("IsPostureBroken").getAsBoolean()) {
    V("Posture").setNumber(num("Posture") + num("BoltPosture")); if (o.resetTimer) o.resetTimer("PostureRegenTimer");
    V("Health").setNumber(num("Health") - num("BoltReturnDamage")); V("HitFlash").setNumber(0.12);
  }
  b.deleteFromScene(runtimeScene);
}

// ---- Dropped out of it (something else took over): fall to the floor ----------------------------------------------------------------
if (st.phase && state !== "Ascend") { st.phase = null; st.drop = true; o.setOpacity(255); if (state === "Neutral" || state === "Idle") V("Invulnerable").setBoolean(false); }
if (st.drop) {
  st.lift = Math.max(0, st.lift - 900 * dt); setY(ground - st.lift);
  if (st.lift <= 0) { st.drop = false; spark(cx(), ground + 330); sound("necro_impact", 60, 0.6); }
}

// ---- Starting it -------------------------------------------------------------------------------------------------------------
let keyDown = false;
try { keyDown = gdjs.evtTools.input.isKeyPressed(runtimeScene, "Numpad9"); } catch (e) { keyDown = false; }
const pressed = keyDown && !st.key; st.key = keyDown;
const idle = num("DebugIdle") >= 1, alive = player && player.getVariables().get("Health").getAsNumber() > 0;
if (!st.phase && !st.drop && state === "Neutral" && alive) {
  if (!idle) st.clock += dt;
  const due = st.first ? num("AscendFirst") : num(p2 ? "AscendEveryP2" : "AscendEveryP1");
  if ((!idle && st.clock >= due) || pressed) {
    st.phase = "out"; st.t = 0; st.clock = 0; st.first = false; st.ring = 0; st.cast = 0;
    V("AIState").setString("Ascend"); V("Step").setNumber(0); V("StateT").setNumber(0); V("Code").setString(""); V("Invulnerable").setBoolean(true);
    o.setAnimationName("Float"); sound("necro_blink", 60);
  }
} else if (state !== "Neutral" && state !== "Ascend") { /* the clock only runs in Neutral */ }

// ---- The Ascend ----------------------------------------------------------------------------------------------------------------
if (st.phase) {
  st.t += dt;
  const fade = num("AscendFade"), riseT = num("AscendRise"), height = num("AscendHeight"), hover = num(p2 ? "AscendTimeP2" : "AscendTimeP1"), landT = num("AscendLand");
  V("Invulnerable").setBoolean(true);
  if (st.phase === "out") {
    o.setOpacity(Math.round(255 * Math.max(0, 1 - st.t / fade)));
    if (st.t >= fade) { o.setX(o.getX() + DAIS_X - cx()); st.phase = "rise"; st.t = 0; sound("necro_call", 70, 0.8); for (const g of glowOf()) g.__hot = 1; }
  } else if (st.phase === "rise") {
    const k = Math.min(1, st.t / riseT), e = 1 - (1 - k) * (1 - k);
    o.setOpacity(Math.round(255 * Math.min(1, st.t / 0.3))); st.lift = height * e; setY(ground - st.lift); face();
    if (k >= 1) { st.phase = "hover"; st.t = 0; st.cast = 0.4; }
  } else if (st.phase === "hover") {
    st.lift = height + Math.sin(st.t * 2.4) * 6; setY(ground - st.lift); face();
    st.cast -= dt;
    if (st.cast <= 0 && st.t < hover - 0.4) {
      st.cast = num(p2 ? "AscendGapP2" : "AscendGapP1");
      const x = cx(), y = cy() + 20;
      if (st.ring % 2 === 0) {
        const n = num(p2 ? "AscendRingP2" : "AscendRingP1"), turn = (st.ring / 2) % 2 ? 0.5 : 0;
        for (let i = 0; i < n; i++) { const a = (20 + (i + turn) / n * 140) * Math.PI / 180; bolt(x, y, a, num("AscendRingSpeed"), num("AscendRingDamage"), 0); }
        o.setAnimationName("Cast"); o.setAnimationFrame(8); sound("necro_charge", 60, 1.2);
      } else {
        const aim = () => { const px = player.getVariables().get("SeenX").getAsNumber(), py = (player.getAABBTop() + player.getAABBBottom()) / 2; return Math.atan2(py - y, px - x); };
        bolt(x, y, aim(), num("BoltSpeed"), num("BoltDamage"), 1);
        if (p2) st.second = 0.25;
        o.setAnimationName("Summon"); o.setAnimationFrame(11); sound("necro_bolt", 70);
      }
      st.ring++;
    }
    if (st.second !== undefined) { st.second -= dt; if (st.second <= 0) { const x = cx(), y = cy() + 20, px = player.getVariables().get("SeenX").getAsNumber(), py = (player.getAABBTop() + player.getAABBBottom()) / 2; bolt(x, y, Math.atan2(py - y, px - x), num("BoltSpeed"), num("BoltDamage"), 1); sound("necro_bolt", 60, 1.1); st.second = undefined; } }
    if (o.getAnimationName() !== "Float" && st.cast < num(p2 ? "AscendGapP2" : "AscendGapP1") - 0.3) o.setAnimationName("Float");
    if (st.t >= hover) { st.phase = "land"; st.t = 0; o.setAnimationName("Float"); }
  } else if (st.phase === "land") {
    const k = Math.min(1, st.t / landT); st.lift = (height) * (1 - k * k); setY(ground - st.lift); face();
    if (k >= 1) {
      st.phase = null; st.lift = 0; setY(ground);
      V("AIState").setString("Neutral"); V("Step").setNumber(0); V("StateT").setNumber(0); V("Invulnerable").setBoolean(false);
      if (o.resetTimer) o.resetTimer("ActionTimer");
      o.setAnimationName("Idle"); spark(cx(), ground + 330);
    }
  }
}
// The pentagram flares while he is up, and settles after.
for (const g of glowOf()) { const hot = st.phase ? 1 : 0; g.__hot = Math.max(hot, (g.__hot || 0) - dt * 0.8); if (g.__hot > 0) g.setOpacity(Math.round(180 + 75 * g.__hot * (0.8 + 0.2 * Math.sin(st.t * 12)))); }
