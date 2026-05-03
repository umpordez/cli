#!/bin/bash

# install — install deps for whichever sub-projects this preset shipped.
# Each block guards on `if [ -d ... ]` so the script is identical across
# presets (just runs fewer steps).

echo "Installing Dependencies"
echo "======================="
echo ""

if [ -d server ]; then
    echo "Installing server dependencies..."
    (cd server && npm install)
    echo "Server dependencies installed"
    echo ""
fi

if [ -d ui/admin ]; then
    echo "Installing admin UI dependencies..."
    (cd ui/admin && npm install)
    echo "Admin UI dependencies installed"
    echo ""
fi

if [ -d ui/site ]; then
    echo "Installing site UI dependencies..."
    (cd ui/site && npm install)
    echo "Site UI dependencies installed"
    echo ""
fi

if [ -d "mobile/{{PROJECT_SLUG}}" ]; then
    echo "Installing mobile dependencies..."
    (cd "mobile/{{PROJECT_SLUG}}" && npm install)
    echo "Mobile dependencies installed"
    echo ""
fi

echo "Setting up environment files..."
echo ""

if [ -d server ] && [ ! -f server/.env ]; then
    cp server/.env.sample server/.env
    echo "Created server/.env"
elif [ -d server ]; then
    echo "server/.env already exists"
fi

if [ -d ui/site ] && [ ! -f ui/site/.env ]; then
    cp ui/site/.env.sample ui/site/.env
    echo "Created ui/site/.env"
elif [ -d ui/site ]; then
    echo "ui/site/.env already exists"
fi

echo ""
echo "======================="
echo "Installation Complete!"
echo ""
echo "Next steps:"
if [ -d server ]; then
    echo "  1. Edit server/.env with your database credentials"
    echo "  2. ./seed.sh       (create db + migrate + seed admin)"
    echo "  3. ./dev.sh        (start all services)"
fi
if [ -d "mobile/{{PROJECT_SLUG}}" ]; then
    echo "     ./dev.sh --mobile  (also start Expo Metro)"
fi
echo ""
