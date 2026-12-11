# Soul Rush

A 2D boss-rush action game made in GDevelop 5, built around deflects and posture: break a boss's posture, then land
a deathblow. Between fights the player rests in a ruined cathedral hub, where each boss waits behind its own gate.

## Opening the project

Open `Soul Rush.json` in GDevelop 5. The game starts at the main menu (`Main_Menu`): New Game asks how to play, then goes to the tutorial with a fresh save, Continue (shown only when there is a save) to the hub (`HUB_Area`). **Tailored** opens the hub's gates one at a time in their `order` (`tools/hub/hub.js`), so a new player is led through the bosses and their powers; **Free** lets them wake any gate in any order. The choice is saved as `mode` in the progress (`SoulRush.progress`; a save without one plays as free) and the bench's Start over keeps it.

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

This runs the project checks in about a minute. It checks that files exist and are registered, and looks for event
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
- The generated parts of `Combat_Shared` (the brand budget, perfect deflects, composure, brand passives, debug counts, powers,
  controller and mercy scripts) each have a `build.js` in their own `tools/` folder. `node tools/build_shared.js` runs them all in
  the one order that reproduces the sheet.
- `HUB_Shade` is the Shade's fight scene, separate from the hub (`HUB_Area`): it borrows the hub's decor, camera and
  lights, but drops everything to talk to or enter, and has the fight's own bars and boss. `node tools/bosses/build.js shade`
  makes it (`tools/bosses/shade.scene.js`); changes to the hub do not reach it until that is run again, and the hub itself is
  never touched.
- The Fire Knight fight (his object, the `Fire_Knight_Fight` scene on the Moonlit Ruins arena, and the
  `Fire_Knight_Boss` sheet) is built by `tools/fire_knight/build.js`. Rerunning it rebuilds the scene and sheet from
  scratch, so tune his numbers in its `FK_VARS` list. His mercy farewell is in `tools/mercy/mercy.js`.
- `tools/fx/` makes effects and sounds: deflect sparks and clash sounds, bow and volley sounds, the crow caws, HUD
  icons, and the attack hitbox's debug view. `gunslinger_hat.js` puts the cowboy hat on every Gunslinger frame and
  (with `gunslinger_revolver.js` and `gunslinger_shotgun.js`) swaps his pistol for a revolver and repaints his
  shotgun as a wooden pump-action, and `gunslinger_night.js` redraws the Gunslinger scene's backdrop at 256x128
  (from 128x64) with a cratered moon and moonlit cacti. Both work from clean copies in `assets (raw)` (`gunslinger-no-hat` and
  `gunslinger-night-original`), so they can be rerun.
