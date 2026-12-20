#!/usr/bin/env bash
#
# shots — store screenshots in one command: build the app, boot the
# simulators, capture every language, frame them for the stores.
#
# Usage:
#   ./scripts/shots.sh                 iPhone (+ iPad when app.json
#                                      supportsTablet), every language
#   ./scripts/shots.sh phone [locale]  one device (phone | tablet |
#                                      android | androidtablet)
#   ./scripts/shots.sh --mock          no simulator: drawn mockups
#   ./scripts/shots.sh --build         rebuild the app first (after a
#                                      code change; else it reuses the
#                                      installed one)
#   ./scripts/shots.sh --seed          demo data (docs/screenshots.md)
#
# iOS uses its own simulators ("{{PROJECT_SLUG}} shots iPhone" and
# "… iPad", created once) because the flow wipes the app's data.
# Pick other models with SHOTS_IPHONE / SHOTS_IPAD (device type names
# from `xcrun simctl list devicetypes`). Android uses the running
# emulator, or starts SHOTS_AVD (androidtablet: SHOTS_AVD_TABLET).
#
# Upload-ready files: mobile/{{PROJECT_SLUG}}/screenshots/store/
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
APP_DIR="$(cd "$SCRIPT_DIR/../mobile/{{PROJECT_SLUG}}" && pwd)"
IOS_ID="{{IOS_BUNDLE_ID}}"
ANDROID_ID="{{ANDROID_PACKAGE}}"
IPHONE="${SHOTS_IPHONE:-iPhone 17 Pro Max}"
IPAD="${SHOTS_IPAD:-iPad Pro 13-inch}"

GROUPS_=()
LOCALE=""
BUILD=0
MOCK=0
SEED=0
while [[ $# -gt 0 ]]; do
    case "$1" in
        phone|tablet|android|androidtablet) GROUPS_+=("$1") ;;
        --build) BUILD=1 ;;
        --mock) MOCK=1 ;;
        --seed) SEED=1 ;;
        -h|--help)
            sed -n '2,23p' "$0" | sed 's/^# \{0,1\}//'
            exit 0
            ;;
        -*)
            echo "Unknown flag: $1 (try --help)" >&2
            exit 1
            ;;
        *) LOCALE="$1" ;;
    esac
    shift
done

