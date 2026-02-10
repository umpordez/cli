#!/bin/bash

echo "Installing Dependencies"
echo "======================="
echo ""

echo "Installing server dependencies..."
(cd server && npm install)
echo "Server dependencies installed"
echo ""

echo "Installing admin UI dependencies..."
(cd ui/admin && npm install)
echo "Admin UI dependencies installed"
echo ""

echo "Installing site UI dependencies..."
(cd ui/site && npm install)
echo "Site UI dependencies installed"
echo ""

echo "Setting up environment files..."
echo ""

if [ ! -f server/.env ]; then
    cp server/.env.sample server/.env
    echo "Created server/.env"
else
    echo "server/.env already exists"
fi

if [ ! -f ui/site/.env ]; then
    cp ui/site/.env.sample ui/site/.env
    echo "Created ui/site/.env"
else
    echo "ui/site/.env already exists"
fi

echo ""
echo "======================="
echo "Installation Complete!"
echo ""
echo "Next steps:"
echo "1. Edit server/.env with your database credentials"
echo "2. ./seed.sh       (create db + migrate + seed admin)"
echo "3. ./dev.sh        (start all services)"
echo ""
