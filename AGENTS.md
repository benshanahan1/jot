# Working on jot

Read the [north star](docs/north-star.md) for product decisions and the [development guide](docs/development.md) for setup and verification. Start with `npm ci`. Use `npm run tauri dev` for desktop behavior or `npm run dev` for layout and editor work. Both use port 1420.

## Where changes belong

- `src/App.tsx` composes the UI and maps native command IDs to actions. Keep it small. Update `src-tauri/src/menu.rs`, the command map and the README shortcuts together. The webview handles additional shortcuts in `src/hooks/useHotkeys.ts`.
- `src/documents.ts` owns one window’s file operations, tab identity and saved text. `useDocuments` exposes a React snapshot. Keep typing local to the editor and publish only metadata changes. Preserve the same tab ID and editor on rename and Save As.
- `src/hooks/useFileActions.ts` handles prompts, errors and rename input. `useDesktop.ts` bridges Tauri events, menu checkmarks and the window title. The native queue in `src-tauri/src/lib.rs` collects paths from startup, Finder and subsequent launches. Subscribe before draining it.
- `src/components/Editor.tsx` owns Milkdown and CodeMirror lifetimes. Load each editor on its first visit and keep it alive for undo. Clean up timers, hosts and subscriptions across tab closure and React StrictMode remounts.
- `src/components/mermaidPreview.ts` loads Mermaid on demand. Treat Markdown as untrusted input. Keep SVG in an image, errors in text nodes and late renders out of stale blocks.
- `src/App.css` defines colors and tab styles. `src/editor.css` adapts Crepe. Keep the initial theme in `index.html` consistent with `usePreferences.ts`.

## Protect the document

- Read live Markdown before saving or deciding to close. A debounced notification can lag behind typing. Only mark the exact text successfully written as saved. On failure or cancellation, keep the draft open.
- Preserve front matter outside the editor. The initial normalized body is the clean baseline. Avoid replacing a tab’s text on ordinary React renders.
- Keep file operations ordered. Exercise multiple tabs, failed writes and switching tabs during async work. Use temporary files and an isolated home for installer tests.
- Keep Quit on the same unsaved-change path as window close. Review native filesystem scope when changing how files enter the app.

## Releases

Follow [Publishing jot](docs/releasing.md) for version bumps, tagging the merged main commit, monitoring installer builds and publishing or correcting notes. Include the reviewed Markdown in `docs/releases/` and verify it on GitHub.

## Before handing off

Add focused regression tests next to the changed behavior. Run `make check` on a desktop development machine, or the relevant individual commands in the development guide. For UI changes check both themes, a 420px window and keyboard focus. Report what ran and any untested platforms. Keep setup, shortcuts and screenshots current when behavior changes.
