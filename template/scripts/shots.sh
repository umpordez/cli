#!/usr/bin/env bash
#
# shots — store screenshots in one command: start the simulators and
# emulators, build the app, capture every language, frame the images
# at the store sizes and check them.
#
# Usage:
#   ./scripts/shots.sh                 everything this machine can shoot
#   ./scripts/shots.sh ios             iPhone 6.9" (+ iPad 13" when
#                                      app.json supportsTablet)
#   ./scripts/shots.sh play            Android phone + tablet
#   ./scripts/shots.sh phone [locale]  one device: phone | tablet |
#                                      android | androidtablet
#   ./scripts/shots.sh --build         rebuild the app first (after a
#                                      code change), shoot everything again
#   ./scripts/shots.sh --fresh         shoot again what is already done
#   ./scripts/shots.sh --seed          demo data (docs/screenshots.md)
#   ./scripts/shots.sh --mock          no simulator: drawn mockups
#   ./scripts/shots.sh --check         only list and check store/
#   ./scripts/shots.sh clean           free the disk: delete the devices
#                                      and builds this script made
#   ./scripts/shots.sh --clean         the same, after the run
#
# Resumable: each language that finishes on a device is kept, so after
# a failure the same command picks up where it stopped.
#
# It uses devices of its own, created on first use, because the flow
# wipes the app's data: simulators "{{PROJECT_SLUG}} shots iPhone" and
# "… iPad", emulators {{PROJECT_SLUG}}_shots_phone and _tablet. Other
# models: SHOTS_IPHONE / SHOTS_IPAD (xcrun simctl list devicetypes),
# SHOTS_AVD / SHOTS_AVD_TABLET (emulator -list-avds). SHOTS_HEADLESS=1
# runs the emulators without a window.
#
# Upload-ready files: mobile/{{PROJECT_SLUG}}/screenshots/store/.
# The App Store sets are then listed in store.config.json, so
# `eas metadata:push` sends them; play-listing.mjs sends Play's.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
APP_DIR="$(cd "$SCRIPT_DIR/../mobile/{{PROJECT_SLUG}}" && pwd)"
SHOTS_DIR="$APP_DIR/screenshots"
SLUG="{{PROJECT_SLUG}}"
IOS_ID="{{IOS_BUNDLE_ID}}"
ANDROID_ID="{{ANDROID_PACKAGE}}"
IPHONE="${SHOTS_IPHONE:-iPhone 17 Pro Max}"
IPAD="${SHOTS_IPAD:-iPad Pro 13-inch}"

DEVICES=()
LOCALE=""
BUILD=0
MOCK=0
SEED=0
FRESH=""
CHECK=0
CLEAN=0
CLEAN_ONLY=0
while [[ $# -gt 0 ]]; do
    case "$1" in
        phone|tablet|android|androidtablet) DEVICES+=("$1") ;;
        ios) DEVICES+=(ios) ;;
        play) DEVICES+=(android androidtablet) ;;
        all) DEVICES+=(all) ;;
        clean) CLEAN_ONLY=1 ;;
        --clean) CLEAN=1 ;;
        --build) BUILD=1; FRESH=1 ;;
        --fresh) FRESH=1 ;;
        --mock) MOCK=1 ;;
        --seed) SEED=1 ;;
        --check) CHECK=1 ;;
        -h|--help)
            sed -n '2,36p' "$0" | sed 's/^# \{0,1\}//'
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

if [[ $CHECK -eq 1 ]]; then
    exec node "$SCRIPT_DIR/shots/check.mjs"
fi

if [[ $MOCK -eq 1 ]]; then
    node "$SCRIPT_DIR/gen-mockups.mjs"
    node "$SCRIPT_DIR/frame-shots.mjs" --source=mock
    exec node "$SCRIPT_DIR/shots/check.mjs" --source=mock
fi

# ── Which devices ───────────────────────────────────────────────────

SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Library/Android/sdk}}"
if [[ ! -d "$SDK" && -d "$HOME/Android/Sdk" ]]; then
    SDK="$HOME/Android/Sdk"
fi
ADB="$SDK/platform-tools/adb"
EMULATOR="$SDK/emulator/emulator"
command -v adb >/dev/null 2>&1 && [[ ! -x "$ADB" ]] && ADB=adb
command -v emulator >/dev/null 2>&1 && [[ ! -x "$EMULATOR" ]] \
    && EMULATOR=emulator

