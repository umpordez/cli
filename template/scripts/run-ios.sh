#!/usr/bin/env bash

set -euo pipefail

usage() {
    cat <<'HELP'

run-ios: build, install and open the app on your iPhone, without Xcode.

On an iPhone the build is Release: nothing to log, so it ends when the
app opens and gives the terminal back. With no iPhone, the simulator.

Usage:
  ./scripts/run-ios.sh                     # the iPhone, or the simulator
  ./scripts/run-ios.sh --device "iPhone X" # one device, by name
  ./scripts/run-ios.sh --device            # choose from a list
  ./scripts/run-ios.sh --debug             # Debug on the iPhone, with Metro
  ./scripts/run-ios.sh --simulator         # Debug on the simulator
  ./scripts/run-ios.sh --clean             # wipe ios/build first
HELP
}

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
APP_DIR="$(cd "$SCRIPT_DIR/../${UMPORDEZ_APP:-{{MOBILE_DIR}}}" && pwd)"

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

run_on_simulator() {
    exec npx expo run:ios
}

run_on_device() {
    if [[ $DEBUG -eq 1 ]]; then
        exec npx expo run:ios --device "$@"
    fi
    SECONDS=0
    npx expo run:ios --device "$@" --configuration Release --no-bundler
    echo "==> On the device in $((SECONDS / 60))m$((SECONDS % 60))s."
}

reachable_devices() {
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
                    console.log(udid);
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

DEVICES="$(reachable_devices)"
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
