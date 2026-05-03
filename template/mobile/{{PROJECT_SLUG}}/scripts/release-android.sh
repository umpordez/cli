#!/usr/bin/env bash
#
# release-android — build a production AAB locally with EAS, submit it
# to Google Play (internal track), then delete the AAB on success.
#
# Pre-requisites:
#   - eas-cli installed and logged in (`npx eas login`)
#   - google-play-key.json present at the project root (service account
#     with the Google Play Developer API enabled). The path is read
#     from eas.json under submit.production.android.serviceAccountKeyPath.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
APP_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

cd "$APP_DIR"

if [[ ! -f google-play-key.json ]]; then
    echo "ERROR: google-play-key.json not found at $APP_DIR/google-play-key.json" >&2
    echo "       Download a service account key from Google Cloud Console:" >&2
    echo "       IAM & Admin → Service Accounts → keys → ADD KEY → JSON." >&2
    exit 1
fi

shopt -s nullglob

# Snapshot existing artifacts so we can identify the new one.
# macOS ships bash 3.2 which lacks associative arrays — use a plain array.
before=()
for f in build-*.aab; do
    before+=("$f")
done

echo "==> Building Android production AAB locally..."
eas build --platform android --profile production --local --non-interactive

new_aab=""
for f in build-*.aab; do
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
        new_aab="$f"
        break
    fi
done

if [[ -z "$new_aab" ]]; then
    echo "ERROR: build completed but no new build-*.aab was created" >&2
    exit 1
fi

echo "==> Built: $new_aab ($(du -h "$new_aab" | cut -f1))"
echo "==> Submitting to Google Play (track: internal)..."

if eas submit --platform android --profile production --path "$new_aab" --non-interactive; then
    echo "==> Submit succeeded — deleting $new_aab"
    rm "$new_aab"
    echo "Done."
else
    echo "ERROR: submit failed. Keeping $new_aab so you can retry." >&2
    exit 1
fi
