---
name: brand-and-theme
description: How icons, logos, site images and the colors of the app are made. Use before changing brand.mjs, brand/, a skin or a color.
---

# Change the brand or the mobile theme

## Change the brand

`brand.mjs` lists the files of each piece
(`mobileFiles`, `siteFiles`, `adminFiles`) and writes them; a style is
its entries in `brand/styles.mjs` (`BACKDROPS`, `ARTS`, `FLAT`,
`TEXT_ON` and the scales), a glyph an entry in `brand/marks.mjs`, a
color a line of `brandPalette()`. Letters are outlines in
`brand/fonts/*.json`, taken from OFL fonts (their licenses are next to
them), so nothing depends on the fonts of the machine: never put a
`<text>` in a drawing. These files are the one thing written outside
`renderTemplate()`; the manifest lists them under `brand` with the hash
of what was drawn, and only a file that still has that hash is drawn
again. After a change, look at the result: `tests/brand.test.mjs`
checks sizes, alpha and the Android safe zone, not taste.

## Change the mobile theme

Skins are in the app's
`src/theme/colors.ts`; the first one takes its tones from
`mobileTones()` (`template-variables.mjs`), which fits them to that
skin's surfaces. Every skin passes the app's `colors.test.ts` (WCAG
AA), and `npm test` here runs it for many project colors: change a
surface of the first skin and `mobileTones()` together. Screens are
built from `src/components/ui`; add a component there only once two
screens need it.
