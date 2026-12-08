// Soul Rush (the Brand tree's tier VI, docs/design-brand-mercy.md, "rush through"): the Brand twin of Kindred. Kindred rewards timed deflects; Soul
// Rush rewards timed dodges. Runs every frame in Combat_Shared, after the Composure script. It is on when the hub says 6 are slain and Soul Rush was
// taken at the altar (the globals BrandCount and BrandCapstone), not in the tutorial or the hub, and not once the Shade has stolen the brand powers.
//   1. A PERFECT DODGE is timed like a perfect deflect: a dodge (the roll, the Flash step or the Wraith dash) started just as the attack arrives. The event
//      after this script sets Player.SoulDodgeTouch when an EnemyHitbox that has not hit yet touches him while Iframe is on, no later than the perfect
//      deflect's window (DeflectWindow times PerfectFractionNow) after the dodge began (RollTimer), not in a deathblow or dead.
//      Each dodge counts once: it rips one soul shard out of the boss (up to SoulShardsNeed), with a chime and a violet flash on the player.
//   2. A perfect WRAITH DASH costs no HP: the dash's WraithCost (paid as sacrificed HP when it started, tools/powers/dodge.js) is given back.
//   3. While he holds a shard he cannot deflect (the deflect event in Player_Movement asks for SoulShards = 0): holding shards commits him to dodging.
//   4. With SoulShardsNeed shards, his next swing (any attack start, the lunge too) is a RUSH STRIKE when the boss is within SoulRushRange and can be
//      hit: he crosses through the boss to stand SoulRushGap px past its far side, facing it, with a violet trail; the event takes SoulRushMult times
//      AttackDamage of health (never posture) with a hit's effects from where he started. The shards are spent. Out of range, the swing is a swing.
//   5. Three violet diamonds on the HUD, right of the HP bar, one lit per shard; they pulse when the rush is ready.
const EXEMPT = ["Tutorial_Level", "HUB_Area"];
const TRAIL_H = 50, TRAIL_FADE = 0.35, FLASH = 0.25;
const players = runtimeScene.getObjects("Player");
if (players.length) {
  const player = players[0], pv = player.getVariables(), g = runtimeScene.getGame().getVariables();
  const pn = k => pv.get(k).getAsNumber();
  const dt = Math.min(0.05, runtimeScene.getElapsedTime() / 1000);
  const dead = pv.get("IsDead").getAsBoolean();
  const on = !EXEMPT.includes(runtimeScene.getName()) && !runtimeScene.__powersStolen && g.get("BrandCount").getAsNumber() >= 6
    && g.has("BrandCapstone") && g.get("BrandCapstone").getAsString() === "soul_rush";
  const st = runtimeScene.__soulRush || (runtimeScene.__soulRush = { rolling: false, counted: false, kind: "", attacking: false, trails: [], flash: 0, icon: undefined });
  const need = Math.max(1, pn("SoulShardsNeed"));
  if (!on) pv.get("SoulShards").setNumber(0);                             // (also when the Shade steals the powers: the deflect comes back)
  const bodyBox = function (o) {      // The box of an object's collision mask (its hit boxes), in the scene.
    let l = Infinity, r = -Infinity, t = Infinity, b = -Infinity;
    for (const h of (o.getHitBoxes ? o.getHitBoxes() : [])) for (const v of h.vertices) { l = Math.min(l, v[0]); r = Math.max(r, v[0]); t = Math.min(t, v[1]); b = Math.max(b, v[1]); }
    if (l === Infinity && o.getAABBLeft) { l = o.getAABBLeft(); r = o.getAABBRight(); t = o.getAABBTop(); b = o.getAABBBottom(); }
    if (l === Infinity) { l = r = o.getCenterXInScene(); t = b = o.getCenterYInScene(); }
    return { l: l, r: r, t: t, b: b };
  };

  // 1 and 2. A dodge starts: a new one to count. The touch the event saw last frame.
  const rolling = pv.get("IsRolling").getAsBoolean();
  if (rolling && !st.rolling) { st.counted = false; st.kind = ""; }
  const dd = runtimeScene.__dodge;
  if (rolling && dd && dd.active) st.kind = dd.active;                    // Which dodge this is (the dash ends before its i-frames do).
  st.rolling = rolling;
  if (pn("SoulDodgeTouch") === 1) {
    pv.get("SoulDodgeTouch").setNumber(0);
    if (on && !dead && !st.counted) {
      st.counted = true;
      pv.get("SoulShards").setNumber(Math.min(need, pn("SoulShards") + 1));
      st.flash = FLASH;
      if (st.kind === "wraith_dash") {                                    // The perfect Wraith dash is free: its HP comes back, and is no longer owed.
        const cost = Math.round(pn("MaxHealth") * pn("WraithCost"));
        pv.get("Health").setNumber(Math.min(pn("MaxHealth"), pn("Health") + cost));
        pv.get("SacrificedOwed").setNumber(Math.max(0, pn("SacrificedOwed") - cost));
      }
      try { runtimeScene.getGame().getSoundManager().playSound("assets/Sfx/deflect_clash_higher_echo.wav", false, 55, 1.4); } catch (e) { /* no sound */ }
    }
  }
  if (st.flash > 0) {                                                     // A violet flash on the player.
    st.flash = Math.max(0, st.flash - dt);
    if (player.setColor) { const k = st.flash / FLASH, m = (a, c) => Math.round(a + (c - a) * k); player.setColor(m(255, 190) + ";" + m(255, 120) + ";" + m(255, 255)); }
  }

  // 4. The rush strike: on the start of a swing, with every shard.
  const attacking = pv.get("IsAttacking").getAsBoolean();
  if (attacking && !st.attacking && on && !dead && pn("SoulShards") >= need && pn("BossVulnerable") === 1) {
    const me = bodyBox(player), cx = (me.l + me.r) / 2, bx = pn("BossX");
    if (Math.abs(bx - cx) <= pn("SoulRushRange")) {
      const dir = bx >= cx ? 1 : -1, tx = bx + dir * pn("SoulRushGap");
      player.setX(player.getX() + (tx - cx));                             // Through him (the dodge script's wall clamp keeps him in the arena).
      if (player.flipX) player.flipX(dir > 0);                            // Facing back at him: the art faces right, flipped faces left.
      pv.get("SoulShards").setNumber(0);
      pv.get("RushSrcX").setNumber(cx); pv.get("RushStrike").setNumber(1);
      const obj = runtimeScene.createObject("Player_Dash_Trail");
      if (obj) {
        obj.setAnimationName("Shade"); obj.setZOrder(player.getZOrder() - 1);
        if (obj.flipX) obj.flipX(dir > 0);                                // The bright end leads.
        obj.setX(Math.min(cx, tx)); obj.setY((me.t + me.b) / 2 - TRAIL_H / 2); obj.setWidth(Math.max(4, Math.abs(tx - cx))); obj.setHeight(TRAIL_H);
        st.trails.push({ obj: obj, age: 0 });
      }
      try { runtimeScene.getGame().getSoundManager().playSound("assets/Sfx/dashswoosh.mp3", false, 80, 0.85); } catch (e) { /* no sound */ }
    }
  }
  st.attacking = attacking;
  for (let i = st.trails.length - 1; i >= 0; i--) {
    const t = st.trails[i]; t.age += dt;
    if (t.age >= TRAIL_FADE) { t.obj.deleteFromScene(runtimeScene); st.trails.splice(i, 1); }
    else t.obj.setOpacity(Math.round(255 * Math.pow(1 - t.age / TRAIL_FADE, 1.6)));
  }

  // 5. The shards on the HUD: violet diamonds, lit per shard, pulsing when the rush is ready. Drawn again only when they change.
  if (typeof PIXI !== "undefined" && PIXI.Graphics && runtimeScene.hasLayer && runtimeScene.hasLayer("UI")) {
    if (st.icon === undefined) {
      try { const root = runtimeScene.getLayer("UI").getRenderer().getRendererObject(), gr = new PIXI.Graphics(); gr.x = 410; gr.y = 32; gr.zIndex = 800000; root.addChild(gr); st.icon = { gr: gr, shown: "" }; }
      catch (e) { st.icon = null; }
    }
    if (st.icon) {
      const have = pn("SoulShards"), key = on ? String(have) : "off", gr = st.icon.gr;
      if (st.icon.shown !== key) {
        st.icon.shown = key; gr.clear();
        if (on) for (let i = 0; i < need; i++) {
          const x = i * 20;
          gr.lineStyle(2, 0x2a1640, 1); gr.beginFill(i < have ? 0xb98cff : 0x1a1024, i < have ? 1 : 0.85);
          gr.drawPolygon([x, -10, x + 7, 0, x, 10, x - 7, 0]); gr.endFill();
        }
      }
      gr.visible = on;
      gr.alpha = on && have >= need ? 0.7 + 0.3 * Math.sin(Date.now() / 110) : 1;
    }
  }
}
