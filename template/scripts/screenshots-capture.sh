#!/usr/bin/env bash
#
# screenshots-capture — run the Maestro flow for every language of the
# app on one simulator / emulator.
#
# The app must already be installed: scripts/shots.sh does it all
# (devices, build, capture, frame, check). The flow CLEARS the app's
# data: never run it on a simulator you use for testing.
#
# Usage:
#   ./scripts/screenshots-capture.sh phone           # iPhone  → raw/
#   ./scripts/screenshots-capture.sh tablet          # iPad    → raw-tablet/
#   ./scripts/screenshots-capture.sh android         # phone   → raw-android/
#   ./scripts/screenshots-capture.sh androidtablet   # tablet  → raw-androidtablet/
#   ./scripts/screenshots-capture.sh phone en        # one language only
#
# Resumable: a language that finished gets a .done file next to its
# PNGs and is skipped next time, unless FRESH=1 or it is named. A
# language that fails is tried once more, then the others go on;
# Maestro's log and its last screen are in screenshots/.logs/.
#
# Environment:
#   MAESTRO_DEVICE=<udid|serial>   which device (default: the booted one)
#   SEED=1                         open the demo-data link first
#   FRESH=1                        shoot the finished languages again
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
        sed -n '2,27p' "$0" | sed 's/^# \{0,1\}//'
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
# screen match), light appearance, and a clean status bar: 9:41, full
# battery and signal.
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
    xcrun simctl ui "$udid" appearance light
    xcrun simctl status_bar "$udid" override --time "9:41" \
        --dataNetwork wifi --wifiMode active --wifiBars 3 \
        --cellularMode active --cellularBars 4 \
        --batteryState discharging --batteryLevel 100
}

# Android: light mode, no system animations (steadier shots), media
# volume up (no "muted" toast), and SystemUI demo mode: 9:41, full
# battery, no notification icons. The language is switched by the
# flow, with the in-app picker: Play images can't change the system
# one without root.
prepare_android() {
    local adb_=(adb)
    if [[ -n "${MAESTRO_DEVICE:-}" ]]; then
        adb_=(adb -s "$MAESTRO_DEVICE")
    fi
    local scale
    for scale in window_animation_scale transition_animation_scale \
        animator_duration_scale; do
        "${adb_[@]}" shell settings put global "$scale" 0
    done
    "${adb_[@]}" shell cmd uimode night no >/dev/null
    "${adb_[@]}" shell cmd media_session volume --stream 3 --set 10 \
        >/dev/null 2>&1 || echo "    (couldn't raise the media volume)"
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

# One language, start to finish. Returns non-zero when Maestro fails
# or saves nothing.
capture() {
    local locale="$1" out="screenshots/$RAW/$1"
    local logs="screenshots/.logs/$GROUP/$locale"
    # A fresh set: renamed or removed screens don't linger.
    mkdir -p "$out"
    find "$out" -name '[0-9][0-9]-*.png' -delete
    rm -f "$out/.done"
    rm -rf "$logs"
    if [[ "$PLATFORM" == ios ]]; then
        prepare_ios "$locale"
    else
        prepare_android
    fi
    if ! maestro ${DEVICE_ARGS[@]+"${DEVICE_ARGS[@]}"} test \
        --debug-output "$logs" \
        -e APP_ID="$APP_ID" \
        -e OUT="$RAW/$locale" \
        -e LOCALE="$locale" \
        -e SEED="${SEED:-0}" \
        ../../scripts/screenshots.flow.yaml; then
        return 1
    fi
    local count
    count=$(find "$out" -name '[0-9][0-9]-*.png' | wc -l | tr -d ' ')
    if [[ "$count" -eq 0 ]]; then
        echo "    the flow saved no screenshot" >&2
        return 1
    fi
    # iPadOS draws a window grabber in the bottom-right corner: paint
    # it out, it's system chrome and not the app.
    if [[ "$GROUP" == tablet ]]; then
        node ../../scripts/shots/clean-ipad-corner.mjs "$out"
    fi
    date '+%Y-%m-%d %H:%M' > "$out/.done"
    echo "    ✓ $count screens in $out/"
}

FAILED=()
for locale in "${LOCALES[@]}"; do
    if [[ -f "screenshots/$RAW/$locale/.done" && -z "${FRESH:-}" \
        && -z "$ONLY" ]]; then
        echo "==> $GROUP · $locale: done on $(cat \
            "screenshots/$RAW/$locale/.done"), skipped (--fresh redoes it)"
        continue
    fi
    echo "==> $GROUP · $locale"
    if capture "$locale"; then
        continue
    fi
    echo "==> $GROUP · $locale failed, trying once more"
    if ! capture "$locale"; then
        FAILED+=("$locale")
        echo "    ✗ $locale: see screenshots/.logs/$GROUP/$locale/" >&2
    fi
done

echo ""
echo "Raw screenshots: mobile/{{PROJECT_SLUG}}/screenshots/$RAW/"

if [[ -z "${NO_FRAME:-}" ]]; then
    echo ""
    echo "==> Framing"
    node ../../scripts/frame-shots.mjs
    node ../../scripts/shots/check.mjs --quiet || true
fi

if [[ ${#FAILED[@]} -gt 0 ]]; then
    echo "" >&2
    echo "✗ $GROUP failed in: ${FAILED[*]}. The rest is saved; fix the" \
        "step (maestro studio shows the ids) and run again to resume." >&2
    exit 1
fi
