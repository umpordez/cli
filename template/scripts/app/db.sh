#!/usr/bin/env bash

set -euo pipefail

usage() {
    cat <<'HELP'
db: open the app's SQLite database from your machine.

Works with the booted iOS simulator (the file lives on your disk).
The app must have been opened at least once.

Usage:
  ./scripts/app/db.sh                          # interactive sqlite3 shell
  ./scripts/app/db.sh "SELECT * FROM items"    # run one query
  ./scripts/app/db.sh --path                   # print the file path
                                               # (TablePlus, DBeaver, …)

HELP
}

case "${1:-}" in
    -h|--help)
        usage
        exit 0
        ;;
esac

if ! DATA=$(xcrun simctl get_app_container booted \
    "{{IOS_BUNDLE_ID}}" data 2>/dev/null); then
    echo "App not found on a booted iOS simulator." >&2
    echo "Run 'npm run ios' in mobile/{{PROJECT_SLUG}} first." >&2
    exit 1
fi

DB="$DATA/Documents/SQLite/{{PROJECT_SLUG}}.db"
if [[ ! -f "$DB" ]]; then
    echo "No database yet at $DB: open the app once." >&2
    exit 1
fi

if [[ "${1:-}" == "--path" ]]; then
    echo "$DB"
    exit 0
fi

exec sqlite3 -header -column "$DB" "$@"
