# Developing jot

jot is a single-window Tauri 2 app. React renders the tabs and preferences, Milkdown edits Markdown, CodeMirror handles code blocks, and Rust connects the webview to the desktop. See [AGENTS.md](../AGENTS.md) for the source map and file safety rules.

## Setup

Use Node.js 24 with npm, stable Rust with rustfmt and Clippy, and the [Tauri platform prerequisites](https://v2.tauri.app/start/prerequisites/). Run commands from the repository root. Run `npm ci` on a fresh checkout and after changes to `package-lock.json`. Commit the npm and Cargo lockfiles with dependency changes.

| Task | Command |
| --- | --- |
| Desktop with hot reload | `npm run tauri dev` or `make dev` |
| Browser editor only | `npm run dev` |
| TypeScript checks | `npm run lint` |
| Frontend tests | `npm test` |
| One test file | `npm test -- src/components/Editor.test.tsx` |
| CLI installer tests in Bash | `npm run test:cli` |
| Rust tests | `cargo test --locked --manifest-path src-tauri/Cargo.toml` |
| Format check | `cargo fmt --manifest-path src-tauri/Cargo.toml --check` |
| Rust lint | `cargo clippy --locked --all-targets --manifest-path src-tauri/Cargo.toml -- -D warnings` |
| All checks above | `make check` with Make and Bash |
| Frontend production build | `npm run build` |
| Native bundles for this platform | `npm run tauri build` or `make build` |
| macOS app without disk image | `npm run tauri -- build --bundles app` |

Tauri starts Vite itself. Stop a standalone Vite server before launching the desktop dev app. The port is fixed at 1420. Quit any running copy of jot after saving your changes if a second launch keeps activating the old window.

The production web assets live in `dist/`. Native bundles go to `src-tauri/target/release/bundle/`, with a target triple before `release/` for cross-builds. The CLI installer prefers an installed app over a local build. Use the built app directly for a local smoke test. `make install-cli` and `make uninstall-cli` modify the real shell environment. The installer test uses a temporary home and a fake `open` command.

## Manual checks for editor and desktop changes

Use disposable Markdown files. Browser tests can check layout and editing. Run the desktop app to exercise real file permissions, native menus and close prompts.

1. Open two files named `notes.md` from different folders, one with YAML front matter. Open one again from the terminal. Check tab identity, parent labels and the window title.
2. Type and immediately save. Inspect the bytes on disk, including front matter. Edit again, switch tabs, return and undo. Try Save As and rename to the other file’s name in the same directory. Check that a failed operation leaves the original draft intact.
3. Open a batch. Only visited tabs should contain a `.ProseMirror` element. Resize to 420px, switch with the keyboard and check that the active close button remains visible. Test both themes and zoom in a code block.
4. Use the [README diagram](../README.md#writing-in-jot). Open its source, break the syntax, fix it and click back into prose. Save and reopen. Verify the fenced source survived and ordinary code still shows as code.
5. Modify two tabs. Try Cancel, Save and Don’t Save during tab close and window close. A cancelled save or a failed write must keep the document open.

## Builds and releases

- [Test](../.github/workflows/test.yml) runs npm tests, the CLI checks and type-checking for pull requests to main and pushes to main.
- [Test Build](../.github/workflows/test-build.yml) is a manual platform build that runs Rust tests and uploads workflow artifacts. Use it for macOS, Linux or Windows verification without publishing.
- Follow the [release guide](releasing.md) to prepare a version, publish installers, write or correct release notes and verify the public release.
