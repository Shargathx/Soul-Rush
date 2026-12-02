# The Shade: fight design (agreed 2026-12-02)

Nothing here is built. Context: `docs/design-brand-mercy.md` ("The Shade", phase 9).

## Trigger and cutscene

1. At 6 brands the player picks the last capstone (Reap or Soul Rush) in the hub's upgrade menu and closes it.
2. The player is frozen. Big creepy text above them: "Six souls. Now I have a body." then "Finally... I can manifest."
3. A short fade to black, then back to the hub. At 6 brands it is nearly empty; the Shade stands there.
4. Short dialogue (placeholder, may change):
   - Shade: "You carried me through every fight."
   - Shade: "Every kill gave me more of you."
   - Shade: "Now let me show you what you built."
5. The fight starts in `HUB_Shade`.

## The fight

- Fought in its own scene, `HUB_Shade`, a copy of the hub at max decay; the real hub stays untouched. It has a posture bar like every boss.
- **3 lives.** Lives 1 and 2 are the visible Shade; its attacks are borrowed from the player's equipped 3 actives (each becomes a telegraphed attack) on top of a fixed base moveset. The player's dodge slot decides how it moves (roll, Flash step crossings, Wraith dash).
- **Life 3, "the shadow within":** after life 2 it transforms, steals all the player's brand powers and continues. This is meant to be near-impossible to win.
  - The player loses every active, brand passive and dodge power at once; the Shade uses all of them.
  - The brand HP cost is given back: max HP goes to its 0-brand value and the player is healed to it. Curse stacks stay.
  - **Surprise:** the fight starts with only 2 life pips showing. The third pip appears only after the Shade consumes the powers.
- Win condition is HP only: no mercy, no kneel.
- The player fights with regular deflect, rolls and dashes; deflect is the intended answer.

### Passives

- **Uses:** Projectile return, Roll deflect.
- **Left out on purpose:** Shadow echo (loops, posture climbs too fast; may come back), Riposte, Shadow slash, Metal coat (a player safety net).

## Ending (bleak, intended)

If the player wins, the shadow congratulates them on "winning" but consumes them anyway, since most of their strength came from the shadow. A redeeming path may be added later.

## Open

- Numbers: HP per life, damage, telegraph times (first guesses, tune by play).
