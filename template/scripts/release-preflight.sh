#!/bin/bash
# release-preflight — local checks before a store build. Reads only:
# never builds, uploads or changes a file of the project.
#
# Usage (from anywhere):
#   ./scripts/release-preflight.sh            # everything
#   ./scripts/release-preflight.sh --quick    # skip 1 and 2 (slow)
#
# Checks, in order:
#   1. typecheck, lint and tests of the app
#   2. `expo install --check`: native packages match the Expo SDK
#   3. the same version and build number in package.json, app.json,
#      store.config.json (apple.version) and, once they exist,
#      android/ and ios/ (pbxproj, Info.plist)
#   4. CHANGELOG.md has a dated `## [<version>] - YYYY-MM-DD` section
#   5. store listings: check-store.mjs (limits, languages, screenshots
#      the config lists are on disk), Play release notes for this
#      versionCode in every locale, the Play service account key
#      eas.json names is there (only that it exists)
#   6. no TODO placeholder left in app.json, eas.json,
#      store.config.json and the Play listing
#   7. info: git working tree clean
#
# PASS, FAIL, WARN or SKIP per check, each SKIP with its reason (no
# ios/ before the first prebuild, for example).
# Exit code: 0 when nothing FAILed, 1 otherwise.

set -u

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
APP="mobile/{{PROJECT_SLUG}}"
M="$ROOT/$APP"
QUICK=0

while [ $# -gt 0 ]; do
    case "$1" in
        --quick)
            QUICK=1
            shift
            ;;
        -h|--help)
            # The whole leading comment, however long it grows.
            awk 'NR > 1 && /^#/ { sub(/^# ?/, ""); print; next }
                 NR > 1 { exit }' "$0"
            exit 0
            ;;
        *)
            echo "Unknown flag: $1" >&2
            echo "Try: $0 --help" >&2
            exit 1
            ;;
    esac
done

if [ ! -f "$M/app.json" ] || [ ! -f "$M/package.json" ]; then
    echo "ERROR: $APP/app.json or package.json not found" >&2
    exit 1
fi

TMP="$(mktemp -d "${TMPDIR:-/tmp}/release-preflight.XXXXXX")"

GREEN='\033[0;32m'; RED='\033[0;31m'; YELLOW='\033[1;33m'
BLUE='\033[0;34m'; NC='\033[0m'
NAMES=(); RESULTS=(); NOTES=()
FAILS=0

color() {
    case "$1" in
        PASS) echo "$GREEN" ;;
        FAIL) echo "$RED" ;;
        *) echo "$YELLOW" ;;
    esac
}
record() { # name result note
    NAMES+=("$1"); RESULTS+=("$2"); NOTES+=("${3:-}")
    if [ "$2" = "FAIL" ]; then
        FAILS=$((FAILS + 1))
    fi
    echo -e "    $(color "$2")$2${NC} $1 ${3:-}"
}
step() { echo -e "\n${BLUE}==> $1${NC}"; }
# run <name> <logfile> <cmd...>: PASS/FAIL by exit code, log in $TMP
run() {
    local name="$1" log="$TMP/$2"
    shift 2
    if (cd "$M" && "$@") >"$log" 2>&1; then
        record "$name" PASS
    else
        record "$name" FAIL "(log: $log)"
        tail -15 "$log" | sed 's/^/      /'
    fi
}
# A value read from a JSON file, or nothing: never "undefined".
json() { # file expression
    node -e '
        const value = eval("(j => j." + process.argv[2] + ")")(
            JSON.parse(require("fs").readFileSync(process.argv[1]))
        );
        if (value !== undefined && value !== null) {
            console.log(value);
        }
    ' "$1" "$2" 2>/dev/null
}
# What a person reads: a value that is missing says so.
show() { echo "${1:-(missing)}"; }
# Every distinct value of a pbxproj setting, in one line.
pbx_values() { # file setting
    sed -nE "s/.*$2 = \"?([^\";]+)\"?;.*/\1/p" "$1" \
        | sort -u | tr '\n' ' ' | sed 's/ $//'
}

# 1. typecheck, lint, tests -----------------------------------------
step "1. $APP: typecheck, lint, tests"
if [ $QUICK -eq 1 ]; then
    record "typecheck, lint, tests" SKIP "(--quick)"
elif [ ! -d "$M/node_modules" ]; then
    record "typecheck, lint, tests" FAIL \
        "(no node_modules: run npm install in $APP)"
else
    run "typecheck" typecheck.log npm run --silent typecheck
    run "lint" lint.log npm run --silent lint
    run "tests" test.log npm test --silent
fi

# 2. native package versions ----------------------------------------
step "2. Native packages match the Expo SDK"
if [ $QUICK -eq 1 ]; then
    record "expo install --check" SKIP "(--quick)"
