# The Shade: fight design (agreed 2026-12-02)

**Built 2026-12-02 on the branch `shade-fight`, not played yet:** see "What is built" at the end. Context: `docs/design-brand-mercy.md` ("The Shade", phase 9).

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
- **3 lives.** Lives 1 and 2 are the visible Shade; its attacks follow the rotation below (the old plan, borrowing the player's equipped 3 actives, is replaced) on top of a fixed base moveset. The player's dodge slot decides how it moves (roll, Flash step crossings, Wraith dash).
- **Life 3, "the shadow within":** after life 2 it transforms, steals all the player's brand powers and continues. This is meant to be near-impossible to win.
  - The player loses every active, brand passive and dodge power at once; the Shade uses all of them.
  - The brand HP cost is given back: max HP goes to its 0-brand value and the player is healed to it. Curse stacks stay.
  - **Surprise:** the fight starts with only 2 life pips showing. The third pip appears only after the Shade consumes the powers.
- Win condition is HP only: no mercy, no kneel.
- The player fights with regular deflect, rolls and dashes; deflect is the intended answer.

### Passives

- **Uses:** Projectile return (its gloom bolts can be returned). Roll deflect is out: the Shade has nothing only a roll answers.
- **Left out on purpose:** Shadow echo (loops, posture climbs too fast; may come back), Riposte, Shadow slash, Metal coat (a player safety net).

## The rotation (re-design agreed 2026-12-03, not built)

The fight is re-designed around the bosses the player has slain. Every dead boss gave the Shade power, and he shows it.

- **A morph at HP marks (changed 2026-12-03; replaces the timed cycles and the fixed order).** Normally the Shade fights as himself (his base moveset, deflect and wraith dash). When his HP falls into a new band he morphs into a randomly chosen slain boss, does 2 of that boss's moves (a first guess, tune by play: the fight should be mostly the Shade himself), then goes back to normal. Which lives the marks apply to: both visible lives (1 and 2) are agreed; life 3, the shadow within, is open. The bands are 100-76% (no morph), 75-51%, 50-26% and 25-1% of the life's HP; entering a lower band triggers one morph, and a hit that skips a band still gives one morph (for the band he lands in, the skipped one is used up). The bands restart with each life.
- **Random, but fair:** the boss is drawn from a shuffled bag so a boss does not repeat until all six have come up (a first guess; the user asked only for random).
- **Which bosses:** all of them, always (not only the ones the player killed, so the fight is the same every time): Samurai, Leaf Ranger, Fire Knight, Gunslinger, Cat, Bladekeeper. The Necromancer joins the list once its branch is merged.
- **The morph:** a quick violet flash (about 0.25 s each way, so a whole morph is only a few seconds), then the Shade takes the boss's colour tint on his own body, and again on the way back. No per-boss sheet for now (that can come later). The morph is a tell: the player learns whose moves are coming. **While morphed (decided 2026-12-03):** a normal stun (a pistol parry, for example) does nothing to the morph. A deathblow ends the life, and so does HP reaching 0: the morph ends at once, he shifts back to the Shade and the next life starts as usual.
- **Moves:** two or three signature attacks per boss, scripted in `tools/bosses/shade.js` in the Shade's own style (violet, his animations, his telegraphs), not the bosses' real event sheets. Why: the Samurai, Leaf Ranger, Fire Knight and Gunslinger are event sheets tied to their own objects, AI state and scenes and cannot be called from `HUB_Shade`; only the Cat and Bladekeeper are kit scripts. The existing borrowed moves (cinder, requiem, gloom spears, phantoms, berserk, pact) stay and are assigned to the boss they fit; the picks below are drafts.
- **Throughout the whole fight, morphed or not:** his deflect/parry and his wraith dash.
- **Lives and the fakeout stay:** 3 lives, the phase 2 fakeout, the steal of the player's powers and the shadow within. The rotation runs through all three lives.

**Proposed moves per boss (2026-12-04, to approve).** Two per morph: the first is the boss's signature (the tell that says who it is), the second a follow-up. All in the Shade's violet style, with a telegraph, deflectable unless noted. Nothing needs the boss's own objects or sheet.

| Boss | Signature | Follow-up | Skipped on purpose |
| --- | --- | --- | --- |
| Samurai | Triple quickdraw cut: three cuts in a row, 0.35 s apart | Petal cast: a fan of petals (deflectable) | The grab (the Shade has none), the Thousand Cuts (too big for a few seconds) |
| Leaf Ranger | Aimed arrow volley: 3 quick arrows | Arrow rain: arrows fall around the player | Snares, thorn wall, perch lasers (objects and a perch of their own) |
| Fire Knight | Combo with the explosion: slash, spin, rising cut, then the ground blasts in front | Flame wave: the blade slams down, a flame runs out (not melee) | Overheat and Heat (a meter of its own) |
| Gunslinger | Shotgun blast: 5 pellets in a half-circle, short range | Pistol fan: a shot, then 2 to 3 more fanned out; a deflected bullet can hurt him | Sniper and smoke, grenades (arc, fuse, heal: can be added later) |
| Cat | Claw flurry: rears up and scratches 3 times (one deflect stops all three) | Zoomies: a sprint through the player to the far wall (roll it) | Burrow (a mound object), the maul, bleed |
| Bladekeeper | Knife throw: 3 knives with a hop back between | Blade garden: blade into the floor, a pause, blades burst 200 px each way | Trap, guard, air strike |

Build notes: the Shade already has most of the pieces to reuse (spear/bolt shooting for arrows, knives and pellets; the Requiem crescent for the flame wave; his lunge and wraith dash for the Samurai cuts, the zoomies and the Cat's run-through). New: the petal fan, the arrow rain, the ground blast, the blade garden, the fanned pistol shots. The moves are from `docs/gameplay-spec.md`, `tools/bosses/README.md` and the Fire Knight's and Gunslinger's event comments; the Samurai's and Leaf Ranger's own sheets were not read, so check their move names when building.

Open: whether life 3 morphs too (left open on purpose);

**Built 2026-12-04 (branch `shade-rotation`, not played):** the morph and the HP bands (`The morph` in `tools/bosses/shade.js`: `BOSSES`, `BOSS_MOVES`, `wantMorph`, `morphTurn`). A new band is noticed between moves (the director), never mid-swing. The tints (a first guess): Samurai pink, Leaf Ranger green, Fire Knight orange, Gunslinger sand, Cat tabby, Bladekeeper steel. **Boss moves built so far (2026-12-04, not played):** the Bladekeeper's two (`knifeThrow`: 3 flat chest-height knives, a wraith hop back between, small gloom bolts that do not lock posture, `KnifeDamage` 9; `bladeGarden`: the deathblow cut into the floor, a 0.55 s pause with the floor glinting, then violet blades burst 205 px each way, `GardenDamage` 16). The Cat's two (`clawFlurry`: the blade raised with the glint, then three cuts that sweep 150 px both sides, one shared deflect stops all three, `FlurryDamage` 8; `zoomies`: a 0.7 s bow with the lane pulsing on the floor, then a sprint through the player to the far wall at `ZoomSpeed` 1150 with a violet streak, a body hitbox, `ZoomDamage` 12, roll it). The rest, all built on 2026-12-04 and not played: Samurai (`tripleCut`: three cuts and crescents; `petals`: a fan of 5 small bolts, 48 degrees, `PetalDamage` 8), Leaf Ranger (`arrowVolley`: 3 arrows aimed at the chest, 0.2 s apart; `arrowRain`: 7 spots marked on the floor, then arrows fall one after another, `RainDamage` 10), Fire Knight (`fireCombo`: two slashes then a marked non-melee blast 40 to 205 px in front, `ExplosionDamage` 14; `flameWave`: the Cinder blade's flame front), Gunslinger (`shotgun`: 5 pellets over 60 degrees, short range, `PelletDamage` 8; `pistolFan`: an aimed shot then three fanned, `PistolDamage` 8). Every shot is a small violet gloom bolt (deflectable, no posture lock); the damage variables have a floor of 8 in the balance test, so the pellets are 8 each (up to 40 if all five land: tune by play). Every boss now has both its moves; `BOSS_MOVES` still falls back to his combo for any unbuilt one. Life 3 does not morph (left open).

## Ending (bleak, intended)

If the player wins, the shadow congratulates them on "winning" but consumes them anyway, since most of their strength came from the shadow. A redeeming path may be added later.

## Open

- Numbers: HP per life, damage, telegraph times (first guesses, tune by play).

## What is built (2026-12-02, not played)

- **The call** (`tools/loadout/hubmenu.js`, `hubtree.js`, `tree.js`, put into the hub by `tools/hub/build.js`): at 6 slain the Brand tree's tier VI opens in the hub's trees screen (altar, T). F on Reap or Soul Rush takes it (`progress.capstone`; the two powers themselves are not built) and closes the menu; the player is held, "Six souls. Now I have a body." and "Finally... I can manifest." rise over his head, black, `HUB_Shade`. Until it is beaten (`progress.shadeDefeated`) the hub calls it again on every load, with the last line only.
- **The fight** (`tools/bosses/shade.def.js`, `shade.js`, `shade.scene.js`; `node tools/bosses/build.js shade`): `HUB_Shade` is the hub's decor in a 1280 px window (no gates, keeper or altar), the Shade is the player's own frames recoloured (`tools/fx/shade_look.js`). Moves: combo, lunge (only from range, 320 px or more), a wraith dash (its own, whatever the player carries, no HP cost: from time to time it closes a gap with it, and it is one of its dodges), and the borrowed ones (cinder, requiem, gloom, phantoms, berserk, pact). There is no roll move (removed 2026-12-02). **Parry (2026-12-02):** every 1 to 3 swings the player makes near it, Combat_Shared cancels the swing and it reacts: 70% (`ParryChance`) a parry (deflect pose, clash, the player's posture up by `ParryPosture`, then a counter at once: a quick combo, or one time in three a special), 30% a wraith dash back. The Sekiro idea: a player who swings again right after is hit instead. Three lives, the fight UI's Samurai fakeout (`fake` and `trueName` in `Combat_Shared`'s table), no mercy (`NoMercy`).
- **The fakeout** (`transform`): the second life ends under the ENEMY DEFEATED card (which is then corrupted, CardState 3: a mild glitch of about 0.75 s, no sound; the Samurai's is cut in half; the Shade rises when it has ended); the player is held still and reels in his Player_Hit pose while it drains him, then, when the siphon ends, a crescent shockwave runs out along the floor (it stays above the floor line) and knocks him about 420 px from it; it rises, speaks, drains the player (motes), takes the equipped powers (the globals), the passives (`scene.__powersStolen`, which `tools/brand/brand.js` checks) and gives the brands' HP cost back; the third life is "The Shadow Within" with every borrowed move.
- **The ending** (`ending`): it speaks, drains the rest, stands where the player stood, black, "YOU WON." and "The shadow walks on."; F saves `shadeDefeated` and returns to the hub.

### Open

- **No grab, no Roll deflect (decided 2026-12-02):** the Shade has no grab (the player has none), so Roll deflect is not part of it.
- **Music:** the hub's own theme, louder, as a placeholder.
- **After the ending:** the game goes back to the hub with the Shade counted as beaten. Whether the game should end there is open.
- **Numbers:** all first guesses (`shade.def.js`); Requiem's 35, the 5 s posture lock, the pact's 14 HP.
- **Art:** all of it is the player's own frames, recoloured. The gloom bolt's throw is his sword-arm poses with a drawn spear (`tools/fx/shade_spear.js`), and berserk, the blood pact and the drain use his raised-blade deflect frames. It has no frames of its own for a grab or a cast.

## To do

- **Re-design the Shade (2026-12-03):** agreed, see "The rotation" above: when his HP falls into the 75-51%, 50-26% and 25-1% bands he morphs into a random slain boss for a few moves and then returns to normal, with his deflect and wraith dash throughout. Not built; one boss per branch.
- **Get-hit animation reaction (built 2026-12-03, merged into `development`, played and confirmed):** a plain hit makes the Shade flinch (the `hit` animation) only when it is idle (state Neutral, between moves). A plain hit never breaks a move in progress; the dash strike (Q, `JustStaggered`) and the player's Requiem (posture break, so the stun) do. Not while invulnerable or on its knees. Code: `watch()` in `tools/bosses/shade.js`; no cooldown on the flinch yet.
- **Tweak phase 1 (2026-12-02):** with the parry, phase 1 is too easy: the player can just hit, get deflected, and repeat (guaranteed hit-and-deflect fishing). The parry chance, timing and what follows need tuning. The user will think about it; nothing changed yet.
- **Spear throw (reworked 2026-12-03, merged into `development`, not played in the engine). Later the same day: the spears leave 0.3 s apart (`SPEAR_FLY_GAP`, so each can be deflected in turn); the hub camera judges wall sides from the walls, so a dash outside the arena no longer throws it (`tools/hub/build.js`); and the player's controls stay locked through the whole phase 2 fakeout (`lockPlayer` in `shade.js` re-locks `ControlsLocked` every frame, because Combat_Shared's "Deathblow finished" event gave them back while it spoke):** the Shade stands in its idle and the spears are objects of their own (`Shade_Spear`, visual only). One spear in life 1, two in life 2, three as the shadow within (`byPhase(1, 2, 3)`); they form almost together, `SPEAR_GAP` 0.1 s apart, stacked above its head. A violet orb (the generator) draws each one tip to tail (0.3 s, then the orb fades, 0.16 s). While it forms and hangs each spear keeps turning (eased) to face the player's CHEST (row 58 of his 80-row frame, from `getY()` and his scale; `getAABBTop` is the whole frame and made the aim fly over his head), so nothing jumps at launch. Each hangs for the hold (`fast(0.4)` s, the yellow eye glint is the tell), then the bolt leaves along the way the spear faced, so the volley flies out 0.1 s apart. The look: a dark shaft with a purple-crimson edge, a slim blade head. Art: `tools/fx/shade_spear.js` (the spear), `shade_throw.js` (the Shade_Spear frames), `gloom_bolt.js` (the bolt); the `SPEAR_*` numbers in `shade.js` must match `shade_throw.js` (a test checks).
- **Playtest the whole fight (2026-12-02, first round done, more to come):** nothing here has run in the engine except what the user played. Go through the problems one by one, then play it again. Confirmed working 2026-12-02: the camera in `HUB_Shade`, the hub decay error, B and O in the hub, fixed roll and lunge lengths, Space to skip text. Fixed, still to confirm in play: the swing tells (the Cat's own yellow eye glint, `Shade_Glint`, stretched over each wind-up; no sliding), the phantoms' fade and deflect side, the two-hit combo, Requiem's marked area and crescent. Open to check: the glint's timing (chained swings are about 0.15 s, so it is a quick flash there), the numbers in `shade.def.js`, Requiem's reach, the life-3 drain and the ending, the music, and the arena's look (the bars sit over the floor strip).

**Wraith dash (2026-12-02):** the Shade's dash works like the player's: it vanishes, crosses at once and reappears, with the player's speed-line trail (`Player_Dash_Trail`, animation `Shade`, violet) growing along the way and fading over 0.3 s (violet speed lines). It is used to close a gap, as a dodge, for the phase 1 to 2 hop back, and to get room before Poison stab. No roll anywhere.
