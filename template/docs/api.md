# API reference

| API | Base URL | Who calls it |
|---|---|---|
| Main | `http://localhost:{{API_PORT}}` | admin webapp and mobile app |
| Public | `http://localhost:{{SITE_API_PORT}}` | the site, anyone |

Every endpoint of both is here; `npm test` in `server/` fails when one
is missing. The code is in `server/apps/*/routes/`, one file per
section.

## Basics

**Try it**

```bash
TOKEN=$(curl -s localhost:{{API_PORT}}/api/login \
    -H 'Content-Type: application/json' \
    -d '{"email":"{{ADMIN_EMAIL}}","password":"<see seed.sh>"}' \
    | node -pe 'JSON.parse(require("fs").readFileSync(0)).token')

curl localhost:{{API_PORT}}/api/auth -H "Authorization: Bearer $TOKEN"
```

**Login.** Browsers get an httpOnly cookie (`auth_token`) and only need
`credentials: 'include'`. Apps send `Authorization: Bearer <token>`.

**Who can call** (the Access column):

| Access | Means |
|---|---|
| public | No login |
| user | Signed in |
| member | Signed in and part of `:accountId` |
| manager | Member with the role `manager` or `owner` |
| owner | Member with the role `owner` |
| admin | `users.role = 'admin'`; also passes as owner of any account |

**Language.** Send `Accept-Language`; messages and emails come in it.
Available: {{LOCALE_LIST}}.

**Success** is always `{ "ok": true, … }`. The tables below list only
what comes besides `ok`.

**Errors** carry a status, a stable `code` to use in code and a
translated `message` to show:

```json
{ "ok": false, "code": "emailInUse", "message": "This email is already in use" }
```

| Status | When |
|---|---|
| 400 | Invalid data. From a form, `code` is `fieldInvalid` and `errors` lists `{ field, message }` |
| 401 | Not signed in, or wrong password |
| 403 | Signed in, but not allowed |
| 404 | Not found |
| 409 | Conflict, like a repeated email |
| 413 | Body over 10 MB (`payloadTooLarge`) or file over the limit of its route (`fileTooLarge`) |
| 429 | Too many attempts (`tooManyRequests`); the `Retry-After` header has the seconds to wait |
| 500 | Our fault (`internal`); details only in the server log |
| 503 | The database doesn't answer (`databaseDown`) |

All the codes: `errors` in `server/i18n/locales/`.

**Lists** take `?page=1&limit=20&search=` (`limit` up to 100) and
answer `rows`, `total`, `page`, `limit` and `totalPages`.

**Types used below**

```ts
User    = { id, name, email, role: 'admin' | 'user', avatar_url: string | null }
Account = { id, name, status: 'active' | 'inactive' | 'suspended' }
Tokens  = { token, refreshToken }
```

## Status

`routes/status.ts`

| Endpoint | Access | Send | Get |
|---|---|---|---|
| `GET /api/status` | public | | 200 when the API and its database answer, 503 when the database doesn't. For uptime monitors |

## Login and signup

`routes/auth.ts`

| Endpoint | Access | Send | Get |
|---|---|---|---|
| `POST /api/login` | public | `email`, `password` | `user: User`, `Tokens`, cookie |
| `POST /api/signup` | public | `email`, `password` (6+), `name`, `account_name?` | `user`, `account: Account`, `Tokens`, cookie |
| `POST /api/logout` | public | `refreshToken?` | clears the cookie, revokes the token |
| `POST /api/auth/refresh` | public | `refreshToken` | `user`, `Tokens` |
| `POST /api/forgot-password` | public | `email` | `message`; same answer when the email doesn't exist |
| `GET /api/reset-password/:token` | public | | `ok: false` when expired or used |
| `POST /api/reset-password/:token` | public | `password` (6+) | `message` |

- **Signup with an email that already has a user** creates a new account
  for it and answers `existingUser: true` and a `message`, without
  signing in.
- **A refresh token works once.** Save the new pair right away, and
  share one refresh between simultaneous requests.
- **A new password signs the user out everywhere.** After a reset or a
  change, older tokens and refresh tokens answer 401.
- **Limits**, in `apps/shared/middlewares/rate-limit.ts`. Past one, the
  answer is 429:

| Endpoint | Per IP | Per email |
|---|---|---|
| login, wrong passwords only | 20 a minute | 5 a minute |
| signup | 10 an hour | 5 an hour |
| forgot-password | 5 a minute | 5 an hour |
| reset-password | 10 a minute | |
| refresh, Apple and Google | 60 a minute | |
| change-password | 5 a minute per user | |

### Apple and Google

| Endpoint | Access | Send | Get |
|---|---|---|---|
| `POST /api/auth/apple/mobile` | public | `id_token`, `firstName?`, `lastName?` | `user: User`, `Tokens` |
| `GET /api/auth/google/app` | public | | redirect to Google |
| `GET /api/auth/google/callback` | public | called by Google | redirect to `{{MOBILE_SCHEME}}://auth?token=…&refreshToken=…`, or `?error=…` |

They need `APPLE_BUNDLE_ID` and `GOOGLE_*` in `server/.env`.

## Signed-in user

`routes/auth.ts`

