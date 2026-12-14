// Powers in a fight (docs/design-brand-mercy.md, phase 4, slice 2). One script event in Combat_Shared, every frame. The hub works out the
// loadout and writes it into the globals LoadoutSlot1 to LoadoutSlot3 (tools/powers/powers.js, the altar screen picks them). Here:
//   R        uses the SELECTED power (the first filled slot at the start of a fight).
//   E (tap)  selects the next filled slot. A tap is a press shorter than a quarter of a second, so the mercy hold (one second) never counts.
//   U        (debug; it must not be J or K: those are the player's attack and deflect) toggles UNLIMITED actives: Requiem with no once-per-fight limit and at any boss HP, Bloom even at full HP, no energy cost, and no cooldowns at all (Poison stab, Blood pact, Bloom, Berserk, Petal step, Petal counter, Pistol parry, Zoomies); range and vulnerability still count.
//   X        (debug) puts the next built active in slot 1 for this fight (Blood pact, Requiem, Poison stab, Bloom, Berserk, Petal step, Petal counter, Pistol parry, Zoomies, Decoy, Cinder blade, Flame attack, then round again), to try them without earning them.
// Energy: every power costs some (cost, below) out of a pool of ENERGY_MAX (20), full at the start of every fight; each deathblow the player lands gives
// DEATHBLOW_ENERGY (10) back, never above the full pool, and nothing else refills it. A power without the energy for it does nothing ("Not enough energy").
// The costs follow how strong and how often usable each one is; the cooldowns are short (halved when energy came in) so a power cannot be spammed.
// The tutorial and the hub are exempt: no powers there (but the tutorial's practice, once its scene sets __tutorialPowers). The selected power and a message show bottom left. Each power below says what it
// needs and does; paying in HP goes through Player.SacrificeHP (an event in this sheet takes it off, never kills, and rally cannot win it back).
const EXEMPT = ["Tutorial_Level", "HUB_Area"], ENERGY_MAX = 20, DEATHBLOW_ENERGY = 10;
const players = runtimeScene.getObjects("Player");
if (players.length && (!EXEMPT.includes(runtimeScene.getName()) || runtimeScene.__tutorialPowers === true)) {   // (the tutorial hands out three practice powers at its step 25: tools/tutorial/build.js)
  const player = players[0], pv = player.getVariables(), g = runtimeScene.getGame().getVariables(), input = gdjs.evtTools.input;
  const st = runtimeScene.__powers || (runtimeScene.__powers = { sel: -1, eDown: 0, cool: {}, msg: "", msgLeft: 0, hud: null, shown: "", energy: ENERGY_MAX, wasDeathblow: false, bar: null, barShown: -1 });
  const dt = Math.min(0.05, runtimeScene.getElapsedTime() / 1000);
  const pn = k => pv.get(k).getAsNumber(), pb = k => pv.get(k).getAsBoolean();
  const thousandCuts = () => (runtimeScene.getObjects("Samurai_NPC") || []).some(o => o.getVariables().get("AIState").getAsString() === "Ultimate");
  // In the middle of something: an attack or a saved follow-up, a lunge, a roll or dash, a deflect, a hit reaction, or rooted. The petal powers never cut these short.
  const midAction = () => ["IsAttacking", "AllowCombo", "IsLunging", "IsRolling", "IsDeflecting", "IsHurt", "IsRooted"].some(pb);
  // Pistol parry's clock: the seconds until the boss's coming strike (the blow, or the moment a shot or cast is let go), or null when none is winding up.
  // Every boss says it itself, as boss.__strikeIn (-1: none): the kit bosses from their kit, the event-sheet bosses from a script in their own sheet
  // (tools/powers/clocks). What no parry can answer (grabs, the protected sequences, the Ranger's perch) they leave out.
  // THE BOSSES, the one list: the kit bosses (tools/bosses/kit.js: they handle a decoy's flinch and their strike clock themselves) and the event-sheet
  // bosses. A new boss goes in here, and every power below finds it through currentBoss().
  const KIT_BOSSES = ["Cat", "Bladekeeper", "Shade"], SHEET_BOSSES = ["Samurai_NPC", "Leaf_Ranger", "Gunslinger_NPC", "Fire_Knight", "Necromancer"];
  const bossOf = n => (runtimeScene.getObjects(n) || [])[0];
  const currentBoss = () => KIT_BOSSES.concat(SHEET_BOSSES).map(bossOf).find(o => o);
  const illusion = () => { const r = bossOf("Leaf_Ranger"); return !!r && !!r.getVariables && r.getVariables().get("AIState").getAsString() === "Illusion"; };   // her own decoys (tools/ranger)
  const strikeIn = function () { const o = currentBoss(); return o && o.__strikeIn >= 0 ? o.__strikeIn : null; };
  // A timed shot on a boss a flinch cannot stop by itself (the Leaf Ranger's air arrow, the Gunslinger's shots): the boss says what it does (__parryCut).
  const cutOff = function () { const o = currentBoss(); if (o && typeof o.__parryCut === "function") o.__parryCut(); };
  // The powers. use(): returns a message to show, or "" when it did nothing.
  const POWER = {
    // Poison stab (the Leaf Ranger's kill power): a SEMI-RANGED arrow stab (StabRange 420 px: an emergency posture stop). Within StabRange px of a boss that can be hurt, the player lunges an arrow into him (a short
    // lock, about 0.45 s); at the strike Player.StabFire goes to 1 and the event in Combat_Shared (tools/brand) does a small hit (StabDamageMult of his damage,
    // with the hit sound and blood) and starts StabPoison (StabPoisonTime s), during which the boss's posture CANNOT recover (its regen timer is held at zero each frame).
    // Strong against the Samurai, whose posture recovers fast at full HP. Cooldown 7 s, 5 energy. A boss that cannot be hurt at the strike takes nothing (a whiff).
    poison_stab: {
      name: "Poison stab", cooldown: 7, cost: 5,
      use: function () {
        if (st.stab) return "Too soon";
        if (pn("BossVulnerable") !== 1) return "Too early: he cannot be hurt now";
        if (Math.abs(pn("BossX") - player.getCenterXInScene()) > pn("StabRange")) return "Too far from him";
        st.stab = { age: 0, started: false, struck: false, arrow: null, dir: player.getCenterXInScene() < pn("BossX") ? 1 : -1 };
        return "Poison stab";
      }
    },
    // Requiem (brand 3): the big one-time slash. Close to the boss (RequiemRange px) and with him at or under RequiemHpFrac of his HP (this life), once per
    // fight. The GAME IS FROZEN for the whole sequence (the time scale goes to 0.0001; only the shadow, the camera and the effects move, on real time), so the boss
    // cannot dash away or dodge between the press and the cut: it always lands where he stood. The player is locked and untouchable while the camera zooms in, his shadow (big) cuts the boss, and at the strike Player.RequiemFire
    // goes to 1 (the sequence is about 2.5 s: long enough to take in). The boss holds whatever pose the slash caught him in until the freeze ends
    // (Player.RequiemFrozen 0); only then do the events in Combat_Shared (tools/brand) leave him at 1 HP with his posture broken, so he drops into the stunned kneel and the player finishes him with the deathblow (F).
    // Player.BossX, BossHpFrac and BossVulnerable are written every frame by events (tools/brand).
    requiem: {
      name: "Requiem", cooldown: 0, cost: 10,
      use: function () {
        if (st.requiemUsed && !st.requiemDebug) return "Requiem is spent for this fight";
        if (pn("BossVulnerable") !== 1) return "Too early: he cannot be hurt now";
        if (pn("BossHpFrac") > pn("RequiemHpFrac") && !st.requiemDebug) return "Too early: he is not weak enough";
        if (Math.abs(pn("BossX") - player.getCenterXInScene()) > pn("RequiemRange")) return "Too far from him";
        st.requiemUsed = true; st.requiem = { age: 0, started: false, struck: false, shadow: null, arc: null, flash: null, side: player.getCenterXInScene() < pn("BossX") ? -1 : 1, bx: pn("BossX"), by: pn("BossY") };
        return "Requiem";
      }
    },
    // Bloom (the Leaf Ranger's mercy gift): an arrow driven into the ground at the player's feet flowers into a healing patch. While he STANDS IN IT
    // (BloomRadius px to each side of the arrow) it heals BloomHealHP HP over BloomTime s (the whole BloomHealHP for the whole time in it, whatever his max HP); walking out only pauses the healing, the patch's time
    // runs on. It never heals the boss and never restores sacrificed HP (Player.SacrificedOwed, counted by the Sacrificed HP event). No animation and no
    // lock, like Poison stab. Cooldown 10 s, 6 energy.
    bloom: {
      name: "Bloom", cooldown: 10, cost: 6,
      use: function () {
        if (st.bloom) return "Too soon";
        if (pn("Health") >= pn("MaxHealth") - pn("SacrificedOwed") - 0.5 && !st.requiemDebug) return "Too healthy: nothing to mend";
        st.bloom = { age: 0, x: player.getCenterXInScene(), y: player.getY() + 80 * player.getScaleX(), arrow: null, gfx: null, text: null, acc: 0 };
        return "Bloom";
      }
    },
    // Berserk (the Bladekeeper's kill power): a stance of BerserkTime s. It costs BerserkCost of max HP as sacrificed HP (not if that would leave less than
    // BerserkFloor of max HP). While Player.BerserkLeft runs: his sword and lunge hits take BerserkDamageMult times the HP (events in the hit event of
    // Combat_Shared; never more posture), a hit wins back BerserkRallyBonus of MaxRally on top of the usual 0.25, NO DASHES (whatever the loadout's dodge,
    // he rolls: dodge.js) but the roll costs BerserkDodgeDiscount (half) less stamina, and he CANNOT DEFLECT
    // (Player.DeflectDisabled; this also takes the sword block on the Samurai's grab away). There is no way to end it early. It ends when its time is up,
    // when he dies or when he loses a life. The Samurai's Thousand Cuts BREAKS it as it starts (only a deflect answers those cuts), and it cannot be started
    // during them. Cooldown 12 s from the press, 7 energy.
    berserk: {
      name: "Berserk", cooldown: 12, cost: 7,
      use: function () {
        if (st.berserk) return "Too soon";
        if (pb("IsDeflecting")) return "Too busy deflecting";
        if (thousandCuts()) return "Too late: not in the Thousand Cuts";
        const max = pn("MaxHealth"), cost = Math.round(max * pn("BerserkCost"));
        if (pn("Health") - cost < max * pn("BerserkFloor")) return "Too weak for that";
        pv.get("SacrificeHP").setNumber(pn("SacrificeHP") + cost);
        pv.get("BerserkLeft").setNumber(pn("BerserkTime"));
        pv.get("DeflectDisabled").setBoolean(true); pv.get("DeflectQueued").setBoolean(false);
        st.berserk = { age: 0, lives: pn("Lives"), gfx: null, text: null, acc: 0 };
        return "Berserk  -" + cost + " HP";
      }
    },
    // Petal step (the Samurai's bonus power): the player bursts into petals and reappears BEHIND the boss (on its far side from where he stood; if a wall is
    // there, beside it on his own side), facing it, with the boss ministunned (the flinch of a lunge: Player.PetalFire, an event of Combat_Shared) and
    // confused, so there is room to punish. The petals he leaves fade slowly (Player_Petals, tools/fx/player_petals.js); he is back fast. Nothing can
    // hurt him on the way. Not in Berserk (no dashes then), and it never cuts another action short (midAction, as Petal counter). Cooldown 9 s, 4 energy, no HP cost.
    petal_step: {
      name: "Petal step", cooldown: 9, cost: 4,
      use: function () {
        if (st.petal) return "Too soon";
        if (illusion()) return "The petals cannot tell which one is her";
        if (pn("BerserkLeft") > 0) return "Too wild: no Petal step in Berserk";
        if (midAction()) return "Too busy to step";
        st.petal = { age: 0, started: false, moved: false, mark: null };
        return "Petal step";
      }
    },
    // Petal counter (the Samurai's bonus power, the REACTIVE version beside Petal step; both are kept to compare): a COMMITTED STANCE. For PetalGuardTime s
    // (Player.PetalGuardLeft) he stands still and ready: no moving, attacking, lunging, rolling, deflecting or other powers. If a hit would land in that time, it does NOTHING (no damage, posture, grab or root) and he vanishes
    // and reappears behind the boss, exactly as Petal step does. The hit is caught by events in front of each way a boss hurts him (they set PetalSoak and
    // PetalShield): an attack (Combat_Shared), the Gunslinger's bullets, the Samurai's grab (it whiffs; tools/brand), the Leaf Ranger's bramble and snare.
    // The poison cloud is not a hit. If nothing hits him, the stance ends and it is wasted. It NEVER cuts another action short: refused (nothing spent)
    // during an attack, a saved follow-up attack, a lunge, a roll or dash, a deflect, a hit reaction or while rooted. Not in Berserk, and the
    // Thousand Cuts end it (his deflect is open again for them). Cooldown 6 s from the press, 4 energy.
    petal_counter: {
      name: "Petal counter", cooldown: 6, cost: 4,
      use: function () {
        if (illusion()) return "The petals cannot tell which one is her";
        if (st.petal && !st.petal.done) return "Too soon";
        if (pn("PetalGuardLeft") > 0) return "Too soon";
        if (pn("BerserkLeft") > 0) return "Too wild: no Petal counter in Berserk";
        if (thousandCuts()) return "Too late: not in the Thousand Cuts";
        if (midAction()) return "Too busy to counter";
        pv.get("PetalGuardLeft").setNumber(pn("PetalGuardTime"));
        st.guard = { age: 0 };
        if (st.sakura && st.sakura.gfx && st.sakura.gfx.destroy) st.sakura.gfx.destroy();
        st.sakura = { guard: st.guard, age: 0, acc: 0, attached: 5, petals: [], gfx: null, x: 0, y: 0 };
        // Into the stance. The lock stops moving, attacks, the lunge, the roll and R; a deflect ignores the lock, so it is shut too. A press saved just now is dropped.
        for (const n of ["RollQueued", "DeflectQueued"]) pv.get(n).setBoolean(false);
        pv.get("ComboStep").setNumber(0); pv.get("ControlsLocked").setBoolean(true); pv.get("DeflectDisabled").setBoolean(true);
        player.setAnimationName("Player_Idle"); if (player.playAnimation) player.playAnimation();
        return "Petal counter";
      }
    },
    // Pistol parry (the Gunslinger's mercy gift): a quick HIPSHOT, a parry from range (PistolRange 840 px: about the whole arena). It fires THE WAY HE IS FACING (no turning to the boss, the user's call): shot with his back to it, it misses and the cooldown is spent. He locks for
    // the length of the shot (Player_Pistol, tools/fx/player_pistol.js, its frames stepped by hand so the arm SNAPS: the shot at 0.03 s, 0.31 s in all) and fires.
    // A boss that can be hurt FLINCHES (JustStaggered, like a lunge). POSTURE only comes from a TIMED shot, the normal deflect's rule: the shot must be fired no more than
    // the deflect window (DeflectWindowNow) before the boss's strike, and counts even while he is invulnerable (a dash strike), as a deflect would (for a shot or a cast: before it lets go; strikeIn() below knows every wind-up). A timed shot adds
    // PistolPostureFrac of the posture bar (more than a deflect's 14 of 80), up to the full bar, so a timed shot that fills it BREAKS him, and cuts the attack off even where a flinch cannot
    // (the Cat's and the Bladekeeper's unflinching moves, the Leaf Ranger's air arrows, every Gunslinger shot). On a CHAIN with more hits to come (boss.__moreHits) he reels out of THAT swing (boss.__parryReel: it is never dealt) and then
    // carries on with the next, so each hit can be shot in turn. Any timed shot gives the cooldown back. No HP damage. It does not stop anything already
    // in the air. It never cuts another action short; a hit before it fires spoils it. Cooldown 5 s, 3 energy.
    pistol_parry: {
      name: "Pistol parry", cooldown: 5, cost: 3,
      use: function () {
        if (st.pistol) return "Too soon";
        if (midAction()) return "Too busy to shoot";
        if (pn("BossVulnerable") !== 1 && strikeIn() === null) return "Too early: he cannot be hurt now";
        if (Math.abs(pn("BossX") - player.getCenterXInScene()) > pn("PistolRange")) return "Too far from him";
        st.pistol = { age: 0, started: false, shot: false, free: false, dir: player.isFlippedX && player.isFlippedX() ? -1 : 1, gfx: null };
        return "Pistol parry";
      }
    },
    // Zoomies (the Cat's pet ending): the friendly cat appears BEHIND the player (ZOOM_BACK px, behind the way he faces), play-bows for a moment (its tell) and
    // sprints across the whole arena the way he faces. The moment it passes through a boss that can be hurt, Player.ZoomiesFire goes to 1 and an event of
    // Combat_Shared deals the hit (ZoomiesDamageMult times AttackDamage of HP, and ZoomiesPostureFrac of the posture bar, never to the maximum) and starts the boss BLEEDING (Player.BleedLeft; see the bleeding block below). Like Poison
    // stab, no animation and no lock: the cat does the work. Cooldown 10 s, 4 energy. The numbers are PLACEHOLDERS.
    zoomies: {
      name: "Zoomies", cooldown: 10, cost: 4,
      use: function () {
        if (st.zoomies) return "Too soon";
        if (pn("BossVulnerable") !== 1) return "Too early: he cannot be hurt now";
        st.zoomies = { age: 0, started: false, struck: false, cat: null, x: 0, y: 0, dir: player.isFlippedX && player.isFlippedX() ? -1 : 1 };
        return "Zoomies";
      }
    },
    // Decoy (the Leaf Ranger's second kill power): it is not used with R. While it is in a slot, a dodge (the roll, the Flash step or the Wraith dash) leaves
    // a leaf-green afterimage where the dodge BEGAN, for DecoyTime s, and the boss aims at it instead of the player. Only with the cooldown ready (6 s, and 3 energy; a
    // dodge during it leaves nothing, so dashes cannot spam decoys). No HP cost. A MELEE strike on it puffs it into leaves and confuses the boss at once (it flinches under a
    // "?"); projectiles pass through it (tools/bosses/kit.js and rangerlure.js, which read runtimeScene.__decoy and mark it hit). Every boss is fooled: the Cat and the Bladekeeper through their kit, the Leaf Ranger through tools/powers/rangerlure.js, the Fire Knight, the Samurai and the Gunslinger through tools/powers/bosslure.js;
    // in the intro, a flinch, a stun or a protected sequence nothing is spawned and no cooldown spent. The block below spawns and draws it.
    decoy: {
      name: "Decoy", cooldown: 6, cost: 3,
      use: function () { st.msg = "Decoy comes with your dodge"; st.msgLeft = 1.4; return ""; }
    },
    // Cinder blade (the Fire Knight's kill power): his blade burns for CinderTime s. It costs CinderCost of max HP as sacrificed HP (not if that would
    // leave less than CinderFloor of max HP). While Player.CinderLeft runs, every sword or lunge hit that counts sets the boss BURNING (Player.BurnLeft =
    // BurnTime: an event in the hit event of Combat_Shared), and a burning boss loses BurnDPS HP a second, never the last point (another event). Nothing
    // else changes: he can still deflect and dash. It ends when its time is up, when he dies or when he loses a life. Its flames are deep red and smoky,
    // on the blade, so it does not look like the Flame attack's bright eruption. Cooldown 10 s from the press, 6 energy.
    cinder_blade: {
      name: "Cinder blade", cooldown: 10, cost: 6,
      use: function () {
        if (st.cinder) return "Too soon";
        const max = pn("MaxHealth"), cost = Math.round(max * pn("CinderCost"));
        if (pn("Health") - cost < max * pn("CinderFloor")) return "Too weak for that";
        pv.get("SacrificeHP").setNumber(pn("SacrificeHP") + cost);
        pv.get("CinderLeft").setNumber(pn("CinderTime"));
        st.cinder = { age: 0, lives: pn("Lives"), acc: 0, gfx: null, text: null };
        return "Cinder blade  -" + cost + " HP";
      }
    },
    // Flame attack (the Fire Knight's mercy gift): a HEAVY swing like his own Flame Wave. THE WAY HE IS FACING (like Pistol parry), he winds up his second
    // combo swing slowly (Player_Attack_Two, stepped by hand: locked, no deflect) and on the strike, FLAME_STRIKE s in, the ground in front of him erupts
    // in a wave of fire FlameRange px long. A boss that can be hurt and stands in it WHEN THE WAVE REACHES HIM, not at the swing (Player.FlameFire, events in Combat_Shared): FlameDamageMult times
    // AttackDamage of HP, FlamePostureFrac of its posture bar (never to the maximum: it cannot break him), a flinch unless it is on its knees, and it
    // BURNS (BurnLeft, as Cinder blade). It never cuts another action short; a hit before the strike spoils it. Cooldown 8 s, 5 energy.
    flame_attack: {
      name: "Flame attack", cooldown: 8, cost: 5,
      use: function () {
        if (st.flame) return "Too soon";
        if (midAction()) return "Too busy for that";
        st.flame = { age: 0, started: false, struck: false, free: false, dir: player.isFlippedX && player.isFlippedX() ? -1 : 1, gfx: null, tongues: [] };
        return "Flame attack";
      }
    },
    blood_pact: {
      name: "Blood pact", cooldown: 1.5, cost: 2,
      // Pay a part of max HP (BloodPactCost) and get all the stamina back at once. Not if it would leave less than BloodPactFloor of max HP.
      use: function () {
        const max = pn("MaxHealth"), cost = Math.round(max * pn("BloodPactCost"));
        if (pn("Health") - cost < max * pn("BloodPactFloor")) return "Too weak for that";
        pv.get("SacrificeHP").setNumber(pn("SacrificeHP") + cost);
        pv.get("Stamina").setNumber(pn("MaxStamina"));
        return "Blood pact  -" + cost + " HP";
      }
    }
  };
  for (const add of runtimeScene.__extraPowers || []) add({ POWER: POWER, st: st, pv: pv, pn: pn, pb: pb, player: player, dt: dt });   // More powers from other scripts (the Necromancer's: tools/necro_powers).
  if (input.wasKeyJustPressed(runtimeScene, "x")) {                                                          // Debug: the next built active in slot 1.
    const ids = ["blood_pact", "requiem", "poison_stab", "bloom", "berserk", "petal_step", "petal_counter", "pistol_parry", "zoomies", "decoy", "cinder_blade", "flame_attack"].filter(i => POWER[i]), now = ids.indexOf(g.get("LoadoutSlot1").getAsString());   // (add each new built active here)
    g.get("LoadoutSlot1").setString(ids[(now + 1) % ids.length]);
  }
  if (input.wasKeyJustPressed(runtimeScene, "u")) { st.requiemDebug = !st.requiemDebug; st.msg = "Debug: unlimited powers " + (st.requiemDebug ? "ON (Requiem at any HP, no cooldowns, no energy)" : "OFF"); st.msgLeft = 2.5; }
  pv.get("RequiemHpFracNow").setNumber(st.requiemDebug ? 99 : pn("RequiemHpFrac"));                  // What the damage event checks (the debug key lifts it).
  const slots = [1, 2, 3].map(i => g.get("LoadoutSlot" + i).getAsString());
  const filled = [0, 1, 2].filter(i => slots[i] && POWER[slots[i]]);
  if (!filled.includes(st.sel)) st.sel = filled.length ? filled[0] : -1;
  for (const id of Object.keys(st.cool)) st.cool[id] = Math.max(0, st.cool[id] - dt);
  // A deathblow landed (its first frame): energy back, up to the full pool.
  if (pb("IsDeathblow") && !st.wasDeathblow) st.energy = Math.min(ENERGY_MAX, st.energy + DEATHBLOW_ENERGY);
  st.wasDeathblow = pb("IsDeathblow");
  // What a power costs now (nothing with the debug key U), and whether a use() message means it went off (not a refusal).
  const costOf = id => st.requiemDebug ? 0 : (POWER[id].cost || 0);
  const wentOff = msg => !!msg && !/^(Too |Requiem is spent|The petals cannot)/.test(msg);
  // E: a tap selects the next power.
  if (input.isKeyPressed(runtimeScene, "e")) st.eDown += dt;
  else { if (st.eDown > 0 && st.eDown < 0.25 && filled.length > 1) st.sel = filled[(filled.indexOf(st.sel) + 1) % filled.length]; st.eDown = 0; }
  // Right / Left arrow: the next / previous power, on the press (the controller's D-pad right / left, tools/controller/pad.js). No hold, so no mercy by accident.
  if (filled.length > 1) {
    const step = (input.wasKeyJustPressed(runtimeScene, "Right") ? 1 : 0) - (input.wasKeyJustPressed(runtimeScene, "Left") ? 1 : 0);
    if (step) st.sel = filled[(filled.indexOf(st.sel) + step + filled.length) % filled.length];
  }
  // R: use it. Not while the player cannot act.
  if (input.wasKeyJustPressed(runtimeScene, "r") && st.sel >= 0) {
    const id = slots[st.sel], p = POWER[id];
    if (pb("ControlsLocked") || pb("IsDead") || pb("IsDeathblow") || pb("IsGrabbed") || pb("IsPostureBroken")) { /* cannot act */ }
    else if ((st.cool[id] || 0) > 0 && !st.requiemDebug) { /* still cooling down */ }
    else if (st.energy < costOf(id)) { st.msg = "Not enough energy (" + p.name + " needs " + costOf(id) + ")"; st.msgLeft = 1.4; }
    else { const msg = p.use(); if (msg) { st.msg = msg; st.msgLeft = 1.4; if (wentOff(msg)) { st.cool[id] = st.requiemDebug ? 0 : p.cooldown; st.energy -= costOf(id); } } }
  }
  // What he has paid in HP and not yet got back by a full refill (a deathblow, a new life): Bloom cannot mend it. It can never be more than what is missing.
  pv.get("SacrificedOwed").setNumber(pn("Health") >= pn("MaxHealth") - 0.5 ? 0 : Math.min(pn("SacrificedOwed"), Math.max(0, pn("MaxHealth") - pn("Health"))));
  // Poison stab's sequence (see its entry above) and the poison's look: when the arrow lands it DISSOLVES into green motes, and while Player.StabPoison lasts spores
  // rise from the boss inside a soft green aura, with a countdown. The motes and spores are one list (st.spores) drawn in one Graphics.
  st.spores = st.spores || [];
  const addSpore = (x, y, vx, vy, life, size, col) => { if (st.spores.length < 140) st.spores.push({ x: x, y: y, vx: vx, vy: vy, age: 0, life: life, size: size, col: col, ph: Math.random() * 6.28 }); };
  const rnd = (a, b) => a + Math.random() * (b - a);
  // Where his blade is: the "Blade" point of the current frame. Not every frame has one, and the engine then answers with the sprite's origin (its TOP LEFT corner), which
  // sent the Cinder blade's embers and glow to the top left of the player: when the point is missing, use a spot at his sword hand in front of him instead.
  // Facing left, that origin is MIRRORED with the frame (to its top RIGHT corner), so it is not at getX() then: a point that lands on the frame's own
  // Origin point counts as missing too (it once put the glow far up and behind a left-facing player).
  const bladeAt = () => {
    const dir = player.isFlippedX && player.isFlippedX() ? -1 : 1;
    try {
      const bx = player.getPointX("Blade"), by = player.getPointY("Blade"), near = (x, y) => Math.abs(bx - x) <= 2 && Math.abs(by - y) <= 2;
      const atOrigin = dir < 0 && near(player.getPointX("Origin"), player.getPointY("Origin"));
      if (!near(player.getX(), player.getY()) && !atOrigin) return [bx, by];
    } catch (e) { /* no point */ }
    return [player.getCenterXInScene() + dir * 28, player.getY() + 80 * player.getScaleX() - 70];
  };
  if (st.stab) {
    // No body animation and no lock (decided 2026-11-26, option 1): the arrow is conjured above the player's head (a green charge glint for STRIKE s, following him) and fired,
    // and he can attack, deflect or dash the whole time. PLAYER_ANIM is the switch for later: with an animation name here it plays and locks the player for LOCK s.
    const PLAYER_ANIM = "", q = st.stab, LOCK = 0.45, STRIKE = 0.18, ARROW_LEN = 63, ARROW_ABOVE = 70, ARROW_LIFE = 0.7, W = runtimeScene.getGame().getGameResolutionWidth ? runtimeScene.getGame().getGameResolutionWidth() : 1280;
    const cleanup = function () { if (q.arrow && q.arrow.destroy) q.arrow.destroy(); if (PLAYER_ANIM && !pb("IsDead")) pv.get("ControlsLocked").setBoolean(false); st.stab = null; };
    if (!q.started) {
      q.started = true;
      if (PLAYER_ANIM) { pv.get("ControlsLocked").setBoolean(true); player.setAnimationName(PLAYER_ANIM); }
      if (typeof PIXI !== "undefined" && PIXI.Graphics) { try { q.arrow = new PIXI.Graphics(); q.arrow.zIndex = 1000003; runtimeScene.getLayer("").getRenderer().getRendererObject().addChild(q.arrow); } catch (e) { q.arrow = null; } }
    }
    q.age += dt;
    if (pb("IsDead") || q.age >= ARROW_LIFE) cleanup();
    else {
      if (PLAYER_ANIM && q.age >= LOCK && !pb("IsDead") && pb("ControlsLocked")) pv.get("ControlsLocked").setBoolean(false);        // (only with an animation) free again before the arrow fades.
      if (!q.struck && q.arrow) {                                                        // The charge: a green orb conjured over his head, growing and shimmering, following him until it fires.
        const u = Math.min(1, q.age / STRIKE), ox = player.getCenterXInScene(), oy = player.getY() + 44 * player.getScaleX() - ARROW_ABOVE, rad = 3 + 9 * u * u, sh = q.age * 38;
        q.arrow.clear();
        for (const [k, al] of [[2.6, 0.12], [1.8, 0.2], [1.2, 0.35]]) { q.arrow.beginFill(0x6fd16a, al * (0.6 + 0.4 * u)); q.arrow.drawCircle(ox, oy, rad * k); q.arrow.endFill(); }
        q.arrow.beginFill(0xe8ffd8, 0.5 + 0.5 * u); q.arrow.drawCircle(ox, oy, rad * 0.7); q.arrow.endFill();
        for (let i = 0; i < 4; i++) { q.arrow.beginFill(0xa6ec7c, 0.8 * u); q.arrow.drawCircle(ox + Math.cos(sh + i * 1.57) * rad * 2.1, oy + Math.sin(sh + i * 1.57) * rad * 2.1, 1.8); q.arrow.endFill(); }
      }
      if (!q.struck && q.age >= STRIKE) {
        q.struck = true; q.sx = player.getCenterXInScene(); q.sy = player.getY() + 44 * player.getScaleX() - ARROW_ABOVE;   /* the arrow starts ABOVE the player's head and comes down at the boss, at a declining angle */  q.tx = pn("BossX"); q.ty = pn("BossY");
        if (pn("BossVulnerable") === 1 && Math.abs(pn("BossX") - q.sx) <= pn("StabRange") + 80) { pv.get("StabSrcX").setNumber(q.sx); pv.get("StabFire").setNumber(1); q.hit = true; }
        else { st.msg = "Poison stab missed"; st.msgLeft = 1.4; }
        if (q.arrow) q.arrow.clear();                                        // The charge is over: the arrow flies.
      }
      if (q.struck && q.arrow) {                                           // A green arrow driven from the player into the boss, then it fades.
        const t = q.age - STRIKE, fly = 0.07 + 0.09 * Math.min(1, Math.hypot(q.tx - q.sx, q.ty - q.sy) / 420), p = Math.min(1, t / fly), fade = Math.min(1, Math.max(0, (ARROW_LIFE - q.age) / 0.25)), len = ARROW_LEN, ex = q.sx + (q.tx - q.sx) * p, ey = q.sy + (q.ty - q.sy) * p;
        const ang = Math.atan2(q.ty - q.sy, q.tx - q.sx), bx = ex - Math.cos(ang) * len, by = ey - Math.sin(ang) * len;
        if (p >= 1 && !q.landed) {                                          // It lands: the arrow dissolves into rising green motes along its length.
          q.landed = true;
          for (let i = 0; i < 20; i++) { const u = i / 19; addSpore(bx + (ex - bx) * u + rnd(-3, 3), by + (ey - by) * u + rnd(-3, 3), rnd(-28, 28), -rnd(25, 85), rnd(0.55, 1.05), rnd(2.5, 5), [0x6fd16a, 0xe8ffd8, 0x9be86a][i % 3]); }
        }
        if (q.landed) { q.arrow.clear(); }
        else {
        q.arrow.clear(); q.arrow.lineStyle(4, 0x6fd16a, fade); q.arrow.moveTo(bx, by); q.arrow.lineTo(ex, ey);
        q.arrow.lineStyle(2, 0xe8ffd8, fade); q.arrow.moveTo(bx, by); q.arrow.lineTo(ex, ey);
        q.arrow.lineStyle(3, 0x3f9a45, fade); q.arrow.moveTo(bx, by); q.arrow.lineTo(bx - Math.cos(ang + 0.5) * 14, by - Math.sin(ang + 0.5) * 14); q.arrow.moveTo(bx, by); q.arrow.lineTo(bx - Math.cos(ang - 0.5) * 14, by - Math.sin(ang - 0.5) * 14);
        }
      }
    }
  }
  if (typeof PIXI !== "undefined" && PIXI.Graphics && PIXI.Text) {
    const left = pn("StabPoison"), on = left > 0;
    if ((on || st.spores.length) && !st.poisonFx) {
      try {
        st.poisonFx = { gfx: new PIXI.Graphics(), text: new PIXI.Text("", { fontFamily: "Georgia, serif", fontSize: 18, fill: 0x9be08f, stroke: 0x000000, strokeThickness: 3 }) };
        st.poisonFx.gfx.zIndex = 1000002; runtimeScene.getLayer("").getRenderer().getRendererObject().addChild(st.poisonFx.gfx);
        if (st.poisonFx.text.anchor) st.poisonFx.text.anchor.set(0.5); st.poisonFx.text.x = (runtimeScene.getGame().getGameResolutionWidth ? runtimeScene.getGame().getGameResolutionWidth() : 1280) / 2; st.poisonFx.text.y = 638; st.poisonFx.text.zIndex = 800000;
        runtimeScene.getLayer("UI").getRenderer().getRendererObject().addChild(st.poisonFx.text);
      } catch (e) { st.poisonFx = null; }
    }
    if (st.poisonFx) {
      const fx = st.poisonFx, g = fx.gfx, bx = pn("BossX"), by = pn("BossY");
      st.poisonT = (st.poisonT || 0) + dt; const t = st.poisonT, fade = Math.min(1, left / 0.6);
      fx.text.visible = on; fx.text.text = "POISON  " + left.toFixed(1) + " s";
      if (on) { st.sporeAcc = (st.sporeAcc || 0) + dt * 18; while (st.sporeAcc >= 1) { st.sporeAcc -= 1; addSpore(bx + rnd(-42, 42), by + rnd(-15, 70), 0, -rnd(22, 52), rnd(1.3, 2.1), rnd(1.8, 3.8), Math.random() < 0.7 ? 0xa6ec7c : 0xe2ffb4); } }   // Spores rise from his body.
      g.clear();
      if (on) for (const [rad, al] of [[88, 0.04], [66, 0.06], [46, 0.08], [28, 0.1]]) { g.beginFill(0x4fd35a, al * fade * (0.75 + 0.25 * Math.sin(t * 5 + rad))); g.drawCircle(bx, by, rad * (1 + 0.05 * Math.sin(t * 3 + rad))); g.endFill(); }   // A soft pulsing aura, fainter than before.
      for (let i = st.spores.length - 1; i >= 0; i--) {                                 // The motes and spores: drift up with a slow sway, shrink and fade.
        const s = st.spores[i]; s.age += dt;
        if (s.age >= s.life) { st.spores.splice(i, 1); continue; }
        const u = s.age / s.life; s.x += (s.vx + Math.sin(s.age * 4 + s.ph) * 14) * dt; s.y += s.vy * dt;
        g.beginFill(s.col, 0.9 * (1 - u) * (u < 0.15 ? u / 0.15 : 1)); g.drawCircle(s.x, s.y, s.size * (1 - 0.5 * u)); g.endFill();
      }
      g.visible = on || st.spores.length > 0;
    }
  }
  // The padlock: while Player.StabPoison lasts the boss's posture cannot recover, and a green lock just right of his posture bar says so. It snaps shut as it
  // appears, and it follows the bar's place, fade and hiding (the fight UI script moves and fades the bar).
  {
    const bar = (runtimeScene.getObjects("Enemy_Posture_Bar") || [])[0], on = pn("StabPoison") > 0 && !!bar;
    if (on && !st.lock && typeof PIXI !== "undefined" && PIXI.Graphics) {
      try { const g = new PIXI.Graphics(); g.zIndex = 800000; runtimeScene.getLayer(bar.getLayer()).getRenderer().getRendererObject().addChild(g); st.lock = { gfx: g, age: 0 }; } catch (e) { st.lock = null; }
    }
    if (st.lock && !on) { if (st.lock.gfx.destroy) st.lock.gfx.destroy(); st.lock = null; }
    if (st.lock) {
      const q = st.lock, g = q.gfx; q.age += dt;
      const alpha = (bar.getOpacity ? bar.getOpacity() / 255 : 1) * Math.min(1, pn("StabPoison") / 0.25);
      const SNAP = 0.16, shut = Math.min(1, q.age / SNAP), size = 1 + 0.5 * Math.max(0, 1 - Math.max(0, q.age - SNAP) / 0.2) * shut;   // It pops as it shuts, then settles.
      const x = bar.getX() + bar.getWidth() + 15, y = bar.getY() + bar.getHeight() / 2, w = 16 * size, h = 12 * size, top = y - 2 * size;
      const arc = top - (4 + 5 * (1 - shut)) * size, r = 5 * size;                                                                    // The shackle drops closed.
      g.clear(); g.visible = !(bar.isHidden && bar.isHidden()) && alpha > 0.02 && !runtimeScene.__hideBars;
      for (const [width, col] of [[5.5, 0x000000], [2.5, 0xc8ff9c]]) {
        g.lineStyle(width * size, col, alpha); g.moveTo(x - r, top); g.lineTo(x - r, arc);
        for (let i = 1; i <= 8; i++) { const t = Math.PI * (1 - i / 8); g.lineTo(x + Math.cos(t) * r, arc - Math.sin(t) * r); }
        g.lineTo(x + r, top - 5 * size * (1 - shut));
      }
      g.lineStyle(0);
      g.beginFill(0x000000, alpha); g.drawRect(x - w / 2 - 1.5, top - 1.5, w + 3, h + 3); g.endFill();
      g.beginFill(0x4fae3e, alpha); g.drawRect(x - w / 2, top, w, h); g.endFill();
      g.beginFill(0xa6ec7c, alpha); g.drawRect(x - w / 2, top, w, 2.5 * size); g.endFill();
      g.beginFill(0x10240c, alpha); g.drawCircle(x, top + 5.5 * size, 2.2 * size); g.drawRect(x - size, top + 5.5 * size, 2 * size, 4 * size); g.endFill();
    }
  }
  // The "?" over a confused boss (Petal step, Petal counter, Decoy).
  function confusedMark() {
    const t = new PIXI.Text("?", { fontFamily: "Georgia, serif", fontSize: 40, fill: 0xffe3ee, stroke: 0x3a0a1c, strokeThickness: 5 });
    if (t.anchor) t.anchor.set(0.5); t.zIndex = 1000004; runtimeScene.getLayer("").getRenderer().getRendererObject().addChild(t);
    return t;
  }
  // Decoy (see its entry above). Where he stood is remembered every frame he is not rolling: on a dodge's first frame he has already moved.
  {
    const rolling = pb("IsRolling");
    if (rolling && !st.wasRolling && st.stoodAt && slots.indexOf("decoy") >= 0 && !pb("IsDead") && ((st.cool.decoy || 0) <= 0 || st.requiemDebug) && st.energy >= costOf("decoy")) {
      const boss = currentBoss();
      const state = boss && boss.getVariables && boss.getVariables().has("AIState") ? boss.getVariables().get("AIState").getAsString() : "";   // (the Gunslinger has no AIState: "")
      // Not before the fight, nor while the boss is down, gone or in its farewell: it would be wasted.
      if (boss && ["Intro", "Befriend", "Curious", "Petting", "Dead", "Spared", "Idle", "Stunned", "LifeLost",
        "Inactive", "InactiveNow", "PerchStun", "PerchFall", "Rally", "Overgrowth", "OverOpen", "Illusion", "LaserHit",   // (the second line: the Leaf Ranger's)
        "Rekindle", "Stagger", "DebugIdle", "Waiting", "Intermission", "Ultimate", "GrabTell", "GrabReach", "GrabHold", "GrabWhiff", "GrabRecover"].indexOf(state) < 0) {   // (the third: the Fire Knight's and the Samurai's)
        if (st.decoy && st.decoy.o) st.decoy.o.deleteFromScene(runtimeScene);
        if (st.decoy && st.decoy.mark && st.decoy.mark.text && st.decoy.mark.text.destroy) st.decoy.mark.text.destroy();
        const at = st.stoodAt, o = runtimeScene.createObject("Player_Decoy");
        if (o) { o.setAnimationName("Idle"); o.setScale(player.getScaleX()); o.flipX(at.flip); o.setPosition(at.x, at.y); o.setZOrder(player.getZOrder() - 1); if (o.setColor) o.setColor("140;255;170"); o.setOpacity(170); }
        runtimeScene.__decoy = { x: at.cx, cy: at.cy, left: pn("DecoyTime"), hit: false };   // cy: the height of his centre then (the Gunslinger aims at it too)
        st.decoy = { o: o, d: runtimeScene.__decoy, age: 0, at: at, leaves: st.decoy ? st.decoy.leaves : [], gfx: st.decoy ? st.decoy.gfx : null };
        st.cool.decoy = st.requiemDebug ? 0 : POWER.decoy.cooldown; st.energy -= costOf("decoy");
      }
    }
    st.wasRolling = rolling;
    if (!rolling) st.stoodAt = { x: player.getX(), y: player.getY(), cx: player.getCenterXInScene(), cy: player.getCenterYInScene ? player.getCenterYInScene() : player.getY(), flip: !!(player.isFlippedX && player.isFlippedX()) };
    const q = st.decoy;
    if (q) {
      q.age += dt; q.d.left -= dt;
      if (pb("IsDead")) q.d.left = 0;
      if (q.d.hit && !q.confused) {                                    // A melee strike (only that marks it hit): the boss is confused.
        q.confused = true;
        const sheetBoss = SHEET_BOSSES.some(bossOf);
        if (pn("BossVulnerable") === 1 && !pb("IsGrabbed")) {
          if (sheetBoss) pv.get("PetalFire").setNumber(1);               // His flinch: the event of Petal step. (The kit bosses flinch in their kit.)
          q.mark = { age: 0, text: null };
          if (typeof PIXI !== "undefined" && PIXI.Text) { try { q.mark.text = confusedMark(); } catch (e) { q.mark.text = null; } }
        }
      }
      if (q.mark) {
        q.mark.age += dt;
        const t = q.mark.text;
        if (t) { t.x = pn("BossX") + 6 * Math.sin(q.mark.age * 11); t.y = pn("BossY") - 105; t.alpha = Math.max(0, Math.min(1, (0.9 - q.mark.age) / 0.3)); }
        if (q.mark.age >= 0.9) { if (t && t.destroy) t.destroy(); q.mark = null; }
      }
      if (q.o) {                                                       // It shimmers, and thins as its time runs out.
        q.o.setOpacity((150 + 40 * Math.sin(q.age * 14)) * Math.min(1, 0.35 + q.d.left / 0.5));
        if (q.d.hit || q.d.left <= 0) {                                 // Struck, or out of time: it puffs into leaves.
          q.o.deleteFromScene(runtimeScene); q.o = null;
          const feet = q.at.y + 80 * player.getScaleX();
          for (let i = 0; i < 26; i++) q.leaves.push({ x: q.at.cx + rnd(-20, 20), y: feet - rnd(5, 90), vx: rnd(-130, 130), vy: rnd(-150, 20), age: 0, life: rnd(0.5, 1), size: rnd(3, 6), spin: rnd(0, 6.28) });
          try { runtimeScene.getGame().getSoundManager().playSound("assets/Sfx/dashswoosh.mp3", false, 45, 1.35); } catch (e) { /* no sound */ }
        }
      }
      if (q.leaves.length && !q.gfx && typeof PIXI !== "undefined" && PIXI.Graphics) { try { q.gfx = new PIXI.Graphics(); q.gfx.zIndex = 1000002; runtimeScene.getLayer("").getRenderer().getRendererObject().addChild(q.gfx); } catch (e) { q.gfx = null; } }
      if (q.gfx && q.gfx.clear) q.gfx.clear();
      for (let i = q.leaves.length - 1; i >= 0; i--) {
        const l = q.leaves[i]; l.age += dt;
        if (l.age >= l.life) { q.leaves.splice(i, 1); continue; }
        l.vy += 220 * dt; l.vx *= Math.pow(0.15, dt); l.x += (l.vx + Math.sin(l.age * 9 + l.spin) * 30) * dt; l.y += l.vy * dt;
        if (q.gfx) { const a = l.spin + l.age * 7, cx = Math.cos(a) * l.size, cy = Math.sin(a) * l.size * 0.6; q.gfx.beginFill(i % 3 ? 0x6fd16a : 0xb9ee8a, 1 - l.age / l.life); q.gfx.drawPolygon([l.x - cx, l.y - cy, l.x - cy * 0.5, l.y + cx * 0.3, l.x + cx, l.y + cy, l.x + cy * 0.5, l.y - cx * 0.3]); q.gfx.endFill(); }
      }
      if (!q.o && !q.leaves.length && !q.mark) { if (q.gfx && q.gfx.destroy) q.gfx.destroy(); st.decoy = null; }
    }
  }
  // Zoomies' sequence (see its entry above). The cat's frames are stepped by hand. THE ENTRANCE: embers spiral in to a spot behind him over a darkening ring
  // (GATHER s), it bursts (a flash, a pillar of light, rays and rings) and the cat POPS out of it, over-sized then settling, and bows. In the sprint it
  // leaves streaks behind. THE HIT: a short stun, the boss flinches (an event) and what a flinch cannot stop is cut off (as a timed Pistol parry does),
  // with a burst and stars circling its head.
  if (st.zoomies) {
    const q = st.zoomies, GATHER = 0.22, TELL = 0.62, SPEED = 1150, ZOOM_BACK = 120, SCALE = 7, STUN_FX = 0.8, W = runtimeScene.getGame().getGameResolutionWidth ? runtimeScene.getGame().getGameResolutionWidth() : 1280;
    const done = function () { if (q.cat) q.cat.deleteFromScene(runtimeScene); if (q.gfx && q.gfx.destroy) q.gfx.destroy(); st.zoomies = null; };
    const sound = function (file, volume) { try { runtimeScene.getGame().getSoundManager().playSound(file, false, volume, 1); } catch (e) { /* no sound */ } };
    if (!q.started) {
      q.started = true;
      q.x = player.getCenterXInScene() - q.dir * ZOOM_BACK; q.y = player.getY() + 80 * player.getScaleX(); q.from = q.x;
      const o = runtimeScene.createObject("Player_Cat");
      if (o) { o.setAnimationName("Bow"); if (o.pauseAnimation) o.pauseAnimation(); o.setScale(SCALE); if (o.flipX) o.flipX(q.dir < 0); o.setPosition(q.x, q.y); o.setZOrder(player.getZOrder() + 1); o.setOpacity(0); q.cat = o; }
      if (typeof PIXI !== "undefined" && PIXI.Graphics) { try { q.gfx = new PIXI.Graphics(); q.gfx.zIndex = 1000003; runtimeScene.getLayer("").getRenderer().getRendererObject().addChild(q.gfx); } catch (e) { q.gfx = null; } }
      sound("assets/Sfx/dashswoosh.mp3", 40);
    }
    q.age += dt;
    if (pb("IsDead")) done();
    else {
      if (q.age >= GATHER && !q.popped) { q.popped = true; sound("assets/Sfx/cat/meow_1.wav", 70); sound("assets/Sfx/deflect_clash_mid_echo.wav", 35); }
      if (q.age < TELL) {
        if (q.cat) {                                                            // It pops out of the burst: small, past its size, then settled.
          const u = Math.max(0, q.age - GATHER) / 0.16, size = u >= 1 ? 1 : u < 0.6 ? 0.35 + 0.95 * u / 0.6 : 1.3 - 0.3 * (u - 0.6) / 0.4;
          q.cat.setOpacity(q.popped ? 255 : 0); q.cat.setScale(SCALE * size);
          q.cat.setAnimationFrame(Math.min(7, Math.floor(Math.max(0, q.age - GATHER) / (TELL - GATHER) * 8)));
        }
      } else {
        if (!q.running) { q.running = true; if (q.cat) { q.cat.setAnimationName("Dash"); q.cat.setScale(SCALE); q.cat.setOpacity(255); } sound("assets/Sfx/dashswoosh.mp3", 70); sound("assets/Sfx/cat/meow_2.wav", 50); }
        const before = q.x, bx = pn("BossX");
        q.x += q.dir * SPEED * dt;
        if (q.cat) { q.cat.setAnimationFrame(Math.floor((q.age - TELL) / 0.06) % 5); q.cat.setPosition(q.x, q.y); }
        if (!q.struck && (before - bx) * q.dir < 0 && (q.x - bx) * q.dir >= 0 && pn("BossVulnerable") === 1) {
          q.struck = true; q.hitAge = q.age; q.hx = bx; q.hy = pn("BossY"); pv.get("ZoomiesFire").setNumber(1);
          pv.get("PistolParried").setNumber(1); cutOff();                       // The stun, for the moves a flinch cannot stop.
        }
        // It is gone once it has left the screen (the camera's view, not 0 to the game's width: HUB_Shade is wider than the screen and the player stands far from x 0, which sent the cat off at once).
        let lo = -150, hi = W + 150;
        try { const ly = runtimeScene.getLayer(""); const cw = ly.getCameraWidth ? ly.getCameraWidth() : 0; if (cw > 0 && ly.getCameraX) { lo = ly.getCameraX() - cw / 2 - 150; hi = ly.getCameraX() + cw / 2 + 150; } } catch (e) { /* the screen's own width */ }
        if (!q.gone && (q.x < lo || q.x > hi)) { q.gone = true; if (q.cat) { q.cat.deleteFromScene(runtimeScene); q.cat = null; } if (!q.struck) { st.msg = "Zoomies missed"; st.msgLeft = 1.4; } }
        if (q.gone && (!q.struck || q.age >= q.hitAge + STUN_FX)) done();
      }
      if (st.zoomies && q.gfx) {
        const g = q.gfx, cy = q.y - 55; g.clear();
        const star = function (x, y, r, col, alpha) { g.beginFill(col, alpha); g.drawPolygon([x, y - r, x + r * 0.26, y - r * 0.26, x + r, y, x + r * 0.26, y + r * 0.26, x, y + r, x - r * 0.26, y + r * 0.26, x - r, y, x - r * 0.26, y - r * 0.26]); g.endFill(); };
        if (q.age < GATHER) {                                                   // The gathering: a dark pool and ring on the floor, embers spiralling in.
          const u = q.age / GATHER;
          g.beginFill(0x1a0a02, 0.55 * u); g.drawEllipse(q.from, q.y, 20 + 55 * u, 5 + 10 * u); g.endFill();
          g.lineStyle(3, 0xffb040, 0.4 + 0.6 * u); g.drawCircle(q.from, cy, 90 - 78 * u); g.lineStyle(0);
          for (let i = 0; i < 10; i++) { const a = i * 0.628 + u * 5, d = (1 - u) * 105 + 6; star(q.from + Math.cos(a) * d, cy + Math.sin(a) * d * 0.7, 4 + 5 * u, i % 2 ? 0xffd860 : 0xff8a20, 0.95); }
        } else {
          const u = (q.age - GATHER) / 0.34;
          if (u < 1) {                                                          // The burst: a pillar of light, rays, two rings and a white core.
            const f = 1 - u, out = 1 - f * f;
            for (const [w, col, al] of [[74, 0xff8a20, 0.28], [38, 0xffd860, 0.5], [12, 0xfffbe8, 0.85]]) { g.beginFill(col, al * f); g.drawRect(q.from - w * f / 2, q.y - 330, w * f, 330); g.endFill(); }
            for (let i = 0; i < 10; i++) { const a = i * 0.628 + 0.2, r0 = 22 + 70 * out, r1 = r0 + 55 * f; g.lineStyle(4 * f + 0.5, i % 2 ? 0xffd860 : 0xfffbe8, f); g.moveTo(q.from + Math.cos(a) * r0, cy + Math.sin(a) * r0); g.lineTo(q.from + Math.cos(a) * r1, cy + Math.sin(a) * r1); }
            g.lineStyle(8 * f + 1, 0xffa030, f); g.drawCircle(q.from, cy, 16 + 105 * out); g.lineStyle(3 * f + 0.5, 0xfffbe8, f); g.drawEllipse(q.from, q.y, 20 + 140 * out, 5 + 24 * out); g.lineStyle(0);
            g.beginFill(0xfffbe8, 0.9 * f * f); g.drawCircle(q.from, cy, 20 + 46 * u); g.endFill();
            for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.5, d = 30 + 90 * out; star(q.from + Math.cos(a) * d, cy + Math.sin(a) * d * 0.8, 11 * f + 1, 0xffe9a0, f); }
          }
          if (q.running && !q.gone) {                                           // The sprint's streaks.
            const long = Math.min(190, Math.abs(q.x - q.from));
            for (const [h, len, w, col] of [[22, 1, 6, 0xff8a20], [44, 0.75, 3, 0xfffbe8], [64, 0.9, 5, 0xffb040], [84, 0.55, 3, 0xffd860]]) { g.lineStyle(w, col, 0.7); g.moveTo(q.x - q.dir * 60, q.y - h); g.lineTo(q.x - q.dir * (60 + long * len), q.y - h); }
            g.lineStyle(0);
          }
        }
        if (q.struck) {
          const t = q.age - q.hitAge, f = 1 - t / 0.25;
          if (f > 0) { g.lineStyle(6 * f + 1, 0xfffbe8, f); g.drawCircle(q.hx, q.hy, 12 + 60 * (1 - f)); g.lineStyle(0); star(q.hx, q.hy, 20 + 26 * f, 0xffd860, f); }
          if (t < STUN_FX) { const fade = Math.min(1, (STUN_FX - t) / 0.2); for (let i = 0; i < 3; i++) { const a = t * 9 + i * 2.094; star(pn("BossX") + Math.cos(a) * 30, pn("BossY") - 78 + Math.sin(a) * 9, 7.5, 0xffd860, fade); } }
        }
      }
    }
  }
  // Bleeding (a Zoomies hit): the damage is in the events of Combat_Shared; this is its look, for ANY boss: a few drops from its wound (Player.BossX, BossY:
  // the BloodPoint every boss has) that leave small stains on the floor, and a dark blood drop right of the boss's HP bar while it lasts.
  // IT IS CUT AT ONCE, drops, stains and icon, by anything that changes the fight, so it never carries over: a posture break, a lost life, a deathblow, the
  // boss's death, the openings, the Samurai's intermission and Thousand Cuts, its bar being hidden, a protected stretch longer than SHIELD_CUT s, the player's
  // death or a mercy. (A short dodge only pauses the damage.)
  {
    const SHIELD_CUT = 0.8, boss = currentBoss();
    const bar = (runtimeScene.getObjects("Enemy_HP_Bar") || [])[0], bv = boss && boss.getVariables ? boss.getVariables() : null;
    const has = n => !!bv && (!bv.has || bv.has(n));
    const lives = has("Lives") ? bv.get("Lives").getAsNumber() : null;
    if (pn("BleedLeft") > 0 && !st.bleed) st.bleed = { age: 0, acc: 0, beat: 0.6, shield: 0, lives: lives, drops: [], stains: [], gfx: null, icon: null };
    const q = st.bleed;
    if (q) {
      q.age += dt;
      q.shield = pn("BossVulnerable") === 1 ? 0 : q.shield + dt;
      const cut = pb("IsDead") || pb("IsDeathblow") || !!runtimeScene.__hideBars || !boss || thousandCuts() || q.shield > SHIELD_CUT
        || (has("IsPostureBroken") && bv.get("IsPostureBroken").getAsBoolean()) || lives !== q.lives
        || (has("AIState") && ["Kneel", "Rise", "Bow", "Intermission", "Ultimate", "LifeLost", "Dead"].indexOf(bv.get("AIState").getAsString()) >= 0)
        || !!(bar && bar.isHidden && bar.isHidden());
      if (cut) pv.get("BleedLeft").setNumber(0);
      const on = pn("BleedLeft") > 0;
      const bx = pn("BossX"), by = pn("BossY"), floor = player.getY() + 80 * player.getScaleX();
      const drop = (x, y, vx, vy, size) => { if (q.drops.length < 14) q.drops.push({ x: x, y: y, vx: vx, vy: vy, size: size }); };
      if (on && boss && !(boss.isHidden && boss.isHidden())) {                     // (Not while it is out of sight, as in the Cat's dig.)
        q.acc += dt * 2.5; while (q.acc >= 1) { q.acc -= 1; drop(bx + rnd(-12, 12), by + rnd(-6, 10), rnd(-12, 12), rnd(0, 30), rnd(2.4, 3.4)); }
        q.beat -= dt; if (q.beat <= 0) { q.beat = 1.4; for (let i = 0; i < 2; i++) drop(bx + rnd(-5, 5), by + rnd(-5, 5), rnd(-60, 60), -rnd(40, 100), rnd(2, 3.2)); }   // A pulse: a little spurt.
      }
      for (let i = q.drops.length - 1; i >= 0; i--) {
        const d = q.drops[i]; d.vy += 700 * dt; d.x += d.vx * dt; d.y += d.vy * dt;
        if (d.y >= floor) { q.drops.splice(i, 1); if (q.stains.length < 8) q.stains.push({ x: d.x, y: floor - rnd(0, 3), w: d.size * rnd(1.8, 2.6), age: 0 }); }
      }
      for (let i = q.stains.length - 1; i >= 0; i--) { q.stains[i].age += dt; if (q.stains[i].age >= 1) q.stains.splice(i, 1); }
      // A drop: a round belly with a point above it, stretched the way it falls.
      const teardrop = function (g, x, y, r, tail, col, alpha) { g.beginFill(col, alpha); g.drawPolygon([x, y - tail, x + r * 0.92, y - r * 0.4, x - r * 0.92, y - r * 0.4]); g.drawCircle(x, y, r); g.endFill(); };
      if (!q.gfx && typeof PIXI !== "undefined" && PIXI.Graphics) { try { q.gfx = new PIXI.Graphics(); q.gfx.zIndex = 1000002; runtimeScene.getLayer("").getRenderer().getRendererObject().addChild(q.gfx); } catch (e) { q.gfx = null; } }
      if (q.gfx) {
        const g = q.gfx; g.clear();
        for (const m of q.stains) { g.beginFill(0x650810, 0.7 * (1 - m.age)); g.drawEllipse(m.x, m.y, m.w, m.w * 0.28); g.endFill(); }
        for (const d of q.drops) { teardrop(g, d.x, d.y, d.size, d.size * (2.2 + Math.min(1.6, Math.abs(d.vy) / 260)), 0x8a0c14, 0.95); g.beginFill(0xd83c3c, 0.8); g.drawCircle(d.x - d.size * 0.3, d.y - d.size * 0.2, d.size * 0.28); g.endFill(); }
      }
      // The icon, on the same layer as the bar, just right of it. It barely pulses.
      if (!q.icon && bar && typeof PIXI !== "undefined" && PIXI.Graphics) { try { q.icon = new PIXI.Graphics(); q.icon.zIndex = 800000; runtimeScene.getLayer(bar.getLayer ? bar.getLayer() : "UI").getRenderer().getRendererObject().addChild(q.icon); } catch (e) { q.icon = null; } }
      if (q.icon && bar) {
        const g = q.icon; g.clear();
        g.visible = on && !(bar.getOpacity && bar.getOpacity() < 40);
        const x = bar.getX() + bar.getWidth() + 22, y = bar.getY() + bar.getHeight() / 2 + 3, r = 8.5 * (1 + 0.035 * Math.sin(q.age * 4));
        teardrop(g, x, y, r + 2, r * 2.45, 0x000000, 0.85); teardrop(g, x, y, r, r * 2.05, 0x6e060c, 1);
        g.beginFill(0xb03a3a, 0.75); g.drawCircle(x - r * 0.35, y - r * 0.15, r * 0.2); g.endFill();
      }
      if (cut || (!on && !q.drops.length && !q.stains.length)) { for (const o of [q.gfx, q.icon]) if (o && o.destroy) o.destroy(); st.bleed = null; }
    }
  }
  // Pistol parry's sequence (see its entry above). It stands before Berserk's block, which shuts deflecting again after this one has opened it.
  if (st.pistol) {
    const q = st.pistol, SHOT = 0, END = 0.31, TRACE = 0.16, scale = player.getScaleX();
    // The arm snaps: each frame's own time, stepped by hand: one game frame of the draw, then straight to the shot (the level frame, 0 s, is skipped); the kick is held.
    const FRAME_TIMES = [0.03, 0, 0.07, 0.09, 0.07, 0.05];
    // His controls come back, unless something else holds him now (a grab, the Thousand Cuts, death).
    const free = function () {
      if (q.free) return;
      q.free = true;
      pv.get("DeflectDisabled").setBoolean(false); pv.get("DeflectQueued").setBoolean(false); pv.get("RollQueued").setBoolean(false);
      if (!pb("IsDead") && !pb("IsGrabbed") && !thousandCuts()) pv.get("ControlsLocked").setBoolean(false);
    };
    if (!q.started) {
      q.started = true;
      pv.get("ControlsLocked").setBoolean(true); pv.get("DeflectDisabled").setBoolean(true);
      for (const n of ["RollQueued", "DeflectQueued"]) pv.get(n).setBoolean(false);
      pv.get("ComboStep").setNumber(0);
      player.setAnimationName("Player_Pistol"); if (player.setAnimationFrame) player.setAnimationFrame(0); if (player.pauseAnimation) player.pauseAnimation();
    }
    q.age += dt;
    if (!q.free && player.setAnimationFrame) { let at = 0, sum = FRAME_TIMES[0]; while (at < FRAME_TIMES.length - 1 && q.age >= sum - 0.001) sum += FRAME_TIMES[++at]; player.setAnimationFrame(at); }
    if (!q.free && (pb("IsDead") || pb("IsHurt") || pb("IsGrabbed") || pb("IsPostureBroken") || thousandCuts())) {
      free();
      if (!q.shot) { q.shot = true; st.msg = "The shot is spoiled"; st.msgLeft = 1.2; }
    }
    if (!q.shot && q.age >= SHOT) {
      q.shot = true; q.firedAt = q.age;
      pv.get("PistolFire").setNumber(1);                                              // The bang.
      const ahead = (pn("BossX") - player.getCenterXInScene()) * q.dir;
      const until = strikeIn();
      q.hit = (pn("BossVulnerable") === 1 || until !== null) && ahead >= -20 && ahead <= pn("PistolRange") + 80;
      // Timed: the normal deflect's window (a frame of grace after: the clock counts in animation frames). Only a timed shot touches him.
      q.timed = q.hit && until !== null && until <= (pn("DeflectWindowNow") || pn("DeflectWindow")) && until >= -0.03;
      if (q.timed) {
        const boss = currentBoss();
        const bv = boss && boss.getVariables && boss.getVariables();
        if (bv && bv.get("Invulnerable").getAsBoolean()) bv.get("Invulnerable").setBoolean(false);   // (the events that score it skip an invulnerable boss)
        pv.get("PistolTimed").setNumber(1); st.cool.pistol_parry = 0; st.msg = "Pistol parry!"; st.msgLeft = 1.4;
        if (boss && boss.__moreHits && boss.__parryReel) boss.__parryReel();   // mid-chain: this swing is cut off, the chain goes on
        else { pv.get("PistolHit").setNumber(1); pv.get("PistolParried").setNumber(1); cutOff(); }
      }
      else { st.msg = q.hit ? "Pistol parry mistimed" : "Pistol parry missed"; st.msgLeft = 1.4; }
      // The muzzle is where the frames draw it: 14 px ahead of the frame's middle, 61 px down.
      q.sx = player.getCenterXInScene() + q.dir * 14 * scale; q.sy = player.getY() + 61 * scale;
      q.tx = q.hit ? pn("BossX") : q.sx + q.dir * pn("PistolRange"); q.ty = q.hit ? pn("BossY") : q.sy;
      if (typeof PIXI !== "undefined" && PIXI.Graphics) { try { q.gfx = new PIXI.Graphics(); q.gfx.zIndex = 1000003; runtimeScene.getLayer("").getRenderer().getRendererObject().addChild(q.gfx); } catch (e) { q.gfx = null; } }
    }
    if (q.gfx) {                                                                    // The tracer: a white-hot streak that thins and fades, with a ring and sparks where it lands.
      const u = Math.min(1, (q.age - q.firedAt) / TRACE), fade = 1 - u, g = q.gfx, bx = q.sx + (q.tx - q.sx) * u * 0.7, by = q.sy + (q.ty - q.sy) * u * 0.7;
      g.clear();
      if (fade > 0) {
        for (const [w, col, al] of [[7, 0xf08028, 0.35], [3, 0xffd65a, 0.8], [1.5, 0xfffce6, 1]]) { g.lineStyle(w * fade + 0.5, col, al * fade); g.moveTo(bx, by); g.lineTo(q.tx, q.ty); }
        if (q.hit) {
          g.lineStyle(4 * fade + 0.5, 0xfffce6, fade); g.drawCircle(q.tx, q.ty, 8 + 34 * u); g.lineStyle(2, 0xffd65a, fade);
          for (let i = 0; i < 8; i++) { const a = i * 0.785 + 0.3; g.moveTo(q.tx + Math.cos(a) * (10 + 30 * u), q.ty + Math.sin(a) * (10 + 30 * u)); g.lineTo(q.tx + Math.cos(a) * (22 + 46 * u), q.ty + Math.sin(a) * (22 + 46 * u)); }
        }
        g.lineStyle(0);
      }
    }
    if (q.age >= END && !q.free) { free(); player.setAnimationName("Player_Idle"); if (player.playAnimation) player.playAnimation(); }
    if (pb("IsDead") || (q.age >= END && (q.firedAt === undefined || q.age >= q.firedAt + TRACE))) { free(); if (q.gfx && q.gfx.destroy) q.gfx.destroy(); st.pistol = null; }
  }
  // Flame attack's sequence (see its entry above). Like Pistol parry's, it stands before Berserk's block, which shuts deflecting again after this one has opened it.
  if (st.flame) {
    const q = st.flame, STRIKE = 0.3, END = 0.62, WAVE = 0.85, TONGUES = 9, TONGUE_GAP = 0.05, TONGUE_HIT = 0.08, scale = player.getScaleX();
    // Player_Attack_Two stepped by hand: a slow wind-up (frames 0 to 2), the strike on frame 3 at STRIKE s, the follow-through on 4. Its last frame is never
    // shown, so the movement sheet's "Player_Attack_Two finished" event stays out of it.
    const FRAME_AT = [0, 0.12, 0.24, STRIKE, 0.44];
    const free = function () {
      if (q.free) return;
      q.free = true;
      pv.get("DeflectDisabled").setBoolean(false); pv.get("DeflectQueued").setBoolean(false); pv.get("RollQueued").setBoolean(false);
      if (!pb("IsDead") && !pb("IsGrabbed") && !thousandCuts()) pv.get("ControlsLocked").setBoolean(false);
    };
    if (!q.started) {
      q.started = true;
      pv.get("ControlsLocked").setBoolean(true); pv.get("DeflectDisabled").setBoolean(true);
      for (const n of ["RollQueued", "DeflectQueued"]) pv.get(n).setBoolean(false);
      pv.get("ComboStep").setNumber(0);
      player.setAnimationName("Player_Attack_Two"); if (player.setAnimationFrame) player.setAnimationFrame(0); if (player.pauseAnimation) player.pauseAnimation();
    }
    q.age += dt;
    if (!q.free && player.setAnimationFrame) { let f = 0; while (f < FRAME_AT.length - 1 && q.age >= FRAME_AT[f + 1]) f++; player.setAnimationFrame(f); }
    if (!q.free && (pb("IsDead") || pb("IsHurt") || pb("IsGrabbed") || pb("IsPostureBroken") || thousandCuts())) {
      free();
      if (!q.struck) { q.struck = true; st.msg = "The flame attack is spoiled"; st.msgLeft = 1.2; }
    }
    const floor = player.getY() + 80 * scale;
    // The wind-up: embers gather on the blade.
    if (!q.struck) { const [bx, by] = bladeAt(); for (let i = 0; i < 2; i++) addSpore(bx + rnd(-14, 14), by + rnd(-10, 10), rnd(-20, 20), -rnd(20, 70), rnd(0.25, 0.45), rnd(1.6, 3), [0xffb04a, 0xff6a1c, 0xffe08a][Math.floor(rnd(0, 3))]); }
    if (!q.struck && q.age >= STRIKE) {
      q.struck = true; q.at = q.age;
      const ahead = (pn("BossX") - player.getCenterXInScene()) * q.dir;
      q.hit = pn("BossVulnerable") === 1 && ahead >= -20 && ahead <= pn("FlameRange") + 40;
      const x0 = player.getCenterXInScene() + q.dir * 24, step = pn("FlameRange") / TONGUES;
      // The hit waits for the wave: it lands when the tongue under the boss rises, not at the swing (it used to hit at once, wherever he stood).
      if (q.hit) q.fireAt = q.at + Math.max(0, Math.min(TONGUES - 1, Math.floor((ahead - 24) / step))) * TONGUE_GAP + TONGUE_HIT; else { st.msg = "The flames miss"; st.msgLeft = 1.2; }
      for (let i = 0; i < TONGUES; i++) q.tongues.push({ x: x0 + q.dir * (i + 0.5) * step, delay: i * TONGUE_GAP, h: rnd(80, 120) * (1 - i * 0.03), w: rnd(15, 20) });
      if (typeof PIXI !== "undefined" && PIXI.Graphics) { try { q.gfx = new PIXI.Graphics(); q.gfx.zIndex = 1000003; runtimeScene.getLayer("").getRenderer().getRendererObject().addChild(q.gfx); } catch (e) { q.gfx = null; } }
    }
    if (q.fireAt !== undefined && q.age >= q.fireAt) {                             // The wave has reached him: if he can still be hurt and is still in it, the flames hit.
      q.fireAt = undefined;
      const now = (pn("BossX") - player.getCenterXInScene()) * q.dir;
      if (pn("BossVulnerable") === 1 && now >= -20 && now <= pn("FlameRange") + 40) pv.get("FlameFire").setNumber(1); else { st.msg = "The flames miss"; st.msgLeft = 1.2; }
    }
    if (q.gfx) {                                                                    // The wave: tongues of fire leap up one after another away from him, and fall.
      const g = q.gfx; g.clear();
      for (const t of q.tongues) {
        const u = (q.age - q.at - t.delay) / 0.34; if (u <= 0 || u >= 1) continue;
        const h = t.h * Math.sin(Math.PI * Math.min(1, u * 1.6)) * (1 - u * 0.35), flick = Math.sin((q.age + t.x) * 40) * 3, fade = u < 0.7 ? 1 : (1 - u) / 0.3;
        for (const [k, col, al] of [[1, 0xb01e0e, 0.75], [0.7, 0xff6a1c, 0.9], [0.4, 0xffd25a, 0.95]]) {
          g.beginFill(col, al * fade); g.drawPolygon([t.x - t.w * k, floor, t.x + t.w * k, floor, t.x + flick * k, floor - h * (0.55 + 0.45 * k)]); g.endFill();
        }
        if (Math.random() < 0.35) addSpore(t.x + rnd(-8, 8), floor - h * rnd(0.5, 0.9), rnd(-20, 20), -rnd(60, 130), rnd(0.3, 0.6), rnd(1.4, 2.6), [0xffb04a, 0xff6a1c][Math.floor(rnd(0, 2))]);
      }
      const glow = Math.max(0, 1 - (q.age - q.at) / WAVE);                          // A scorch glow along the ground under it.
      g.beginFill(0xff6a1c, 0.25 * glow); g.drawEllipse(player.getCenterXInScene() + q.dir * (24 + pn("FlameRange") / 2), floor, pn("FlameRange") / 2 + 10, 8); g.endFill();
    }
    if (q.age >= END && !q.free) { free(); player.setAnimationName("Player_Idle"); if (player.playAnimation) player.playAnimation(); }
    if (pb("IsDead") || (q.age >= END && (q.at === undefined || q.age >= q.at + WAVE))) { free(); if (q.gfx && q.gfx.destroy) q.gfx.destroy(); st.flame = null; }
  }
  // Berserk's stance (see its entry above): the time runs, deflecting stays shut, and he burns red: a pulsing tint and aura, rising embers, a ring that bursts
  // out as it starts, and a countdown.
  if (st.berserk) {
    const q = st.berserk, left = Math.max(0, pn("BerserkLeft") - dt), coat = runtimeScene.__brandPassives && runtimeScene.__brandPassives.coat;
    q.age += dt; pv.get("BerserkLeft").setNumber(left);
    const broken = thousandCuts();
    if (broken) { st.msg = "The Thousand Cuts break the Berserk"; st.msgLeft = 2; }
    if (left <= 0 || pb("IsDead") || pn("Lives") < q.lives || broken) {
      pv.get("BerserkLeft").setNumber(0); pv.get("DeflectDisabled").setBoolean(false); pv.get("DeflectQueued").setBoolean(false);
      if (!coat && player.setColor) player.setColor("255;255;255");
      for (const o of [q.gfx, q.text]) if (o && o.destroy) o.destroy();
      st.berserk = null;
    } else {
      pv.get("DeflectDisabled").setBoolean(true); pv.get("DeflectQueued").setBoolean(false);   // (A press saved during a swing must not wait for the stance to end.)
      if (pb("DeflectPressed")) { st.msg = "No deflecting in Berserk"; st.msgLeft = 1; }
      const beat = 0.5 + 0.5 * Math.sin(q.age * 9), ending = Math.min(1, left / 1.5);              // It dims over the last second and a half: a warning that it is running out.
      if (!coat && player.setColor) player.setColor("255;" + Math.round(255 - (130 + 45 * beat) * ending) + ";" + Math.round(255 - (150 + 45 * beat) * ending));   // (The Metal coat's steel look wins.)
      const cx = player.getCenterXInScene(), feet = player.getY() + 80 * player.getScaleX();
      q.acc += dt * 20; while (q.acc >= 1) { q.acc -= 1; addSpore(cx + rnd(-26, 26), feet - rnd(0, 70), rnd(-10, 10), -rnd(45, 100), rnd(0.35, 0.75), rnd(1.6, 3.4), [0xff3b2a, 0xb0101e, 0xff9a40][Math.floor(rnd(0, 3))]); }
      if (!q.gfx && typeof PIXI !== "undefined" && PIXI.Graphics && PIXI.Text) {
        try {
          q.gfx = new PIXI.Graphics(); q.gfx.zIndex = 1000001; runtimeScene.getLayer("").getRenderer().getRendererObject().addChild(q.gfx);
          q.text = new PIXI.Text("", { fontFamily: "Georgia, serif", fontSize: 19, fill: 0xff6a50, stroke: 0x000000, strokeThickness: 3 });
          if (q.text.anchor) q.text.anchor.set(0.5); q.text.x = (runtimeScene.getGame().getGameResolutionWidth ? runtimeScene.getGame().getGameResolutionWidth() : 1280) / 2; q.text.y = 590; q.text.zIndex = 800000;
          runtimeScene.getLayer("UI").getRenderer().getRendererObject().addChild(q.text);
        } catch (e) { q.gfx = q.text = null; }
      }
      if (q.text) q.text.text = "BERSERK  " + left.toFixed(1) + " s";
      if (q.gfx) {
        const g = q.gfx, cy = feet - 34;
        g.clear();
        for (const [w, h, al] of [[46, 56, 0.05], [34, 44, 0.07], [22, 32, 0.09]]) { g.beginFill(0xd01828, al * (0.6 + 0.4 * beat) * ending); g.drawEllipse(cx, cy, w + 3 * beat, h + 4 * beat); g.endFill(); }
        g.beginFill(0xff3b2a, 0.16 * ending); g.drawEllipse(cx, feet, 34 + 6 * beat, 7 + beat); g.endFill();
        const burst = q.age / 0.4;
        if (burst < 1) { const out = 1 - (1 - burst) * (1 - burst); g.lineStyle(7 * (1 - burst) + 1, 0xff3b2a, 0.9 * (1 - burst)); g.drawCircle(cx, cy, 20 + 150 * out); g.lineStyle(0); }
      }
    }
  }
  // Cinder blade's time (see its entry above): it runs down, and he BURNS from the chest (2026-12-07: the blade's own spot was too small to read and drifted
  // off him): a pulsing ember glow over his chest, drawn additively so it lights him, flame tongues licking up off it and embers rising. It dims over the last
  // second and a half. No countdown text (taken off 2026-12-07: it sat in the middle of the arena; the glow is enough).
  // chestAt: his chest from the frame itself (his frames are CHEST_FRAME[0] px wide, the body's middle at column CHEST_FRAME[1], the chest on row CHEST_FRAME[2],
  // origin top left), mirrored when he faces left, as the engine draws him. No sprite point is read: a frame without one answers with its origin.
  const CHEST_FRAME = [120, 54.5, 58];
  const chestAt = () => {
    const S = player.getScaleX ? Math.abs(player.getScaleX()) : 1, left = player.isFlippedX && player.isFlippedX();
    return [player.getX() + (left ? CHEST_FRAME[0] - CHEST_FRAME[1] : CHEST_FRAME[1]) * S, player.getY() + CHEST_FRAME[2] * S];
  };
  if (st.cinder) {
    const q = st.cinder, left = Math.max(0, pn("CinderLeft") - dt);
    q.age += dt; pv.get("CinderLeft").setNumber(left);
    if (left <= 0 || pb("IsDead") || pn("Lives") < q.lives) {
      pv.get("CinderLeft").setNumber(0);
      for (const o of [q.gfx, q.text]) if (o && o.destroy) o.destroy();
      st.cinder = null;
    } else {
      const [cx, cy] = chestAt(), S = player.getScaleX ? Math.abs(player.getScaleX()) : 1;
      const ending = Math.min(1, left / 1.5), beat = 0.5 + 0.5 * Math.sin(q.age * 11);
      q.acc += dt * 34 * ending; while (q.acc >= 1) { q.acc -= 1; addSpore(cx + rnd(-10, 10) * S, cy + rnd(-12, 6) * S, rnd(-18, 18), -rnd(50, 110), rnd(0.35, 0.8), rnd(1.6, 3.2), [0xff5a1e, 0xffa030, 0xd8401a, 0xffd060][Math.floor(rnd(0, 4))]); }
      if (!q.gfx && typeof PIXI !== "undefined" && PIXI.Graphics) {
        try {
          q.gfx = new PIXI.Graphics(); q.gfx.zIndex = 1000001; if (PIXI.BLEND_MODES && PIXI.BLEND_MODES.ADD !== undefined) q.gfx.blendMode = PIXI.BLEND_MODES.ADD;
          runtimeScene.getLayer("").getRenderer().getRendererObject().addChild(q.gfx);
        } catch (e) { q.gfx = null; }
      }
      if (q.gfx) {
        const g = q.gfx, pulse = (0.7 + 0.3 * beat) * ending; g.clear();
        for (const [r, col, al] of [[30, 0xc0301a, 0.16], [20, 0xff5a1e, 0.26], [11, 0xffa040, 0.38], [5, 0xffe08a, 0.5]]) { g.beginFill(col, al * pulse); g.drawCircle(cx, cy, (r + 3 * beat) * S * 0.5); g.endFill(); }
        // Five flame tongues licking up off his chest, each flickering on its own.
        for (let i = 0; i < 5; i++) {
          const off = (i - 2) * 5 * S, h = (14 + 9 * Math.sin(q.age * (9 + i * 1.7) + i * 2.1)) * S * ending, w = (3.5 - Math.abs(i - 2) * 0.6) * S, sway = Math.sin(q.age * 6 + i) * 2 * S;
          for (const [k, col, al] of [[1, 0xff5a1e, 0.55], [0.55, 0xffd060, 0.6]]) { g.beginFill(col, al * pulse); g.drawPolygon([cx + off - w * k, cy - 2 * S, cx + off + w * k, cy - 2 * S, cx + off + sway, cy - 2 * S - h * k]); g.endFill(); }
        }
      }
    }
  }
  // Burning (Cinder blade's hits, the Flame attack): the damage is in the events of Combat_Shared; this is its look, for any boss: flames licking up from
  // its wound (Player.BossX, BossY). Like bleeding it is CUT AT ONCE by anything that changes the fight: a posture break, a lost life, a deathblow, its
  // bar being hidden, the player's death or a mercy.
  if (pn("BurnLeft") > 0) {
    const boss = currentBoss(), bv = boss && boss.getVariables ? boss.getVariables() : null;
    const has = n => !!bv && (!bv.has || bv.has(n)), lives = has("Lives") ? bv.get("Lives").getAsNumber() : null;
    if (st.burnLives === undefined) st.burnLives = lives;
    const bar = (runtimeScene.getObjects("Enemy_HP_Bar") || [])[0];
    const cut = pb("IsDead") || pb("IsDeathblow") || !!runtimeScene.__hideBars || !boss || lives !== st.burnLives
      || (has("IsPostureBroken") && bv.get("IsPostureBroken").getAsBoolean()) || !!(bar && bar.isHidden && bar.isHidden());
    if (cut) pv.get("BurnLeft").setNumber(0);
    else if (!(boss.isHidden && boss.isHidden())) {
      st.burnAcc = (st.burnAcc || 0) + dt * 18;
      while (st.burnAcc >= 1) { st.burnAcc -= 1; addSpore(pn("BossX") + rnd(-16, 16), pn("BossY") + rnd(-24, 22), rnd(-10, 10), -rnd(50, 110), rnd(0.3, 0.6), rnd(1.8, 3.4), [0xff8a2a, 0xffc04a, 0xd8401a][Math.floor(rnd(0, 3))]); }
    }
  } else st.burnLives = undefined;
  // The Samurai's trial for Petal step (he must also WIN: the Boss beaten script saves BossesBeaten.Samurai_Petal when earned is true): EITHER not hit once in
  // the whole fight, OR all three Thousand Cuts of his last life passed without a hit (every slash deflected). Player.PlayerHits is counted by the two events
  // that hurt him there (an attack, the grab's stab); HP he pays for a power is not a hit.
  if (runtimeScene.getName() === "Samurai_Fight") {
    const t = runtimeScene.__petalTrial || (runtimeScene.__petalTrial = { base: pn("PlayerHits"), cuts: 0, dirty: false, inCuts: false, mark: 0, unhit: true, earned: true, told: false });
    const hits = pn("PlayerHits") - t.base, cutting = thousandCuts();
    if (cutting && !t.inCuts) { t.inCuts = true; t.mark = hits; }
    else if (!cutting && t.inCuts) { t.inCuts = false; if (hits === t.mark && !pb("IsDead")) t.cuts++; else t.dirty = true; }
    t.unhit = hits === 0;
    t.earned = t.unhit || (t.cuts >= 3 && !t.dirty && !(t.inCuts && hits !== t.mark));
    if (t.earned && !t.told && !pb("IsDead") && (runtimeScene.getObjects("Samurai_NPC") || []).some(o => o.getVariables().get("Lives").getAsNumber() <= 0)) {
      t.told = true;
      if (typeof PIXI !== "undefined" && PIXI.Text) {
        try {
          const label = new PIXI.Text("PETAL STEP EARNED", { fontFamily: "Georgia, serif", fontSize: 34, fill: 0xffc4da, stroke: 0x3a0a1c, strokeThickness: 5 });
          if (label.anchor) label.anchor.set(0.5); label.x = (runtimeScene.getGame().getGameResolutionWidth ? runtimeScene.getGame().getGameResolutionWidth() : 1280) / 2; label.y = 190; label.zIndex = 800000;
          runtimeScene.getLayer("UI").getRenderer().getRendererObject().addChild(label);
        } catch (e) { /* no label */ }
      }
    }
  }
  // Petal counter's stance (see its entry above; its look is below). A caught hit (PetalSoak, from the events) starts Petal step's sequence.
  // Leaving the stance. His controls come back, unless something else has taken them (the Thousand Cuts lock him themselves, and a dead man stays locked).
  const endGuard = function () {
    if (st.guard) {
      pv.get("DeflectDisabled").setBoolean(false); pv.get("DeflectQueued").setBoolean(false); pv.get("RollQueued").setBoolean(false);
      if (!thousandCuts() && !pb("IsDead")) pv.get("ControlsLocked").setBoolean(false);
    }
    st.guard = null; pv.get("PetalGuardLeft").setNumber(0);
  };
  if (pn("PetalSoak") === 1) {
    pv.get("PetalSoak").setNumber(0); endGuard();
    if (st.petal) {                                                              // An earlier step's petals may still be fading: they go now.
      if (st.petal.cloud) st.petal.cloud.deleteFromScene(runtimeScene);
      if (st.petal.mark && st.petal.mark.destroy) st.petal.mark.destroy();
    }
    st.petal = { age: 0, started: false, moved: false, mark: null, caught: true };
    st.msg = "Petal counter!"; st.msgLeft = 1.4;
  } else if (st.guard) {
    const q = st.guard, broken = thousandCuts() || pn("BerserkLeft") > 0 || pb("IsDead"), left = broken ? 0 : Math.max(0, pn("PetalGuardLeft") - dt);
    q.age += dt;
    if (left <= 0) { if (!broken) { st.msg = "Nothing to counter"; st.msgLeft = 1.2; } endGuard(); }
    else {
      pv.get("PetalGuardLeft").setNumber(left);
      pv.get("DeflectDisabled").setBoolean(true); pv.get("DeflectQueued").setBoolean(false); pv.get("RollQueued").setBoolean(false);   // (A press in the stance must not fire after it.)
    }
  }
  // The stance's look, cherry blossom: a blossom opens above his head and SHEDS ITS FIVE PETALS one by one as the window runs out (so it is the timer too),
  // while petals tumble down around him. A caught hit scatters what is left; a wasted stance lets it wilt. Falling petals live on a moment after it ends.
  if (st.sakura) {
    const fx = st.sakura, SIZE = 17, OPEN = 0.09, AFTER = 0.55, standing = st.guard === fx.guard && !!st.guard;
    fx.age += dt;
    // Over his BODY (the hit box), not the middle of his sprite frame, which is about 13 px to one side of it (and the other side when he turns).
    let hl = Infinity, hr = -Infinity;
    for (const h of (player.getHitBoxes ? player.getHitBoxes() : [])) for (const v of h.vertices) { hl = Math.min(hl, v[0]); hr = Math.max(hr, v[0]); }
    const cx = hl <= hr ? (hl + hr) / 2 : player.getCenterXInScene(), feet = player.getY() + 80 * player.getScaleX(), top = feet - 126;
    const drop = function (x, y, vx, vy, a, len, life) { if (fx.petals.length < 70) fx.petals.push({ x: x, y: y, vx: vx, vy: vy, a: a, spin: rnd(-5, 5), flip: rnd(0, 6.28), len: len, age: 0, life: life, col: [0xffc4da, 0xffe3ee, 0xf59ab9][Math.floor(rnd(0, 3))] }); };
    const turn = -1.5708 + fx.age * 1.1;                                          // The blossom turns slowly.
    const open = Math.min(1, fx.age / OPEN), grow = open * (1 + 0.25 * Math.sin(open * 3.14));
    if (standing) {
      const left = pn("PetalGuardLeft") / Math.max(0.1, pn("PetalGuardTime")), keep = Math.max(1, Math.min(5, Math.ceil(left * 5)));
      while (fx.attached > keep) { fx.attached--; const a = turn + fx.attached * 1.2566; drop(cx + Math.cos(a) * 6, top + Math.sin(a) * 6, Math.cos(a) * 55, Math.sin(a) * 30 - 10, a, SIZE, 0.6); }
      fx.acc += dt * 46; while (fx.acc >= 1) { fx.acc -= 1; drop(cx + rnd(-50, 50), feet - rnd(55, 125), rnd(-18, 18), rnd(60, 125), rnd(0, 6.28), rnd(7, 12), rnd(0.35, 0.65)); }
    } else {
      if (fx.endAge === undefined) {
        fx.endAge = 0;
        const caught = !!(st.petal && st.petal.caught);
        while (fx.attached > 0) { fx.attached--; const a = turn + fx.attached * 1.2566, v = caught ? 150 : 25; drop(fx.x + Math.cos(a) * 6, fx.y + Math.sin(a) * 6, Math.cos(a) * v, Math.sin(a) * v * 0.7, a, SIZE, caught ? 0.5 : 0.45); }
      }
      fx.endAge += dt;
    }
    if (standing) { fx.x = cx; fx.y = top; }
    if (!fx.gfx && typeof PIXI !== "undefined" && PIXI.Graphics && PIXI.Text) { try { fx.gfx = new PIXI.Graphics(); fx.gfx.zIndex = 1000001; runtimeScene.getLayer("").getRenderer().getRendererObject().addChild(fx.gfx); } catch (e) { fx.gfx = null; } }
    // One cherry petal: its base at (x, y), pointing along a, with the notch in its tip; squash narrows it as it tumbles.
    const SHAPE = [[0, 0], [0.28, -0.3], [0.62, -0.46], [0.9, -0.38], [1.02, -0.17], [0.84, 0], [1.02, 0.17], [0.9, 0.38], [0.62, 0.46], [0.28, 0.3]];
    const petal = function (g, x, y, a, len, squash, col, alpha) {
      const co = Math.cos(a), si = Math.sin(a), pts = [];
      for (const p of SHAPE) { const u = p[0] * len, v = p[1] * len * squash; pts.push(x + u * co - v * si, y + u * si + v * co); }
      g.beginFill(col, alpha); g.drawPolygon(pts); g.endFill();
    };
    for (let i = fx.petals.length - 1; i >= 0; i--) {
      const p = fx.petals[i]; p.age += dt;
      if (p.age >= p.life) { fx.petals.splice(i, 1); continue; }
      p.x += (p.vx + Math.sin(p.age * 9 + p.flip) * 30) * dt; p.y += p.vy * dt; p.a += p.spin * dt;
    }
    if (fx.gfx) {
      const g = fx.gfx; g.clear();
      for (const p of fx.petals) petal(g, p.x, p.y, p.a, p.len, 0.35 + 0.65 * Math.abs(Math.cos(p.age * 8 + p.flip)), p.col, 0.95 * Math.min(1, (p.life - p.age) / (p.life * 0.4)));
      if (fx.attached > 0) {
        for (let i = 0; i < fx.attached; i++) {
          const a = turn + i * 1.2566;
          petal(g, fx.x, fx.y, a, SIZE * grow * 1.16, grow ? 1.04 : 0, 0xd9507f, 0.55);        // A deeper rim, so it reads on any backdrop.
          petal(g, fx.x, fx.y, a, SIZE * grow, 0.96, 0xffc4da, 1);
          petal(g, fx.x, fx.y, a, SIZE * grow * 0.55, 0.6, 0xf27aa8, 0.9);
        }
        for (let i = 0; i < 5; i++) { const a = turn + 0.628 + i * 1.2566; g.beginFill(0xf0c448, 1); g.drawCircle(fx.x + Math.cos(a) * 5.5 * grow, fx.y + Math.sin(a) * 5.5 * grow, 1.4); g.endFill(); }   // The stamens.
        g.beginFill(0xfff0c0, 1); g.drawCircle(fx.x, fx.y, 2.8 * grow); g.endFill();
      }
    }
    if (fx.endAge !== undefined && (fx.endAge >= AFTER || !fx.petals.length)) { if (fx.gfx && fx.gfx.destroy) fx.gfx.destroy(); st.sakura = null; }
  }
  // Petal step's sequence (see its entry above): VANISH s unseen, then he re-forms at the new spot over REFORM s (the frames stepped by hand, fast).
  if (st.petal) {
    const q = st.petal, VANISH = 0.12, REFORM = 0.24, CLOUD = 1.6, MARK = 0.9, FRAMES = 12;
    const petalColor = () => [0xffb7d0, 0xf27aa8, 0xffe3ee, 0xd9507f][Math.floor(rnd(0, 4))];
    if (!q.started) {
      q.started = true;
      // Where to: the far side of the boss. A side is clear when no Invisible_Wall (in his height band) is between the boss and the spot, or on it.
      const box = function (o) {
        let l = Infinity, r = -Infinity, t = Infinity, b = -Infinity;
        for (const h of (o.getHitBoxes ? o.getHitBoxes() : [])) for (const v of h.vertices) { l = Math.min(l, v[0]); r = Math.max(r, v[0]); t = Math.min(t, v[1]); b = Math.max(b, v[1]); }
        if (l === Infinity && o.getAABBLeft) { l = o.getAABBLeft(); r = o.getAABBRight(); t = o.getAABBTop(); b = o.getAABBBottom(); }
        if (l === Infinity) { l = r = o.getCenterXInScene(); t = b = o.getY(); }
        return { l: l, r: r, t: t, b: b };
      };
      const me = box(player), half = Math.max(8, (me.r - me.l) / 2), walls = (runtimeScene.getObjects("Invisible_Wall") || []).map(box);
      const bx = pn("BossX"), gap = pn("PetalGap"), from = player.getCenterXInScene(), far = from < bx ? 1 : -1;
      const clear = side => !walls.some(w => w.b > me.t && w.t < me.b && w.r > Math.min(bx, bx + side * gap) - half && w.l < Math.max(bx, bx + side * gap) + half);
      const side = clear(far) ? far : clear(-far) ? -far : 0;
      q.to = side ? bx + side * gap : from; q.faceLeft = q.to > bx; q.behind = side === far;
      // The petals he leaves: his own burst, where and how he stood.
      const o = runtimeScene.createObject("Player_Petals");
      if (o) { o.setAnimationName("Burst"); o.setScale(player.getScaleX()); if (o.flipX && player.isFlippedX) o.flipX(player.isFlippedX()); o.setX(player.getX()); o.setY(player.getY()); o.setZOrder(player.getZOrder() - 1); q.cloud = o; }
      const feet = player.getY() + 80 * player.getScaleX();
      for (let i = 0; i < 34; i++) addSpore(from + rnd(-30, 30), feet - rnd(5, 85), rnd(-55, 55), rnd(-45, 28), rnd(1.1, 2.1), rnd(2, 4.2), petalColor());
      // He lets go of whatever he was doing; IsGrabbed keeps a press or a stray hit from touching him while he is gone.
      q.shielded = pb("RespawnIframe");
      for (const n of ["IsAttacking", "IsRolling", "IsDeflecting", "IsLunging", "IsHurt", "AllowCombo", "RollQueued", "DeflectQueued"]) pv.get(n).setBoolean(false);
      pv.get("ComboStep").setNumber(0);
      pv.get("ControlsLocked").setBoolean(true); pv.get("IsGrabbed").setBoolean(true); pv.get("RespawnIframe").setBoolean(true); if (player.resetTimer) player.resetTimer("RespawnTimer");
      player.setOpacity(0);
      pv.get("PetalShield").setNumber(1);                                        // Nothing catches him on the way (the events that do not look at IsGrabbed look at this).
      pv.get("PetalFire").setNumber(1);                                          // The event staggers the boss.
      // Its confusion: a question mark over it for a moment (only on a boss that can be staggered now; the Gunslinger has no flinch).
      if (pn("BossVulnerable") === 1 && runtimeScene.getName() !== "Gunslinger" && typeof PIXI !== "undefined" && PIXI.Text) {
        try {
          q.mark = confusedMark();
        } catch (e) { q.mark = null; }
      }
    }
    q.age += dt;
    const release = function () {
      if (q.done) return;
      q.done = true; player.setOpacity(255); pv.get("PetalShield").setNumber(0);
      if (!pb("IsDead")) {
        pv.get("ControlsLocked").setBoolean(false); pv.get("IsGrabbed").setBoolean(false); if (!q.shielded) pv.get("RespawnIframe").setBoolean(false);
        player.setAnimationName("Player_Idle"); if (player.playAnimation) player.playAnimation();
      }
    };
    if (pb("IsDead")) release();
    else if (!q.done && q.age >= VANISH) {
      if (!q.moved) {
        q.moved = true; player.setX(player.getX() + (q.to - player.getCenterXInScene())); if (player.flipX) player.flipX(q.faceLeft);
        player.setAnimationName("Player_Petal_Gather"); if (player.pauseAnimation) player.pauseAnimation(); player.setOpacity(255);
        const feet = player.getY() + 80 * player.getScaleX();
        for (let i = 0; i < 18; i++) { const a = rnd(0, 6.28), d = rnd(35, 70); addSpore(q.to + Math.cos(a) * d, feet - 40 + Math.sin(a) * d, -Math.cos(a) * d * 3.2, -Math.sin(a) * d * 3.2, 0.3, rnd(2, 3.6), petalColor()); }   // Petals rushing in to where he re-forms.
      }
      if (q.age >= VANISH + REFORM) release();
      else if (player.setAnimationFrame) player.setAnimationFrame(Math.min(FRAMES - 1, Math.floor((q.age - VANISH) / REFORM * FRAMES)));
    }
    if (q.mark) { q.mark.x = pn("BossX") + 6 * Math.sin(q.age * 11); q.mark.y = pn("BossY") - 105; q.mark.alpha = Math.max(0, Math.min(1, (MARK - q.age) / 0.3)); if (q.age >= MARK) { if (q.mark.destroy) q.mark.destroy(); q.mark = null; } }
    if (q.age >= CLOUD || pb("IsDead")) {
      release();
      if (q.cloud) q.cloud.deleteFromScene(runtimeScene);
      if (q.mark && q.mark.destroy) q.mark.destroy();
      st.petal = null;
    }
  }
  // Bloom's sequence (see its entry above): the arrow comes in from the TOP OF THE SCREEN at a slight slant, from the side away from the boss (PLANT s, with a
  // green-gold trail, a few petals and a ring on the floor closing in on the spot), bursts where he stood at the press, the flowers open, and the patch heals
  // for BloomTime s. No shake and no freeze.
  if (st.bloom) {
    const q = st.bloom, PLANT = 0.28, FADE = 0.5, SLANT = 0.28, TAIL = 50, BURST = 0.4, life = pn("BloomTime"), radius = pn("BloomRadius"), end = PLANT + life;
    // The sprite turns about the middle of its image, TAIL px above the arrow's tip: this puts the TIP at (x, y) with the arrow turned a (radians).
    const place = function (x, y, a) { q.arrow.setAngle(a * 180 / Math.PI); q.arrow.setX(x + TAIL * Math.sin(a)); q.arrow.setY(y + TAIL * (1 - Math.cos(a))); };
    const cleanup = function () {
      if (q.arrow) q.arrow.deleteFromScene(runtimeScene);
      for (const o of [q.gfx, q.text]) if (o && o.destroy) o.destroy();
      st.bloom = null;
    };
    if (!q.started) {
      q.started = true;
      // Where it comes from: just above the top edge of what the camera shows, behind him as he faces the boss.
      const sky = runtimeScene.getLayer(""), H = runtimeScene.getGame().getGameResolutionHeight ? runtimeScene.getGame().getGameResolutionHeight() : 720;
      const top = sky.getCameraY ? sky.getCameraY() - H / 2 / ((sky.getCameraZoom && sky.getCameraZoom()) || 1) : q.y - 500;
      q.sy = Math.min(top - 10, q.y - 200); q.sx = q.x - (q.x < pn("BossX") ? 1 : -1) * SLANT * (q.y - q.sy); q.angle = Math.atan2(q.sx - q.x, q.y - q.sy);
      const o = runtimeScene.createObject("Player_Bloom");
      if (o) { o.setAnimationName("Fly"); o.setZOrder(player.getZOrder() - 1); q.arrow = o; place(q.sx, q.sy, q.angle); }
      if (typeof PIXI !== "undefined" && PIXI.Graphics && PIXI.Text) {
        try {
          q.gfx = new PIXI.Graphics(); q.gfx.zIndex = 1000001; runtimeScene.getLayer("").getRenderer().getRendererObject().addChild(q.gfx);
          q.text = new PIXI.Text("", { fontFamily: "Georgia, serif", fontSize: 18, fill: 0xf0e2a8, stroke: 0x000000, strokeThickness: 3 });
          if (q.text.anchor) q.text.anchor.set(0.5); q.text.x = (runtimeScene.getGame().getGameResolutionWidth ? runtimeScene.getGame().getGameResolutionWidth() : 1280) / 2; q.text.y = 614; q.text.zIndex = 800000;
          runtimeScene.getLayer("UI").getRenderer().getRendererObject().addChild(q.text);
        } catch (e) { q.gfx = q.text = null; }
      }
    }
    q.age += dt;
    if (pb("IsDead") || q.age >= end + FADE) cleanup();
    else {
      // The flight: a straight line to the spot, a little faster as it goes.
      const u = Math.min(1, q.age / PLANT), way = u * (0.6 + 0.4 * u), tx = q.sx + (q.x - q.sx) * way, ty = q.sy + (q.y - q.sy) * way;
      if (u < 1) {
        if (q.arrow) place(tx, ty, q.angle);
        q.petalAcc = (q.petalAcc || 0) + dt * 30; while (q.petalAcc >= 1) { q.petalAcc -= 1; addSpore(tx + rnd(-6, 6), ty - rnd(20, 60), rnd(-24, 24), rnd(10, 45), rnd(0.4, 0.8), rnd(2, 3.6), [0xfcf6e2, 0xf0c448, 0x9be86a][Math.floor(rnd(0, 3))]); }
      } else if (!q.planted) {                                                            // It lands: it stands upright in the ground, with a burst of petals.
        q.planted = true;
        if (q.arrow) { q.arrow.setAnimationName("Grow"); place(q.x, q.y, 0); }
        for (let i = 0; i < 26; i++) { const a = -Math.PI * (i + rnd(0.2, 0.8)) / 26, sp = rnd(40, 150); addSpore(q.x + rnd(-8, 8), q.y - rnd(2, 14), Math.cos(a) * sp, Math.sin(a) * sp * 0.7, rnd(0.45, 0.9), rnd(2.2, 4.4), [0xfcf6e2, 0xf0c448, 0x9be86a][i % 3]); }
      }
      if (q.planted && q.arrow) q.arrow.setOpacity(Math.round(255 * Math.min(1, Math.max(0, (end + FADE - q.age) / FADE))));
      const on = q.age >= PLANT && q.age < end, inside = on && Math.abs(player.getCenterXInScene() - q.x) <= radius;
      // How much of this frame was inside the patch's healing time: cut at both ends, so the whole time in it heals exactly BloomHealHP.
      const part = Math.max(0, Math.min(q.age, end) - Math.max(q.age - dt, PLANT));
      if (part > 0 && Math.abs(player.getCenterXInScene() - q.x) <= radius) {
        // Heal, never past what rally and the sacrifice leave: sacrificed HP stays gone, and what the flowers mend leaves the rally pool (not healed twice).
        const cap = pn("MaxHealth") - pn("SacrificedOwed"), hp = pn("Health");
        if (hp > 0 && hp < cap) {
          const now = Math.min(cap, hp + pn("BloomHealHP") * part / Math.max(0.1, life));
          pv.get("Health").setNumber(now);
          if (pn("PendingRally") > cap - now) pv.get("PendingRally").setNumber(Math.max(0, cap - now));
          q.acc += dt * 12; while (q.acc >= 1) { q.acc -= 1; addSpore(player.getCenterXInScene() + rnd(-24, 24), q.y - rnd(8, 90), 0, -rnd(25, 55), rnd(0.6, 1.1), rnd(1.8, 3.2), Math.random() < 0.6 ? 0xfcf6e2 : 0xf0c448); }
        }
      }
      if (q.text) { q.text.visible = on; q.text.text = "BLOOM  " + Math.max(0, end - q.age).toFixed(1) + " s" + (inside ? "" : "   (stand in the flowers)"); }
      if (q.gfx) {                                                               // The patch on the floor: soft flattened rings, brighter while he stands in it, with small blossoms.
        const g = q.gfx, grow = Math.min(1, Math.max(0, (q.age - PLANT) / 0.5)), fade = Math.min(1, Math.max(0, (end + FADE - q.age) / FADE)), glow = (inside ? 1 : 0.55) * (0.85 + 0.15 * Math.sin(q.age * 5));
        g.clear();
        if (u < 1) {                                                              // While it falls: a faint ring closing in on the spot.
          g.lineStyle(2, 0xf0e2a8, 0.2 + 0.45 * u); g.drawEllipse(q.x, q.y, radius - (radius - 14) * u, 13 - 9 * u); g.lineStyle(0);
        }
        const trail = Math.max(0, 1 - Math.max(0, q.age - PLANT) / 0.18);
        if (trail > 0) {                                                          // The streak behind the arrow: green outside, gold inside, thinner the further back; it dies away just after the landing.
          const ux = Math.sin(q.angle), uy = -Math.cos(q.angle), reach = Math.min(150, Math.hypot(tx - q.sx, ty - q.sy)) * trail;
          for (let i = 0; i < 6; i++) {
            const a = TAIL * 0.7 + reach * i / 6, b = TAIL * 0.7 + reach * (i + 1) / 6, k = 1 - i / 6;
            for (const [w, col, al] of [[9, 0x7fd66a, 0.35], [3, 0xf6e6a0, 0.85]]) { g.lineStyle(w * k + 0.5, col, al * k * trail); g.moveTo(tx + ux * a, ty + uy * a); g.lineTo(tx + ux * b, ty + uy * b); }
          }
          g.lineStyle(0);
        }
        const burst = (q.age - PLANT) / BURST;
        if (burst >= 0 && burst < 1) {                                            // The impact: a ring running out along the floor and a short glow.
          const out = 1 - (1 - burst) * (1 - burst);
          g.lineStyle(4 * (1 - burst) + 1, 0xfcf6e2, 0.9 * (1 - burst)); g.drawEllipse(q.x, q.y, 10 + radius * 1.4 * out, 3 + 20 * out); g.lineStyle(0);
          g.beginFill(0xf6e6a0, 0.45 * (1 - burst)); g.drawCircle(q.x, q.y - 8, 12 + 16 * out); g.endFill();
        }
        if (grow > 0) {
          for (const [k, al] of [[1, 0.1], [0.72, 0.13], [0.42, 0.16]]) { g.beginFill(0x7fd66a, al * fade * glow); g.drawEllipse(q.x, q.y, radius * k * grow, 13 * k * grow); g.endFill(); }
          for (let i = 0; i < 12; i++) {
            const fx = q.x + (-1 + 2 * (i + 0.5) / 12) * radius * grow, fy = q.y - 2 + ((i * 7) % 5);
            g.beginFill(0xfcf6e2, 0.9 * fade); g.drawCircle(fx, fy, 2.6 * grow); g.endFill(); g.beginFill(0xf0c448, fade); g.drawCircle(fx, fy, 1.1 * grow); g.endFill();
          }
        }
      }
    }
  }
  // Requiem's sequence (see its entry above): zoom, lock, the big shadow, the strike, the flash and the crescent, then everything back.
  if (st.requiem) {
    const time = runtimeScene.getTimeManager ? runtimeScene.getTimeManager() : null, FREEZE = 0.0001;
    // The sequence runs on REAL seconds (the game time is frozen below, like the hit-stop does the other way round: elapsed time divided by the time scale).
    const realDt = time ? Math.min(0.05, time.getElapsedTime() / 1000 / Math.max(FREEZE, time.getTimeScale())) : dt;
    const q = st.requiem, layer = runtimeScene.getLayer(""), zoomLayers = (function () { const names = []; if (runtimeScene.getAllLayerNames) runtimeScene.getAllLayerNames(names); const use = names.length ? names.filter(n => n !== "UI") : ["Background", ""]; return use.filter(n => !runtimeScene.hasLayer || runtimeScene.hasLayer(n) || n === "").map(n => runtimeScene.getLayer(n)); })(), W = runtimeScene.getGame().getGameResolutionWidth ? runtimeScene.getGame().getGameResolutionWidth() : 1280, H = runtimeScene.getGame().getGameResolutionHeight();
    const ZOOM = 0.3, T_IN = 0.4, SHADOW_AT = 0.5, STRIKE = 0.78, T_OUT = 1.7, END = 2.5, GAP = 95, FRAME_T = 0.117, ease = u => u * u * (3 - 2 * u);
    const cleanup = function () {
      zoomLayers.forEach((l, i) => { if (l.setCameraZoom) l.setCameraZoom((q.baseZooms && q.baseZooms[i]) || 1); });
      if (q.override) runtimeScene.__cameraOverride = null;                              // The hub's follow camera takes over again.
      if (q.shadow) q.shadow.deleteFromScene(runtimeScene);
      if (time) time.setTimeScale(1);
      pv.get("RequiemFrozen").setNumber(0);                                              // The strike takes its effect now (an event of Combat_Shared).
      for (const gfx of [q.arc, q.flash]) if (gfx && gfx.destroy) gfx.destroy();
      if (!pb("IsDead")) pv.get("ControlsLocked").setBoolean(false);
      st.requiem = null;
    };
    if (!q.started) {
      q.started = true; q.realDt = realDt; q.baseZooms = zoomLayers.map(l => (l.getCameraZoom ? l.getCameraZoom() : 1));
      pv.get("ControlsLocked").setBoolean(true); pv.get("RespawnIframe").setBoolean(true); if (player.resetTimer) player.resetTimer("RespawnTimer");
      pv.get("RequiemFrozen").setNumber(1);
    }
    q.age += realDt;
    if (time) { time.setTimeScale(FREEZE); pv.get("HitStopLeft").setNumber(0); }          // Frozen from the frame the sequence starts (a hit-stop must not end it early).
    if (pb("IsDead") || q.age >= END) cleanup();
    else {
      const zk = q.age < T_IN ? ease(q.age / T_IN) : q.age < T_OUT ? 1 : 1 - ease(Math.min(1, (q.age - T_OUT) / (END - T_OUT)));
      zoomLayers.forEach((l, i) => { if (l.setCameraZoom) l.setCameraZoom(q.baseZooms[i] * (1 + ZOOM * zk)); });   // Every layer but the UI: the floor and the backdrop are on the Background layer, and must scale with the fighters.
      if (runtimeScene.__cameraFollow) {                                      // A hub scene (HUB_Shade): its follow script owns the camera, and a zoom turns about the camera's centre. Aim that centre at the PLAYER as the zoom grows,
        const gw = runtimeScene.getGame().getGameResolutionWidth(), gh = runtimeScene.getGame().getGameResolutionHeight(), zn = 1 + ZOOM * zk, f = runtimeScene.__cameraFollow;   // through the cutscene override it already has (x, y, zoom), kept inside the walls so no edge shows.
        let left = -Infinity, right = Infinity;
        for (const wall of runtimeScene.getObjects("Invisible_Wall")) { if (wall.getHeight() <= wall.getWidth()) continue; const wx = wall.getX(), ww = wall.getWidth(); if (wx + ww / 2 < player.getCenterXInScene()) left = Math.max(left, wx + ww); else right = Math.min(right, wx); }
        const hw = gw / 2 / zn, hh = gh / 2 / zn;
        let cx = f.x + (player.getCenterXInScene() - f.x) * zk, cy = f.y + (player.getCenterYInScene() - f.y) * zk;
        cx = right - left <= hw * 2 ? (left + right) / 2 : Math.min(Math.max(cx, left + hw), right - hw);
        cy = Math.min(Math.max(cy, hh), gh - hh);
        runtimeScene.__cameraOverride = { x: cx, y: cy, zoom: zn }; q.override = true;
      }
      if (!q.shadow && q.age >= SHADOW_AT) {                                  // The big shadow arrives beside the boss, on the player's side, and starts the cut.
        const o = runtimeScene.createObject("Player_Shadow");
        if (o) {
          const sc = player.getScaleX() * 1.6;
          o.setAnimationName("Strike"); if (o.pauseAnimation) o.pauseAnimation(); o.setScale(sc); o.setX(q.bx + q.side * GAP - o.getWidth() / 2); o.setY(player.getY() + 80 * player.getScaleX() - 80 * sc);
          o.setZOrder(player.getZOrder() + 1); if (o.flipX) o.flipX(q.side > 0); o.setOpacity(0); q.shadow = o;
        }
      }
      if (q.shadow) { const a = q.age - SHADOW_AT; if (q.shadow.setAnimationFrame) q.shadow.setAnimationFrame(Math.min(5, Math.floor(a / FRAME_T)));   // The frames are stepped by hand: the game time is frozen.
        q.shadow.setOpacity(Math.round(235 * Math.min(1, a / 0.1) * Math.min(1, Math.max(0, (1.2 - a) / 0.4)))); }
      if (!q.struck && q.age >= STRIKE) {
        q.struck = true; pv.get("RequiemSrcX").setNumber(player.getCenterXInScene()); pv.get("RequiemFire").setNumber(1);
        if (typeof PIXI !== "undefined" && PIXI.Graphics) {
          try {
            const wr = layer.getRenderer().getRendererObject(), ur = runtimeScene.getLayer("UI").getRenderer().getRendererObject();
            q.arc = new PIXI.Graphics(); q.arc.zIndex = 1000003; wr.addChild(q.arc);
            q.flash = new PIXI.Graphics(); q.flash.beginFill(0xffffff, 1); q.flash.drawRect(0, 0, W, H); q.flash.endFill(); q.flash.zIndex = 900000; ur.addChild(q.flash);
          } catch (e) { q.arc = q.flash = null; }
        }
      }
      if (q.struck) {
        const t = q.age - STRIKE;
        if (q.flash) q.flash.alpha = Math.max(0, 0.6 * (1 - t / 0.5));
        if (q.arc) {                                                          // A crescent cut by the shadow: its centre is the shadow (GAP px from the boss, at the height of his wound), its radius reaches just past the boss, so the middle of the sweep goes THROUGH him. Dark crimson with a white core, thinning as it fades.
          const sweep = Math.min(1, t / 0.22), fade = Math.max(0, 1 - t / 0.8), dir = -q.side, gfx = q.arc, cx = q.bx + q.side * GAP, R = GAP + 14;
          gfx.clear();
          // Sharp edges: a filled crescent, thickest in the middle and tapering to a point at both ends (not a round stroked line).
          const N = 16, last = Math.max(2, Math.round(N * sweep));
          for (const [wd, col, al] of [[26 * fade + 2, 0xb0183c, 0.8 * fade], [9 * fade + 1, 0xffffff, 0.95 * fade]]) {
            const outer = [], inner = [];
            for (let i = 0; i <= last; i++) {
              const ang = -1.4 + 2.4 * sweep * i / last, tw = wd * Math.sin(Math.PI * i / last), cs = dir * Math.cos(ang), sn = Math.sin(ang);
              outer.push(cx + cs * R, q.by + sn * R); inner.unshift(cx + cs * (R - tw), q.by + sn * (R - tw));
            }
            gfx.beginFill(col, al); gfx.drawPolygon(outer.concat(inner)); gfx.endFill();
          }
        }
      }
    }
  }
  st.msgLeft = Math.max(0, st.msgLeft - dt);
  // The readout, bottom left: "R  Blood pact" (and "E next" when there is more than one), then the last message for a moment.
  let text = "";
  if (st.sel >= 0) text = "R  " + POWER[slots[st.sel]].name + "  (" + costOf(slots[st.sel]) + ")   Energy " + Math.round(st.energy) + " / " + ENERGY_MAX + (filled.length > 1 ? "   (tap E: next)" : "") + (st.msgLeft > 0 ? "\n" + st.msg : "");
  if (typeof PIXI !== "undefined") {
    if (!st.hud) {
      try {
        const root = runtimeScene.getLayer("UI").getRenderer().getRendererObject();
        st.hud = new PIXI.Text("", { fontFamily: "Georgia, serif", fontSize: 17, fill: 0xe8dcc0, stroke: 0x000000, strokeThickness: 3 });
        st.hud.x = 20; st.hud.y = runtimeScene.getGame().getGameResolutionHeight() - 64; st.hud.zIndex = 800000;
        root.addChild(st.hud);
      } catch (e) { st.hud = null; }
    }
    if (st.hud && st.shown !== text) { st.hud.text = text; st.shown = text; }
    // The energy bar, above the readout: ENERGY_MAX pips, lit for what is left (the count is in the readout). Only with a power in the loadout.
    if (!st.bar && st.hud) {
      try {
        const root = runtimeScene.getLayer("UI").getRenderer().getRendererObject();
        st.bar = new PIXI.Graphics(); st.bar.x = 20; st.bar.y = runtimeScene.getGame().getGameResolutionHeight() - 80; st.bar.zIndex = 800000; root.addChild(st.bar);
      } catch (e) { st.bar = null; }
    }
    const shownEnergy = st.sel >= 0 ? Math.round(st.energy) : -2;
    if (st.bar && typeof st.bar.drawRect === "function" && st.barShown !== shownEnergy) {
      st.barShown = shownEnergy; st.bar.clear();
      if (shownEnergy >= 0) for (let i = 0; i < ENERGY_MAX; i++) {
        st.bar.beginFill(0x000000, 0.7); st.bar.drawRect(i * 9 - 1, -1, 8, 10); st.bar.endFill();
        st.bar.beginFill(i < shownEnergy ? 0x7cc8ff : 0x1c2a36, 1); st.bar.drawRect(i * 9, 0, 6, 8); st.bar.endFill();
      }
    }
  }
}
