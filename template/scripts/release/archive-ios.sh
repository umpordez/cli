#!/usr/bin/env bash

set -euo pipefail

usage() {
    cat <<'HELP'

archive-ios: what Product → Archive does in Xcode, from the terminal.
It builds the App Store archive and opens it in the Organizer, where
you click Distribute App. With --upload it also sends the build to
App Store Connect. It never submits a version for review: that is
`umpordez release mobile`.

Usage (from anywhere):
  ./scripts/release/archive-ios.sh              # archive, open the Organizer
  ./scripts/release/archive-ios.sh --upload     # archive, then upload
  ./scripts/release/archive-ios.sh --path "App 1.0.0 (3).xcarchive"
                                                # no build: open that archive
  ./scripts/release/archive-ios.sh --path "App 1.0.0 (3).xcarchive" --upload
                                                # no build: upload that archive
  ./scripts/release/archive-ios.sh --no-pods    # skip pod install

Before the build it checks that the version and the build number of
app.json are the ones in ios/. After it, that they are the ones in
the archive.

The archive goes to ~/Library/Developer/Xcode/Archives/<date>/, the
folder the Organizer lists. The full log stays in a file, and its
path is on the screen.

App Store Connect never takes a build number twice. To replace a
build you already sent:
  ./scripts/app/bump-version.sh <version> <build + 1>

Pre-requisites:
  - macOS with Xcode, and CocoaPods
  - ios/ in {{MOBILE_DIR}}/ (./scripts/app/prebuild.sh)
  - your Apple account in Xcode → Settings → Accounts, and the team
    chosen in Signing & Capabilities, with automatic signing
HELP
}

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
APP_DIR="$(cd "$SCRIPT_DIR/../../${UMPORDEZ_APP:-{{MOBILE_DIR}}}" && pwd)"
IOS_DIR="$APP_DIR/ios"

UPLOAD=0
PODS=1
ARCHIVE=""

while [[ $# -gt 0 ]]; do
    case "$1" in
        --upload)
            UPLOAD=1
            shift
            ;;
        --no-pods)
            PODS=0
            shift
            ;;
        --path)
            shift
            if [[ -z "${1:-}" || "$1" == --* ]]; then
                echo "ERROR: --path needs an .xcarchive path" >&2
                exit 1
            fi
            ARCHIVE="$1"
            shift
            ;;
        -h|--help)
            usage
            exit 0
            ;;
        *)
            echo "Unknown argument: $1" >&2
            echo "Try: $0 --help" >&2
            exit 1
            ;;
    esac
done

