#!/bin/bash
#: if server
#: end
#: if server
#: end

set -euo pipefail

usage() {
    cat <<'HELP'

deploy: puts a build of {{PROJECT_NAME}} in production.

  ./scripts/deploy/deploy.sh                 # the latest build
  ./scripts/deploy/deploy.sh --build 12      # go back (or forward) to build 12
  ./scripts/deploy/deploy.sh --only <piece>  # one piece, the others stay
  ./scripts/deploy/deploy.sh --local         # skip the checks through the
                                             # public addresses

Run it ON THE SERVER, after `umpordez build` on your
machine pushed a build. Nothing is compiled or installed here, since
a build carries its node_modules: it pulls the builds repository,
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

--only <piece> is the server half of `umpordez release <piece>`:
#: if server
  api     the two APIs, with the database migrations
#: end
#: if site
  site    the public site
#: end
#: if admin
  admin   the admin webapp: files that nginx serves, so nothing
          restarts
#: end
#: if mcpServer
  mcp     the MCP server
#: end
Only that piece has its units restarted and its addresses fetched. The
pull is the same one, so the files of the other pieces arrive too, and
their processes keep running what they had loaded. It does not go with --build: a build is the whole
repository, so going back takes every piece.

HELP
}

PUBLIC=1
BUILD=""
ONLY=""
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
        --only)
            ONLY="${2:-}"
            if [ -z "$ONLY" ]; then
                echo "--only needs a piece" >&2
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
            echo "Usage: $0 [--build <n> | --only <piece>] [--local]" >&2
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

wants() {
    [ -z "$ONLY" ] || [ "$ONLY" = "$1" ]
}

PIECES=""
RESTART=""
for unit in $UNITS; do
    piece="${unit#{{PROJECT_SLUG}}-}"
    if [ "$piece" = "site-api" ]; then
        piece="api"
    fi
    case " $PIECES " in
        *" $piece "*) ;;
        *) PIECES="${PIECES:+$PIECES }$piece" ;;
    esac
    if wants "$piece"; then
        RESTART="${RESTART:+$RESTART }$unit"
    fi
done
#: if admin
PIECES="${PIECES:+$PIECES }admin"
#: end

if [ -n "$ONLY" ]; then
    case " $PIECES " in
        *" $ONLY "*) ;;
        *)
            fail "$ONLY is not a piece of this project." \
                "--only takes one of: $PIECES"
            ;;
    esac
    if [ -n "$BUILD" ]; then
        fail "--only does not go with --build: a build is the whole" \
            "repository, so going back takes every piece." \
            "$0 --build $BUILD"
    fi
fi

echo "=== {{PROJECT_NAME}}: deploy${ONLY:+, only $ONLY} ==="

if [ ! -d "$BUILDS_DIR/.git" ]; then
    fail "$BUILDS_DIR is not a git checkout." \
        "Run scripts/deploy/setup.sh on this server first."
fi
if [ ! -w "$BUILDS_DIR" ]; then
    fail "$BUILDS_DIR is not yours to write." \
        "Run this as the user the services run as (User= in the units)."
fi
for unit in $RESTART; do
    if [ ! -f "/etc/systemd/system/$unit.service" ]; then
        fail "the unit $unit is not installed." \
            "Run scripts/deploy/setup.sh on this server first."
    fi
done
#: if mcpServer server
MCP_APP="apps/mcp/app.js"
#: end
#: if mcpServer !server
MCP_APP="dist/apps/mcp/app.js"
#: end
#: if mcpServer
if wants mcp && ! grep -qF " $MCP_APP" \
        "/etc/systemd/system/{{PROJECT_SLUG}}-mcp.service"; then
    fail "the unit {{PROJECT_SLUG}}-mcp still runs the MCP server from" \
        "where it was: it is builds/server/$MCP_APP now." \
        "Run scripts/deploy/setup.sh on this server first."
fi
#: end

NEED_MODULES=""
#: if server
if wants api || wants mcp; then
    NEED_MODULES="server"
fi
#: end
#: if mcpServer !server
if wants mcp; then
    NEED_MODULES="server"
