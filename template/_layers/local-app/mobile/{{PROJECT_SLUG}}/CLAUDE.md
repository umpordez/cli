# mobile/{{PROJECT_SLUG}}/

Expo + React Native + TypeScript. Local-only starter: SQLite on the
device is the only data store. See `README.md` for the structure.

## Rules

- **Services own data access.** Screens call `services/<thing>.ts`
  through `useQuery`; only services call `getDb()` and contain SQL.
- **Migrations are append-only.** `MIGRATIONS` runs by position, so
  never edit, reorder or remove an entry that already ran.
- **Always bind values** (`?`), never interpolate them into SQL.
- **Every user-facing string goes through `t()`.** Add the key to
  `i18n/locales/pt-BR.ts` first, then `en.ts` (type-checked).
- **Colors come from `useTheme()`.**
- **Dependency versions follow the Expo SDK.** Add native packages
  with `npx expo install <pkg>` and check with
  `npx expo install --check`; don't bump them by hand.
- **Not an Expo Go app.** Run with `npm run ios` / `npm run android`.
- **Never `expo prebuild --clean`** once `ios/` or `android/` have
  manual edits. `npm run prebuild` refuses it.

## Before finishing a change

```bash
npm run typecheck && npm run lint
```
