# Store screenshots

## Quick start

```bash
brew install maestro            # once (or: curl -fsSL https://get.maestro.mobile.dev | bash)
./scripts/shots.sh              # iPhone (+ iPad if supportsTablet), every language, framed
open mobile/{{PROJECT_SLUG}}/screenshots/store
```

The first run builds a Release app and creates two simulators of its
own (`{{PROJECT_SLUG}} shots iPhone` / `… iPad`), so your usual one is
never wiped. Later runs reuse the installed app: pass `--build` after
changing code. `npm run shots` (in the mobile app) does the same.

No Mac or no time? `./scripts/shots.sh --mock` draws generic screens
in your colors in a second (`screenshots/mock/store`).

## What you get

```
screenshots/raw/<locale>/NN-name.png          iPhone captures
screenshots/raw-tablet/<locale>/              iPad captures
screenshots/raw-android[-tablet]/<locale>/    Android captures
screenshots/store/<preset>/<locale>/          framed, upload these
screenshots/store/feature-graphic/            Play feature graphic
```

| Preset | Size | Where it goes |
|---|---|---|
| `iphone69` | 1320×2868 | App Store, iPhone 6.9" (**required**) |
| `iphone` | 1290×2796 | App Store, 6.9" slot (older size) |
| `iphone65` | 1242×2688 | App Store, 6.5" (only without a 6.9" set) |
| `ipad` | 2048×2732 | App Store, iPad 13" (when `supportsTablet`) |
| `android` | 1080×2340 | Play, phone (first 8) |
| `androidtablet` | 1600×2560 | Play, tablet (first 8) |
| `feature-graphic` | 1024×500 | Play, required |

Apple shows up to 10 per device, Play up to 8: put the best ones
first. Every image is an opaque PNG (App Store Connect rejects alpha,
and calls it "wrong dimensions"). The languages are the app's own
(`src/i18n/locales/`): add one and it gets screenshots too.

## How it works

1. **`scripts/shots.sh`** boots the simulator, installs the app and
   calls the capture for each device.
2. **`scripts/screenshots-capture.sh <device> [locale]`**, for each
   language: switches the simulator's language, sets a clean status
   bar (9:41, full battery and signal; SystemUI demo mode on Android),
   deletes the old captures of that language and runs the Maestro flow.
   iPad captures lose the window grabber of the bottom-right corner.
3. **`scripts/screenshots.flow.yaml`** clears the app, gets past
   onboarding, picks the language in the app, walks the tabs and saves
   `NN-name.png`. Sub-flows in `scripts/shots/` (go to a tab, skip
   onboarding, set language, dark theme, close a sheet).
4. **`scripts/frame-shots.mjs`** puts each one on the brand gradient
   under its caption, at every store size.

Android: start an emulator (or set `SHOTS_AVD`), then
`./scripts/shots.sh android`; a tablet needs `SHOTS_AVD_TABLET`.
Another iOS model: `SHOTS_IPHONE="iPhone 16 Pro Max"`.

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
  "tagline": "…" }` in `texts.json`.
- **Redo a few**: `node scripts/frame-shots.mjs --only=01,03`,
  `--preset=iphone69`, `--locale=en`; `--selftest` frames a demo.

## Demo data

Empty lists sell nothing. `./scripts/shots.sh --build --seed` builds
with `EXPO_PUBLIC_SHOTS=1` and the flow opens
`{{MOBILE_SCHEME}}://shots-seed` after onboarding. Answer it in the app,
only in such builds, with a few believable records:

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
