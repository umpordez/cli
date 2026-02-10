#!/bin/bash

echo "Starting All Services"
echo "====================="
echo ""
echo "Starting services:"
echo "  - Admin API (port {{API_PORT}})"
echo "  - Site API  (port {{SITE_API_PORT}})"
echo "  - Admin Panel (port {{ADMIN_UI_PORT}})"
echo "  - Site (port {{SITE_PORT}})"
echo ""
echo "Press Ctrl+C to stop all services"
echo ""

trap 'kill $(jobs -p) 2>/dev/null' EXIT

if [ ! -f server/.env ]; then
    echo "Warning: server/.env not found"
    echo "Run ./install.sh first"
    exit 1
fi

echo "Starting Admin API..."
(cd server && npm run dev) &

echo "Starting Site API..."
(cd server && npm run dev:site-api) &

echo "Starting Admin Panel..."
(cd ui/admin && npm run dev) &

echo "Starting Site..."
(cd ui/site && npm run dev) &

echo ""
echo "All services started!"
echo ""
echo "URLs:"
echo "  - Site:          http://localhost:{{SITE_PORT}}"
echo "  - Admin Panel:   http://localhost:{{ADMIN_UI_PORT}}"
echo "  - Admin API:     http://localhost:{{API_PORT}}"
echo "  - Site API:      http://localhost:{{SITE_API_PORT}}"
echo ""

wait
