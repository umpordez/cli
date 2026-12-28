#!/bin/bash

set -euo pipefail

usage() {
    cat <<'HELP'

setup: prepares the production server for {{PROJECT_NAME}}.

  git clone <this repository> /apps/{{PROJECT_SLUG}}/app
  cd /apps/{{PROJECT_SLUG}}/app && ./scripts/deploy/setup.sh
  BUILDS_REPO=git@github.com:me/{{PROJECT_SLUG}}-builds.git \
      ./scripts/deploy/setup.sh

Run it ON THE SERVER, as a user with sudo, from a clone of this
repository. In /apps/{{PROJECT_SLUG}}, next to app/, it clones builds/
and creates log/ and backup/. It installs the units in
/etc/systemd/system, unless another project of this server has one of
their ports, and the log rotation, gets
the TLS certificate and links the nginx site. Safe to run again:
what is already there stays, and a file it replaces is first copied
to /apps/{{PROJECT_SLUG}}/backup. Run it again whenever misc/
changes. Deploys after this: ./scripts/deploy/deploy.sh. The certificate
alone: ./scripts/deploy/cert.sh.

It never leaves nginx unable to reload: it stops before touching
anything when `nginx -t` already fails, and puts the previous site
file back when the new one does not pass (./scripts/deploy/nginx.sh).

Needs on the server: node (the version in .nvmrc) and an SSH key that
reads the builds repository. git, nginx and certbot with its nginx
plugin too: on Ubuntu and Debian it installs the ones missing. On
AWS, the security group must let ports 80 and 443 in from anywhere. DNS: every host it lists at the start must already point
at this server, or it stops before asking for the certificate.

Variables:
  BUILDS_REPO    git URL of the builds repository, for the first
                 clone. Default: the one in .umpordez/manifest.json,
                 where `umpordez builds` saves it. With none, it asks.
  SERVICE_USER   the user the services run as. Default: the one of
                 `umpordez set server-user`, then the one the
                 installed units have, then you.
  NODE_BIN       the path of node. Default: {{NODE_PATH}} when it
                 is there, otherwise the node in your PATH.

HELP
}

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
REPO_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"
MISC_DIR="$REPO_DIR/misc"

for arg in "$@"; do
    case "$arg" in
        -h|--help)
            usage
            exit 0
            ;;
        *)
            echo "Unknown flag: $arg" >&2
            exit 1
            ;;
    esac
done

APP_DIR="/apps/{{PROJECT_SLUG}}"
BUILDS_DIR="$APP_DIR/builds"
DOMAIN="{{DOMAIN}}"
HOSTS="{{HOSTS}}"
BUILDS_REPO="${BUILDS_REPO:-}"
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

PACKAGES=""
command -v git >/dev/null 2>&1 || PACKAGES="$PACKAGES git"
command -v openssl >/dev/null 2>&1 || PACKAGES="$PACKAGES openssl"
command -v nginx >/dev/null 2>&1 || PACKAGES="$PACKAGES nginx"
command -v certbot >/dev/null 2>&1 \
    || PACKAGES="$PACKAGES certbot python3-certbot-nginx"
if [ -n "$PACKAGES" ] \
        && grep -qE '^ID=(ubuntu|debian)$' "/etc/os-release" 2>/dev/null; then
    echo "==> Installing with apt:$PACKAGES"
    sudo apt-get update -q
    sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -q $PACKAGES
fi
for tool in git nginx certbot openssl; do
    if ! command -v "$tool" >/dev/null 2>&1; then
        fail "$tool is not installed."
    fi
done

UNIT_USER="{{SERVER_USER}}"
UNIT_NODE="{{NODE_PATH}}"
SERVICE_USER="${SERVICE_USER:-}"
NODE_BIN="${NODE_BIN:-}"
ENV_IS_NEW=0
#: if mcpServer !server
MCP_ENV_IS_NEW=0
#: end
if [ -z "$SERVICE_USER" ]; then
    INSTALLED_USER="$(sed -n 's|^User=||p' \
        "/etc/systemd/system/${UNITS%% *}.service" 2>/dev/null || true)"
    if [ "$UNIT_USER" != "ubuntu" ] \
            && id -u "$UNIT_USER" >/dev/null 2>&1; then
        SERVICE_USER="$UNIT_USER"
    elif [ -n "$INSTALLED_USER" ] \
            && id -u "$INSTALLED_USER" >/dev/null 2>&1; then
        SERVICE_USER="$INSTALLED_USER"
    else
        SERVICE_USER="${SUDO_USER:-$(id -un)}"
    fi
