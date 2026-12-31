#!/usr/bin/env bash

set -euo pipefail

usage() {
    cat <<'HELP'

release-android: build a production AAB locally with EAS, submit it
to Google Play (internal track), then delete the AAB on success.

The build itself is build-android.sh; this script is the "and ship
it" half.

Usage:
  ./scripts/release/release-android.sh              # build, then submit
  ./scripts/release/release-android.sh --path build-1234.aab
                                                    # submit an existing AAB

The Play track is not a flag: it is eas.json's
submit.production.android.track (internal). `umpordez release mobile`
takes it from there to production, with --rollout for a staged one.

After the upload it writes the release notes of this versionCode
(fastlane/metadata/android/<locale>/changelogs/<versionCode>.txt)
on that release, with play-listing.mjs --notes.

It asks Google Play for this versionCode before the build, and stops
if it is there already. When the submit ends in an error it asks again:
the upload may have arrived, and then the script goes on.

Two things Play never takes:
  - the first release of a new app through the API: upload that
    .aab by hand (Play Console → Testing → Internal testing);
  - a version code twice. To replace an uploaded build, bump the
    build number: ./scripts/app/bump-version.sh <version> <build + 1>.

Pre-requisites:
  - eas-cli installed and logged in (`npx eas login`)
  - google-play-key.json in {{MOBILE_DIR}}/: the Play
    service account (Google Play Developer API enabled, and the
    account invited to the app in the Play Console). It is
    git-ignored. With GOOGLE_PLAY_SERVICE_ACCOUNT_JSON in the .env
    of the app, of server/ or of the root the file is written from there on every run.
HELP
}

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
APP_DIR="$(cd "$SCRIPT_DIR/../../${UMPORDEZ_APP:-{{MOBILE_DIR}}}" && pwd)"
ENV_FILES=("$APP_DIR/.env" "$SCRIPT_DIR/../../server/.env"
    "$SCRIPT_DIR/../../.env")

AAB_PATH=""

while [[ $# -gt 0 ]]; do
    case "$1" in
        --path)
            shift
            if [[ -z "${1:-}" || "$1" == --* ]]; then
                echo "ERROR: --path needs an .aab path" >&2
                exit 1
            fi
            AAB_PATH="$1"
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

if [[ -n "$AAB_PATH" && "$AAB_PATH" != /* && -f "$AAB_PATH" ]]; then
    AAB_PATH="$(cd "$(dirname "$AAB_PATH")" && pwd)/$(basename "$AAB_PATH")"
fi

if ! command -v eas >/dev/null; then
    echo "ERROR: eas-cli not found: npm install -g eas-cli" >&2
    exit 1
fi

cd "$APP_DIR"

if grep -qs '^GOOGLE_PLAY_SERVICE_ACCOUNT_JSON=.' "${ENV_FILES[@]}"; then
    echo "==> Extracting Play service account key from .env..."
    node "$SCRIPT_DIR/extract-play-key.mjs"
fi

if [[ ! -f google-play-key.json ]]; then
    echo "ERROR: google-play-key.json not found at" >&2
    echo "       $APP_DIR/google-play-key.json" >&2
    echo "       Drop the Play service account JSON there, or set" >&2
    echo "       GOOGLE_PLAY_SERVICE_ACCOUNT_JSON in one of the .env, so" >&2
    echo "       this script writes it on each run." >&2
    exit 1
fi

CODE="$(node -p "require('./app.json').expo.android.versionCode")"
BUILT_HERE=0

is_on_play() {
    local status=0
    node "$SCRIPT_DIR/../store/play-listing.mjs" --on-play "$CODE" || status=$?
    return "$status"
}

if [[ -z "$AAB_PATH" ]]; then
    echo "==> Asking Google Play for versionCode $CODE..."
    there=0
    is_on_play || there=$?
    if [[ $there -eq 0 ]]; then
        echo "ERROR: Google Play already has versionCode $CODE, and never" >&2
        echo "       takes one twice. Nothing was built or sent now." >&2
        echo "       For a new build, bump the build number:" >&2
        echo "       ./scripts/app/bump-version.sh <version> <build + 1>" >&2
        exit 1
    fi
    if [[ $there -ne 3 ]]; then
        echo "WARN: Google Play did not say. Building anyway." >&2
    fi
    BUILT_HERE=1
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
elif echo "==> The submit ended in an error. Asking Google Play..." \
    && is_on_play && [[ $BUILT_HERE -eq 1 ]]; then
    echo "==> The build arrived all the same: deleting $AAB_PATH"
    rm "$AAB_PATH"
else
    echo "ERROR: submit failed. Keeping $AAB_PATH so you can retry:" >&2
    echo "       ./scripts/release/release-android.sh --path $AAB_PATH" >&2
    echo "" >&2
    echo "  First release of this app? Play takes that one by hand:" >&2
    echo "    Play Console → Testing → Internal testing → upload it." >&2
    echo "  \"Version code has already been used\"? Bump the build:" >&2
    echo "    ./scripts/app/bump-version.sh <version> <build + 1>" >&2
    exit 1
fi

echo "==> Release notes of versionCode $CODE..."
if ! node "$SCRIPT_DIR/../store/play-listing.mjs" --notes "$CODE"; then
    echo "WARN: release notes not written. Once they are right:" >&2
    echo "      node scripts/store/play-listing.mjs --notes $CODE" >&2
fi
echo "Done."
