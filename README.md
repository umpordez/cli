# umpordez

Generates the whole project: API, admin, site and mobile app, already
talking to each other. Or just one of them, or a tool for your own
machine. It is the base of my apps.

I got tired of copying the same architecture between repos and
forgetting one hardcoded port. The generated code is yours: plain
TypeScript, React, SQL and Expo, with docs and tests.

```bash
npm install -g umpordez     # Node 22.22+, 24.15+ or 26+
umpordez
```

It asks what you are building, the name and the languages. Everything
else has a default, shown in a summary you can change.

| `--preset`   | You get |
|---|---|
| `local`      | A mobile app. Data in SQLite on the device, no server, no login |
| `local-web`  | A tool for your own machine: command + API + UI over the local PostgreSQL, one npm package. `--worker` adds a background process, `--mcp` an MCP server for your AI app |
| `mobile-api` | Mobile app + Express API on your local PostgreSQL |
| `web`        | API + admin webapp + public site |
| `saas`       | Everything, store kit included |
| `mcp`        | An MCP server: tools for AI apps over stdio and HTTP, one file per tool. `--mcp` gives one to any other preset |
| _custom_     | Pick the pieces one by one (interactive only) |

Flags skip questions, `--yes` skips all of them:

```bash
umpordez create --preset local --name "My App" --yes
umpordez create --preset mobile-api --name "My App" --db-user $USER --yes
umpordez create --preset web --name "My App" --languages en,es --yes
```

## What a project has

```
<project>/
├── server/          Admin API + Site API + console (Express,
│                     TypeScript, PostgreSQL, Knex, Zod); with
│                     `--mcp`, an MCP server too. With `--mcp` and
│                     no API: only that, and no database
├── ui/admin/        React SPA (Vite, shadcn/ui, Tailwind)
├── ui/site/         Public site (Express, EJS, Tailwind, i18n)
├── mobile/<slug>/   Expo + React Native: auth, offline SQLite,
│                     content sync, IAP, push, health data
├── scripts/, misc/  Helpers, release and deploy; nginx, systemd,
│                     logrotate
├── README.md        Run it, how each app is built, the API,
│                     production, releases
├── CHANGELOG.md, ROADMAP.md
├── STORE.md         Store listings and the first release (store kit)
└── AGENTS.md, CLAUDE.md   Rules for coding agents and people
```

Those are all its markdown files. Lint keeps two rules in every
package: no comments in code (`local/no-comments`) and no em dash or
en dash (`local/no-dashes`).

- Multi-tenant: users → user_in_accounts → accounts. Roles: admin,
  owner, manager, user.
- Two Express APIs over one `core/`. Routes go through models, never
  knex; a fresh `Context` per request.
- httpOnly JWT cookies on the web, Bearer with refresh rotation on
  mobile. Apple and Google sign-in.
- The mobile app works without sign-in. SQLite first, backup and
  restore through S3, versioned content sync, push with cold-start
  taps.
- pt-BR, en and es in every app; the site has URL prefixes, hreflang
  and a sitemap.
- PostgreSQL with raw SQL migrations.
- The docs only talk about the pieces you picked.

```bash
cd my-project
./install.sh           # node deps and .env files; --native also prebuilds
./seed.sh              # database, migrations, admin user
./dev.sh               # every service; --no-mobile skips Metro
```

## Local app

```bash
cd my-app && ./install.sh
cd mobile/my-app && npm run ios        # or: npm run android
./scripts/db.sh "SELECT * FROM items"   # from the root: the simulator's database
```

One CRUD screen, settings (theme and language), migrations and one
service per table.

## Local web app

A web UI over your PostgreSQL, with no login, accounts or cloud. One
npm package with a command, so it also runs with `npx`:

```bash
umpordez create --preset local-web --name "Job Manager"
cd job-manager && npm install
npm run dev                     # creates the database, hot reload
npm run build && npm link
job-manager                     # from any folder: opens the browser
```

It starts with an example (`items`) and an `AGENTS.md` with the steps
to turn it into jobs, clients, books. The command has `setup`,
`status`, `doctor` and `--json`, and offers to install PostgreSQL when
it finds none.

