# ui/site/

Public site: Express + EJS + Tailwind, rendered on the server for SEO.
Port {{SITE_PORT}}.

```
ui/site/
├── app.ts                routes, sitemap.xml, robots.txt
├── i18n/index.ts         language from the URL, what views receive
├── i18n/locales/         the texts, one file per language
├── views/partials/       header (SEO tags, menu) and footer
├── views/pages/          one file per page
├── styles/input.css      Tailwind and theme colors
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

Every view receives:

| Name | What it is |
|---|---|
| `t('hero.title')` | Text in the current language |
| `urlForLocale(locale)` | This page in that language |
| `locale`, `defaultLocale` | Language codes |
| `canonicalUrl`, `alternates`, `ogLocale`, `ogLocaleAlternates` | Already used by `header.ejs` for the SEO tags |

## Add a page

1. Create `views/pages/about.ejs`, including the header and footer like
   `home.ejs` does.
2. Put its texts in every file of `i18n/locales/`.
3. In `app.ts`, add the route and its path to `PUBLIC_PATHS`, which
   feeds the sitemap:
   ```ts
   app.get('/about', (_req, res) => res.render('pages/about'));
   ```

## Rules

- No fixed text in a template: always `t()`.
- Never write `/en` by hand, in a route or a link.
- Set `SITE_URL` in production (`https://{{DOMAIN}}`): canonical links
  and the sitemap are built from it.