fi
if ! id -u "$SERVICE_USER" >/dev/null 2>&1; then
    fail "the user $SERVICE_USER does not exist on this server."
fi
if [ "$SERVICE_USER" = "root" ]; then
    fail "the services would run as root." \
        "Run this as the user they should run as (it uses sudo)," \
        "or name one: SERVICE_USER=<user> $0"
fi
SERVICE_GROUP="$(id -gn "$SERVICE_USER")"
if [ -z "$NODE_BIN" ]; then
    if [ -x "$UNIT_NODE" ]; then
        NODE_BIN="$UNIT_NODE"
    else
        NODE_BIN="$(command -v node || true)"
    fi
fi
if [ -z "$NODE_BIN" ] || [ ! -x "$NODE_BIN" ]; then
    fail "node is not installed (see .nvmrc for the version)."
fi
case "$NODE_BIN" in
    "$HOME"/*)
        echo "NOTE: $NODE_BIN is inside a home folder (nvm?). It works"
        echo "      while that folder stays; a node in /usr/local/bin"
        echo "      survives a change of version manager."
        ;;
esac

echo "=== {{PROJECT_NAME}}: server setup ==="
echo "App dir: $APP_DIR"
echo "Hosts:   $HOSTS"
echo "User:    $SERVICE_USER"
echo "Node:    $NODE_BIN ($("$NODE_BIN" --version))"
echo ""

if [ "$REPO_DIR" != "$APP_DIR/app" ]; then
    echo "NOTE: this clone is in $REPO_DIR. It works, and nginx reads"
    echo "      its site from here: the usual place is $APP_DIR/app."
    echo ""
fi

unit_with_port() {
    local file unit
    for file in "/etc/systemd/system/"*.service; do
        unit="$(basename "$file" .service)"
        case " $UNITS " in *" $unit "*) continue ;; esac
        if grep -qsE "^Environment=\"?[A-Z0-9_]*PORT=$1\"?$" "$file"; then
            echo "$unit"
            return 0
        fi
    done
    return 1
}

listening() {
    command -v ss >/dev/null 2>&1 \
        && ss -ltnH 2>/dev/null | awk '{ print $4 }' | grep -q ":$1$"
}

OUR_PORTS=""
for unit in $UNITS; do
    OUR_PORTS="$OUR_PORTS $(sed -n 's|^Environment=[A-Z0-9_]*PORT=||p' \
        "$MISC_DIR/systemd/$unit.service")"
done
TAKEN=""
OFFERED=""
for unit in $UNITS; do
    port="$(sed -n 's|^Environment=[A-Z0-9_]*PORT=||p' \
        "$MISC_DIR/systemd/$unit.service")"
    if owner="$(unit_with_port "$port")"; then
        echo "    port $port of $unit is the one of $owner" >&2
    elif ! systemctl is-active --quiet "$unit" && listening "$port"; then
        echo "    port $port of $unit is in use on this server" >&2
    else
        continue
    fi
    free=$((port + 1))
    while unit_with_port "$free" >/dev/null || listening "$free" \
            || [[ " $OUR_PORTS $OFFERED " == *" $free "* ]]; do
        free=$((free + 1))
    done
    OFFERED="$OFFERED $free"
    TAKEN="$TAKEN|umpordez set prod-${unit#{{PROJECT_SLUG}}-}-port $free"
done
if [ -n "$TAKEN" ]; then
    IFS='|' read -r -a COMMANDS <<<"${TAKEN#|}"
    fail "another program of this server has a port of this project." \
        "Nothing was changed. These are free. On your machine:" \
        "${COMMANDS[@]}" \
        "then commit, push, git pull here and run this again."
fi

bash "$SCRIPT_DIR/nginx.sh" --before

as_user() {
    if [ "$SERVICE_USER" = "$(id -un)" ]; then
        "$@"
    else
        sudo -u "$SERVICE_USER" "$@"
    fi
}

echo "==> Creating directories"
sudo mkdir -p "$APP_DIR/log" "$APP_DIR/backup"
sudo chown "$SERVICE_USER:$SERVICE_GROUP" \
    "$APP_DIR" "$APP_DIR/log" "$APP_DIR/backup"

STAMP="$(date +%Y%m%d-%H%M%S)"
keep_copy() {
    if sudo test -f "$1"; then
        sudo cp "$1" "$APP_DIR/backup/$(basename "$1").$STAMP"
    fi
}

if [ -z "$BUILDS_REPO" ]; then
    BUILDS_REPO="$("$NODE_BIN" -p 'JSON.parse(require("fs").readFileSync(
        process.argv[1], "utf8")).details.buildsRepo || ""' \
        "$REPO_DIR/.umpordez/manifest.json" 2>/dev/null || true)"
fi
if [ -z "$BUILDS_REPO" ] && [ ! -d "$BUILDS_DIR/.git" ] && [ -t 0 ]; then
    ORIGIN="$(git -C "$REPO_DIR" remote get-url origin 2>/dev/null || true)"
    GUESS="${ORIGIN:+${ORIGIN%.git}-builds.git}"
    read -r -p "Builds repository${GUESS:+ [$GUESS]}: " BUILDS_REPO
    BUILDS_REPO="${BUILDS_REPO:-$GUESS}"
fi
echo "==> Builds repository"
if [ -d "$BUILDS_DIR/.git" ]; then
    echo "    already in $BUILDS_DIR"
elif [ -z "$BUILDS_REPO" ]; then
    fail "which builds repository? This project has none saved." \
        "BUILDS_REPO=<git url> $0" \
        "To save it in the project, on your machine:" \
        "umpordez set builds-repo <git url>"
else
    as_user git clone "$BUILDS_REPO" "$BUILDS_DIR" \
        || fail "could not clone $BUILDS_REPO as $SERVICE_USER." \
            "Does that user have an SSH key that reads it?" \
            "No build pushed yet? On your machine:" \
            "umpordez builds $BUILDS_REPO"
fi

#: if server
ENV_FILE="$BUILDS_DIR/server/.env"
if [ -f "$ENV_FILE" ]; then
    echo "==> $ENV_FILE is there, left as it is"
else
    echo "==> Writing $ENV_FILE"
    as_user mkdir -p "$(dirname "$ENV_FILE")"
    sed -e "s|^NODE_ENV=.*|NODE_ENV=production|" \
        -e "s|^DOMAIN=.*|DOMAIN=https://app.$DOMAIN|" \
        -e "s|^SITE_DOMAIN=.*|SITE_DOMAIN=https://$DOMAIN|" \
        -e "s|^BASE_UI_URL=.*|BASE_UI_URL=https://app.$DOMAIN|" \
        -e "s|^BASE_API_URL=.*|BASE_API_URL=https://api.$DOMAIN|" \
        -e "s|^BASE_SITE_API_URL=.*|BASE_SITE_API_URL=https://api-site.$DOMAIN|" \
        -e "s|^GOOGLE_REDIRECT_URI=.*|GOOGLE_REDIRECT_URI=https://api.$DOMAIN/api/auth/google/callback|" \
        -e "s|^TRUST_PROXY=.*|TRUST_PROXY=1|" \
        -e "s|^DB_PASSWORD=.*|DB_PASSWORD=|" \
        -e "s|^JWT_TOKEN_SECRET=.*|JWT_TOKEN_SECRET=$(openssl rand -hex 32)|" \
        "$REPO_DIR/server/.env.sample" \
        | (umask 077 && as_user tee "$ENV_FILE" >/dev/null)
    sudo chmod 600 "$ENV_FILE"
    ENV_IS_NEW=1
fi

#: end
#: if mcpServer !server
MCP_ENV_FILE="$BUILDS_DIR/server/.env"
OLD_MCP_ENV_FILE="$BUILDS_DIR/mcp/.env"
if [ -f "$MCP_ENV_FILE" ]; then
    echo "==> $MCP_ENV_FILE is there, left as it is"
elif [ -f "$OLD_MCP_ENV_FILE" ]; then
    echo "==> Copying $OLD_MCP_ENV_FILE to $MCP_ENV_FILE"
    as_user mkdir -p "$(dirname "$MCP_ENV_FILE")"
    as_user cp -p "$OLD_MCP_ENV_FILE" "$MCP_ENV_FILE"
    sudo chmod 600 "$MCP_ENV_FILE"
else
    echo "==> Writing $MCP_ENV_FILE"
    as_user mkdir -p "$(dirname "$MCP_ENV_FILE")"
    sed -e "s|^{{ENV_PREFIX}}_MCP_TOKEN=.*|{{ENV_PREFIX}}_MCP_TOKEN=$(openssl rand -hex 32)|" \
        "$REPO_DIR/server/.env.sample" \
        | (umask 077 && as_user tee "$MCP_ENV_FILE" >/dev/null)
    sudo chmod 600 "$MCP_ENV_FILE"
    MCP_ENV_IS_NEW=1
fi

#: end
echo "==> Log files, readable only by $SERVICE_USER"
for unit in $UNITS; do
    log_name="$(sed -n 's|^StandardOutput=append:.*/||p' \
        "$MISC_DIR/systemd/$unit.service")"
    as_user touch "$APP_DIR/log/$log_name"
    as_user chmod 640 "$APP_DIR/log/$log_name"
