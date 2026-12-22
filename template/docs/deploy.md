# Deploy

How {{PROJECT_NAME}} goes to production: compiled on your machine,
pushed as a build, pulled and started on the server. No Docker, no CI
needed; one Linux machine with Node and nginx is enough.
<!-- if server -->
It also needs PostgreSQL, on that machine or reachable from it.
<!-- end -->
<!-- if mobile -->
The mobile app ships through the stores, not from here.
<!-- end -->

```
your machine                          the server (/apps/{{PROJECT_SLUG}})
────────────                          ───────────────────────────
umpordez build . ../builds   ──git──▶  ./scripts/deploy.sh
(compiles, numbers the build,          (git pull, dependencies when
 commits, tags, pushes)                 the lockfile changed,
<!-- if server -->
                                        migrations,
<!-- end -->
                                        restart, checks every address)
```

`../builds` is its own git repository, next to the project. Each build
gets a number (`builds/build-number`), a tag and the commit it came
from (`builds/source-commit`), so going back is one command. `.env`
files are never committed to it.

| Host | Serves | Unit |
|---|---|---|
<!-- if site -->
| `{{DOMAIN}}` | `ui/site`, port {{PROD_SITE_PORT}} | `{{PROJECT_SLUG}}-site` |
<!-- end -->
<!-- if admin -->
| `app.{{DOMAIN}}` | the admin webapp, static files nginx reads from the builds | none |
<!-- end -->
<!-- if server -->
| `api.{{DOMAIN}}` | `server/apps/api`, port {{PROD_API_PORT}} | `{{PROJECT_SLUG}}-api` |
| `api-site.{{DOMAIN}}` | `server/apps/site-api`, port {{PROD_SITE_API_PORT}} | `{{PROJECT_SLUG}}-site-api` |
<!-- end -->

| What | Where |
|---|---|
| nginx site | [`misc/nginx.conf`](../misc/nginx.conf) → `/etc/nginx/sites-available/{{DOMAIN}}` |
| nginx site, before the certificate | [`misc/nginx-http.conf`](../misc/nginx-http.conf): port 80 only |
| systemd units | [`misc/systemd/`](../misc/systemd) → `/etc/systemd/system/` |
| Log rotation | [`misc/logrotate.conf`](../misc/logrotate.conf) → `/etc/logrotate.d/{{PROJECT_SLUG}}` |
| First setup of a server | [`scripts/setup.sh`](../scripts/setup.sh) |
| Every deploy | [`scripts/deploy.sh`](../scripts/deploy.sh) |
| The builds, on the server | `/apps/{{PROJECT_SLUG}}/builds` |
| Logs | `/apps/{{PROJECT_SLUG}}/log/` |

## Three rules this setup follows

Each one is here because breaking it took a site down.

1. **The certificate comes before the file that names it.**
   `misc/nginx.conf` names `/etc/letsencrypt/live/{{DOMAIN}}/`. nginx
   refuses a file whose certificate does not exist, and then refuses
   every reload, for every site of the server. So the first file to
   go in is `misc/nginx-http.conf`, port 80 only; the certificate is
   asked with `certbot certonly`, which edits no nginx file; and only
   then `misc/nginx.conf` takes the place. Every change is followed by
   `nginx -t` before any reload.
2. **A unit is valid as it is.** The files in `misc/systemd/` have a
   real user and a real path of node, so copying one by hand works.
   `setup.sh` only writes other ones in their place when the server's
   are different.
3. **What must be right for a service to come up is in its unit.**
   Production mode, the port nginx points at and, for a site, its
   public address are `Environment=` lines, and they win over the
   `.env` (dotenv never replaces what is already set). The `.env` on
   the server is for secrets and for what changes without a new unit.

The user and the path of node are details of this project, like the
domain: today `{{SERVER_USER}}` and `{{NODE_PATH}}`. Check them against
the server before the first deploy, and change them on your machine:

```bash
umpordez set                            # lists every detail
umpordez set server-user <user>         # whoami, on the server
umpordez set node-path <path>           # command -v node, on the server
umpordez set builds-repo <git url>      # so setup.sh can clone it
umpordez set prod-site-port <port>      # a shared server: a port of
                                        # its own (also prod-api-port,
                                        # prod-site-api-port)
```