elif [ ! -x "$M/node_modules/.bin/expo" ]; then
    record "expo install --check" SKIP "(no node_modules)"
else
    # CI=1: it answers with an exit code and never asks to fix.
    run "expo install --check" expo-check.log \
        env CI=1 node_modules/.bin/expo install --check
fi

# 3. versions --------------------------------------------------------
step "3. Version and build number in every file"
pkg_v=$(json "$M/package.json" version)
app_v=$(json "$M/app.json" expo.version)
ios_b=$(json "$M/app.json" expo.ios.buildNumber)
and_c=$(json "$M/app.json" expo.android.versionCode)
echo "    package.json   $(show "$pkg_v")"
echo "    app.json       $(show "$app_v")" \
    "(ios build $(show "$ios_b"), android code $(show "$and_c"))"


# The App Store version `eas metadata:push` edits. Empty or old, Apple
# refuses the push or the texts land on the wrong version.
store_v=$(json "$M/store.config.json" apple.version)
if [ ! -f "$M/store.config.json" ]; then
    record "store.config.json agrees" SKIP "(no store.config.json)"
else
    echo "    store.config   $(show "$store_v")"
    if [ -n "$app_v" ] && [ "$store_v" = "$app_v" ]; then
        record "store.config.json agrees" PASS
    else
        record "store.config.json agrees" FAIL \
            "(apple.version differs: run scripts/bump-version.sh)"
    fi
fi

if [ -z "$pkg_v" ] || [ -z "$app_v" ]; then
    record "version in package.json and app.json" FAIL \
        "(one of them has no version)"
elif [ "$pkg_v" != "$app_v" ]; then
    record "version in package.json and app.json" FAIL \
        "($pkg_v and $app_v: run scripts/bump-version.sh)"
else
    record "version in package.json and app.json ($app_v)" PASS
fi
if [ -z "$ios_b" ] || [ -z "$and_c" ]; then
    record "build numbers in app.json" FAIL \
        "(ios.buildNumber or android.versionCode is missing)"
else
    record "build numbers in app.json (ios $ios_b, android $and_c)" PASS
fi

gradle="$M/android/app/build.gradle"
if [ ! -f "$gradle" ]; then
    record "android/ agrees" SKIP \
        "(no android/ yet: scripts/prebuild.sh creates it)"
else
    gr_v=$(sed -nE 's/.*versionName "([^"]+)".*/\1/p' "$gradle" \
        | head -1)
    gr_c=$(sed -nE 's/.*versionCode ([0-9]+).*/\1/p' "$gradle" \
        | head -1)
    echo "    build.gradle   $(show "$gr_v") (code $(show "$gr_c"))"
    if [ -n "$gr_v" ] && [ "$gr_v" = "$app_v" ] \
        && [ "$gr_c" = "$and_c" ]; then
        record "android/ agrees" PASS
    else
        record "android/ agrees" FAIL \
            "(build.gradle differs: run scripts/bump-version.sh)"
    fi
fi

pbx=$(find "$M/ios" -name project.pbxproj -not -path '*/Pods/*' \
    -not -path '*/build/*' 2>/dev/null | head -1)
if [ -z "$pbx" ]; then
    record "ios/ agrees" SKIP \
        "(no ios/ yet: scripts/prebuild.sh creates it)"
else
    px_v=$(pbx_values "$pbx" MARKETING_VERSION)
    px_b=$(pbx_values "$pbx" CURRENT_PROJECT_VERSION)
    echo "    pbxproj        $(show "$px_v") (build $(show "$px_b"))"
    ios_ok=1
    if [ "$px_v" != "$app_v" ] || [ "$px_b" != "$ios_b" ]; then
        ios_ok=0
    fi
    # App and every extension. A value like $(MARKETING_VERSION)
    # follows the pbxproj, which was just checked.
    while IFS= read -r plist; do
        pl_v=$(grep -A1 '<key>CFBundleShortVersionString</key>' \
            "$plist" | sed -nE 's/.*<string>(.*)<\/string>.*/\1/p')
        pl_b=$(grep -A1 '<key>CFBundleVersion</key>' "$plist" \
            | sed -nE 's/.*<string>(.*)<\/string>.*/\1/p')
        echo "    ${plist#"$M"/}: $(show "$pl_v")" \
            "(build $(show "$pl_b"))"
        case "$pl_v" in
            "$app_v"|'$('*) ;;
            *) ios_ok=0 ;;
        esac
        case "$pl_b" in
            "$ios_b"|'$('*) ;;
            *) ios_ok=0 ;;
        esac
    done < <(find "$M/ios" -name Info.plist -not -path '*/Pods/*' \
        -not -path '*/build/*' \
        -exec grep -l CFBundleShortVersionString {} \;)
    if [ $ios_ok -eq 1 ]; then
        record "ios/ agrees" PASS
    else
        record "ios/ agrees" FAIL \
            "(pbxproj or Info.plist differs: run scripts/bump-version.sh)"
    fi
