# umpordez

SaaS starter kit generator. Server, admin SPA, public site (i18n + SEO),
mobile app — all wired up, single command.

---

## Why?

We all know the drill; you want to build a SaaS, you spend two weeks
setting up auth, multi-tenancy, file uploads, admin panels, role-based
access... and then you still haven't written a single line of your
actual product.

I've built this same architecture across multiple production apps
(different domains, same bones). At some point I got tired of copying
between repos, adapting folder names, and forgetting to update that
one hardcoded port somewhere.

So I made a CLI that generates the whole thing. One command, answer
a few questions, and you get a production-ready multi-tenant SaaS
with **server + admin + site + mobile** already talking to each
other.

**No magic, no hidden abstractions.** The generated code is yours;
plain TypeScript, plain React, plain SQL, plain Expo. Read it,
change it, own it.

## What you get

```
<project>/
├── server/                   Admin API + Site API + console + DB
│                              (Express + TypeScript + PostgreSQL +
│                               Knex + Zod)
├── ui/admin/                 React SPA (Vite + shadcn/ui + Tailwind)
├── ui/site/                  Public site (Express + EJS + Tailwind +
│                              i18n with SEO best practices)
├── mobile/<slug>/            Expo + React Native + TypeScript
│                              with auth, offline SQLite, content
│                              sync, IAP, push (custom-native),
│                              Apple Health + Health Connect
├── scripts/                  All helpers in one place (mobile, deploy,
│                              version bumping, icon generation)
├── docs/                     Every doc of the project, one folder:
│                              api.md (checked by a test),
│                              architecture.md, store.md,
│                              store-copy.md, screenshots.md,
│                              releases/ (store texts + <version>.md)
├── code.md                   Code standards
├── .claude/                  Claude Code permission allowlist
└── AGENTS.md (one per app)   Guide for Claude and other coding agents
```

## Architecture (the bones)

- **Multi-tenant** — users → user_in_accounts → accounts → domain
  entities. Roles: admin / owner / manager / user.
- **Multi-API** — separate Express servers sharing one `core/`
  layer. Add more APIs by copying `apps/api/`.
- **Hybrid auth** — httpOnly JWT cookies for web, Bearer tokens for
  mobile, refresh-token rotation single-flighted to prevent false
  logouts on concurrent refresh.
- **Apple Sign-In + Google OAuth** pre-wired. Apple via JWKS verify
  (zero-dep), Google via server-side flow that keeps the
  `client_secret` out of the app bundle.
- **Free-first mobile** — anyone can use the app without sign-in.
  Auth reached via Profile or via PremiumGate's onUpgrade.
- **Offline-first SQLite** with USER vs SHARED table classes,
  cloud backup/restore via S3 (two-phase upload survives
  mid-failure).
- **Content sync** — versioned catalog + HMAC-signed presigned
  asset URLs cached for 55 min, server out of the streaming path.
- **i18n everywhere** — server errors and emails, admin, site and
  mobile. You pick the languages (pt-BR, en, es) and the default. The
  site uses URL prefixes with hreflang + canonical + sitemap.xml.
- **Docs that match the project** — they only talk about the pieces you
  picked.
