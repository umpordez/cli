#!/bin/bash
#: if server
#: end
#: if server
#: end

set -euo pipefail

usage() {
    cat <<'HELP'

deploy: puts a build of {{PROJECT_NAME}} in production.

  ./scripts/deploy.sh              # the latest build
  ./scripts/deploy.sh --build 12   # go back (or forward) to build 12
  ./scripts/deploy.sh --local      # skip the checks through the
                                   # public addresses

Run it ON THE SERVER, after `umpordez build . ../builds` on your
machine pushed a build. Nothing is compiled here: it pulls the
builds repository, installs the production dependencies of a
package when its lockfile is not the one last installed,
#: if server
runs the database migrations,
#: end
restarts the units and fetches what each one serves, first from the
process and then through nginx. It ends with an error when anything
is not a 200, and says where to look.

--build <n> checks out the tag of that build (README.md,
"Production").
#: if server
It runs no migration: an older build does not have the files of the
newer ones.
#: end

HELP
}

PUBLIC=1
BUILD=""
while [ $# -gt 0 ]; do
    case "$1" in
        --local) PUBLIC=0 ;;
        --build)
            BUILD="${2:-}"
            if [ -z "$BUILD" ]; then
                echo "--build needs a build number" >&2
                exit 1
            fi
            shift
            ;;
        -h|--help)
            usage
            exit 0
            ;;
        *)
            echo "Unknown flag: $1" >&2
            echo "Usage: $0 [--build <n>] [--local]" >&2
            exit 1
            ;;
    esac
    shift
done

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
APP_DIR="/apps/{{PROJECT_SLUG}}"
BUILDS_DIR="$APP_DIR/builds"
DOMAIN="{{DOMAIN}}"
UNITS="{{UNITS}}"

fail() {
    echo "" >&2
    echo "ERROR: $1" >&2
    shift
    for line in "$@"; do
        echo "       $line" >&2
    done
    exit 1
}

echo "=== {{PROJECT_NAME}}: deploy ==="

if [ ! -d "$BUILDS_DIR/.git" ]; then
    fail "$BUILDS_DIR is not a git checkout." \
        "Run scripts/setup.sh on this server first."
fi
if [ ! -w "$BUILDS_DIR" ]; then
    fail "$BUILDS_DIR is not yours to write." \
        "Run this as the user the services run as (User= in the units)."
fi
for unit in $UNITS; do
    if [ ! -f "/etc/systemd/system/$unit.service" ]; then
        fail "the unit $unit is not installed." \
            "Run scripts/setup.sh on this server first."
    fi
done
#: if mcpServer server
MCP_APP="apps/mcp/app.js"
#: end
#: if mcpServer !server
MCP_APP="dist/apps/mcp/app.js"
#: end
#: if mcpServer
if ! grep -qF " $MCP_APP" \
        "/etc/systemd/system/{{PROJECT_SLUG}}-mcp.service"; then
    fail "the unit {{PROJECT_SLUG}}-mcp still runs the MCP server from" \
        "where it was: it is builds/server/$MCP_APP now." \
        "Run scripts/setup.sh on this server first."
fi
#: end

cd "$BUILDS_DIR"
if [ -n "$BUILD" ]; then
    echo "==> Checking out build $BUILD"
    git fetch --tags --quiet
    git checkout --quiet "refs/tags/$BUILD" \
        || fail "there is no build $BUILD." "git tag | sort -n | tail"
else
    echo "==> Pulling builds"
    BRANCH="$(git symbolic-ref --quiet --short HEAD || true)"
    if [ -z "$BRANCH" ]; then
        BRANCH="$(git rev-parse --abbrev-ref origin/HEAD 2>/dev/null \
            | sed 's|^origin/||' || true)"
        git checkout --quiet "${BRANCH:-main}"
    fi
    git pull --ff-only
fi
BUILD_NUMBER="$(cat build-number 2>/dev/null || echo unknown)"

install_deps() {
    local dir="$1" lock now was
    lock="package-lock.json"
    cd "$dir"
    if [ ! -f "$lock" ]; then
        lock="package.json"
    fi
    if command -v sha256sum >/dev/null 2>&1; then
        now="$(sha256sum "$lock" | cut -d' ' -f1)"
    else
        now="$(shasum -a 256 "$lock" | cut -d' ' -f1)"
    fi
    was="$(cat .deployed-lock-sha 2>/dev/null || echo none)"
    if [ -d node_modules ] && [ "$now" = "$was" ]; then
        echo "==> ${dir#"$BUILDS_DIR"/}: dependencies unchanged"
    else
        echo "==> ${dir#"$BUILDS_DIR"/}: installing production dependencies"
        if [ "$lock" = "package-lock.json" ]; then
            npm ci --omit=dev --no-audit --no-fund
        else
            npm install --omit=dev --no-audit --no-fund
        fi
        echo "$now" > .deployed-lock-sha
    fi
    cd "$BUILDS_DIR"
}

