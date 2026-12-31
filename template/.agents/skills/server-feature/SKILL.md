---
name: server-feature
description: The rules of the server and the order to build a feature in it. Use before changing anything in server/, such as an endpoint, a model, a table, a migration, a permission, an email, an upload, a console task or an .env variable.
---

# Work in the server

An app in `server/apps/` is thin: it speaks HTTP. `server/core/` is the
business: models, database, email, files. What a second app would need
too goes in `server/core/`, once.

## The order

Read [Add a feature](../../../README.md#add-a-feature) first: it names
each step, the file to copy and what is already there to use. Open only
that section. The examples to copy whole are
`server/core/models/account.ts` and `server/apps/api/routes/account.ts`.

Table, model, Context, error keys, route, its row in the API table,
test. Each step can be checked before the next: migrate and roll back,
then call the model from a test, then the route.

## Routes

- A handler parses with zod, calls one model method and answers
  `{ ok: true, … }`. No `knex` in it: write a model method.
- Wrap it with `buildHandler()`. No try/catch to format errors: throw,
  and the error handler does the rest.
- Reuse the fields of `server/apps/shared/schemas.ts` (`nameField`,
  `emailField`, `pageQuery`, `uuidParam()`), and read who is calling
  with `signedIn()` and `accountOf()`.
- A public route that writes gets a rate limit.
- A new endpoint is a row in the API table of `README.md`, and
  `npm test` compares the two.
- `app.ts` only listens. The app is built in `create-app.ts`.

## Who may do it

- Every query on account data filters by `account_id`, also when the id
  of the row is known: an id in a URL proves nothing.
- `demandAccountAccess` lets any member in. A write usually needs
  `demandAccountRole('owner', 'manager')`.
- Test it with someone of another account and with a role that is too
  low, as in `server/tests/api/permissions.test.ts`.

## Errors and texts

- Throw by key: `throw new NotFoundError('userNotFound')`. The key
  lives under `errors` in every `server/i18n/locales/` file, and
  TypeScript refuses an unknown one. In zod:
  `z.string('nameRequired' satisfies ErrorKey)`.
- Any other text is `req.context.t()`, or `this.context.t()` in a model.

## Database

- SQL lives only in `server/core/models/`. Values are parameters, never
  glued into the text.
- The condition goes in the `UPDATE` or the `DELETE` itself, never in a
  `SELECT` before it: two requests may arrive together.
- A method of a model does one job, with plain arguments. It returns
  what someone reads, and does not query again what the caller has.
- `JOIN … ON`, with the condition next to the table it joins.
- A migration is raw SQL and is never edited after it ran somewhere
  else: write another.
- Every table has `id` (UUID), `utc_created_on` and `utc_updated_on`.
  Account data has `account_id`, with a foreign key and an index.
- The old code still runs while a deploy migrates. Add a column first,
  and drop the old one in a later version.
- Two writes that only make sense together go in
  `req.context.knexTransaction()`. An email or an upload stays out of it.
- A console task, or anything that is called again after a failure, can
  run twice and can stop in the middle. It looks at what is there and
  does only what is missing.

## Secrets and files

- Never log a token, a password or a body. A URL goes through
  `redactUrl()`.
- A call to another service over HTTP is already in the log
  (`server/core/outgoing-log.ts`). One that is not HTTP, as an email,
  writes its own line, with how long it took.
- Passwords with bcrypt, logins in httpOnly cookies, one-time tokens
  saved as a hash.
- S3 files are private: save the key, send a signed URL. An upload has
  a list of types and a maximum size.
- A new variable goes in `server/.env.sample`, and in the schema of
  `server/core/config.ts` when the server cannot run without it.
