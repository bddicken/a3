#!/bin/bash
# Pass a new directory to retain shots from previous runs. Survey mode never touches saves.
set -euo pipefail
cd "$(dirname "$0")/.."
out="${1:-$PWD/preview/native}"
mkdir -p "$out"
out=$(cd "$out" && pwd)
app="${ACRE_APP:-native/Build/Axe & Acre.app}/Contents/MacOS/Axe _ Acre"
set -- -acreShots "$out"
if [[ "${ACRE_VERIFY_SOUND:-0}" == 1 ]]; then set -- "$@" -acreVerifySound; fi
if [[ "${ACRE_VERIFY_LIBRARY:-0}" == 1 ]]; then set -- "$@" -acreLibrary; fi
if [[ "${ACRE_TIMINGS:-0}" == 1 ]]; then set -- "$@" -acreTimings; fi
"$app" -screen-fullscreen 0 -screen-width "${WIDTH:-1440}" -screen-height "${HEIGHT:-900}" -logFile "$out/player.log" "$@"
if grep -E 'Exception:|Shader error|Failed to load|^Error:|Acre interface error|Acre verification' "$out/player.log"; then exit 1; fi
for name in town battle siege level{1..16}; do grep -q "Acre ready • $name •" "$out/player.log" || exit 1; done
for image in overview market figure keep lake night army knight ship campaign hearth plan blackkeep siege gate menu recruit clash; do test -s "$out/$image.png"; done
grep -E 'Acre (overview|performance|battle|sea)' "$out/player.log"
if [[ "${ACRE_VERIFY_SOUND:-0}" == 1 ]]; then grep -q 'Acre mixed sound verified' "$out/player.log"; fi
if [[ "${ACRE_VERIFY_LIBRARY:-0}" == 1 ]]; then grep -q 'Acre library passed' "$out/player.log"; fi
grep -q 'Acre pointers ready' "$out/player.log"
grep -q 'Acre gesture routing passed' "$out/player.log"
grep -q 'Acre controls passed' "$out/player.log"
grep -q 'Acre fleet passed' "$out/player.log"
for image in orders progress settings gallery oak courser logging basket castle green vesper moon studio rival smith shell chick wyrm ruby stores market-orders campaign army overview hearth recruit nest brood flight dive march challenge yard-plan shipyard helm flagship aboard laden cog galleon; do test -s "$out/$image.png.ui.png"; done
clang -framework Cocoa -fobjc-arc native/Mac/Compose.m -o native/Logs/Compose
native/Logs/Compose "$out"/*.png.ui.png
if [[ "${ACRE_VERIFY_PLACEMENT:-0}" == 1 ]]; then
    plots=$(mktemp -d "$out/placement.XXXXXX")
    "$app" -screen-fullscreen 0 -screen-width 1440 -screen-height 900 \
        -logFile "$plots/player.log" -acreShots "$plots" -acreCheck 200
    grep 'Acre placement passed' "$plots/player.log"
    for shot in road-day road-night road-far road-remove road-blocked footprint footprint-night footprint-blocked footprint-near; do
        test -s "$plots/$shot.png"
    done
    native/Logs/Compose "$plots"/*.png.ui.png
fi
# Use a fresh frame directory and a fixed pixel scale for every run.
check_motion() {
    local frames script
    frames=$(mktemp -d "$out/$1.XXXXXX")
    script="$PWD/native/Tests/$1.json"
    "$app" -screen-fullscreen 0 -screen-width 1440 -screen-height 900 \
        -logFile "$frames/player.log" -acreShots "$frames" -acreFilm "$script"
    if grep -E 'Exception:|Shader error|Failed to load|^Error:' "$frames/player.log"; then exit 1; fi
    clang -O2 -framework Cocoa -fobjc-arc "native/Tests/$2.m" -o "native/Logs/$2"
    "native/Logs/$2" "$frames" "$script"
}
if [[ "${ACRE_VERIFY_WIND:-0}" == 1 ]]; then check_motion meadow Meadow; fi
if [[ "${ACRE_VERIFY_SURF:-0}" == 1 ]]; then
    check_motion surf Surf
    if [[ "${ACRE_TIMINGS:-0}" == 1 ]]; then
        # No PNG writes during the measurement. Keep matching stills just
        # before and after each camera movement for visual comparisons.
        route=$(mktemp -d "$out/coast.XXXXXX")
        "$app" -screen-fullscreen 0 -screen-width 1440 -screen-height 900 \
            -logFile "$route/player.log" -acreShots "$route" -acreFilm "$PWD/native/Tests/coast.json" -acreTimings
        if grep -E 'Exception:|Shader error|Failed to load|^Error:' "$route/player.log"; then exit 1; fi
        for angle in market headland wharf strand breakers strait channel; do
            test -s "$route/${angle}0000.png" && test -s "$route/${angle}0133.png" || exit 1
        done
        [[ $(grep -c '^Acre timing ms mean' "$route/player.log") == 7 ]]
        grep -E '^Acre (take|timing ms)' "$route/player.log"
    fi
fi
