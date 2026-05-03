# Native modules

Custom-native code that ships with this template — copied into the
right places after `expo prebuild` by `scripts/install-native.sh`.

## What ships here

| Module | iOS | Android | Notes |
|---|---|---|---|
| `AppNotifications` | `ios/AppNotificationsModule.{swift,m}` | `android/AppNotificationsModule.kt` + `AppNotificationsPackage.kt` + `AppNotificationReceiver.kt` | Local notifications with cold-start tap dispatch. Phase 5. |

## Install flow

```bash
# 1. Generate the native dirs (only needed if you don't have them yet)
./scripts/prebuild.sh

# 2. Copy our custom modules into the right places + patch
#    AppDelegate.swift / MainActivity.kt / MainApplication.kt
./scripts/install-native.sh
```

The install script:
- copies `native/ios/*.{swift,m}` to `ios/<slug>/`
- copies `native/android/*.kt` to
  `android/app/src/main/java/<package-path>/`
- substitutes `<ANDROID_PACKAGE>` in the Kotlin sources for the
  project's actual package
- prints **manual steps** that need a human eye:
  - register `UNUserNotificationCenterDelegate` in `AppDelegate.swift`
  - intercept `from_notification` extras in `MainActivity.kt`
  - add `AppNotificationsPackage()` to `MainApplication.getPackages()`
  - add the `<receiver>` declaration to `AndroidManifest.xml`

The patches are **not** auto-applied because the surrounding files
get edited frequently by Expo and other plugins; clobbering them
would lose work. The manual-step output gives you the exact diff.

## Why custom-native instead of expo-notifications?

The bottom line: cold-start tap dispatch + per-button action intents.

- `expo-notifications` surfaces a tap only after the JS bridge boots,
  which can be too late if your UX wants to react instantly to a
  cold-start tap.
- Our native module writes the tap into UserDefaults /
  SharedPreferences from the platform's *first* callback. JS calls
  `consumePendingNotification()` whenever it's ready and gets the tap.
- Action buttons get full per-button intents (so a "quick reply"
  button can flip state without launching the app at all).

If you don't need either feature, swap to `expo-notifications` and
delete this whole directory + the install-script lines that touch it.

## Phase 7

The cookbook (Phase 7) layers on:
- canonical iOS Swift hello module (RCT_EXTERN_MODULE pattern)
- canonical Android Kotlin hello module (ReactPackage + ReactModule)
- iOS WidgetKit Live Activity scaffold
- gotchas notes (Linking trick on iOS, NativeEventEmitter pitfalls,
  CFBundleVersion matching, etc.)
