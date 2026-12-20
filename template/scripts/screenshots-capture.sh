#!/usr/bin/env bash
#
# screenshots-capture — run the Maestro flow for every language of the
# app on the booted simulator / emulator, then frame the results.
#
# The app must already be installed (scripts/shots.sh does it all:
# build, simulators, capture, frame). The flow CLEARS the app's data:
# never run it on a simulator you use for testing.
#
# Usage:
#   ./scripts/screenshots-capture.sh phone           # iPhone  → raw/
#   ./scripts/screenshots-capture.sh tablet          # iPad    → raw-tablet/
#   ./scripts/screenshots-capture.sh android         # phone   → raw-android/
#   ./scripts/screenshots-capture.sh androidtablet   # tablet  → raw-androidtablet/
#   ./scripts/screenshots-capture.sh phone en        # one language only
#
# Environment:
#   MAESTRO_DEVICE=<udid|serial>   which device (default: the booted one)
#   SEED=1                         open the demo-data link first
#   NO_FRAME=1                     skip frame-shots.mjs at the end
#
# Raw PNGs land in mobile/{{PROJECT_SLUG}}/screenshots/<raw>/<locale>/.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
APP_DIR="$(cd "$SCRIPT_DIR/../mobile/{{PROJECT_SLUG}}" && pwd)"

GROUP="${1:-phone}"
ONLY="${2:-}"
case "$GROUP" in
    phone)         RAW=raw ;;
    tablet)        RAW=raw-tablet ;;
    android)       RAW=raw-android ;;
    androidtablet) RAW=raw-androidtablet ;;
    -h|--help)
        sed -n '2,21p' "$0" | sed 's/^# \{0,1\}//'
        exit 0
        ;;
    *)
        echo "Usage: $0 [phone|tablet|android|androidtablet] [locale]" >&2
        exit 1
        ;;
esac

case "$GROUP" in
    phone|tablet) PLATFORM=ios; APP_ID="{{IOS_BUNDLE_ID}}" ;;
    *)            PLATFORM=android; APP_ID="{{ANDROID_PACKAGE}}" ;;
esac

if ! command -v maestro >/dev/null 2>&1; then
    echo "Maestro is not installed:" >&2
    echo "  curl -fsSL https://get.maestro.mobile.dev | bash" >&2
    exit 1
fi

cd "$APP_DIR"

# The app's languages, the default first: src/i18n/locales/<code>.ts,
# or a <code>/ folder when the texts are split by feature.
DEFAULT=$(sed -n "s/.*DEFAULT_LOCALE = '\([^']*\)'.*/\1/p" \
    src/i18n/locales/index.ts)
LOCALES=("$DEFAULT")
for file in src/i18n/locales/*.ts src/i18n/locales/*/index.ts; do
    [[ -f "$file" ]] || continue
    if [[ "$(basename "$file")" == index.ts ]]; then
        code=$(basename "$(dirname "$file")")
    else
        code=$(basename "$file" .ts)
    fi
    if [[ "$code" != locales && "$code" != "$DEFAULT" ]]; then
        LOCALES+=("$code")
    fi
done
if [[ -n "$ONLY" ]]; then
    if [[ ! -f "src/i18n/locales/$ONLY.ts" \
        && ! -f "src/i18n/locales/$ONLY/index.ts" ]]; then
        echo "The app doesn't speak '$ONLY' (${LOCALES[*]})." >&2
        exit 1
    fi
    LOCALES=("$ONLY")
fi

DEVICE_ARGS=()
if [[ -n "${MAESTRO_DEVICE:-}" ]]; then
    DEVICE_ARGS=(--device "$MAESTRO_DEVICE")
fi

ios_udid() {
    if [[ -n "${MAESTRO_DEVICE:-}" ]]; then
        echo "$MAESTRO_DEVICE"
        return
    fi
    xcrun simctl list devices booted \
        | grep -Eo '[0-9A-F]{8}-([0-9A-F]{4}-){3}[0-9A-F]{12}' | head -1
}

