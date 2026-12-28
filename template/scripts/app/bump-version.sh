#!/bin/bash

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
APP_DIR="$(cd "$SCRIPT_DIR/../../${UMPORDEZ_APP:-{{MOBILE_DIR}}}" && pwd)"

CURRENT_VERSION=$(grep -m1 '"version":' "$APP_DIR/app.json" | sed -E 's/.*"version": *"([^"]+)".*/\1/')
CURRENT_BUILD=$(grep -m1 '"versionCode":' "$APP_DIR/app.json" | sed -E 's/.*"versionCode": *([0-9]+).*/\1/')

if [ -z "$CURRENT_VERSION" ] || [ -z "$CURRENT_BUILD" ]; then
    echo "ERROR: could not read current version from $APP_DIR/app.json" >&2
    exit 1
fi

IFS='.' read -r CUR_MAJOR CUR_MINOR CUR_PATCH <<< "$CURRENT_VERSION"

case "${1:-patch}" in
    major)
        VERSION="$((CUR_MAJOR + 1)).0.0"
        BUILD="$((CURRENT_BUILD + 1))"
        ;;
    minor)
        VERSION="${CUR_MAJOR}.$((CUR_MINOR + 1)).0"
        BUILD="$((CURRENT_BUILD + 1))"
        ;;
    patch)
        VERSION="${CUR_MAJOR}.${CUR_MINOR}.$((CUR_PATCH + 1))"
        BUILD="$((CURRENT_BUILD + 1))"
        ;;
    *.*.*)
        VERSION="$1"
        BUILD="${2:-}"
        if [ -z "$BUILD" ]; then
            echo "ERROR: explicit version requires build number as second arg" >&2
            echo "Example: $0 1.0.6 7" >&2
            exit 1
        fi
        IOS_BUILD="${3:-$BUILD}"
        ;;
    *)
        echo "Usage:" >&2
        echo "  $0                     # auto (patch + build)" >&2
        echo "  $0 patch|minor|major" >&2
        echo "  $0 <version> <build>   # e.g. 1.0.6 7" >&2
        echo "  $0 <version> <android versionCode> <ios build>" >&2
        exit 1
        ;;
esac

IOS_BUILD="${IOS_BUILD:-$BUILD}"

if [[ ! "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ \
    || ! "$BUILD" =~ ^[0-9]+$ || ! "$IOS_BUILD" =~ ^[0-9]+$ ]]; then
    echo "ERROR: a version is 1.2.3 and a build a whole number:" >&2
    echo "       $VERSION, $BUILD, $IOS_BUILD" >&2
    exit 1
fi

echo "Current:  $CURRENT_VERSION (build $CURRENT_BUILD)"
echo "Next:     $VERSION (Android $BUILD, iOS $IOS_BUILD)"

if [[ "$(uname)" == "Darwin" ]]; then
    SED_INPLACE=(sed -i '')
else
    SED_INPLACE=(sed -i)
fi

"${SED_INPLACE[@]}" "s/\"version\": \"[^\"]*\"/\"version\": \"$VERSION\"/" "$APP_DIR/package.json"
echo "  package.json -> $VERSION"
if [ -f "$APP_DIR/package-lock.json" ]; then
    node -e '
        const fs = require("fs");
        const [file, version] = process.argv.slice(1);
        const lock = JSON.parse(fs.readFileSync(file, "utf8"));
        lock.version = version;
        if (lock.packages?.[""]) {
            lock.packages[""].version = version;
        }
        fs.writeFileSync(file, JSON.stringify(lock, null, 2) + "\n");
    ' "$APP_DIR/package-lock.json" "$VERSION"
    echo "  package-lock.json -> $VERSION"
fi

"${SED_INPLACE[@]}" "s/\"version\": \"[^\"]*\"/\"version\": \"$VERSION\"/" "$APP_DIR/app.json"
"${SED_INPLACE[@]}" "s/\"versionCode\": [0-9]*/\"versionCode\": $BUILD/" "$APP_DIR/app.json"
"${SED_INPLACE[@]}" "s/\"buildNumber\": \"[^\"]*\"/\"buildNumber\": \"$IOS_BUILD\"/" "$APP_DIR/app.json"
echo "  app.json -> $VERSION (versionCode $BUILD, ios.buildNumber $IOS_BUILD)"

if [ -f "$APP_DIR/store.config.json" ]; then
    "${SED_INPLACE[@]}" "1,/\"version\": \"[^\"]*\"/s/\"version\": \"[^\"]*\"/\"version\": \"$VERSION\"/" "$APP_DIR/store.config.json"
    echo "  store.config.json -> $VERSION"
fi

if [ -f "$APP_DIR/android/app/build.gradle" ]; then
    "${SED_INPLACE[@]}" "s/versionCode [0-9]*/versionCode $BUILD/" "$APP_DIR/android/app/build.gradle"
    "${SED_INPLACE[@]}" "s/versionName \"[^\"]*\"/versionName \"$VERSION\"/" "$APP_DIR/android/app/build.gradle"
    echo "  android/app/build.gradle -> $VERSION (versionCode $BUILD)"
fi

if [ -d "$APP_DIR/ios" ]; then
    while IFS= read -r plist; do
        "${SED_INPLACE[@]}" "/<key>CFBundleShortVersionString<\/key>/{n;s/<string>[^<]*<\/string>/<string>$VERSION<\/string>/;}" "$plist"
        "${SED_INPLACE[@]}" "/<key>CFBundleVersion<\/key>/{n;s/<string>[^<]*<\/string>/<string>$IOS_BUILD<\/string>/;}" "$plist"
        echo "  $plist -> $VERSION (build $IOS_BUILD)"
    done < <(find "$APP_DIR/ios" -name 'Info.plist' -not -path '*/build/*' -not -path '*/Pods/*')

    PBXPROJ=$(find "$APP_DIR/ios" -name 'project.pbxproj' -not -path '*/build/*' -not -path '*/Pods/*' | head -n1 || true)
    if [ -n "$PBXPROJ" ]; then
        "${SED_INPLACE[@]}" "s/MARKETING_VERSION = [^;]*/MARKETING_VERSION = $VERSION/" "$PBXPROJ"
        "${SED_INPLACE[@]}" "s/CURRENT_PROJECT_VERSION = [^;]*/CURRENT_PROJECT_VERSION = $IOS_BUILD/" "$PBXPROJ"
        echo "  $PBXPROJ -> $VERSION (build $IOS_BUILD)"
    fi
fi

echo ""
echo "Done. Bumped to $VERSION / build $BUILD."

PLAY_LISTING="$APP_DIR/fastlane/metadata/android"
if [ -d "$PLAY_LISTING" ]; then
    echo ""
    echo "Before the build:"
    echo "  - CHANGELOG.md: a dated [$VERSION] section"
    echo "  - What's New: store.config.json -> releaseNotes, per locale"
    for dir in "$PLAY_LISTING"/*/; do
        if [ ! -s "${dir}changelogs/$BUILD.txt" ]; then
            echo "  - Play notes: ${dir#"$APP_DIR"/}changelogs/$BUILD.txt"
        fi
    done
    if [ -d "$APP_DIR/ios" ]; then
        echo "  - cd ${UMPORDEZ_APP:-{{MOBILE_DIR}}}/ios && pod install"
    fi
    echo "  - ./scripts/release/release-preflight.sh"
fi
