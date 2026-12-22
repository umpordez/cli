// This app runs entirely on the device: no API, no login.
// `umpordez add server` adds the API settings here.

// Where "Rate the app" sends people. Empty hides the row: fill each
// one when the app is live in that store.
//   App Store: the number in App Store Connect → App Information →
//              Apple ID (the 1234567890 of apps.apple.com/app/id…)
//   Play:      the package, {{ANDROID_PACKAGE}}
const APP_STORE_ID = '';
const PLAY_PACKAGE = '';

export default {
    scheme: '{{MOBILE_SCHEME}}',
    store: { appStoreId: APP_STORE_ID, playPackage: PLAY_PACKAGE }
};
