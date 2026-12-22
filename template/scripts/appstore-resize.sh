#!/usr/bin/env bash

set -euo pipefail

if [ $# -eq 0 ]; then
    echo "usage: $0 <screenshot.png> [more.png ...]"
    exit 1
fi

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
