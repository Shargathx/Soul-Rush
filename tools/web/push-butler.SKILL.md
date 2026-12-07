---
name: push-butler
description: Release the Soul Rush web build to itch.io - check the GDevelop HTML5 export, pack it for itch.io's 1000-file limit and push it with butler. Use when the user types /push-butler or asks to push or upload the web build to itch.
---

# Push the web build to itch.io

The user exports HTML5 from GDevelop by hand (File > Export > HTML5, to `Desktop\VALMIS\Soul Rush`). That export is the only step that picks up
project changes; this skill does the rest with `tools/web/release.js` (see its header).

1. Run the checks and the pack, without pushing:
   ```
   node tools/web/release.js
   ```
2. If it prints `STOP:`, tell the user what it found and stop:
   - **stale**: the export is older than the project, so it would ship an old build. Ask them to export again from GDevelop, then run this again.
   - **debug**: the export has `DEBUG_KEYS = true`. Ask them to set it to `false` in Combat_Shared, export, and run this again.
   - **missing**: no export in that folder.
   Pass `--allow-stale` or `--allow-debug` only when the user says so in this conversation (for a test build, say).
3. If it packed cleanly, push. The user typing /push-butler is the go-ahead for this push:
   ```
   node tools/web/release.js --push
   ```
   Use the same `--allow-...` flags as step 1, if any.
4. Report the build butler pushed and the page link it prints. If butler says it is not logged in, ask the user to run `butler login` themselves
   (it opens their browser); never handle their itch.io password or API key.
5. After the very first push to the `html5` channel only: remind them to tick "This file will be played in the browser" on that upload in the
   itch.io edit page.