## First deploy

### 1. Before anything

- [ ] DNS: a record for every host in the table, pointing at the
  server. Only those: no `www.` unless you add it to `misc/nginx.conf`
  and give it a record too. One name that does not resolve fails the
  whole certificate.
- [ ] The server has Node (the version in `.nvmrc`), git, nginx and
  certbot with the nginx plugin
  (`sudo apt install nginx certbot python3-certbot-nginx`).
- [ ] A private git repository for the builds, and on the server an
  SSH key that reads it and this project's repository (a deploy key
  on each is enough: the server never pushes).
- [ ] The ports in the table are free on the server
  (`ss -ltnp | grep <port>`). Another one: `umpordez set`, before
  the build.
<!-- if server -->
- [ ] PostgreSQL, with a role and a database for this project:

  ```bash
  sudo -u postgres createuser --pwprompt {{DB_USER}}
  sudo -u postgres createdb --owner {{DB_USER}} {{DB_NAME}}
  ```

- [ ] An SMTP account for the emails (signup, password reset).
- [ ] An S3 bucket (`{{PROJECT_SLUG}}-files`) and a key that can read
  and write it, for uploads.
<!-- end -->

### 2. The first build

On your machine, with the checks green and everything committed:

```bash
umpordez builds ../builds <git url>     # once: starts the repository
umpordez build . ../builds
```

The server needs one build in the repository before it can start
anything.

### 3. The server, once

```bash
ssh <server>
git clone <this project's repository> ~/{{PROJECT_SLUG}}
cd ~/{{PROJECT_SLUG}}
./scripts/setup.sh
```

`setup.sh` creates `/apps/{{PROJECT_SLUG}}`, clones the builds,
<!-- if server -->
writes `builds/server/.env` from `server/.env.sample` with the
production addresses and a new JWT secret,
<!-- end -->
installs the units (enabled, not started) and the log rotation, puts
the port 80 site up, asks for the certificate, checks that certbot
wrote its three files and installs the real nginx site. It runs
`nginx -t` before it starts and after every file it changes, and puts
the previous file back when the test fails. It can run again: what is
there stays, and what it replaces is copied to
`/apps/{{PROJECT_SLUG}}/backup` first.

<!-- if server -->
Then the values only you have, in
`/apps/{{PROJECT_SLUG}}/builds/server/.env`: `DB_USER`, `DB_PASSWORD`,
`EMAIL_*`, `AWS_*` and `S3_BUCKET`. And the deploy, which runs the
migrations, starts the services and checks every address:

```bash
nano /apps/{{PROJECT_SLUG}}/builds/server/.env
./scripts/deploy.sh
cd /apps/{{PROJECT_SLUG}}/builds/server
node console/index.js --task=seed-admin --email=<you> --password=<a real one>
```

Not the password in `seed.sh`: that one is for your machine. Sign in
as the admin and change it.
<!-- end -->
<!-- if !server -->
Then the deploy, which installs the dependencies, starts the site and
checks every address, first on the port and then through
`https://{{DOMAIN}}`:

```bash
./scripts/deploy.sh
```
<!-- end -->

### 4. Production values

<!-- if site -->
**The site.** Its unit carries what it needs, so it comes up right
with no `.env` at all:

| In `{{PROJECT_SLUG}}-site.service` | Value |
|---|---|
| `NODE_ENV` | `production` |
| `PORT` | `{{PROD_SITE_PORT}}`, the same as the upstream in `misc/nginx.conf` |
| `SITE_URL` | `https://{{DOMAIN}}`: canonical links, the sitemap, `robots.txt` |
<!-- end -->
<!-- if site admin -->
| `BASE_ADMIN_URL` | `https://app.{{DOMAIN}}`: where the signup buttons go |
<!-- end -->
<!-- if site -->

A line for one of these in the site's `.env` does nothing: the unit
wins. To change one, change the unit (`umpordez set`, then `setup.sh`
on the server). `/apps/{{PROJECT_SLUG}}/builds/ui/site/.env` is for
the rest of [`ui/site/.env.sample`](../ui/site/.env.sample), and you
create it when you need one.
<!-- end -->
<!-- if site mobile -->

