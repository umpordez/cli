# Store listing — {{PROJECT_NAME}}

Everything needed to publish {{PROJECT_NAME}} on both stores: where the
listing is and how it is sent, the pricing model, the
category/compliance reasoning, the ASO strategy and what only the
consoles can do.

House style for the marketing copy: never a hyphen as a separator; use
`;` `,` `.` instead.

---

## Where the listing is, and how it goes out

The texts are files of the app, in `mobile/{{PROJECT_SLUG}}/`. Nothing
is pasted into a console.

| Store | Texts | Images | Sent by |
|---|---|---|---|
| App Store | `store.config.json` → `apple.info.<locale>` | `screenshots` in the same block: the 6.9" iPhone set, and the 13" iPad set when there is one | `eas metadata:push`, run in `mobile/{{PROJECT_SLUG}}` |
| Google Play | `fastlane/metadata/android/<locale>/*.txt` | `screenshots/store/android`, `androidtablet`, `feature-graphic`, and `assets/icon.png` | `node scripts/play-listing.mjs` |

```bash
node scripts/check-store.mjs           # limits, keywords, languages, files
./scripts/release.sh --listing         # both stores, after the preflight
node scripts/play-listing.mjs --dry    # what would go to Play
node scripts/play-listing.mjs --check  # what Play has now
```

Draft with the counts in [`store-copy.md`](./store-copy.md) if you
like; what ships is the two places above. Every starter text says
`TODO`, and `./scripts/release-preflight.sh` fails until none is left.

**Locales.** Each language of the app ({{LOCALE_LIST}}) starts with
one store locale: `pt-BR` is `pt-BR` in both stores, `en` is `en-US`,
`es` is `es-MX` on the App Store and `es-419` on Play. To reach
another country, copy the block or the folder under the new code
(`en-GB`, `es-ES`): the images of its language are found by the
language (`es-ES` uses `screenshots/store/*/es/`).

**App Store, with `eas metadata:push`** (eas-cli 28 or newer, which
is the first to send screenshots):

- Run it inside `mobile/{{PROJECT_SLUG}}`. From the project root it
  answers "Run this command inside a project directory".
- `apple.version` must be the app's version, or Apple answers "You
  must provide a value for the attribute 'versionString'".
  `./scripts/bump-version.sh` keeps it in step.
- `screenshots` lists files, relative to the app folder.
  `./scripts/shots.sh` writes the list when it finishes, and
  `node scripts/store-screenshots.mjs` does it alone: only files that
  exist are listed, since eas skips a missing one with a warning.
- "What's New" (`releaseNotes`) is not sent for an app's first
  version: the App Store has no such field until the second one.
- The age rating is answered by hand in App Store Connect. Apple asks
  there for answers the CLI does not send yet, so the config has no
  `advisory` block. With one, the push does everything else and ends
  with one error, "You must provide a value for the attribute
  'socialMedia'": expected, the rest went.
- The first push needs the app record to exist in App Store Connect.

**Google Play, with `play-listing.mjs`.** One edit with every
language: title, short and full description, the 512 px icon made
from `assets/icon.png`, phone screenshots, 7" and 10" tablet
screenshots when `./scripts/shots.sh` made them, the feature graphic,
the contact e-mail and website. It needs the service account key that
`eas.json` names (`google-play-key.json`, git-ignored) and no other
tool. A kind of image with no file here is left as Play has it. What
it says when Google refuses:

| Message | What it means |
|---|---|
| Package not found | The app is not in the Play Console yet, or its first `.aab` was never uploaded: the package only exists for the API after that upload, which is by hand |
| The caller does not have permission | The service account was not invited to the app: Play Console → Users and permissions |
| API has not been used in project… | Turn on the Google Play Android Developer API in the Google Cloud project of the service account |

Release notes are not part of the listing: they are
`fastlane/metadata/android/<locale>/changelogs/<versionCode>.txt`, and
`./scripts/release-android.sh` writes them on the release after the
upload (`node scripts/play-listing.mjs --notes <versionCode>`).

---

## Only in the consoles

No API takes these. Answer them once, and write the answer here so
the next person (or the next app) does not have to work it out again.

| Where | What | Answer for {{PROJECT_NAME}} |
|---|---|---|
| App Store Connect | Age rating questionnaire | _e.g. every item None → 4+_ |
| App Store Connect | App Privacy ("nutrition label") | |
| App Store Connect | Pricing and availability | |
| App Store Connect | Content rights: third-party content? | |
| Play Console | App category and tags | |
| Play Console | Privacy policy URL | `https://{{DOMAIN}}/privacy` |
| Play Console | Content rating (IARC questionnaire) | |
| Play Console | Data safety | |
| Play Console | Target audience and content | _18 and over keeps the Families policy away_ |
| Play Console | Ads: yes or no | |
| Play Console | Sign in details (was "App access"): does a reviewer need a login? | |
| Play Console | Advertising ID | _No, unless an ads or analytics SDK brings the `AD_ID` permission_ |
| Play Console | Government apps, Financial features, Health apps | _No / none / none for most apps_ |
| Play Console | Trader status and Terms of Service | _the company's own declaration_ |
| Play Console | Price, countries | |

