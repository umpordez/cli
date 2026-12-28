#!/usr/bin/env bash

set -euo pipefail

RECREATE=0
ARGS=()

for arg in "$@"; do
    case "$arg" in
        --recreate)
            RECREATE=1
            ;;
        --clean|--clean=*)
            echo "ERROR: --clean deletes hand-written native code." >&2
            echo "       Run with no flag for the additive prebuild," >&2
            echo "       or --recreate if you mean to start over." >&2
            exit 1
            ;;
        --no-clean)
            ;;
        *)
            ARGS+=("$arg")
            ;;
    esac
done

if [ "$RECREATE" -eq 0 ]; then
    ARGS+=(--no-clean)
else
    echo "WARNING: recreating ios/ and android/ from scratch." >&2
    echo "         Native code outside a config plugin is lost." >&2
fi

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$SCRIPT_DIR/../../${UMPORDEZ_APP:-{{MOBILE_DIR}}}"

"$SCRIPT_DIR/clean-appledouble.sh" "$PWD"

exec npx expo prebuild "${ARGS[@]}"
