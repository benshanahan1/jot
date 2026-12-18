#!/usr/bin/env bash
# Verify what a user downloads, including the resource seal around the whole app.
set -euo pipefail
if [[ $# != 1 || ! -f "$1" ]]; then
  echo "Expected exactly one jot DMG" >&2
  exit 1
fi

mountpoint=$(mktemp -d)
cleanup() {
  if [[ "${attached:-}" == yes ]]; then
    hdiutil detach "$mountpoint"
  fi
  rmdir "$mountpoint"
}
trap cleanup EXIT
hdiutil attach -readonly -nobrowse -mountpoint "$mountpoint" "$1"
attached=yes

app="$mountpoint/jot.app"
codesign --verify --deep --strict --verbose=2 "$app"
[[ "$(plutil -extract CFBundleIdentifier raw "$app/Contents/Info.plist")" == com.ben.jot ]]
[[ "$(plutil -extract CFBundleShortVersionString raw "$app/Contents/Info.plist")" == "$(node -p 'require("./package.json").version')" ]]