| Endpoint | Access | Send | Get |
|---|---|---|---|
| `GET /api/auth` | user | `?account=<id>` (optional) | `user: User`; with `account`, also `account: Account` and the `role` in it |
| `GET /api/user/accounts` | user | | `accounts: { account: Account, role }[]` |
| `POST /api/user/update-profile` | user | `name`, `email` | `user` |
| `POST /api/user/change-password` | user | `current_password`, `new_password` (6+), `refreshToken?` | `message`, a new `token`, cookie. Every other session ends; the app that sends its `refreshToken` keeps it |
| `POST /api/user/avatar` | user | form field `avatar`: JPG, PNG or WebP up to 2 MB | `user: User` |
| `DELETE /api/user/avatar` | user | | `user: User` |

## Account

`routes/account.ts`

| Endpoint | Access | Send | Get |
|---|---|---|---|
| `GET /api/account/:accountId/dashboard` | member | | `stats: { members }`, `membersByDay: { date, count }[]` (14 days) |
| `GET /api/account/:accountId/settings` | member | | `account` |
| `POST /api/account/:accountId/settings` | manager | `name`, `settings?` (object) | `account` |
| `DELETE /api/account/:accountId/delete` | owner | | |
| `GET /api/account/:accountId/members` | member | list parameters | list of `{ id, name, email, role, utc_created_on }` |
| `POST /api/account/:accountId/members` | manager | `email`, `role?`, `name?`, `password?` | `member` |
| `POST /api/account/:accountId/members/:userId` | manager | `role` | |
| `DELETE /api/account/:accountId/members/:userId` | manager | | |

- `role` is `owner`, `manager` or `user`. Only an owner can make or
  change another owner, and an owner can't be removed.
- Adding an email without a user needs `name` and `password`, which
  create it.

## Platform admin

`routes/admin.ts`

| Endpoint | Access | Send | Get |
|---|---|---|---|
| `GET /api/admin/dashboard` | admin | | `stats: { users, accounts }`, `recentUsers`, `recentAccounts`, `usersByDay` (14 days) |
| `GET /api/admin/accounts` | admin | list parameters | list of accounts |
| `GET /api/admin/users` | admin | list parameters | list of users with their `accounts: { id, name, role }[]` |
| `POST /api/admin/users` | admin | `name`, `email`, `password` (6+), `role?` (`user` or `admin`) | `user` |
| `POST /api/admin/users/:id` | admin | `name`, `email`, `role?`, `password?` | `user` |
| `DELETE /api/admin/users/:id` | admin | | not allowed on yourself |

## Files

`routes/files.ts`

| Endpoint | Access | Send | Get |
|---|---|---|---|
| `POST /api/files/upload` | user | form field `file`: PDF, JPG, PNG, Word or Excel up to 10 MB | `file: { key, url, originalName, size, mimetype }` |
| `GET /api/files/signed-url` | user | `?url=` key or S3 URL | `signedUrl`, valid for 1 hour |
| `GET /api/files/download/*key` | user | key in the path | the file |

Save the `key`. Only files sent through `/upload` can be read here, by
any signed-in user who knows the key. For private documents, write a
route that checks who owns the file.

## Used by the full mobile app

Without that app, these can be deleted together with their route files.

### Backup

`routes/backup.ts`. The app talks straight to S3 and the server only
hands out links, valid for 10 minutes: `upload-url`, then `PUT` the
JSON there, then `promote`. The last backup survives a failed upload.

| Endpoint | Access | Send | Get |
|---|---|---|---|
| `GET /api/backup/info` | user | | `exists`, `size`, `lastModified` |
| `POST /api/backup/upload-url` | user | | `url` |
| `POST /api/backup/promote` | user | | |
| `GET /api/backup/download-url` | user | | `url`, `size`; `ok: false` when there is no backup |

### Content

`routes/content.ts`. Publishes `server/content/catalog.json`. The app
asks for `version` and downloads the catalog only when it changed.

| Endpoint | Access | Send | Get |
|---|---|---|---|
| `GET /api/content/version` | public | | `version`, `generatedAt` |
| `GET /api/content/catalog` | public | | `version`, `generatedAt`, `items` |
| `POST /api/content/sign` | signature | `path` of the file on S3 | `url` (1 hour), `size` |
| `POST /api/content/reload` | admin | | `version`; rereads the catalog without a restart |

`sign` needs the headers `x-content-timestamp` (in seconds) and
`x-content-signature`, the hex HMAC-SHA256 of `<timestamp>:<path>` with
`CONTENT_SECRET`. It is valid for 5 minutes.

### Purchases

`routes/iap.ts`

| Endpoint | Access | Send | Get |
|---|---|---|---|
| `POST /api/iap/validate` | user | iOS: `platform: 'ios'`, `transactionId`, `originalTransactionId`. Android: `platform: 'android'`, `purchaseToken`, `productId` | `is_premium`, `user` |
| `GET /api/iap/status` | user | | `is_premium`, `premium_until` |
| `POST /api/iap/simulate` | user | `active` (boolean) | `is_premium`, `user`; refused in production |

`core/iap-verify.ts` is a stub that refuses to run in production:
implement it before selling.

### Health

`routes/health.ts`

| Endpoint | Access | Send | Get |
|---|---|---|---|
| `POST /api/health/sync` | user | `events: { kind, occurredAt, durationMs?, payload? }[]` (up to 500) | `accepted`; only logs for now, save them in a model |

## Public API

`apps/site-api/routes/public.ts`, on port {{SITE_API_PORT}}.

| Endpoint | Access | Send | Get |
|---|---|---|---|
| `GET /site/health` | public | | `message`; 503 when the database doesn't answer |
| `GET /site/info` | public | | `accounts: { id, name }[]`: up to 10 active accounts. It's an example: remove it if your customer list is private |

Writes here are limited to 60 a minute per IP, since nobody signs in.