done

echo "==> Installing the systemd units"
CHANGED=""
for unit in $UNITS; do
    source_file="$MISC_DIR/systemd/$unit.service"
    target="/etc/systemd/system/$unit.service"
    rendered="$(mktemp)"
    sed -e "s|^User=.*|User=$SERVICE_USER|" \
        -e "s|^Group=.*|Group=$SERVICE_GROUP|" \
        -e "s|^ExecStart=[^ ]*|ExecStart=$NODE_BIN|" \
        "$source_file" > "$rendered"
    if sudo test -f "$target" && sudo cmp -s "$rendered" "$target"; then
        echo "    $unit: unchanged"
    else
        if sudo test -f "$target"; then
            CHANGED="$CHANGED $unit"
        fi
        keep_copy "$target"
        sudo install -m 644 "$rendered" "$target"
        if cmp -s "$rendered" "$source_file"; then
            echo "    $unit: installed as it is in misc/systemd"
        else
            echo "    $unit: installed for $SERVICE_USER and $NODE_BIN"
        fi
    fi
    rm -f "$rendered"
done
sudo systemctl daemon-reload
sudo systemctl enable $UNITS
runs_file() {
    sed -n -e 's|^WorkingDirectory=.*/builds/||p' \
        -e 's|^ExecStart=[^ ]* \([^ ]*\).*|\1|p' \
        "$MISC_DIR/systemd/$1.service" | paste -s -d / -
}
for unit in $CHANGED; do
    if ! systemctl is-active --quiet "$unit"; then
        continue
    fi
    if [ ! -f "$BUILDS_DIR/$(runs_file "$unit")" ]; then
        echo "    $unit: not restarted, no build here has"
        echo "      $(runs_file "$unit") yet: deploy.sh brings it"
    else
        echo "    $unit: restarting with its new unit"
        sudo systemctl restart "$unit"
    fi
