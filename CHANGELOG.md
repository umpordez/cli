# Changelog

What each version of `umpordez` brought. After installing one, run
`umpordez update` in existing projects.

## 1.14.1

Brought back from putting sayk's site on a real server, where the
hand-written nginx, unit and scripts failed in three ways.

- **A deploy kit for every project that serves something**, not only
  the ones with a server: `misc/` (nginx, systemd, logrotate),
  `scripts/setup.sh`, `scripts/deploy.sh` and `docs/deploy.md`. An app
  with a landing page gets the site's part; `umpordez add site` and
  `add server` bring theirs.
- **nginx in two files** — `misc/nginx-http.conf` goes in first, the
  certificate is asked with `certbot certonly`, and only then
  `misc/nginx.conf`. Installed before its certificate, the old single
  file made `nginx -t` fail for every site of the server. Site files
  are named after the domain, upstreams after the project, there is
  no `www.` unless you add it, and no location of its own for
  `/robots.txt` or `/sitemap.xml`.
- **Units with no placeholder** — the user and the path of node are
  details (`--server-user`, `--node-path`, `umpordez set`), so a unit
  copied by hand no longer ends in `status=217/USER`.
- **Units carry the production values** — `NODE_ENV`, `PORT` and
  `SITE_URL`: a site with no `.env` no longer comes up on the
  development port. They also log to `/apps/<slug>/log/`, restart
  always and have memory limits for a small shared server.
- **`scripts/setup.sh`** can run again, checks DNS before asking for
  a certificate, adds a host to it when the project grows, keeps a
  copy of what it replaces and never leaves nginx unable to reload.
- **`scripts/deploy.sh`** pulls the builds, installs dependencies
  only when a lockfile changed, runs the compiled migrations,
  restarts and fetches every address, on the port and through nginx.
  `--build <n>` goes back to a build. It is what `umpordez build` now
  points at; `build-deps` stays for servers set up by hand.
- **`--builds-repo`** saves the git URL of the builds repository in
  the project, for `setup.sh` to clone.
- **`--prod-site-port`, `--prod-api-port`, `--prod-site-api-port`**
  give production its own ports, for a server shared with other
  projects (3000 and 4000 are everyone's). Empty, the default, means
  the development port. Development files do not change.
- **The manifest** no longer keeps the two generated secrets in a
  project with no server, where nothing uses them; `add server`
  mints them then.
- **Five structure rules** in `code.md`, for new code: one folder
  per feature, import borders kept by lint, code that says what it
  does, sides that never import each other, names that carry a
  file's constraints. Each package's `eslint.config` now has
  `no-restricted-imports`: nothing from another package, no screen
  or page imported by shared code, `core/` never from `apps/`, no
  `knex` in a route; in a local web app, `server/` and `web/` meet
  only in `shared/`; and no `../../` where there is an alias, which
  is everywhere but the `server/` of a local web app (node runs what
  `tsc` compiles there). The starter passes them all: its mobile
  screens now import with `@/`. A feature's files are covered at any
  depth, and `npm test` here applies each generated config to planted
  imports. What did not change: the starter is still split by kind
  (`pages/<area>/`, `services/`, one text file per language), so "one
  folder per feature" is where new code goes, not what you get.
- **Commits** — `AGENTS.md` says how: a short lowercase first line,
  a blank line, a body that tells what was wrong, what changed and
  what was left out.

Run `umpordez update` in existing projects. A `misc/` file or a
script the project wrote by hand is kept (`--yes`) or asked about:
delete it before the update to take the new one. On a server set up
with the old `misc/nginx.conf`, `./scripts/setup.sh` renames the site
file after the domain and installs the rest.

## 1.14.0

Brought back from shipping sayk to the stores and from pitjob.

- **Store kit** — the listings are files of the app:
  `store.config.json` (with `apple.version` and the screenshots of
  each language) goes with `eas metadata:push`, and
  `scripts/play-listing.mjs` sends the Play listing through its API:
  texts, icon, phone and tablet screenshots, feature graphic,
  contact. `--dry` to look first, `--check` to read back what Play
  has, `--notes` for the release notes. No fastlane.
- **`scripts/release.sh`** — the preflight, then the next step for
  each store. Nothing is sent without a flag.
- **`bump-version.sh` no longer bumps the Pods project** instead of
  the app's, and keeps the App Store version of `store.config.json`
  in step. The preflight checks both, the screenshots on disk, the
  Play key and the notes of the build.
- **Release docs in the real order** — bump, `pod install`, archive
  from the workspace, metadata from the app folder, what only the
  consoles do, with a column for your answers.
- **MCP for local tools** — `--mcp` or `umpordez add mcp`: the
  project gets `<name> mcp` (stdio, or `--http` on 127.0.0.1), a
  tool contract with examples, a page that shows what to paste in
  your AI app, tests. No dependency. Lives with or without the
  worker.
- **`umpordez builds <builds> [git url]`** starts the builds
  repository: git, the remote, a first commit. `umpordez build`
  starts it too, pushes branch and tag in one go and checks the
  remote, says when dependencies changed, records the commit it was
  built from and refuses a build that would delete `node_modules`.
- **`.gitignore`** — keys, signing files, built apps and local data
  stay out of every project; `node_modules` as a link too.

Run `umpordez update` in existing projects. A `store.config.json` or
a script the project already wrote is kept: delete it first to take
the new one.

