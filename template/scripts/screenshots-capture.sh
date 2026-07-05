#!/usr/bin/env bash
#
# screenshots-capture — drive the Maestro flow for BOTH locales on the
# currently booted device, writing raw store screenshots.
#
# The app must already be built + installed on a booted simulator /
# emulator. Run:
#   ./scripts/run-ios.sh        # or: cd mobile/{{PROJECT_SLUG}} && npm run android
#   ./scripts/screenshots-capture.sh phone
#
# Run once on a phone sim and once on an iPad / Android tablet:
#   ./scripts/screenshots-capture.sh phone     # → screenshots/raw
#   ./scripts/screenshots-capture.sh tablet    # → screenshots/raw-tablet
#
# Raw PNGs are the correct device resolution and can be uploaded to the
# stores as-is; frame them for polish with frame-shots.mjs (see
# docs/screenshots.md). Tune the labels below + the flow to your nav.
set -euo pipefail

GROUP="${1:-phone}"
case "$GROUP" in
    phone)  RAW=raw ;;
    tablet) RAW=raw-tablet ;;
    *) echo "Usage: $0 [phone|tablet]"; exit 1 ;;
esac

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$SCRIPT_DIR/../mobile/{{PROJECT_SLUG}}"
FLOW="../../scripts/screenshots.flow.yaml"

echo "==> Capturing pt-BR ($GROUP)…"
maestro test \
    -e OUT="$RAW/pt-BR" -e LANG_LABEL="Português (Brasil)" \
    -e IDIOMA="Idioma" -e HOME="Início" -e EXPLORE="Explorar" \
    -e LIBRARY="Biblioteca" -e PROFILE="Perfil" \
    -e DARK="Tema escuro" \
    "$FLOW"

echo "==> Capturing en ($GROUP)…"
maestro test \
    -e OUT="$RAW/en" -e LANG_LABEL="English" \
    -e IDIOMA="Language" -e HOME="Home" -e EXPLORE="Explore" \
    -e LIBRARY="Library" -e PROFILE="Profile" \
    -e DARK="Dark theme" \
    "$FLOW"

echo ""
echo "Done. Raw screenshots:"
echo "  mobile/{{PROJECT_SLUG}}/screenshots/$RAW/pt-BR/"
echo "  mobile/{{PROJECT_SLUG}}/screenshots/$RAW/en/"