fi

# 4. changelog -------------------------------------------------------
step "4. Changelog"
log="$M/CHANGELOG.md"
version="${app_v:-$pkg_v}"
if [ -z "$version" ]; then
    record "CHANGELOG.md has the version" FAIL "(no version to look for)"
elif [ ! -f "$log" ]; then
    record "CHANGELOG.md has [$version]" FAIL "($APP/CHANGELOG.md missing)"
elif grep -qE "^## \[${version//./\\.}\] - [0-9]{4}-[0-9]{2}-[0-9]{2}" \
    "$log"; then
    record "CHANGELOG.md has a dated [$version]" PASS
elif grep -qE "^## \[${version//./\\.}\]" "$log"; then
    record "CHANGELOG.md has a dated [$version]" FAIL \
        "(the section has no date: ## [$version] - YYYY-MM-DD)"
else
    record "CHANGELOG.md has a dated [$version]" FAIL \
        "(move [Unreleased] under ## [$version] - YYYY-MM-DD)"
fi

# 5. store listings --------------------------------------------------
step "5. Store listings"
play="$M/fastlane/metadata/android"
if [ ! -f "$SCRIPT_DIR/check-store.mjs" ]; then
    record "store listings" SKIP "(no scripts/check-store.mjs)"
else
    run "store listings (check-store.mjs)" store.log \
        node "$SCRIPT_DIR/check-store.mjs"
fi
if [ ! -d "$play" ]; then
    record "Play release notes" SKIP "(no fastlane/metadata/android)"
else
    missing=""
    for dir in "$play"/*/; do
        if [ ! -s "${dir}changelogs/$and_c.txt" ]; then
            missing="$missing $(basename "$dir")"
        fi
    done
    if [ -z "$missing" ]; then
        record "Play notes changelogs/$and_c.txt in every locale" PASS
    else
        record "Play notes changelogs/$and_c.txt in every locale" FAIL \
            "(missing in:$missing)"
    fi
fi
# Only that the file is there: it is never read here.
key=$(json "$M/eas.json" \
    'submit?.production?.android?.serviceAccountKeyPath')
if [ -z "$key" ]; then
    record "Play service account key" SKIP "(eas.json names none)"
elif [ -f "$M/$key" ]; then
    record "Play service account key ($key)" PASS
else
    record "Play service account key" WARN \
        "($APP/${key#./} is missing: only the first upload goes without)"
fi

# 6. placeholders ----------------------------------------------------
step "6. TODO placeholders the stores would see"
files=("$M/app.json")
for file in "$M/eas.json" "$M/store.config.json" "$play"; do
    if [ -e "$file" ]; then
        files+=("$file")
    fi
done
hits=$(grep -rnE "TODO|00000-0000" "${files[@]}" 2>/dev/null)
if [ -z "$hits" ]; then
    record "no TODO in app.json, eas.json and the listings" PASS
else
    record "no TODO in app.json, eas.json and the listings" FAIL \
        "($(echo "$hits" | wc -l | tr -d ' ') left: docs/releases)"
    echo "$hits" | sed "s|$M/||; s/^/      /" | cut -c1-120
fi

# 7. git tree --------------------------------------------------------
step "7. Git working tree"
if ! git -C "$ROOT" rev-parse --git-dir >/dev/null 2>&1; then
    record "git tree clean" SKIP "(not a git repository)"
else
    dirty=$(git -C "$ROOT" status --porcelain | wc -l | tr -d ' ')
    head=$(git -C "$ROOT" rev-parse --short HEAD 2>/dev/null)
    if [ "$dirty" = "0" ]; then
        record "git tree clean (${head:-no commit yet})" PASS
    else
        record "git tree clean" WARN \
            "($dirty changed or untracked paths)"
    fi
fi

# summary ------------------------------------------------------------
echo ""
echo "================ release preflight summary ================"
for i in "${!NAMES[@]}"; do
    printf "  $(color "${RESULTS[$i]}")%-5s${NC} %s %s\n" \
        "${RESULTS[$i]}" "${NAMES[$i]}" "${NOTES[$i]}"
done
echo "============================================================"
echo "logs: $TMP"
if [ $FAILS -gt 0 ]; then
    echo -e "${RED}$FAILS check(s) failed: not ready to release${NC}"
    exit 1
fi
# This version's own go/no-go when it has one.
next="docs/releases/$version.md"
if [ -z "$version" ] || [ ! -f "$ROOT/$next" ]; then
    next="docs/releases/README.md"
fi
echo -e "${GREEN}No failures. The steps from here: $next${NC}"
