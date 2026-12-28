#!/usr/bin/env bash

set -euo pipefail

usage() {
    cat <<'HELP'

run-ios: build, install and open the app on your iPhone, without Xcode.

On an iPhone the build is Release: nothing to log, so it ends when the
app opens and gives the terminal back. With no iPhone, the simulator.

Usage:
  ./scripts/app/run-ios.sh                     # the iPhone, or the simulator
  ./scripts/app/run-ios.sh --device "iPhone X" # one device, by name
  ./scripts/app/run-ios.sh --device            # choose from a list
  ./scripts/app/run-ios.sh --debug             # Debug on the iPhone, with Metro
  ./scripts/app/run-ios.sh --simulator         # Debug on the simulator
  ./scripts/app/run-ios.sh --clean             # wipe ios/build first
HELP
}

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
APP_DIR="$(cd "$SCRIPT_DIR/../../${UMPORDEZ_APP:-{{MOBILE_DIR}}}" && pwd)"

CLEAN=0
FORCE_SIM=0
FORCE_DEVICE=0
DEBUG=0
DEVICE_NAME=""

while [[ $# -gt 0 ]]; do
    case "$1" in
        --clean)
            CLEAN=1
            shift
            ;;
        --debug)
            DEBUG=1
            shift
            ;;
        --simulator|--sim)
            FORCE_SIM=1
            shift
            ;;
        --device)
            FORCE_DEVICE=1
            shift
            if [[ $# -gt 0 && "$1" != --* ]]; then
                DEVICE_NAME="$1"
                shift
            fi
            ;;
        -h|--help)
            usage
            exit 0
            ;;
        *)
            echo "Unknown flag: $1" >&2
            echo "Try: $0 --help" >&2
            exit 1
            ;;
    esac
done

cd "$APP_DIR"

"$SCRIPT_DIR/clean-appledouble.sh" "$APP_DIR"

if [[ $CLEAN -eq 1 ]]; then
    echo "==> Cleaning iOS build artifacts..."
    rm -rf ios/build
fi

EXPO_CLI="node_modules/@expo/cli/build/src/start/platforms/ios"

expo_can_open_devices() {
    [[ -d "$(xcode-select -p 2>/dev/null)/Applications/Simulator.app" ]] \
        || [[ ! -d "$EXPO_CLI" ]] \
        || grep -rq DeviceHub "$EXPO_CLI"
}

build_with_xcode() {
    local configuration="$1" platform="$2" workspace scheme log products
    shift 2
    if [[ ! -d ios ]]; then
        "$SCRIPT_DIR/prebuild.sh" --platform ios
    fi
    if ! cmp -s ios/Podfile.lock ios/Pods/Manifest.lock; then
        (cd ios && pod install)
    fi
    workspace="$(find ios -maxdepth 1 -name '*.xcworkspace' | head -1)"
    scheme="$(basename "$workspace" .xcworkspace)"
    log="ios/build/run-ios.log"
    products="ios/build/run/Build/Products/$configuration-$platform"
    mkdir -p ios/build
    echo "==> Building with Xcode, log: $APP_DIR/$log"
    if ! xcodebuild -workspace "$workspace" -scheme "$scheme" \
        -configuration "$configuration" -derivedDataPath ios/build/run \
        "$@" build >"$log" 2>&1; then
        grep -E 'error:|BUILD FAILED' "$log" | sort -u | head -20 >&2 || true
        echo "Build failed: $APP_DIR/$log" >&2
        exit 65
    fi
    BUILT_APP="$products/$scheme.app"
    BUNDLE_ID="$(plutil -extract CFBundleIdentifier raw -o - \
        "$BUILT_APP/Info.plist")"
}

open_with_metro() {
    (
        until curl -sf http://localhost:8081/status >/dev/null; do
            sleep 1
        done
        "$@"
    ) &
    exec npx expo start
}

