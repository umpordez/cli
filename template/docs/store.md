# Store listing — {{PROJECT_NAME}}

Everything needed to publish {{PROJECT_NAME}} on both stores: the pricing
model, the category/compliance reasoning, the ASO strategy and the
publishing checklist.

> **The actual ship copy** (app name, subtitle, promotional text,
> keywords, short description and full descriptions per locale) lives in
> [`store-copy.md`](./store-copy.md). Release / "What's New" copy lives in
> [`releases/`](./releases/README.md). Paste straight from there into App Store
> Connect / Google Play Console.

House style for the marketing copy: never a hyphen as a separator; use
`;` `,` `.` instead.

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

## Publishing checklist (store console clickwork)

Neither store exposes paid pricing or metadata via API, so these are
manual:

- ⬜ Create the App Store Connect record; accept Apple Developer terms
- ⬜ Create the Play Console app record
- ⬜ Set the price / free (both stores)
- ⬜ (If IAP) create the subscription/products with the exact IDs above
- ⬜ Paste the metadata for each language from [`store-copy.md`](./store-copy.md)
- ⬜ Set the category on both stores
- ⬜ Upload icon + screenshots (see [`screenshots.md`](./screenshots.md))
- ⬜ Privacy policy URL live (e.g. `https://{{DOMAIN}}/privacidade`)
- ⬜ Data safety / privacy nutrition label filled in honestly
- ⬜ First build submitted via `./scripts/release-android.sh` (Play)
  and EAS / Xcode (App Store)

Bundle IDs (must match `app.json`):

```
iOS      {{IOS_BUNDLE_ID}}
Android  {{ANDROID_PACKAGE}}
```