summary() {
    local root="$1"
    echo ""
    echo "Upload-ready (look at every image first):"
    for dir in "$root"/*/; do
        [[ -d "$dir" && "$(basename "$dir")" != _selftest ]] || continue
        local n
        n=$(find "$dir" -name '*.png' | wc -l | tr -d ' ')
        printf '  %-42s %s images\n' "${dir#"$APP_DIR"/}" "$n"
    done
    cat <<'EOF'

  App Store Connect  iphone69/ (6.9", required) · ipad/ (13")
  Google Play        android/ · androidtablet/ (first 8 each)
                     feature-graphic/feature-graphic.png (1024×500)
EOF
}

if [[ $MOCK -eq 1 ]]; then
    node "$SCRIPT_DIR/gen-mockups.mjs"
    node "$SCRIPT_DIR/frame-shots.mjs" --source=mock
    summary "$APP_DIR/screenshots/mock/store"
    exit 0
fi

if [[ ${#GROUPS_[@]} -eq 0 ]]; then
    if [[ "$(uname)" != Darwin ]]; then
        echo "iOS simulators need a Mac: try 'android' or '--mock'." >&2
        exit 1
    fi
    GROUPS_=(phone)
    # iPad screenshots only when the app runs on iPad (app.json).
    if grep -Eq '"supportsTablet": *true' "$APP_DIR/app.json"; then
        GROUPS_+=(tablet)
    fi
fi

# ── iOS ─────────────────────────────────────────────────────────────

ios_simulator() {
    local model="$1" label="$2" name udid type runtime
    name="{{PROJECT_SLUG}} shots $label"
    udid=$(xcrun simctl list devices \
        | grep -F "    $name (" \
        | grep -Eo '[0-9A-F]{8}-([0-9A-F]{4}-){3}[0-9A-F]{12}' \
        | head -1 || true)
    if [[ -z "$udid" ]]; then
        # Newest device type whose name starts with the model.
        type=$(xcrun simctl list devicetypes \
            | grep -F "$model" \
            | grep -Eo 'com\.apple\.CoreSimulator\.SimDeviceType\.[^)]+' \
            | sort -V | tail -1 || true)
        runtime=$(xcrun simctl list runtimes \
            | grep -Eo 'com\.apple\.CoreSimulator\.SimRuntime\.iOS-[0-9-]+' \
            | sort -V | tail -1 || true)
        if [[ -z "$type" || -z "$runtime" ]]; then
            echo "No '$model' simulator or iOS runtime in Xcode." >&2
            echo "Install one in Xcode → Settings → Components." >&2
            exit 1
        fi
        udid=$(xcrun simctl create "$name" "$type" "$runtime")
        echo "    created simulator '$name'" >&2
    fi
    xcrun simctl boot "$udid" 2>/dev/null || true
    xcrun simctl bootstatus "$udid" -b >/dev/null
    open -a Simulator --args -CurrentDeviceUDID "$udid"
    echo "$udid"
}

ios_install() {
    local udid="$1"
    if [[ $BUILD -eq 0 ]] \
        && xcrun simctl get_app_container "$udid" "$IOS_ID" \
            >/dev/null 2>&1; then
        return
    fi
    echo "==> Building a Release app for the simulator"
    "$SCRIPT_DIR/clean-appledouble.sh" "$APP_DIR"
    (cd "$APP_DIR" && EXPO_PUBLIC_SHOTS=$SEED npx expo run:ios \
        --configuration Release --device "$udid" --no-bundler)
}

# ── Android ─────────────────────────────────────────────────────────

android_device() {
    local avd="$1" serial
    serial=$(adb devices | awk 'NR > 1 && $2 == "device" { print $1; exit }')
    if [[ -n "$serial" && -z "$avd" ]]; then
        echo "$serial"
        return
    fi
    if [[ -z "$avd" ]]; then
        avd=$(emulator -list-avds | head -1)
    fi
    if [[ -z "$avd" ]]; then
        echo "No emulator: create one in Android Studio → Device Manager." >&2
        exit 1
    fi
    echo "    starting emulator $avd" >&2
    emulator -avd "$avd" -no-snapshot-save >/dev/null 2>&1 &
    adb wait-for-device
    until [[ "$(adb shell getprop sys.boot_completed 2>/dev/null \
        | tr -d '\r')" == 1 ]]; do
        sleep 2
    done
    adb devices | awk 'NR > 1 && $2 == "device" { print $1; exit }'
}

android_install() {
    local serial="$1"
    if [[ $BUILD -eq 0 ]] \
        && adb -s "$serial" shell pm path "$ANDROID_ID" >/dev/null 2>&1; then
        return
    fi
    echo "==> Building a release app for $serial"
    (cd "$APP_DIR" && ANDROID_SERIAL="$serial" EXPO_PUBLIC_SHOTS=$SEED \
        npx expo run:android --variant release --no-bundler)
}

# ── Capture ─────────────────────────────────────────────────────────

for group in "${GROUPS_[@]}"; do
    echo "==> $group"
    case "$group" in
        phone)
            device=$(ios_simulator "$IPHONE" iPhone)
            ios_install "$device"
            ;;
        tablet)
            device=$(ios_simulator "$IPAD" iPad)
            ios_install "$device"
            ;;
        android)
            device=$(android_device "${SHOTS_AVD:-}")
            android_install "$device"
            ;;
        androidtablet)
            if [[ -z "${SHOTS_AVD_TABLET:-}" ]]; then
                echo "Set SHOTS_AVD_TABLET to a tablet emulator" \
                    "(emulator -list-avds)." >&2
                exit 1
            fi
            device=$(android_device "$SHOTS_AVD_TABLET")
            android_install "$device"
            ;;
    esac
    MAESTRO_DEVICE="$device" SEED=$SEED NO_FRAME=1 \
        "$SCRIPT_DIR/screenshots-capture.sh" "$group" ${LOCALE:+"$LOCALE"}
done

echo ""
echo "==> Framing"
node "$SCRIPT_DIR/frame-shots.mjs"
summary "$APP_DIR/screenshots/store"
