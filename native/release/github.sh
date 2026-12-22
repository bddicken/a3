#!/bin/bash
# GitHub operations shared by the local build and the release workflow.
set -euo pipefail
action=${1:-}
shift
source native/release/version.sh
export GH_REPO=${GH_REPO:-${GITHUB_REPOSITORY:-bddicken/a3}}
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

check_commit() {
    [[ "$1" =~ ^[a-f0-9]{40}$ ]] || fail 'Expected a full source commit'
    git merge-base --is-ancestor "$1" origin/main || fail 'Expected a build from origin/main'
    if git show-ref --verify --quiet "refs/tags/$tag"; then
        [[ "$(git rev-parse "refs/tags/$tag^{commit}")" == "$1" ]] || fail 'The tag and build use different commits'
    fi
}

get_metadata() {
    gh release view "$tag" --json tagName,targetCommitish,isDraft,isPrerelease,assets,url > "$tmp/release.json"
    jq -e --arg tag "$tag" --argjson test "$playtest" --arg zip "$zip" '
        .tagName == $tag and .isPrerelease == $test and
        (.assets | length == 2 and all(.state == "uploaded" and .size > 0) and
        any(.name == $zip) and any(.name == ($zip + ".sha256")))
    ' "$tmp/release.json" >/dev/null || fail 'Unexpected release type or assets'
    source_commit=$(jq -r .targetCommitish "$tmp/release.json")
    check_commit "$source_commit"
}

case "$action" in
    plan)
        # A signed local draft and a hosted build use the same release checks.
        # A manual verification runs today's workflow against an older tagged build.
        # Compare the tag to that release's recorded source in get_metadata.
        git merge-base --is-ancestor HEAD origin/main || fail 'Run the workflow from main'
        build=false
        if [[ "${2:-}" == build-draft || "${2:-}" == tag ]]; then
            check_version
            if [[ "$playtest" == false ]]; then require_team; fi
            tags=$(gh release list --limit 1000 --json tagName --jq '.[].tagName')
            if ! grep -Fxq "$tag" <<< "$tags"; then
                check_commit "$(git rev-parse HEAD)"
                build=true
            fi
        fi
        echo "build=$build"
        echo "playtest=$playtest"
        ;;
    stage)
        directory=${2:?Expected asset directory}
        commit=${3:?Expected build commit}
        check_commit "$commit"
        sha=$(awk '{print $1}' "$directory/$zip.sha256")
        native/release/notes.sh "$tag" "$sha" > "$tmp/notes.md"
        gh release create "$tag" "$directory/$zip" "$directory/$zip.sha256" \
            --draft --prerelease="$playtest" --target "$commit" \
            --title "Axe & Acre for Mac · $tag" --notes-file "$tmp/notes.md"
        ;;
    verify|publish-playtest|publish-stable)
        get_metadata
        if [[ "$action" == publish-playtest && "$playtest" != true ]]; then fail 'Expected a playtest tag'; fi
        if [[ "$action" == publish-stable && "$playtest" != false ]]; then fail 'Expected a stable tag'; fi
        if [[ "$action" == publish-stable ]]; then
            [[ "$(git rev-parse "refs/tags/$tag^{commit}")" == "$source_commit" ]] || fail 'Push the matching stable tag first'
        fi
        gh release download "$tag" --pattern "$zip" --pattern "$zip.sha256" --dir "$tmp"
        native/release/package.sh verify "$tag" "$tmp"
        sha=$(awk '{print $1}' "$tmp/$zip.sha256")
        # Re-read the metadata immediately before promotion. Never replace a published asset.
        original=$source_commit
        get_metadata
        [[ "$source_commit" == "$original" ]] || fail 'Release source changed during verification'
        for file in "$zip" "$zip.sha256"; do
            digest=$(shasum -a 256 "$tmp/$file" | awk '{print "sha256:" $1}')
            jq -e --arg name "$file" --arg hash "$digest" 'any(.assets[]; .name==$name and .digest==$hash)' \
                "$tmp/release.json" >/dev/null || fail "GitHub digest mismatch for $file"
        done
        if [[ "$action" != verify ]]; then
            jq -e .isDraft "$tmp/release.json" >/dev/null || fail 'Already published'
            latest=true
            if [[ "$playtest" == true ]]; then latest=false; fi
            native/release/notes.sh "$tag" "$sha" public > "$tmp/notes.md"
            gh release edit "$tag" --target "$source_commit" --draft=false --prerelease="$playtest" \
                --latest="$latest" --notes-file "$tmp/notes.md"
        else
            jq -r .url "$tmp/release.json"
        fi
        ;;
    *) fail 'Use github.sh plan|stage|verify|publish-playtest|publish-stable TAG' ;;
esac
