# {{PROJECT_NAME}}

{{PROJECT_DESCRIPTION}}

---

## Quick start

```bash
./install.sh          # install all deps
./seed.sh             # create db + migrate + seed admin user
./dev.sh              # start everything (Ctrl+C to stop)
```

Admin panel: `http://localhost:{{ADMIN_UI_PORT}}`
Admin API: `http://localhost:{{API_PORT}}`
Site: `http://localhost:{{SITE_PORT}}`

## How it works

Multi-tenant SaaS; users can belong to multiple accounts with
different roles. Each request gets a fresh Context with all models
instantiated (no singletons, no global state).

```
users (global identity)
    |
user_in_accounts (user_id + account_id + role)
    |
accounts (tenant)
    |
[your domain entities scoped by account_id]
```

Roles: `admin` (platform-wide), `owner`, `manager`, `user`

For the full architecture details, patterns and how-tos see
[architecture.md](architecture.md). For coding standards and style
rules see [code.md](code.md).

## Project structure

```
server/
  apps/api/           Admin API (Express, port {{API_PORT}})
    routes/            auth, user, account, admin, files
  apps/site-api/      Public API (Express, port {{SITE_API_PORT}})
    routes/            public endpoints
  apps/shared/        Shared middlewares + buildHandler
  core/               Business logic
    context.ts         DI container (fresh per request)
    models/            One model per entity (extends BaseModel)
    db.ts              Knex wrapper
    s3.ts              S3 uploads + signed URLs
    email.ts           Nodemailer + HTML templates
    errors.ts          AppError hierarchy (400, 401, 403, 404, 409)
  console/            Task runner
    tasks/             One file per task (seed-admin, etc.)
  migrations/         Raw SQL (Knex)
  emails/             HTML email templates

ui/admin/             React SPA (Vite, port {{ADMIN_UI_PORT}})
  src/
    pages/             public/, user/, admin/, account/
    layouts/           One layout per scope
    components/ui/     shadcn/ui (Radix + Tailwind)
    hooks/queries/     React Query hooks per entity
    lib/               fetchApi, query-keys, utils

ui/site/              Public site (Express + EJS, port {{SITE_PORT}})
  views/              EJS templates
```

## Commands

### Server (from `server/`)

```bash
npm run dev                # admin API with hot-reload
npm run dev:site-api       # site API with hot-reload
npm run build              # TypeScript compilation
npm run migrate:latest     # run pending migrations
npm run migrate:rollback   # rollback last batch
npm run migrate:make NAME  # create new migration
npm run console -- --task=TASK_NAME
```

### Admin UI (from `ui/admin/`)

```bash
npm run dev           # Vite dev server
npm run build         # production build
npm run lint          # ESLint
```

### Site (from `ui/site/`)

```bash
npm run dev           # Express + Tailwind watcher
npm run build         # production build
```

### Production build

```bash
umpordez build ../app ../builds       # compile + move artifacts
umpordez build-deps ../builds         # install prod deps on target
```

## Tech stack

| What        | How |
|-------------|-----|
| Backend     | TypeScript, Express, PostgreSQL, Knex.js, Zod |
| Admin UI    | React 18, Vite, Tailwind, shadcn/ui, React Query v5 |
| Public site | Express + EJS + Tailwind |
| Auth        | httpOnly JWT cookies (bcrypt, 30-day expiry) |
| Uploads     | AWS S3 via multer-s3, signed URLs |
| Email       | Nodemailer + HTML templates |

## Docs

- [architecture.md](architecture.md) - patterns, how-tos, examples
- [code.md](code.md) - coding standards, naming, style rules

## License

MIT