- `tools/mercy/` is the mercy mechanic (hold E at a kneeling boss's last stun to spare it instead of the deathblow): `mercy.js` is the script, `build.js` puts it into Combat_Shared. Samurai (bow, petals), Gunslinger (a text exchange in binary) Bladekeeper (the two walk up and bump fists: a wind-up and lunge, a comic panel of the fist bump drawn by `tools/fx/fist_bump.js` over the two of them, her line above it, then the fade; `spared()` in `tools/bosses/bladekeeper.js`) and the Cat (the kneel and pet of its hidden ending, `spared()` in `tools/bosses/cat.js`). Debug key M spares the boss at once (see `DEBUG_KEYS.md`). See `docs/ideas.md`. `tools/fx/ranger_sprout.js` draws the Leaf Ranger's mercy arrow and `tools/fx/ranger_dissolve.js` his dissolve into leaves and `tools/fx/ranger_grab.js` his reach for the bow (`--install` registers them). `tools/fx/player_bow.js` makes the player's nod (`--install-nod` registers Player_Nod) and a backup full bow. `tools/fx/player_stunned.js` makes Player_Stunned (`--install`), the posture-break kneel (held still), from the Cat petting kneel in `tools/fx/player_pet.js`.
- `tools/menu/build.js` makes the main menu scene (`Main_Menu`) over `assets/Menu/main_menu.jpg` and makes it the first scene; the menu itself is `tools/menu/menu.runtime.js`. Edit that and rerun the build.
- `tools/tutorial/build.js` writes the tutorial's last lessons, the kill or spare choice at the Samurai's last kneel (pages, then the choice, then a page on the brand or the mercy; practice, nothing saved) two pages on powers (what they are and the altar, then energy), and a practice page before the fight that hands the player three random powers to try (R uses one, a tap of E switches; `PRACTICE_JS` in that file, `runtimeScene.__tutorialPowers` in `tools/powers/runtime.js`). Run it after `tools/budget/build.js` and `tools/mercy/build.js`.
- `tools/controller/` is controller support: `pad.js` reads any connected gamepad every frame and presses the keys the game already uses (the button layout is at its top), `prompts.js` swaps the key hints on screen for the button icons in `assets/buttons` while the controller is in use (a new key hint needs a line in its `PHRASES`), and `build.js` puts both into Combat_Shared and registers the icons. Edit them and rerun `node tools/controller/build.js`.
- `tools/bosses/` builds the Cat and Bladekeeper fights (scene, event sheet and objects are generated from the scripts and definitions there; see its README). `tools/fx/blood.js` cuts the nine blood splashes and wires the random pick into `Combat_Shared`; `tools/fx/cat_sounds.js` synthesizes the Cat's voice; `tools/hub/gates_new.js` draws their two hub gates.
- `assets/new TBA/` is a drop folder for new material. It's kept empty: files are moved into place, or into
  `assets (raw)` if unused.

## New Game+

Once the Shade is beaten (`shadeDefeated` in the progress, saved by its ending), a new run can be started three ways: on the ending card (**New Game+** or **Main menu**; Continue from the menu then goes to the hub), or from the hub by talking to the keeper or by the bench (Rest / Start over / New Game+), each asking twice. It restarts the save (no gates, no bosses, no brands) but keeps the mode, the loadout and the **active powers and dodges owned** (`progress.kept`, added to what the new run earns; passives come back as they are earned again), and counts the runs in `progress.ngPlus`. The helper is `gdjs.__soulRushNewGamePlus` (`tools/ngplus/`, built into `Combat_Shared`: `node tools/ngplus/build.js` after `tools/debugkeys/toggle.js`).

## Debug keys

These are for development. There is one switch for all of them: `DEBUG_KEYS` at the top of `Combat_Shared` (the first script event). It is `true` in development; set it to `false` for the demo or a release and every debug key (the numpad, the F keys and the letter keys in [DEBUG_KEYS.md](DEBUG_KEYS.md)) stops working, with no other edits. A test checks that the switch works and that it is `true` in the repository. While playing, the **~ key** (the one under Esc) switches every debug key and the debug text off and on again (`tools/debugkeys/toggle.js`); a build with `DEBUG_KEYS` false ignores it.

| Where | Keys |
| --- | --- |
| Every boss fight | Numpad 0 idle, 1 to 9 moves, Enter page 1/2 (Samurai, Leaf Ranger), + dodge, - take a life; F3 hitboxes, F5 or F4 restart (F4 in the browser) |
| Every fight, player and powers | F10 (your attack hitbox), left Alt, L, P (Desperation and perfect deflects), B, O (brands, mercies), X, C, U, Y (powers), M (mercy farewell) |
| Hub | G (open every gate), C (cycle the dodge) |

Every key, with each boss's moves, is in [DEBUG_KEYS.md](DEBUG_KEYS.md).

### Demo build checklist

- Set `DEBUG_KEYS` to `false` (above).
- The Bladekeeper and Cat gates are open (orders 5 and 6, after the Gunslinger): decide whether the demo includes them. Their numbers have not been playtested.
- Every boss gate is open now: the Fire Knight's since 2026-11-30 (his fight is in `development`), the Gunslinger's since 2026-11-12. To keep one shut for a demo, give it `state: "locked"` in `tools/hub/hub.js` and rebuild the hub.
- Music is OGG now. The hub plays `assets/Music/cathedral_full.ogg` (about 4 min) as one looping sound. The old mp3 and wav files are no longer used or in the repository. One exception: the Fire Knight's fight plays `assets/Music/battleThemeA.mp3` (CC0, cynicmusic.com), still an MP3 because no converter was at hand; convert it to OGG and change `MUSIC` in `tools/fire_knight/build.js`.
- If the music is a free-plan Suno track, it is non-commercial only: generate the final version on a paid plan before a paid release.

## Web build for itch.io

itch.io's browser player takes at most 1000 files in a zip, and the HTML5 export has over 4000 (every animation frame
is its own PNG). `tools/web/pack.js` fixes that after the export, without changing the project:

1. In GDevelop, export as HTML5 to a folder.
2. `node tools/web/pack.js "<export folder>" "<out folder>"`. It copies the export, but puts every image and sound
   into a few `pack/assets_N.bin` files and adds `soulrush-pack.js`, which downloads them when the page opens and
   points GDevelop's resource loader at them. Objects, animations and hitboxes are untouched.
3. It also writes `<out folder>.zip` with forward-slash paths (zips from Windows PowerShell's Compress-Archive use
   backslashes, which itch.io can't find). Upload that zip to itch.io as an HTML game.

The packed build needs a web server (itch.io, or a local one); opening its `index.html` from disk won't load the packs.

**Releasing in one go:** after exporting from GDevelop, `node tools/web/release.js` checks the export, packs it and shows what it would
push; `node tools/web/release.js --push` pushes it with [butler](https://itchio.itch.io/butler) to `shargathx/soul-rush:html5` (run
`butler login` once first). It stops if the export is older than the project (a forgotten re-export) or still has `DEBUG_KEYS` on.

## Credits and licences

- **Hub music:** made by the developer in Suno. A previous track, *Cathedral of Shadows* by mumusi_c21 (CC BY 4.0), is
  no longer used or in the repository (credit it if it comes back).
- **Cat and Necromancer fight music:** *Faded Keys* (Broken Piano, Horror Music, Royalty Free) by Vivek Abhishek: the track's own note asks for a credit, a link to the channel or the video it came from (`assets/Music/READ.txt`).
- **Fire Knight fight music:** *Battle Theme A* by cynicmusic.com / pixelsphere.org, from OpenGameArt, CC0 (the author asks for the credit "cynicmusic.com pixelsphere.org").
- **Fire Knight fire sounds** (`assets/Sfx/fire_knight`): synthesized by `tools/fire_knight/sounds.js`, so no licence applies.
- **Arrow sounds:** from Pixabay under the Pixabay Content License (`assets/Sfx/arrows/source/LICENSE.txt`).
- **Sprites, tilesets and effects:** from the asset packs in `assets (raw)`. Check each pack's own licence before a
  release.
