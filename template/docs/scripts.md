# scripts/

Top-level helper scripts. Anything mobile-related is in here too — the
mobile sub-project never has its own `scripts/` folder, by design, so
you find every command in one place.

## Mobile

| Script | What it does |
|---|---|
| `prebuild.sh` | Safe `expo prebuild` (refuses `--clean` to protect committed native code). Run this before any iOS/Android build. |
<!-- if fullApp -->
| `install-native.sh` | After prebuild, copy `native/{ios,android}/*` into the generated project dirs and print the manual AppDelegate/MainActivity patches. |
<!-- end -->
| `run-ios.sh` | Build + run on iOS without opening Xcode. Auto-detects connected device; falls back to simulator. `--simulator`, `--device "Name"`, `--clean`. |
<!-- if storeKit -->
| `release-android.sh` | EAS local build → submit to Play Store internal track → delete the AAB. Reads service-account key from `server/.env` if available. |
<!-- end -->
| `bump-version.sh` | Walks every file that holds the version (`package.json`, `app.json`, `android/.../build.gradle`, every `ios/**/Info.plist` including extensions, `project.pbxproj`) and updates them in lockstep. `patch` (default), `minor`, `major`, or explicit `<version> <build>`. |
| `db.sh` | Open the app's SQLite database from the booted iOS simulator: shell, one-off query, or `--path` for a GUI client. |
| `generate-icons.sh` | (Re)generate the icon/splash asset set. From-scratch (uses primary color + first letter) or from a source PNG. |
<!-- if storeKit -->
| `extract-play-key.js` | Pull `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON` out of `server/.env` and write it to `mobile/<slug>/google-play-key.json` for `eas submit`. Called automatically by `release-android.sh`. |
<!-- end -->


<!-- if storeKit -->
## Store screenshots

| Script | What it does |
|---|---|
| `shots.sh` | One command: start its own simulators and emulators (created on first use), build once, capture every language, frame, check. `ios`, `play`, `phone`, `tablet`, `android`, `androidtablet`, `--build`, `--fresh`, `--seed`, `--mock`, `--check`, `clean` (frees the disk). Resumable. |
| `screenshots-capture.sh` | Capture on one device for every language (device language, light mode, clean status bar), skip the finished ones, retry a failure once. |
| `screenshots.flow.yaml` | The Maestro flow, matched by `testID`; sub-flows in `shots/`. |
| `frame-shots.mjs` | Raw PNGs → captioned store sizes + Play feature graphic. `--preset=`, `--locale=`, `--only=`, `--selftest`. |
| `gen-mockups.mjs` | Draw generic screens, no simulator → `screenshots/mock/`. |
| `shots/texts.json` | Captions, Play feature graphic taglines and mockup copy, per language. |
| `shots/check.mjs` | Lists every store image and checks it against the App Store and Play rules. |
| `appstore-resize.sh` | Re-encode any iPhone PNG to the App Store JPEG sizes, no alpha. |

See [`docs/screenshots.md`](../docs/screenshots.md) for the workflow,
[`docs/store.md`](../docs/store.md) for the listing and
[`docs/releases`](../docs/releases/README.md) for the release copy.

<!-- end -->
<!-- if server -->
## Server / web stack

These live at the project root (one level up from this dir):

| Script | What it does |
|---|---|
| `install.sh` | Install npm deps for every sub-project. Pass `--native` to also run `expo prebuild`, `pod install`, and `install-native.sh` for mobile. |
| `seed.sh` | Create the database, run migrations, seed admin user. |
| `dev.sh` | Start every service that exists (server, admin UI, site UI). Mobile Metro starts by default; pass `--no-mobile` to skip it. |

<!-- end -->
## Conventions

- Every script has a comment block at the top explaining what it does
  and what flags it takes. `--help` exits with that comment block as
  its output.
- Path-prefix `SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"` is the
  start of every shell script — keeps them runnable from anywhere.
- macOS-vs-Linux `sed -i` differences are handled inline; no
  bash-on-mac cross-compat issues.
