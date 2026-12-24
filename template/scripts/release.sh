#!/bin/bash

set -u

usage() {
    cat <<'HELP'
release: the one command of a store release: runs the preflight,
then says what comes next for each store, with this version's
numbers. It sends nothing unless a flag asks for it.

Usage (from anywhere):
  ./scripts/release.sh             # preflight, then the next steps
  ./scripts/release.sh --quick     # the preflight without its slow
                                   # checks (typecheck, lint, tests)
  ./scripts/release.sh --listing   # then send texts and images to
                                   # both stores (store-listing.mjs)
  ./scripts/release.sh --android   # then build the .aab and send it
                                   # to the Play internal track
                                   # (release-android.sh)

A failed preflight stops everything. Never done from here: the iOS
archive (archive-ios.sh), and sending for review or to production,
which is `umpordez release mobile` (submit-review.mjs).
HELP
}

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
APP="${UMPORDEZ_APP:-{{MOBILE_DIR}}}"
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
            usage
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
    node "$SCRIPT_DIR/store-listing.mjs" --yes || exit 1
fi

if [ $ANDROID -eq 1 ]; then
    echo ""
    "$SCRIPT_DIR/release-android.sh" || exit 1
fi

checklist="README.md (Release the app) and STORE.md"

cat <<EOF

Next, for $VERSION (iOS build $IOS_BUILD, Android versionCode $CODE):

iOS
  1. umpordez push ios
     (pod install, the archive, the upload to App Store Connect.
     umpordez archive opens it in the Organizer instead)
  2. umpordez store-listing --ios
     (texts and screenshots; the pre-release already sent them)
  3. App Store Connect: answer the age rating, the first time.

Android
  1. umpordez push android
     The first release of a new app goes by hand: build it with
     ./scripts/build-android.sh and upload the .aab in Play Console →
     Testing → Internal testing.
  2. umpordez store-listing --android
     (once it is in production: the page of a published app changes
     for everybody. --check says what Play has now)

Then, for both: umpordez release mobile
  (checks the builds and the notes there, sends for review, tags)

Every step, with what only the consoles can do: $checklist
EOF
