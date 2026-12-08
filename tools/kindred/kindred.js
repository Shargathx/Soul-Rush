// Kindred (the Mercy tree's tier VI, docs/design-brand-mercy.md): a spirit of a spared boss strikes the boss. Passive: no key and no slot.
// Runs every frame in Combat_Shared, after the Composure script. It is on when the hub says 6 are spared and Kindred was taken at the altar
// (the globals MercyCount and MercyCapstone), and not in the tutorial or the hub.
//   1. The gauge: each NEW perfect deflect (Player.PerfectCount, read with this script's own seen number, the way every power reads it) adds a charge.
//      With KindredNeed charges the gauge is full, and the NEXT perfect deflect fires it (KindredFire 1). Up to KindredMaxUses uses a fight.
//   2. The events after this script (they can see the Enemy group) answer: the boss can be struck (not invulnerable, not posture-broken) -> they write
//      its centre into KindredX and KindredY and set KindredFire 2; otherwise they set it back to 0 and the gauge stays full for the next deflect.
//   3. KindredFire 2: a use is spent, and a spirit comes from a shuffled bag of the spared bosses (each once before any repeats). It is the boss's own
//      sheet recoloured gold (tools/kindred/build.js), standing on the far side of the boss from the player (where no wall is in the way), facing him.
//   4. On the spirit's strike frame this sets KindredStrike (and KindredSrcX, where it stands); the events take KindredFrac of the boss's max HP for the
//      life (never the last point, so a spirit never takes a life) and make it flinch (JustStaggered), which is the free punish.
//   5. A gold ring on the HUD, right of the HP bar, fills a quarter per charge and shows a pip per use left.
const EXEMPT = ["Tutorial_Level", "HUB_Area"];
// The spirits, made by tools/kindred/build.js: flag = the spared flag in BossesBeaten, obj = the global object, frames and dt = its strike animation (played from frame first),
// strike = the frame its blow lands on, native = which way the sheet faces (1 right), scale, W x H = the frame, cc = the body's centre column,
// feet = the row of its feet (both in frame pixels).
const SPIRITS = /*SPIRITS*/[];
const GAP = 95, FADE_IN = 0.1, FADE_OUT = 0.25, ALPHA = 225, HIGH = 250;    // px from the boss's centre; seconds; opacity; a boss this far above the floor gets a floating spirit
const players = runtimeScene.getObjects("Player");
if (players.length) {
  const player = players[0], pv = player.getVariables(), g = runtimeScene.getGame().getVariables();
  const pn = k => pv.get(k).getAsNumber();
  const dt = Math.min(0.05, runtimeScene.getElapsedTime() / 1000);
  const dead = pv.get("IsDead").getAsBoolean();
  const on = !EXEMPT.includes(runtimeScene.getName()) && g.get("MercyCount").getAsNumber() >= 6 && g.has("MercyCapstone") && g.get("MercyCapstone").getAsString() === "kindred";
  const count = pn("PerfectCount");
  const st = runtimeScene.__kindred || (runtimeScene.__kindred = { seen: count, charge: 0, uses: 0, asked: false, bag: [], spirit: null, floor: -Infinity, icon: undefined });
  const bodyBox = function (o) {      // The box of an object's collision mask (its hit boxes), in the scene.
    let l = Infinity, r = -Infinity, t = Infinity, b = -Infinity;
    for (const h of (o.getHitBoxes ? o.getHitBoxes() : [])) for (const v of h.vertices) { l = Math.min(l, v[0]); r = Math.max(r, v[0]); t = Math.min(t, v[1]); b = Math.max(b, v[1]); }
    if (l === Infinity && o.getAABBLeft) { l = o.getAABBLeft(); r = o.getAABBRight(); t = o.getAABBTop(); b = o.getAABBBottom(); }
    if (l === Infinity) { l = r = o.getCenterXInScene(); t = b = o.getCenterYInScene(); }
    return { l: l, r: r, t: t, b: b };
  };
  const me = bodyBox(player);
  st.floor = Math.max(st.floor, me.b);                                    // The lowest the player has stood is the floor.

  // 2 and 3. The events have answered last frame's request.
  if (st.asked) {
    const fire = pn("KindredFire");
    st.asked = false;
    pv.get("KindredFire").setNumber(0);
    if (fire === 2 && on && !dead) {
      st.charge = 0; st.uses += 1;
      if (!st.bag.length) {
        const beaten = g.has("BossesBeaten") ? g.get("BossesBeaten") : null;
        const spared = SPIRITS.filter(s => beaten && beaten.hasChild(s.flag) && beaten.getChild(s.flag).getAsBoolean());
        st.bag = (spared.length ? spared : SPIRITS).slice();
        for (let i = st.bag.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = st.bag[i]; st.bag[i] = st.bag[j]; st.bag[j] = t; }
      }
      const S = st.bag.pop(), bx = pn("KindredX"), by = pn("KindredY");
      const half = Math.max(8, (me.r - me.l) / 2), walls = (runtimeScene.getObjects("Invisible_Wall") || []).map(bodyBox);
      const clear = side => { const lo = Math.min(bx, bx + side * GAP) - half, hi = Math.max(bx, bx + side * GAP) + half; return !walls.some(w => w.b > me.t && w.t < me.b && w.r > lo && w.l < hi); };
      const away = player.getCenterXInScene() < bx ? 1 : -1, side = clear(away) ? away : clear(-away) ? -away : 0;
      // Its feet on the floor, or, by a boss high above it (the Ranger on his perch), its middle level with the boss.
      const x = bx + side * GAP, floorY = !S ? 0 : isFinite(st.floor) && by > st.floor - HIGH ? st.floor : by + (S.feet - S.H / 2) * S.scale;
      const o = S && runtimeScene.createObject(S.obj);
      if (o) {
        const face = side ? -side : (player.getCenterXInScene() < bx ? -1 : 1);   // Toward the boss (or, on top of him, the way he would be struck from).
        o.setAnimationName("strike"); if (o.pauseAnimation) o.pauseAnimation(); o.setAnimationFrame(S.first);
        o.setScale(S.scale); if (o.flipX) o.flipX(face !== S.native); o.setOpacity(0);
        o.setZOrder(player.getZOrder() + 1);
        const sgn = face === S.native ? 1 : -1;
        o.setX(o.getX() + (x - sgn * (S.cc - S.W / 2) * S.scale) - o.getCenterXInScene());   // The body's centre on x, whichever way it is flipped.
        o.setY(o.getY() + (floorY - (S.feet - S.H / 2) * S.scale) - o.getCenterYInScene());  // The feet row on floorY.
        st.spirit = { o: o, S: S, age: 0, struck: false, x: x };
        try { runtimeScene.getGame().getSoundManager().playSound("assets/Sfx/deflect_clash_lower_echo.wav", false, 45, 1.6); } catch (e) { /* no sound */ }
      }
    }
  }

  // 1. The gauge.
  if (count < st.seen) st.seen = count;                                   // The count was reset (a new fight).
  if (count > st.seen) {
    st.seen = count;
    if (on && !dead && st.uses < pn("KindredMaxUses") && !st.spirit) {
      if (st.charge >= pn("KindredNeed")) { pv.get("KindredFire").setNumber(1); st.asked = true; }
      else st.charge += 1;
    }
  }

  // 4. The spirit strikes and fades.
  const s = st.spirit;
  if (s) {
    s.age += dt;
    const S = s.S, f = Math.min(S.frames - 1, S.first + Math.floor(s.age / S.dt)), end = (S.frames - S.first) * S.dt;
    s.o.setAnimationFrame(f);
    if (!s.struck && f >= S.strike) { s.struck = true; if (!dead) { pv.get("KindredSrcX").setNumber(s.x); pv.get("KindredStrike").setNumber(1); } }
    const a = s.age < FADE_IN ? s.age / FADE_IN : s.age > end ? Math.max(0, 1 - (s.age - end) / FADE_OUT) : 1;
    s.o.setOpacity(Math.round(ALPHA * a * (0.9 + 0.1 * Math.sin(s.age * 40))));
    if (s.age >= end + FADE_OUT || dead) { s.o.deleteFromScene(runtimeScene); st.spirit = null; }
  }

  // 5. The gauge on the HUD: a gold ring that fills a quarter per charge (it glows when full), a pip per use left. Drawn again only when it changes.
  if (typeof PIXI !== "undefined" && PIXI.Graphics && runtimeScene.hasLayer && runtimeScene.hasLayer("UI")) {
    if (st.icon === undefined) {
      try { const root = runtimeScene.getLayer("UI").getRenderer().getRendererObject(), gr = new PIXI.Graphics(); gr.x = 418; gr.y = 32; gr.zIndex = 800000; root.addChild(gr); st.icon = { gr: gr, shown: "" }; }
      catch (e) { st.icon = null; }
    }
    if (st.icon) {
      const need = Math.max(1, pn("KindredNeed")), max = pn("KindredMaxUses"), left = Math.max(0, max - st.uses), full = st.charge >= need;
      const key = on ? st.charge + "/" + left : "off", gr = st.icon.gr;
      if (st.icon.shown !== key) {
        st.icon.shown = key; gr.clear();
        if (on) {
          gr.lineStyle(3, 0x4a3a1a, 0.9); gr.drawCircle(0, 0, 13);
          for (let i = 0; i < Math.min(st.charge, need); i++) { gr.lineStyle(3, 0xffd77a, 1); gr.arc(0, 0, 13, -Math.PI / 2 + i * 2 * Math.PI / need + 0.08, -Math.PI / 2 + (i + 1) * 2 * Math.PI / need - 0.08); }
          gr.lineStyle(0); gr.beginFill(full ? 0xfff1c4 : 0x8a6a2a, full ? 1 : 0.8); gr.drawCircle(0, 0, 5); gr.endFill();
          for (let i = 0; i < max; i++) { gr.beginFill(i < left ? 0xffd77a : 0x2a2210, 1); gr.drawCircle(22, -9 + i * 9, 3); gr.endFill(); }
        }
      }
      gr.visible = on && (left > 0 || !!st.spirit);
      gr.alpha = on && full ? 0.75 + 0.25 * Math.sin(Date.now() / 120) : 1;
    }
  }
}
