# Releasing Axe & Acre for Mac

Share the [release page](https://github.com/bddicken/a3/releases) with players. Public downloads need neither a GitHub account nor Unity. The ZIP contains the whole app. A playtest has a local signature and a prominent [macOS warning](https://support.apple.com/en-us/102445). Stable releases must pass Developer ID, notarization and Gatekeeper checks.

## Publish a playtest from an activated Mac

Use the [build prerequisites](README.md#building-from-source) and GitHub CLI with write access to the repo. Run from the repository root after pushing the desired commit to `main`. The script builds the committed files in a temporary directory. Local edits, imported assets and old player files are excluded. It reuses the Metal shader compiler cache when available. Set `ACRE_CLEAN_SHADERS=1` to recompile everything.

```sh
native/release.sh v0.1.0-playtest.2 --publish-playtest
```

Use a new playtest number each time. The version before `-playtest.N` must match `bundleVersion` in [Unity Player Settings](ProjectSettings/ProjectSettings.asset). The command runs the build, extracts and verifies the packaged app, and opens a test window for the campaign, controls and audio checks. Let it finish. It saves the ZIP and checksum under `preview/releases/<tag>/`, uploads a draft and starts [Mac release](https://github.com/bddicken/a3/actions/workflows/mac-release.yml) on GitHub. The workflow downloads the assets again and verifies the checksum, Apple silicon binaries, offline interface, signatures, version and source commit before it publishes the prerelease.

- Omit `--publish-playtest` to leave the verified upload in draft. Only collaborators with write access can download drafts. Draft URLs change at publication.
- Use `--local` for a local ZIP with no upload. This mode works with an unpushed commit.
- To publish an existing draft, choose **Run workflow** on `main`, enter its tag and select **publish-playtest**. Choose **verify** to recheck a draft or public download without changing it.
- If upload failed before a draft was created, retry from the saved directory with `native/release/github.sh stage TAG DIRECTORY "$(cat DIRECTORY/source.txt)"`, then run **verify**. A failed verification never promotes an upload. Use a fresh tag for corrected public builds.

## GitHub-hosted builds

The workflow runs on an Apple silicon GitHub-hosted Mac. **check-build** installs the pinned tools, bakes the assets and runs the native Node tests without activating Unity or publishing. **build-draft** also compiles and packages the player. It requires GitHub Actions secrets `UNITY_EMAIL`, `UNITY_PASSWORD` and `UNITY_SERIAL` for a license that supports [command-line activation](https://docs.unity3d.com/6000.3/Documentation/Manual/ManagingYourUnityLicense.html). The workflow returns the license after compilation. Unity Personal users can use the local command above with Unity Hub, leaving credentials off GitHub.

Use **Run workflow** on `main` or push a version tag pointing to a commit on `main`. A playtest tag prepares a draft. A stable tag publishes after verification. If the matching draft is already on GitHub, the workflow reuses it without activating Unity. Only **publish-playtest** can promote a playtest. These workflows never run on pull requests.

## Stable releases with Apple notarization

After enrolling in the Apple Developer Program, add a [Developer ID Application certificate](https://developer.apple.com/help/account/certificates/create-developer-id-certificates/) to the local keychain and [store a notarytool profile](https://developer.apple.com/documentation/security/notarizing-macos-software-before-distribution). Set `MAC_TEAM_ID` locally and as a GitHub Actions **variable**. Set `MAC_NOTARY_PROFILE` locally to the profile name.

```sh
native/release.sh v0.1.0
# Once the draft passes verification, tag the exact commit that produced it.
git tag v0.1.0 "$(cat preview/releases/v0.1.0/source.txt)"
git push origin v0.1.0
```

To sign on a hosted Mac instead, configure these additional **secrets** under Settings → Secrets and variables → Actions. Keep certificate files and keys outside the repository.

| Secret | Value |
| --- | --- |
| `MAC_CERTIFICATE_P12` | Base64 of the Developer ID Application identity exported with its private key as a password-protected .p12 |
| `MAC_CERTIFICATE_PASSWORD` | Export password |
| `MAC_NOTARY_KEY_P8` | Base64 of an App Store Connect team API key for notarization |
| `MAC_NOTARY_KEY_ID`, `MAC_NOTARY_ISSUER_ID` | Corresponding key and issuer IDs |

The signing step uses a temporary keychain. It signs nested code first, signs the app with the hardened runtime and Mono JIT entitlement, submits it to Apple and staples the ticket. The final ZIP is created **after** stapling. GitHub verifies the expected Apple team, ticket and Gatekeeper assessment on the extracted app before publication.
