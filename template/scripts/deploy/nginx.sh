#!/bin/bash

set -euo pipefail

usage() {
    cat <<'HELP'

nginx: puts the nginx site of {{PROJECT_NAME}} in.

  ./scripts/deploy/nginx.sh            # link misc/nginx.conf, with its
                                       # certificate, and reload
  ./scripts/deploy/nginx.sh --before   # only: does nginx -t pass?

Run it ON THE SERVER. setup.sh and deploy.sh both run it, and with
nothing new it changes nothing. The site is a link:

  /etc/nginx/sites-enabled/{{DOMAIN}}
    → /etc/nginx/sites-available/{{DOMAIN}}
      → misc/nginx.conf of this clone

So a `git pull` here is enough to bring a new one, and deploy.sh
tests it and reloads. The last file that passed `nginx -t` is kept in
/apps/{{PROJECT_SLUG}}/backup/{{DOMAIN}}.good. When the new one does
not pass, that copy takes the place of the link, so that no other
site of the server is stuck. Moving or deleting this clone breaks the
link: run setup.sh from the new place.

HELP
}

fail() {
    echo "" >&2
    echo "ERROR: $1" >&2
    shift
    for line in "$@"; do
        echo "       $line" >&2
    done
    exit 1
}

BEFORE=0
for arg in "$@"; do
    case "$arg" in
        --before) BEFORE=1 ;;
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

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
MISC_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)/misc"
DOMAIN="{{DOMAIN}}"
NGINX_SITE="/etc/nginx/sites-available/$DOMAIN"
NGINX_LINK="/etc/nginx/sites-enabled/$DOMAIN"
CERT_DIR="/etc/letsencrypt/live/$DOMAIN"
BACKUP_DIR="/apps/{{PROJECT_SLUG}}/backup"
GOOD="$BACKUP_DIR/$DOMAIN.good"

put_back_good() {
    sudo rm -f "$NGINX_SITE"
    sudo install -m 644 "$GOOD" "$NGINX_SITE"
    sudo ln -sfn "$NGINX_SITE" "$NGINX_LINK"
}

if ! sudo nginx -t >/dev/null 2>&1; then
    NGINX_SAID="$(sudo nginx -t 2>&1 || true)"
    echo "$NGINX_SAID" >&2
    if sudo test -L "$NGINX_SITE" && sudo test -f "$GOOD"; then
        put_back_good
        if sudo nginx -t >/dev/null 2>&1; then
            echo "NOTE: the linked site did not pass (above). The last" >&2
            echo "      one that did is in its place for now." >&2
            NGINX_SAID=""
        fi
    fi
    if grep -q "$CERT_DIR/" <<<"$NGINX_SAID"; then
        fail "nginx -t fails on this project's certificate, which is" \
            "not there yet: misc/nginx.conf went in before it." \
            "Take the site out and run this again (it puts the port" \
            "80 one first):" \
            "sudo rm $NGINX_LINK && sudo nginx -t"
    fi
    if [ -n "$NGINX_SAID" ]; then
        fail "nginx -t already fails on this server, before any change." \
            "Fix what it names above first: while it fails, no site of" \
            "this server can reload."
    fi
fi
if [ "$BEFORE" = "1" ]; then
    exit 0
fi

sudo mkdir -p "$BACKUP_DIR"
STAMP="$(date +%Y%m%d-%H%M%S)"
keep_copy() {
    sudo cp "$1" "$BACKUP_DIR/$(basename "$1").$STAMP"
}

OLD_SITE="/etc/nginx/sites-available/{{PROJECT_SLUG}}"
if sudo test -f "$OLD_SITE" && ! sudo test -e "$NGINX_SITE" \
        && sudo grep -q "server_name.*$DOMAIN" "$OLD_SITE"; then
    echo "==> Renaming the nginx site: {{PROJECT_SLUG}} → $DOMAIN"
    keep_copy "$OLD_SITE"
    sudo mv "$OLD_SITE" "$NGINX_SITE"
    sudo rm -f "/etc/nginx/sites-enabled/{{PROJECT_SLUG}}"
    sudo ln -sfn "$NGINX_SITE" "$NGINX_LINK"
fi

link_site() {
    local name had_site=0
    name="$(basename "$1")"
    if [ "$(sudo readlink "$NGINX_SITE" || true)" = "$1" ] \
            && sudo test -L "$NGINX_LINK" \
            && sudo cmp -s "$1" "$GOOD"; then
        echo "    $name: unchanged"
        return 0
    fi
    if sudo test -f "$NGINX_SITE"; then
        had_site=1
        if ! sudo test -L "$NGINX_SITE"; then
            keep_copy "$NGINX_SITE"
            sudo cp "$NGINX_SITE" "$GOOD"
        elif ! sudo test -f "$GOOD"; then
            sudo cp "$NGINX_SITE" "$GOOD"
        fi
    fi
    sudo ln -sfn "$1" "$NGINX_SITE"
    sudo ln -sfn "$NGINX_SITE" "$NGINX_LINK"
    if ! sudo nginx -t; then
        if [ "$had_site" = "1" ]; then
            put_back_good
        else
            sudo rm -f "$NGINX_SITE" "$NGINX_LINK"
        fi
        fail "nginx refused $1 (the reason is above)." \
            "What was there before is back in place: nginx -t passes" \
            "again and no other site was affected."
    fi
    sudo systemctl reload-or-restart nginx
    sudo install -m 644 "$1" "$GOOD"
    echo "    $name: linked from $NGINX_SITE"
}

TLS_FILES="/etc/letsencrypt/options-ssl-nginx.conf"
TLS_FILES="$TLS_FILES /etc/letsencrypt/ssl-dhparams.pem"
has_tls_files() {
    local file
    for file in "$CERT_DIR/fullchain.pem" $TLS_FILES; do
        if ! sudo test -f "$file"; then
            echo "$file"
            return 1
        fi
    done
}

bash "$SCRIPT_DIR/cert.sh" --dns
if has_tls_files >/dev/null; then
    echo "==> The nginx site"
    link_site "$MISC_DIR/nginx.conf"
    bash "$SCRIPT_DIR/cert.sh"
else
    echo "==> No certificate yet: the port 80 site goes up first"
    link_site "$MISC_DIR/nginx-http.conf"
    bash "$SCRIPT_DIR/cert.sh"
    if ! ABSENT="$(has_tls_files)"; then
        fail "$ABSENT is missing: certbot did not finish." \
            "The port 80 site stays in place. Run certbot by hand to" \
            "see why (README.md, Production), then this again."
    fi
    echo "==> The nginx site"
    link_site "$MISC_DIR/nginx.conf"
fi
