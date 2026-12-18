<div align="center">

# jot

**A fast, minimal markdown editor. Type `jot notes.md` and start writing.**

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="demo-dark.png">
  <img src="demo-light.png" alt="jot editing a markdown file, with three files open in tabs" width="800">
</picture>

[![Release](https://img.shields.io/github/v/release/benshanahan1/jot)](https://github.com/benshanahan1/jot/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/benshanahan1/jot/test.yml?branch=main)](https://github.com/benshanahan1/jot/actions)

[Install with Homebrew](#homebrew-on-macos) | [Download](https://github.com/benshanahan1/jot/releases/latest) | [Report a bug](https://github.com/benshanahan1/jot/issues) | [Request a feature](https://github.com/benshanahan1/jot/issues)

</div>

---

Open a Markdown file, write in place, and save it back to disk. jot works offline on macOS, Windows and Linux.

## Install

### Homebrew on macOS

Install jot and its command-line launcher from the [Homebrew tap](https://github.com/benshanahan1/homebrew-tap). If you installed jot manually, quit it and move the old copy out of Applications first.

```bash
brew install --cask benshanahan1/tap/jot
```

Open jot from Applications or run `jot notes.md` to open or create a file. macOS may block the first launch because the app is unnotarized.

To upgrade, quit jot and run

```bash
brew update
brew upgrade --cask benshanahan1/tap/jot
```

Use `brew uninstall --cask benshanahan1/tap/jot` to remove the app and launcher. If `jot` runs a different command, check `type -a jot` to see which executable comes first on your PATH.

### Direct downloads

[Download the latest release](https://github.com/benshanahan1/jot/releases/latest) for your system.

- **macOS** — Open the disk image (`.dmg`) for your processor and drag jot into Applications. The builds are currently unnotarized.
- **Windows** — Run the `.msi` or `.exe` installer.
- **Linux** — Install the `.deb` or use the AppImage.

On macOS, select a Markdown file in Finder, press `Cmd+I`, choose jot under **Open with** and click **Change All…** to make it the default.

### The macOS command

Homebrew already includes the launcher. For a manual install, run this from a checkout of the repository. The script installs a wrapper in `~/.local/bin` and adds filename completion to your zsh configuration. It warns if another command, such as macOS’s `/usr/bin/jot`, comes first on your PATH.

```bash
./scripts/install-cli.sh
# Open a new terminal
jot notes.md          # Open an existing file or start one at this path
jot *.md              # Open several files in tabs
```

To keep the system command first, choose a different name with `--name jotmd`. Use `--bin-dir DIR` for a different install directory. To remove the wrapper and completion, run `./scripts/install-cli.sh --uninstall` with the same options. The app stays installed.

## Writing in jot

- **Open one or many files.** Use the folder button, your file manager or the terminal. The same path opens in its existing tab. Matching filenames show their parent folders. The plus button starts a new draft.
- **Write formatted text.** Type Markdown for headings, quotes, links, lists, tasks and tables. Type `/` to insert a block. Fenced code blocks have a language picker and syntax highlighting.
- **Edit a diagram in place.** Pick `mermaid` as the code language or open a file containing the example below. Click the diagram to edit its source alongside the preview. Keyboard users can focus the preview and press Enter or Space. Click outside the block or choose **Hide** to return to the diagram.
- **Keep track of changes.** A dot on the tab and an asterisk in the window title indicate unsaved changes. jot prompts before closing a modified tab or quitting. Double-click a tab to rename a file without changing its extension.
- **Choose your view.** The View menu offers light, dark and system themes, two page widths, zoom and three writing fonts. The serif (EB Garamond), mono (Inconsolata) and code (JetBrains Mono) fonts ship with the app.

````markdown
```mermaid
flowchart LR
    Draft --> Review --> Publish
```
````

jot saves plain Markdown. The editor may normalize formatting such as list markers. YAML and TOML front matter stay out of the editor and are preserved on save.

## Keyboard shortcuts

On Windows and Linux, use `Ctrl` for `Cmd` and `Alt` for `Option`.

| Action | Shortcut |
|--------|----------|
| New tab | `Cmd+N` |
| Open | `Cmd+O` |
| Save / Save As | `Cmd+S` / `Cmd+Shift+S` |
| Rename | `Cmd+Shift+R` (or double-click the tab) |
| Close tab / window | `Cmd+W` / `Cmd+Shift+W` |
| Next / previous tab | `Cmd+Shift+]` / `Cmd+Shift+[` (or `Ctrl+Tab` / `Ctrl+Shift+Tab`) |
| Go to tab 1–8 / last tab | `Cmd+1`…`Cmd+8` / `Cmd+9` |
| Theme — system / light / dark | `Cmd+Option+1` / `2` / `3` |
| Font — serif / sans / mono | `Cmd+Option+4` / `5` / `6` |
| Wide layout | `Cmd+\` |
| Zoom in / out / reset | `Cmd+=` / `Cmd+-` / `Cmd+0` |

When a tab has keyboard focus, use Left and Right to cycle through tabs, Home and End to jump, F2 to rename and Delete to close. Press Escape to cancel a rename.

## Development

Install Node.js 24, stable Rust and the [Tauri prerequisites for your OS](https://v2.tauri.app/start/prerequisites/).

```bash
git clone https://github.com/benshanahan1/jot.git
cd jot
npm ci
npm run tauri dev
```

Use `npm run dev` for the browser editor alone. File dialogs, native menus and file operations require Tauri. Run `make check` for the local test suite and `npm run tauri build` for desktop bundles.

See the [development guide](docs/development.md) for commands and manual checks. The [release guide](docs/releasing.md) covers publishing and updating release notes. The [north star](docs/north-star.md) describes the product direction. [AGENTS.md](AGENTS.md) maps the code and its invariants.
