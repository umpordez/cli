#!/bin/bash

set -e

cd "$(dirname "$0")"
exec npx tsx ./node_modules/knex/bin/cli.js \
    --knexfile core/knexfile.ts \
    "$@"