```bash
umpordez add worker             # or --worker at create
umpordez add mcp                # or --mcp at create
job-manager mcp --help          # what to paste in the AI app
job-manager tunnel              # ChatGPT and claude.ai in the browser
```

The worker is a second process for work that runs on its own: the
command starts it next to the site, with what both do in the same
terminal, and again if it dies. A database lock keeps it single. `job-manager mcp` speaks
[MCP](https://modelcontextprotocol.io) over stdio, and `--http` on
127.0.0.1. It starts with three tools over `items` (find, add, change;
none deletes) and a page with the config to copy. `job-manager tunnel`
is the way in for the AI apps in the browser: see [below](#mcp-server). A new tool is one
entry in `server/apps/mcp/tools.ts`.

## MCP server

```bash
umpordez create --preset mcp --name "Weather"     # the server is the product
umpordez create --preset web --mcp --name "Shop"  # an app of the server
umpordez add mcp                                  # or later, in the project
cd weather && ./install.sh && ./dev.sh            # http://127.0.0.1:5860/mcp
```

It runs on the official SDK, and `--mcp-port` picks the port. In a
project with a server it is one more app of it, `server/apps/mcp/`,
next to the two APIs:

- A tool uses the same models as a route, and runs as the person who
  connected the AI app, with that person's accounts and roles. Three
  examples come with it.
- Each person makes tokens in the admin's profile page or with a task
  of the console. A token is stored hashed, expires, only reads unless
  you say otherwise, and stops working when the password changes.
- HTTP only, with a limit per person and a line in the log for each
  call. Production serves it at `mcp.<domain>`.
- `npm run mcp:tunnel` in `server/` lets ChatGPT and claude.ai in the
  browser in, for development.

Without the APIs, `server/` has only that app over a small `core/`, with
no database, and can be published to npm. Its command (`weather-mcp`)
speaks stdio and, with `--http`, Streamable HTTP:

- A tool is a file, `apps/mcp/tools/<name>.ts`, its test in
  `tests/mcp/` and one line in `apps/mcp/registry.ts`. Three examples come with it, a resource
  and a prompt.
- Inputs and outputs are zod schemas. What is read from outside is
  marked untrusted; nothing deletes or returns a secret.
- HTTP is closed until configured: 127.0.0.1, `Host` and `Origin`
  checked, a body limit, no CORS unless listed. To serve more than
  this computer: a bearer token, or OAuth as a resource server.
- `weather-mcp tunnel` lets ChatGPT and claude.ai in the browser in,
  with nothing to install: the tunnel of OpenAI, `ssh` to a server of
  yours, or Pinggy and localhost.run to try. With a public address there
  is always a login, by OAuth and a code in the terminal, and an app
  only reads unless you let it change things.
- The package is ready for `npm publish`, and the deploy kit hosts it
  at `mcp.<domain>`.

## Grow a project

```bash
umpordez add server     # Express API + PostgreSQL
umpordez add admin      # React admin webapp (brings the server)
umpordez add site       # public site
umpordez add mobile     # mobile app
umpordez add store      # store listings as files, screenshots, release scripts
umpordez add es         # a language, in every app: pt-BR, en, es
```

Files you edited are never overwritten; the command lists the ones
where the template has a newer version. A `local` app that gains a
server keeps its screens and SQLite, and gets a typed `fetchApi()`
pointed at the Site API, not the login screens.

## Change a detail

```bash
umpordez set domain spik.umpordez.com      # also moves the bundle ids
umpordez set color '#6D4AFF'               # theme, splash, icons and logo
umpordez set languages pt-BR,en,es
umpordez set site-port 9020                # the unit, nginx and .env.sample together
umpordez set                               # every key, current value
```

A value derived from the one you change follows only while you never
changed it. The slug, output folder and database name are fixed after
create.

## Update a project

```bash
umpordez update <path>          # asks about each file you edited
umpordez update <path> --yes    # takes every safe update without asking
```

`.umpordez/manifest.json` holds the sha256 of every file as it was
generated. A file nobody touched follows the template. One you edited
shows a diff and asks. One the template dropped is removed when
untouched and listed when edited. `CHANGELOG.md`, `ROADMAP.md` and
`STORE.md` are the project's: once written in, never overwritten.

The manifest holds no secret or absolute path: commit it.
`./install.sh` writes a random `JWT_TOKEN_SECRET` into `server/.env`,
and `./seed.sh` prints the admin password it made (or takes
`ADMIN_PASSWORD`).

## Icons and logo

A project comes with its brand drawn from the name and the color: app
icons, Android adaptive icon, splash, Play feature graphic, the site's
favicon, logo and social image, the admin's mark. The letters ship
with the CLI, so there is no font to install.

To change it, run `umpordez brand` in the project: it asks what to
change (the style, the mark, the color, or your own logo file), draws
everything again and says what to do next. The flags skip the
questions:

```bash
umpordez brand --style tile        # monogram (default), tile, wordmark, serif
umpordez brand --mark spark        # a drawing, or up to 3 letters
umpordez brand --color 0f766e      # the theme of the apps moves too
umpordez brand --logo ~/logo.svg   # your own logo, a square SVG or PNG
umpordez brand --logo none         # back to the drawn one
umpordez brand --all               # also over the files you replaced by hand
```

Your logo is saved as `brand/logo.svg` (or `.png`) and every file is
made from it. One that was there before is kept next to it, as
`brand/logo-old-1.svg`. The `create` flags are `--brand` (the style),
`--mark` and `--color`.

## Build and deploy

You compile on your machine. The server pulls the result, installs
production dependencies and restarts.

```bash
umpordez build                     # your machine: compile, commit, tag, push
git clone <app url> /apps/<slug>/app   # the server, once
./scripts/setup.sh                 # the server, once: units, certificate, nginx
./scripts/deploy.sh                # the server, every time
./scripts/cert.sh --check          # the certificate nginx serves and its renewal
./scripts/deploy.sh --build 12     # go back to build 12
```

One piece can go alone. `umpordez release api` (or `site`, `admin`,
`mcp`) builds only that piece into the builds repository, as
`umpordez build` does, with its number, its tag and the push. It never
connects to the server: it ends with what is left to run there.

```bash
umpordez release api               # your machine: build and push that piece
cd /apps/<slug>/app && git pull && ./scripts/deploy.sh --only api   # the server
```

`umpordez release server` builds every piece and ends with the plain
`./scripts/deploy.sh`. Both warn when the project has commits that are
not pushed, since the server pulls the project too.
`umpordez build --only <piece>` is the build alone.
A project that was adopted can have its site in `site/`: it is built the
same way, into `builds/site/`.
`umpordez push builds` is the push alone, for a build that did not
reach the remote: no network, or no remote yet.

On the server, `deploy.sh --only <piece>` pulls the builds, installs
the dependencies of that piece when its lockfile changed, restarts
only its units and fetches only its addresses. The migrations run only
for `api`, whose units are the two APIs. `admin` has no unit: it is
static files. `--only` does not go with `--build <n>`: a build is the
whole repository, so going back takes every piece.

| In the project | What it is |
|---|---|
| `misc/nginx-http.conf` | Port 80 only, for before the certificate exists |
| `misc/nginx.conf` | One server per host the project has (site, `app.`, `api.`, `api-site.`) |
| `misc/systemd/<slug>-*.service` | Valid as they are: user, path of node, port and public address |
| `misc/logrotate.conf` | `/apps/<slug>/log/*.log`, `copytruncate` |

What it learned from deploys that went wrong:

- The certificate comes before the file that names it. `setup.sh` runs
  `nginx -t` before and after every change and puts the previous file
  back when it fails.
- The nginx site is a link to `misc/nginx.conf` of the clone, so a
  `git pull` and `deploy.sh` are enough. The last file that passed is
  kept, and comes back when a new one does not.
- certbot renews the certificate and nobody emails when it fails:
  `deploy.sh` ends with `cert.sh --check`.
- A server has many projects: `setup.sh` refuses a port another unit
  has, before any change, and prints the `umpordez set` with a free one.
- A unit has no placeholder: `--server-user` (default `ubuntu`) and
  `--node-path` (default `/usr/bin/node`) are details of the project.
- `NODE_ENV`, the port and `SITE_URL` are in the unit and win over
  `.env`. Secrets stay in the server's `.env` (mode 600).

The folder and the address of the builds repository are saved in
`.umpordez/manifest.json`, with the domain, the ports and the user. So
`umpordez build` needs no path inside a project, `umpordez builds` alone
brings the builds to another computer, and `setup.sh` knows what to
clone. That file is committed: passwords, tokens and keys never go in it.

`umpordez build-deps <builds>` installs the dependencies of a build on
a server with no clone of the project.

## Mobile release

```bash
umpordez pre-release minor            # version, changelog, notes in every language, both store pages
umpordez push ios                  # iOS archive → App Store Connect, no Xcode open
umpordez push android              # build → Play internal track → release notes
umpordez push                      # iOS, then Android; stops if one fails
umpordez release mobile            # checks both stores, sends for review, tags the version
umpordez release github            # the version on GitHub, from its section of the changelog
umpordez store-listing                # store pages: texts and images; --ios, --android, --dry, --check
./scripts/build-android.sh --apk --install   # try the release build on a phone
```

After the first command only the binaries are missing: the texts and
images of both stores went with it. It shows the notes and asks before
it commits or sends.

`release mobile` is the only one that sends for review. It first checks that
everything is committed, that both stores have the version with its
build, and that the notes there are the ones here; with one problem it
sends nothing. `--dry` only checks, `--rollout 10` starts small on Google
Play. It enters the App Store with the Apple login of `eas`, or with an
App Store Connect API key of the project: in `eas.json`, or in the `.env`
of the app, which has a `.env.sample`.

It ends on GitHub: it pushes the tag and creates the release of the
version, with its section of `CHANGELOG.md` as the description. That
needs `gh` installed and logged in, and the commit already pushed. When
it cannot, the plan says why before it asks, the stores go on, and
`umpordez release github` does it later. A failure there never fails
the release. `--no-github` keeps the tag on your machine.

The listings are files of the app: `store.config.json` goes to the App
Store with `eas metadata:push`, `fastlane/metadata/android/<locale>/`
to Google Play with `scripts/play-listing.mjs` (the Play Developer
API, no fastlane). The project's `README.md` has the order of a release and `STORE.md` walks
the first one.

A new listing starts from what is published:

```bash
umpordez store-listing --pull      # texts, images, notes and contact, from both stores
```

Google Play answers with the key in the app's folder. The App Store asks
for your Apple login in the terminal, or takes an App Store Connect API
key; with `--public` it reads the public page, which has all but the
keywords and the promo text. Images you already have stay, unless you
say `--images`. With `--missing` your texts stay too, and only what the
files do not have is written.

### A project umpordez did not make

```bash
umpordez adopt                     # only the release scripts and the manifest
umpordez adopt --app free=mobile/shop --app "pro=mobile/shop-pro:Shop Pro"
```

It works with the app in `mobile/` or in `mobile/<name>/`, and in a
project of an old version that you do not want to update whole. Scripts
of yours with the same name stay until you say `--replace`. Run it again
to update them.

With two apps, each release command takes `--app pro` or `--app all`, or
the app of the folder you are in. The text after the colon is the
`# Heading` of that app's part of `CHANGELOG.md`, with its own
`[Unreleased]`.

## GitHub releases

```bash
umpordez release github            # the newest version of the changelog
umpordez release github 1.2.3      # that version
umpordez release github --all      # every version with no release yet, oldest first
```

It pushes the tag, creating it when there is none, and creates the
release with `gh`. The description is the section of that version in
`CHANGELOG.md`, with a link that compares it to the tag before. A
release that is already there is skipped.

It works in any git repository with a `CHANGELOG.md`, made here or not,
and reads both heading forms: `## 1.2.3` and `## [1.2.3] - 2026-01-31`.
It needs `gh` installed and logged in (`gh auth login`), `origin` on
GitHub and the commit of the tag already pushed: it never pushes a
branch.

The tag is `v<version>`, or `<app>-v<version>` in a project with more
than one app. When there is none yet, it goes on the commit named
`<version>: ...` or `release <version>`, or on `--at <commit>`.

| Flag | What it does |
|---|---|
| `--dry` | Shows what it would do, changes nothing |
| `--yes` | Does not ask |
| `--draft` | A draft |
| `--prerelease` | Marked as a pre-release |
| `--update` | Rewrites the title and the notes of a release already there |
| `--at <commit>` | Where the tag goes when there is none yet |
| `--notes <file>` | The description, in place of the changelog section |
| `--title <text>` | The title, in place of the tag |
| `--changelog <file>` | Another file, in place of `CHANGELOG.md` |

## Commands

```
Project
  umpordez                           create a new project
  umpordez create [flags]            same; flags skip questions
  umpordez add <piece> [path]        grow a project
  umpordez set <key> <value> [path]  change a detail
  umpordez update <path> [--yes]     pull template changes into a project
  umpordez adopt [path] [flags]      the release commands in a project of yours
  umpordez run [script] [flags]      a script of the project, from any folder in it
  umpordez run ios                   the app on your iPhone, in Release

Release
  umpordez release                   what this project can release
  umpordez release mobile [flags]    the stores: for review, the tag, GitHub
  umpordez release github [version]  a version on GitHub, from the changelog
  umpordez release server            every piece that runs on the server
  umpordez release api|site|admin|mcp   one piece of the server

Mobile, before the release
  umpordez pre-release [bump]        a version ready for the stores, all but the binary
  umpordez archive [flags]           the iOS archive, open in Xcode's Organizer
  umpordez push [ios|android]        the build to the stores; with no store: both, iOS first
  umpordez store-listing [flags]     the store pages: texts and images

Server
  umpordez build [app] [builds] [--only <piece>]   compile for production
  umpordez push builds [builds]      send the last build again, with no new one
  umpordez builds [builds] [url]     start the builds repository
  umpordez build-deps <builds>       install prod deps of a build

Brand
  umpordez brand [path] [flags]      change the icon and logo; no flags: it asks
  umpordez icons --out <dir>         only the mobile icon set, outside a project

umpordez <command> --help            more about one command
```

`umpordez release` alone sends nothing. It lists what this project can
release: `mobile` with a mobile app, `server` and its pieces with
something to deploy, and `github` always. Outside a project it is
`github` only.

| Target | What it does |
|---|---|
| `release mobile` | Checks both stores, sends the version for review, tags it and publishes it on GitHub: [Mobile release](#mobile-release) |
| `release github` | Pushes the tag of a version and creates its release from the changelog: [GitHub releases](#github-releases) |
| `release server` | Builds every piece into the builds repository. On the server: `./scripts/deploy.sh` |
| `release api`, `site`, `admin`, `mcp` | Builds that piece alone. On the server: `./scripts/deploy.sh --only <piece>` |

The server targets never connect to the server: they print the lines
to run there, as in [Build and deploy](#build-and-deploy).

## Stack

| Layer | Tech |
|---|---|
| Backend | TypeScript 6, Express 5, PostgreSQL, Knex.js, Zod 4 |
| Admin | React 19, Vite 8, Tailwind 4, shadcn/ui, React Router 7, TanStack Query v5 |
| Site | Express 5, EJS 7, Tailwind 4, i18next 27 |
| Mobile | Expo SDK 58 (React Native 0.88, React 19.3), expo-sqlite, expo-iap, i18next |
| Uploads, email | AWS S3 with signed URLs; Nodemailer |

## Working on the CLI

[AGENTS.md](./AGENTS.md) says how the generator works, with recipes.
`npm test` before sending a change. What each version brought is in
[CHANGELOG.md](./CHANGELOG.md).

A release is one commit, `<version>: ...`, with the version in
`package.json` and `package-lock.json` and a section in `CHANGELOG.md`.
Once it is pushed, `node cli.mjs release github` tags it and publishes
that section on GitHub.
