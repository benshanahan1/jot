#!/usr/bin/env bash
# Render a self-contained tap cask from a public release's two DMGs.
set -euo pipefail
version="${1:?usage: bash scripts/homebrew-cask.sh VERSION DMG_DIRECTORY}"
dir="${2:?missing DMG directory}"
if [[ ! "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  echo "Expected a stable version, got $version" >&2
  exit 1
fi

digest() {
  local dmg="$dir/jot_${version}_$1.dmg"
  [[ -s "$dmg" ]] || { echo "Missing or empty $dmg" >&2; return 1; }
  shasum -a 256 < "$dmg" | cut -d ' ' -f 1
}

arm=$(digest aarch64)
intel=$(digest x64)
launcher=$(sed 's/^/    /;s/ *$//' "$(dirname "$0")/jot-launcher.sh")
cat <<EOF
cask "jot" do
  arch arm: "aarch64", intel: "x64"

  version "$version"
  sha256 arm:   "$arm",
         intel: "$intel"

  url "https://github.com/benshanahan1/jot/releases/download/v#{version}/jot_#{version}_#{arch}.dmg"
  name "jot"
  desc "Lightweight Markdown editor with inline Mermaid diagrams"
  homepage "https://github.com/benshanahan1/jot"

  app "jot.app"
  command_wrapper "jot", content: <<~SH
    #!/bin/bash
    app="#{appdir}/jot.app"
$launcher
  SH

  caveats <<~EOS
    This build is not notarized by Apple. macOS may block the first launch.
    Run 'type -a jot' if another command takes precedence over Homebrew's jot.
  EOS
end
EOF