has_ios() {
    [[ "$(uname)" == Darwin ]] && xcrun simctl help >/dev/null 2>&1
}

has_android() {
    [[ -x "$EMULATOR" || "$EMULATOR" == emulator ]] \
        && [[ -x "$ADB" || "$ADB" == adb ]]
}

ios_devices() {
    echo phone
    # iPad screenshots only when the app runs on iPad (app.json).
    if grep -Eq '"supportsTablet": *true' "$APP_DIR/app.json"; then
        echo tablet
    fi
}

GROUPS_=()
if [[ ${#DEVICES[@]} -eq 0 && $CLEAN_ONLY -eq 0 ]]; then
    DEVICES=(all)
fi
for d in ${DEVICES[@]+"${DEVICES[@]}"}; do
    case "$d" in
        all)
            if has_ios; then
                while read -r x; do GROUPS_+=("$x"); done < <(ios_devices)
            else
                echo "    (no Xcode: skipping iOS)"
            fi
            if has_android; then
                GROUPS_+=(android androidtablet)
            else
                echo "    (no Android SDK in $SDK: skipping Android)"
            fi
            ;;
        ios)
            while read -r x; do GROUPS_+=("$x"); done < <(ios_devices)
            ;;
        *) GROUPS_+=("$d") ;;
    esac
