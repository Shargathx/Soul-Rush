# Soul Rush

A 2D boss-rush action game made in GDevelop 5, built around deflects and posture: break a boss's posture, then land
a deathblow. Between fights the player rests in a ruined cathedral hub, where each boss waits behind its own gate.

## Opening the project

Open `Soul Rush.json` in GDevelop 5. The game starts in the hub (`HUB_Area`).

The project is saved as separate files, so changes show up clearly in git:

| Path | What it holds |
| --- | --- |
| `Soul Rush.json` | The project: global objects (the player, bars, effects), resources, settings |
| `layouts/` | One file per scene: the hub, each boss fight, the tutorial, and arena templates in progress |
| `externalEvents/` | Event sheets shared between scenes: `Player_Movement`, `Combat_Shared`, each boss's sheet (the tutorial has its own copy of the Samurai sheet, `Tutorial_Samurai_Boss`) |
| `assets/` | Images, sounds and music the game uses |
| `assets (raw)/` | Raw downloaded packs, kept locally and not in git |
| `tools/` | Node scripts that generate assets and scene content (see below); none of them run in the game |

## Checks before pushing

```bash
node tools/test/run.js
```

This runs the project checks in about a second. It checks that files exist and are registered, and looks for event
mistakes GDevelop accepts silently (unknown instructions, undeclared variables, a known `Or` picking trap). It also
simulates key scripts to catch features that quietly broke. Details are in `tools/test/README.md`.

They also run automatically before every `git push` and stop the push if anything fails. **Turn that on once per
clone:**

```bash
git config core.hooksPath .githooks
```

`git push --no-verify` skips the check if you really need to.

The checks don't run GDevelop itself, so game feel and engine behaviour still need a playtest.

## Working on the files

- **Save and close GDevelop before editing any project file outside it.** GDevelop keeps the project in memory and
  writes it all back on save, so it overwrites outside edits.
- Generated content has a source: the hub is built by `tools/hub/build.js` from `tools/hub/hub.js` (see
  `tools/hub/README.md`), and arena backdrops come from `tools/arenas/`. Edit the source and rerun the script; hand
  edits to generated parts get lost on the next build.
- The Fire Knight fight (his object, the `Fire_Knight_Fight` scene on the Moonlit Ruins arena, and the
  `Fire_Knight_Boss` sheet) is built by `tools/fire_knight/build.js`. Rerunning it rebuilds the scene and sheet from
  scratch, so tune his numbers in its `FK_VARS` list. His mercy farewell is in `tools/mercy/mercy.js`.
- `tools/fx/` makes effects and sounds: deflect sparks and clash sounds, bow and volley sounds, the crow caws, HUD
  icons, and the attack hitbox's debug view. `gunslinger_hat.js` puts the cowboy hat on every Gunslinger frame and
  (with `gunslinger_revolver.js` and `gunslinger_shotgun.js`) swaps his pistol for a revolver and repaints his
  shotgun as a wooden pump-action, and `gunslinger_night.js` redraws the Gunslinger scene's backdrop at 256x128
  (from 128x64) with a cratered moon and moonlit cacti. Both work from clean copies in `assets (raw)` (`gunslinger-no-hat` and
  `gunslinger-night-original`), so they can be rerun. `necro_fx.js` draws the Necromancer's spell effects (sigils,
  soul pillars, the nova ring, skulls, sparks) and `necro_sounds.js` synthesizes his sounds (`assets/Sfx/necro`). `necro_skeleton.js` draws his summoned skeletons, `necro_skeleton_logic.js` is their script (one at a time in phase 1, two in phase 2, one hit kills; the numbers are the `Skel*` variables on the Necromancer) and `necro_skeleton_install.js` puts the object, art, sounds and script into the project. `necro_arena.js` draws his arena's floor, far graveyard and moon halo. `necro_debugkeys.js` puts his debug keys on the shared numpad layout, and `necro_decoy.js` teaches him the Decoy (`necro_lure.js`: his aiming reads `Player.SeenX`), and `necro_strike_install.js` teaches him Pistol parry (`necro_strike.js`: `__strikeIn` counts to the frame his spell lets go, and a timed shot staggers a spell that has not, even rain, eruption, nova and skulls). A deflected bolt already flies back at him for `BoltReturnDamage` and `BoltPosture`. `tools/necro_powers/` holds his two powers, **Raise dead** (kill: your own skeleton fights for 8 s, for 10% of max HP) and **Spirit ward** (mercy: a spirit catches the next projectile), added to the powers script through its `__extraPowers` hook; run `node tools/necro_powers/build.js` after the generator order, then the hub build.
  `gunslinger-night-original`), so they can be rerun.