fi
#: end
#: if site
if wants site; then
    NEED_MODULES="${NEED_MODULES:+$NEED_MODULES }ui/site"
fi
#: end

is_in() {
    git cat-file -e "$1:$2" 2>/dev/null
}

refuse_without_modules() {
    local dir
    for dir in $NEED_MODULES; do
        if is_in "$TARGET" "$dir/package.json" \
                && ! is_in "$TARGET" "$dir/node_modules"; then
            fail "this build has no $dir/node_modules, and nothing is" \
                "installed here. Nothing was changed." \
                "Build it again on your machine, with the umpordez of" \
                "today: umpordez build. Its commit of the project:" \
                "$(git show "$TARGET:source-commit" 2>/dev/null \
                    || echo unknown)"
        fi
    done
}

drop_modules_installed_here() {
    local dir
    for dir in server ui/site; do
        if [ ! -d "$dir/node_modules" ] \
                || ! is_in "$TARGET" "$dir/node_modules"; then
            continue
        fi
        if ! is_in HEAD "$dir/node_modules"; then
            rm -rf "$dir/node_modules"
        elif [ -f "$dir/.deployed-lock-sha" ]; then
            rm -rf "$dir/node_modules"
            git checkout --quiet HEAD -- "$dir/node_modules"
        fi
        rm -f "$dir/.deployed-lock-sha"
    done
}

cd "$BUILDS_DIR"
if [ -n "$BUILD" ]; then
    echo "==> Checking out build $BUILD"
    git fetch --tags --quiet
    TARGET="refs/tags/$BUILD"
    git rev-parse --verify --quiet "$TARGET" >/dev/null \
        || fail "there is no build $BUILD." "git tag | sort -n | tail"
    refuse_without_modules
    drop_modules_installed_here
    git checkout --quiet "$TARGET"
else
    echo "==> Pulling builds"
    git fetch --quiet
    BRANCH="$(git symbolic-ref --quiet --short HEAD || true)"
    if [ -z "$BRANCH" ]; then
        BRANCH="$(git rev-parse --abbrev-ref origin/HEAD 2>/dev/null \
            | sed 's|^origin/||' || true)"
        BRANCH="${BRANCH:-main}"
    fi
    TARGET="$BRANCH@{upstream}"
    refuse_without_modules
    drop_modules_installed_here
    git checkout --quiet "$BRANCH"
    git merge --ff-only --quiet "$TARGET"
fi
BUILD_NUMBER="$(cat build-number 2>/dev/null || echo unknown)"

#: if server
SERVER_DIR="$BUILDS_DIR/server"
if wants api || wants mcp; then
    if [ ! -f "$SERVER_DIR/apps/api/app.js" ]; then
        fail "$SERVER_DIR/apps/api/app.js is missing: no build of the" \
            "server was pushed yet (umpordez build)."
    fi
    if [ ! -f "$SERVER_DIR/.env" ]; then
        fail "$SERVER_DIR/.env is missing." \
            "scripts/deploy/setup.sh writes it; server/.env.sample lists" \
            "every key and README.md (Production) the production values."
    fi
fi

#: end
#: if mcpServer server
if wants mcp && [ -z "$BUILD" ] \
        && [ ! -f "$SERVER_DIR/$MCP_APP" ]; then
    fail "$SERVER_DIR/$MCP_APP is missing: no build with the" \
        "MCP server was pushed yet (umpordez build)."
fi

#: end
#: if site
SITE_DIR="$BUILDS_DIR/ui/site"
if wants site; then
    if [ ! -f "$SITE_DIR/app.js" ]; then
        fail "$SITE_DIR/app.js is missing: no build of the site was" \
            "pushed yet (umpordez build)."
    fi
fi

#: end
#: if mcpServer !server
SERVER_DIR="$BUILDS_DIR/server"
if wants mcp; then
    if [ ! -f "$SERVER_DIR/$MCP_APP" ]; then
        fail "$SERVER_DIR/$MCP_APP is missing: no build of the MCP" \
            "server was pushed yet (umpordez build)."
    fi
    if [ ! -f "$SERVER_DIR/.env" ]; then
        fail "$SERVER_DIR/.env is missing." \
            "scripts/deploy/setup.sh writes it, with the token of the MCP."
    fi
