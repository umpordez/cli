#!/bin/bash
#
# build-local — produce a production build of every web sub-project this
# repo ships (server, admin SPA, public site) into a sibling `builds/`
# directory, bump a build number and (optionally) commit + push it.
#
# Layout produced (matches CLAUDE.md → Deployment):
#   ../builds/server/         server `npm run build` output + deps
#   ../builds/ui/admin/dist/  Vite build (nginx serves this)
#   ../builds/ui/site/        compiled site + views + public
#
# Usage (from the project root):
#   ./misc/build-local.sh            # build into ../builds
#   ./misc/build-local.sh --push     # also git commit + tag + push builds
#
# Each block is guarded on directory existence, so the same script works
# whatever preset generated this project.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

BUILD_DIR="${BUILD_DIR:-../builds}"
PUSH=0
for arg in "$@"; do
    case "$arg" in
        --push) PUSH=1 ;;
    esac
done

mkdir -p "$BUILD_DIR"

# ── Build number ────────────────────────────────────────────────────
NUM_FILE="$BUILD_DIR/build-number"
number=$(cat "$NUM_FILE" 2>/dev/null || echo 0)
next=$((number + 1))

# ── Server ──────────────────────────────────────────────────────────
if [ -d server ]; then
    echo "==> Building server…"
    (cd server && npm run build)
    mkdir -p "$BUILD_DIR/server"
    rsync -a --delete \
        --exclude node_modules --exclude .env \
        server/dist/ "$BUILD_DIR/server/dist/" 2>/dev/null || true
    cp server/package.json server/package-lock.json "$BUILD_DIR/server/" 2>/dev/null || true
fi

# ── Admin SPA ───────────────────────────────────────────────────────
if [ -d ui/admin ]; then
    echo "==> Building admin SPA…"
    (cd ui/admin && npm run build)
    mkdir -p "$BUILD_DIR/ui/admin"
    rsync -a --delete ui/admin/dist/ "$BUILD_DIR/ui/admin/dist/"
fi

# ── Public site ─────────────────────────────────────────────────────
if [ -d ui/site ]; then
    echo "==> Building public site…"
    (cd ui/site && npm run build)
    mkdir -p "$BUILD_DIR/ui/site"
    rsync -a --delete \
        --exclude node_modules --exclude .env \
        ui/site/build/ "$BUILD_DIR/ui/site/build/" 2>/dev/null || true
    cp ui/site/package.json "$BUILD_DIR/ui/site/" 2>/dev/null || true
    cp -R ui/site/views "$BUILD_DIR/ui/site/" 2>/dev/null || true
    cp -R ui/site/public "$BUILD_DIR/ui/site/" 2>/dev/null || true
fi

echo "$next" > "$NUM_FILE"
echo ""
echo "Build #$next written to $BUILD_DIR"

# ── Optional: commit + push the builds repo ─────────────────────────
if [ "$PUSH" = "1" ] && [ -d "$BUILD_DIR/.git" ]; then
    echo "==> Committing + pushing builds…"
    (cd "$BUILD_DIR" \
        && git add . \
        && git commit -m "build: #$next" \
        && git tag -a "$next" -m "#$next" \
        && git push && git push origin --tags)
fi
