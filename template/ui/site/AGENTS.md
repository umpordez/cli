# ui/site/

Public site: Express + EJS + Tailwind, rendered on the server for SEO.
Port {{SITE_PORT}}.

```
ui/site/
├── app.ts                routes, redirects, sitemap.xml, robots.txt
├── i18n/index.ts         language from the URL, what views receive
├── i18n/locales/         the texts, one file per language
├── views/partials/       head (SEO tags), header (menu) and footer
├── views/pages/          one file per page
├── views/icon.ejs        /favicon.svg: the color and first letter
├── styles/input.css      Tailwind, theme colors, focus and motion
└── public/               static files; css/output.css is generated
```

## Commands

```bash
npm run dev                             # server + Tailwind, watching
npx tsc --noEmit && npm run lint        # before finishing
npm run build                           # production
```

## Languages and SEO

Languages: {{LOCALE_LIST}}. The default one has no prefix (`/about`);
the others use theirs (`/en/about`). `localeMiddleware` removes the
prefix, so **a route is written once** and works in every language.

Each page has one address: `/about/`, `/EN/about` and the default
language with its prefix answer with a 301 to it.

Every view receives:

| Name | What it is |
|---|---|
| `t('hero.title')` | Text in the current language |
| `hrefFor('/about')` | Another page in the current language; takes `'/#features'` too |
| `urlForLocale(locale)` | THIS page in that language, absolute. Never the base of a link |
| `localeOptions` | The language menu: `locale`, `name`, `href`, `active` |
| `locale`, `defaultLocale` | Language codes |
| `siteUrl` | `SITE_URL`, for absolute URLs |
| `jsonLd(data)` | Safe JSON for a `<script type="application/ld+json">` |
| `canonicalUrl`, `alternates`, `ogLocale`, `ogLocaleAlternates` | Already used by `head.ejs` for the SEO tags |
| `appStoreId`, `appStoreUrl`, `playStoreUrl` | Store listings of the app; empty until set in `.env` |

A route can pass `title`, `description` and `noindex` to `res.render`;
`head.ejs` uses them in place of the site's.

## Add a page

1. Create `views/pages/about.ejs`, including the header and footer like
   `home.ejs` does.
2. Put its texts in every file of `i18n/locales/`.
3. In `app.ts`, add the route and its path to `PUBLIC_PATHS`, which
   feeds the sitemap:
   ```ts
   app.get('/about', (_req, res) => res.render('pages/about'));
   ```
4. Link to it with `hrefFor('/about')`.

## Before going live

- **Privacy and terms** (`/privacy`, `/terms`) ship with a starter
  text, not legal advice. Review `privacy` and `terms` in every file of
  `i18n/locales/` against what the product really does, then change
  `LEGAL_UPDATED_ON` in `app.ts`. `/privacy` is the address to give the
  app stores.
- **`public/img/og.png`** is what a shared link shows. It was drawn
  from the project's name and color (`umpordez set name` or `color`
  draws it again while you haven't replaced it): put a 1200×630 PNG of
  the product there. `apple-touch-icon.png` next to it is the same,
  180×180.
- **Icon**: `/favicon.svg` is drawn by `views/icon.ejs`. With a logo,
  put the files in `public/` and remove the two routes from `app.ts`.
- **Store buttons**: set `APP_STORE_ID` and `PLAY_STORE_ID` in `.env`
  when the app is live. Until then no page links to a store.

## Accessibility

Every page keeps: the skip link and `<main id="main">`, one `<h1>`,
`aria-hidden="true"` on decorative SVGs, menus as `<details>` (they
open without JavaScript). On a dark background use
`text-primary-bright`, not `text-primary`, and `text-on-primary` over
`bg-primary`: the project's color can be too dark or too light to
read. Animations go behind `motion-safe:`.

## Rules

- No fixed text in a template: always `t()`.
- Nothing is imported from another package of the project, nor from
  two folders up: lint refuses both
  ([code.md](../../code.md#structure)).
- Never write `/en` by hand, in a route or a link: `hrefFor()`.
- `SITE_URL` in production is `https://{{DOMAIN}}`: canonical links,
  the sitemap and the image of shared links are built from it. The
  systemd unit sets it, with the port (`misc/systemd/`), and what the
  unit sets wins over `.env`.
