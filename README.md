# umpordez

Project generator. A mobile app, a SaaS (server, admin SPA, public
site), or a tool for your own machine — wired up, documented and
tested, single command.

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
├── scripts/                  All helpers in one place (mobile, version
│                              bumping, icon generation; setup.sh and
│                              deploy.sh for the production server)
├── misc/                     nginx (before and after the certificate),
│                              systemd units and log rotation, for
│                              every project with something to serve
├── .claude/                  Claude Code permission allowlist
├── README.md                 The documentation, one file: run it, how
│                              each app is built, the API (checked by
│                              a test), scripts, production, releases
├── CHANGELOG.md              What shipped
├── ROADMAP.md                Who it is for, what comes next
├── STORE.md                  Store listings, screenshots, the first
│                              release (only with the store kit)
└── AGENTS.md, CLAUDE.md      Rules for coding agents and people
```

Those are all the markdown files a project has, and no file of it has
a comment: every generated `eslint.config` refuses one
(`local/no-comments`), and `AGENTS.md` says both rules. What a line
cannot say goes in a name or in the commit body.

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

A few steps: **what are you building → name → languages → create**.
Everything else has a default, shown in a summary; pick "Customize"
there to change only the groups you care about (ids, look, database,
ports...).

| `--preset`   | You get |
|---|---|
| `local`      | **Just a mobile app.** Data in SQLite on the device, no server, no login |
| `local-web`  | A tool for your own machine: command + API + UI over the local PostgreSQL, one npm package. `--worker` adds a background process, `--mcp` an MCP server for your AI app |
| `mobile-api` | Mobile app + Express API on your local PostgreSQL |
| `web`        | API + admin webapp + public site |
| `saas`       | Everything, store launch kit included |
| `mcp`        | **An MCP server.** Tools for AI apps over stdio and HTTP, one folder per tool. `--mcp` puts it next to any other preset |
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

The command has `setup`, `status`, `doctor` and `--json`, checks the
Node version before loading, and offers to install PostgreSQL when it
finds none. For work that runs on its own (fetching, syncing, cleaning
up), add a second process:

```bash
umpordez create --preset local-web --worker --name "Job Manager"
umpordez add worker             # or later, in the project
```

The command starts it, replaces it after an upgrade or a crash, and a
database lock keeps it single.

To work on the data from the AI app you already use (Claude, ChatGPT,
Cursor, Gemini CLI…), add an [MCP](https://modelcontextprotocol.io)
server:

```bash
umpordez create --preset local-web --mcp --name "Job Manager"
umpordez add mcp                # or later, in the project
job-manager mcp --help          # what to paste in the AI app
```

`job-manager mcp` speaks MCP over stdio, and `--http` on 127.0.0.1 for
the apps that connect to an address. It starts with three tools over
`items` (find, add, change; none deletes), one prompt, a "Your AI app"
page with the config to copy, and one new dependency: the official MCP
SDK. A new tool is one entry in `server/tools.ts`. The two pieces
are independent: a project can have the worker, MCP, both or neither.

#### MCP server

```bash
umpordez create --preset mcp --name "Weather"     # the server is the product
umpordez create --preset web --mcp --name "Shop"  # next to another preset
umpordez add mcp                                  # or later, in the project
cd weather && ./install.sh && ./dev.sh            # http://127.0.0.1:5860/mcp
```

The project gets `mcp/`, a package on the official SDK
(`@modelcontextprotocol/sdk`). Its command (`weather-mcp`) speaks MCP
over stdio and, with `--http`, Streamable HTTP; one registry feeds
both.

- **A tool is a folder** (`src/tools/<name>/tool.ts` and its test) and
  one line in `src/registry.ts`. Three examples come with it: a pure
  tool, one that reads through a service and one that fails with an
  error a model can act on, next to a resource and a prompt.
- **Inputs and outputs are zod schemas.** Results go out as text and
  `structuredContent`, what is read from outside is marked untrusted,
  and nothing deletes or returns a secret.
- **HTTP is closed until configured:** 127.0.0.1, `Host` and `Origin`
  checked, a body limit, no CORS unless listed, `/health`. To serve
  more than this computer it needs one of two ways in, both off until
  set: a bearer token, or OAuth as a resource server (JWT access
  tokens of your authorization server, checked against its JWKS, with
  the protected-resource metadata and the 401 that points at it).
- **It ships.** The package is ready for `npm publish`, and the deploy
  kit hosts it: `mcp.<domain>` in nginx, a hardened systemd unit, a
  token written by `setup.sh`, `umpordez build` and `deploy.sh`.
- **Next to a server** the package also gets a client of its public
  API and a first tool over it.

The generated README has the config to paste in Claude Desktop, Claude
Code or Cursor, and `--mcp-port` picks the port. The local web app
runs the same three runtime files.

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
umpordez add store      # store listings as files, screenshots, release scripts
umpordez add worker     # local-web: a background process
umpordez add mcp        # an MCP server for AI apps (in local-web: over its data)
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
umpordez set color '#6D4AFF'               # theme, splash, icons and logo
umpordez set brand wordmark                # monogram, tile, wordmark or serif
umpordez set languages pt-BR,en,es
umpordez set server-user deploy            # the systemd units, logrotate, setup.sh
umpordez set site-port 9020                # the unit, nginx and .env.sample together
umpordez set                               # every key, current value
```