#: if server
SERVER_DIR="$BUILDS_DIR/server"
if [ ! -f "$SERVER_DIR/apps/api/app.js" ]; then
    fail "$SERVER_DIR/apps/api/app.js is missing: no build of the" \
        "server was pushed yet (umpordez build . ../builds)."
fi
if [ ! -f "$SERVER_DIR/.env" ]; then
    fail "$SERVER_DIR/.env is missing." \
        "scripts/setup.sh writes it; server/.env.sample lists every" \
        "key and README.md (Production) the production values."
fi
install_deps "$SERVER_DIR"

#: end
#: if mcpServer server
if [ -z "$BUILD" ] && [ ! -f "$SERVER_DIR/$MCP_APP" ]; then
    fail "$SERVER_DIR/$MCP_APP is missing: no build with the" \
        "MCP server was pushed yet (umpordez build . ../builds)."
fi

#: end
#: if site
SITE_DIR="$BUILDS_DIR/ui/site"
if [ ! -f "$SITE_DIR/app.js" ]; then
    fail "$SITE_DIR/app.js is missing: no build of the site was" \
        "pushed yet (umpordez build . ../builds)."
fi
install_deps "$SITE_DIR"

#: end
#: if mcpServer !server
SERVER_DIR="$BUILDS_DIR/server"
if [ ! -f "$SERVER_DIR/$MCP_APP" ]; then
    fail "$SERVER_DIR/$MCP_APP is missing: no build of the MCP" \
        "server was pushed yet (umpordez build . ../builds)."
fi
if [ ! -f "$SERVER_DIR/.env" ]; then
    fail "$SERVER_DIR/.env is missing." \
        "scripts/setup.sh writes it, with the token of the MCP server."
fi
install_deps "$SERVER_DIR"

#: end
#: if admin
if [ ! -f "$BUILDS_DIR/ui/admin/index.html" ]; then
    fail "$BUILDS_DIR/ui/admin/index.html is missing: no build of" \
        "the admin webapp was pushed yet (umpordez build . ../builds)."
fi

#: end
#: if server
if [ -n "$BUILD" ]; then
    echo "==> Migrations: none run with --build"
else
    echo "==> Running the database migrations"
    (cd "$SERVER_DIR" && ./knex.sh migrate:latest) \
        || fail "a migration failed. Nothing was restarted: the" \
            "processes still run the build from before." \
            "Fix it and deploy again, or go back:" \
            "$0 --build <the number before $BUILD_NUMBER>"
fi

#: end
echo "==> Restarting: $UNITS"
sudo systemctl restart $UNITS

port_of() {
    sed -n "s|^Environment=$2=\([0-9][0-9]*\).*|\1|p" \
        "/etc/systemd/system/$1.service" | tail -n 1
}

wait_for() {
    for _ in $(seq 1 20); do
        if curl -s -o /dev/null "$1"; then
            return 0
        fi
        sleep 1
    done
    return 1
}

FAILED=0
check() {
    local code
    code="$(curl -s -o /dev/null -m 15 -w '%{http_code}' "$1" || true)"
    printf '    %-56s %s\n' "$1" "${code:-000}"
    if [ "$code" != "200" ]; then
        FAILED=1
    fi
}

not_listening() {
    sudo systemctl --no-pager --lines=5 status "$1" || true
    fail "$1 does not answer on 127.0.0.1:$2." \
        "status=217/USER above: the unit's User= does not exist" \
        "here; status=203/EXEC: its path of node. scripts/setup.sh" \
        "writes both for this server." \
        "Running, on another port: the unit has no Environment=$3," \
        "so the app took the development one." \
        "tail -n 50 $APP_DIR/log/$4.log"
}

#: if server
API_PORT="$(port_of {{PROJECT_SLUG}}-api PORT)"
API_PORT="${API_PORT:-{{PROD_API_PORT}}}"
SITE_API_PORT="$(port_of {{PROJECT_SLUG}}-site-api SITE_API_PORT)"
SITE_API_PORT="${SITE_API_PORT:-{{PROD_SITE_API_PORT}}}"
API="http://127.0.0.1:$API_PORT"
SITE_API="http://127.0.0.1:$SITE_API_PORT"