done
if [[ ${#GROUPS_[@]} -eq 0 && $CLEAN_ONLY -eq 0 ]]; then
    echo "No simulator or emulator on this machine: try --mock." >&2
    exit 1
fi

# A build made for screenshots knows whether it answers the demo-data
# link (EXPO_PUBLIC_SHOTS): one made without it is built again.
stamp() {
    echo "$SHOTS_DIR/.build-$1"
}

needs_build() {
    local platform="$1"
    [[ $BUILD -eq 1 ]] && return 0
    [[ "$(cat "$(stamp "$platform")" 2>/dev/null)" != "seed=$SEED" ]] \
        && [[ $SEED -eq 1 ]]
}

mkdir -p "$SHOTS_DIR"

# ── iOS ─────────────────────────────────────────────────────────────

ios_simulator() {
    local model="$1" label="$2" name udid type runtime
    if ! has_ios; then
        echo "iOS simulators need a Mac with Xcode: try 'play' or" \
            "'--mock'." >&2
        exit 1
    fi
    name="$SLUG shots $label"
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
        if [[ -z "$runtime" ]]; then
            echo "No iOS runtime in Xcode. Install one:" >&2
            echo "  xcodebuild -downloadPlatform iOS" >&2
            echo "  (or Xcode → Settings → Components)" >&2
            exit 1
        fi
        if [[ -z "$type" ]]; then
            echo "No '$model' simulator model in this Xcode. Pick one" \
                "it has:" >&2
            xcrun simctl list devicetypes | grep -E 'iPhone|iPad' \
                | sed 's/ (com.*//; s/^/  /' | tail -12 >&2
            echo "  then: SHOTS_IPHONE=\"…\" (or SHOTS_IPAD) ./scripts/shots.sh" \
                >&2
            exit 1
        fi
        udid=$(xcrun simctl create "$name" "$type" "$runtime")
        echo "    created simulator '$name'" >&2
    fi
    xcrun simctl boot "$udid" 2>/dev/null || true
    xcrun simctl bootstatus "$udid" -b >/dev/null
    # Show it (the capture works without the window too).
    open -a Simulator --args -CurrentDeviceUDID "$udid" 2>/dev/null \
        || open "$(xcode-select -p)/Applications/Simulator.app" \
            --args -CurrentDeviceUDID "$udid" 2>/dev/null \
        || true
    echo "$udid"
}

# Built once (Release, no dev menu); other simulators get a copy.
IOS_APP=""
IOS_BUILD="$APP_DIR/ios/build/shots"
ios_install() {
    local udid="$1"
    if [[ -n "$IOS_APP" ]]; then
        xcrun simctl install "$udid" "$IOS_APP"
        return
    fi
    if ! needs_build ios; then
        if xcrun simctl get_app_container "$udid" "$IOS_ID" \
            >/dev/null 2>&1; then
            return
        fi
        # Built before (for the iPhone, when this is the iPad)?
        IOS_APP=$(find "$IOS_BUILD/Build/Products/Release-iphonesimulator" \
            -maxdepth 1 -name '*.app' 2>/dev/null | head -1 || true)
        if [[ -n "$IOS_APP" ]]; then
            xcrun simctl install "$udid" "$IOS_APP"
            return
        fi
    fi
    ios_build "$udid"
    xcrun simctl install "$udid" "$IOS_APP"
}

# Release build (no dev menu) into ios/build/shots, the same folder
# every time: Xcode's own DerivedData would keep another copy of
# several GB. ./scripts/shots.sh clean removes it.
ios_build() {
    local udid="$1" workspace scheme log
    log="$SHOTS_DIR/.logs/xcodebuild.log"
    mkdir -p "$(dirname "$log")"
    "$SCRIPT_DIR/clean-appledouble.sh" "$APP_DIR"
    if [[ ! -d "$APP_DIR/ios" ]]; then
        echo "==> No ios/ yet: expo prebuild"
        "$SCRIPT_DIR/prebuild.sh" --platform ios
    elif [[ ! -d "$APP_DIR/ios/Pods" ]]; then
        echo "==> pod install"
        (cd "$APP_DIR/ios" && pod install)
    fi
    workspace=$(find "$APP_DIR/ios" -maxdepth 1 -name '*.xcworkspace' \
        | head -1)
    scheme=$(basename "$workspace" .xcworkspace)
    echo "==> Building a Release app for the simulator (seed=$SEED)," \
        "log: ${log#"$APP_DIR"/}"
    if ! EXPO_PUBLIC_SHOTS=$SEED xcodebuild \
        -workspace "$workspace" -scheme "$scheme" \
        -configuration Release -sdk iphonesimulator \
        -destination "id=$udid" \
        -derivedDataPath "$IOS_BUILD" >"$log" 2>&1; then
        grep -E 'error:|BUILD FAILED' "$log" | head -20 >&2
        echo "Build failed: $log" >&2
        exit 1
    fi
    IOS_APP=$(find "$IOS_BUILD/Build/Products/Release-iphonesimulator" \
        -maxdepth 1 -name '*.app' | head -1)
    echo "seed=$SEED" > "$(stamp ios)"
}

# ── Android ─────────────────────────────────────────────────────────

AVD_HOME="${ANDROID_AVD_HOME:-${ANDROID_USER_HOME:-$HOME/.android}/avd}"

# Writes an AVD by hand (what avdmanager does), from the newest system
# image installed for this machine's CPU: no cmdline-tools needed.
create_avd() {
    local name="$1" kind="$2" abi arch image api tag w h dpi
    if [[ "$(uname -m)" == arm64 || "$(uname -m)" == aarch64 ]]; then
        abi=arm64-v8a
        arch=arm64
    else
        abi=x86_64
        arch=x86_64
    fi
    image=$(find "$SDK/system-images" -mindepth 3 -maxdepth 3 -type d \
        -name "$abi" 2>/dev/null \
        | grep -E '/(google_apis_playstore|google_apis|default)/' \
        | sed "s|^$SDK/||" | sort -V | tail -1 || true)
    if [[ -z "$image" ]]; then
        cat >&2 <<EOF
No Android system image for $abi, so no emulator to create. Install
one (once), then run this again:
  Android Studio → Settings → Languages & Frameworks → Android SDK →
  SDK Platforms → Show Package Details → "Google Play $abi System Image"
or, with the command-line tools:
  sdkmanager "system-images;android-36;google_apis_playstore;$abi"
EOF
        exit 1
    fi
    api=$(echo "$image" | cut -d/ -f2)
    local play=false
    if [[ "$image" == */google_apis_playstore/* ]]; then
        play=true
    fi
    tag=$(echo "$image" | cut -d/ -f3)
    if [[ "$kind" == tablet ]]; then
        w=1600; h=2560; dpi=320    # Pixel Tablet, portrait
    else
        w=1080; h=2400; dpi=420    # Pixel 7 class
    fi
    mkdir -p "$AVD_HOME/$name.avd"
    cat > "$AVD_HOME/$name.ini" <<EOF
avd.ini.encoding=UTF-8
path=$AVD_HOME/$name.avd
path.rel=avd/$name.avd
target=$api
EOF
    cat > "$AVD_HOME/$name.avd/config.ini" <<EOF
AvdId=$name
avd.ini.displayname=$name
avd.ini.encoding=UTF-8
abi.type=$abi
hw.cpu.arch=$arch
hw.cpu.ncore=4
hw.ramSize=4096
vm.heapSize=512
disk.dataPartition.size=6G
image.sysdir.1=$image/
tag.id=$tag
PlayStore.enabled=$play
hw.lcd.width=$w
hw.lcd.height=$h
hw.lcd.density=$dpi
hw.initialOrientation=portrait
hw.keyboard=yes
hw.mainKeys=no
hw.gpu.enabled=yes
hw.gpu.mode=auto
hw.audioInput=no
hw.camera.back=none
hw.camera.front=none
hw.sdCard=no
showDeviceFrame=no
fastboot.forceColdBoot=no
EOF
    # Only emulators with this mark are deleted by `shots.sh clean`.
    touch "$AVD_HOME/$name.avd/.made-by-shots"
    echo "    created emulator $name ($image, ${w}×${h})" >&2
}

# Starts (or reuses) the emulator for `phone` or `tablet` on a fixed
# port, so its serial is known: emulator-5570 / emulator-5572.
android_device() {
    local kind="$1" avd port serial log i
    if [[ "$kind" == tablet ]]; then
        avd="${SHOTS_AVD_TABLET:-${SLUG}_shots_tablet}"
        port=5572
    else
        avd="${SHOTS_AVD:-${SLUG}_shots_phone}"
        port=5570
    fi
    serial="emulator-$port"
    if ! has_android; then
        echo "No Android SDK in $SDK (set ANDROID_HOME). Install" \
            "Android Studio, or try 'ios' or '--mock'." >&2
        exit 1
    fi
    if [[ "$("$ADB" -s "$serial" get-state 2>/dev/null)" == device ]]; then
        echo "$serial"
        return
    fi
    if ! "$EMULATOR" -list-avds 2>/dev/null | grep -qx "$avd"; then
        if [[ "$avd" != "${SLUG}_shots_$kind" ]]; then
            echo "No emulator '$avd'. These exist:" >&2
            "$EMULATOR" -list-avds | sed 's/^/  /' >&2
            exit 1
        fi
        create_avd "$avd" "$kind"
    fi
    log="$SHOTS_DIR/.logs/emulator-$kind.log"
    mkdir -p "$(dirname "$log")"
    echo "    starting emulator $avd ($serial)" >&2
    "$EMULATOR" -avd "$avd" -port "$port" -no-snapshot-save -no-audio \
        -no-boot-anim ${SHOTS_HEADLESS:+-no-window} >"$log" 2>&1 &
    local pid=$!
    for i in $(seq 1 150); do
        if ! kill -0 "$pid" 2>/dev/null; then
            echo "The emulator stopped while starting:" >&2
            tail -15 "$log" >&2
            exit 1
        fi
        if [[ "$("$ADB" -s "$serial" shell getprop sys.boot_completed \
            2>/dev/null | tr -d '\r')" == 1 ]]; then
            echo "$serial"
            return
        fi
        sleep 2
    done
    echo "The emulator didn't finish booting in 5 minutes: $log" >&2
    exit 1
}

# Built once (release variant, signed with the debug key: fine for
# screenshots); other emulators get the same APK.
ANDROID_APK=""
android_install() {
    local serial="$1"
    if [[ -n "$ANDROID_APK" ]]; then
        "$ADB" -s "$serial" install -r "$ANDROID_APK" >/dev/null
        return
    fi
    local apk_dir="$APP_DIR/android/app/build/outputs/apk/release"
    if ! needs_build android; then
        if "$ADB" -s "$serial" shell pm path "$ANDROID_ID" 2>/dev/null \
            | grep -q package:; then
            return
        fi
        ANDROID_APK=$(find "$apk_dir" -name '*.apk' 2>/dev/null \
            | head -1 || true)
        if [[ -n "$ANDROID_APK" ]]; then
            "$ADB" -s "$serial" install -r "$ANDROID_APK" >/dev/null
            return
        fi
    fi
    echo "==> Building a release app for $serial (seed=$SEED)"
    (cd "$APP_DIR" && ANDROID_SERIAL="$serial" EXPO_PUBLIC_SHOTS=$SEED \
        npx expo run:android --variant release --device "$serial" \
        --no-bundler)
    echo "seed=$SEED" > "$(stamp android)"
    ANDROID_APK=$(find "$apk_dir" -name '*.apk' 2>/dev/null \
        | head -1 || true)
}

# ── Clean ───────────────────────────────────────────────────────────
# Deletes only what this script makes: its simulators and emulators
# (an emulator only when it carries the .made-by-shots mark), the
# shots build, the Android build outputs and the logs. Keeps the
# screenshots themselves (raw*/, store/).

FREED=0

kb() {
    du -sk "$@" 2>/dev/null | awk '{ s += $1 } END { print s + 0 }'
}

human() {
    awk -v k="$1" 'BEGIN {
        if (k >= 1048576) { printf "%.1f GB", k / 1048576 }
        else { printf "%.0f MB", k / 1024 }
    }'
}

remove() {
    local path size
    for path in "$@"; do
        [[ -e "$path" ]] || continue
        size=$(kb "$path")
        FREED=$((FREED + size))
        rm -rf "$path"
        echo "    removed ${path#"$APP_DIR"/} ($(human "$size"))"
    done
}

clean_up() {
    local label name udid size kind dir port dd
    echo "==> Freeing the disk"
    if has_ios; then
        for label in iPhone iPad; do
            name="$SLUG shots $label"
            udid=$(xcrun simctl list devices | grep -F "    $name (" \
                | grep -Eo '[0-9A-F]{8}-([0-9A-F]{4}-){3}[0-9A-F]{12}' \
                | head -1 || true)
            [[ -n "$udid" ]] || continue
            size=$(kb "$HOME/Library/Developer/CoreSimulator/Devices/$udid")
            xcrun simctl shutdown "$udid" 2>/dev/null || true
            xcrun simctl delete "$udid"
            FREED=$((FREED + size))
            echo "    deleted simulator '$name' ($(human "$size"))"
        done
        # Simulators whose iOS version was uninstalled: dead weight.
        xcrun simctl delete unavailable 2>/dev/null || true
    fi
    remove "$IOS_BUILD"
    remove "$APP_DIR/android/app/build" "$APP_DIR/android/build" \
        "$APP_DIR/android/.gradle"
    # Gradle builds every native library inside node_modules too.
    remove "$APP_DIR"/node_modules/*/android/build \
        "$APP_DIR"/node_modules/@*/*/android/build
    for kind in phone tablet; do
        dir="$AVD_HOME/${SLUG}_shots_$kind.avd"
        [[ -f "$dir/.made-by-shots" ]] || continue
        port=5570
        [[ "$kind" == tablet ]] && port=5572
        "$ADB" -s "emulator-$port" emu kill >/dev/null 2>&1 || true
        sleep 2
        remove "$dir" "$AVD_HOME/${SLUG}_shots_$kind.ini"
    done
    remove "$SHOTS_DIR/.logs" "$(stamp ios)" "$(stamp android)"
    echo "Freed $(human "$FREED"). Kept the screenshots (raw*/, store/)."
    # Xcode's DerivedData for this app comes from `npm run ios` (and
    # shots runs before 1.12): not ours to delete, but worth knowing.
    for dd in "$HOME"/Library/Developer/Xcode/DerivedData/"$(basename \
        "$(find "$APP_DIR/ios" -maxdepth 1 -name '*.xcworkspace' \
            2>/dev/null | head -1)" .xcworkspace)"-*; do
        [[ -d "$dd" ]] || continue
        echo "Not touched: $(human "$(kb "$dd")") of Xcode DerivedData" \
            "for this app in $dd (rm -rf it if you don't need it)."
    done
}

if [[ $CLEAN_ONLY -eq 1 ]]; then
    clean_up
    exit 0
fi

# ── Capture ─────────────────────────────────────────────────────────

FAILED=()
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
            device=$(android_device phone)
            android_install "$device"
            ;;
        androidtablet)
            device=$(android_device tablet)
            android_install "$device"
            ;;
    esac
    if ! MAESTRO_DEVICE="$device" SEED=$SEED FRESH=$FRESH NO_FRAME=1 \
        "$SCRIPT_DIR/screenshots-capture.sh" "$group" ${LOCALE:+"$LOCALE"}
    then
        FAILED+=("$group")
    fi
done

echo ""
echo "==> Framing"
node "$SCRIPT_DIR/frame-shots.mjs"
CHECKED=0
node "$SCRIPT_DIR/shots/check.mjs" || CHECKED=1
# The App Store sets go into store.config.json, for `eas metadata:push`.
echo ""
echo "==> App Store screenshots in store.config.json"
node "$SCRIPT_DIR/store-screenshots.mjs" || CHECKED=1
if [[ $CLEAN -eq 1 ]]; then
    echo ""
    clean_up
fi

if [[ ${#FAILED[@]} -gt 0 ]]; then
    echo "" >&2
    echo "✗ Not finished: ${FAILED[*]}. Run the same command again to" \
        "resume." >&2
    exit 1
fi
exit $CHECKED
