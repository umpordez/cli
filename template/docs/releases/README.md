# Store release notes

Copy-paste texts for publishing {{PROJECT_NAME}} updates to the **Apple
App Store** (App Store Connect → *What's New in This Version*) and **Google
Play** (Play Console → release → *Release notes*).

Character limits to respect:

- **Apple — Promotional Text**: max **170 chars** per language. Evergreen
  blurb above the description; updatable without a build.
- **Apple — "What's New"**: max **4000 chars** per language. Roomy; use a
  structured highlights + fixes block.
- **Google Play — release notes**: max **500 chars per language**. Paste
  the whole locale-tagged block; Play parses the `<locale>` tags. Keep each
  language tight and benefit-first.

Primary market is Brazil, so **pt-BR is the lead copy**; en mirrors it.
Source of truth for what shipped:
[`CHANGELOG.md`](../../mobile/{{PROJECT_SLUG}}/CHANGELOG.md).

House style: never a hyphen as a separator; use `;` `,` `.` instead.

Each release also gets its own file next to this one, `<version>.md`
(e.g. `1.0.0.md`): build numbers, what changed, the device checks and
the submission steps, the go/no-go for that version. This page keeps
the store texts.

---

## App Store — Promotional Text (≤170 chars / language)

Evergreen marketing blurb shown above the description. Not tied to a build
— update anytime. Order: pt-BR, en.

```

```

```

```

---

## App Store — "What's New" (≤4000 chars / language)

Per release. Lead with the biggest user-facing win. Order: pt-BR, en.

```
Novidades desta versão:

•
•

Correções e melhorias de estabilidade.
```

```
What's new in this version:

•
•

Fixes and stability improvements.
```

---

## Google Play — Release notes (≤500 chars / language)

Paste the whole block; Play parses the locale tags.

```
<pt-BR>
•
•
Correções e melhorias.
</pt-BR>
<en-US>
•
•
Fixes and improvements.
</en-US>
```
