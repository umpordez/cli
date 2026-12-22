# server/

Express + TypeScript + PostgreSQL (Knex). Two HTTP apps sharing
`core/`. Endpoints: [`docs/api.md`](../docs/api.md). Step by step
examples: [`docs/architecture.md`](../docs/architecture.md).

```
server/
├── apps/
│   ├── api/routes/       main API, port {{API_PORT}}, one file per resource
│   ├── site-api/routes/  public API, port {{SITE_API_PORT}}, no login
│   └── shared/           middlewares, buildHandler, shared zod fields,
│                         http.ts (the stack both APIs are built from)
├── core/
│   ├── context.ts        every model, created fresh on each request
│   ├── models/           one class per entity: the only place with SQL
│   ├── errors.ts         ValidationError, NotFoundError…
│   ├── email.ts, s3.ts, oauth.ts, content.ts, logger.ts
│   ├── redact.ts         hides tokens and passwords in the logs
│   ├── env.ts            loads .env, imported first by entry points
│   └── config.ts         checks .env at boot, refuses to start if wrong
├── i18n/locales/         errors, messages and emails in each language
├── emails/               HTML templates (texts come from i18n)
├── migrations/           raw SQL
├── console/tasks/        command line tasks
└── tests/                node:test
```

## Commands

```bash
npm run dev                  # main API, reloads on change
npm run dev:site-api         # public API
npx tsc --noEmit && npm run lint && npm test    # before finishing

npm run migrate:make NAME    # new migration
npm run migrate:latest       # apply
npm run migrate:rollback     # undo the last batch

npm run console                          # list the tasks
npm run console -- --task=seed-admin --email=… --password=…
```

Tests that touch the database use the one in `.env`, migrated. HTTP
tests call `createApp()` with supertest, without a port; import
`#tests/helpers.js` for users that are deleted at the end.

## Life of a request

```
security headers, CORS → context (language, models) → log
  → cookies, json → rate limit (public routes)
  → trySetUserByToken → demandUser → demandAccountAccess → demandAccountRole
  → handler → model → database
  ↘ anything thrown → error-handler: log, translate, answer
```

## Rules

- **Routes are thin:** parse the body with zod, call a model, answer
  `{ ok: true, … }`. No `knex` in a route: write a model method.
- **Imports go one way:** `apps/` imports `core/`, never the reverse;
  the two APIs share only `apps/shared/`; nothing comes from another
  package. Lint refuses the rest
  ([code.md](../code.md#structure)).
- **Wrap handlers with `buildHandler()`.** No try/catch to format
  errors; throw and the error handler does the rest.
- **Throw errors by key**, not by text:
  `throw new NotFoundError('userNotFound')`. The key lives in `errors`
  in every `i18n/locales/*.ts`, and TypeScript rejects unknown ones.
  Same for zod: `z.string('nameRequired' satisfies ErrorKey)`.
- **Other texts** use `req.context.t('messages.x')`, or
  `this.context.t(…)` in a model.
- **Filter by `account_id`** in every query on account data.
- **Check the role, not only the access:** `demandAccountAccess` lets
  any member in. Writes usually need
  `demandAccountRole('owner', 'manager')`.
- **Migrations are raw SQL** (`knex.schema.raw`) and never edited after
  they ran somewhere else.
- **Imports use aliases** (`#core/…`, `#shared/…`, `#api/…`, `#root/…`)
  and end in `.js`, even for `.ts` files. Lint refuses `../../`.
- **Files on S3:** save the key, never the URL. Send
  `generateSignedUrl(key)` to clients.
- **New endpoint?** Add it to `docs/api.md`; `npm test` checks.
- **Public route that writes?** Give it a limit from
  `#shared/middlewares/rate-limit.js`.
- **Never log a token, password or request body.** URLs go through
  `redactUrl()`; the logger hides keys like `password` and `token`.
- **New variable in `.env`?** Add it to `.env.sample`, and to the
  schema in `core/config.ts` when the server can't run without it.
- **`app.ts` only listens.** The app is built in `create-app.ts`;
  both APIs share the stack in `apps/shared/http.ts`.

## Login

One JWT, two ways to send it, both read by `try-set-user-by-token`:

- **Browsers:** `auth_token`, an httpOnly cookie.
- **Mobile apps:** `Authorization: Bearer <token>`, plus a refresh token
  that works once: each use returns a new pair.

Refresh and reset tokens are saved hashed (sha256). Resetting or
changing a password calls `auth.revokeSessions()`: refresh tokens are
deleted and older JWTs are refused.

## Routes used only by the full mobile app

`backup.ts`, `content.ts`, `iap.ts` and `health.ts`. Without that app
you can delete them, their lines in `routes/index.ts` and their
sections in `docs/api.md`.

`core/iap-verify.ts` is a stub that approves every purchase and refuses
to run in production: implement it before selling anything.
