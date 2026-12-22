#!/bin/bash

# install — install dependencies for every sub-project this preset
# generated. Each block is guarded on directory existence so the same
# script runs cleanly across every preset.
#
# Flags:
#   --native   Also run `expo prebuild` and `pod install` for mobile.
#              Heavy and platform-specific (needs Xcode CLI for iOS).
#              Skip on first install if you're just kicking the tires.

set -e

WITH_NATIVE=0
for arg in "$@"; do
    case "$arg" in
        --native) WITH_NATIVE=1 ;;
    esac
done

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

#: if mcpServer
if [ -d mcp ]; then
    echo "Installing MCP server dependencies..."
    (cd mcp && npm install)
    echo "MCP server dependencies installed"
    echo ""
fi
#: end

if [ -d "mobile/{{PROJECT_SLUG}}" ]; then
    echo "Installing mobile dependencies..."
    (cd "mobile/{{PROJECT_SLUG}}" && npm install)
    echo "Mobile dependencies installed"
    echo ""

    if [ "$WITH_NATIVE" = "1" ]; then
        echo "Generating native iOS / Android projects (expo prebuild)..."
        (cd "mobile/{{PROJECT_SLUG}}" && npm run prebuild)

        if [[ "$(uname)" == "Darwin" ]]; then
            if [ -d "mobile/{{PROJECT_SLUG}}/ios" ]; then
                # Strip AppleDouble `._*` files (exFAT/NTFS/network
                # volumes) so pod install doesn't choke on a
                # `._Foo.podspec`. No-op on APFS.
                ./scripts/clean-appledouble.sh "mobile/{{PROJECT_SLUG}}"
                echo "Installing iOS pods..."
                (cd "mobile/{{PROJECT_SLUG}}/ios" && pod install)
            fi
        fi

        if [ -f scripts/install-native.sh ]; then
            echo "Copying custom native modules + printing manual patches..."
            ./scripts/install-native.sh
        fi
        echo ""
    fi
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

#: if mcpServer
if [ -d mcp ] && [ ! -f mcp/.env ]; then
    cp mcp/.env.sample mcp/.env
    echo "Created mcp/.env"
elif [ -d mcp ]; then
    echo "mcp/.env already exists"
fi
#: end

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
#: if mcpServer
if [ -d mcp ]; then
    echo "  MCP server: ./dev.sh serves http://127.0.0.1:{{MCP_PORT}}/mcp,"
    echo "     and README.md has what to paste in an AI app."
fi
#: end
if [ -d "mobile/{{PROJECT_SLUG}}" ]; then
    echo "  Run the app (first time builds it, needs Xcode / Android Studio):"
    echo "     cd mobile/{{PROJECT_SLUG}} && npm run ios    (or: npm run android)"
    echo "  After that, ./dev.sh is enough (starts Metro)."
    if [ "$WITH_NATIVE" != "1" ]; then
        echo ""
        echo "  When you need to build native iOS/Android:"
        echo "     ./install.sh --native    (prebuild + pod install)"
    fi
fi
echo ""