The store ids go there once the app is published:

```bash
nano /apps/{{PROJECT_SLUG}}/builds/ui/site/.env
#   APP_STORE_ID=<the number in the App Store URL>
#   PLAY_STORE_ID={{ANDROID_PACKAGE}}
sudo systemctl restart {{PROJECT_SLUG}}-site
```
<!-- end -->
<!-- if server -->

**The server.** Its two units carry `NODE_ENV=production` and their
port (`PORT` for the API, `SITE_API_PORT` for the site API), and no
secret: a unit is readable by every user of the machine. Everything
else is in `/apps/{{PROJECT_SLUG}}/builds/server/.env` (mode 600), from
[`server/.env.sample`](../server/.env.sample). `setup.sh` fills the
first rows; the others are yours:

| Key | Production value |
|---|---|
| `DOMAIN`, `BASE_UI_URL` | `https://app.{{DOMAIN}}` |
| `SITE_DOMAIN` | `https://{{DOMAIN}}` |
| `BASE_API_URL` | `https://api.{{DOMAIN}}` |
| `BASE_SITE_API_URL` | `https://api-site.{{DOMAIN}}` |
| `TRUST_PROXY` | `1`: nginx is in front, and the rate limits need the visitor's address |
| `COOKIE_DOMAIN` | `.{{DOMAIN}}`, so the login cookie reaches the API |
| `JWT_TOKEN_SECRET` | a new one (`openssl rand -hex 32`). Never the development one |
| `DB_*` | the role and database created above |
| `EMAIL_*`, `AWS_*`, `S3_BUCKET` | the real accounts |
<!-- end -->
<!-- if fullApp -->
| `CONTENT_SECRET` | the same value the app was built with (`src/config.ts`) |
| `GOOGLE_REDIRECT_URI` | `https://api.{{DOMAIN}}/api/auth/google/callback`, also added in the Google Cloud console |
<!-- end -->
<!-- if server -->

The server checks this file when it starts (`core/config.ts`): with
`DB_NAME` or `JWT_TOKEN_SECRET` missing, or the secret short or still
the sample, it writes what is wrong in its log and ends. It never runs
half configured.
<!-- end -->

No build touches a `.env`.

### 5. Check

`deploy.sh` already fetched every address. By eye, once:

<!-- if site -->
- [ ] `https://{{DOMAIN}}` in each language, light and dark.
- [ ] `https://{{DOMAIN}}/privacy`: both stores open it during review.
- [ ] `http://{{DOMAIN}}` goes to `https://`.
<!-- end -->
<!-- if admin -->
- [ ] Sign in at `https://app.{{DOMAIN}}`, open one page that reads
  the database.
<!-- end -->
<!-- if server -->
- [ ] Ask for a password reset to an address of yours: the email
  arrives, and its link opens.
