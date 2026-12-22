# {{PROJECT_NAME}}

{{PROJECT_DESCRIPTION}}

Guide for coding agents (and a quick map for people). `CLAUDE.md` only
imports this file. Style rules are in [code.md](./code.md).

A local web app in one npm package: the command creates the database if
needed (and helps to install PostgreSQL when there is none), migrates,
serves the API and the UI on the same port and opens the browser. One person uses it, on their own computer, so there is no
login and no accounts. Don't add them unless asked.

## Where things are

```
bin/{{PROJECT_SLUG}}.cjs  what npm runs: checks Node, opens cli.ts
cli.ts                    commands, options, start up, error messages
server/app.ts             Express app, the routes, static files
server/http.ts            who gets in, errors, where it listens
server/env.ts             every environment variable (.env.sample)
server/config.ts          what the first run saved, in ~/.config
server/db.ts              connection, creates the database, migrations
server/console/           the terminal: colors and questions
                          (terminal.ts), doctor (checks.ts), status,
                          installing PostgreSQL, the npm update notice
server/extras.ts          the pieces `umpordez add` brought, if any:
                          what each gives the command is in extra.ts
<!-- if worker -->
server/worker/            the second process: task.ts is what it does,
                          runner.ts when, app.ts its own small API,
                          lock.ts why there is only one, keeper.ts how
                          the site keeps it up, client.ts how to call
                          it, extra.ts what the command gets from it
<!-- end -->
server/routes/<name>.ts   validates with zod, calls the model
server/models/<name>.ts   the only place with queries (Knex)
shared/<name>.ts          types and constants of both sides
migrations/NNNN-x.sql     run once each, in name order, on start
web/src/app.tsx           header and the list of pages
web/src/pages/            one file per page
web/src/hooks/use-*.ts    React Query: one file per resource
web/src/components/       DataTable, Field, SelectField, PageHeader
web/src/components/ui/    shadcn/ui
web/src/i18n/locales/     every text of the UI
<!-- if worker -->
web/src/worker/           its page, its hook and its texts
misc/systemd/             services for the site and the worker (Linux)
<!-- end -->
```

## Commands

```bash
npm run dev         # port {{WEB_PORT}}, reloads server and UI
npm run typecheck && npm run lint && npm test   # before finishing
npm run build       # dist/, what the installed command runs
```

`npm test` needs PostgreSQL, and uses `{{DB_NAME}}_test`. That is why
`npm publish` runs only `typecheck` and `lint` (`prepublishOnly`) and
the build (`prepare`, which `npm install` runs too).

The command itself, from `cli.ts` in dev or `dist/` once built:

| Command | Does |
|---|---|
| `{{PROJECT_SLUG}}` | Opens the database, serves, opens the browser |
| `{{PROJECT_SLUG}} setup` | Only the database: creates, migrates, helps to install |
| `{{PROJECT_SLUG}} status` | Counts from the database, starts nothing; `--json` |
| `{{PROJECT_SLUG}} doctor` | Node, version, database, tables, site; changes nothing; `--json` |
<!-- if worker -->
| `{{PROJECT_SLUG}} worker` | Only the worker, in this terminal, until Ctrl+C |
<!-- end -->

Exit codes: 0 fine, 1 failed, 2 unknown command or option.

## API

JSON, always with `ok`. An error has a `code` from `shared/errors.ts`,
and the UI translates it (`errors.<code>`). `new HttpError(code, status,
detail)` adds the reason in words, shown after the translated text.

| Endpoint | Send | Get |
|---|---|---|
| `GET /api/health` | | `app`, `version`: how `doctor` knows who has the port |
| `GET /api/items` | `search`, `status`, `page`, `limit` | `rows`, `total`, `totalPages`, `counts` by status |
| `POST /api/items` | `name`, `status`, `notes`, `due_on` | `item` |
| `PATCH /api/items/:id` | any of those fields | `item` |
| `DELETE /api/items/:id` | | |
<!-- if worker -->
| `GET /api/worker` | | `up`, `problem`, `running`, `next`, and `run`: the last one, with its `result` or `error` |
| `POST /api/worker/run` | | 202: it started, follow it in `GET /api/worker` |

## The worker

A second process, for what runs with nobody clicking. `{{PROJECT_SLUG}}`
starts it (`Keeper`), checks on it every 15 seconds, starts it again if
it died and replaces it when its code is older than the site's
(`currentBuild()`). Started that way it leaves when the site asks, on
Ctrl+C, or after a minute with no site. `{{PROJECT_SLUG}} worker` runs
one by hand, and that one stays until it is stopped.

There is one per database: it holds a PostgreSQL advisory lock while it
lives (`takePlace()`), and a second one says so and leaves. It listens
on `127.0.0.1:{{WORKER_PORT}}`, or `{{ENV_PREFIX}}_WORKER_PORT`, for
the site and the commands only:

