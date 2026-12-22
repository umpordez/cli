# {{PROJECT_NAME}} — Store Copy (pt-BR · en)

> The samples here come in pt-BR and en. For other languages, copy a
> block. Screenshot captions live in `scripts/shots/texts.json`, in
> every language of the app.

> **A draft sheet, not what ships.** The texts the stores get are
> files of the app: `mobile/{{PROJECT_SLUG}}/store.config.json` (App
> Store) and `mobile/{{PROJECT_SLUG}}/fastlane/metadata/android/`
> (Google Play). Write here with the limits in view, then put each
> text in its file; `node scripts/check-store.mjs` counts them, and
> [`store.md`](./store.md) says how they are sent.
>
> Pricing, category, compliance reasoning and the publishing checklist
> live in [`store.md`](./store.md); release / "What's New"
> copy lives in [`releases/`](./releases/README.md).

**Positioning.** _One or two sentences on what {{PROJECT_NAME}} is and the
promise a user feels immediately. Lead with that promise in every field
below._

**House style**: never a hyphen as a separator; use `;` `,` `.` instead.
Write each store's description separately — never reuse one verbatim, since
"App Store" reads wrong on Play and vice-versa.

> ⚠️ **Confirm before submit**: support email and privacy-policy URL are
> live (e.g. `contato@{{DOMAIN}}` and
> `https://{{DOMAIN}}/privacy`).

---

## Format reference

### App Store Connect (per locale)
| Field | Limit | Editable post-submit? |
|---|---|---|
| App Name | 30 chars | needs new binary |
| Subtitle | 30 chars | needs new binary |
| Promotional Text | 170 chars | **yes** — change anytime |
| Description | 4000 chars | needs new binary |
| Keywords | 100 chars (CSV, no spaces) | needs new binary |
| What's New | 4000 chars | per release (see releases/) |

### Google Play Console (per locale)
| Field | Limit |
|---|---|
| App name | 30 chars |
| Short description | 80 chars |
| Full description | 4000 chars |

---

# 🇧🇷 pt-BR — Português (Brasil)

**App name** (≤30)
```
{{PROJECT_NAME}}
```

**Subtitle — App Store** (≤30)
```

```

**Promotional Text — App Store** (≤170)
```

```

**Keywords — App Store** (≤100, CSV no spaces)
```

```

**Short description — Google Play** (≤80)
```

```

### Full description — App Store (iOS)
```

```

### Full description — Google Play (Android, keyword-rich)
```

```

---

# 🇺🇸 en — English

**App name** (≤30)
```
{{PROJECT_NAME}}
```

**Subtitle — App Store** (≤30)
```

```

**Promotional Text — App Store** (≤170)
```

```

**Keywords — App Store** (≤100, CSV no spaces)
```

```

**Short description — Google Play** (≤80)
```

```

### Full description — App Store (iOS)
```

```

### Full description — Google Play (Android, keyword-rich)
```

```
