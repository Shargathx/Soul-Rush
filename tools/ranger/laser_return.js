// The Leaf Ranger's LASER RETURN (the user's design, 2026-12-07). tools/ranger/build.js puts this text in a script event at the END of the
// Leaf_Ranger_Boss sheet. These heading comments stay out of the sheet. It is not run by node.
// A deflected laser (the ground beam, its hitbox Kind "laser", or the sniper perch's, Kind "perch") sends a bolt of its own green light out of the
// player's blade straight at him, and it knocks him down when it lands: off the branch (the perch's fall, as before), or on the ground into the
// kneel of the perch's landing (PerchStun) for PerchStunTime s. Either way he takes PerchPostureDamage posture (a full bar starts a real break).
// While the bolt flies his state is "LaserHit" (none of his events act in it) and he holds still. This is the laser's own payoff, so the player
// learns it is meant to be deflected; it is not the Projectile return brand passive (that one watches arrows and thrown blades only).
// The sheet's two laser events clear Player.DeflectBlocked when they fire, so a deflect of the laser is told apart from being hit by it.
const rangers = runtimeScene.getObjects("Leaf_Ranger"), players = runtimeScene.getObjects("Player");
if (!rangers.length || !players.length) return;
const ranger = rangers[0], player = players[0], rv = ranger.getVariables(), pv = player.getVariables();
const num = n => rv.get(n).getAsNumber(), set = (n, x) => rv.get(n).setNumber(x), state = () => rv.get("AIState").getAsString();
const dt = Math.min(0.05, runtimeScene.getElapsedTime() / 1000);
const st = runtimeScene.__laserReturn || (runtimeScene.__laserReturn = { shot: null });
const sfx = (file, volume) => { try { runtimeScene.getGame().getSoundManager().playSound(file, false, volume, 1); } catch (e) { /* no sound */ } };
const BODY = 80;                                   // his chest: this far under his Y (the ground beam leaves at Y + 70, his bow)
const TRAIL = 110, HIT_DIST = 24, RING = 0.25;
const target = () => [ranger.getCenterXInScene(), ranger.getY() + BODY];
const pose = (name, play) => { ranger.setAnimationName(name); ranger.setAnimationFrame(0); if (play) ranger.playAnimation(); else ranger.pauseAnimation(); };
const drop = function () { const q = st.shot; if (q && q.gfx && q.gfx.destroy) q.gfx.destroy(); st.shot = null; };

// 1. A deflected laser fires the bolt.
if (!st.shot && pv.get("DeflectBlocked").getAsBoolean()) {
  let kind = null;
  for (const h of runtimeScene.getObjects("Ranger_Hitbox")) {
    const hv = h.getVariables(), k = hv.get("Kind").getAsString();
    if ((k === "laser" || k === "perch") && hv.get("HasHit").getAsBoolean()) kind = k;
  }
  if (kind && (state() === "Beam" || state() === "Perch")) {
    for (const h of runtimeScene.getObjects("Ranger_Hitbox")) { const k = h.getVariables().get("Kind").getAsString(); if (k === "laser" || k === "perch") h.deleteFromScene(runtimeScene); }
    for (const m of runtimeScene.getObjects("Ranger_Mark")) m.deleteFromScene(runtimeScene);
    let x = player.getCenterXInScene(), y = player.getY() + player.getHeight() * 0.6;
    try {                                                                          // (a frame with no Blade point answers with its Origin, mirrored when he faces left: then the middle of him)
      const bx = player.getPointX("Blade"), by = player.getPointY("Blade"), near = (a, b) => Math.abs(bx - a) <= 2 && Math.abs(by - b) <= 2;
      if (!near(player.getX(), player.getY()) && !near(player.getPointX("Origin"), player.getPointY("Origin"))) { x = bx; y = by; }
    } catch (e) { /* no Blade point */ }
    st.shot = { x: x, y: y, perch: kind === "perch", age: 0, landed: -1, tx: 0, ty: 0, gfx: null };
    rv.get("AIState").setString("LaserHit"); set("Step", 0); set("StateT", 0);
    ranger.pauseAnimation();
    if (typeof PIXI !== "undefined" && PIXI.Graphics) { try { const g = new PIXI.Graphics(); g.zIndex = 1000003; runtimeScene.getLayer("").getRenderer().getRendererObject().addChild(g); st.shot.gfx = g; } catch (e) { st.shot.gfx = null; } }
    sfx("assets/Sfx/pistol.mp3", 60);
  }
}

