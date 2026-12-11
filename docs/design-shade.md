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

## The summons (re-design agreed 2026-12-03 and 2026-12-04; was "the rotation" and "the morph")

The fight is built around the bosses the player has slain. Every dead boss gave the Shade power, and he calls them up.

- **When:** normally the Shade fights as himself (his base moveset, deflect and wraith dash, which stay on all fight). When his HP falls into a new band of the life (75-51%, 50-26%, 25-1%; the bands restart with each life) he summons a slain boss. A hit that skips a band still gives ONE summon. It happens between moves, never mid-swing. Lives 3 and 2 only: the shadow within (the last life) is left open on purpose.
- **Which:** a random boss from a shuffled bag (every boss comes up before any repeats). All six bosses count, always: Samurai, Leaf Ranger, Fire Knight, Gunslinger, Cat, Bladekeeper (the Necromancer once its branch is merged). A boss with no summon built yet is not in the bag.
- **How it looks (ghost summons):** the Shade dissolves, a translucent violet ghost of the boss (the boss's own sheet, copied from its fight scene by `ghostObjects` in `tools/bosses/shade.def.js`) appears, plays its own real attack animation, the attack's shots and hitboxes come from the Shade's script on the animation's release frame, then the ghost fades and the Shade forms again where it stood. The Shade cannot be hurt while he is gone. The first idea, a colour tint and a flash ("the morph") and attacks drawn as the Shade (small violet bolts, claw cuts, petals), was built and the user did not like it, so it was removed; only the Bladekeeper's blade garden, which the user liked, stayed.
- **Done 2026-12-04 (branch ghost-mist, tested in Node only, not played):** purple mist for the hand-over (`mist()` puffs in `tickFx`: the Shade dissolves into it, the ghost forms out of it and leaves in it) and one `GHOST_TINT` for every ghost. Asked for: (1) a smoother hand-over: the Shade disappears into a purple mist as the summon is summoned (the ghost forms out of it), and again on the way back; today he fades out with a few motes. (2) Every summon is the same purple-ish colour: every ghost uses one shared tint (today the Ranger's is `205;175;255` in `ghostVolley`), so keep it in one constant and use it for every new ghost.
- **While it happens:** a normal stun (a pistol parry, for example) does nothing to it; a deathblow or HP reaching 0 ends it and the next life starts as usual (a lost life also resets the bands).
- **Lives and the fakeout stay:** 3 lives, the phase 2 fakeout, the steal of the player's powers and the shadow within.

| Boss | State | The summon |
| --- | --- | --- |
| Leaf Ranger | built (not played) | `ghostVolley`: the ghost forms 560 px from the player on the side with room, draws and shoots 3 arrows with his own shot animation (`Ranger_2_atk`, the arrow leaves on frame 8; the next two after a short re-draw, about 0.35 s apart), each flat at body height (`Ghost_Arrow`, `GhostArrowDamage` 10, `GhostArrowSpeed` 1100; a yellow glint at his eye while he draws). Not built: his arrow rain (its damage is in his event sheet, so it needs a look first) |
| Bladekeeper | built 2026-12-04 (not played) | `ghostLeap`: her ghost starts 420 px away, leaps in an arc to hang over the player's side (0.6 s, the tell), dives at where he stands and lands in a 150 px hitbox (`GhostDiveDamage` 15) |
| (the Shade's own power) | built | `garden` (was `bladeGarden`, the Bladekeeper's special): a red glint above his head (the warning), the cut into the floor, a 0.12 s beat, then violet blades burst out of the floor outward from him, 330 px each way (`GardenDamage` 16). Not deflectable (the deflect is taken off the player while the blades are up): only a roll or a jump answers it. In the shadow within's pool of borrowed powers; not a summon |
| Samurai | built 2026-12-04 (not played) | `ghostQuickdraw`: the ghost forms 460 px away and crouches with a hand on the hilt (`Samurai_Dash_QuickDraw` frames 3-8, 0.55 s: the tell), then dashes through the player to the far side (`Samurai_Passing_Dash_Attack`) with one hitbox over the whole lane for a moment (`QuickdrawDamage` 16), turns, and does it once more. Not built: the petal cast |
| Fire Knight | built 2026-12-04 (not played) | `ghostFlame`: the ghost stands 300 px away and plays `FK_sp_atk`; on frame 12 (the ground erupts) the Shade's own `fireWave` runs out along the floor from him (`GhostFlameDamage` 12). Not built: the slash, spin and rising cut |
| Gunslinger | built 2026-12-04 (not played) | `ghostShotgun`: 380 px away, 0.4 s ready, red eyes on frames 12-13 (the tell), fires on frame 14: 5 pellets (`Ghost_Pellet`, `GhostPelletDamage` 9, speed 1100) in a 60 degree fan aimed at the player's chest, 0.45 s of flight (short range). His sheet faces left, so he is flipped when the player is on his right. Not built: the pistol |
| Cat | built 2026-12-04 (not played) | `ghostClaws`: the ghost pounces 360 px over to just in front of the player (`pounce`, an arc, 0.55 s), lands and claws three times (`atk1` to `atk3`, a hitbox on each swipe's middle frame, `GhostClawDamage` 9). Not built: the zoomies |

Open: whether the shadow within summons too; the pellet and shot damage (the balance test wants at least 8 per damage variable).

Debug keys (Shade): Numpad * the Leaf Ranger ghost volley, Numpad / a summon of a random built boss (the bag: six presses give all six). Each ghost has a key (Home Samurai, End Fire Knight, Insert Gunslinger, Delete Cat, PageUp Bladekeeper leap, PageDown the blade garden); they are ignored while a ghost summon is on (the old crash: / pressed twice cut a summon off and left the Shade hidden). Placement of every ghost (floor line, which way it faces, where its body sits: `GHOSTS` in `shade.js`) is worked out from the sheets and tested in Node only; it needs a look in the engine.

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
- **After the ending (2026-12-11):** the card offers New Game+ (a new run in the hub, active powers kept; `tools/ngplus/`) or the main menu. Continue from the menu goes to the hub with the Shade counted as beaten, where the keeper and the bench offer New Game+ too.
- **Numbers:** all first guesses (`shade.def.js`); Requiem's 35, the 5 s posture lock, the pact's 14 HP.
- **Art:** all of it is the player's own frames, recoloured. The gloom bolt's throw is his sword-arm poses with a drawn spear (`tools/fx/shade_spear.js`), and berserk, the blood pact and the drain use his raised-blade deflect frames. It has no frames of its own for a grab or a cast.

## To do

- **Re-design the Shade (2026-12-03):** agreed, see "The summons" above: at the 75-51%, 50-26% and 25-1% HP bands of a life he summons the ghost of a random slain boss, which does one attack of that boss. Leaf Ranger and the Bladekeeper garden built (not played); the other four bosses one at a time.
- **Get-hit animation reaction (built 2026-12-03, merged into `development`, played and confirmed):** a plain hit makes the Shade flinch (the `hit` animation) only when it is idle (state Neutral, between moves). A plain hit never breaks a move in progress; the dash strike (Q, `JustStaggered`) and the player's Requiem (posture break, so the stun) do. Not while invulnerable or on its knees. Code: `watch()` in `tools/bosses/shade.js`; no cooldown on the flinch yet.
- **Tweak phase 1 (2026-12-02):** with the parry, phase 1 is too easy: the player can just hit, get deflected, and repeat (guaranteed hit-and-deflect fishing). The parry chance, timing and what follows need tuning. The user will think about it; nothing changed yet.
- **Spear throw (reworked 2026-12-03, merged into `development`, not played in the engine). Later the same day: the spears leave 0.3 s apart (`SPEAR_FLY_GAP`, so each can be deflected in turn); the hub camera judges wall sides from the walls, so a dash outside the arena no longer throws it (`tools/hub/build.js`); and the player's controls stay locked through the whole phase 2 fakeout (`lockPlayer` in `shade.js` re-locks `ControlsLocked` every frame, because Combat_Shared's "Deathblow finished" event gave them back while it spoke):** the Shade stands in its idle and the spears are objects of their own (`Shade_Spear`, visual only). One spear in life 1, two in life 2, three as the shadow within (`byPhase(1, 2, 3)`); they form almost together, `SPEAR_GAP` 0.1 s apart, stacked above its head. A violet orb (the generator) draws each one tip to tail (0.3 s, then the orb fades, 0.16 s). While it forms and hangs each spear keeps turning (eased) to face the player's CHEST (row 58 of his 80-row frame, from `getY()` and his scale; `getAABBTop` is the whole frame and made the aim fly over his head), so nothing jumps at launch. Each hangs for the hold (`fast(0.4)` s, the yellow eye glint is the tell), then the bolt leaves along the way the spear faced, so the volley flies out 0.1 s apart. The look: a dark shaft with a purple-crimson edge, a slim blade head. Art: `tools/fx/shade_spear.js` (the spear), `shade_throw.js` (the Shade_Spear frames), `gloom_bolt.js` (the bolt); the `SPEAR_*` numbers in `shade.js` must match `shade_throw.js` (a test checks).
- **Blade garden animation (done 2026-12-05, not played):** one smooth motion: red warning, the swing, and the blades rise from frame 8 of the cut (`GARDEN_CUT_FRAME`) with no idle pause between. The hurt rides the blades (2026-12-05): one hitbox a side covers only the blades standing at least `GARDEN_HURT_H` (40) px tall, so it runs outward with them; his body and the floor the blades have left are safe, so a roll through them is not hit after it. Needs a look in the engine.
- **Playtest the whole fight (2026-12-02, first round done, more to come):** nothing here has run in the engine except what the user played. Go through the problems one by one, then play it again. Confirmed working 2026-12-02: the camera in `HUB_Shade`, the hub decay error, B and O in the hub, fixed roll and lunge lengths, Space to skip text. Fixed, still to confirm in play: the swing tells (the Cat's own yellow eye glint, `Shade_Glint`, stretched over each wind-up; no sliding), the phantoms' fade and deflect side, the two-hit combo, Requiem's marked area and crescent. Open to check: the glint's timing (chained swings are about 0.15 s, so it is a quick flash there), the numbers in `shade.def.js`, Requiem's reach, the life-3 drain and the ending, the music, and the arena's look (the bars sit over the floor strip).

**Wraith dash (2026-12-02):** the Shade's dash works like the player's: it vanishes, crosses at once and reappears, with the player's speed-line trail (`Player_Dash_Trail`, animation `Shade`, violet) growing along the way and fading over 0.3 s (violet speed lines). It is used to close a gap, as a dodge, for the phase 1 to 2 hop back, and to get room before Poison stab. No roll anywhere.

- **2026-12-04 feedback round 2 (unplayed):** the Cat ghost's claws show the Cat's red slash sprites (Shade_Slash); the Gunslinger's pellets are the pistol parry's tracer picture (orange, gold, white core); the Fire Knight ghost stands 130 px away (his sword is melee; the eruption hitbox is 240 px); the mist is pixel blocks (4 px grid, flat purples) thrown out in a burst as the Shade and the ghosts appear and go, fades 0.2 s; the Ranger's yellow glint is on the ghost's head (76 px up).

- **2026-12-04 feedback round 3 (unplayed):** the red warning is the Samurai's grab warning symbol (Shade_Warning, 2.5x) above whatever cannot be deflected: the blade garden and the Gunslinger ghost, whose five pellets all fly at the player and cannot be deflected (the deflect is taken off him for 0.7 s after the shot). The Cat ghost does the Cat's own "A" combo (atk1, atk2: held wind-up, strike from frame 1, a 118 px claw box, the slash at its Point2). The Ranger's volley has no glint (a normal attack). The garden plays the whole cut, then he idles while the blades come. The Shade's eyes are found inside the player's hurtbox (tools/fx/shade_look.js), so a raised blade or swoosh no longer gets them. The mist burst is radial, fewer and bigger blocks.
