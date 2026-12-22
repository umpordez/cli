# Store screenshots

## Quick start

```bash
brew install maestro            # once (or: curl -fsSL https://get.maestro.mobile.dev | bash)
./scripts/shots.sh --build      # every device this machine has, every language
open mobile/{{PROJECT_SLUG}}/screenshots/store
```

| Command | Shoots |
|---|---|
| `./scripts/shots.sh` | everything: iOS when Xcode is there, Android when the SDK is |
| `./scripts/shots.sh ios` | iPhone 6.9", and iPad 13" when `supportsTablet` |
| `./scripts/shots.sh play` | Android phone and tablet |
| `./scripts/shots.sh phone en` | one device (`phone`, `tablet`, `android`, `androidtablet`), one language |
| `./scripts/shots.sh --mock` | no simulator: drawn mockups, in a second |
| `./scripts/shots.sh --check` | nothing: lists and checks what is in `store/` |
| `./scripts/shots.sh clean` | nothing: frees the disk ([below](#disk-space)) |

Flags: `--build` builds the app again (after a code change) and shoots
everything again; `--fresh` shoots again without building; `--seed`
fills demo data first (below). In the mobile app, `npm run shots`,
`shots:ios`, `shots:play`, `shots:mock`, `shots:check` and
`shots:clean` do the same.

**Resumable.** Each language that finishes on a device is kept
(`screenshots/raw*/<locale>/.done`). A language that fails is tried
once more, then the others go on; run the same command again and it
picks up where it stopped. Maestro's log and its last screen are in
`screenshots/.logs/<device>/<locale>/`.

**Devices of its own.** The flow wipes the app's data, so the script
never uses yours. The first run creates them:

| Device | Created as | Change with |
|---|---|---|
| iPhone | simulator `{{PROJECT_SLUG}} shots iPhone` (iPhone 17 Pro Max) | `SHOTS_IPHONE="iPhone 16 Pro Max"` |
| iPad | simulator `{{PROJECT_SLUG}} shots iPad` (iPad Pro 13") | `SHOTS_IPAD=…` |
| Android phone | emulator `{{PROJECT_SLUG}}_shots_phone`, 1080×2400 | `SHOTS_AVD=<name>` |
| Android tablet | emulator `{{PROJECT_SLUG}}_shots_tablet`, 1600×2560 | `SHOTS_AVD_TABLET=<name>` |

The emulators are written from the newest Android system image
installed for your CPU; with none, the script says how to install one
(Android Studio → SDK Manager, or `sdkmanager
"system-images;android-36;google_apis_playstore;arm64-v8a"`).
`SHOTS_HEADLESS=1` runs them without a window. The app is built once
per platform (Release, no dev menu; Android signed with the debug key)
and copied to the other device.

## Disk space

A full run leaves about **15 GB** behind, so the next run is quick:

| What | Where | Size |
|---|---|---|
| iOS Release build | `mobile/{{PROJECT_SLUG}}/ios/build/shots/` | 4–8 GB |
| iPhone / iPad simulators | `~/Library/Developer/CoreSimulator/Devices/` | 3–4 GB each |
| Android emulators | `~/.android/avd/{{PROJECT_SLUG}}_shots_*.avd` | 2–3 GB each |
| Android build | `android/app/build`, `node_modules/*/android/build` | 1–3 GB |
| The screenshots | `mobile/{{PROJECT_SLUG}}/screenshots/` | under 200 MB |

The iOS build always goes to the same folder (not a new one in
Xcode's DerivedData), and is built again only with `--build`.

Once the images are uploaded, give the space back:

```bash
./scripts/shots.sh clean          # or: ./scripts/shots.sh --build --clean
```

It deletes the simulators and emulators this script created, the
shots build, the Android build outputs and the logs, and says how much
it freed; the screenshots stay. It never touches your own simulators,
emulators or Xcode's DerivedData (it tells you how big this app's is).
The next run creates and builds everything again, 15–30 minutes.

## What you get

```
screenshots/raw/<locale>/NN-name.png          iPhone captures
screenshots/raw-tablet/<locale>/              iPad captures
screenshots/raw-android[tablet]/<locale>/     Android captures
screenshots/store/<preset>/<locale>/          framed, upload these
screenshots/store/feature-graphic/            Play feature graphic
```

| Preset | Size | Where it goes |
|---|---|---|
| `iphone69` | 1320×2868 | App Store, iPhone 6.9" (**required**) |
| `iphone` | 1290×2796 | App Store, 6.9" slot (older size) |
| `iphone65` | 1242×2688 | App Store, 6.5" (only without a 6.9" set) |
| `ipad` | 2048×2732 | App Store, iPad 13" (when `supportsTablet`) |
| `android` | 1080×1920 | Play, phone (first 8; 9:16 so Play can feature it) |
| `androidtablet` | 1440×2560 | Play, 7" **and** 10" tablet slots (first 8, 9:16) |
| `feature-graphic` | 1024×500 | Play, required (`<locale>.png` per listing) |

The last step lists every file with its size and checks it against
the stores: Apple's exact sizes and 1–10 per language; Play's 320–3840
px sides, long side at most 2.3× the short one, 2–8 per language, 8
MB; no alpha anywhere (App Store Connect calls alpha "wrong
dimensions"); the same screens in every language. A ✗ there is an
upload that would bounce. The languages are the app's own
(`src/i18n/locales/`): add one and it gets screenshots too.

## How it works

1. **`scripts/shots.sh`** starts (or creates) the devices, builds and
   installs the app, calls the capture for each device, frames and
   checks.
2. **`scripts/screenshots-capture.sh <device> [locale]`**, for each
   language: switches the simulator's language (iOS) and reboots it,
   light mode, a clean status bar (9:41, full battery and signal;
   SystemUI demo mode and no animations on Android), deletes the old
   captures of that language and runs the Maestro flow. iPad captures
   lose the window grabber of the bottom-right corner.
3. **`scripts/screenshots.flow.yaml`** clears the app, gets past
   onboarding, picks the language in the app (Android emulators can't
   change theirs without root), walks the screens and saves
   `NN-name.png` through `shots/shot.flow.yaml`, which waits until no
   animation, `loading…`, `spinner…` or `toast…` testID is on screen.
   Other sub-flows in `scripts/shots/`: go to a tab, skip onboarding,
   set the language, dark theme, close a sheet.
4. **`scripts/frame-shots.mjs`** puts each one on the brand gradient
   under its caption, at every store size, and draws the feature
   graphic; **`scripts/shots/check.mjs`** checks them.

## Make them yours

- **Screens**: the flow matches `testID`s, never texts, so it works in
  every language. To shoot a new screen, give its button a `testID`,
  add a block to the flow and name the file `NN-name` (`NN` = order).
  `maestro studio` shows the ids on screen.
- **Captions**: `scripts/shots/texts.json`, by `NN` and language. A
  headline that sells the benefit, a line that answers "so what?", the
  search words people use. Mirror [`store-copy.md`](./store-copy.md).
- **Look**: brand font and colors at the top of `frame-shots.mjs`; a
  line under the name on the Play feature graphic: `"feature": {
  "tagline": "…", "taglines": { "<locale>": "…" } }` in `texts.json`
  (`tagline` goes on `feature-graphic.png`, each of `taglines` on a
  `<locale>.png` for that language's listing).
- **Redo a few**: `node scripts/frame-shots.mjs --only=01,03`,
  `--preset=iphone69`, `--locale=en`; `--selftest` frames a demo.
  Shoot one language again: `./scripts/shots.sh phone en`.

## Demo data

Empty lists sell nothing. `./scripts/shots.sh --build --seed` builds
with `EXPO_PUBLIC_SHOTS=1` and the flow opens
`{{MOBILE_SCHEME}}://shots-seed` after onboarding. Keep passing `--seed`
on later runs; a build made without it is built again by itself.
Answer the link in the app, only in such builds, with a few
believable records:

```ts
// App.tsx (or the root component)
useEffect(() => {
    if (process.env.EXPO_PUBLIC_SHOTS !== '1') {
        return;
    }
    const sub = Linking.addEventListener('url', ({ url }) => {
        if (url.endsWith('://shots-seed')) {
            seedDemoData().catch(err => {
                console.error('[shots] seed failed', err);
            });
        }
    });
    return () => sub.remove();
}, []);
```

## Before uploading

Open **every** framed image. A toast, a spinner, a keyboard, a
half-loaded list or a debug banner is easy to miss and is what people
see first. Also:

- Real content in the user's language; no lorem ipsum, no test names.
- Only what the app does; no prices or "free" claims on Play's feature
  graphic, no other platforms' devices.
- Same order and story in every language.
- After a redesign, shoot again: old screens get apps rejected.

Then they go with the listing, not by hand ([store.md](./store.md)):

- **App Store:** `./scripts/shots.sh` ends by writing the 6.9" iPhone
  set (and the 13" iPad set, when there is one) into
  `mobile/{{PROJECT_SLUG}}/store.config.json`, per locale;
  `eas metadata:push` sends them. After deleting or renaming images,
  `node scripts/store-screenshots.mjs` writes the list again: it only
  lists files that exist.
- **Google Play:** `node scripts/play-listing.mjs` sends the phone
  set, the tablet set as 7" and 10", and the feature graphic.
  `--dry` says what would go.