done

echo "==> Installing log rotation"
sed "s|^\( *\)su .*|\1su $SERVICE_USER $SERVICE_GROUP|" \
    "$MISC_DIR/logrotate.conf" \
    | sudo tee "/etc/logrotate.d/{{PROJECT_SLUG}}" >/dev/null

bash "$SCRIPT_DIR/nginx.sh"

echo ""
echo "=== Setup complete ==="
echo ""
echo "Next:"
#: if server
if [ "$ENV_IS_NEW" = "1" ]; then
    echo "  - Fill in $ENV_FILE:"
    echo "    DB_USER and DB_PASSWORD, EMAIL_*, AWS_* and S3_BUCKET."
    echo "    The server does not start without the database ones."
fi
#: end
#: if mcpServer !server
if [ "$MCP_ENV_IS_NEW" = "1" ]; then
    echo "  - The MCP server asks for the token written in"
    echo "    $MCP_ENV_FILE: an AI app sends it as"
    echo "    Authorization: Bearer <token>, to https://mcp.$DOMAIN/mcp."
    echo "    For OAuth, empty it there and set the two OAUTH keys."
fi
#: end
echo "  - On your machine:  umpordez build"
echo "  - On this server:   ./scripts/deploy/deploy.sh"
#: if mcpServer server
if [ -d "$BUILDS_DIR/mcp" ]; then
    echo "  - After that deploy the MCP server is an app of the server"
    echo "    and the token in $BUILDS_DIR/mcp/.env opens nothing:"
    echo "    each person makes their own (README.md, MCP server)."
    echo "    That folder is then unused and can go."
fi
#: end
