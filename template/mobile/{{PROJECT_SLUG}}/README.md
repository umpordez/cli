# {{PROJECT_NAME}} (mobile)

Expo + React Native + TypeScript: onboarding, login, offline SQLite,
cloud backup, content from the server, notifications and health data.

```bash
npm install
npm run ios        # first time: builds the app (needs Xcode)
npm run android    # same, needs Android Studio
npm run start      # afterwards this is enough
```

It is a development build, not an Expo Go app. On a connected iPhone:
`./scripts/run-ios.sh`, from the project root.

Structure, navigation and how to add things: [AGENTS.md](./AGENTS.md).

## Login

Email and password work out of the box. The rest needs setup in
`server/.env`.
<!-- if apple -->

**Apple** (iOS): `APPLE_BUNDLE_ID={{IOS_BUNDLE_ID}}`, and the "Sign in
with Apple" capability in Xcode and in the Apple Developer portal.
<!-- end -->
<!-- if google -->

**Google**: create a *Web* OAuth client in the Google Cloud console and
add the redirect address to it, local and production:

```
GOOGLE_WEB_CLIENT_ID=…
GOOGLE_WEB_CLIENT_SECRET=…
GOOGLE_REDIRECT_URI=http://localhost:{{API_PORT}}/api/auth/google/callback
MOBILE_SCHEME={{MOBILE_SCHEME}}
```

The app opens the browser, the server talks to Google and returns
through `{{MOBILE_SCHEME}}://auth`. The secret never enters the app.
<!-- end -->
<!-- if iap -->

## Purchases

1. Create the products in both stores with the ids in
   `src/services/iap`.
2. Implement `server/core/iap-verify.ts`. The shipped one approves
   everything and refuses to run in production.
3. Wrap what is paid in `<PremiumGate>`.

To test without a store: `POST /api/iap/simulate`.
<!-- end -->

## Look

People pick a skin and light / dark / system in the app's settings.
The skins are in `src/theme/colors.ts`; the first one comes from the
project color, which `umpordez set color <hex>` changes everywhere
(also `app.json`: splash and Android icon). For the icons, from the project root:

```bash
./scripts/generate-icons.sh              # from the project color
./scripts/generate-icons.sh logo.png     # from a 1024×1024 image
```

`SPLASH_ANIMATED` in `src/config.ts` turns the animated opening on.

## Native code

Notifications use our own Swift and Kotlin. After the first
`npm run prebuild`, run `./scripts/install-native.sh` and follow what it
prints. Details and signing: [native/README.md](./native/README.md).

## Release

From the project root, `./scripts/bump-version.sh patch` updates the
version everywhere. Then:

- **iOS:** archive in Xcode, or `eas build --platform ios`.
<!-- if storeKit -->
- **Android:** `./scripts/release-android.sh` builds and sends to the
  Play Store internal track.
- Listing: [docs/store.md](../../docs/store.md); screenshots:
  [docs/screenshots.md](../../docs/screenshots.md); release notes:
  [docs/releases](../../docs/releases/README.md).
<!-- end -->
<!-- if !storeKit -->
- **Android:** `eas build --platform android`. `umpordez add store`
  brings release scripts and store listing docs.
<!-- end -->
