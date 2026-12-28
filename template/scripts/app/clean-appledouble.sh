#!/usr/bin/env bash

set -euo pipefail

[[ "$(uname)" == "Darwin" ]] || exit 0

TARGET="${1:-$(cd "$(dirname "$0")/../.." && pwd)}"
[[ -d "$TARGET" ]] || exit 0

n=$(
    find "$TARGET" -name '._*' -type f -print -delete 2>/dev/null \
        | wc -l | tr -d ' '
)

if [[ "${n:-0}" -gt 0 ]]; then
    echo "==> Removed $n AppleDouble ._* file(s) under $TARGET"
    echo "    This disk can't store macOS extended attributes (likely"
    echo "    exFAT/NTFS/network), so they'll return on the next npm"
    echo "    install. For clean native builds, move the project to an"
    echo "    APFS / Mac OS Extended disk (e.g. ~/dev)."
fi
