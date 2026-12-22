# Scripts

Every helper script is in `scripts/`, at the project root. The mobile
app has no `scripts/` folder of its own, so every command is in one
place.

## Mobile

| Script | What it does |
|---|---|
| `prebuild.sh` | Safe `expo prebuild`: always additive (`--no-clean`), so native code you wrote stays. `--recreate` starts over. Run this before any iOS/Android build. |
<!-- if fullApp -->
| `install-native.sh` | After prebuild, copy `native/{ios,android}/*` into the generated project dirs and print the manual AppDelegate/MainActivity patches. |
<!-- end -->
| `run-ios.sh` | Build + run on iOS without opening Xcode. Auto-detects connected device; falls back to simulator. `--simulator`, `--device "Name"`, `--clean`. |
<!-- if storeKit -->
| `release.sh` | The one command of a release: runs the preflight, then prints the next step for each store with this version's numbers. `--listing` also sends texts and images to both stores (`eas metadata:push` in the app folder, `play-listing.mjs`); `--android` also runs `release-android.sh`. Sends nothing without a flag, and never a version for review. |
| `release-preflight.sh` | Read-only checks before a store build: typecheck, lint, tests, `expo install --check`, the same version in `package.json`, `app.json`, `store.config.json`, `android/` and `ios/`, a dated changelog section, the store listings (`check-store.mjs`), Play notes for the version code, the Play key file, no `TODO` left in `app.json`, `eas.json` and the listings. `--quick` skips the slow ones. Exits 1 when a check fails. |
| `check-store.mjs` | Checks the listings: `store.config.json` (App Store) and `fastlane/metadata/android/` (Play). Length limits, keywords, https URLs, a listing for every language of the app, `apple.version` equal to the app's, every listed screenshot on disk, no promo word in the Play title. `node scripts/check-store.mjs`. |
| `play-listing.mjs` | The Play listing through the API, every language in one edit: texts, 512 px icon, phone and tablet screenshots, feature graphic, contact. `--dry` says what would go, `--check` prints what Play has (texts, image counts, builds on each track), `--notes <versionCode>` writes the release notes of a build. No dependency: uses the key `eas.json` names. |
| `store-screenshots.mjs` | Writes in `store.config.json` the App Store screenshots that exist, per locale, for `eas metadata:push`. `shots.sh` runs it. |
| `build-android.sh` | EAS build on this machine. Default: the production `.aab`. `--apk` builds the preview `.apk`, `--install` puts it on the connected phone, `--profile <name>` picks another profile of `eas.json`, `--clean` wipes the Gradle build folders first. |
| `release-android.sh` | `build-android.sh` → submit to the Play internal track → release notes of the version code → delete the AAB. `--path <aab>` submits one that is already built, to retry a failed submit without building again. Reads the service account key from `server/.env` if available. Not for an app's first release: Play takes that one by hand. |
<!-- end -->
| `bump-version.sh` | Walks every file that holds the version (`package.json`, `app.json`, `store.config.json`, `android/.../build.gradle`, every `ios/**/Info.plist` including extensions, the app's `project.pbxproj`, never the Pods one) and updates them in lockstep. `patch` (default), `minor`, `major`, or explicit `<version> <build>`. |
| `db.sh` | Open the app's SQLite database from the booted iOS simulator: shell, one-off query, or `--path` for a GUI client. |
| `generate-icons.sh` | (Re)generate the icon/splash asset set. From-scratch (uses primary color + first letter) or from a source PNG. |
<!-- if storeKit -->
| `extract-play-key.js` | Pull `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON` out of `server/.env` and write it to `mobile/<slug>/google-play-key.json` for `eas submit`. Called automatically by `release-android.sh`. |
<!-- end -->


<!-- if storeKit -->
## Store screenshots

| Script | What it does |
|---|---|
| `shots.sh` | One command: start its own simulators and emulators (created on first use), build once, capture every language, frame, check, list the App Store sets in `store.config.json`. `ios`, `play`, `phone`, `tablet`, `android`, `androidtablet`, `--build`, `--fresh`, `--seed`, `--mock`, `--check`, `clean` (frees the disk). Resumable. |
| `screenshots-capture.sh` | Capture on one device for every language (device language, light mode, clean status bar), skip the finished ones, retry a failure once. |
| `screenshots.flow.yaml` | The Maestro flow, matched by `testID`; sub-flows in `shots/`. |
| `frame-shots.mjs` | Raw PNGs → captioned store sizes + Play feature graphic. `--preset=`, `--locale=`, `--only=`, `--selftest`. |
| `gen-mockups.mjs` | Draw generic screens, no simulator → `screenshots/mock/`. |
| `shots/texts.json` | Captions, Play feature graphic taglines and mockup copy, per language. |
| `shots/check.mjs` | Lists every store image and checks it against the App Store and Play rules. |
| `appstore-resize.sh` | Re-encode any iPhone PNG to the App Store JPEG sizes, no alpha. |

See [screenshots.md](./screenshots.md) for the workflow,
[store.md](./store.md) for the listing and
[releases/](./releases/README.md) for the release copy.

<!-- end -->
<!-- if server -->
## Server / web stack

These live at the project root:

| Script | What it does |
|---|---|
| `install.sh` | Install npm deps for every sub-project. Pass `--native` to also run `expo prebuild`, `pod install`, and `install-native.sh` for mobile. |
| `seed.sh` | Create the database, run migrations, seed admin user. |
| `dev.sh` | Start every service that exists (server, admin UI, site UI). Mobile Metro starts by default; pass `--no-mobile` to skip it. |

<!-- end -->
<!-- if deploy -->
## Production

Both run on the server, from a clone of this repository. The steps
around them are in [deploy.md](./deploy.md).

| Script | What it does |
|---|---|
| `setup.sh` | First setup of a server, and again whenever `misc/` changes: folders, the builds repository, the systemd units (with the server's user and path of node when they are not the project's), log rotation, the certificate behind a port 80 site, then the real nginx site. Runs `nginx -t` before and after, and puts the previous file back when it fails. |
| `deploy.sh` | Every deploy: pulls the builds, installs production dependencies when a lockfile changed, runs migrations when there is a server, restarts the units and fetches every address, from the process and through nginx. `--build <n>` goes back to a build, `--local` skips the public checks. Exits 1 when anything is not a 200. |

<!-- end -->
## Conventions

- Every script has a comment block at the top explaining what it does
  and what flags it takes. `--help` exits with that comment block as
  its output.
- Path-prefix `SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"` is the
  start of every shell script — keeps them runnable from anywhere.
- macOS-vs-Linux `sed -i` differences are handled inline; no
  bash-on-mac cross-compat issues.
