#!/bin/bash

set -e
cd "$(dirname "$0")"

MOBILE_DIR="mobile/{{PROJECT_SLUG}}"
if [ "$1" = "--no-mobile" ]; then
    MOBILE_DIR=""
fi

#: if !mcpServer
if [ ! -d server ] && [ ! -d ui ] && [ -d "$MOBILE_DIR" ]; then
    cd "$MOBILE_DIR"
    exec npm run start
fi
#: end

if [ -d server ] && [ ! -f server/.env ]; then
    echo "server/.env not found: run ./install.sh first" >&2
    exit 1
fi

trap 'kill $(jobs -p) 2>/dev/null' EXIT

start() {
    local name="$1" address="$2" folder="$3" script="$4"
    if [ ! -d "$folder" ]; then
        return
    fi
    printf '  %-12s %s\n' "$name" "$address"
    (cd "$folder" && npm run "$script") &
}

echo "Starting, Ctrl+C stops everything:"
echo ""
#: if server
start "Admin API" http://localhost:{{API_PORT}} server dev
start "Site API" http://localhost:{{SITE_API_PORT}} server dev:site-api
#: end
#: if mcpServer
start "MCP server" http://127.0.0.1:{{MCP_PORT}}/mcp server dev:mcp
#: end
start "Admin panel" http://localhost:{{ADMIN_UI_PORT}} ui/admin dev
start "Site" http://localhost:{{SITE_PORT}} ui/site dev
if [ -n "$MOBILE_DIR" ]; then
    start "Mobile" "Expo Metro, in this terminal" "$MOBILE_DIR" start
fi
echo ""

wait
