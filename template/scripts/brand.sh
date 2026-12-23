#!/usr/bin/env bash

set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"

if command -v umpordez >/dev/null 2>&1; then
    umpordez brand "$ROOT" "$@"
else
    npx umpordez brand "$ROOT" "$@"
fi
