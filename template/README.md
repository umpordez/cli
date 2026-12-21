# {{PROJECT_NAME}}

{{PROJECT_DESCRIPTION}}

## Run it

<!-- if server -->
Needs Node (see `.nvmrc`) and PostgreSQL running locally.

```bash
./install.sh    # dependencies + .env files
./seed.sh       # create the database and the first admin user
./dev.sh        # start everything, Ctrl+C stops
```

Check the database user and password in `server/.env` before
`./seed.sh`.

| What | Where |
|---|---|
<!-- end -->
<!-- if admin -->
| Admin webapp | http://localhost:{{ADMIN_UI_PORT}} |
<!-- end -->
<!-- if server site -->
| Site | http://localhost:{{SITE_PORT}} |
<!-- end -->
<!-- if server -->
| API | http://localhost:{{API_PORT}}/api |
| Public API | http://localhost:{{SITE_API_PORT}}/site |

First login: `{{ADMIN_EMAIL}}`, with the password in `seed.sh`. Change
it before going live.
<!-- end -->
<!-- if !server -->

Needs Node (see `.nvmrc`).

```bash
./install.sh
./dev.sh
```

<!-- end -->
<!-- if !server site -->
The site runs on http://localhost:{{SITE_PORT}}.
<!-- end -->
<!-- if mobile -->

The first time, build the app into a simulator or device (needs Xcode
or Android Studio). Later, `./dev.sh` is enough:

```bash
cd mobile/{{PROJECT_SLUG}}
npm run ios        # or: npm run android
```
<!-- end -->

## What was created

| Folder | What it does | Start at |
|---|---|---|
<!-- if server -->
| `server/` | Express + PostgreSQL. Login, accounts with roles, uploads, emails | [AGENTS.md](./server/AGENTS.md) |
<!-- end -->
<!-- if admin -->
| `ui/admin/` | React webapp: dashboard, users, accounts, members, profile | [AGENTS.md](./ui/admin/AGENTS.md) |
<!-- end -->
<!-- if site -->
| `ui/site/` | Public site, server-rendered, SEO ready | [AGENTS.md](./ui/site/AGENTS.md) |
<!-- end -->
<!-- if fullApp -->
| `mobile/{{PROJECT_SLUG}}/` | Expo app: onboarding, login, offline SQLite, backup, notifications | [README.md](./mobile/{{PROJECT_SLUG}}/README.md) |
<!-- end -->
<!-- if localApp -->
| `mobile/{{PROJECT_SLUG}}/` | Expo app that works offline, data in SQLite on the device | [README.md](./mobile/{{PROJECT_SLUG}}/README.md) |
<!-- end -->
<!-- if mobile -->
| `scripts/` | Run on a device, icons, version bump, open the database | [README.md](./scripts/README.md) |
<!-- end -->
<!-- if server -->
| `misc/` | nginx and systemd, for production | below |
<!-- end -->

Languages: {{LOCALE_LIST}}, in every app.

## Documentation

<!-- if server -->
- **[docs/api.md](./docs/api.md)**: every endpoint, with request and
  response.
- **[docs/architecture.md](./docs/architecture.md)**: how the code is
  organized and how to add a feature, step by step.
<!-- end -->
- **[code.md](./code.md)**: code standards.
- **[AGENTS.md](./AGENTS.md)**: the guide for Claude and other coding
  agents. Each app has its own next to the code.
<!-- if storeKit -->
- **[docs/store.md](./docs/store.md)**: store listing, pricing and ASO;
  the texts per language in [docs/store-copy.md](./docs/store-copy.md).
- **[docs/screenshots.md](./docs/screenshots.md)**: store screenshots in
  every language, one command.
- **[docs/releases/](./docs/releases/README.md)**: store texts for each
  release, and one `<version>.md` per release with its go/no-go.
<!-- end -->

## Make it yours

| I want to… | Go to |
|---|---|
<!-- if server -->
| Add a table and its endpoints | [docs/architecture.md](./docs/architecture.md#add-a-feature) |
| Change the email texts | `server/i18n/locales/`, key `emails` |
| Configure email, S3 or logins | `server/.env` |
<!-- end -->
<!-- if admin -->
| Add an admin page | [ui/admin/AGENTS.md](./ui/admin/AGENTS.md#add-a-page) |
| Change the admin colors | `ui/admin/src/index.css` |
<!-- end -->
<!-- if site -->
| Change the site texts | `ui/site/i18n/locales/` |
| Add a site page | [ui/site/AGENTS.md](./ui/site/AGENTS.md#add-a-page) |
<!-- end -->
<!-- if mobile -->
| Add an app screen | [the app's AGENTS.md](./mobile/{{PROJECT_SLUG}}/AGENTS.md#add-a-screen) |
| Change the app icon | `./scripts/generate-icons.sh logo.png` |
<!-- end -->
| Add a language | `umpordez add <code>`; `umpordez add` lists them |
| Change the domain, name, color… | `umpordez set <key> <value>`; `umpordez set` lists them |

Grow the project with the same CLI that created it. Files you edited
are kept:

```bash
umpordez add server|admin|site|mobile|store
umpordez update .     # get fixes from newer template versions
```
<!-- if server -->

## Production

```bash
umpordez build . ../builds      # compile, on your machine
umpordez build-deps ../builds   # dependencies, on the server
```

`builds/` goes to `/apps/{{PROJECT_SLUG}}/` on the server:

| Host | Serves |
|---|---|
| `api.{{DOMAIN}}` | `server/apps/api` |
| `api-site.{{DOMAIN}}` | `server/apps/site-api` |
<!-- end -->
<!-- if server admin -->
| `app.{{DOMAIN}}` | `ui/admin`, static files |
<!-- end -->
<!-- if server site -->
| `{{DOMAIN}}` | `ui/site` |
<!-- end -->
<!-- if server -->

`misc/nginx.conf` and `misc/systemd/` are ready to copy.
Set real values in `builds/server/.env`.
<!-- end -->