Play shows these under Policy → App content (eleven declarations for
a new app), and blocks the first release until every one is answered.
What to know before starting:

- The privacy policy URL has to answer 200 first: deploy the site
  before the console (`docs/deploy.md`).
- Answer Content rating before Target audience: until the
  questionnaire is saved Play assumes a "teen" rating and says so on
  the audience screen.
- Content rating asks for a contact e-mail, a category (Game, Social
  or Communication, All Other App Types) and agreement to the IARC
  Terms of Use; the questions only appear one section at a time, as
  each is answered. "Primarily a news or educational product" is
  the question that gives an educational app its lowest rating.
- Data safety has "Export to CSV" and "Import from CSV": once
  answered for one app, export it and keep the file next to this
  document for the next one.
- Every save lands in Publishing overview; nothing reaches Google
  until it is sent for review from there, with the release.
- `eas metadata:push` cannot set Apple's age rating (it fails on
  `socialMedia`): that one error is expected, the rest of the push
  goes through.

---

## Pricing

Pick the model before you write the copy — it decides what trust signals
lead the listing.

| Model | What it unlocks | Notes |
|---|---|---|
| Free | Everything, no purchase | Lead with "free, no account, no ads". |
| Paid once | The whole app, one payment | Lowest paid bracket = impulse buy. Lead with "pay once, yours forever". |
| Freemium (IAP) | Free core + Premium unlock | Product IDs must match `src/services/iap/index.ts` exactly. |

If you use IAP, declare the product IDs here and keep them in lockstep
with the app:

```
{{PROJECT_SLUG}}_premium_monthly
{{PROJECT_SLUG}}_premium_annual
```

The app is anonymous-first: install creates a device account; a purchase
ties Premium to the user's Apple/Google account at buy time.

---

## Category

- **Apple App Store:** primary category — pick where comparable apps rank.
- **Google Play:** primary category + up to 5 tags from Google's curated
  list.

### Compliance note

Keep metadata at the **widest age rating you can**. Age gates and
sensitive-topic keywords (drugs, gambling, mature themes) push the rating
up on Apple and trip Google Play's IARC questionnaire toward Mature —
both trim country availability. If the app content is neutral, keep the
listing neutral and stay at 4+ / Everyone for the widest reach.

---

## ASO strategy

Field limits (hard caps):

| Field | Apple App Store | Google Play |
|---|---|---|
| Title | 30 | 30 |
| Subtitle | 30 | — |
| Short description | — | 80 |
| Promotional text | 170 | — |
| Keywords | 100 (commas, no spaces, single words) | — |
| Full description | 4000 (not indexed) | 4000 (indexed) |

Principles:

- **Front-load the title.** Apple weights the first word most; brand
  first, then the strongest keyword phrase (e.g. `{{PROJECT_NAME}}: <keyword>`).
- **Apple keywords never repeat** title/subtitle words (repeats add no
  ranking weight); single words, comma-separated, no spaces.
- **Play indexes the full description**; Apple does not. Weave keywords
  naturally into the Play description; keep the Apple description pure
  conversion.
- **Lead with trust**: no ads, no tracking, no account (whichever apply),
  works offline. State the price model plainly.

---

## Publishing checklist

The order of a release is in [`releases/`](./releases/README.md). For
the listing:

- ⬜ Create the App Store Connect record; accept Apple Developer terms
- ⬜ Create the Play Console app record
- ⬜ Set the price / free (both stores)
- ⬜ (If IAP) create the subscription/products with the exact IDs above
- ⬜ Write the texts of each language: `store.config.json` and
  `fastlane/metadata/android/`; `node scripts/check-store.mjs` passes
- ⬜ Screenshots: `./scripts/shots.sh` (see
  [`screenshots.md`](./screenshots.md))
- ⬜ Privacy policy URL live (`https://{{DOMAIN}}/privacy`)
- ⬜ [Only in the consoles](#only-in-the-consoles): every row answered
- ⬜ `./scripts/release.sh --listing` sends texts and images to both
  stores; `node scripts/play-listing.mjs --check` shows what Play has

Bundle IDs (must match `app.json`):

```
iOS      {{IOS_BUNDLE_ID}}
Android  {{ANDROID_PACKAGE}}
```