echo "==> Checking the APIs (ports $API_PORT and $SITE_API_PORT)"
wait_for "$API/api/status" \
    || not_listening {{PROJECT_SLUG}}-api "$API_PORT" PORT api
wait_for "$SITE_API/site/health" \
    || not_listening {{PROJECT_SLUG}}-site-api "$SITE_API_PORT" \
        SITE_API_PORT site-api
check "$API/api/status"
check "$SITE_API/site/health"

#: end
#: if site
SITE_PORT="$(port_of {{PROJECT_SLUG}}-site PORT)"
SITE_PORT="${SITE_PORT:-{{PROD_SITE_PORT}}}"
SITE="http://127.0.0.1:$SITE_PORT"

echo "==> Checking the site (port $SITE_PORT)"
wait_for "$SITE/robots.txt" \
    || not_listening {{PROJECT_SLUG}}-site "$SITE_PORT" PORT site
for page in / /privacy /terms /robots.txt /sitemap.xml /css/output.css; do
    check "$SITE$page"
done

SITEMAP="$(curl -s "$SITE/sitemap.xml" || true)"
if ! grep -q "<loc>https://$DOMAIN/" <<<"$SITEMAP"; then
    echo "    sitemap.xml does not list https://$DOMAIN/" >&2
    echo "    SITE_URL comes from the unit; a line in" >&2
    echo "    $SITE_DIR/.env only counts when the unit has none." >&2
    FAILED=1
fi

#: end
#: if mcpServer server
if [ ! -f "$SERVER_DIR/$MCP_APP" ]; then
    fail "build $BUILD_NUMBER is from before the MCP server was an app" \
        "of the server: {{PROJECT_SLUG}}-mcp cannot run with it." \
        "The other units were restarted with that build."
fi
MCP_PORT_KEY="MCP_PORT"
#: end
#: if mcpServer !server
MCP_PORT_KEY="{{ENV_PREFIX}}_MCP_PORT"
#: end
#: if mcpServer
MCP_PORT="$(port_of {{PROJECT_SLUG}}-mcp "$MCP_PORT_KEY")"
MCP_PORT="${MCP_PORT:-{{PROD_MCP_PORT}}}"
MCP="http://127.0.0.1:$MCP_PORT"

echo "==> Checking the MCP server (port $MCP_PORT)"
wait_for "$MCP/health" \
    || not_listening {{PROJECT_SLUG}}-mcp "$MCP_PORT" \
        "$MCP_PORT_KEY" mcp
check "$MCP/health"

#: end
if [ "$FAILED" = "1" ]; then
    fail "a process did not answer as expected." \
        "tail -n 50 $APP_DIR/log/*.log" \
        "To go back: $0 --build <the number before $BUILD_NUMBER>"
fi

if [ -f "$APP_DIR/backup/$DOMAIN.good" ]; then
    bash "$SCRIPT_DIR/nginx.sh"
fi

if [ "$PUBLIC" = "1" ]; then
    echo "==> Checking the public addresses"
#: if server
    check "https://api.$DOMAIN/api/status"
    check "https://api-site.$DOMAIN/site/health"
#: end
#: if admin
    check "https://app.$DOMAIN/"
#: end
#: if site
    for page in / /privacy /robots.txt /sitemap.xml /css/output.css; do
        check "https://$DOMAIN$page"
    done
#: end
#: if mcpServer
    check "https://mcp.$DOMAIN/health"
#: end

    if [ "$FAILED" = "1" ]; then
        fail "the processes answer, the public addresses do not." \
            "502: nginx points at another port; compare" \
            "\`sudo nginx -T\` with misc/nginx.conf, then run" \
            "scripts/setup.sh. 000: DNS or the certificate" \
            "(./scripts/cert.sh --check). --local skips these checks."
    fi
    bash "$SCRIPT_DIR/cert.sh" --check \
        || echo "NOTE: this deploy is fine, the certificate is not." >&2
fi

echo ""
echo "=== Deploy complete (build #$BUILD_NUMBER) ==="
#: if site
echo "Site: https://$DOMAIN"
#: end
#: if admin
echo "App:  https://app.$DOMAIN"
#: end
#: if server
echo "API:  https://api.$DOMAIN"
#: end
#: if mcpServer
echo "MCP:  https://mcp.$DOMAIN/mcp"
#: end
