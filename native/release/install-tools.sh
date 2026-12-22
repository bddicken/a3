#!/bin/bash
# Only for disposable, Apple silicon GitHub-hosted runners.
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true && "${RUNNER_ENVIRONMENT:-}" == github-hosted && "$(uname -m)" == arm64 ]] ||
    { echo 'Use the normal Unity and Blender installations for a local build.' >&2; exit 1; }
work=$(mktemp -d "$RUNNER_TEMP/acre-tools.XXXXXX")
trap 'hdiutil detach "$work/mount" -quiet 2>/dev/null || true; rm -rf "$work"' EXIT
read -r version revision < <(awk '/^m_EditorVersionWithRevision:/ {gsub(/[()]/,"",$3); print $2, $3}' native/ProjectSettings/ProjectVersion.txt)
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+f[0-9]+$ && "$revision" =~ ^[a-f0-9]{12}$ ]]
url="https://download.unity3d.com/download_unity/$revision/MacEditorInstallerArm64/Unity-$version.pkg"
df -h "$work"
curl -fsSL --retry 3 -o "$work/Unity.pkg" "$url"
pkgutil --check-signature "$work/Unity.pkg" > "$work/signature.txt"
grep -F 'Developer ID Installer: Unity Technologies SF (9QW8UQUTAA)' "$work/signature.txt"
sudo installer -pkg "$work/Unity.pkg" -target /
rm "$work/Unity.pkg"
unity=/Applications/Unity/Unity.app/Contents/MacOS/Unity
if [[ ! -x "$unity" ]]; then
    unity=$(find /Applications/Unity -path '*/Unity.app/Contents/MacOS/Unity' -type f -print -quit)
fi
[[ -x "$unity" && -d "${unity%/MacOS/Unity}/PlaybackEngines/MacStandaloneSupport" ]]
codesign --verify --strict -R='anchor apple generic and certificate leaf[subject.OU] = "9QW8UQUTAA"' "$unity"
echo "UNITY=$unity" >> "$GITHUB_ENV"

dmg=blender-5.3.1-macos-arm64.dmg
sha=06033f8b57a87dc29cd93ad0046cb9b8aabfdcc7f03414bf31d652670da7288f
curl -fsSL --retry 2 -o "$work/$dmg" "https://download.blender.org/release/Blender5.3/$dmg" ||
    curl -fsSL --retry 3 -o "$work/$dmg" "https://mirrors.ocf.berkeley.edu/blender/release/Blender5.3/$dmg"
echo "$sha  $work/$dmg" | shasum -a 256 -c -
mkdir "$work/mount"
hdiutil attach "$work/$dmg" -readonly -nobrowse -mountpoint "$work/mount"
codesign --verify --strict -R='anchor apple generic and certificate leaf[subject.OU] = "68UA947AUU"' "$work/mount/Blender.app"
ditto "$work/mount/Blender.app" "$RUNNER_TEMP/Blender.app"
echo "BLENDER=$RUNNER_TEMP/Blender.app/Contents/MacOS/Blender" >> "$GITHUB_ENV"
df -h "$work"
