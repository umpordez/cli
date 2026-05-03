# CLAUDE.md

## Project: {{PROJECT_NAME}}

{{PROJECT_DESCRIPTION}}

Multi-tenant SaaS application built with the **umpordez**
architecture pattern for the Brazilian market.

**Before writing code, read these two files:**
- `code.md` — coding standards, style rules, naming conventions
- `architecture.md` — architecture patterns, how-tos, examples

## Quick Start

```bash
./install.sh          # Install all deps + create .env files
./seed.sh             # Create database + migrate + seed admin
./dev.sh              # Start all services (Ctrl+C to stop)
```

## Repository Structure

Independent packages (each has its own `node_modules`):

```
server/
  apps/api/           Admin/main API (port {{API_PORT}})
    routes/            Route handlers (auth, user, account, admin, files)
  apps/site-api/       Site/public API (port {{SITE_API_PORT}})
    routes/            Public API route handlers
  apps/shared/         Shared across all APIs
    middlewares/        Auth guards, error handler, request logger
    utils.ts           buildHandler() async route wrapper
  core/                Shared business logic
    context.ts         DI container (fresh per request)
    models/            Data access layer (one model per entity)
    db.ts              Knex database wrapper
    knexfile.ts        PostgreSQL connection config
    s3.ts              AWS S3 uploads via multer-s3
    email.ts           Email sending via nodemailer + templates
    errors.ts          AppError hierarchy
    logger.ts          Application logging
  console/             CLI task runner
    tasks/             One file per task
  migrations/          Knex migrations (raw SQL)
  types/               TypeScript type extensions (express.d.ts)
  emails/              HTML email templates

ui/admin/              React SPA (Vite, port {{ADMIN_UI_PORT}})
  src/
    pages/             Route pages: public/, user/, admin/, account/
    layouts/           PublicLayout, UserLayout, AdminLayout, AccountLayout
    components/ui/     shadcn/ui components (Radix + CVA + Tailwind)
    components/        App-level components (sidebar, theme, nav)
    hooks/             Custom hooks (use-user, use-confirm, etc.)
    hooks/queries/     React Query hooks per entity
    lib/               Utilities (fetch-api, query-client, query-keys, utils)

ui/site/               Public marketing site (Express + EJS, port {{SITE_PORT}})
  views/               EJS templates (pages/, partials/)
  styles/              TailwindCSS input

mobile/{{PROJECT_SLUG}}/        Expo + React Native + TypeScript (optional)
  App.tsx              app entry
  app.json             Expo config (icon, splash, perms, plugins)
  src/
    config.ts          API base URL + provider client IDs
    contexts/          AuthContext (token + refresh), ThemeContext
    routes/            NavigationContainer + AuthStack/AppStack switch
    pages/             auth/, main/
    services/          fetch-api.ts + typed api.ts
    theme/             palette generated from primary color
    components/        AnimatedSplash, ToastConfig
  scripts/             bump-version, prebuild, run-ios, release-android
  assets/              icon, splash, favicon (regen with generate-icons.sh)
  native/              cookbook for custom Swift/Kotlin modules (Phase 7)
```

The mobile app is opt-in at scaffold time. Folders the preset didn't
ask for simply aren't generated, and `dev.sh` / `install.sh` guard on
their existence so they no-op cleanly.

## Commands

### Server (from `server/`)
```bash
npm run dev                # Admin API with hot-reload (tsx watch)
npm run dev:site-api       # Site API with hot-reload
npm run build              # TypeScript compilation
npm run migrate:latest     # Run pending migrations
npm run migrate:rollback   # Rollback last batch
npm run migrate:make NAME  # Create new migration
npm run console            # List console tasks
npm run console -- --task=TASK_NAME  # Run specific task
```

### Admin UI (from `ui/admin/`)
```bash
npm run dev           # Vite dev server on port {{ADMIN_UI_PORT}}
npm run build         # TypeScript check + Vite production build
npm run lint          # ESLint check
```

### Site UI (from `ui/site/`)
```bash
npm run dev           # Express server + Tailwind watcher
npm run build         # TypeScript + minified Tailwind CSS
```

### Production Build (via umpordez CLI)
```bash
umpordez build ../app ../builds   # Build all services for deployment
```

## Tech Stack

- **Backend:** TypeScript, Express.js, PostgreSQL, Knex.js, Zod
- **Admin UI:** React 18, Vite, TailwindCSS, shadcn/ui (Radix),
  React Router DOM 6, React Query v5, React Hook Form + Zod
- **Site UI:** Express + EJS + TailwindCSS
- **Auth:** httpOnly JWT cookies (30-day expiry)
- **Uploads:** AWS S3 via multer-s3 with signed URLs
- **Email:** Nodemailer with HTML templates (lodash)

## Key Rules (summary — see code.md for full list)

- **Always use braces** for `if`/`else`/`for`/`while`
- **Never silently ignore errors** — every `catch` uses
  `logger.error()`
- **Max 80 columns** — break long lines
- **S3 files**: store `key` in DB, serve via signed URLs only
- **Charts**: pure CSS/Tailwind bars with Radix Tooltip
- Code in **English**, UI text in **Portuguese**
- Path aliases: `#core/*`, `#shared/*`, `#api/*` (server),
  `@/*` (admin UI)

## Deployment

### Production Structure
```
/apps/{{PROJECT_SLUG}}/
├── builds/server/         # npm run build output
├── builds/ui/admin/dist/  # vite build (served by nginx)
├── builds/ui/site/        # compiled site
├── log/                   # service logs
└── .env                   # production env vars
```

### Nginx
Reverse proxy for all services:
- `api.{{DOMAIN}}` → Admin API ({{API_PORT}})
- `api-site.{{DOMAIN}}` → Site API ({{SITE_API_PORT}})
- `app.{{DOMAIN}}` → Admin Panel (static, `try_files`)
- `{{DOMAIN}}` → Public Site ({{SITE_PORT}})

### Systemd
Service files in `misc/systemd/` for each Node.js process. Admin
Panel is static — no service needed.
