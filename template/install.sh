#!/bin/bash

set -e
cd "$(dirname "$0")"

MOBILE_DIR="mobile/{{PROJECT_SLUG}}"

install_in() {
    if [ -d "$1" ]; then
        echo "==> $1: dependencies"
        (cd "$1" && npm install)
    fi
}

copy_env() {
    if [ -d "$1" ] && [ ! -f "$1/.env" ]; then
        cp "$1/.env.sample" "$1/.env"
        echo "==> $1/.env created"
    fi
}

#: if server
copy_server_env() {
    if [ -d server ] && [ ! -f server/.env ]; then
        (
            umask 077
            sed "s|^JWT_TOKEN_SECRET=.*|JWT_TOKEN_SECRET=$(openssl rand -hex 32)|" \
                server/.env.sample > server/.env
        )
        echo "==> server/.env created, with a JWT_TOKEN_SECRET of its own"
    fi
}

#: end
build_native() {
    echo "==> $MOBILE_DIR: native iOS and Android projects"
    (cd "$MOBILE_DIR" && npm run prebuild)
    if [ "$(uname)" = "Darwin" ] && [ -d "$MOBILE_DIR/ios" ]; then
        ./scripts/app/clean-appledouble.sh "$MOBILE_DIR"
        (cd "$MOBILE_DIR/ios" && pod install)
    fi
    if [ -f scripts/app/install-native.sh ]; then
        ./scripts/app/install-native.sh
    fi
}

for folder in server ui/admin ui/site "$MOBILE_DIR"; do
    install_in "$folder"
done
#: if server
copy_server_env
#: end
#: if mcpServer !server
if [ -d server ]; then
    (cd server && npm run build)
fi
copy_env server
#: end
copy_env ui/site
if [ "$1" = "--native" ] && [ -d "$MOBILE_DIR" ]; then
    build_native
fi

echo ""
echo "Installed. Next:"
#: if server
if [ -d server ]; then
    echo "  1. Edit server/.env with your database credentials"
    echo "  2. ./seed.sh    (creates the database and the first admin, and"
    echo "                  prints the password once)"
    echo "  3. ./dev.sh     (starts everything)"
fi
#: end
#: if mcpServer !server
if [ -d server ]; then
    echo "  ./dev.sh serves http://127.0.0.1:{{MCP_PORT}}/mcp, and README.md"
    echo "  has what to paste in an AI app."
fi
#: end
if [ -d "$MOBILE_DIR" ]; then
    echo "  The app: cd $MOBILE_DIR && npm run ios    (or: npm run android)"
    echo "  The first time builds it, with Xcode or Android Studio. After"
    echo "  that, ./dev.sh is enough. ./install.sh --native only prepares it."
fi
