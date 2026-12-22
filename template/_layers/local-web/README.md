# {{PROJECT_NAME}}

{{PROJECT_DESCRIPTION}}

A web app that runs on your computer, with the data in your PostgreSQL.
No login, no cloud: one command opens it in the browser.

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
<!-- if worker -->
{{PROJECT_SLUG}} worker         only the worker, in this terminal
<!-- end -->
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
<!-- if worker -->
| The worker did not start | The reason is in `~/.config/{{PROJECT_SLUG}}/worker.log` |
| Port {{WORKER_PORT}} is taken | The worker needs it: set `{{ENV_PREFIX}}_WORKER_PORT` to a free one |
| There is already a worker for this database | One is enough. If it is on another port, set `{{ENV_PREFIX}}_WORKER_PORT` to it |
<!-- end -->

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

<!-- if worker -->
## The worker

What has to happen with nobody clicking runs in a second process, the
worker. `{{PROJECT_SLUG}}` starts it, starts it again if it dies,
replaces it after an update and takes it along on Ctrl+C. There is
only one per database, on port {{WORKER_PORT}}, which only this
computer reaches.

It comes with one example task: every 5 minutes it counts the items
past their due date. The Worker page shows the last run and has a
"Run now" button; `{{PROJECT_SLUG}} status` and `doctor` say the same.

To keep both running after a reboot, on Linux,
[misc/systemd/](./misc/systemd/) has one service for the site and one
for the worker, with the steps at the top of each file.

<!-- end -->
## What was created

| Path | What it is |
|---|---|
| `bin/` | What npm runs: checks the Node version, opens `cli.ts` |
| `cli.ts` | The commands and their options |
| `server/` | API (Express): `routes/` check the data, `models/` query it |
| `server/console/` | The terminal: colors, questions, `doctor`, `status` |
<!-- if worker -->
| `server/worker/` | The second process: `task.ts` is what it does |
| `misc/systemd/` | Services to keep it running on Linux |
<!-- end -->
| `web/` | The UI (React, Tailwind) |
| `shared/` | Types and statuses used by both |
| `migrations/` | The tables, in `.sql` files that run once each |
| `tests/` | API tests on the database `{{DB_NAME}}_test`, and the terminal |

Languages: {{LOCALE_LIST}}.

It comes with one example, `items`: name, status, due date and notes,
with search and filters. [AGENTS.md](./AGENTS.md) shows how to turn it
into what you need.

## Make it yours

| I want to… | Go to |
|---|---|
| Rename items, add a field or a page | [AGENTS.md](./AGENTS.md#recipes) |
| Change the statuses | `shared/items.ts`, then `tsc` shows the rest |
<!-- if worker -->
| Change what runs on its own | `server/worker/task.ts`, and [AGENTS.md](./AGENTS.md#change-what-the-worker-does) |
<!-- end -->
| Change the texts | `web/src/i18n/locales/` |
| Change the colors | `web/src/index.css` |
| Add a language | `umpordez add <code>`; `umpordez add` lists them |
| Change the domain, name, color… | `umpordez set <key> <value>`; `umpordez set` lists them |
| Get template fixes | `umpordez update .`, files you edited are kept |

## Backup

```bash
pg_dump {{DB_NAME}} > backup.sql
```

The address of a database picked on the first run is saved in
`~/.config/{{PROJECT_SLUG}}/config.json`, which only your user reads.
