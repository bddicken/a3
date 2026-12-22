#!/bin/bash
# Run from the repository root. Work on a copy so signing never alters a development build.
set -euo pipefail
action=${1:-}
shift
source native/release/version.sh
directory=${2:?Expected an output directory}
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
app="$tmp/Axe & Acre.app"

inspect_player() {
    local contents="$app/Contents" info="$app/Contents/Info.plist" file
    [[ -f "$info" ]] || fail 'Missing Axe & Acre.app'
    [[ "$(plutil -extract CFBundleIdentifier raw "$info")" == com.benjdd.axeandacre ]] || fail 'Unexpected bundle ID'
    [[ "$(plutil -extract CFBundleShortVersionString raw "$info")" == "$version" ]] || fail 'App and tag versions differ'
    [[ "$(plutil -extract LSMinimumSystemVersion raw "$info")" == 12.0 ]] || fail 'Check the macOS requirement in the release notes'
    for file in "$contents/MacOS/Axe _ Acre" "$contents/Frameworks/"*.dylib \
        "$contents/PlugIns/lib_burst_generated.bundle" "$contents/PlugIns/AcreInterface.bundle/Contents/MacOS/AcreInterface"; do
        lipo "$file" -verify_arch arm64
    done
    [[ -x "$contents/MacOS/Axe _ Acre" ]] || fail 'Player is not executable'
    for file in index.html hud.js skin.css; do
        [[ -s "$contents/Resources/Data/StreamingAssets/Interface/$file" ]] || fail "Missing interface file $file"
    done
    [[ -s "$contents/Resources/Data/Managed/Assembly-CSharp.dll" ]] || fail 'Missing game scripts'
    codesign --verify --deep --strict --all-architectures --verbose=1 "$app"
}

verify_archive() {
    local checksum signature
    [[ -s "$directory/$zip" && -s "$directory/$zip.sha256" ]] || fail "Missing $zip or its checksum"
    checksum=$(cd "$directory" && shasum -a 256 "$zip")
    [[ "$(cat "$directory/$zip.sha256")" == "$checksum" ]] || fail "SHA-256 mismatch for $zip"
    ditto -x -k "$directory/$zip" "$tmp"
    inspect_player
    if [[ "$playtest" == false ]]; then
        require_team
        signature=$(codesign -dv --verbose=4 "$app" 2>&1)
        grep -Fxq "TeamIdentifier=$MAC_TEAM_ID" <<< "$signature" || fail 'Unexpected signing team'
        grep -q '^Authority=Developer ID Application: ' <<< "$signature" || fail 'Missing Developer ID Application signature'
        grep -q 'flags=.*runtime' <<< "$signature" || fail 'Hardened runtime missing'
        xcrun stapler validate "$app"
        spctl --assess --type execute --verbose=2 "$app"
    fi
    if [[ "${ACRE_VERIFY_PACKAGED_APP:-0}" == 1 ]]; then
        ACRE_APP="$app" ACRE_VERIFY_SOUND=1 ACRE_VERIFY_LIBRARY=1 ACRE_VERIFY_PLACEMENT=1 native/verify.sh "$directory/survey"
    fi
    echo "Verified $tag for Apple silicon. $checksum"
}

case "$action" in
    pack)
        check_version
        mkdir -p "$directory"
        [[ ! -e "$directory/$zip" && ! -e "$directory/$zip.sha256" ]] || fail "Output already exists in $directory"
        ditto "${3:-native/Build/Axe & Acre.app}" "$app"
        inspect_player
        if [[ "$playtest" == false ]]; then
            require_team
            native/release/sign.sh "$app" "$tmp"
        fi
        ditto -c -k --sequesterRsrc --keepParent "$app" "$directory/$zip"
        (cd "$directory" && shasum -a 256 "$zip" > "$zip.sha256")
        rm -rf "$app"
        verify_archive
        ;;
    verify) verify_archive ;;
    *) fail 'Use package.sh pack|verify TAG DIRECTORY' ;;
esac