# pt-BR → pt_BR, en → en_US, es → es_ES
apple_locale() {
    local code="$1"
    if [[ "$code" == *-* ]]; then
        echo "${code/-/_}"
    elif [[ "$code" == en ]]; then
        echo en_US
    else
        echo "${code}_$(echo "$code" | tr '[:lower:]' '[:upper:]')"
    fi
}

# The device in the target language (so system texts and the first
# screen match) and a clean status bar: 9:41, full battery and signal.
prepare_ios() {
    local locale="$1" udid
    udid=$(ios_udid)
    if [[ -z "$udid" ]]; then
        echo "No booted iOS simulator. Try: ./scripts/shots.sh $GROUP" >&2
        exit 1
    fi
    xcrun simctl spawn "$udid" defaults write -g AppleLanguages \
        "(\"$locale\")"
    xcrun simctl spawn "$udid" defaults write -g AppleLocale \
        "$(apple_locale "$locale")"
    # SpringBoard only picks the new language up after a reboot.
    xcrun simctl shutdown "$udid"
    xcrun simctl boot "$udid"
    xcrun simctl bootstatus "$udid" -b >/dev/null
    xcrun simctl status_bar "$udid" override --time "9:41" \
        --dataNetwork wifi --wifiMode active --wifiBars 3 \
        --cellularMode active --cellularBars 4 \
        --batteryState charged --batteryLevel 100
}

# Android: SystemUI demo mode (9:41, full battery, no notification
# icons). The language is switched by the flow, with the in-app
# picker: Play images can't change the system one without root.
prepare_android() {
    local adb_=(adb)
    if [[ -n "${MAESTRO_DEVICE:-}" ]]; then
        adb_=(adb -s "$MAESTRO_DEVICE")
    fi
    local demo=(shell am broadcast -a com.android.systemui.demo)
    "${adb_[@]}" shell settings put global sysui_demo_allowed 1
    "${adb_[@]}" "${demo[@]}" -e command enter >/dev/null
    "${adb_[@]}" "${demo[@]}" -e command clock -e hhmm 0941 >/dev/null
    "${adb_[@]}" "${demo[@]}" -e command battery -e level 100 \
        -e plugged false >/dev/null
    "${adb_[@]}" "${demo[@]}" -e command network -e wifi show \
        -e level 4 -e mobile hide >/dev/null
    "${adb_[@]}" "${demo[@]}" -e command notifications \
        -e visible false >/dev/null
}

for locale in "${LOCALES[@]}"; do
    echo "==> $GROUP · $locale"
    # A fresh set: renamed or removed screens don't linger.
    mkdir -p "screenshots/$RAW/$locale"
    find "screenshots/$RAW/$locale" -name '[0-9][0-9]-*.png' -delete
    if [[ "$PLATFORM" == ios ]]; then
        prepare_ios "$locale"
    else
        prepare_android
    fi
    maestro ${DEVICE_ARGS[@]+"${DEVICE_ARGS[@]}"} test \
        -e APP_ID="$APP_ID" \
        -e OUT="$RAW/$locale" \
        -e LOCALE="$locale" \
        -e SEED="${SEED:-0}" \
        ../../scripts/screenshots.flow.yaml
    # iPadOS draws a window grabber in the bottom-right corner: paint
    # it out, it's system chrome and not the app.
    if [[ "$GROUP" == tablet ]]; then
        node ../../scripts/shots/clean-ipad-corner.mjs \
            "screenshots/$RAW/$locale"
    fi
done

echo ""
echo "Raw screenshots: mobile/{{PROJECT_SLUG}}/screenshots/$RAW/"
echo "Look at every one before uploading: a toast or a half-loaded list"
echo "is easy to miss."

if [[ -z "${NO_FRAME:-}" ]]; then
    echo ""
    echo "==> Framing"
    node ../../scripts/frame-shots.mjs
fi
