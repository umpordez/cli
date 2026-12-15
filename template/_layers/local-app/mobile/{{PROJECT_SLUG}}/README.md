# {{PROJECT_NAME}} — mobile

Expo + React Native + TypeScript. All data stays on the device, in
SQLite. No server, no login.

## Run

```bash
npm install
npm run ios        # first time: builds the app (needs Xcode)
npm run android    # same, needs Android Studio
npm run start      # afterwards this is enough
```

It is a development build, not an Expo Go app: `npm run ios` installs
it once, then JS changes reload instantly. Run it again only after
adding a native dependency.

## Structure

```
App.tsx                  opens the database, then renders the routes
src/
├── routes/              tabs + stack, typed params
├── pages/               Home (example CRUD), Settings
├── services/
│   ├── db/              SQLite connection + migrations
│   └── items.ts         SQL for the `items` table
├── hooks/useQuery.ts    read from a service, re-read after writes
├── components/          LanguagePicker, ToastConfig
├── contexts/            ThemeContext (light / dark)
├── theme/               color palette
└── i18n/                pt-BR (default) + en
```

## Add a table

1. Append a migration to `src/services/db/migrations.ts`.
2. Copy `src/services/items.ts` and write the SQL for it.
3. In the screen: `const { data, mutate } = useQuery(listThings);`

## See the data

With the app open in the iOS simulator, from the project root:

```bash
./scripts/db.sh                          # sqlite3 shell
./scripts/db.sh "SELECT * FROM items"    # one query
./scripts/db.sh --path                   # for TablePlus, DBeaver, …
```
