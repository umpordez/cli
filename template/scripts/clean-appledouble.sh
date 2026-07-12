#!/usr/bin/env bash
#
# clean-appledouble — remove macOS AppleDouble `._*` sidecar files.
#
# macOS drops a `._<name>` metadata file next to every file that carries
# extended attributes when it lives on a filesystem that can't store
# xattrs natively (exFAT, MS-DOS/FAT, NTFS, SMB/NFS network mounts).
# CocoaPods then scans for `*.podspec`, finds `._Foo.podspec`, tries to
# parse the binary metadata as Ruby, and `pod install` — and therefore
# `expo prebuild` / `expo run:ios` — dies with:
#
#   Invalid `Podfile` file: Invalid podspec file at path
#   .../node_modules/.../ios/._Foo.podspec
#
# On APFS / Mac OS Extended there are none, so this is a fast no-op. Run
# it before any pod install / prebuild / native build.
#
# The real fix is to keep the project on an APFS / Mac OS Extended disk
# (e.g. ~/dev) — exFAT/NTFS regenerate these files on every npm install.
#
# Usage: ./scripts/clean-appledouble.sh [dir]   (default: repo root)

set -euo pipefail

# AppleDouble files are a macOS-only artifact.
[[ "$(uname)" == "Darwin" ]] || exit 0

TARGET="${1:-$(cd "$(dirname "$0")/.." && pwd)}"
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
