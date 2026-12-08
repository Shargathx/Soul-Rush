// Last breath (the Brand tree's tier V, docs/design-brand-mercy.md): when a hit would cost the player a life, his soul tears out instead. Runs every
// frame in Combat_Shared, after the Composure script. On from 5 slain (the global BrandCount), not in the tutorial or the hub, and not once the Shade
// has stolen the brand powers. Once per fight.
//   1. Player.LastBreathReady (1 or 0) tells the trigger event whether it may fire. That event (after Metal coat, which has the first claim on a lethal
//      hit, and before Player loses a life) leaves him at 1 HP with the respawn invulnerability and sets LastBreathFire.
//   2. The soul is out (Player.LastBreathOn 1): he is a dark, translucent shadow held at 1 HP, so any hit is the end. He has LastBreathTime seconds to land
//      LastBreathHits hits of his OWN blade (a swing or the lunge: Player.HasHitThisSwing turning true; echoes, Riposte and returned bolts do not count);
//      a deathblow counts as all of them. The time stops while the boss cannot be hit (Player.BossVulnerable 0: an intermission, a summon, a perch).
//   3. Success: the soul rushes back. No life is lost and no curse stack is taken; he comes back at LastBreathHeal of his max HP.
//   4. Failure, the time runs out: his HP goes to 0. Failure, he is hit: the same. Either way the failure event adds one EXTRA curse stack before
//      Player loses a life takes the life and its own stack (so a breach of the HP floor is judged with both), and keeps Metal coat out of it.
//   5. Pips above him, one lit per hit landed, under a ring that empties with the time.
const EXEMPT = ["Tutorial_Level", "HUB_Area"];
const LOOK = "120;95;170", ALPHA = 150, MARK = 1.4;                       // The shadow's tint and opacity; seconds a word stays above him.
const players = runtimeScene.getObjects("Player");
if (players.length) {
  const player = players[0], pv = player.getVariables(), g = runtimeScene.getGame().getVariables();
  const pn = k => pv.get(k).getAsNumber();
  const dt = Math.min(0.05, runtimeScene.getElapsedTime() / 1000);
  const dead = pv.get("IsDead").getAsBoolean();
  const on = !EXEMPT.includes(runtimeScene.getName()) && !runtimeScene.__powersStolen && g.get("BrandCount").getAsNumber() >= 5;
  const st = runtimeScene.__lastBreath || (runtimeScene.__lastBreath = { used: false, active: false, t: 0, hits: 0, hadHit: false, hadBlow: false, gr: undefined, word: null });
  let root = null;
  try { root = typeof PIXI !== "undefined" ? runtimeScene.getLayer("").getRenderer().getRendererObject() : null; } catch (e) { root = null; }
  const say = function (text, color) {                                    // A word rising over him.
    if (!root) return;
    if (st.word && st.word.text.destroy) st.word.text.destroy();
    const t = new PIXI.Text(text, { fontFamily: "Georgia, serif", fontSize: 22, fontWeight: "bold", fill: color, stroke: 0x000000, strokeThickness: 4 });
    if (t.anchor) t.anchor.set(0.5);
    t.zIndex = 1000002; root.addChild(t); st.word = { text: t, age: 0 };
  };
  const end = function () {                                               // The shadow look goes.
    st.active = false; pv.get("LastBreathOn").setNumber(0);
    if (player.setColor) player.setColor("255;255;255");
    if (!(runtimeScene.__dodge && runtimeScene.__dodge.hidden)) player.setOpacity(255);
  };

  // 1. The soul tears out.
  if (pn("LastBreathFire") === 1) {
    pv.get("LastBreathFire").setNumber(0);
    st.used = true; st.active = true; st.t = 0; st.hits = 0;
    st.hadHit = pv.get("HasHitThisSwing").getAsBoolean(); st.hadBlow = pv.get("IsDeathblow").getAsBoolean();
    pv.get("LastBreathOn").setNumber(1);
    say("LAST BREATH", 0xc9a8ff);
    try { runtimeScene.getGame().getSoundManager().playSound("assets/Sfx/deflect_clash_lower_echo.wav", false, 70, 0.6); } catch (e) { /* no sound */ }
  }
  pv.get("LastBreathReady").setNumber(on && !st.used && !st.active && !dead ? 1 : 0);

  // 2 to 4. While the soul is out.
  if (st.active) {
    if (dead || pn("LastBreathOn") !== 1) end();                          // The failure event has already taken it (a hit), or he died.
    else {
      const hit = pv.get("HasHitThisSwing").getAsBoolean(), blow = pv.get("IsDeathblow").getAsBoolean();
      if (hit && !st.hadHit) st.hits += 1;
      if (blow && !st.hadBlow) st.hits = pn("LastBreathHits");
      st.hadHit = hit; st.hadBlow = blow;
      if (pn("BossVulnerable") === 1) st.t += dt;
      if (st.hits >= pn("LastBreathHits")) {                              // 3. The soul rushes back.
        end();
        pv.get("Health").setNumber(Math.max(pn("Health"), Math.round(pn("MaxHealth") * pn("LastBreathHeal"))));
        say("THE SOUL RETURNS", 0xf2d27a);
        try { runtimeScene.getGame().getSoundManager().playSound("assets/Sfx/deflect_clash_higher_echo.wav", false, 70, 1); } catch (e) { /* no sound */ }
      } else if (st.t >= pn("LastBreathTime")) {                          // 4. Out of time: the failure event and the life loss do the rest.
        pv.get("Health").setNumber(0);
      } else {
        if (pn("Health") > 1) pv.get("Health").setNumber(1);              // Held at 1 HP: rally or Bloom cannot make the shadow sturdier.
        if (player.setColor) player.setColor(LOOK);
        if (!(runtimeScene.__dodge && runtimeScene.__dodge.hidden)) player.setOpacity(Math.round(ALPHA * (0.85 + 0.15 * Math.sin(st.t * 12))));
      }
    }
  }

  // 5. The pips and the time ring, above him.
  if (root && PIXI.Graphics) {
    if (st.gr === undefined) { try { st.gr = new PIXI.Graphics(); st.gr.zIndex = 1000001; root.addChild(st.gr); } catch (e) { st.gr = null; } }
    if (st.gr) {
      const gr = st.gr; gr.clear(); gr.visible = st.active;
      if (st.active) {
        const need = Math.max(1, pn("LastBreathHits")), left = Math.max(0, 1 - st.t / Math.max(0.1, pn("LastBreathTime")));
        gr.x = player.getCenterXInScene(); gr.y = player.getCenterYInScene() - player.getHeight() / 2 - 18;
        gr.lineStyle(3, 0x2a1640, 0.9); gr.drawCircle(0, 0, 11);
        if (left > 0) { gr.lineStyle(3, 0xc9a8ff, 1); gr.arc(0, 0, 11, -Math.PI / 2, -Math.PI / 2 + left * 2 * Math.PI); }
        gr.lineStyle(0);
        for (let i = 0; i < need; i++) { gr.beginFill(i < st.hits ? 0xf2d27a : 0x3a2c50, 1); gr.drawCircle(-(need - 1) * 8 + i * 16, -22, 4.5); gr.endFill(); }
      }
    }
  }
  if (st.word) {
    st.word.age += dt;
    const k = Math.min(1, st.word.age / MARK);
    st.word.text.x = player.getCenterXInScene(); st.word.text.y = player.getCenterYInScene() - player.getHeight() / 2 - 50 - 26 * k; st.word.text.alpha = 1 - k * k;
    if (st.word.age >= MARK) { if (st.word.text.destroy) st.word.text.destroy(); st.word = null; }
  }
}
