#!/bin/bash
# GitHub renders these notes above the release assets, including on the playtest landing page.
set -euo pipefail
source native/release/version.sh
sha=${2:?Expected ZIP digest}
[[ "$sha" =~ ^[0-9a-f]{64}$ ]] || fail 'Invalid ZIP digest'

echo '## Axe & Acre for Apple silicon'
echo
echo 'Requires a Mac with an Apple M-series chip and macOS 12 or later. No Unity installation is needed.'
echo
if [[ "$playtest" == true ]]; then
    kind=playtest
    cat <<'NOTES'
> [!WARNING]
> This playtest is locally signed. It has no Apple Developer ID signature or Apple notarization. macOS may say it cannot verify the developer or check the app for malicious software.
>
> Only open a copy you trust. If macOS blocks this download, try opening the app once, then follow [Apple’s instructions](https://support.apple.com/en-us/102445) under **System Settings → Privacy & Security → Open Anyway**. Stop if macOS reports malware or a damaged app.

NOTES
else
    kind=notarized
fi
if [[ "${3:-}" == public ]]; then
    echo "**[Download Axe & Acre for Mac (ZIP)](https://github.com/${GH_REPO:-bddicken/a3}/releases/download/$tag/$zip)**"
else
    echo "Download **$zip** from the attached assets."
fi
cat <<'NOTES'

1. Double-click the ZIP in Finder and drag **Axe & Acre** to Applications.
2. Open the game. Try **Battle** at night, mission **VII** for the coast, or **XIV** to follow a dragon.
3. Pinch or scroll with two fingers to zoom. Drag to pan and press **M** for the menu.

Campaign saves stay on the Mac where you play. Browser saves do not transfer.

NOTES
echo "ZIP SHA-256 \`$sha\`"
if [[ "${3:-}" == public ]]; then
    printf '\n<!-- axe-and-acre:macos-%s sha256:%s -->\n' "$kind" "$sha"
fi
