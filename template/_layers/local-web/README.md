# {{PROJECT_NAME}}

{{PROJECT_DESCRIPTION}}

A web app that runs on your computer, with the data in your PostgreSQL.
No login, no cloud: one command opens it in the browser.

What comes next is in [ROADMAP.md](./ROADMAP.md), what shipped in
[CHANGELOG.md](./CHANGELOG.md), and the rules for writing code here in
[AGENTS.md](./AGENTS.md).

## Run it

Needs Node 22.12+ and PostgreSQL running locally.

```bash
npm install     # builds it too
npm run dev     # http://localhost:{{WEB_PORT}}, reloads as you edit
```

The first run creates the database `{{DB_NAME}}` and its tables. With no
PostgreSQL to open, it offers to start it, install it (Homebrew or apt)
or run it in Docker, and shows each command before running it.

It connects like `psql` does: your system user, on localhost. Another
login or server goes in `--db` or in an environment variable:

```bash
export {{ENV_PREFIX}}_DATABASE_URL=postgres://user:password@localhost/{{DB_NAME}}
```

[.env.sample](./.env.sample) has every variable; copy it to `.env`.
All are optional, and a variable the shell already has wins over the
file. `{{ENV_PREFIX}}_PORT` is the port of the site, `DEBUG=1` shows the
whole error, and in the log the requests left out of it: the health
checks and the files of the pages.

## Use it as a command

```bash
npm link                  # once
{{PROJECT_SLUG}}          # from any folder: starts and opens the browser
```

```
{{PROJECT_SLUG}}                open the app
{{PROJECT_SLUG}} setup          get the database ready, and open nothing
{{PROJECT_SLUG}} status         where things stand, with nothing started
{{PROJECT_SLUG}} doctor         checks all that it needs, and changes nothing
{{PROJECT_SLUG}} site           only the site, in this terminal <!-- if worker -->
{{PROJECT_SLUG}} worker         only the worker, in this terminal <!-- if worker -->
{{PROJECT_SLUG}} mcp            for your AI app: see "Use it from your AI app" <!-- if mcp -->
{{PROJECT_SLUG}} tunnel         ChatGPT and claude.ai in the browser get here <!-- if mcp -->
{{PROJECT_SLUG}} --port 6000    use another port
{{PROJECT_SLUG}} --db <url>     use another PostgreSQL
{{PROJECT_SLUG}} --no-open      don't open the browser
```

`status` and `doctor` take `--json`, for a script to read. It leaves
with 0 when all went well, 1 when something failed and 2 for a command
or option that does not exist.

After changing the code, `npm run build` again.

### If something breaks

| It says | Do this |
|---|---|
| Anything you don't understand | `{{PROJECT_SLUG}} doctor` checks each part and says how to fix it |
| PostgreSQL is not answering | Run `{{PROJECT_SLUG}} setup` in a terminal, not from a script, and pick one of the options |
| Port {{WEB_PORT}} is in use | It is probably already open. If not, use `--port 6000` |
| It has not run with this database yet | Run `{{PROJECT_SLUG}}` once: it creates the tables |
| PostgreSQL did not allow it | Your user has to own the database: `createdb {{DB_NAME}}`, or another one with `--db` |
| The worker did not start | The reason is in the terminal, in the lines with `[worker]` <!-- if worker --> |
| Port {{WORKER_PORT}} is taken | The worker needs it: set `{{ENV_PREFIX}}_WORKER_PORT` to a free one <!-- if worker --> |
| There is already a worker for this database | One is enough. If it is on another port, set `{{ENV_PREFIX}}_WORKER_PORT` to it <!-- if worker --> |
| Your AI app does not see {{PROJECT_SLUG}} | Run `{{PROJECT_SLUG}} mcp --help`: it has what to paste, and `{{PROJECT_SLUG}}` has to have run once <!-- if mcp --> |
| Port {{MCP_PORT}} is in use | `mcp --http` and `tunnel` need it, one at a time: set `{{ENV_PREFIX}}_MCP_PORT` to a free one <!-- if mcp --> |

`DEBUG=1` shows the whole error.

### Publish it

To run it with `npx {{PROJECT_SLUG}}` on any machine:

```bash
npm test          # needs PostgreSQL, so publishing does not run it
npm publish       # checks types and lint, builds, sends the code
```

It never sends your data. The name has to be free on npm; change `name`
in `package.json` if it isn't, and add your `license` and `repository`
there.

Once it comes from npm, it asks there once a day if there is a newer
version, and says so when it opens. `{{ENV_PREFIX}}_NO_UPDATE_CHECK=1`
turns that off.

To publish a version on GitHub too, once its commit is pushed:

```bash
umpordez release github   # the newest version of CHANGELOG.md
```

It pushes the tag `v<version>`, creating it when there is none, and
creates the release with the section of that version in
[CHANGELOG.md](./CHANGELOG.md) as the description. It needs `gh`
installed and logged in (`gh auth login`). `--dry` only shows what it
would do, and `scripts/github-release.mjs --help` has the rest.

<!-- if worker -->
## The worker