run_on_simulator_with_xcode() {
    local udid
    udid="$(xcrun simctl list devices booted | grep iPhone \
        | grep -oE '[0-9A-F-]{36}' | head -1 || true)"
    if [[ -z "$udid" ]]; then
        udid="$(xcrun simctl list devices available | grep iPhone \
            | grep -oE '[0-9A-F-]{36}' | head -1 || true)"
        if [[ -z "$udid" ]]; then
            echo "No iPhone simulator in this Xcode." >&2
            exit 1
        fi
        xcrun simctl boot "$udid"
    fi
    open -b com.apple.dt.Devices 2>/dev/null || true
    build_with_xcode Debug iphonesimulator -destination "id=$udid"
    xcrun simctl install "$udid" "$BUILT_APP"
    open_with_metro xcrun simctl launch --terminate-running-process \
        "$udid" "$BUNDLE_ID"
}

run_on_device_with_xcode() {
    local name="${1:-}" found udid configuration=Release
    found="$(paired_devices)"
    if [[ -n "$name" ]]; then
        found="$(awk -F'\t' -v name="$name" \
            '$1 == name || $2 == name' <<<"$found")"
    fi
    if [[ -z "$found" ]]; then
        echo "iPhone not found: connect it, unlock it, trust this Mac." >&2
        exit 1
    fi
    if [[ "$(grep -c . <<<"$found")" -gt 1 ]]; then
        echo "Choose one with --device \"<name>\":" >&2
        cut -f2 <<<"$found" >&2
        exit 1
    fi
    udid="$(cut -f1 <<<"$found")"
    if [[ $DEBUG -eq 1 ]]; then
        configuration=Debug
    fi
    build_with_xcode "$configuration" iphoneos -destination "id=$udid" \
        -allowProvisioningUpdates -allowProvisioningDeviceRegistration
    xcrun devicectl device install app --device "$udid" "$BUILT_APP"
    set -- xcrun devicectl device process launch --terminate-existing \
        --device "$udid" "$BUNDLE_ID"
    if [[ $DEBUG -eq 1 ]]; then
        open_with_metro "$@"
    fi
    "$@"
}

run_on_simulator() {
    if ! expo_can_open_devices; then
        run_on_simulator_with_xcode
    fi
    exec npx expo run:ios
}

run_on_device() {
    if ! expo_can_open_devices; then
        SECONDS=0
        run_on_device_with_xcode "$@"
        echo "==> On the device in $((SECONDS / 60))m$((SECONDS % 60))s."
        return
    fi
    if [[ $DEBUG -eq 1 ]]; then
        exec npx expo run:ios --device "$@"
    fi
    SECONDS=0
    npx expo run:ios --device "$@" --configuration Release --no-bundler
    echo "==> On the device in $((SECONDS / 60))m$((SECONDS % 60))s."
}

paired_devices() {
    local list
    list="$(mktemp)"
    if xcrun devicectl list devices --json-output "$list" >/dev/null; then
        node -e '
            const { readFileSync } = require("node:fs");
            const { result } = JSON.parse(readFileSync(process.argv[1]));
            for (const device of result.devices) {
                const { deviceType, reality, udid } =
                    device.hardwareProperties;
                const { pairingState, tunnelState } =
                    device.connectionProperties;
                if (/^(iPhone|iPad)$/.test(deviceType)
                    && reality === "physical"
                    && pairingState === "paired"
                    && tunnelState !== "unavailable") {
                    const { name } = device.deviceProperties ?? {};
                    console.log(`${udid}\t${name ?? ""}`);
                }
            }
        ' "$list"
    fi
    rm -f "$list"
}

if [[ $FORCE_SIM -eq 1 ]]; then
    echo "==> Target: iOS simulator"
    run_on_simulator
fi

if [[ -n "$DEVICE_NAME" ]]; then
    echo "==> Target: device '$DEVICE_NAME'"
    run_on_device "$DEVICE_NAME"
    exit 0
fi

DEVICES="$(paired_devices | cut -f1)"
COUNT="$(grep -c . <<<"$DEVICES" || true)"

if [[ $FORCE_DEVICE -eq 1 || $COUNT -gt 1 ]]; then
    echo "==> Target: physical device, from the list"
    run_on_device
elif [[ $COUNT -eq 1 ]]; then
    echo "==> Target: the connected device"
    run_on_device "$DEVICES"
elif [[ $DEBUG -eq 1 ]]; then
    echo "No iPhone found: connect and unlock it, or use --simulator." >&2
    exit 1
else
    echo "==> No iPhone found, using the simulator..."
    run_on_simulator
fi
