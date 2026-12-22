#!/bin/bash
# Shared by packaging and GitHub Releases. Derive every asset name from the tag.
set -euo pipefail

fail() { echo "Mac release: $*" >&2; exit 1; }
tag=${1:-}
[[ "$tag" =~ ^v([0-9]+\.[0-9]+\.[0-9]+)(-playtest\.[1-9][0-9]*)?$ ]] ||
    fail "Use vX.Y.Z or vX.Y.Z-playtest.N"
version=${BASH_REMATCH[1]}
playtest=false
zip=Axe-and-Acre-macOS.zip
if [[ "$tag" == *-playtest.* ]]; then
    playtest=true
    zip=Axe-and-Acre-macOS-playtest.zip
fi
# shellcheck disable=SC2034 # These values are used by the scripts sourcing this file.
readonly tag version playtest zip

require_team() {
    [[ "${MAC_TEAM_ID:-}" =~ ^[A-Z0-9]{10}$ ]] || fail 'Set MAC_TEAM_ID to your 10-character Apple team ID.'
}

check_version() {
    local current
    current=$(awk '/^  bundleVersion:/ {print $2}' native/ProjectSettings/ProjectSettings.asset)
    [[ "$current" == "$version" ]] || fail "Expected bundleVersion $version in Unity Player Settings, found $current."
}
