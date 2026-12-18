# Publishing jot

A version tag on the merged main commit starts the [Release workflow](../.github/workflows/release.yml). The workflow builds and publicly uploads the installers, then updates the [Homebrew tap](https://github.com/benshanahan1/homebrew-tap). Publish the reviewed release notes separately with the GitHub CLI. For a private test build, use [Test Build](../.github/workflows/test-build.yml).

## Prepare the release PR

Run these commands in the repository root with GitHub CLI access to the repository. Substitute the new version for the example. Keep the variables in the same shell.

```bash
version=0.2.0
tag="v$version"
git fetch origin --tags
previous=$(gh release view --json tagName --jq .tagName)
git log --oneline "$previous"..HEAD
git diff --stat "$previous" HEAD
git tag --list "$tag"
```

The previous tag should be the latest public stable release. The new tag should be unused. Include the entire range since the previous public release, including earlier merges and any uncommitted changes going into this PR.

1. On a feature or release branch, run `npm version "$version" --no-git-tag-version`. Update the jot package version in `src-tauri/Cargo.toml` and only the jot entry in `src-tauri/Cargo.lock`. Tauri inherits that version. Check both npm files and both Cargo files.
2. Write `docs/releases/$tag.md` using [v0.2.0](releases/v0.2.0.md) as an example. Lead with user-visible changes. Cover fixes, upgrade steps, platform choices and contributor changes. Link to the tagged README and the GitHub comparison from the previous tag. Use absolute URLs because GitHub renders the same Markdown on the release page.
3. Run `make check` and `npm run build`. Commit the notes and version files with the changes. Push the branch, open a PR against main, check CI and merge.

## Publish the installers

Fetch main after the merge. Confirm the commit and its changes match the intended release, including any changes that landed while the PR was open.

```bash
git fetch origin main --tags
sha=$(git rev-parse origin/main)
git log --oneline "$previous".."$sha"
git show "$sha:docs/releases/$tag.md"
```

The push below starts public distribution. Tag the verified commit and push only that tag.

```bash
git tag -a "$tag" "$sha" -m "jot $tag"
git push origin "refs/tags/$tag"
gh run list --workflow release.yml --branch "$tag" --limit 1
```

Use `gh run watch RUN_ID --exit-status` with the run ID from the list. The first successful platform can create the release before other builds finish. Wait for all four builds. If one fails, inspect the logs and rerun the failed jobs for transient errors. Fix code through a PR and choose a fresh version if a public build needs replacing. Never move a published tag.

### macOS signing

Tauri uses `bundle.macOS.signingIdentity` set to `-` to ad hoc sign the complete app bundle. The release and test workflows mount each disk image read-only and check the app signature, bundle ID and version before upload. A linker signature on the executable alone leaves the bundle incomplete and macOS can report it as damaged.

For a local check, run `npm run tauri -- build --ci --bundles dmg` and `bash scripts/check-macos-dmg.sh src-tauri/target/release/bundle/dmg/jot_VERSION_ARCH.dmg` with the actual filename. Ad hoc signing verifies integrity. Gatekeeper can still require explicit approval for downloads until a Developer ID and Apple notarization are configured. See [Tauri’s macOS signing guide](https://v2.tauri.app/distribute/sign/macos/).

## Verify or retry Homebrew

The [Homebrew workflow](../.github/workflows/homebrew.yml) runs after all installer jobs pass. It checks that the latest stable release matches the package version, downloads both DMGs, verifies their GitHub SHA-256 digests and renders `Casks/jot.rb` with [the cask generator](../scripts/homebrew-cask.sh). The cask and the standalone installer share [the launcher](../scripts/jot-launcher.sh). Make changes here because the next sync replaces the tap copy.

Check the workflow and [published cask](https://github.com/benshanahan1/homebrew-tap/blob/main/Casks/jot.rb). On a Mac with the tap installed, run `brew update` and `brew info --cask benshanahan1/tap/jot`. Confirm the version and test the app and launcher.

If only the tap failed, correct the failure, then run the following from jot while main still has the latest public version. This leaves all release assets and tags intact. An identical cask produces no new commit.

```bash
gh workflow run homebrew.yml --ref main
gh run list --workflow homebrew.yml --limit 1
```

The jot Actions secret `HOMEBREW_TAP_DEPLOY_KEY` holds a dedicated SSH private key. The corresponding write-enabled deploy key belongs only to `benshanahan1/homebrew-tap`. To rotate, create a fresh pair, register the public key on the tap, replace the secret in jot, verify a sync and revoke the old key. Keep private keys out of Git and logs.

## Publish or correct release notes

Use the reviewed file from an up-to-date checkout of main. For a correction, set `tag` to the existing release, inspect its current body with `gh release view "$tag" --json body`, and incorporate any edits made directly on GitHub into the file. Commit corrections through a PR so the repository stays current. For older releases without a file, start with the existing body.

```bash
gh release edit "$tag" --verify-tag --notes-file "docs/releases/$tag.md"
gh release view "$tag" --json tagName,url,isDraft,isPrerelease,body,assets \
  --jq '{tagName,url,isDraft,isPrerelease,body,assets:[.assets[].name]}'
gh release view --json tagName,url
git rev-parse "$tag^{commit}" origin/main
```

Editing replaces the entire description and leaves the installers and tag intact. Verify the rendered notes and links. Check for two Mac DMGs (Apple silicon and Intel), Windows MSI and EXE, and Linux DEB and AppImage, all bearing the correct version. For a new release, confirm the tag resolves to the verified merge, the release is public and stable, and GitHub lists it as latest. A notes-only correction needs no rebuild or new tag.
