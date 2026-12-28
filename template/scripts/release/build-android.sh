#!/usr/bin/env bash

set -euo pipefail

usage() {
    cat <<'HELP'

build-android: build the Android app locally with EAS, on this
machine (no EAS build queue, no cloud minutes).

Default is the store artifact: a production AAB. The APK profiles
put a real build on a real phone without going through Play.

Usage:
  ./scripts/release/build-android.sh              # production .aab (store)
  ./scripts/release/build-android.sh --apk        # preview .apk (sideload)
  ./scripts/release/build-android.sh --apk --install
                                                  # ...and adb install it
  ./scripts/release/build-android.sh --profile development
  ./scripts/release/build-android.sh --clean      # wipe android/ build dirs

Pre-requisites:
  - eas-cli logged in (`npx eas login`): the signing keystore lives
    on EAS, not in the repo
  - a JDK and the Android SDK (ANDROID_HOME) for the local Gradle run

Gradle gets 1 GB of metaspace instead of the 512 MB of the React Native
template, and its daemon leaves after a minute with nothing to do: the
build of the next app would inherit a full one and fail with "unknown
error". Your own org.gradle.jvmargs in GRADLE_OPTS wins.

The artifact is left in {{MOBILE_DIR}}/ as
build-<timestamp>.aab|apk. If ARTIFACT_OUT is set, its file name is
written there (that is how release-android.sh picks it up).
HELP
}

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
APP_DIR="$(cd "$SCRIPT_DIR/../../${UMPORDEZ_APP:-{{MOBILE_DIR}}}" && pwd)"

PROFILE="production"
INSTALL=0
CLEAN=0

while [[ $# -gt 0 ]]; do
    case "$1" in
        --apk)
            PROFILE="preview"
            shift
            ;;
        --profile)
            shift
            if [[ $# -eq 0 ]]; then
                echo "ERROR: --profile needs a build profile name" >&2
                exit 1
            fi
            PROFILE="$1"
            shift
            ;;
        --install)
            INSTALL=1
            shift
            ;;
        --clean)
            CLEAN=1
            shift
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

if [[ $INSTALL -eq 1 && "$PROFILE" == "production" ]]; then
    echo "ERROR: --install needs an APK; run with --apk" >&2
    exit 1
fi

if ! command -v eas >/dev/null; then
    echo "ERROR: eas-cli not found: npm install -g eas-cli" >&2
    exit 1
fi

cd "$APP_DIR"

project_id="$(node -p \
    "require('./app.json').expo.extra?.eas?.projectId || ''" \
    2>/dev/null || true)"
if [[ -z "$project_id" || "$project_id" == TODO* ]]; then
    echo "ERROR: no EAS project id in app.json" >&2
    echo "       (expo.extra.eas.projectId). Run 'npx eas init' in" >&2
    echo "       $APP_DIR first, or paste the id of an existing" >&2
    echo "       project. Without it EAS cannot find the keystore." >&2
    exit 1
fi

if [[ $CLEAN -eq 1 ]]; then
    echo "==> Cleaning Android build artifacts..."
    rm -rf android/build android/app/build android/.gradle
fi

shopt -s nullglob

before=()
for f in build-*.aab build-*.apk; do
    before+=("$f")
done

GRADLE_MEMORY='-Dorg.gradle.jvmargs="-Xmx2048m -XX:MaxMetaspaceSize=1g"'
if [[ "${GRADLE_OPTS:-}" != *org.gradle.jvmargs* ]]; then
    GRADLE_OPTS="${GRADLE_OPTS:-} $GRADLE_MEMORY"
fi
if [[ "$GRADLE_OPTS" != *org.gradle.daemon.idletimeout* ]]; then
    GRADLE_OPTS="$GRADLE_OPTS -Dorg.gradle.daemon.idletimeout=60000"
fi
export GRADLE_OPTS

echo "==> Building Android '$PROFILE' locally..."
eas build --platform android --profile "$PROFILE" --local \
    --non-interactive

new_artifact=""
for f in build-*.aab build-*.apk; do
    seen=0
    if (( ${#before[@]} > 0 )); then
        for b in "${before[@]}"; do
            if [[ "$f" == "$b" ]]; then
                seen=1
                break
            fi
        done
    fi
    if [[ $seen -eq 0 ]]; then
        new_artifact="$f"
        break
    fi
done

if [[ -z "$new_artifact" ]]; then
    echo "ERROR: build completed but no new build-*.aab|apk appeared" >&2
    exit 1
fi

echo "==> Built: $new_artifact ($(du -h "$new_artifact" | cut -f1))"

if [[ -n "${ARTIFACT_OUT:-}" ]]; then
    echo "$new_artifact" > "$ARTIFACT_OUT"
fi

if [[ $INSTALL -eq 1 ]]; then
    if [[ "$new_artifact" != *.apk ]]; then
        echo "ERROR: --install needs an APK; run with --apk" >&2
        exit 1
    fi
    echo "==> Installing on the connected device..."
    adb install -r "$new_artifact"
fi
