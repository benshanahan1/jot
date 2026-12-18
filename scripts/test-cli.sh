#!/usr/bin/env bash
# Exercise the real installer without touching the user's home or launching jot.
set -euo pipefail
installer="$(cd "$(dirname "$0")" && pwd)/install-cli.sh"
temp="$(mktemp -d)"
trap 'rm -rf "$temp"' EXIT
export HOME="$temp/home with spaces" SHELL=/bin/zsh
export ZDOTDIR="$HOME" JOT_BIN_DIR="$HOME/bin"
export PATH="$JOT_BIN_DIR:/usr/bin:/bin"
mkdir -p "$HOME/Applications/jot.app" "$JOT_BIN_DIR" "$HOME/other"
cd "$HOME"
printf '# my config\n' > .zshrc
cat > bin/open <<'EOF'
#!/bin/sh
printf '%s\n' "$@" > "$HOME/args"
EOF
chmod +x bin/open

"$installer" >/dev/null
"$installer" >/dev/null
"$installer" --name notes >/dev/null
[[ "$(grep -c 'compdef _files jot$' .zshrc)" == 1 ]]
touch 'two words.md' ./-dash.md
jot 'two words.md' -dash.md
[[ "$(head -1 args)" == -a ]]
[[ "$(tail -2 args)" == "$(printf '%s\n' "$PWD/two words.md" "$PWD/-dash.md")" ]]
jot new.md
[[ "$(head -1 args)" == -n ]]
[[ "$(tail -1 args)" == "$PWD/new.md" ]]

echo keep > other/jot
if "$installer" --bin-dir other 2>/dev/null; then exit 1; fi
if "$installer" --name '../jot' 2>/dev/null; then exit 1; fi
[[ -x bin/jot && "$(cat other/jot)" == keep ]]

"$installer" --uninstall >/dev/null
[[ ! -e bin/jot && -x bin/notes ]]
grep -q 'compdef _files notes$' .zshrc
"$installer" --name notes --uninstall >/dev/null
[[ ! -e bin/notes && "$(cat .zshrc)" == '# my config' ]]
echo 'CLI installer checks passed'