fail() {
    echo "ERROR: $1" >&2
    shift
    if [[ $# -gt 0 ]]; then
        printf '       %s\n' "$@" >&2
    fi
    exit 1
}

app_field() {
    node -p "require('$APP_DIR/app.json').expo.$1 ?? ''"
}

plist_value() {
    plutil -extract "$2" raw -o - "$1" 2>/dev/null || true
}

require_xcode() {
    if [[ "$(uname)" != "Darwin" ]]; then
        fail "an iOS archive needs macOS with Xcode."
    fi
    if ! xcodebuild -version >/dev/null 2>&1; then
        fail "xcodebuild does not run. Install Xcode, open it once, then:" \
            "sudo xcode-select -s /Applications/Xcode.app"
    fi
}

find_workspace() {
    local found=()
    local dir
    for dir in "$IOS_DIR"/*.xcworkspace; do
        if [[ -d "$dir" ]]; then
            found+=("$dir")
        fi
    done
    if [[ ${#found[@]} -eq 0 ]]; then
        fail "no .xcworkspace in $IOS_DIR" \
            "Create the native project first: ./scripts/app/prebuild.sh"
    fi
    if [[ ${#found[@]} -gt 1 ]]; then
        fail "more than one .xcworkspace in $IOS_DIR:" "${found[@]}"
    fi
    WORKSPACE="${found[0]}"
}

find_scheme() {
    local app_name found=() file name
    app_name="$(basename "$WORKSPACE" .xcworkspace)"
    for file in "$IOS_DIR"/*.xcodeproj/xcshareddata/xcschemes/*.xcscheme; do
        if [[ -f "$file" ]] \
            && grep -q 'BuildableName = "[^"]*\.app"' "$file"; then
            name="$(basename "$file" .xcscheme)"
            if [[ "$name" == "$app_name" ]]; then
                SCHEME="$name"
                return
            fi
            found+=("$name")
        fi
    done
    if [[ ${#found[@]} -eq 0 ]]; then
        fail "no shared scheme of the app in $IOS_DIR" \
            "Xcode → Product → Scheme → Manage Schemes: tick Shared."
    fi
    if [[ ${#found[@]} -gt 1 ]]; then
        fail "more than one scheme builds an app, none called $app_name:" \
            "${found[@]}"
    fi
    SCHEME="${found[0]}"
}

plist_text() {
    grep -A1 "<key>$2</key>" "$1" \
        | sed -nE 's/.*<string>(.*)<\/string>.*/\1/p' || true
}

native_differences() {
    local file key wanted found
    while IFS='|' read -r file key wanted; do
        while IFS= read -r found; do
            if [[ "$found" != "$wanted" ]]; then
                echo "${file#"$APP_DIR"/}: $key is $found"
            fi
        done < <(sed -nE "s/.*$key = \"?([^\";]+)\"?;.*/\1/p" "$file" \
            | sort -u)
    done < <(
        for file in "$IOS_DIR"/*.xcodeproj/project.pbxproj; do
            echo "$file|MARKETING_VERSION|$VERSION"
            echo "$file|CURRENT_PROJECT_VERSION|$BUILD"
        done
    )
    while IFS='|' read -r file key wanted; do
        found="$(plist_text "$file" "$key")"
        if [[ -n "$found" && "$found" != "\$("* \
            && "$found" != "$wanted" ]]; then
            echo "${file#"$APP_DIR"/}: $key is $found"
        fi
    done < <(
        find "$IOS_DIR" -name Info.plist -not -path '*/Pods/*' \
            -not -path '*/build/*' | while IFS= read -r file; do
            echo "$file|CFBundleShortVersionString|$VERSION"
            echo "$file|CFBundleVersion|$BUILD"
        done
    )
}

check_versions() {
    local differences
    if [[ -z "$VERSION" || -z "$BUILD" ]]; then
        fail "app.json has no expo.version or expo.ios.buildNumber"
    fi
    differences="$(native_differences)"
    if [[ -n "$differences" ]]; then
        echo "ERROR: app.json is $VERSION (build $BUILD), ios/ is not:" >&2
        sed 's/^/       /' <<<"$differences" >&2
        echo "       Put them in step:" >&2
        echo "       ./scripts/app/bump-version.sh $VERSION" \
            "$(app_field android?.versionCode) $BUILD" >&2
        exit 1
    fi
}

node_of_xcode() {
    bash -c '
        cd "$1"
        for file in .xcode.env .xcode.env.local; do
            if [ -f "$file" ]; then
                . "./$file" >/dev/null
            fi
        done
        echo "${NODE_BINARY:-node}"
    ' bash "$IOS_DIR"
}

check_node() {
    local node_binary
    node_binary="$(node_of_xcode)"
    if ! command -v "$node_binary" >/dev/null; then
        fail "Xcode would look for Node at $node_binary, not there." \
            "Fix NODE_BINARY in ios/.xcode.env.local, or delete the file" \
            "and let ios/.xcode.env find it. Yours: $(command -v node)"
    fi
}

install_pods() {
    if [[ ! -f "$IOS_DIR/Podfile" ]]; then
        return
    fi
    if [[ $PODS -eq 0 ]]; then
        if [[ ! -d "$IOS_DIR/Pods" ]]; then
            fail "no ios/Pods yet: run it without --no-pods"
        fi
        return
    fi
    if ! command -v pod >/dev/null; then
        fail "CocoaPods not found: brew install cocoapods"
    fi
    echo "==> pod install..."
    if ! (cd "$IOS_DIR" && LANG="${LANG:-en_US.UTF-8}" pod install) \
        >"$LOGS/pods.log" 2>&1; then
        tail -20 "$LOGS/pods.log" >&2
        fail "pod install failed. Full log:" "$LOGS/pods.log"
    fi
}

progress() {
    awk '
        match($0, /\(in target .* from project /) {
            target = substr($0, RSTART + 12, RLENGTH - 27)
            if (!(target in seen)) {
                seen[target] = 1
                print "    " target
                fflush()
            }
        }
        /^\*\* / || /^(Upload|Progress)/ { print "    " $0; fflush() }
    '
}

ERROR_LINES='^[[:space:]]*[A-Za-z]*[Ee]rror: |: (fatal )?error: '
ERROR_LINES="$ERROR_LINES|^(ld: |Undefined symbol)"
FALSE_ALARM='command failed with exit code 0 but produced no further output'

show_errors() {
    local errors
    errors="$(grep -E "$ERROR_LINES" "$1" \
        | grep -v 'warning: ' | awk '!seen[$0]++' | head -20 || true)"
    if [[ -z "$errors" ]]; then
        errors="$(tail -20 "$1")"
    fi
    echo "" >&2
    sed 's/^/  /' <<<"$errors" >&2
    echo "" >&2
}

run_archive() {
    NSUnbufferedIO=YES xcodebuild archive \
        -workspace "$WORKSPACE" -scheme "$SCHEME" \
        -configuration Release -destination 'generic/platform=iOS' \
        -archivePath "$ARCHIVE" -allowProvisioningUpdates \
        2>&1 | tee "$1" | progress
}

is_false_alarm() {
    local errors
    errors="$(grep -E "$ERROR_LINES" "$1" | grep -v 'warning: ' || true)"
    [[ -n "$errors" ]] && ! grep -qvF "$FALSE_ALARM" <<<"$errors"
}

build_archive() {
    local log="$LOGS/archive.log" folder
    folder="$HOME/Library/Developer/Xcode/Archives/$(date +%Y-%m-%d)"
    ARCHIVE="$folder/$SCHEME $VERSION ($BUILD) $(date +%H.%M.%S).xcarchive"
    mkdir -p "$folder"

    echo "==> Archiving $SCHEME $VERSION (build $BUILD)..."
    echo "    log: $log"
    SECONDS=0
    if ! run_archive "$log"; then
        if is_false_alarm "$log"; then
            echo "==> The only error is of a step that ended well" \
                "(exit code 0). Archiving once more..."
            log="$LOGS/archive-2.log"
            echo "    log: $log"
            rm -rf "$ARCHIVE"
            if run_archive "$log"; then
                echo "==> Archived in $((SECONDS / 60))m$((SECONDS % 60))s."
                return
            fi
        fi
        show_errors "$log"
        fail "the archive failed. Nothing was sent. Full log:" "$log"
    fi
    echo "==> Archived in $((SECONDS / 60))m$((SECONDS % 60))s."
}

read_archive() {
    local info="$ARCHIVE/Info.plist"
    if [[ ! -f "$info" ]]; then
        fail "not an .xcarchive: $ARCHIVE"
    fi
    ARCHIVE_ID="$(plist_value "$info" \
        ApplicationProperties.CFBundleIdentifier)"
    ARCHIVE_VERSION="$(plist_value "$info" \
        ApplicationProperties.CFBundleShortVersionString)"
    ARCHIVE_BUILD="$(plist_value "$info" \
        ApplicationProperties.CFBundleVersion)"
    if [[ -z "$ARCHIVE_ID" ]]; then
        fail "the archive has no app in it, so the App Store refuses it:" \
            "$ARCHIVE"
    fi
}

check_scenes() {
    local plist sdk
    plist="$(find "$ARCHIVE/Products/Applications" -maxdepth 2 \
        -name Info.plist 2>/dev/null | head -1 || true)"
    if [[ -z "$plist" ]]; then
        return
    fi
    sdk="$(plist_value "$plist" DTSDKName)"
    sdk="${sdk#iphoneos}"
    sdk="${sdk%%.*}"
    if [[ "$sdk" =~ ^[0-9]+$ ]] && (( sdk >= 27 )) \
        && ! grep -aq UIApplicationSceneManifest "$plist"; then
        fail "this app closes as soon as it opens on iOS 27." \
            "Built with the iOS $sdk SDK, it needs the scene life cycle:" \
            "UIApplicationSceneManifest in Info.plist and a SceneDelegate" \
            "that creates the window. Expo has it from SDK 58." \
            "Nothing was sent. The archive: $ARCHIVE"
    fi
}

check_bundle_id() {
    local wanted
    wanted="$(app_field ios?.bundleIdentifier)"
    if [[ "$ARCHIVE_ID" != "$wanted" ]]; then
        fail "that archive is of $ARCHIVE_ID, this app is $wanted"
    fi
}

check_archived_version() {
    local plist version build
    if [[ "$ARCHIVE_VERSION" != "$VERSION" \
        || "$ARCHIVE_BUILD" != "$BUILD" ]]; then
        fail "expected $VERSION (build $BUILD), the archive has \
$ARCHIVE_VERSION (build $ARCHIVE_BUILD)" "$ARCHIVE"
    fi
    for plist in "$ARCHIVE"/Products/Applications/*.app/PlugIns/*/Info.plist
    do
        if [[ ! -f "$plist" ]]; then
            continue
        fi
        version="$(plist_value "$plist" CFBundleShortVersionString)"
        build="$(plist_value "$plist" CFBundleVersion)"
        if [[ "$version" != "$VERSION" || "$build" != "$BUILD" ]]; then
            fail "$(basename "$(dirname "$plist")") is $version \
(build $build), the app is $VERSION (build $BUILD)" "$ARCHIVE"
        fi
    done
}

write_export_options() {
    cat >"$1" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0">
<dict>
    <key>method</key>
    <string>app-store-connect</string>
    <key>destination</key>
    <string>upload</string>
    <key>signingStyle</key>
    <string>automatic</string>
    <key>manageAppVersionAndBuildNumber</key>
    <false/>
    <key>uploadSymbols</key>
    <true/>
</dict>
</plist>
PLIST
}

upload_log_has() {
    local details
    if grep -qiE "$1" "$LOGS/upload.log"; then
        return 0
    fi
    details="$(sed -nE 's/.*"(.*\.xcdistributionlogs)".*/\1/p' \
        "$LOGS/upload.log" | tail -1)"
    [[ -d "$details" ]] && grep -rqiE "$1" "$details"
}

explain_upload() {
    local used='higher than the previously uploaded|already been used'
    used="$used|ATTRIBUTE\.INVALID\.DUPLICATE|Redundant Binary Upload"
    local closed='closed for new build submissions'
    closed="$closed|than that of the previously approved version"
    local account='No Accounts|Failed to Use Accounts'

    if upload_log_has "$closed"; then
        echo "  Version $ARCHIVE_VERSION is closed on the App Store." >&2
        echo "  Bump the version, then archive again:" >&2
        echo "    ./scripts/app/bump-version.sh patch" >&2
    elif upload_log_has "$used"; then
        echo "  App Store Connect already has build $ARCHIVE_BUILD of" \
            "$ARCHIVE_VERSION." >&2
        echo "  Bump the build, then archive again:" >&2
        echo "    ./scripts/app/bump-version.sh $ARCHIVE_VERSION" \
            "$(next_build)" >&2
    else
        if upload_log_has "$account"; then
            echo "  Sign in first: Xcode → Settings → Accounts." >&2
        fi
        echo "  The archive is fine. To try only the upload again:" >&2
        echo "    ./scripts/release/archive-ios.sh --upload" \
            "--path \"$ARCHIVE\"" >&2
    fi
}

next_build() {
    if [[ "$ARCHIVE_BUILD" =~ ^[0-9]+$ ]]; then
        echo "$((10#$ARCHIVE_BUILD + 1))"
    else
        echo "<build + 1>"
    fi
}

upload_archive() {
    local log="$LOGS/upload.log"
    write_export_options "$LOGS/ExportOptions.plist"

    echo "==> Uploading to App Store Connect..."
    echo "    log: $log"
    if ! NSUnbufferedIO=YES xcodebuild -exportArchive \
        -archivePath "$ARCHIVE" -exportPath "$LOGS/export" \
        -exportOptionsPlist "$LOGS/ExportOptions.plist" \
        -allowProvisioningUpdates 2>&1 | tee "$log" | progress; then
        show_errors "$log"
        explain_upload
        fail "the upload failed. Full log:" "$log"
    fi
}

require_xcode

if [[ -n "$ARCHIVE" ]]; then
    if [[ ! -d "$ARCHIVE" ]]; then
        fail "$ARCHIVE not found (looked from $PWD)"
    fi
    ARCHIVE="$(cd "$ARCHIVE" && pwd)"
    read_archive
    check_bundle_id
    check_scenes
else
    VERSION="$(app_field version)"
    BUILD="$(app_field ios?.buildNumber)"
    find_workspace
    find_scheme
    check_versions
    check_node
fi

TEMP_DIR="${TMPDIR:-/tmp}"
LOGS="$(mktemp -d "${TEMP_DIR%/}/archive-ios.XXXXXX")"

if [[ -z "$ARCHIVE" ]]; then
    "$SCRIPT_DIR/../app/clean-appledouble.sh" "$APP_DIR"
    install_pods
    build_archive
    read_archive
    check_archived_version
    check_scenes
fi

echo "==> $ARCHIVE_ID $ARCHIVE_VERSION (build $ARCHIVE_BUILD)," \
    "$(du -sh "$ARCHIVE" | cut -f1 | tr -d ' ')"
echo "    $ARCHIVE"

if [[ $UPLOAD -eq 1 ]]; then
    upload_archive
    cat <<NEXT

Uploaded. Next, in App Store Connect:
  1. wait for the e-mail that says the build was processed
  2. attach build $ARCHIVE_BUILD to version $ARCHIVE_VERSION
  3. send the version for review
Or umpordez release mobile: it does the three, and Google Play too.
NEXT
else
    open "$ARCHIVE"
    cat <<NEXT

Open in the Organizer. Next:
  1. Distribute App → App Store Connect
     (or: ./scripts/release/archive-ios.sh --upload --path "$ARCHIVE")
  2. App Store Connect, once the build is processed:
     attach build $ARCHIVE_BUILD to version $ARCHIVE_VERSION
  3. send the version for review
NEXT
fi
