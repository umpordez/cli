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
<!-- if mcpServer -->
| `mcp/` | MCP server: tools, a resource and a prompt for AI apps, over stdio and HTTP | [MCP server](#mcp-server) |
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

## MCP server

`mcp/` is what AI apps (Claude, ChatGPT, Cursor…) can do with
{{PROJECT_NAME}}, over the [Model Context Protocol](https://modelcontextprotocol.io).
One registry, two transports: stdio, for an app that runs the command
`{{PROJECT_SLUG}}-mcp`, and Streamable HTTP at `/mcp`.

```bash
cd mcp
npm run dev          # HTTP on 127.0.0.1:{{MCP_PORT}}, restarts on change
npm run build        # dist/, what the command runs
npm start            # stdio, as an AI app starts it
npm run start:http   # HTTP, built
npm run typecheck && npm run lint && npm test
```

### Use it from an AI app

`./install.sh` built it. `npm link` in `mcp/` gives the command, and
`{{PROJECT_SLUG}}-mcp --help` says the same as here.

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

**An app that connects to an address** (Streamable HTTP): start it
with `npm run start:http`, then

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

or `claude mcp add --transport http {{PROJECT_SLUG}} http://127.0.0.1:{{MCP_PORT}}/mcp`.
The `headers` line is for when a token is set.

### How it is organized

```
src/main.ts               the command: flags, .env, which transport
src/app.ts                the server: name, version, the registry
src/registry.ts           every tool, resource and prompt, one line each
src/config.ts             the environment, parsed with zod
src/http-server.ts        node:http over protocol/http.ts, from the config
src/errors.ts             ToolError and the one line a model reads
src/untrusted.ts          marks a text that came from outside
src/logger.ts             stderr only, secrets redacted
src/protocol/             MCP itself: JSON-RPC, stdio, HTTP. Only zod
src/services/             what tools read from: files, an API
src/tools/<name>/         tool.ts (schemas + handler) and tool.test.ts
src/tools/kit.ts          all a tool imports from outside its folder
src/tools/testing.ts      helpers of the tool tests
src/resources/, prompts/  one file each
tests/                    an MCP client over stdio and HTTP, the HTTP rules
notes/                    the example data of the example tools
```

### Add a tool

1. Copy a folder of `src/tools/`. `count_words` is pure, `find_notes`
   reads through a service, `read_note` also fails with a `ToolError`
   and marks what it read with `untrusted()`.
2. In `tool.ts`: `name` (snake_case), `about` (for a model that never
   saw this server: what it does, when to use it, what comes back, what
   comes next), `input` and `output` as zod schemas, `run`. `changes:
   true` on a tool that writes: clients are told it is not read-only,
   and changes run one after the other.
3. Add it to `tools` in `src/registry.ts`. That is the one line.
4. `tool.test.ts` next to it. `tests/e2e.test.ts` then checks it as
   an MCP client sees it: a name, both schemas, a description.

A tool gets what it needs as arguments of its factory
(`findNotes(notes)`), built once in `makeRegistry()`. What two tools
need is a service in `src/services/`, exported as a type from
`src/tools/kit.ts`. A resource is a file in `src/resources/` and a
prompt one in `src/prompts/`, each with its line in the registry. The
three examples and `notes/` are there to be deleted.

### HTTP

Closed with nothing set: it listens on 127.0.0.1, refuses a `Host` that
is not this computer (DNS rebinding) and an `Origin` of another site,
reads only `application/json` up to 1 MB, sends no CORS header, and
`GET /health` says `{ ok, app }` and nothing else.

| Variable | Default | What it does |
|---|---|---|
| `{{ENV_PREFIX}}_MCP_HOST` | `127.0.0.1` | Where it listens. Anything else needs the token, or it does not start |
| `{{ENV_PREFIX}}_MCP_PORT` | `{{MCP_PORT}}` | The port |
| `{{ENV_PREFIX}}_MCP_TOKEN` | none | 32+ characters (`openssl rand -hex 32`). With it, `/mcp` needs `Authorization: Bearer <token>`, compared in constant time |
| `{{ENV_PREFIX}}_MCP_ALLOWED_HOSTS` | none | Host names it also answers on, with commas: the domain a proxy serves it under |
| `{{ENV_PREFIX}}_MCP_ALLOWED_ORIGINS` | none | Browser origins that may call it, with commas. Only these get CORS headers |
| `{{ENV_PREFIX}}_MCP_MAX_BODY_KB` | `1024` | The longest request |
| `{{ENV_PREFIX}}_MCP_NOTES_DIR` | `notes` | The folder of the example tools |
| `{{ENV_PREFIX}}_MCP_LOG_LEVEL` | `info` | `debug`, `info`, `warn` or `error`, on stderr |

They are read from the environment, then from `mcp/.env`. To serve
other machines, keep it on 127.0.0.1 behind a proxy that does TLS, set
the token and the proxy's domain in `ALLOWED_HOSTS`. Each request is
answered with JSON and nothing is kept between two of them: there is
no stream and no session to end.
<!-- end -->
<!-- if mcpApi -->

### The project's data

`mcp/` never imports `server/`: a tool reaches the data through the
API, as the apps do. `src/services/api.ts` calls the public API
(`server/apps/site-api/`, at `{{ENV_PREFIX}}_MCP_API_URL`, by default
`http://localhost:{{SITE_API_PORT}}`), and `api_status` is the example.
So a tool over a table is an endpoint there first, then
`api.get('/site/…')` parsed with zod here. What a person wrote in a row
comes back through `untrusted()`.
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
