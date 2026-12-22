#!/usr/bin/env bash

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
APP_DIR="$(cd "$SCRIPT_DIR/../mobile/{{PROJECT_SLUG}}" && pwd)"

cd "$APP_DIR"

PRIMARY_COLOR="{{PRIMARY_COLOR}}"
LETTER="{{PROJECT_NAME_INITIAL}}"
ASSETS_DIR="./assets"
SOURCE_FLAG=""

if [[ $# -gt 0 ]]; then
    SOURCE_FLAG="--from $1"
fi

if command -v umpordez >/dev/null 2>&1; then
    umpordez icons \
        --out "$ASSETS_DIR" \
        --primary "$PRIMARY_COLOR" \
        --letter "$LETTER" \
        $SOURCE_FLAG
else
    npx umpordez icons \
        --out "$ASSETS_DIR" \
        --primary "$PRIMARY_COLOR" \
        --letter "$LETTER" \
        $SOURCE_FLAG
fi

echo "Icons regenerated in $ASSETS_DIR"