// 2. The bolt flies at him; when it lands he goes down.
const q = st.shot;
if (q) {
  q.age += dt;
  if (q.landed < 0) {
    if (state() !== "LaserHit") { drop(); return; }                           // something else took him (a lost life, his death): the bolt is gone
    const [tx, ty] = target(), dx = tx - q.x, dy = ty - q.y, d = Math.hypot(dx, dy), step = num("LaserShotSpeed") * dt;
    if (d <= Math.max(HIT_DIST, step)) {
      q.x = tx; q.y = ty; q.tx = tx; q.ty = ty; q.landed = q.age;
      set("Posture", num("Posture") + num("PerchPostureDamage")); ranger.resetTimer("PostureRegenTimer");
      set("Step", 0); set("StateT", 0);
      rv.get("WillDodgeHit").setBoolean(false);                                    // a dodge armed before he went down would roll him out of the kneel: no hit, no blood
      if (q.perch) {                                                               // off the branch: the perch's fall (its events take it from here)
        rv.get("Invulnerable").setBoolean(false);
        set("FromX", ranger.getX()); set("ToX", ranger.getX() + Math.sign(640 - ranger.getX()) * 120);
        rv.get("AIState").setString("PerchFall"); pose("Ranger_take_hit", true);
      } else {                                                                     // on the ground: down into the kneel, with a shake
        rv.get("AIState").setString("PerchStun"); pose("Ranger_kneel", true);
        pv.get("ShakeLeft").setNumber(pv.get("ShakeTime").getAsNumber()); pv.get("ShakeStrength").setNumber(Math.max(pv.get("ShakeStrength").getAsNumber(), pv.get("ShakeHit").getAsNumber()));
      }
      sfx("assets/Sfx/body_fall_01.wav", 70);
    } else { q.x += dx / d * step; q.y += dy / d * step; }
  }
  const g = q.gfx;
  if (g) {                                                                         // a green-white streak with a tail; a ring and sparks where it lands
    g.clear();
    if (q.landed < 0) {
      const [tx, ty] = target(), d = Math.hypot(tx - q.x, ty - q.y) || 1, ux = (q.x - tx) / d, uy = (q.y - ty) / d;
      for (const [w, col, al] of [[9, 0x3cff7a, 0.3], [4, 0xaaffb8, 0.8], [1.5, 0xffffff, 1]]) { g.lineStyle(w, col, al); g.moveTo(q.x + ux * TRAIL, q.y + uy * TRAIL); g.lineTo(q.x, q.y); }
      g.lineStyle(0); g.beginFill(0xeaffee, 1); g.drawCircle(q.x, q.y, 5); g.endFill();
    } else {
      const u = Math.min(1, (q.age - q.landed) / RING), fade = 1 - u;
      g.lineStyle(4 * fade + 0.5, 0xaaffb8, fade); g.drawCircle(q.tx, q.ty, 10 + 40 * u); g.lineStyle(2, 0x3cff7a, fade);
      for (let i = 0; i < 8; i++) { const a = i * 0.785 + 0.3; g.moveTo(q.tx + Math.cos(a) * (12 + 30 * u), q.ty + Math.sin(a) * (12 + 30 * u)); g.lineTo(q.tx + Math.cos(a) * (24 + 50 * u), q.ty + Math.sin(a) * (24 + 50 * u)); }
      g.lineStyle(0);
    }
  }
  if (q.landed >= 0 && q.age - q.landed >= RING) drop();
}