| Endpoint | Does |
|---|---|
| `GET /health` | Who it is: `app`, `build`, `database`, `attached` |
| `GET /state` | `running`, `next`, and `run`, the last one |
| `POST /run` | Starts a run now, or joins the one going; 202 |
| `POST /quit` | Leaves after its run. Only for one the site started |

Each run is a row of `worker_runs`, with what the task returned or the
error; the last 100 are kept. The web app and the commands never call
the worker directly: they go through `server/worker/client.ts`.
<!-- end -->

## Recipes

### Rename items

`items` is an example, meant to become the thing this app manages
(jobs, clients, books…). Before there is data to keep:

1. Rename the files: `shared/`, `server/routes/`, `server/models/`,
   `tests/`, `web/src/pages/`, `web/src/hooks/use-items.ts` and
   `migrations/0001-items.sql`.
2. Replace `items`, `item`, `Item` in them, in `server/app.ts`, in
   `server/console/status.ts` (what `status` counts) and in
   `web/src/app.tsx`. Leave Tailwind's `items-center` alone.
<!-- if worker -->
   The example task reads the table too: `server/worker/task.ts`.
<!-- end -->
3. Change the texts in every file of `web/src/i18n/locales/`.
4. If it already ran, start over: `dropdb {{DB_NAME}}` **erases the
   data**, so ask the owner first.

### Add a field

1. `migrations/0002-item-company.sql`:

   ```sql
   ALTER TABLE items ADD COLUMN company text NOT NULL DEFAULT '';
   ```

2. `company: string` in `ItemInput` (`shared/items.ts`).
3. `company: z.string().trim().max(200)` in `itemInput`
   (`server/routes/items.ts`).
4. In `web/src/pages/items.tsx`: the column, the input, and the field in
   `EMPTY` and in the initial values of the form.
5. Its label under `items`, in every language.

### Add a page

1. `web/src/pages/<name>.tsx`, with a default export.
2. A line in `PAGES` (`web/src/app.tsx`) and its name under `nav`, in
   every language.

A new resource also gets its own `shared/`, migration, model, route and
hook, like `items`, and an `app.use` in `server/app.ts` before the
`/api` one.

`components/page.tsx` has the parts of a page: `PageHeader`, `Section`
(a card), `Columns` (two of them side by side), `Stat` (a number) and
`Tag` (a short fact in color). A page that breaks stops at
`ErrorBoundary`, with the header still there.

### Add a command

1. Its name in `COMMANDS` (`cli.ts`), a line in `help()` and its `if` in
   `main()`. A typo of it is then suggested.
2. `connect()` opens the database, creating what is missing; `peek()` is
   for a command that only reads. What it prints goes through
   `server/console/terminal.ts`: `bold`, `dim`, `mark`, `spin`, `ask`,
   `askSecret`, `confirm`, `choose`.
3. An error someone will run into gets its sentence in `explain()` and
   a row in the README, under "If something breaks".

<!-- if worker -->
### Change what the worker does

1. `runTask()` in `server/worker/task.ts` is the work, and `EVERY` how
   long it waits between runs. It gets the database; anything it throws
   is saved as the `error` of the run.
2. What it returns is `RunResult` (`shared/worker.ts`). Change it there
   and `tsc` shows who reads it: `runText()` in
   `server/worker/extra.ts` (for `status` and `doctor`) and
   `web/src/worker/page.tsx`.
3. Its texts are in `web/src/worker/i18n/locales/`, in every language.
4. Cover it in `tests/worker.test.ts`, which has its own database.

Work that takes long belongs here and not in a route: the route saves
what was asked and the task picks it up.

<!-- end -->
### Add a setting

In the environment: the variable in `server/env.ts` and in
`.env.sample`. Saved on the computer: a field in `server/config.ts`.
Anything else belongs in the database.

## Rules

- A migration that already ran never changes. Add another.
- The server listens only on `127.0.0.1` and checks the `Host` header.
  That is what protects the data without a login: don't open it to the
  network and don't enable CORS.
- Terminal messages are in English; everything in the UI goes through
  `t()`, in every language: {{LOCALE_LIST}}.
- `doctor` and `status` only look: they never create a database, a table
  or a file.
- The Node version is written in three places that a test keeps equal:
  `engines`, `bin/{{PROJECT_SLUG}}.cjs` and `NODE` in
  `server/console/checks.ts`.
- `server/extras.ts`, `web/src/pages/extras.ts` and
  `web/src/i18n/extras.ts` list what `umpordez add` brought, and it
  writes them: leave them, and the `...extras()` that ends each
  language file.
<!-- if worker -->
- The worker listens only on `127.0.0.1`, like the site. Only one runs
  per database: don't work around the lock, make the task do more.
- A run never overlaps another: `Runner` joins the one that is going.
<!-- end -->
- What the UI imports goes in `devDependencies`: Vite bundles it. Only
  what `cli.ts` and `server/` import goes in `dependencies`.

## Template updates

Generated by `umpordez`; `.umpordez/manifest.json` remembers how, so
don't edit it by hand. `umpordez update .` gets template fixes and asks
about files you edited.