- [ ] Upload a file and open it again.
<!-- end -->
- [ ] `sudo certbot renew --dry-run`: the certificate renews on its
  own (certbot's timer), and this proves it.

## The same, by hand

What `setup.sh` does, for a server you would rather set up yourself or
to understand a step that failed. In this order.

```bash
# 1. Folders
sudo mkdir -p /apps/{{PROJECT_SLUG}}/log
sudo chown -R {{SERVER_USER}}:{{SERVER_USER}} /apps/{{PROJECT_SLUG}}
git clone <builds repository> /apps/{{PROJECT_SLUG}}/builds
<!-- if server -->
cp server/.env.sample /apps/{{PROJECT_SLUG}}/builds/server/.env
chmod 600 /apps/{{PROJECT_SLUG}}/builds/server/.env    # then "Production values"
<!-- end -->

# 2. Units: valid as they are when the server's user is {{SERVER_USER}}
#    and node is {{NODE_PATH}}. Otherwise fix User=, Group= and
#    ExecStart= in the copies.
sudo cp misc/systemd/*.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo cp misc/logrotate.conf /etc/logrotate.d/{{PROJECT_SLUG}}

# 3. nginx, port 80 only. NOT misc/nginx.conf yet.
sudo nginx -t                    # must pass before you touch anything
sudo cp misc/nginx-http.conf /etc/nginx/sites-available/{{DOMAIN}}
sudo ln -sf /etc/nginx/sites-available/{{DOMAIN}} /etc/nginx/sites-enabled/{{DOMAIN}}
sudo nginx -t && sudo systemctl reload nginx

# 4. The certificate: one -d per host that has DNS, nothing else.
sudo certbot certonly --nginx --cert-name {{DOMAIN}} {{CERTBOT_NAMES}}

# 5. The three files misc/nginx.conf reads. All three must be listed.
sudo ls /etc/letsencrypt/live/{{DOMAIN}}/fullchain.pem \
    /etc/letsencrypt/options-ssl-nginx.conf \
    /etc/letsencrypt/ssl-dhparams.pem

# 6. Only now, the real site.
sudo cp misc/nginx.conf /etc/nginx/sites-available/{{DOMAIN}}
sudo nginx -t && sudo systemctl reload nginx

# 7. Start: deploy.sh enables nothing, it restarts and checks.
sudo systemctl enable {{UNITS}}
./scripts/deploy.sh
```

When the `nginx -t` of step 6 fails, put step 3's file back before
anything else (`sudo cp misc/nginx-http.conf …` and `sudo nginx -t`):
while it fails, no site of the server can reload.

## Every deploy after

On your machine, with the tests green and everything committed:

```bash
umpordez build . ../builds
```

On the server:

```bash
cd ~/{{PROJECT_SLUG}} && git pull && ./scripts/deploy.sh
```

The `git pull` there is for `scripts/` and `misc/`. When `misc/`
changed (a port, a host, a unit), run `./scripts/setup.sh` before the
deploy: it installs what changed and leaves the rest.

`deploy.sh` pulls the builds and runs `npm ci --omit=dev` in a package
only when its `package-lock.json` is not the one it last installed
(native modules are compiled there, for that machine).
<!-- if server -->
It runs `./knex.sh migrate:latest` on the compiled migrations.
<!-- end -->
It restarts the units, then fetches each address from the process and
through nginx, and ends with an error, saying where to look, when one
of them is not a 200. `--local` skips the public half, for a server
whose DNS is not there yet.

<!-- if server -->
A release with a migration that deletes or rewrites data: dump first.

```bash
pg_dump {{DB_NAME}} | gzip > ~/{{DB_NAME}}-$(date +%F-%H%M).sql.gz
```

<!-- end -->
A new key in `.env.sample`? Add it to the server's `.env` before the
deploy: the build never touches that file.

`umpordez build-deps` is not part of this: it is for a server with no
clone of the project, and installs the dependencies without
restarting or checking anything.

## Going back

```bash
cd ~/{{PROJECT_SLUG}}
git -C /apps/{{PROJECT_SLUG}}/builds tag | sort -n | tail    # the builds, by number
./scripts/deploy.sh --build <number>
```

It checks out that build, installs its dependencies when its lockfile
is another one, restarts and runs the same checks. `./scripts/deploy.sh`
with no flag returns to the latest when the fix is in.

<!-- if server -->
Code goes back; the database doesn't, and `--build` runs no migration.
If the release you are leaving had one, run
`./knex.sh migrate:rollback` in `/apps/{{PROJECT_SLUG}}/builds/server`
first, while the newer build is still checked out (the older one
doesn't have that migration file). When the migration deleted or
rewrote data, restore the dump instead. A migration that only adds (a
column, a table) is the one you can roll back without thinking, so
prefer two small releases to one that adds and removes.

<!-- end -->
## When it does not come up

**`nginx -t` fails with `cannot load certificate
"/etc/letsencrypt/live/{{DOMAIN}}/fullchain.pem"`.** `misc/nginx.conf`
went in before the certificate existed. Until it is fixed no site of
the server reloads. Take it out, check, then follow the order:

```bash
sudo rm /etc/nginx/sites-enabled/{{DOMAIN}}
sudo nginx -t                       # passes again
./scripts/setup.sh                  # port 80 site, certificate, real site
```

**certbot fails for one name.** It has no DNS record, or the record
points elsewhere (`getent hosts <name>`). Every `-d` must resolve to
this server; five failures in an hour lock the name out for that
hour. `setup.sh` checks each name before asking.

**A unit ends with `status=217/USER`** (`journalctl -u <unit>`: "Failed
to determine user credentials"). Its `User=` does not exist on this
server. `status=203/EXEC` is the same for the path of node in
`ExecStart=`. Either run `./scripts/setup.sh`, which writes the
server's own, or make the project right for good and copy again:

```bash
umpordez set server-user <whoami on the server>
umpordez set node-path <command -v node on the server>
```

A unit copied under another name (`{{PROJECT_SLUG}}.service`) runs,
but `deploy.sh` and this page only know the names in `misc/systemd/`.

<!-- if site -->
**The site is running and nginx answers 502,** or its sitemap lists
another address. The process came up on the wrong port: the last
`Site running on http://localhost:<port>` of
`/apps/{{PROJECT_SLUG}}/log/site.log` says which, and nginx expects
{{PROD_SITE_PORT}}. The unit that is installed is not the one in
`misc/systemd/` (an older copy, with no `Environment=PORT`), and with
no `.env` in the builds the app fell back to its development values.
Compare and install again:

```bash
systemctl show {{PROJECT_SLUG}}-site -p Environment
./scripts/setup.sh && ./scripts/deploy.sh
```

A `PORT` in the site's `.env` does not fix it when the unit has one:
the unit wins.

<!-- end -->
<!-- if server -->
**An API unit restarts every 5 seconds.** Its log
(`/apps/{{PROJECT_SLUG}}/log/api.log`) says why: `Invalid
configuration in server/.env` with the keys that are missing or still
the sample. Fix `/apps/{{PROJECT_SLUG}}/builds/server/.env`; the next
restart picks it up.

**`/api/status` answers 503.** The server is up and the database does
not answer: `DB_*` in that `.env`, and `systemctl status postgresql`.

<!-- end -->
**The process answers and the public address does not** (`deploy.sh`
says so). nginx points at another port, or the installed site is not
`misc/nginx.conf`: compare with `sudo nginx -T`, then
`./scripts/setup.sh`.

## Logs and memory

```bash
tail -f /apps/{{PROJECT_SLUG}}/log/*.log
systemctl status '{{PROJECT_SLUG}}-*'      # memory in use, restarts
journalctl -u '{{PROJECT_SLUG}}-*' --since '1 hour ago'
```

The logs are rotated weekly, or at 10 MB, and six are kept.

The units assume a small server shared with other sites (1 GB or
less), so each one is capped: a leak restarts that process and never
takes the others down. On a server of its own, raise the three
numbers of a unit together, or remove them.

| Unit | V8 heap | Slowed down at (`MemoryHigh`) | Restarted at (`MemoryMax`) |
|---|---|---|---|
<!-- if site -->
| `{{PROJECT_SLUG}}-site` | 96 MB | 150 MB | 200 MB |
<!-- end -->
<!-- if server -->
| `{{PROJECT_SLUG}}-api` | 256 MB | 400 MB | 512 MB |
| `{{PROJECT_SLUG}}-site-api` | 256 MB | 400 MB | 512 MB |
<!-- end -->

## What nginx does, and what the apps do

- nginx: TLS, HTTP → HTTPS and HSTS (without `includeSubDomains`: add
  it only when every name under `{{DOMAIN}}` is served over HTTPS).
<!-- if site -->
- nginx compresses the site and passes every path of it to the app,
  `/robots.txt` and `/sitemap.xml` included: they are routes, not
  files, and a location that serves them from somewhere else answers
  502 while every page is fine. The app decides how long each file is
  cached.
<!-- end -->
<!-- if admin -->
- nginx serves the admin webapp itself, from
  `/apps/{{PROJECT_SLUG}}/builds/ui/admin`: a deploy of it needs no
  restart.
<!-- end -->
<!-- if server -->
- The APIs set their own security headers, CORS and rate limits
  (`TRUST_PROXY=1` tells them nginx is in front).
<!-- end -->