- `tools/mercy/` is the mercy mechanic (hold E at a kneeling boss's last stun to spare it instead of the deathblow): `mercy.js` is the script, `build.js` puts it into Combat_Shared. Samurai (bow, petals), Gunslinger (a text exchange in binary) Bladekeeper (the two walk up and bump fists: a wind-up and lunge, a comic panel of the fist bump drawn by `tools/fx/fist_bump.js` over the two of them, her line above it, then the fade; `spared()` in `tools/bosses/bladekeeper.js`) and the Cat (the kneel and pet of its hidden ending, `spared()` in `tools/bosses/cat.js`). Debug key M spares the boss at once (see `DEBUG_KEYS.md`). See `docs/ideas.md`. `tools/fx/ranger_sprout.js` draws the Leaf Ranger's mercy arrow and `tools/fx/ranger_dissolve.js` his dissolve into leaves and `tools/fx/ranger_grab.js` his reach for the bow (`--install` registers them). `tools/fx/player_bow.js` makes the player's nod (`--install-nod` registers Player_Nod) and a backup full bow.
- `tools/bosses/` builds the Cat and Bladekeeper fights (scene, event sheet and objects are generated from the scripts and definitions there; see its README). `tools/fx/blood.js` cuts the nine blood splashes and wires the random pick into `Combat_Shared`; `tools/fx/cat_sounds.js` synthesizes the Cat's voice; `tools/hub/gates_new.js` draws their two hub gates.
- `assets/new TBA/` is a drop folder for new material. It's kept empty: files are moved into place, or into
  `assets (raw)` if unused.

## Debug keys

These are for development. There is one switch for all of them: `DEBUG_KEYS` at the top of `Combat_Shared` (the first script event). It is `true` in development; set it to `false` for the demo or a release and every debug key (the numpad, the F keys and the letter keys in [DEBUG_KEYS.md](DEBUG_KEYS.md)) stops working, with no other edits. A test checks that the switch works and that it is `true` in the repository.

| Where | Keys |
| --- | --- |
| Every boss fight | Numpad 0 idle, 1 to 9 moves, Enter page 1/2 (Samurai, Leaf Ranger), + dodge, - take a life; F3 hitboxes, F5 restart |
| Every fight, player and powers | F10 (your attack hitbox), left Alt, L, P (Desperation and perfect deflects), B, O (brands, mercies), X, C, U, Y (powers), M (mercy farewell) |
| Hub | G (open every gate), C (cycle the dodge) |

Every key, with each boss's moves, is in [DEBUG_KEYS.md](DEBUG_KEYS.md).

### Demo build checklist

- Set `DEBUG_KEYS` to `false` (above).
- The Bladekeeper and Cat gates are open (orders 5 and 6, after the Gunslinger): decide whether the demo includes them. Their numbers have not been playtested.
- Every boss gate is open now: the Fire Knight's since 2026-11-30 (his fight is in `development`), the Gunslinger's since 2026-11-12. To keep one shut for a demo, give it `state: "locked"` in `tools/hub/hub.js` and rebuild the hub.
- Music is OGG now. The hub plays `assets/Music/cathedral_full.ogg` (about 4 min) as one looping sound. The old mp3 and wav files are no longer used or in the repository.
- If the music is a free-plan Suno track, it is non-commercial only: generate the final version on a paid plan before a paid release.

## Credits and licences

- **Hub music:** made by the developer in Suno. A previous track, *Cathedral of Shadows* by mumusi_c21 (CC BY 4.0), is
  no longer used or in the repository (credit it if it comes back).
- **Cat and Necromancer fight music:** *Faded Keys* (Broken Piano, Horror Music, Royalty Free) by Vivek Abhishek: the track's own note asks for a credit, a link to the channel or the video it came from (`assets/Music/READ.txt`).
- **Arrow sounds:** from Pixabay under the Pixabay Content License (`assets/Sfx/arrows/source/LICENSE.txt`).
- **Sprites, tilesets and effects:** from the asset packs in `assets (raw)`. Check each pack's own licence before a
  release.