- **Custom-native push** with cold-start tap dispatch (the bit
  expo-notifications can't do reliably).
- **Context DI** — fresh `Context` per request, all models
  instantiated, no singletons, no shared state.
- **Routes go through models** — never knex from a route. Path
  aliases (`#core/*`, `#shared/*`, `@/*`) over relative paths.
- **PostgreSQL with raw SQL migrations** — because ORMs lie to you
  eventually.

## Install

Needs Node 22.22+, 24.15+ or 26+ (`nvm install 26`).

```bash
npm install -g umpordez
```

## Usage

### Create a project

```bash
umpordez
```

A few steps: **what are you building → name → languages → create**. Everything
else has a default, shown in a summary; pick "Customize" there to
change only the groups you care about (ids, look, database, ports...).

| `--preset`   | You get |
|---|---|
| `local`      | **Just a mobile app.** Data in SQLite on the device, no server, no login |
| `mobile-api` | Mobile app + Express API on your local PostgreSQL |
| `web`        | API + admin webapp + public site |
| `saas`       | Everything, store launch kit included |
| _custom_     | Pick the pieces one by one (interactive only) |

Flags skip questions, and `--yes` skips all of them:

```bash
umpordez create --preset local --name "Meu App" --yes
umpordez create --preset local-web --name "Job Manager" --yes
umpordez create --preset mobile-api --name "Meu App" --db-user $USER --yes
umpordez create --preset web --name "Meu App" --languages en,es --yes
```

#### Local web app

`local-web` is for managing something on your own computer: a web UI
over your PostgreSQL, with no login, accounts or cloud. It is one npm
package with a command, so it can also run with `npx`:

```bash
umpordez create --preset local-web --name "Job Manager"
cd job-manager && npm install
npm run dev                     # creates the database, hot reload

npm run build && npm link
job-manager                     # from any folder: opens the browser
```

It starts with an example (`items`: status, due date, notes, search) and
an `AGENTS.md` with the steps to turn it into jobs, clients, books…

#### Local app

```bash
cd meu-app
./install.sh
cd mobile/meu-app && npm run ios     # or: npm run android
./scripts/db.sh "SELECT * FROM items"   # from the root: query the
                                        # simulator's database
```

The starter is small on purpose: one CRUD screen, settings (theme and
language), migrations and one service per table.

#### Full projects

The **public site** ships two landing flavors: a **SaaS landing** (CTAs
→ admin signup) and an **app-store landing** (App Store / Play buttons,
pricing, download), used when there's a mobile app but no admin webapp.

```bash
cd my-project
./install.sh           # install all node deps + seed .env files
./install.sh --native  # also expo prebuild + pod install + native
./seed.sh              # create db + run migrations + seed admin
./dev.sh               # start every service (mobile included by default)
./dev.sh --no-mobile   # skip Metro this run
```

### Grow a project

Start small and add pieces when you need them:

```bash
umpordez add server     # Express API + PostgreSQL
umpordez add admin      # React admin webapp (brings the server)
umpordez add site       # public site / landing page
umpordez add mobile     # mobile app
umpordez add store      # store listing, screenshots, release scripts
umpordez add es         # a language, in every app: pt-BR, en, es
```

Files you edited are never overwritten; the command lists the ones
where the template has a newer version. A `local` app keeps its screens
and SQLite data layer when it gains a server, plus a typed `fetchApi()`
pointed at the public Site API. It does not gain the login screens of
the full mobile starter.

### Change a detail after create

```bash
umpordez set domain spik.umpordez.com      # also moves the bundle ids
umpordez set bundle-id com.umpordez.spik
umpordez set color '#6D4AFF'               # theme, splash and icons
umpordez set languages pt-BR,en,es
umpordez set                               # every key, current value
```

It changes `.umpordez/manifest.json` and renders again like `update`:
files you never touched follow, edited ones are asked about (`--yes`
keeps them and lists them). Values derived from the one you change
follow only if you never changed them: a new domain moves the bundle
ids while they still are what the old domain gave. The slug, output
folder and database name are fixed after create.

### Update an existing project

When the umpordez template ships fixes / new files / refactors, pull
them into your project:

```bash
umpordez update <path>          # walk template + project, prompt per file
umpordez update <path> --yes    # accept all auto-updates without prompting
```

How it knows what's safe to auto-update: at scaffold time, the CLI
writes `.umpordez/manifest.json` with sha256 of every file as it was
generated. On update:

- File untouched since scaffold → auto-updates if template changed
- File user-edited → shows a diff and asks (y / N / d=full diff /
  a=accept all). A file you keep is only asked about again when the
  template changes it
- Generated assets (icons, splash, favicon) regenerate from the
  manifest's stored primary color when missing

Random secrets (JWT, content HMAC) are persisted in the manifest
so updates don't mint fresh ones and break sessions / signed URLs
already issued by the running app.

### Generate icons

The mobile preset auto-generates a branded icon set at scaffold
time from your primary color + first letter of the project name. To
re-run later (e.g. after dropping in a real logo PNG):

```bash
umpordez icons --primary '#02e027' --letter U --out ./assets
umpordez icons --from logo.png --primary '#02e027' --out ./assets
```

Outputs: `icon.png`, `adaptive-icon.png`, `splash-icon.png`,
`favicon.png`, `appstore.png`, `playstore.png`.

### Build for production

The build system is split in two on purpose: compilation is
expensive and should run locally; dependency installation needs to
happen on the target machine (native bindings, OS-specific stuff).

```bash
# Step 1: compile locally, push artifacts to builds repo
umpordez build ../app ../builds

# Step 2: on prod/staging, install production deps
umpordez build-deps ../builds
```

### Mobile release

```bash
./scripts/bump-version.sh patch       # bumps every version-holding file atomically
./scripts/release-android.sh          # EAS local build → submit to Play (internal track)
# iOS: open ios/<slug>.xcworkspace and Archive, or use eas build
```

### All commands

```
umpordez                          create a new project
umpordez create [flags]           same; flags skip questions
umpordez add <piece> [path]       grow a project (server, admin, site, mobile, store, es...)
umpordez set <key> <value> [path] change a detail (domain, name, color, bundle-id...)
umpordez build <app> <builds>     compile for production
umpordez build-deps <builds>      install prod deps on target machine
umpordez icons [--from logo.png]  generate the mobile icon set
umpordez update <path> [--yes]    pull template changes into a project
umpordez --help                   show this help
umpordez <command> --help         more about one command
umpordez --version                check version
```

## Tech stack

| Layer | Tech |
|---|---|
| Backend    | TypeScript 6, Express 5, PostgreSQL, Knex.js, Zod 4 |
| Admin UI   | React 19, Vite 8, Tailwind 4, shadcn/ui (Radix), React Router 7, TanStack Query v5 |
| Public site| Express 5 + EJS 7 + Tailwind 4 + i18next 27 (with hreflang/canonical/sitemap) |
| Mobile     | Expo SDK 58 (React Native 0.88, React 19.3), TypeScript 6, expo-sqlite, expo-iap, i18next, custom-native push |
| Auth       | httpOnly JWT cookies (web) + Bearer + refresh rotation (mobile), Apple + Google OAuth |
| Uploads    | AWS S3 with signed URLs |
| Email      | Nodemailer + HTML templates |

## Working on the CLI

[AGENTS.md](./AGENTS.md) explains how the generator works, with recipes
to change the template, add a language or a question. `npm test` before
sending a change.

## What's new in 1.12

- **Every store device in one command** — `./scripts/shots.sh` shoots
  everything the machine can: iPhone 6.9", iPad 13" (with
  `supportsTablet`), Android phone and tablet. `ios` and `play` shoot
  one store; `phone`, `tablet`, `android`, `androidtablet` one device.
  `npm run shots:ios`, `shots:play`, `shots:mock`, `shots:check`.
- **Light on disk** — the iOS build goes to one folder in the project
  (`ios/build/shots`), not a new copy in Xcode's DerivedData.
  `./scripts/shots.sh clean` (or `--clean` after a run) deletes the
  simulators, emulators and builds the script made and says how much
  it freed; the screenshots stay. A full run costs about 15 GB until
  then.
- **Emulators created for you** — `<slug>_shots_phone` and `_tablet`,
  written from the newest system image installed (no cmdline-tools
  needed), started on fixed ports; with no image, it says how to
  install one. Simulators and emulators are the project's own, never
  yours. The app is built once per platform and installed on the
  other device.
- **Resumable** — each language that finishes on a device is kept; a
  failure is tried once more and the rest goes on, so running the same
  command again picks up where it stopped. `--fresh` shoots again.
  Maestro logs in `screenshots/.logs/`.
- **Checked for the stores** — the last step lists every file and
  checks it: Apple's exact sizes, Play's sides and ratio, counts per
  language, no alpha, 8 MB, the same screens in every language.
- **Play at 9:16** — phone 1080×1920 and tablet 1440×2560 (the same
  set fills the 7" and 10" slots), so Play can feature the app; a
  feature graphic per language with `"taglines"` in `texts.json`.
- Steadier captures: shots wait for the screen to be still (no
  animation, `loading…` / `spinner…` / `toast…` testID), light mode
  forced, no system animations on Android; `--mock` draws the Android
  sets too.

## What's new in 1.11

- **One `docs/` folder** — the docs of every app live in `docs/` at the
  project root: `api.md` and `architecture.md` (server), `store.md`
  (was `store-listing.md`), `store-copy.md`, `screenshots.md` and
  `releases/README.md` (was `releases.md`), with one `<version>.md` per
  release next to it. `doc/` and `mobile/<slug>/docs/` are gone.
- **`update` follows moved files** — `umpordez update` carries each
  moved doc to its new place, also when you edited it, keeps a deleted
  one out and removes the folders left empty.

## What's new in 1.10

- **Store screenshots in one command** — `./scripts/shots.sh` (or
  `npm run shots`) builds the app, creates its own iPhone 17 Pro Max
  and iPad Pro 13" simulators, captures every language of the app
  with a clean 9:41 status bar, and frames them for App Store (6.9"
  included) and Play, feature graphic too. `--mock` without a
  simulator, `android` / `androidtablet` on emulators.
- The Maestro flow matches `testID`s (tabs, language, theme,
  onboarding), so one flow serves every language; captions in
  `scripts/shots/texts.json`, in the project's languages.
- Framed images are opaque PNGs (App Store Connect rejects alpha).

## What's new in 1.9

- **`umpordez set`** — change the domain, name, color, bundle ids,
  languages... after create, without touching the manifest by hand.
  See [Change a detail after create](#change-a-detail-after-create).
- **Mobile skins** — five palettes (the first from your color), each
  light and dark, plus light / dark / system, saved on the device and
  picked in Settings / Profile.
- **Mobile UI kit** — `components/ui` (`T`, `Card`, `Button`,
  `IconButton`, `Screen`, `Section`, `Segmented`); the starter screens
  use it.
- `umpordez <command> --help` explains that command.

## What's new in 1.8

- **`local-web` preset** — a local web app over PostgreSQL that opens
  with one command. See [Local web app](#local-web-app).

## What's new in 1.7

- **`local` preset** — a lean, device-only mobile app.
- **Languages** — pick them on create or add later; server and admin are
  translated too. Errors have a stable `code` and a translated `message`.
- **New docs** — `doc/api.md`, one `AGENTS.md` per app, only about what
  the project has. `CLAUDE.md` imports it; `doc/index.html` is gone.
- **Security fixes** — account members could change roles, any signed-in
  user could read any file of the bucket, and `content/reload` was open.
  **Update existing projects**: `umpordez update <path>`.
- **Gradual create** — a few steps, a "Customize" menu, and flags for
  non-interactive use.
- **`umpordez add`** — grow a project piece by piece.
- `create` into an existing directory no longer deletes folders that
  aren't part of the template.
- `update` no longer overwrites, on the next run, an edited file you
  chose to keep; it also covers `native/ios` and `native/android` now.
- `umpordez build` ships the server's `content/`; `misc/build-local.sh`,
  which did the same and was broken, is gone.
- Node 26 (`.nvmrc`), inquirer 16, Expo SDK 58.1 and minor bumps
  everywhere.

## What changed in 1.2

- **Non-Negotiables** section in AGENTS.md — codifies rules per layer
  (server, admin UI, site, mobile) so teams don't have to rediscover
  them.
- **Key Patterns (TL;DR)** — quick reference for adding entities,
  context DI, route handlers, and transactions.
- **i18n Coverage** table — shows which layers speak which
  languages at a glance.
- **Anonymous-first mobile** — synthetic device-account on first
  boot, never gate behind sign-in.
- **fetch-api** now supports PUT and PATCH methods plus safer
  URL parameter filtering (skips null/undefined values).

## What's new in 1.3

Ship a mobile app + its marketing site in one shot:

- **`mobile-and-site` preset** — mobile app + app-store landing page,
  no server or admin. The "indie mobile app" shape.
- **App-store landing** — App Store / Play buttons, phone mockup,
  pricing, download CTAs; branded from your primary color. The CLI
  picks SaaS vs app landing by preset (and `umpordez update` keeps
  the right flavor).
- **Splash choice** — instant show-up (default; native splash hides on
  font load) or the animated splash, chosen at scaffold time.
- **Store launch kit** (every mobile preset) — `CHANGELOG.md` +
  `docs/store-listing.md`, `store-copy.md`, `releases.md`,
  `screenshots.md`.
- **Screenshot + release automation** — `frame-shots.mjs`,
  `gen-mockups.mjs`, `screenshots-capture.sh` + Maestro flow,
  `appstore-resize.sh`, and `misc/build-local.sh`.

## What changed in 1.1

The big one. v1.0.x was server + web only. v1.1 adds:

- **Mobile preset** — full Expo + RN app with auth, offline DB,
  cloud backup, content sync, IAP, push, health.
- **CLI presets** — pick what you want generated up front.
- **`umpordez update`** — pull template changes into existing
  projects without losing your custom code.
- **`umpordez icons`** — branded icon generator.
- **i18n** — site (URL-prefixed, SEO-best-practices) and mobile
  (Profile picker with country flags).
- **Custom-native push** with cold-start tap dispatch (Swift +
  Kotlin), Apple Sign-In + Google server-side OAuth.
- **Per-app `CLAUDE.md`** files + `.claude/settings.json` with a
  permission allowlist for routine commands.
- **Tests scaffold** in `server/tests/` (KISS — node:test + tsx).
- **Production hardening** — TZ=UTC, fatal handlers,
  trust-proxy lifted from agendalize.

Existing projects pick up everything via `umpordez update <path>`.

## License

MIT; do whatever you want with it.

---

*May the speedy force be with you.* ✌️

[youtube.com/ligeiro](https://youtube.com/ligeiro)
