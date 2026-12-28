#!/bin/bash

set -euo pipefail

usage() {
    cat <<'HELP'

cert: the TLS certificate of {{PROJECT_NAME}}.

  ./scripts/deploy/cert.sh                # ask for it, when it is missing
                                          # or a host is not in it
  ./scripts/deploy/cert.sh --check        # what nginx serves, and whether
                                          # something renews it
  ./scripts/deploy/cert.sh --renew-test   # a renewal that changes nothing
  ./scripts/deploy/cert.sh --dns          # only: do the names resolve?

Run it ON THE SERVER. setup.sh already asks for the certificate the
first time, between the two nginx files, so start there. certbot
proves the names with a file in /var/www/html, so it never writes in
misc/, renews by itself with a systemd timer and reloads nginx.

--check needs no sudo, changes nothing and ends with an error when a
host has no valid certificate, when one ends in less than 10 days or
when no timer renews it. Let's Encrypt sends no email about that.
deploy.sh runs it at the end.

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

MODE="ask"
for arg in "$@"; do
    case "$arg" in
        --check) MODE="check" ;;
        --renew-test) MODE="renew-test" ;;
        --dns) MODE="dns" ;;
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

DOMAIN="{{DOMAIN}}"
HOSTS="{{HOSTS}}"
WEBROOT="/var/www/html"
CERT_DIR="/etc/letsencrypt/live/$DOMAIN"
TIMERS="snap.certbot.renew.timer certbot.timer certbot-renew.timer"
TEN_DAYS=864000

need() {
    if ! command -v "$1" >/dev/null 2>&1; then
        fail "$1 is not installed."
    fi
}

renewed_by() {
    local timer
    for timer in $TIMERS; do
        if systemctl is-active --quiet "$timer"; then
            echo "$timer"
            return 0
        fi
    done
    return 1
}

check_served() {
    local host="$1" pem ends
    pem="$(openssl s_client -connect 127.0.0.1:443 -servername "$host" \
        </dev/null 2>/dev/null | openssl x509 2>/dev/null || true)"
    if [ -z "$pem" ]; then
        echo "    $host: nginx serves no certificate" >&2
        return 1
    fi
    if ! openssl x509 -noout -checkhost "$host" <<<"$pem" \
            | grep -q "does match"; then
        echo "    $host: nginx serves the certificate of another name" >&2
        return 1
    fi
    ends="$(openssl x509 -noout -enddate <<<"$pem" | cut -d= -f2)"
    if ! openssl x509 -noout -checkend "$TEN_DAYS" <<<"$pem" \
            >/dev/null; then
        echo "    $host: ends in less than 10 days ($ends)" >&2
        return 1
    fi
    echo "    $host: until $ends"
}

if [ "$MODE" = "check" ]; then
    need openssl
    FAILED=0
    echo "==> The certificate nginx serves"
    for host in $HOSTS; do
        check_served "$host" || FAILED=1
    done
    if TIMER="$(renewed_by)"; then
        echo "    renewed by $TIMER"
    else
        echo "    no certbot timer is active: nothing renews it" >&2
        echo "    systemctl list-unit-files '*certbot*' names it, then" >&2
        echo "    sudo systemctl enable --now <that timer>" >&2
        FAILED=1
    fi
    if [ "$FAILED" = "1" ]; then
        fail "the certificate needs attention." \
            "A host with none, or another's: ./scripts/deploy/setup.sh" \
            "About to end: sudo certbot certificates. A later date" \
            "there means nginx did not reload:" \
            "sudo systemctl reload nginx" \
            "The same date: ./scripts/deploy/cert.sh --renew-test says why."
    fi
    exit 0
fi

need certbot

if [ "$MODE" = "renew-test" ]; then
    sudo certbot renew --cert-name "$DOMAIN" --dry-run
    exit 0
fi

need openssl

on_ec2() {
    grep -qs "Amazon EC2" "/sys/devices/virtual/dmi/id/sys_vendor" \
        || grep -qs "^ec2" "/sys/hypervisor/uuid"
}

ec2_public_ip() {
    local meta="http://169.254.169.254/latest" token
    token="$(curl -sf -m 2 -X PUT "$meta/api/token" \
        -H "X-aws-ec2-metadata-token-ttl-seconds: 60")" || return 0
    curl -sf -m 2 "$meta/meta-data/public-ipv4" \
        -H "X-aws-ec2-metadata-token: $token" || true
}

covered() {
    sudo openssl x509 -in "$CERT_DIR/fullchain.pem" -noout -text \
        | grep -o 'DNS:[^, ]*' | cut -d: -f2
}

MISSING=""
if sudo test -f "$CERT_DIR/fullchain.pem"; then
    COVERED="$(covered || true)"
    for host in $HOSTS; do
        if ! grep -qxF "$host" <<<"$COVERED"; then
            MISSING="$MISSING $host"
        fi
    done
else
    MISSING=" $HOSTS"
fi

if [ -z "$MISSING" ]; then
    if [ "$MODE" = "ask" ]; then
        echo "==> The certificate has every host: $HOSTS"
    fi
    exit 0
fi

PUBLIC_IP=""
if on_ec2; then
    PUBLIC_IP="$(ec2_public_ip)"
fi
for host in $MISSING; do
    if ! getent hosts "$host" >/dev/null 2>&1; then
        fail "$host has no DNS record yet." \
            "Point it at this server and run this again. Nothing" \
            "of nginx was changed."
    fi
    if [ -n "$PUBLIC_IP" ] && [ "$MODE" = "dns" ] \
            && ! getent ahostsv4 "$host" \
                | grep -q "^$PUBLIC_IP[[:space:]]"; then
        echo "NOTE: $host does not point at this EC2 instance" >&2
        echo "      ($PUBLIC_IP). Right behind a load balancer or" >&2
        echo "      Cloudflare; otherwise the certificate will fail." >&2
        echo "      An address that is not an Elastic IP changes when" >&2
        echo "      the instance stops." >&2
    fi
done
if [ "$MODE" = "dns" ]; then
    exit 0
fi

echo "==> Asking for the certificate:$MISSING"
NAMES=""
for host in $HOSTS; do
    NAMES="$NAMES -d $host"
done
sudo mkdir -p "$WEBROOT"
if ! sudo certbot certonly --webroot -w "$WEBROOT" --installer nginx \
        --cert-name "$DOMAIN" --expand $NAMES; then
    if on_ec2; then
        fail "certbot did not get the certificate (the reason is above)." \
            "A timeout: the security group of this instance must let" \
            "TCP 80 and 443 in from 0.0.0.0/0 (EC2, Security groups," \
            "Inbound rules)."
    fi
    fail "certbot did not get the certificate (the reason is above)." \
        "A timeout: a firewall closes port 80 (sudo ufw status, and" \
        "the panel of the provider)."
fi
