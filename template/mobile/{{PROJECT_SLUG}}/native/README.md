# Native modules cookbook

This directory holds **custom native code** — Swift/Objective-C for iOS,
Kotlin/Java for Android — plus the bridges that expose it to the JS layer.

## Why custom native?

Expo's prebuilt modules cover most cases (`expo-notifications`,
`expo-audio`, `expo-sqlite`, etc.). Drop to custom native when you hit one of:

1. **Lifecycle gaps in JS** — e.g. you need to react to a notification tap
   that arrived *before* JavaScript was ready (cold start). The Expo APIs
   surface this only after JS boots, which can be too late if your UX
   depends on consuming the tap immediately.
2. **Platform features without a binding yet** — Live Activity widgets,
   custom audio sessions with backgrounding, watch app integrations,
   App Intents, glance widgets.
3. **Reliability of background work** — iOS audio session management,
   foreground services on Android.

If none of these apply, **stay on the prebuilt modules**. Custom native
adds friction (eject from Expo Go, run on EAS Build / local prebuild).

## What lives here (filled in during Phase 7)

```
native/
├── ios/
│   ├── HelloModule.swift             # canonical RCT_EXTERN module
│   ├── HelloModule.m                 # Objective-C bridge
│   ├── live-activity/                # WidgetKit Live Activity scaffold
│   └── notes.md                      # iOS gotchas (Linking, AppDelegate)
├── android/
│   ├── HelloModule.kt                # ReactContextBaseJavaModule
│   ├── HelloPackage.kt               # ReactPackage registration
│   └── notes.md                      # Android gotchas (DeviceEventEmitter)
└── cookbook/
    ├── notifications.md              # custom notif tap-dispatch pattern
    ├── audio-loop.md                 # background audio loop module
    └── widget-toggle.md              # control widget from JS
```

## Phase 7 roadmap

The mobile barebones (Phase 1) ships *only* this README. Subsequent
phases drop in modules as they're integrated:

- **Phase 5** (push notifications) seeds `notifications.md` with the
  battle-tested tap-dispatch pattern: iOS `Linking` from AppDelegate,
  Android `DeviceEventEmitter` from `MainActivity.onCreate` /
  `onNewIntent`, cold-start `consumePendingNotification()` polling.
- **Phase 7** (cookbook proper) ships the canonical Hello modules,
  Live Activity scaffold, and the rest.

Until then, see the parent project (tranqs) for working examples:
`~/dev/tranqs/app/mobile/tranqs/{ios,android}` is the reference
implementation that informed every pattern in this template.

## Important: `expo prebuild` is destructive

Once you generate `ios/` and `android/` directories, you own them.
`expo prebuild --clean` will overwrite changes you've made. The pattern
this template uses (and that tranqs uses):

1. **Use Expo config plugins** for anything that *can* be expressed via
   plugins (entitlements, Info.plist keys, AndroidManifest permissions).
   Plugins are reproducible — `prebuild --clean` preserves them.
2. **For things that can't be expressed in plugins** (custom Swift code,
   Live Activity targets), commit the native dirs and skip
   `--clean`. Run plain `expo prebuild` to refresh only the parts that
   plugins manage.

Phase 7 ships both: a sample config plugin (`plugins/with-feature.js`)
and a sample committed native module.
