// The Necromancer's two powers (docs/design-brand-mercy.md: a kill power and a mercy gift for each boss). tools/necro_powers/build.js puts this text in
// a script event of Combat_Shared just BEFORE the powers script (tools/powers/runtime.js), which calls it through its hook (runtimeScene.__extraPowers)
// once its POWER table is made: so R, E, the cooldowns and the readout treat these two like every other power. These heading comments stay out.
//
// RAISE DEAD (the kill power, a brand): R raises the player's OWN skeleton (the global Player_Skeleton, violet eyes) out of the floor a step ahead of
//   him. It walks to the boss and cuts at it while in reach: each cut that lands on a boss that can be hurt asks Combat_Shared for a hit (Player.RaiseFire;
//   RaiseDamageMult times AttackDamage of HP, NEVER posture, never on a kneeling boss). It lasts RaiseTime s, then falls apart; also when the player
//   loses a life or dies. Price: RaiseCost of max HP as sacrificed HP (not if that leaves less than RaiseFloor). Cooldown 22 s. Bosses do not see it.
// SPIRIT WARD (the mercy gift): R calls one of the Necromancer's freed spirits (the blue ghost of his mercy ending). It circles the player for WardTime s and
//   catches the FIRST projectile that would reach him (an arrow, a thrown blade, a petal, a bolt): it is spent (HasHit, gone) before Combat_Shared's
//   hit check, and the spirit bursts. Not while he is deflecting (his own deflect takes it). Melee, beams and areas pass. No cost. Cooldown 18 s.
const WARD_CATCHES = ["Ranger_Arrow", "Ranger_Diag", "Bladekeeper_Blade", "Samurai_Petal", "Necro_Bolt"];
runtimeScene.__extraPowers = runtimeScene.__extraPowers || [];
if (!runtimeScene.__necroPowersHooked) {
  runtimeScene.__necroPowersHooked = true;
  runtimeScene.__extraPowers.push(function (c) {
    const { POWER, st, pv, pn, pb, player, dt } = c;
    const scene = runtimeScene, BOSSES = ["Samurai_NPC", "Leaf_Ranger", "Gunslinger_NPC", "Cat", "Bladekeeper", "Fire_Knight", "Necromancer"];
    const boss = () => BOSSES.map(n => (scene.getObjects(n) || [])[0]).find(o => o);
    const feet = () => player.getY() + 80 * player.getScaleX();
    const facing = () => (player.isFlippedX && player.isFlippedX() ? -1 : 1);
    const sound = (f, v, pitch) => { try { scene.getGame().getSoundManager().playSound(f, false, v, pitch || 1); } catch (e) { /* no sound */ } };
    const root = () => { try { return scene.getLayer("").getRenderer().getRendererObject(); } catch (e) { return null; } };

    POWER.raise_dead = {
      name: "Raise dead", cooldown: 22,
      use: function () {
        if (st.raise) return "Too soon";
        const b = boss(); if (!b) return "Too lonely: nothing to fight";
        const max = pn("MaxHealth"), cost = Math.round(max * pn("RaiseCost"));
        if (pn("Health") - cost < max * pn("RaiseFloor")) return "Too weak for that";
        pv.get("SacrificeHP").setNumber(pn("SacrificeHP") + cost);
        st.raise = { age: 0, s: "rise", t: 0, lives: pn("Lives"), o: null, x: player.getCenterXInScene() + facing() * 70, y: feet(), cut: false };
        sound("assets/Sfx/necro/necro_skel_rise.wav", 60);
        return "Raise dead  -" + cost + " HP";
      }
    };
    POWER.spirit_ward = {
      name: "Spirit ward", cooldown: 18,
      use: function () {
        if (st.ward) return "Too soon";
        st.ward = { age: 0, gfx: null, burst: null, spent: false };
        sound("assets/Sfx/necro/necro_call.wav", 30, 1.4);
        return "Spirit ward";
      }
    };

    // Raise dead, frame by frame. The skeleton's frames are stepped by hand (rise 0.8 s, walk, a 0.35 s wind-up, the cut, a short recovery, the crumble).
    const q = st.raise;
    if (q) {
      q.age += dt; q.t += dt;
      const go = s => { q.s = s; q.t = 0; };
      const N = { Rise: 8, Walk: 6, Windup: 3, Swing: 3, Crumble: 8 };
      const show = (a, f) => { if (!q.o) return; if (q.o.getAnimationName() !== a) q.o.setAnimationName(a); q.o.pauseAnimation(); q.o.setAnimationFrame(Math.max(0, Math.min(N[a] - 1, Math.floor(f)))); };
      if (!q.o) { q.o = scene.createObject("Player_Skeleton"); if (q.o) { q.o.setScale(3); q.o.setZOrder(player.getZOrder() - 1); q.o.setPosition(q.x, q.y); } }
      const b = boss(), bx = b ? b.getCenterXInScene() : q.x, reach = 75;
      const over = pb("IsDead") || pn("Lives") < q.lives || !b;
      if (over && q.s !== "crumble") { go("crumble"); sound("assets/Sfx/necro/necro_skel_break.wav", 60); }
      else if (q.s !== "crumble" && q.age >= pn("RaiseTime")) { go("crumble"); sound("assets/Sfx/necro/necro_skel_break.wav", 60); }
      if (q.o) q.o.flipX(bx < q.x);
      if (q.s === "rise") { show("Rise", q.t / 0.8 * 8); if (q.t >= 0.8) go("walk"); }
      else if (q.s === "walk") {
        if (Math.abs(bx - q.x) > reach) { q.x += Math.sign(bx - q.x) * 150 * dt; show("Walk", (q.t / 0.11) % 6); }
        else { go("windup"); }
      }
      else if (q.s === "windup") { show("Windup", q.t / 0.35 * 3); if (q.t >= 0.35) { go("swing"); q.cut = false; sound("assets/Sfx/necro/necro_skel_swing.wav", 45, 1.15); } }
      else if (q.s === "swing") {
        show("Swing", q.t / 0.07);
        if (!q.cut && q.t >= 0.07) { q.cut = true; if (Math.abs(bx - q.x) <= reach + 20 && pn("BossVulnerable") === 1) pv.get("RaiseFire").setNumber(1); }
        if (q.t >= 0.21 + 0.45) go("walk");
      }
      else if (q.s === "crumble") { show("Crumble", q.t / 0.08); if (q.t >= 0.66) { if (q.o) q.o.deleteFromScene(scene); st.raise = null; } }
      if (st.raise && q.o) q.o.setPosition(q.x, q.y);
    }

    // Spirit ward, frame by frame: the spirit circles him (a pixel ghost, 3 px pixels, the shape of the mercy ending's), catches the first projectile, bursts.
    const w = st.ward;
    if (w) {
      w.age += dt;
      const cx = player.getCenterXInScene(), cy = feet() - 60, time = pn("WardTime");
      const fade = Math.min(1, w.age / 0.25) * Math.max(0, Math.min(1, (time - w.age) / 0.4));
      if (!w.spent && w.age < time && !pb("IsDead")) {
        // The catch: a watched projectile whose box comes within 14 px of the player's box. Not while he deflects (his deflect answers it).
        const px0 = player.getAABBLeft() - 14, px1 = player.getAABBRight() + 14, py0 = player.getAABBTop() - 14, py1 = player.getAABBBottom() + 14;
        if (!pb("IsDeflecting")) for (const name of WARD_CATCHES) for (const o of scene.getObjects(name) || []) {
          if (w.spent) break;
          const v = o.getVariables(); if (!v.has || !v.has("HasHit") || v.get("HasHit").getAsBoolean()) continue;
          if (o.getAABBLeft() < px1 && o.getAABBRight() > px0 && o.getAABBTop() < py1 && o.getAABBBottom() > py0) {
            v.get("HasHit").setBoolean(true); if (o.setOpacity) o.setOpacity(0);
            w.spent = true; w.burst = { age: 0, x: (o.getAABBLeft() + o.getAABBRight()) / 2, y: (o.getAABBTop() + o.getAABBBottom()) / 2 };
            sound("assets/Sfx/necro/necro_impact.wav", 45, 1.5);
          }
        }
      }
      if (typeof PIXI !== "undefined" && PIXI.Graphics && !w.gfx) { try { w.gfx = new PIXI.Graphics(); w.gfx.zIndex = 1000002; const r = root(); if (r) r.addChild(w.gfx); else w.gfx = null; } catch (e) { w.gfx = null; } }
      const g = w.gfx;
      if (g) {
        g.clear();
        if (!w.spent && w.age < time) {
          const SHAPE = ["..####..", ".######.", "##.##.##", "##.##.##", "########", "########", ".#######", "..#####.", "....###.", ".....##."], PX = 3;
          const a = w.age * Math.PI, gx = cx + Math.cos(a) * 58, gy = cy + Math.sin(a) * 18 + Math.sin(w.age * 5) * 3;
          for (let y = 0; y < SHAPE.length; y++) for (let x = 0; x < 8; x++) {
            const ch = SHAPE[y][x], tail = y >= 8 ? (Math.floor(w.age * 6) % 2 ? 1 : -1) * (y - 7) : 0;
            if (ch === "#") { g.beginFill(y < 2 ? 0xdcecff : 0xbcdcff, 0.85 * fade); g.drawRect(gx + (x - 4 + tail) * PX, gy + (y - 5) * PX, PX, PX); g.endFill(); }
            else if (y === 2 || y === 3) { g.beginFill(0x10202c, 0.9 * fade); g.drawRect(gx + (x - 4) * PX, gy + (y - 5) * PX, PX, PX); g.endFill(); }
          }
        }
        if (w.burst) {                                                     // The catch: a ring of pale blue motes flying out.
          const k = w.burst.age / 0.5;
          for (let i = 0; i < 12; i++) { const ang = i / 12 * Math.PI * 2, r = 8 + 46 * k; g.beginFill(0xcfe6ff, Math.max(0, 1 - k)); g.drawRect(w.burst.x + Math.cos(ang) * r - 2, w.burst.y + Math.sin(ang) * r - 2, 4, 4); g.endFill(); }
        }
      }
      if (w.burst) w.burst.age += dt;
      if ((w.spent && (!w.burst || w.burst.age >= 0.5)) || w.age >= time || pb("IsDead")) { if (g && g.destroy) g.destroy(); st.ward = null; }
    }
  });
}
