#!/bin/bash

set -u

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
APP="mobile/{{PROJECT_SLUG}}"
M="$(cd "$SCRIPT_DIR/.." && pwd)/$APP"
PREFLIGHT=()
LISTING=0
ANDROID=0

while [ $# -gt 0 ]; do
    case "$1" in
        --quick) PREFLIGHT+=(--quick) ;;
        --listing) LISTING=1 ;;
        --android) ANDROID=1 ;;
        -h|--help)
            awk 'NR > 1 && /^#/ { sub(/^# ?/, ""); print; next }
                 NR > 1 { exit }' "$0"
            exit 0
            ;;
        *)
            echo "Unknown flag: $1" >&2
            echo "Try: $0 --help" >&2
            exit 1
            ;;
    esac
    shift
done

if ! "$SCRIPT_DIR/release-preflight.sh" ${PREFLIGHT[@]+"${PREFLIGHT[@]}"}
then
    echo ""
    echo "Fix what failed and run this again: nothing was sent." >&2
    exit 1
fi

field() {
    node -p "require('$M/app.json').expo.$1" 2>/dev/null
}
VERSION="$(field version)"
IOS_BUILD="$(field ios.buildNumber)"
CODE="$(field android.versionCode)"

if [ $LISTING -eq 1 ]; then
    echo ""
    echo "==> App Store listing (eas metadata:push)"
    major="$(eas --version 2>/dev/null \
        | sed -nE 's|^eas-cli/([0-9]+)\..*|\1|p')"
    if [ -z "$major" ]; then
        echo "ERROR: eas-cli not found: npm install -g eas-cli" >&2
        exit 1
    fi
    if [ "$major" -lt 28 ]; then
        echo "ERROR: eas-cli $major is too old to send screenshots:" >&2
        echo "       npm install -g eas-cli" >&2
        exit 1
    fi
    (cd "$M" && eas metadata:push) || exit 1

    echo ""
    echo "==> Play listing (play-listing.mjs)"
    node "$SCRIPT_DIR/play-listing.mjs" || exit 1
fi

if [ $ANDROID -eq 1 ]; then
    echo ""
    "$SCRIPT_DIR/release-android.sh" || exit 1
fi

workspace="$(find "$M/ios" -maxdepth 1 -name '*.xcworkspace' \
    2>/dev/null | head -1)"
if [ -n "$workspace" ]; then
    open_step="open $APP/ios/$(basename "$workspace")"
else
    open_step="./scripts/prebuild.sh, then open the .xcworkspace in $APP/ios"
fi
checklist="docs/releases/$VERSION.md"
if [ ! -f "$SCRIPT_DIR/../$checklist" ]; then
    checklist="docs/releases/README.md"
fi

cat <<EOF

Next, for $VERSION (iOS build $IOS_BUILD, Android versionCode $CODE):

iOS
  1. cd $APP/ios && pod install
     (after a version bump or a new native package)
  2. $open_step
     The workspace, never the .xcodeproj: Product → Archive →
     Distribute App → App Store Connect.
  3. ./scripts/release.sh --listing
     (texts and screenshots; or: cd $APP && eas metadata:push)
  4. App Store Connect: answer the age rating, attach the build,
     send the version for review.

Android
  1. ./scripts/release.sh --android
     The first release of a new app goes by hand: build it with
     ./scripts/build-android.sh and upload the .aab in Play Console →
     Testing → Internal testing.
  2. node scripts/play-listing.mjs --check
     (what Play has: texts, images, the builds on each track)
  3. Play Console: promote the internal release to production.

Every step, with what only the consoles can do: $checklist
EOF
