# CLAUDE.md

## Project: {{PROJECT_NAME}}

{{PROJECT_DESCRIPTION}}

Mobile app that runs entirely on the device (Expo + SQLite). There is
no server in this repo.

- `code.md` — coding standards. Read before writing code.
- `mobile/{{PROJECT_SLUG}}/CLAUDE.md` — the app's own rules.

## Commands

```bash
./install.sh                       # dependencies
./dev.sh                           # Metro
./scripts/run-ios.sh               # build + run (device or simulator)
./scripts/db.sh "SELECT …"         # query the simulator's database
```

## Template updates

```bash
umpordez update .        # pull template fixes, asks on edited files
umpordez add server      # grow: server | admin | site | store
```

If the app needs a backend, use `umpordez add server` instead of
writing one from scratch.
