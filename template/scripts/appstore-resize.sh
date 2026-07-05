#!/usr/bin/env bash
#
# Resize iPhone screenshots to App Store Connect sizes.
#
# Usage:
#   ./appstore-resize.sh <file1.png> [file2.png ...]
#   ./appstore-resize.sh *.png
#
# Outputs each input as three new files in the same folder:
#   <name>-6.5in.jpg   1242 x 2688   (iPhone XS Max / 11 Pro Max)
#   <name>-6.7in.jpg   1290 x 2796   (iPhone 14 Pro Max class)
#   <name>-6.9in.jpg   1320 x 2868   (iPhone 16 Pro Max)
#
# Why JPEG? macOS screenshots are PNG with an alpha channel.
# App Store Connect rejects PNGs that carry alpha — and reports
# the failure as "dimensions are wrong", which is misleading.
# JPEG has no alpha by definition, so re-encoding sidesteps the
# whole issue. Quality at formatOptions=best is visually lossless
# for typical UI screenshots.

set -euo pipefail

if [ $# -eq 0 ]; then
    echo "usage: $0 <screenshot.png> [more.png ...]"
    exit 1
fi

# size_label  width  height
SIZES=(
    "6.5in 1242 2688"
    "6.7in 1290 2796"
    "6.9in 1320 2868"
)

for src in "$@"; do
    if [ ! -f "$src" ]; then
        echo "skip: $src (not found)"
        continue
    fi

    dir=$(dirname "$src")
    base=$(basename "$src")
    name="${base%.*}"

    w=$(sips -g pixelWidth  "$src" | awk '/pixelWidth/  {print $2}')
    h=$(sips -g pixelHeight "$src" | awk '/pixelHeight/ {print $2}')
    if [ -z "$w" ] || [ -z "$h" ]; then
        echo "skip: $src (couldn't read dimensions)"
        continue
    fi
    ratio=$(awk -v a="$w" -v b="$h" 'BEGIN { printf "%.4f", a/b }')
    echo "→ $base  ${w}x${h}  ratio=$ratio"

    for entry in "${SIZES[@]}"; do
        read -r label tw th <<< "$entry"
        out="$dir/$name-$label.jpg"
        # One-shot: convert to JPEG at max quality AND resize.
        # `-s format jpeg` drops the alpha channel; --resampleHeightWidth
        # is height-then-width per sips' argument order.
        sips \
            -s format jpeg \
            -s formatOptions best \
            --resampleHeightWidth "$th" "$tw" \
            "$src" \
            --out "$out" > /dev/null
        echo "   wrote $out  (${tw}x${th})"
    done
done

echo "done."
