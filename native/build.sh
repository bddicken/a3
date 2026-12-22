#!/bin/bash
# Bake from the browser game's source and build the Apple Silicon player.
set -euo pipefail
cd "$(dirname "$0")/.."
root="$PWD/native"
version=$(awk '/^m_EditorVersion:/ { print $2 }' native/ProjectSettings/ProjectVersion.txt)
unity="${UNITY:-$HOME/Applications/Unity/Hub/Editor/$version/Unity.app/Contents/MacOS/Unity}"
blender="${BLENDER:-$HOME/Applications/Blender.app/Contents/MacOS/Blender}"
if [[ ! -x "$unity" && -z "${UNITY:-}" ]]; then unity="/Applications/Unity/Hub/Editor/$version/Unity.app/Contents/MacOS/Unity"; fi
if [[ ! -x "$blender" && -z "${BLENDER:-}" ]]; then blender=/Applications/Blender.app/Contents/MacOS/Blender; fi
[[ -x "$unity" ]] || { echo "Set UNITY to the Unity $version executable" >&2; exit 1; }
[[ -d node_modules/rolldown ]] || { echo "Install dependencies with npm ci" >&2; exit 1; }
mkdir -p "$root/Logs"
editor() {
    local name="$1" log="$root/Logs/$1.log"
    "$unity" -batchmode -quit -projectPath "$root" -executeMethod "Acre.Editor.$name" -logFile "$log" || {
        tail -60 "$log" >&2
        exit 1
    }
    # Unity can still produce a player with an unsupported Metal shader.
    if grep -E 'Shader error in .Acre/|^ERROR: Shader Acre/' "$log" >&2; then
        echo "An Acre shader failed to compile" >&2
        exit 1
    fi
}
case "${1:-all}" in
    all|bake)
        [[ -x "$blender" ]] || { echo 'Set BLENDER to the Blender executable' >&2; exit 1; }
        node native/Pipeline/models.mjs
        "$blender" -b --factory-startup --python-exit-code 1 -P native/Pipeline/workshop.py
        node native/Pipeline/surfaces.mjs "${unity%/MacOS/Unity}"
        node native/Pipeline/audio.mjs
        node native/Pipeline/icons.mjs
        ;;
    player|test) ;;
    *) echo 'Usage: native/build.sh [all|bake|player|test]' >&2; exit 1 ;;
esac
native/Mac/compile.sh
node native/Pipeline/interface.mjs
node native/Pipeline/bundle.mjs
[[ "${1:-all}" != bake ]] || exit 0
node --test native/Tests/
editor Check.Run
[[ "${1:-all}" != test ]] || exit 0
editor VillageBuild.Mac
echo "Built $root/Build/Axe & Acre.app"
