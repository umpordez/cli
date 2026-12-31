# {{PROJECT_NAME}}: store listings

What {{PROJECT_NAME}} shows on the App Store and on Google Play: where
each text and image is, how it is sent, what only the consoles take,
and the checklist of a first release. The order of a release is in
[README.md](./README.md#release-the-app).

```
iOS      {{IOS_BUNDLE_ID}}
Android  {{ANDROID_PACKAGE}}
```

## Where the listing is, and how it goes out

The texts are files of the app, in `mobile/{{PROJECT_SLUG}}/`. Nothing
is pasted into a console.

| Store | Texts | Images | Sent by |
|---|---|---|---|
| App Store | `store.config.json` → `apple.info.<locale>` | `screenshots` in the same block: the 6.9" iPhone set, and the 13" iPad set when there is one | `eas metadata:push`, run in `mobile/{{PROJECT_SLUG}}` |
| Google Play | `fastlane/metadata/android/<locale>/*.txt` | `screenshots/store/android`, `androidtablet`, `feature-graphic`, and `assets/icon.png` | `node scripts/store/play-listing.mjs` |
| Play release notes | `fastlane/metadata/android/<locale>/changelogs/<versionCode>.txt` | | `./scripts/release/release-android.sh` |

```bash
node scripts/store/check-store.mjs   # limits, keywords, languages, files
umpordez store-listing --dry         # what would go to the stores
umpordez store-listing               # both, asks first; --ios, --android
umpordez store-listing --check       # what Play has now
umpordez store-listing --pull        # write what both have over the files
```

Every starter text says `TODO`, and `./scripts/release/release-preflight.sh`
fails until none is left.

**Locales.** Each language of the app ({{LOCALE_LIST}}) starts with
one store locale: `pt-BR` is `pt-BR` in both stores, `en` is `en-US`,
`es` is `es-MX` on the App Store and `es-419` on Play. To reach
another country, copy the block or the folder under the new code
(`en-GB`, `es-ES`): its images are found by the language.

**App Store, with `eas metadata:push`** (eas-cli 28 or newer):

- Run it inside `mobile/{{PROJECT_SLUG}}`. From the project root it
  answers "Run this command inside a project directory".
- `apple.version` must be the app's version, or Apple answers "You
  must provide a value for the attribute 'versionString'".
  `./scripts/app/bump-version.sh` keeps it in step.
- `screenshots` lists files, relative to the app folder.
  `./scripts/shots/shots.sh` writes the list when it finishes, and
  `node scripts/store/store-screenshots.mjs` does it alone.
- What's New (`releaseNotes`) is not sent for an app's first version:
  the App Store has no such field until the second one.
- The age rating is answered by hand in App Store Connect, so the
  config has no `advisory` block. With one, the push ends with "You
  must provide a value for the attribute 'socialMedia'": expected, the
  rest went.
- The first push needs the app record to exist in App Store Connect.

**Google Play, with `play-listing.mjs`.** One edit with every language:
title, short and full description, the 512 px icon, phone and tablet
screenshots, the feature graphic, the contact e-mail and website. It
needs the service account key that `eas.json` names
(`google-play-key.json`, git-ignored) and no other tool. A kind of
image with no file here is left as Play has it, and so are images that
are already the same there.

Play keeps no page per version: what is sent goes public when Google
approves it. With **Managed publishing** on (Play Console → Publishing
overview), it waits there until you publish it, with the build.

| Google says | What it means |
|---|---|
| Package not found | The app is not in the Play Console yet, or its first `.aab` was never uploaded: that upload is by hand |
| The caller does not have permission | The service account was not invited to the app: Play Console → Users and permissions |
| API has not been used in project… | Turn on the Google Play Android Developer API in the Google Cloud project of the service account |

## Limits and how to write

| Field | App Store | Google Play |
|---|---|---|
| Name / title | 30 | 30 |
| Subtitle | 30 | |
| Short description | | 80 |
| Promotional text | 170, changes without a build | |
| Keywords | 100, commas, no spaces, single words | |
| Full description | 4000, not indexed | 4000, indexed |
| What's New / release notes | 4000 | 500 per language |

- Lead with the brand, then the strongest search phrase. Apple weights
  the first word most.
- Apple keywords never repeat a word of the name or subtitle.
- Play indexes the full description, Apple does not: weave the search
  words into Play's, keep Apple's for conversion. Write each store's
  separately; "App Store" reads wrong on Play.
- Lead with trust: no ads, no tracking, no account (whichever apply),
  works offline. State the price plainly.
- Never a hyphen or a dash as a separator: use `;` `,` `.` instead.
- Keep the listing at the widest age rating the content allows:
  sensitive keywords push the rating up and trim the countries.

## Pricing

Pick the model before writing the copy: it decides what leads.

| Model | Notes |
|---|---|
| Free | Lead with "free, no account, no ads" |
| Paid once | Lead with "pay once, yours forever" |
| Free with a Premium unlock | The product ids are the same in both stores and in the app |

<!-- if fullApp iap -->

Product ids, as in `src/services/iap/store.ts`:

```
{{PROJECT_SLUG_UNDERSCORE}}_premium_monthly
{{PROJECT_SLUG_UNDERSCORE}}_premium_annual
```

<!-- end -->

## Only in the consoles

No API takes these. Answer them once and write the answer here, for
the next release.

| Where | What | Answer for {{PROJECT_NAME}} |
|---|---|---|
| App Store Connect | Age rating questionnaire | _e.g. every item None → 4+_ |
| App Store Connect | App Privacy ("nutrition label") | |
| App Store Connect | Pricing and availability | |
| App Store Connect | Content rights: third-party content? | |
| App Store Connect | Categories | |
| Play Console | App category and tags | |
| Play Console | Privacy policy URL | `https://{{DOMAIN}}/privacy` |
| Play Console | Content rating (IARC questionnaire) | |
| Play Console | Data safety | |
| Play Console | Target audience and content | _18 and over keeps the Families policy away_ |
| Play Console | Ads: yes or no | |
| Play Console | Sign in details: does a reviewer need a login? | |
| Play Console | Advertising ID | _No, unless an ads or analytics SDK brings the `AD_ID` permission_ |
| Play Console | Government apps, Financial features, Health apps | _No / none / none for most apps_ |
| Play Console | Trader status and Terms of Service | _the company's own declaration_ |
| Play Console | Price, countries | |

Play shows these under Policy → App content (eleven declarations for a
new app), and blocks the first release until every one is answered.

- The privacy policy URL has to answer 200 first.
- Answer Content rating before Target audience: until the
  questionnaire is saved Play assumes a "teen" rating.
- Content rating asks for a contact e-mail, a category and agreement
  to the IARC terms; the questions appear one section at a time.
  "Primarily a news or educational product" gives an educational app
  its lowest rating.
- Data safety has "Export to CSV": keep the file for the next app.
- Every save lands in Publishing overview; nothing reaches Google until
  it is sent for review from there, with the release.

## Screenshots

```bash
brew install maestro               # once
./scripts/shots/shots.sh --build   # every device this machine has, every language
open mobile/{{PROJECT_SLUG}}/screenshots/store
```

| Command | Shoots |
|---|---|
| `./scripts/shots/shots.sh` | everything: iOS when Xcode is there, Android when the SDK is |
| `./scripts/shots/shots.sh ios` | iPhone 6.9", and iPad 13" when `supportsTablet` |
| `./scripts/shots/shots.sh play` | Android phone and tablet |
| `./scripts/shots/shots.sh phone en` | one device (`phone`, `tablet`, `android`, `androidtablet`), one language |
| `./scripts/shots/shots.sh --mock` | no simulator: drawn mockups, in a second |
| `./scripts/shots/shots.sh --check` | nothing: lists and checks what is in `store/` |
| `./scripts/shots/shots.sh clean` | nothing: frees the disk (a full run leaves about 15 GB) |

`--build` builds the app again and shoots everything again; `--fresh`
shoots again without building; `--seed` fills demo data first. It is
resumable: a language that finished on a device is kept, and the same
command picks up where it stopped. Maestro's log and its last screen
are in `screenshots/.logs/<device>/<locale>/`.

The flow wipes the app's data, so the script uses devices of its own,
created on first use: simulators `{{PROJECT_SLUG}} shots iPhone` and
`… iPad`, emulators `{{PROJECT_SLUG}}_shots_phone` and `_tablet`. Other
models: `SHOTS_IPHONE`, `SHOTS_IPAD`, `SHOTS_AVD`, `SHOTS_AVD_TABLET`;
`SHOTS_HEADLESS=1` runs the emulators without a window.

| Preset in `screenshots/store/` | Size | Where it goes |
|---|---|---|
| `iphone69` | 1320×2868 | App Store, iPhone 6.9" (required) |
| `ipad` | 2048×2732 | App Store, iPad 13" (when `supportsTablet`) |
| `android` | 1080×1920 | Play, phone (first 8) |
| `androidtablet` | 1440×2560 | Play, 7" and 10" tablet slots (first 8) |
| `header` | 3840×1646, PNG with no alpha | App Store, optional: the top of the product page (`<locale>.png`). What matters inside 1646×661 at x 1097, y 493 |
| `search` | 3840×2560, PNG with no alpha | App Store, optional: in the search results, in place of the screenshots (`<locale>.png`). What matters inside 2168×1030 at x 836, y 765 |
| `feature-graphic` | 1024×500 | Play, required (`<locale>.png` per listing) |

The last step checks every file against the stores: Apple's exact
sizes and 1 to 10 per language; Play's 2 to 8 per language and 8 MB; no
alpha anywhere; the same screens in every language.

- Screens. The flow (`scripts/shots/screenshots.flow.yaml`) matches
  `testID`s, never texts, so it works in every language. To shoot a new
  screen, give its button a `testID`, add a block to the flow and name
  the file `NN-name`. `maestro studio` shows the ids on screen.
- Captions. `scripts/shots/texts.json`, by `NN` and language: a
  headline that sells the benefit, a line that answers "so what?".
  The Play feature graphic takes `feature.tagline` and
  `feature.taglines.<locale>` from the same file.
- Look. Brand font and colors at the top of
  `scripts/shots/frame-shots.mjs`. Redo a few:
  `node scripts/shots/frame-shots.mjs --only=01,03 --locale=en`.
- Demo data. Empty lists sell nothing. `--build --seed` builds with
  `EXPO_PUBLIC_SHOTS=1`, and the flow opens
  `{{MOBILE_SCHEME}}://shots-seed` after onboarding: answer that link in
  the root component, only when `process.env.EXPO_PUBLIC_SHOTS` is
  `'1'`, by saving a few believable records.

Before uploading, open every framed image: a toast, a spinner, a
keyboard or a half-loaded list is what people see first. Real content
in the person's language, only what the app does, the same order in
every language, and shoot again after a redesign. They go with the
listing: `./scripts/shots/shots.sh` ends by writing the App Store sets into
`store.config.json`, and `play-listing.mjs` sends Play's.

## First release

Tick from top to bottom; a box you cannot tick is a reason not to ship
yet. For a later release, the order in `README.md` is enough.

Accounts and consoles, once:

- [ ] `app.json` → `extra.eas.projectId`: `cd mobile/{{PROJECT_SLUG}}
  && eas init` writes it.
- [ ] `eas.json` → `submit.production.ios.appleId` and `ascAppId`: your
  Apple ID e-mail, and the number in App Store Connect → App
  Information → Apple ID.
- [ ] `mobile/{{PROJECT_SLUG}}/google-play-key.json`: the Play service
  account, with the Google Play Android Developer API on in its Google
  Cloud project, invited to the app in Play Console.
- [ ] Only for a CI, or to never log in to Apple: an App Store Connect
  API key (Users and Access → Integrations). Copy `.env.sample` to `.env`
  in `mobile/{{PROJECT_SLUG}}/` and fill in `EXPO_ASC_*`; the path of the
  `.p8` starts at that folder. Without it, the login of `eas` is used.
- [ ] `store.config.json` → `apple.copyright`, `apple.categories` and
  `apple.review`: who App Review calls, and the notes it reads first.
- [ ] App Store Connect: a new app with bundle `{{IOS_BUNDLE_ID}}`,
  pricing, App Privacy, the age rating, export compliance (only HTTPS,
  so `ITSAppUsesNonExemptEncryption` is `false`).
- [ ] "Sign in with Apple" is on for that App ID. <!-- if apple -->
- [ ] Review notes: a test account that works in production. <!-- if fullApp -->
- [ ] Play Console: a new app, and every row of
  [Only in the consoles](#only-in-the-consoles). A personal developer
  account created after November 2023 needs a closed test with 12
  testers for 14 days before production: plan the date around it.
- [ ] The products exist in both stores with the exact ids above, each <!-- if fullApp iap -->
  with a price, a localized name and a review screenshot. <!-- if fullApp iap -->
- [ ] `https://{{DOMAIN}}/privacy` is live, and so is a support address
  that reaches you. Both stores open them during review.

Texts and images:

- [ ] The listing in every language with no `TODO` left:
  `node scripts/store/check-store.mjs`.
- [ ] Screenshots in every language: `./scripts/shots/shots.sh --build`, then
  `--check`.
- [ ] The icon is yours: `umpordez brand` asks for a style, or for
  your logo file.
- [ ] The permission texts in `app.json` say what the app does with
  each permission, in plain words. A vague one is a rejection.

On a device, a release build, one iPhone and one Android phone, one of
them in a language other than your own:

- [ ] A fresh install opens in under two seconds, with no flash of the
  wrong theme.
- [ ] Onboarding from start to end; sign up, sign out, sign in again; <!-- if fullApp -->
  forgot password sends the e-mail and the link works. <!-- if fullApp -->
- [ ] Add, edit and delete an item; close the app and open it: the <!-- if localApp -->
  data is still there. <!-- if localApp -->
- [ ] Each tab opens, and the main action of each works. Airplane
  mode: what should work offline works, the rest says so.
- [ ] Kill the app in the middle of something: opening it again loses
  and duplicates nothing.
- [ ] Buy with a sandbox account: Premium unlocks. Reinstall and <!-- if fullApp iap -->
  restore: it unlocks again. <!-- if fullApp iap -->
- [ ] Every skin, light and dark; every language, with no missing key
  and no text cut on a small phone; the largest system font size.

Submit, in the order of `README.md`. What is different the first time:

- [ ] `./scripts/release/build-android.sh`, then upload the `.aab` by hand:
  Play Console → Testing → Internal testing. Google's API cannot create
  the first release, so `./scripts/release/release-android.sh` works from the
  second one on.
- [ ] TestFlight on your own iPhone before sending for review. Release
  manually, so the date is yours.
- [ ] Production on Play with a staged rollout (20%, then 100%):
  `umpordez release mobile --android --rollout 20`.
- [ ] `umpordez release mobile` ends by tagging the version and publishing it
  on GitHub. Push the commit first, and have `gh` logged in; if not,
  `umpordez release github` does it later.

After it is live:

- [ ] Fill `APP_STORE_ID` and `PLAY_PACKAGE` in
  `mobile/{{PROJECT_SLUG}}/src/config.ts`: "Rate the app" shows from
  the next build on.
- [ ] Put the store links on the site: `APP_STORE_ID` and <!-- if site -->
  `PLAY_STORE_ID` in its `.env`. <!-- if site -->
- [ ] Read the first reviews and crash reports after a day and after a
  week.