It changes `.umpordez/manifest.json` and renders again like `update`:
files you never touched follow, edited ones are asked about (`--yes`
keeps them and lists them). Values derived from the one you change
follow only if you never changed them: a new domain moves the bundle
ids while they still are what the old domain gave. The slug, output
folder and database name are fixed after create.

### Update an existing project

When the template gets fixes or new files, pull them into your
project:

```bash
umpordez update <path>          # asks about each file you edited
umpordez update <path> --yes    # takes every safe update without asking
```

It knows what is safe because `.umpordez/manifest.json` holds the
sha256 of every file as it was generated:

- A file nobody touched follows the template.
- A file you edited shows a diff and asks (y / N / d=full diff /
  a=accept all). One you keep is only asked about again when the
  template changes it.
- A file the template no longer ships is removed when untouched, with
  a line that says so; an edited one stays and is listed at the end.
- `CHANGELOG.md`, `ROADMAP.md` and `STORE.md` are the project's: an
  older project's `docs/store.md`, `docs/product.md` and the app's
  `CHANGELOG.md` move there, and once written in they are never
  overwritten or asked about.
- An icon, logo or site image that is missing is drawn again. The
  ones that are there are left alone: `umpordez brand` is what redraws.

The manifest holds no secret, password or absolute path: it is meant
to be committed. `server/.env.sample` has `change-me` where a secret
goes; `./install.sh` writes a random `JWT_TOKEN_SECRET` into
`server/.env`, and `./seed.sh` prints the admin password it made (or
takes `ADMIN_PASSWORD`). An older manifest loses those fields on the
next `update`, `add` or `set`.

### Icons and logo

A new project comes with its brand drawn: the app icon for iOS and the
stores, the Android adaptive icon in three layers, notification icon,
splash, Play feature graphic, the site's favicon, logo, social image
and manifest icons, and the admin's mark. It is made from the name and
the color, with letter outlines that ship with the CLI, so there is no
font to install and the result is the same on every machine.

```bash
umpordez brand --style tile        # monogram (default), tile, wordmark, serif
umpordez brand --mark spark        # a glyph, or up to 3 letters in place of the initials
umpordez brand                     # draw again, after saving brand/logo.svg
umpordez brand --all               # also over the files you replaced by hand
```

`--brand` and `--mark` are flags of `create` too. With your own logo in
`brand/logo.svg` (or `.png`), every file is made from it. Files you
replaced by hand are kept and listed. An older project keeps
all its icons until you run `umpordez brand --all`.

### Build and deploy

Compilation is expensive and runs on your machine; the server only
pulls the result, installs production dependencies (native bindings
are built there) and restarts. Every project with something to serve
(a site, an API, the admin webapp) gets the kit for it:

```bash
# Your machine: compile, number the build, commit, tag, push
umpordez build . ../builds

# The server, once: folders, systemd units, log rotation, certificate, nginx
./scripts/setup.sh

# The server, every time: pull, install when a lockfile changed,
# migrate, restart, check each address on the port and through nginx
./scripts/deploy.sh
./scripts/deploy.sh --build 12     # go back to build 12
```

| In the project | What it is |
|---|---|
| `misc/nginx-http.conf` | Port 80 only, for before the certificate exists |
| `misc/nginx.conf` | The real site: one server per host the project has (site, `app.`, `api.`, `api-site.`) |
| `misc/systemd/<slug>-*.service` | Valid as they are: a real user and path of node, production mode, the port and the public address |
| `misc/logrotate.conf` | `/apps/<slug>/log/*.log`, `copytruncate` |
| `scripts/setup.sh`, `scripts/deploy.sh` | The two commands above; `--help` on each |
| `README.md`, "Production" | First deploy, every deploy after, going back, and what to do when it does not come up |

Three rules are built in, each from a deploy that went wrong:

- **The certificate comes before the file that names it.** nginx
  refuses a site whose certificate does not exist, and then no site of
  that server reloads. So there are two files, `certbot certonly` asks
  for one `-d` per host of the project (never a `www.` on its own),
  and `setup.sh` runs `nginx -t` before and after every change and
  puts the previous file back when it fails.
- **A unit is valid as it is.** No placeholder for a script to fill:
  `--server-user` (default `ubuntu`) and `--node-path` (default
  `/usr/bin/node`) are details of the project, so a unit copied by
  hand starts. `setup.sh` writes the server's own only when they
  differ.
- **What must be right for a service to come up is in its unit**:
  `NODE_ENV`, the port nginx points at and, for the site, `SITE_URL`.
  They win over `.env`. Secrets stay in the server's `.env` (mode
  600), and the API refuses to start, saying why, when one is
  missing.

`umpordez build-deps <builds>` still installs the dependencies of a
build, for a server with no clone of the project.

### Mobile release

```bash
./scripts/bump-version.sh patch       # every file that holds the version, store config included
./scripts/release.sh                  # preflight, then the next step for each store
./scripts/release.sh --listing        # texts and images to both stores
./scripts/release.sh --android        # build → Play internal track → release notes
./scripts/build-android.sh --apk --install   # try the release build on a phone
# iOS: Archive in Xcode from the .xcworkspace, or eas build --platform ios
```

The store kit keeps the listings as files of the app and sends them:

| File in `mobile/<slug>/` | Store | Sent by |
|---|---|---|
| `store.config.json` (texts, screenshots, review contact) | App Store | `eas metadata:push` |
| `fastlane/metadata/android/<locale>/` (texts, release notes) | Google Play | `scripts/play-listing.mjs`: the Play Developer API with the service account key, no fastlane |

`scripts/check-store.mjs` checks limits, keywords, languages and that
every listed screenshot exists; `scripts/shots.sh` writes the App Store
screenshots into `store.config.json`; `play-listing.mjs --check` prints
what Play has. `scripts/release-preflight.sh` runs the checks: versions
in every file, changelog, listings, Play notes, TODOs.

The project's `README.md` ("Release the app") has the order of a
release as it works, and `STORE.md` walks the first one from the store
accounts to the submit.

### All commands

```
umpordez                          create a new project
umpordez create [flags]           same; flags skip questions
umpordez add <piece> [path]       grow a project (server, admin, site, mobile, store, es...)
umpordez set <key> <value> [path] change a detail (domain, name, color, bundle-id...)
umpordez builds <builds> [url]    start the builds repository (git, remote, first commit)
umpordez build <app> <builds>     compile for production
umpordez build-deps <builds>      install prod deps, for a server without the project's deploy.sh
umpordez brand [path]             draw the icons, logo and site images again
umpordez icons --out <dir>        only the mobile icon set, outside a project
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
sending a change. What each version brought is in
[CHANGELOG.md](./CHANGELOG.md).