fi

#: end
#: if admin
if wants admin && [ ! -f "$BUILDS_DIR/ui/admin/index.html" ]; then
    fail "$BUILDS_DIR/ui/admin/index.html is missing: no build of" \
        "the admin webapp was pushed yet (umpordez build)."
fi

#: end
#: if server
if [ -n "$BUILD" ]; then
    echo "==> Migrations: none run with --build"
elif wants api; then
    echo "==> Running the database migrations"
    (cd "$SERVER_DIR" && ./knex.sh migrate:latest) \
        || fail "a migration failed. Nothing was restarted: the" \
            "processes still run the build from before." \
            "Fix it and deploy again, or go back:" \
            "$0 --build <the number before $BUILD_NUMBER>"
fi

#: end
if [ -n "$RESTART" ]; then
    echo "==> Restarting: $RESTART"
    sudo systemctl restart $RESTART
else
    echo "==> Restarting: nothing, this is files that nginx serves"
fi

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
        "here; status=203/EXEC: its path of node. scripts/deploy/setup.sh" \
        "writes both for this server." \
        "Running, on another port: the unit has no Environment=$3," \
        "so the app took the development one." \
        "tail -n 50 $APP_DIR/log/$4.log"
}

#: if server
if wants api; then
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
fi

#: end
#: if site
if wants site; then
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
fi

#: end
#: if mcpServer server
if wants mcp && [ ! -f "$SERVER_DIR/$MCP_APP" ]; then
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
if wants mcp; then
    MCP_PORT="$(port_of {{PROJECT_SLUG}}-mcp "$MCP_PORT_KEY")"
    MCP_PORT="${MCP_PORT:-{{PROD_MCP_PORT}}}"
    MCP="http://127.0.0.1:$MCP_PORT"

    echo "==> Checking the MCP server (port $MCP_PORT)"
    wait_for "$MCP/health" \
        || not_listening {{PROJECT_SLUG}}-mcp "$MCP_PORT" \
            "$MCP_PORT_KEY" mcp
    check "$MCP/health"
fi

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
    if wants api; then
        check "https://api.$DOMAIN/api/status"
        check "https://api-site.$DOMAIN/site/health"
    fi
#: end
#: if admin
    if wants admin; then
        check "https://app.$DOMAIN/"
    fi
#: end
#: if site
    if wants site; then
        for page in / /privacy /robots.txt /sitemap.xml \
            /css/output.css; do
            check "https://$DOMAIN$page"
        done
    fi
#: end
#: if mcpServer
    if wants mcp; then
        check "https://mcp.$DOMAIN/health"
    fi
#: end

    if [ "$FAILED" = "1" ]; then
        fail "the processes answer, the public addresses do not." \
            "502: nginx points at another port; compare" \
            "\`sudo nginx -T\` with misc/nginx.conf, then run" \
            "scripts/deploy/setup.sh. 000: DNS or the certificate" \
            "(./scripts/deploy/cert.sh --check). --local skips these checks."
    fi
    bash "$SCRIPT_DIR/cert.sh" --check \
        || echo "NOTE: this deploy is fine, the certificate is not." >&2
fi

echo ""
if [ -n "$ONLY" ]; then
    echo "=== Deploy complete: only $ONLY (build #$BUILD_NUMBER) ==="
    echo "The other pieces have the files of this build and were"
    echo "neither restarted nor checked."
else
    echo "=== Deploy complete (build #$BUILD_NUMBER) ==="
fi
#: if site
if wants site; then
    echo "Site: https://$DOMAIN"
fi
#: end
#: if admin
if wants admin; then
    echo "App:  https://app.$DOMAIN"
fi
#: end
#: if server
if wants api; then
    echo "API:  https://api.$DOMAIN"
fi
#: end
#: if mcpServer
if wants mcp; then
    echo "MCP:  https://mcp.$DOMAIN/mcp"
fi
#: end
