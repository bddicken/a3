#!/bin/bash
# Build on an activated Mac. GitHub verifies the uploaded bytes before publication.
set -euo pipefail
cd "$(dirname "$0")/.."
source native/release/version.sh
mode=${2:---draft}
case "$mode" in
    --local|--draft) operation=verify ;;
    --publish-playtest)
        [[ "$playtest" == true ]] || fail 'Use a playtest tag to publish without notarization'
        operation=publish-playtest ;;
    *) fail 'Usage: native/release.sh TAG [--local|--draft|--publish-playtest]' ;;
esac
if [[ "$playtest" == false ]]; then
    require_team
    [[ -n "${MAC_NOTARY_PROFILE:-}" ]] || fail 'Set MAC_NOTARY_PROFILE for local notarization.'
fi
commit=$(git rev-parse HEAD)
output="$PWD/preview/releases/$tag"
[[ ! -e "$output" ]] || fail "This build already exists in $output"
if [[ "$mode" != --local ]]; then
    export GH_REPO=${GH_REPO:-bddicken/a3}
    git fetch origin main
    git merge-base --is-ancestor "$commit" origin/main || fail 'Push your build commit to main first.'
    tags=$(gh release list --limit 1000 --json tagName --jq '.[].tagName')
    if grep -Fxq "$tag" <<< "$tags"; then fail "$tag already exists on GitHub"; fi
fi
echo "Building $tag from $commit. Local uncommitted edits are excluded."
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
git archive "$commit" | tar -x -C "$work"
# These shader compiler results are keyed by their inputs. Keep the expensive
# Metal compilation cache separate from imported assets and the player build.
if [[ -d native/Library/ShaderCache && "${ACRE_CLEAN_SHADERS:-0}" != 1 ]]; then
    ditto native/Library/ShaderCache "$work/native/Library/ShaderCache"
    # Unity looks up compiled variants by the shader GUID before checking
    # the source hash. Preserve that identity, then regenerate all sources.
    baked=native/Assets/Resources/Baked
    mkdir -p "$work/$baked"
    for meta in "$baked"/*.shader.meta "$baked"/*.hlsl.meta; do
        if [[ -f "$meta" ]]; then cp "$meta" "$work/$meta"; fi
    done
fi
(
    cd "$work"
    check_version
    npm ci
    native/build.sh
    ACRE_VERIFY_PACKAGED_APP=1 native/release/package.sh pack "$tag" "$work/release"
)
echo "$commit" > "$work/release/source.txt"
mkdir -p "$(dirname "$output")"
mv "$work/release" "$output"
echo "Saved $output/$zip"
if [[ "$mode" != --local ]]; then
    native/release/github.sh stage "$tag" "$output" "$commit"
    gh workflow run mac-release.yml --ref main -f tag="$tag" -f operation="$operation"
    echo "Follow verification at https://github.com/$GH_REPO/actions/workflows/mac-release.yml"
fi
