#!/usr/bin/env bash
#
# prebuild — safe wrapper around `npx expo prebuild`.
#
# Once ios/ and android/ exist you own them: custom Swift and Kotlin
# modules, AppDelegate and MainActivity edits, widget targets, extra
# Info.plist keys, Gradle config.
#
# Since SDK 57 `expo prebuild` RECREATES both folders by default; the
# additive mode is `--no-clean`. This wrapper always passes it:
#
#   ./scripts/prebuild.sh               # additive, keeps native edits
#   ./scripts/prebuild.sh --recreate    # wipe and generate again
#
# Before --recreate, move what you wrote by hand into config plugins
# under ./plugins/, or it is lost.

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
            # Already what the wrapper does.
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
cd "$SCRIPT_DIR/../mobile/{{PROJECT_SLUG}}"

# Strip macOS AppleDouble `._*` files before prebuild — CocoaPods
# chokes on `._Foo.podspec` when the project lives on exFAT/NTFS/network
# volumes. No-op on APFS. See scripts/clean-appledouble.sh.
"$SCRIPT_DIR/clean-appledouble.sh" "$PWD"

exec npx expo prebuild "${ARGS[@]}"