What has to happen with nobody clicking runs in a second process, the
worker. `{{PROJECT_SLUG}}` starts the site and the worker side by
side, shows what both do in the same terminal, starts the worker again
if it dies and stops both on Ctrl+C. There is only one per database, on port {{WORKER_PORT}}, which only this
computer reaches.

It comes with one example task: every 5 minutes it counts the items
past their due date. The Worker page shows the last run and has a
"Run now" button; `{{PROJECT_SLUG}} status` and `doctor` say the same.

To keep both running after a reboot, on Linux, `misc/systemd/` has a
service for the site and one for the worker. With
`npm install -g {{PROJECT_SLUG}}` done and the variables of
`.env.sample` saved as `~/.config/{{PROJECT_SLUG}}/env`:

```bash
cp misc/systemd/*.service ~/.config/systemd/user/
systemctl --user daemon-reload
systemctl --user enable --now {{PROJECT_SLUG}} {{PROJECT_SLUG}}-worker
journalctl --user -u {{PROJECT_SLUG}} -f
```

Each one restarts without the other.

<!-- end -->
<!-- if mcp -->
## Use it from your AI app

{{PROJECT_NAME}} speaks [MCP](https://modelcontextprotocol.io), so the
AI app you already use (Claude, ChatGPT, Cursor, Gemini CLI and others)
can work on it: "what is due this week?", "add what this email asks of
me", "mark the one about Sam as done". It finds your items, adds and
changes them. It deletes nothing.

Most apps run a command. In the MCP settings of yours:

```json
{
    "mcpServers": {
        "{{PROJECT_SLUG}}": { "command": "{{PROJECT_SLUG}}", "args": ["mcp"] }
    }
}
```

The command is the one `npm link` gives; `{{PROJECT_SLUG}} mcp --help`
has what to use without it. Some apps have a command for it, like
`claude mcp add {{PROJECT_SLUG}} -- {{PROJECT_SLUG}} mcp`.

For an app that connects to an address, leave this running and give it
`http://127.0.0.1:{{MCP_PORT}}/mcp`:

```bash
{{PROJECT_SLUG}} mcp --http
```

Only your computer gets there. ChatGPT and claude.ai in the browser run
on someone else's servers, and for them there is:

```bash
{{PROJECT_SLUG}} tunnel
```

It asks which way the first time: the tunnel of OpenAI (only ChatGPT,
no public address), a server of yours over ssh, or Pinggy to try it
now. Nothing to install and no port to open. Every way with a public
address has a login: pick OAuth in the app and type the code of the
terminal. The app only reads, unless you check the box to let it change
things; `--read-only` takes the box away. `--forget` disconnects every
app. `{{PROJECT_SLUG}} tunnel --help` has all of it.

The "Your AI app" page has the same to copy, says if the address is
on, and lists what the AI app can do.

<!-- end -->
## How it is built

One npm package: the command creates the database if needed, migrates,
serves the API and the UI on the same port and opens the browser. One
person uses it, on their own computer, so there is no login and there
are no accounts.

```
bin/{{PROJECT_SLUG}}.cjs  what npm runs: checks Node, opens cli.ts
cli.ts                    commands, options, start up, error messages
server/core/              what every app of it shares: env.ts (every
                          environment variable, .env.sample), config.ts
                          (what the first run saved, in ~/.config),
                          db.ts (creates the database, migrations),
                          errors, logger, redact
server/core/models/       one file each: the only place with queries
server/apps/api/          the site: app.ts is Express, the routes and
                          the static files
server/apps/api/routes/   validates with zod, calls the model
server/apps/shared/       who gets in, errors, the line each request
                          leaves in the log, zod schemas
server/apps/worker/       the second process: task.ts is what it does, <!-- if worker -->
                          runner.ts when, lock.ts why there is only one <!-- if worker -->
server/apps/mcp/          the MCP server: tools.ts is what an AI can do <!-- if mcp -->
                          here, app.ts picks stdio or HTTP, prompts.ts <!-- if mcp -->
                          is what the AI is told, runtime/ is the <!-- if mcp -->
                          official SDK put to use (the same files in <!-- if mcp -->
                          every project), tunnel.ts is the way in from <!-- if mcp -->
                          outside <!-- if mcp -->
server/console/           the terminal: colors and questions, doctor,
                          status, installing PostgreSQL, the npm notice
server/launch.ts          starts the apps of the project side by side
server/extras.ts          the pieces `umpordez add` brought, if any
shared/<name>.ts          types and constants of both sides
migrations/NNNN-x.sql     run once each, in name order, on start
web/src/app.tsx           header and the list of pages
web/src/pages/            one file per page
web/src/hooks/use-*.ts    React Query: one file per resource
web/src/components/       DataTable, Field, SelectField, PageHeader
web/src/components/ui/    shadcn/ui
web/src/i18n/locales/     every text of the UI
web/src/worker/           its page, its hook and its texts <!-- if worker -->
misc/systemd/             services for the site and the worker (Linux) <!-- if worker -->
web/src/mcp/              "Your AI app": its page, its hook, its texts <!-- if mcp -->
tests/                    API tests on `{{DB_NAME}}_test`, and the terminal
```

```bash
npm run dev         # port {{WEB_PORT}}, reloads server and UI
npm run typecheck && npm run lint && npm test
npm run build       # dist/, what the installed command runs
```

Languages: {{LOCALE_LIST}}. It comes with one example, `items`: name,
status, due date and notes, with search and filters.

The API answers JSON, always with `ok`. An error has a `code` from
`shared/errors.ts`, which the UI translates (`errors.<code>`).

| Endpoint | Send | Get |
|---|---|---|
| `GET /api/health` | | `app`, `version`: how `doctor` knows who has the port |
| `GET /api/items` | `search`, `status`, `page`, `limit` | `rows`, `total`, `totalPages`, `counts` by status |
| `POST /api/items` | `name`, `status`, `notes`, `due_on` | `item` |
| `PATCH /api/items/:id` | any of those fields | `item` |
| `DELETE /api/items/:id` | | |
| `GET /api/mcp` | | The `tools` an AI app gets, the `port` of `mcp --http` and whether it is `up` <!-- if mcp --> |
| `GET /api/worker` | | `up`, `problem`, `running`, `next`, and `run`: the last one <!-- if worker --> |
| `POST /api/worker/run` | | 202: it started, follow it in `GET /api/worker` <!-- if worker --> |

<!-- if worker -->

The worker holds a PostgreSQL advisory lock while it lives, so a second
one says so and leaves. `server/launch.ts` starts it next to the site,
and again 5 seconds after it dies. It listens
on `127.0.0.1:{{WORKER_PORT}}` (`GET /health`, `GET /state`,
`POST /run`) for the site and the commands only, which go
through `server/apps/worker/client.ts`. Each run is a row of `worker_runs`;
the last 100 are kept.

<!-- end -->
<!-- if mcp -->

The MCP server gives the AI app the tools of `server/apps/mcp/tools.ts`, what
`GUIDE` tells it and the `STARTERS` (`server/apps/mcp/prompts.ts`). Over
stdio only the protocol goes to the output; `--http` answers
`POST /mcp` on `127.0.0.1:{{MCP_PORT}}` and checks `Host` and `Origin`.
It is up whatever the state of the database, which it never creates:
a tool that fails answers with why and what to do next. The protocol
is the official SDK (`@modelcontextprotocol/server`), for the AI apps of
the 2026-07-28 version and of the ones before: `server/apps/mcp/runtime/`
turns the tools into its server.

`tunnel` serves the same on that port, for the outside: every call to
`/mcp` needs a token, which an app gets by OAuth with the code of the
terminal (`server/apps/mcp/runtime/tunnel/`). With `--via openai` nothing
listens: it asks OpenAI for the calls. The tokens are kept hashed in
`~/.config/{{PROJECT_SLUG}}/tunnel`, readable only by you.

<!-- end -->

## Make it yours

| I want to… | Do this |
|---|---|
| Rename `items` (jobs, clients, books…) | Rename the files in `shared/`, `server/apps/api/routes/`, `server/core/models/`, `tests/`, `web/src/pages/`, `web/src/hooks/` and the migration; replace `items`, `item`, `Item` in them, in `server/apps/api/app.ts`, `server/apps/shared/schemas.ts`, `server/console/status.ts` and `web/src/app.tsx`; change the texts. `dropdb {{DB_NAME}}` to start over erases the data |
| Add a field | A new migration (`ALTER TABLE … ADD COLUMN`), the field in `shared/items.ts`, in the zod schema of `server/apps/shared/schemas.ts`, in `web/src/pages/items.tsx` and its label in every language |
| Add a page | `web/src/pages/<name>.tsx` with a default export, a line in `PAGES` (`web/src/app.tsx`), its name under `nav`. A new resource also gets its `shared/`, migration, model, route and hook, like `items` |
| Add a command | Its name in `COMMANDS` (`cli.ts`), a line in `help()`, its `if` in `main()`. An error someone will run into gets a sentence in `explain()` and a row under "If something breaks" |
| Add a setting | In the environment: `server/core/env.ts` and `.env.sample`. Saved on the computer: `server/core/config.ts`. Anything else belongs in the database |
| Change the statuses | `shared/items.ts`, then `tsc` shows the rest |
| Change what runs on its own | `runTask()` and `EVERY` in `server/apps/worker/task.ts`; what it returns is `RunResult` (`shared/worker.ts`); cover it in `tests/worker.test.ts` <!-- if worker --> |
| Let the AI do one more thing | One entry in `makeTools` (`server/apps/mcp/tools.ts`): `name`, `about` (all the AI knows of it), `input` (zod), `run`, and `changes: true` when it writes. Its text under `tools` in `web/src/mcp/i18n/locales/` <!-- if mcp --> |
| Change the texts, the colors | `web/src/i18n/locales/`, `web/src/index.css` |
| Add a language | `umpordez add <code>`; `umpordez add` lists them |
| Change the name, color… | `umpordez set <key> <value>`; `umpordez set` lists them |

## Backup

```bash
pg_dump {{DB_NAME}} > backup.sql
```

The address of a database picked on the first run is saved in
`~/.config/{{PROJECT_SLUG}}/config.json`, which only your user reads.
