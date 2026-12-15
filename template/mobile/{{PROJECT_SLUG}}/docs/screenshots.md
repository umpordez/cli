# Store screenshots

> The samples and scripts of the store kit come in pt-BR and en. For
> other languages, copy a block here and an entry in `CAPTIONS`
> (`scripts/frame-shots.mjs`), `gen-mockups.mjs` and
> `screenshots-capture.sh`.

Produce the full set — **N screens × 2 locales (pt-BR, en) × store sizes**
(iPhone, Android phone, iPad, Android tablet) — with a brand caption and no
design tool. Both routes below feed the same framer,
`scripts/frame-shots.mjs`.

> Apple accepts up to 10 screenshots; Google Play caps at 8. Produce 8 and
> they upload as-is to both.

Everything lands under `mobile/{{PROJECT_SLUG}}/screenshots/` (git-ignored):

```
screenshots/raw/<locale>/NN-*.png          phone source screens
screenshots/raw-tablet/<locale>/NN-*.png   tablet source screens
screenshots/store/<preset>/<locale>/*.png  framed, upload-ready
```

Presets → sizes: `iphone` 1290×2796 · `android` 1080×2340 · `ipad`
2048×2732 · `androidtablet` 1600×2560.

---

## Option A — Headless mockups (no simulator)

`scripts/gen-mockups.mjs` renders recreations of your screens straight to
PNGs — no simulator, runs anywhere in ~1s. Ships as a **starting point**:
edit the `DATA` block (copy shown) and the `SCREENS` list (which screens,
what layout) to match your app, then:

```bash
node scripts/gen-mockups.mjs     # → screenshots/raw + raw-tablet
node scripts/frame-shots.mjs     # → screenshots/store/**
```

Both stores allow marketing recreations of the UI. Dev deps:
`@resvg/resvg-js`, `lucide-static` (add them to the mobile app if missing).

## Option B — Real device captures (Maestro)

Pixel-true captures of the live app on a booted simulator/emulator, driven
by [Maestro](https://maestro.mobile.dev/). Tune the screen labels in
`scripts/screenshots.flow.yaml` to your nav first (it matches tab labels in
both languages).

```bash
./scripts/run-ios.sh                       # or: cd mobile/{{PROJECT_SLUG}} && npm run android
./scripts/screenshots-capture.sh phone     # → screenshots/raw
# boot an iPad / Android tablet, then:
./scripts/screenshots-capture.sh tablet    # → screenshots/raw-tablet
node scripts/frame-shots.mjs               # frame both sets
```

The flow resets the app, gets past onboarding, switches the in-app language
per locale and captures each screen. Bundle IDs:

```
iOS      {{IOS_BUNDLE_ID}}
Android  {{ANDROID_PACKAGE}}   (pass --app-id {{ANDROID_PACKAGE}} on Android)
```

---

## Captions & order

Numeric filename prefixes (`00-…`, `01-…`) drive both the order **and** the
caption lookup in `frame-shots.mjs` (the `CAPTIONS` map). Keep them
numbered. Captions should mirror [`store-copy.md`](./store-copy.md); the
first and last carry the strongest download pitch (most visitors only see
the first 2–3 frames).

Preview the framing without any raw captures:

```bash
node scripts/frame-shots.mjs --selftest
node scripts/frame-shots.mjs --preset=iphone --locale=en
```

## Store requirements

- **Apple** requires a 6.9"/6.5" iPhone set; add the iPad set when
  `supportsTablet: true` in `app.json`.
- **Google Play** takes up to 8 phone + tablet screenshots, long edge
  320–3840px.
