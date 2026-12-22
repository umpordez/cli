#!/usr/bin/env bash
#
# release-android — build a production AAB locally with EAS, submit it
# to Google Play (internal track), then delete the AAB on success.
#
# The build itself is build-android.sh; this script is the "and ship
# it" half.
#
# Usage:
#   ./scripts/release-android.sh              # build, then submit
#   ./scripts/release-android.sh --path build-1234.aab
#                                             # submit an existing AAB
#
# The Play track is not a flag: it is eas.json's
# submit.production.android.track (internal). Promote from internal to
# production in the Play Console, where the staged rollout lives.
#
# After the upload it writes the release notes of this versionCode
# (fastlane/metadata/android/<locale>/changelogs/<versionCode>.txt)
# on that release, with play-listing.mjs --notes.
#
# Two things Play never takes:
#   - the first release of a new app through the API: upload that
#     .aab by hand (Play Console → Testing → Internal testing);
#   - a version code twice. To replace an uploaded build, bump the
#     build number: ./scripts/bump-version.sh <version> <build + 1>.
#
# Pre-requisites:
#   - eas-cli installed and logged in (`npx eas login`)
#   - google-play-key.json in mobile/{{PROJECT_SLUG}}/: the Play
#     service account (Google Play Developer API enabled, and the
#     account invited to the app in the Play Console). It is
#     git-ignored. With GOOGLE_PLAY_SERVICE_ACCOUNT_JSON in
#     server/.env the file is written from there on every run.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
APP_DIR="$(cd "$SCRIPT_DIR/../mobile/{{PROJECT_SLUG}}" && pwd)"
SERVER_ENV="$SCRIPT_DIR/../server/.env"

AAB_PATH=""

while [[ $# -gt 0 ]]; do
    case "$1" in
        --path)
            shift
            if [[ $# -eq 0 ]]; then
                echo "ERROR: --path needs an .aab path" >&2
                exit 1
            fi
            AAB_PATH="$1"
            shift
            ;;
        -h|--help)
            # The whole leading comment, however long it grows.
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
done

# A path given from where the command was typed still works after the
# cd below.
if [[ -n "$AAB_PATH" && "$AAB_PATH" != /* && -f "$AAB_PATH" ]]; then
    AAB_PATH="$(cd "$(dirname "$AAB_PATH")" && pwd)/$(basename "$AAB_PATH")"
fi

cd "$APP_DIR"

# A rotated key in server/.env is picked up on every run. Without it
# the file placed by hand is used as it is.
if [[ -f "$SERVER_ENV" ]] \
    && grep -q '^GOOGLE_PLAY_SERVICE_ACCOUNT_JSON=' "$SERVER_ENV"; then
    echo "==> Extracting Play service account key from server/.env..."
    node "$SCRIPT_DIR/extract-play-key.js"
fi

if [[ ! -f google-play-key.json ]]; then
    echo "ERROR: google-play-key.json not found at" >&2
    echo "       $APP_DIR/google-play-key.json" >&2
    echo "       Drop the Play service account JSON there, or set" >&2
    echo "       GOOGLE_PLAY_SERVICE_ACCOUNT_JSON in server/.env so" >&2
    echo "       this script writes it on each run." >&2
    exit 1
fi

if [[ -z "$AAB_PATH" ]]; then
    artifact_file="$(mktemp "${TMPDIR:-/tmp}/release-android.XXXXXX")"
    trap 'rm -f "$artifact_file"' EXIT

    ARTIFACT_OUT="$artifact_file" bash "$SCRIPT_DIR/build-android.sh"

    AAB_PATH="$(cat "$artifact_file")"
    if [[ -z "$AAB_PATH" ]]; then
        echo "ERROR: build-android.sh produced no artifact" >&2
        exit 1
    fi
fi

if [[ ! -f "$AAB_PATH" ]]; then
    echo "ERROR: $AAB_PATH not found (looked in $APP_DIR)" >&2
    exit 1
fi

echo "==> Submitting $AAB_PATH to Google Play (internal track)..."

if eas submit --platform android --profile production \
    --path "$AAB_PATH" --non-interactive; then
    echo "==> Submit succeeded: deleting $AAB_PATH"
    rm "$AAB_PATH"
else
    echo "ERROR: submit failed. Keeping $AAB_PATH so you can retry:" >&2
    echo "       ./scripts/release-android.sh --path $AAB_PATH" >&2
    echo "" >&2
    echo "  First release of this app? Play takes that one by hand:" >&2
    echo "    Play Console → Testing → Internal testing → upload it." >&2
    echo "  \"Version code has already been used\"? Bump the build:" >&2
    echo "    ./scripts/bump-version.sh <version> <build + 1>" >&2
    exit 1
fi

# The build is in: a failure here is said, and does not undo it.
CODE="$(node -p "require('./app.json').expo.android.versionCode")"
echo "==> Release notes of versionCode $CODE..."
if ! node "$SCRIPT_DIR/play-listing.mjs" --notes "$CODE"; then
    echo "WARN: release notes not written. Once they are right:" >&2
    echo "      node scripts/play-listing.mjs --notes $CODE" >&2
fi
echo "Done."
