#!/bin/bash
# Invoked only on the staging copy of a stable build by package.sh.
set -euo pipefail
app=${1:?Expected app}
tmp=${2:?Expected staging directory}
[[ "$app" == "$tmp/Axe & Acre.app" && "$MAC_TEAM_ID" =~ ^[A-Z0-9]{10}$ ]]
umask 077
if [[ "${GITHUB_ACTIONS:-}" == true ]]; then
    # Only the signing step receives these secrets. The keychain is disposable.
    [[ "${RUNNER_ENVIRONMENT:-}" == github-hosted ]]
    : "${MAC_CERTIFICATE_P12:?}" "${MAC_CERTIFICATE_PASSWORD:?}" "${MAC_NOTARY_KEY_P8:?}"
    : "${MAC_NOTARY_KEY_ID:?}" "${MAC_NOTARY_ISSUER_ID:?}"
    keychain="$tmp/signing.keychain-db"
    password=$(uuidgen)
    security create-keychain -p "$password" "$keychain"
    trap 'security delete-keychain "$keychain"' EXIT
    security set-keychain-settings -lut 3600 "$keychain"
    security unlock-keychain -p "$password" "$keychain"
    security list-keychains -d user -s "$keychain"
    printf %s "$MAC_CERTIFICATE_P12" | base64 -D > "$tmp/identity.p12"
    security import "$tmp/identity.p12" -k "$keychain" -P "$MAC_CERTIFICATE_PASSWORD" -T /usr/bin/codesign
    security set-key-partition-list -S apple-tool:,apple: -s -k "$password" "$keychain" >/dev/null
    printf %s "$MAC_NOTARY_KEY_P8" | base64 -D > "$tmp/Notary.p8"
    notary=(--key "$tmp/Notary.p8" --key-id "$MAC_NOTARY_KEY_ID" --issuer "$MAC_NOTARY_ISSUER_ID")
else
    notary=(--keychain-profile "${MAC_NOTARY_PROFILE:?Expected a notarytool Keychain profile}")
fi
identity=$(security find-identity -v -p codesigning |
    awk -v team="($MAC_TEAM_ID)" '/"Developer ID Application: / && index($0,team) {print $2}')
[[ "$identity" =~ ^[A-Fa-f0-9]{40}$ ]] ||
    { echo 'Expected one valid Developer ID Application identity for MAC_TEAM_ID.' >&2; exit 1; }

sign=(codesign --force --timestamp --options runtime --sign "$identity")
for item in "$app/Contents/Frameworks/"*.dylib "$app/Contents/PlugIns/"*.bundle; do
    "${sign[@]}" "$item"
done
"${sign[@]}" --entitlements native/release/mono.entitlements "$app"
codesign --verify --deep --strict --all-architectures "$app"
ditto -c -k --sequesterRsrc --keepParent "$app" "$tmp/submission.zip"
xcrun notarytool submit "$tmp/submission.zip" "${notary[@]}" --wait --output-format json > "$tmp/result.json"
if [[ "$(plutil -extract status raw "$tmp/result.json")" != Accepted ]]; then
    echo "Apple rejected submission $(plutil -extract id raw "$tmp/result.json"). Inspect it with notarytool log." >&2
    exit 1
fi
xcrun stapler staple "$app"
