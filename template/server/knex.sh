#!/bin/bash
tsx ./node_modules/knex/bin/cli.js \
    --knexfile core/knexfile.ts \
    --migrations-directory ../migrations $@
