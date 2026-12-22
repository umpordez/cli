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
<!-- if mcpServer -->
The MCP server runs on http://127.0.0.1:{{MCP_PORT}}/mcp, and
[Use it from an AI app](#use-it-from-an-ai-app) has what to paste.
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
<!-- if mcpServer -->
| `mcp/` | MCP server: tools, a resource and a prompt for AI apps, over stdio and HTTP | [AGENTS.md](./mcp/AGENTS.md) |
<!-- end -->
<!-- if fullApp -->
| `mobile/{{PROJECT_SLUG}}/` | Expo app: onboarding, login, offline SQLite, backup, notifications | [README.md](./mobile/{{PROJECT_SLUG}}/README.md) |
<!-- end -->
<!-- if localApp -->
| `mobile/{{PROJECT_SLUG}}/` | Expo app that works offline, data in SQLite on the device | [README.md](./mobile/{{PROJECT_SLUG}}/README.md) |
<!-- end -->
<!-- if mobile -->
| `scripts/` | Run on a device, icons, version bump, open the database | [docs/scripts.md](./docs/scripts.md) |
<!-- end -->
<!-- if deploy !mobile -->
| `scripts/` | `setup.sh` and `deploy.sh`, for the production server | [docs/deploy.md](./docs/deploy.md) |
<!-- end -->
<!-- if deploy -->
| `misc/` | nginx, systemd and log rotation, for production | [docs/deploy.md](./docs/deploy.md) |
<!-- end -->

<!-- if !mcpOnly -->
Languages: {{LOCALE_LIST}}, in every app.
<!-- end -->
<!-- if mcpServer -->

## Use it from an AI app

`mcp/` is an [MCP](https://modelcontextprotocol.io) server: Claude,
ChatGPT, Cursor and any other app that speaks it get its tools. Build
it once, which `./install.sh` already did:

```bash
cd mcp
npm run build && npm link     # gives the command {{PROJECT_SLUG}}-mcp
{{PROJECT_SLUG}}-mcp --help
```

**An app that runs a command** (Claude Desktop, Claude Code, Cursor):
in its MCP settings,

```json
{
    "mcpServers": {
        "{{PROJECT_SLUG}}": { "command": "{{PROJECT_SLUG}}-mcp" }
    }
}
```

Claude Code has a command for it:
`claude mcp add {{PROJECT_SLUG}} -- {{PROJECT_SLUG}}-mcp`. With no
`npm link`, the command is `node` and the args are the full path of
`mcp/bin/{{PROJECT_SLUG}}-mcp.cjs`. Variables go in an `env` object next
to `command`, or in `mcp/.env`.

**An app that connects to an address** (Streamable HTTP):

```bash
cd mcp && npm run start:http    # http://127.0.0.1:{{MCP_PORT}}/mcp
```

```json
{
    "mcpServers": {
        "{{PROJECT_SLUG}}": {
            "type": "http",
            "url": "http://127.0.0.1:{{MCP_PORT}}/mcp",
            "headers": { "Authorization": "Bearer <the token>" }
        }
    }
}
```

`claude mcp add --transport http {{PROJECT_SLUG}} http://127.0.0.1:{{MCP_PORT}}/mcp`
does the same. Only this computer gets there, and the `headers` line is
for when `{{ENV_PREFIX}}_MCP_TOKEN` is set. To serve it to other
machines, `mcp/.env` takes a token (required then), the host names it
answers on and the browser origins allowed: `mcp/AGENTS.md` has the
list. `GET /health` says it is up.
<!-- end -->

## Documentation

Everything is in **[docs/](./docs/README.md)**, and that page is the
index. The ones you will open first:

- **[docs/product.md](./docs/product.md)**: what this is and who it is
  for. Fill it in before the first feature.
<!-- if server -->
- **[docs/architecture.md](./docs/architecture.md)**: how the code is
  organized and how to add a feature, step by step.
- **[docs/api.md](./docs/api.md)**: every endpoint, with request and
  response.
<!-- end -->
<!-- if deploy -->
- **[docs/deploy.md](./docs/deploy.md)**: the first deploy and every
  one after.
<!-- end -->
<!-- if mobile -->
- **[docs/mobile.md](./docs/mobile.md)**: the app, from the first build
  to a release.
<!-- end -->
<!-- if storeKit -->
- **[docs/store.md](./docs/store.md)** and
  **[docs/releases/](./docs/releases/README.md)**: the store listing,
  and a go/no-go checklist for the first release.
<!-- end -->
- **[code.md](./code.md)**: code standards.
- **[AGENTS.md](./AGENTS.md)**: the guide for Claude and other coding
  agents. Each app has its own next to the code.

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
<!-- if mcpServer -->
| Add a tool for AI apps | [mcp/AGENTS.md](./mcp/AGENTS.md#add-a-tool) |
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
umpordez add server|admin|site|mobile|store|mcp
umpordez update .     # get fixes from newer template versions
```
<!-- if deploy -->

## Production

```bash
umpordez build . ../builds      # compile and push, on your machine
./scripts/setup.sh              # on the server, once: nginx, certificate, units
./scripts/deploy.sh             # on the server: pull, install, restart, check
```

The first deploy step by step, production values, going back to a
build and what to do when it does not come up:
[docs/deploy.md](./docs/deploy.md).
<!-- end -->
