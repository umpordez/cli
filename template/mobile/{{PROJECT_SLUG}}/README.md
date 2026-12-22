# {{PROJECT_NAME}} (mobile)

Expo + React Native + TypeScript: onboarding, login, offline SQLite,
cloud backup, content from the server, notifications and health data.

```bash
npm install
npm run ios        # first time: builds the app (needs Xcode)
npm run android    # same, needs Android Studio
npm run start      # afterwards this is enough
```

It is a development build, not an Expo Go app. On a connected iPhone:
`./scripts/run-ios.sh`, from the project root.

Structure, navigation and how to add things: [AGENTS.md](./AGENTS.md).

Running it, sign-in and purchase setup, the look, native code and
releases: [docs/mobile.md](../../docs/mobile.md).
