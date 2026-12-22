# Deploy

How {{PROJECT_NAME}} goes to production: compiled on your machine,
pushed as a build, installed and started on the server. No Docker, no
CI needed; one Linux machine with Node, PostgreSQL and nginx is enough.

```
your machine                          the server
────────────                          ──────────
umpordez build . ../builds   ──git──▶  umpordez build-deps builds
(tsc + vite, numbered build)           (npm ci --omit=dev, native
                                        bindings for that machine)
                                       migrate, restart
```

`builds/` is its own git repository, next to the project. Each build
gets a number (`builds/build-number`) and a tag, so going back is a
`git checkout`. `.env` files are never committed to it: the build
adds them to its `.gitignore`.

| Host | Serves |
|---|---|
| `api.{{DOMAIN}}` | `server/apps/api`, port {{API_PORT}} |
| `api-site.{{DOMAIN}}` | `server/apps/site-api`, port {{SITE_API_PORT}} |
<!-- if admin -->
| `app.{{DOMAIN}}` | `ui/admin`, static files |
<!-- end -->
<!-- if site -->
| `{{DOMAIN}}` | `ui/site`, port {{SITE_PORT}} |
<!-- end -->

## First deploy

### 1. Before anything

- [ ] DNS: every host in the table points at the server.
- [ ] An SMTP account for the emails (signup, password reset).
- [ ] An S3 bucket (`{{PROJECT_SLUG}}-files`) and a key that can read
  and write it, for uploads.
- [ ] A private git repository for the builds. The server pulls from it
  and pushes to it (the installed dependencies), so its key needs
  write access.

### 2. The server, once

```bash
# Node (the version in .nvmrc), PostgreSQL, nginx, certbot
sudo mkdir -p /apps/{{PROJECT_SLUG}}/log
sudo chown -R ubuntu:ubuntu /apps/{{PROJECT_SLUG}}
cd /apps/{{PROJECT_SLUG}}
git clone <builds repository> builds
npm install -g umpordez

sudo -u postgres createuser --pwprompt {{DB_USER}}
sudo -u postgres createdb --owner {{DB_USER}} {{DB_NAME}}
```

The services run as `ubuntu` from `/apps/{{PROJECT_SLUG}}/builds`. If
your user or path is different, change it in `misc/systemd/*.service`
and `misc/nginx.conf` before copying them.

### 3. The first build

On your machine:

```bash
mkdir ../builds && (cd ../builds && git init && git remote add origin <builds repository>)
umpordez build . ../builds
```

On the server:

```bash
cd /apps/{{PROJECT_SLUG}}
umpordez build-deps builds
```

### 4. Production values

Create `builds/server/.env` on the server from `server/.env.sample`.
Every build keeps it. What must change from
the development values:

| Key | Production value |
|---|---|
| `NODE_ENV` | `production` |
| `DOMAIN`, `BASE_UI_URL` | `https://app.{{DOMAIN}}` |
| `SITE_DOMAIN` | `https://{{DOMAIN}}` |
| `BASE_API_URL` | `https://api.{{DOMAIN}}` |
| `BASE_SITE_API_URL` | `https://api-site.{{DOMAIN}}` |
| `TRUST_PROXY` | `1`: nginx is in front, and the rate limits need the visitor's address |
| `COOKIE_DOMAIN` | `.{{DOMAIN}}`, so the login cookie reaches the API |
| `DB_*` | the role and database created above |
| `JWT_TOKEN_SECRET` | a new one: `openssl rand -hex 32`. Never the development one |
| `EMAIL_*`, `AWS_*`, `S3_BUCKET` | the real accounts |
<!-- if fullApp -->
| `CONTENT_SECRET` | the same value the app was built with (`src/config.ts`) |
| `GOOGLE_REDIRECT_URI` | `https://api.{{DOMAIN}}/api/auth/google/callback`, also added in the Google Cloud console |
<!-- end -->
<!-- if site -->

The site has its own: `builds/ui/site/.env`, from `ui/site/.env.sample`.
<!-- end -->

### 5. Database and first admin

```bash
cd /apps/{{PROJECT_SLUG}}/builds/server
./knex.sh migrate:latest
node console/index.js --task=seed-admin --email=<you> --password=<a real one>
```

Not the password in `seed.sh`: that one is for your machine.

### 6. Services and nginx

```bash
sudo cp misc/systemd/*.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now {{PROJECT_SLUG}}-api {{PROJECT_SLUG}}-site-api
<!-- if site -->
sudo systemctl enable --now {{PROJECT_SLUG}}-site
<!-- end -->

sudo cp misc/nginx.conf /etc/nginx/sites-available/{{PROJECT_SLUG}}
sudo ln -s /etc/nginx/sites-available/{{PROJECT_SLUG}} /etc/nginx/sites-enabled/
sudo certbot --nginx -d {{DOMAIN}} -d app.{{DOMAIN}} -d api.{{DOMAIN}} -d api-site.{{DOMAIN}}
sudo nginx -t && sudo systemctl reload nginx
```

`misc/` is in the project, not in the builds: copy the two folders to
the server once, and again when you change them.

### 7. Check

Run [the checks](#after-every-deploy) below. Then sign in as the admin
and change the password.

## Every deploy after

On your machine, with the tests green and everything committed:

```bash
umpordez build . ../builds
```

On the server:

```bash
cd /apps/{{PROJECT_SLUG}}
pg_dump {{DB_NAME}} | gzip > backup-$(date +%F-%H%M).sql.gz   # when there are migrations
umpordez build-deps builds
(cd builds/server && ./knex.sh migrate:latest)
sudo systemctl restart {{PROJECT_SLUG}}-api {{PROJECT_SLUG}}-site-api
<!-- if site -->
sudo systemctl restart {{PROJECT_SLUG}}-site
<!-- end -->
```

A new key in `.env.sample`? Add it to the server's `.env` before the
restart: the build never touches that file.

## After every deploy

```bash
curl -fsS https://api.{{DOMAIN}}/api/status      # 503 when the database is down
curl -fsS https://api-site.{{DOMAIN}}/site/health
<!-- if site -->
curl -fsS -o /dev/null -w '%{http_code}\n' https://{{DOMAIN}}/
<!-- end -->
<!-- if admin -->
curl -fsS -o /dev/null -w '%{http_code}\n' https://app.{{DOMAIN}}/
<!-- end -->
journalctl -u {{PROJECT_SLUG}}-api --since '5 min ago' --no-pager | tail
```

- [ ] Sign in, open one page that reads the database.
- [ ] Ask for a password reset to an address of yours: the email
  arrives, and its link opens.
- [ ] Upload a file and open it again.

## Going back

Every deploy leaves two commits in `builds/`: `build: #<n>`, then the
dependencies installed for it on the server. Go back to the second one
of the build you want; its `node_modules` are already there.

```bash
cd /apps/{{PROJECT_SLUG}}/builds
git log --oneline | head          # find the build that worked
git checkout <commit>
sudo systemctl restart {{PROJECT_SLUG}}-api {{PROJECT_SLUG}}-site-api
```

`git checkout -` returns to the latest when the fix is in.

Code goes back; the database doesn't. If the release had a migration,
run `./knex.sh migrate:rollback` in `builds/server` first, while the
newer build is still checked out (the older one doesn't have that
migration file). When the migration deleted or rewrote data, restore
the dump instead. A migration that only adds (a column, a table) is
the one you can roll back without thinking, so prefer two small
releases to one that adds and removes.

## Logs

```bash
journalctl -u {{PROJECT_SLUG}}-api -f
tail -f /apps/{{PROJECT_SLUG}}/log/api.log
```
