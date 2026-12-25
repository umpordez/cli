---
name: site-page
description: The rules of the public site, its languages, SEO, colors and accessibility. Use before changing anything in ui/site/, such as a page, a text, a link, a style, the menu or the sitemap.
---

# Work in the site

[Site](../../../README.md#site) in the README has what a view receives
and the steps to add a page. Open only that section, and copy
`ui/site/views/pages/home.ejs`.

- No fixed text in a template: always `t()`, in every language.
- Never write `/en` by hand, in a route or a link: `hrefFor()`. A route
  is written once.
- A new page is also a path in `PUBLIC_PATHS`, which feeds the sitemap,
  and has a `title` and a `description` of its own.
- Every page keeps the skip link and `<main id="main">`, one `<h1>`,
  `aria-hidden="true"` on decorative SVGs, and menus as `<details>`.
- Every color has its `dark:` pair. Text in the primary color is
  `text-primary-deep dark:text-primary-bright`, and `text-on-primary`
  goes over `bg-primary`.
- An icon is an SVG, never an emoji.
- Animations go behind `motion-safe:`.
- It works with JavaScript off. A script only improves what is there.
- Do not invent a number, a customer or a promise about the product: a
  text that only the owner knows starts with `TODO:`.
- `SITE_URL` in production comes from the systemd unit, and what the
  unit sets wins over `.env`.

Look at the page before finishing: at 360 px and wide, light and dark,
and in each language.
