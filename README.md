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

Without Node.js, there is [an executable](#without-nodejs).

It asks what you are building, the name and the languages. Everything
else has a default, shown in a summary you can change.

| `--preset`   | You get |
|---|---|
| `local`      | A mobile app. Data in SQLite on the device, no server, no login |
| `local-web`  | A tool for your own machine: a command that opens a web UI over your local PostgreSQL |
| `mobile-api` | Mobile app + API |
| `web`        | API + admin webapp + public site |
| `saas`       | Everything, with the store kit |
| `mcp`        | An MCP server: tools for AI apps |
| _custom_     | Pick the pieces one by one (interactive only) |

Flags skip questions, `--yes` skips all of them:

```bash
umpordez create --preset local --name "My App" --yes
umpordez create --preset mobile-api --name "My App" --db-user $USER --yes
umpordez create --preset web --name "My App" --languages en,es --yes
umpordez create --preset saas --name "My App" --without apple,iap --yes
umpordez create --help             # every flag
```

## Without Node.js

Each release has an executable, with everything inside:

| System | File |
|---|---|
| Windows | [umpordez-windows-x64.zip](https://github.com/umpordez/cli/releases/latest/download/umpordez-windows-x64.zip) |
| Mac with an Apple chip | [umpordez-macos-arm64.tar.gz](https://github.com/umpordez/cli/releases/latest/download/umpordez-macos-arm64.tar.gz) |
| Mac with an Intel chip | [umpordez-macos-x64.tar.gz](https://github.com/umpordez/cli/releases/latest/download/umpordez-macos-x64.tar.gz) |
| Linux, Intel or AMD | [umpordez-linux-x64.tar.gz](https://github.com/umpordez/cli/releases/latest/download/umpordez-linux-x64.tar.gz) |
| Linux, ARM | [umpordez-linux-arm64.tar.gz](https://github.com/umpordez/cli/releases/latest/download/umpordez-linux-arm64.tar.gz) |

The executables are not signed, so the system does not know who made
them. On Windows, "More info" and "Run anyway". On a Mac, get it by the
terminal, which does not ask:

```bash
curl -L https://github.com/umpordez/cli/releases/latest/download/umpordez-macos-arm64.tar.gz | tar xz
./umpordez
```

A small Linux may lack one library, and says `libatomic.so.1`:
`sudo apt install libatomic1`.

It creates and updates projects. The project itself still needs Node.js
to run.

## What a project has

```
<project>/
├── server/          Admin API, Site API and console tasks
├── ui/admin/        Admin webapp
├── ui/site/         Public site
├── mobile/<slug>/   Mobile app
├── scripts/, misc/  Release and deploy
├── README.md        How to run, change and release the project
├── CHANGELOG.md, ROADMAP.md
├── STORE.md         The store listings and the first release
├── AGENTS.md, CLAUDE.md   Rules for coding agents and people
└── .agents/skills/  The rules of each kind of task, opened when needed
```

Only the pieces you picked are there, and the docs only talk about
them.

The skills are for coding agents: one for each piece (`server-feature`,
`admin-page`, `site-page`, `mobile-screen`, `mcp-tool`, `production`),
one for the first run of the app (`onboarding`), one for syncing its
data (`sync-data`) and eight for any project (`code-style`,
`simple-code`, `project-structure`, `write-test`, `fix-bug`,
`finish-change`, `release-version`, `keep-a-lesson`). An agent loads one
only when the task needs it. The table in `AGENTS.md` says which one, so
any agent finds them: a skill of yours needs its row there.

```bash
cd my-project
./install.sh           # node deps and .env files, with a new JWT secret
./seed.sh              # database, migrations and the admin user; prints its password
./dev.sh               # every service; --no-mobile skips Metro
```

What comes working:

- Accounts and roles: admin, owner, manager, user. One user can be in
  many accounts.
- Login by cookie on the web and by token on mobile, with Apple and
  Google sign-in.
- A mobile app that works offline and without sign-in: SQLite first,
  backup through S3, content sync, purchases and push.
- pt-BR, en and es in every app.
- PostgreSQL, with migrations in plain SQL.
- Lint that refuses a comment in code and an em dash.

## Local app

```bash
cd my-app && ./install.sh
cd mobile/my-app && npm run ios             # or: npm run android
./scripts/app/db.sh "SELECT * FROM items"   # from the root: the simulator's database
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

It starts with an example (`items`), and its `AGENTS.md` has the steps
to turn it into jobs, clients, books. The command offers to install
PostgreSQL when it finds none, and also has `setup`, `status` and
`doctor`.

Two pieces are optional:

```bash
umpordez add worker             # or --worker at create
umpordez add mcp                # or --mcp at create
```

- The worker is a second process, for work that runs on its own. The
  command starts it next to the site, and again when it dies.
- The MCP server lets your AI app use the tool. `job-manager mcp
  --help` prints what to paste there, and `job-manager tunnel` is the
  way in for ChatGPT and claude.ai in the browser. It starts with
  three tools over `items`: find, add and change.

## MCP server

```bash
umpordez create --preset mcp --name "Weather"     # the server is the product
umpordez create --preset web --mcp --name "Shop"  # next to the APIs
umpordez add mcp                                  # or later, in the project
cd weather && ./install.sh && ./dev.sh            # http://127.0.0.1:5860/mcp
```

`--mcp-port` picks another port.

**Next to the APIs** it is one more app of the server,
`server/apps/mcp/`:

- A tool uses the same models as a route, and runs as the person who
  connected the AI app, with that person's accounts and roles.
- Each person makes a token in the profile page of the admin. A token
  expires, only reads unless you say otherwise, and stops working when
  the password changes.
- Production serves it at `mcp.<domain>`.
- `npm run mcp:tunnel` in `server/` lets ChatGPT and claude.ai in the
  browser in, for development.

**Alone** (`--preset mcp`) there is no API and no database. The command
(`weather-mcp`) speaks stdio, and HTTP with `--http`:

- A tool is one file in `apps/mcp/tools/`, with its test and one line
  in `apps/mcp/registry.ts`. Three examples come with it.
- HTTP answers only this computer, until you set a bearer token or
  OAuth.
- `weather-mcp tunnel` lets ChatGPT and claude.ai in the browser in,
  always behind a login.
- The package is ready for `npm publish`, and the deploy kit hosts it
  at `mcp.<domain>`.

## Grow a project

```bash
umpordez add server     # Express API + PostgreSQL
umpordez add admin      # React admin webapp (brings the server)
umpordez add site       # public site
umpordez add mobile     # mobile app
umpordez add store      # store listings as files, screenshots, release scripts
umpordez add iap        # in-app purchases; also apple and google, the logins
umpordez add es         # a language, in every app: pt-BR, en, es
```

A file you edited is never overwritten: the command lists the ones
where the template has something newer. A `local` app that gains a
server keeps its screens and its SQLite.

## Change a detail

```bash
umpordez set domain spik.umpordez.com      # also moves the bundle ids
umpordez set color '#6D4AFF'               # theme, splash, icons and logo
umpordez set languages pt-BR,en,es
umpordez set site-port 9020                # the unit, nginx and .env.sample together
umpordez set                               # every key, with its value
```

The slug, the output folder and the database name are fixed after
create.

## Update a project

```bash
umpordez update <path>          # asks about each file you edited
umpordez update <path> --yes    # takes every safe update without asking
```

`.umpordez/manifest.json` remembers every file as it was generated, so
`update` knows what you edited:

| The file | What `update` does |
|---|---|
| Nobody touched it | Takes the new version |
| You edited it | Shows the diff and asks |
| The template dropped it | Removes it. When you edited it, it stays and is listed |
| `CHANGELOG.md`, `ROADMAP.md`, `STORE.md` | Nothing, once you wrote in them |

Commit the manifest: it has no secret and no absolute path.

## Icons and logo

A project comes with its brand drawn from the name and the color: app
icons, splash, the Play feature graphic, the favicon, the logo and the
social image of the site. There is no font to install.

`umpordez brand` in the project asks what to change and draws
everything again. The flags skip the questions:

```bash
umpordez brand --style tile        # monogram (default), tile, wordmark, serif
umpordez brand --mark spark        # a drawing, or up to 3 letters
umpordez brand --color 0f766e      # the theme of the apps moves too
umpordez brand --logo ~/logo.svg   # your own logo, a square SVG or PNG
umpordez brand --logo none         # back to the drawn one
umpordez brand --all               # also over the files you replaced by hand
```

Your logo is saved as `brand/logo.svg` (or `.png`), and every file is
made from it. At `create` the flags are `--brand` (the style),
`--mark` and `--color`.

## Build and deploy

You compile on your machine. The server compiles nothing: it pulls the
result and restarts.

There are two git repositories: the project, and the builds, which is
the compiled code. On the server both live in `/apps/<slug>/`, as
`app/` and `builds/`, next to `log/` and `backup/`.

### The first time

```bash
umpordez builds <builds git url>           # your machine, once
umpordez build                             # your machine
git clone <project url> /apps/<slug>/app   # the server
cd /apps/<slug>/app
./scripts/deploy/setup.sh    # the server, once
./scripts/deploy/deploy.sh   # the server
```

Before `setup.sh`: every host of the project already points at the
server, ports 80 and 443 are open, node is installed and the user has
an SSH key that reads the builds repository.

`umpordez builds <git url>` starts the builds repository in
`../builds` and saves its address in the project.

`umpordez build` compiles every piece into that folder, commits it as
`build: #<n>`, tags it `<n>` and pushes.

`./scripts/deploy/setup.sh` prepares the server, in this order:

1. Installs git, nginx and certbot when one is missing (Ubuntu and
   Debian).
2. Stops when another project of the server has one of the ports, and
   prints the `umpordez set` with a free one. Nothing was changed yet.
3. Stops when `nginx -t` already fails, for the same reason.
4. Creates `log/` and `backup/` and clones `builds/`.
5. Writes `builds/server/.env` with a new `JWT_TOKEN_SECRET`, readable
   only by the user of the services. You fill in the database, the
   email and S3.
6. Installs the systemd units and the log rotation.
7. Puts a site on port 80, asks certbot for the certificate, and only
   then links `misc/nginx.conf`, the one with HTTPS.

Run it again whenever `misc/` changes. What is already there stays, and
a file it replaces is first copied to `backup/`.

`./scripts/deploy/deploy.sh` puts the latest build in production:

1. Pulls `builds/`.
2. Installs the production dependencies of a package, when its
   lockfile changed.
3. Runs the database migrations.
4. Restarts the units.
5. Fetches what each one serves, first from the process and then
   through nginx. Anything that is not a 200 is an error, and it says
   where to look.
6. Checks the certificate and its renewal.

### Every deploy after that

```bash
umpordez build               # your machine
./scripts/deploy/deploy.sh   # the server
```

When the project itself changed (`misc/`, `scripts/`), `git pull` in
`/apps/<slug>/app` first. The nginx site is a link to `misc/nginx.conf`
of that clone, so the pull brings the new one and `deploy.sh` tests it
and reloads.

### One piece alone

```bash
umpordez release api                                                       # your machine: or site, admin, mcp
cd /apps/<slug>/app && git pull && ./scripts/deploy/deploy.sh --only api   # the server
```

`umpordez release <piece>` builds only that piece, with its number, its
tag and the push, and prints the line to run on the server. It never
connects to the server. It warns when the project has commits that are
not pushed, since the server pulls the project too.

`deploy.sh --only <piece>` installs, restarts and fetches only that
piece. The others keep running what they had.

| Piece | What `--only` does |
|---|---|
| `api` | The two APIs, with the migrations |
| `site` | The public site |
| `admin` | Static files that nginx serves: nothing restarts |
| `mcp` | The MCP server |

`umpordez release server` is every piece, and ends with the plain
`./scripts/deploy/deploy.sh`. `umpordez build --only <piece>` is the build
alone.

### Go back to a build

```bash
./scripts/deploy/deploy.sh --build 12     # the server
```

It checks out the tag of build 12 and restarts everything. It runs no
migration, since an older build does not have the files of the newer
ones. It does not go with `--only`: a build is the whole repository.

### When something goes wrong

| What happened | What to do |
|---|---|
| `umpordez build` could not push (no network, no remote yet) | `umpordez push builds` sends the same build, with no new one |
| `setup.sh` says a port is taken | On your machine, the `umpordez set` it printed. Commit, push, `git pull` on the server and run it again |
| The new `misc/nginx.conf` does not pass `nginx -t` | Nothing: the last one that passed comes back by itself, and the other sites of the server keep working. Fix the file and deploy again |
| The certificate is about to end, or a host is not in it | `./scripts/deploy/cert.sh --check` says which. `./scripts/deploy/cert.sh` asks for it again |
| `deploy.sh` cannot reach the public addresses yet | `./scripts/deploy/deploy.sh --local` checks only the processes |
| The server has no clone of the project | `umpordez build-deps <builds>` installs the dependencies of a build |

The certificate is renewed by certbot, and nobody emails when that
fails. So every `deploy.sh` ends with `cert.sh --check`.

### What is in the project

| File | What it is |
|---|---|
| `misc/nginx-http.conf` | Port 80 only, for before the certificate exists |
| `misc/nginx.conf` | One server per host the project has (site, `app.`, `api.`, `api-site.`) |
| `misc/systemd/<slug>-*.service` | One unit per process: user, path of node, port and public address |
| `misc/logrotate.conf` | `/apps/<slug>/log/*.log`, `copytruncate` |

A unit carries `NODE_ENV`, the port and `SITE_URL`, and they win over
`.env`. Secrets stay in the `.env` of the server, never in a unit. The
user and the path of node are details of the project:
`umpordez set server-user deploy` (default `ubuntu`) and
`umpordez set node-path /usr/local/bin/node` (default `/usr/bin/node`).

The folder and the address of the builds repository are saved in
`.umpordez/manifest.json`, with the domain, the ports and the user. So
`umpordez build` needs no path inside a project, `umpordez builds`
alone brings the builds to another computer, and `setup.sh` knows what
to clone. That file is committed: passwords, tokens and keys never go
in it.

A project that was adopted can have its site in `site/`: it is built
the same way, into `builds/site/`.

## Mobile release

A version goes out in three commands:

```bash
umpordez pre-release minor         # 1. the version and both store pages
umpordez push                      # 2. the binaries, to both stores
umpordez release mobile            # 3. sends for review
```

1. `umpordez pre-release minor` bumps the version, writes the
   changelog and the release notes in every language, and sends the
   texts and images of both store pages. It shows the notes and asks
   before it commits or sends.
2. `umpordez push` archives the iOS app and sends it to App Store
   Connect, with no Xcode open. Then it builds Android and sends it to
   the internal track of Google Play. It stops when one fails.
   `umpordez push ios` or `umpordez push android` is one store alone.
3. `umpordez release mobile` is the only command that sends for
   review. First it checks that everything is committed, that both
   stores have the version with its build, and that the notes there
   are the ones here. With one problem it sends nothing. Then it tags
   the version and publishes it on GitHub.

| Flag of `release mobile` | What it does |
|---|---|
| `--dry` | Only checks |
| `--rollout 10` | Starts with 10% of the people on Google Play |
| `--no-github` | Keeps the tag on your machine |

It enters the App Store with the Apple login of `eas`, or with an App
Store Connect API key of the project: in `eas.json`, or in the `.env`
of the app. A failure on GitHub never fails the release:
`umpordez release github` does it later.

The other commands:

```bash
umpordez store-listing                               # the store pages alone; --ios, --android, --dry, --check
umpordez store-listing --pull                        # the other way: what is published, into the files
umpordez archive                                     # the iOS archive, open in Xcode's Organizer
umpordez run ios                                     # the app on your iPhone, in Release
./scripts/release/build-android.sh --apk --install   # the release build on an Android phone
```

The store pages are files of the app: `store.config.json` for the App
Store, `fastlane/metadata/android/<locale>/` for Google Play. `STORE.md`
of the project walks the first release.

`--pull` starts those files from what is published. Images you already
have stay unless you say `--images`, and with `--missing` your texts
stay too. `--public` reads the public page of the App Store, with no
login: all but the keywords and the promo text.

### A project umpordez did not make

```bash
umpordez adopt                     # only the release scripts and the manifest
umpordez adopt --app free=mobile/shop --app "pro=mobile/shop-pro:Shop Pro"
```

It works with the app in `mobile/` or in `mobile/<name>/`. A script of
yours with the same name stays until you say `--replace`. Run it again
to update the scripts.

With two apps, each release command takes `--app pro` or `--app all`,
or the app of the folder you are in. The text after the colon is the
`# Heading` of that app in `CHANGELOG.md`.

## GitHub releases

```bash
umpordez release github            # the newest version of the changelog
umpordez release github 1.2.3      # that version
umpordez release github --all      # every version with no release yet, oldest first
```

It pushes the tag `v<version>`, creating it when there is none, and
creates the release with `gh`. The description is the section of that
version in `CHANGELOG.md`. A release that is already there is skipped.

It works in any git repository with a `CHANGELOG.md`, made here or
not. It needs `gh` logged in (`gh auth login`), `origin` on GitHub and
the commit already pushed: it never pushes a branch.

A new tag goes on the commit named `<version>: ...` or
`release <version>`, or on `--at <commit>`. In a project with more
than one app the tag is `<app>-v<version>`.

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
  umpordez release                   what this project can release; sends nothing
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

## Stack

| Layer | Tech |
|---|---|
| Backend | TypeScript 6, Express 5, PostgreSQL, Knex.js, Zod 4 |
| Admin | React 19, Vite 8, Tailwind 4, shadcn/ui, React Router 7, TanStack Query v5 |
| Site | Express 5, EJS 7, Tailwind 4, i18next 27 |
| Mobile | Expo SDK 58 (React Native 0.88, React 19.3), expo-sqlite, expo-iap, i18next |
| Uploads, email | AWS S3 with signed URLs; Nodemailer |

## Contributing

A bug report, an idea or a pull request is welcome.
[CONTRIBUTING.md](./CONTRIBUTING.md) goes from the clone to the pull
request, and [AGENTS.md](./AGENTS.md) says how the generator works. What
each version brought is in [CHANGELOG.md](./CHANGELOG.md).

[MIT](./LICENSE): use it, change it, sell what you make with it. What it
generates is yours.
