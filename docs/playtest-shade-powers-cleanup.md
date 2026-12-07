# Playtest: what is left after `shade-powers-cleanup`

The branch is merged into `development`. Points already played and working are gone from this list. The project checks pass
(`node tools/test/run.js`, 252 tests), but they don't run the engine. Everything below needs a real preview (restart it fully,
not a live reload).

Debug keys are in [DEBUG_KEYS.md](../DEBUG_KEYS.md). The ones used most here: **X** puts the next power in slot 1, **U** removes
cooldowns, **M** spares the boss at once, **Numpad 0** makes the boss idle, **Numpad 1-9** start its moves (**Enter** for page 2),
**Numpad -** takes a life, **F5** restarts the scene.

## 1. Fixed after the first playtest, not played yet

- [ ] **Decoy on the Samurai:** equip it (X), roll. He should walk to the afterimage and swing at it, and a melee hit on it makes him
      flinch under a "?". His chase and his distance checks used to read the real player. The Fire Knight and the Gunslinger got the
      same fix, so check them too.
- [ ] **Zoomies in `HUB_Shade`:** the cat should run across the screen and hit the Shade (it used to vanish at once in the wide map).
      Check facing both ways, and that it still works in the other arenas.
- [ ] **Flame attack:** the hit lands when the wave of fire reaches the boss (a near boss first, one at the far end about 0.4 s after
      the swing), not at the swing itself. A boss that steps out of the wave before it arrives is missed.
- [ ] **Pistol parry breaks posture:** timed shots add 30% of the bar each, and the one that fills it breaks it (the boss kneels).
- [ ] **Poison stab:** when it wears off and the boss was not hit meanwhile, its posture starts to fall at once. If it was hit during
      the poison (or after it), the usual 1.5 s wait applies.
- [ ] **Player posture break:** at 100 posture the player falls to his knees (the Player_Pet pose) for the 2 s stun and stands up
      after. This was built new from the petting pose; no earlier version was found.

## 2. Powers against the Shade

Test in `HUB_Shade`, during its first two lives (before it takes the powers).

- [ ] **Poison stab:** the Shade bleeds (drops, stains, a blood icon left of its HP bar) and loses HP over time. The bleed stops at
      once on a posture break or a lost life.
- [ ] **Decoy:** an afterimage stays where the roll began, and the Shade attacks it, not you. A melee hit on it makes the Shade flinch.
- [ ] After the second life (the fakeout) the Shade takes the powers: it empties your loadout slots and switches the brand passives
      off. Pressing X still puts a power back in slot 1 (a debug key), so the actives work again after that. Check that the passives
      really are off.

## 3. Pistol parry against the older bosses

Each boss reports its own attack timing from its own sheet. The timing should feel as before; a timed shot now adds posture and can
break it.

- [ ] **Samurai:** a shot just before a sword swing, a Quickdraw, the Wall slash or a petal/tornado cast is timed: he flinches and
      takes posture damage. A shot much earlier only makes him flinch. Grabs can't be parried.
- [ ] **Leaf Ranger:** timed against a shot, the stab, the rain, the beam and the grasp. Against his **air arrow** (in the air), a
      timed shot means the arrow is never fired and he drops straight down.
- [ ] **Gunslinger:** a timed shot against a pistol, shotgun or sniper shot makes him start his wind-up over. Against a pistol fan,
      the rest of the fan is cancelled. Against the stun sniper, its shot is cancelled.
- [ ] **Fire Knight** (clock added 2026-12-07, `tools/powers/clocks/fire_knight.js`): timed against the slash, each combo hit,
      the eruption, the dash and the counter after his guard. Against the **Flame Wave** (super armour, a lunge can't flinch it),
      a timed shot before the slam snuffs it out and he reels. The Overheat blast is not parryable: roll away from it.

## 4. Gunslinger: the stun sniper reposition

- [ ] Fill your posture bar against him (so his stun sniper triggers): he dashes to the far side, away from you, stops there and
      fires the sniper. Check it from both sides of the arena.

## 5. Leftovers

- [ ] Debug counts: O and B change the "Brand: x / N | Mercy: y / N" line in the debug text.
- [ ] A controller still plays (if one is at hand), and the key hints swap to button icons.
- [ ] `gunslinger_door.png` is in the project resources.
- [ ] GDevelop opens the project and saves it with no complaints. After a save, `git status` should only show the files you changed
      yourself.
