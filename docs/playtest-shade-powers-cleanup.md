# Playtest: branch `shade-powers-cleanup`

What to check in GDevelop before merging this branch into `development`. The project checks pass (`node tools/test/run.js`,
249 tests, and `node tools/test/selftest.js`, 9/9), but they don't run the engine. Everything below needs a real preview.

Debug keys are in [DEBUG_KEYS.md](../DEBUG_KEYS.md). The ones used most here: **X** puts the next power in slot 1, **U** removes
cooldowns, **M** spares the boss at once, **Numpad 0** makes the boss idle, **Numpad 1-9** start its moves (**Enter** for page 2),
**Numpad -** takes a life, **F5** restarts the scene.

Tip: restart the preview fully (not a live reload) after pulling this branch. The boss kit is set up once per launch.

## 1. Powers against the Shade (the main fix)

Before this branch, Decoy, Poison stab's bleed, Cinder blade's burn and Pistol parry did nothing against the Shade. Test in
`HUB_Shade`, during its first two lives (before it takes the powers).

- [ ] **Decoy:** equip it (X), roll. An afterimage stays where the roll began, and the Shade attacks the afterimage, not you. A melee
      hit on it makes the Shade flinch, with a "?" over it. doesnt work for samurai
- [ ] **Poison stab:** the Shade bleeds (drops, stains, a blood icon left of its HP bar) and loses HP over time. The bleed stops at
      once on a posture break or a lost life.
- [ ] **Cinder blade:** hits set the Shade burning (flames at the wound). The burn stops on a posture break or a lost life. TESTED, WORKS
- [ ] **Pistol parry:** a shot just before one of its swings (during the yellow eye glint) is "timed" and cuts the swing off. A shot
      long before the swing is not timed. TESTED, WORKS
- [ ] After the second life (the fakeout), the Shade takes the powers: none of them can be used any more. Not sure what powers are supposed to be NOT working here, cinder blade works, but zoomies does not. Flame attack works, pistol parry works. Ig only the brand passives arent working here?

## 2. The Shade, otherwise

- [ ] Holding E at its last kneel does **not** spare it (no mercy on the Shade). TESTED, WORKS
- [ ] When it dies there is no automatic fade to the hub: its own ending plays. TESTED, WORKS
- [ ] The camera in `HUB_Shade` is not lifted like the other arenas (the floor stays at the bottom of the screen). TESTED, WORKS
- [ ] Debug keys: Numpad 1-9 and Home/End/Insert/Delete/PageUp/PageDown/Numpad \* start its moves and ghost summons. The
      number-row 1-9 do **nothing** now (the temporary laptop keys are gone). TESTED, WORKS
- [ ] The hall looks fully decayed (ripped banners, hearth out, most lights out), as the hub does at 6 brands. TESTED, WORKS

## 3. Cat, Bladekeeper and Shade: one shared boss kit

Their sheets no longer carry their own copy of the kit; it is defined once in Combat_Shared. Nothing should look different.

- [ ] **Cat:** a whole fight. The moves play, the hitboxes land, the posture break, kneel and deathblow work. The petting ending and
      mercy (M) still work. TESTED, WORKS
- [ ] **Bladekeeper:** a whole fight, the same checks. Mercy (M) plays the fist bump. TESTED, WORKS
- [ ] **Shade:** a whole fight (also covers section 1). TESTED, WORKS
- [ ] In each, Decoy and Pistol parry behave as in section 1. Samurai does not react to decoy, maybe its not built yet?
- [ ] No errors in the preview's debugger console. NO ERRORS

## 4. Pistol parry against the older bosses - pistol parry works against most enemies, but never breaks posture

Each of these bosses now reports its own attack timing from its own sheet. The timing should feel exactly as before.

- [ ] **Samurai:** a shot just before a sword swing, a Quickdraw, the Wall slash or a petal/tornado cast is timed: he flinches and
      takes posture damage. A shot much earlier only makes him flinch. Grabs can't be parried.
- [ ] **Leaf Ranger:** timed against a shot, the stab, the rain, the beam and the grasp. Against his **air arrow** (in the air), a
      timed shot means the arrow is never fired and he drops straight down.
- [ ] **Gunslinger:** a timed shot against a pistol, shotgun or sniper shot makes him start his wind-up over. Against a pistol fan,
      the rest of the fan is cancelled. Against the stun sniper, its shot is cancelled.
- [ ] **Fire Knight** (clock added 2026-12-07, `tools/powers/clocks/fire_knight.js`): timed against the slash, each combo hit,
      the eruption, the dash and the counter after his guard. Against the **Flame Wave** (super armour, a lunge can't flinch it),
      a timed shot before the slam snuffs it out and he reels. The Overheat blast is not parryable: roll away from it.

## 5. Gunslinger: the stun sniper reposition

One broken duplicate condition was removed (it used `a ? b : c`, which GDevelop expressions can't read).

- [ ] Fill your posture bar against him (so his stun sniper triggers): he dashes to the far side, away from you, stops there and
      fires the sniper. Check it from both sides of the arena.

## 6. Combat_Shared, rebuilt by script

All its generated parts were rebuilt by `node tools/build_shared.js`, with the same result as before. Quick checks that nothing
moved:

- [ ] Brand budget and passives: press B a few times in a fight, then confirm max HP and the brand effects change as before. TESTED, WORKS
- [ ] Perfect deflects: P forces them, and the PERFECT mark shows. TESTED, WORKS
- [ ] Debug counts: O and B change the "Brand: x / N | Mercy: y / N" line in the debug text.
- [ ] Composure (the mercy tree's passives): with mercies counted (O), its effects still apply as before. TESTED, WORKS
- [ ] A controller still plays (if one is at hand), and the key hints swap to button icons.
- [ ] Mercy (hold E at the last kneel) works on the Samurai, Leaf Ranger, Gunslinger, Bladekeeper and Cat. TESTED, WORKS
- [ ] Blood: hits on a boss still throw the blood splashes (one per hit, not two). TESTED, WORKS

## 7. Arenas

The arena script now keeps your editor changes. The files are unchanged, so this is just a look.

- [ ] `Leaf_Ranger_Fight`, `Template_Forest`, `Template_Ruins` and `Template_Graveyard` open in GDevelop with no warnings. Each
      template keeps its own floor and grid settings. TESTED, WORKS
- [ ] The Leaf Ranger's arena (Deep Forest) and its ambience (light shafts, fireflies) look as before. TESTED, WORKS

## 8. Project file

- [ ] `gunslinger_door.png` is back in the project resources (it was removed and then restored).
- [ ] GDevelop opens the project and saves it with no complaints. After a save, `git status` should only show the files you
      changed yourself.

## 9. Fixes after the first playtest (2026-12-05)

Restart the preview fully. None of these is played yet.

- [ ] **Flame attack:** the hit lands when the wave of fire reaches the boss (a near boss first, one at the far end about 0.4 s after the
      swing), not at the swing itself. A boss that steps out of the wave before it arrives is missed.
- [ ] **Pistol parry:** timed shots add posture (30% of the bar each) and the one that fills the bar now **breaks** it (the boss kneels).
- [ ] **Poison stab:** when it wears off and the boss was not hit meanwhile, its posture starts to fall at once. If it was hit during the
      poison (or after it), the usual 1.5 s wait applies.
- [ ] **Player posture break:** at 100 posture the player falls to his knees (the Player_Pet pose) for the 2 s stun and stands up after.
      Note: I found no earlier version of this in the git history; it was built now from the petting pose.
