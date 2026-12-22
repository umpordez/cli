# {{PROJECT_NAME}} (mobile)

Expo + React Native + TypeScript. Everything is saved on the device, in
SQLite, and there is no login.

```bash
npm install
npm run ios        # first time: builds the app (needs Xcode)
npm run android    # same, needs Android Studio
npm run start      # afterwards this is enough
```

It is a development build, not an Expo Go app: `npm run ios` installs
it once, then changes show up instantly. Run it again only after adding
a native package.

## See the data

With the app open in the iOS simulator, from the project root:

```bash
./scripts/db.sh                          # sqlite3 shell
./scripts/db.sh "SELECT * FROM items"    # one query
./scripts/db.sh --path                   # for TablePlus, DBeaver…
```

Structure, and how to add a table or a screen:
[AGENTS.md](./AGENTS.md).
The look, native code and releases:
[docs/mobile.md](../../docs/mobile.md).
