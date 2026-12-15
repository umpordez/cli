# {{PROJECT_NAME}}

{{PROJECT_DESCRIPTION}}

A mobile app that runs entirely on the device: Expo, React Native,
TypeScript and SQLite. No server, no login.

## Run

```bash
./install.sh
cd mobile/{{PROJECT_SLUG}}
npm run ios        # or: npm run android (first time builds the app)
```

Afterwards, `./dev.sh` from the root is enough.

## What's here

```
mobile/{{PROJECT_SLUG}}/   the app — start at its README.md
scripts/              run on a device, icons, version bump, open the db
code.md               coding standards
.umpordez/            manifest used by `umpordez update` and `add`
```

## Grow it

When the app needs more than the device, add one piece at a time:

```bash
umpordez add server    # Express API + your local PostgreSQL
umpordez add admin     # React admin webapp
umpordez add site      # landing page with store buttons
umpordez add store     # store listing, screenshots, release scripts
```

Your screens and data stay as they are: files you edited are never
overwritten.
