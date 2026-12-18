# jot’s north star

**Get from a file to the next sentence as quickly as possible.**

A writer should be able to run `jot notes.md`, add a paragraph, check a diagram, save and leave. The file should still make sense in a terminal, a Git diff or another editor.

## What we protect

1. **Trust in the file.** Keep documents local and portable. Make unsaved work obvious, keep it recoverable after an error and ask before discarding it. Test round trips with real Markdown.
2. **Time to the first keystroke.** Opening ten files should let someone begin writing in the selected one immediately. Load expensive features when a document needs them. Check typing, switching and saving on long documents.
3. **A quiet page.** Give the text a comfortable line length and strong contrast. Put occasional actions in menus or beside the relevant block. Make them reachable with a keyboard. Check a narrow window before adding permanent controls.
4. **Familiar desktop behavior.** Honor files opened from a shell or file manager, native shortcuts, system appearance and each tab’s undo history.

Prefer a small improvement to a frequent writing task over a new mode. Accounts, hosted sync, project databases and plugin marketplaces would each change the purpose of the app.

## How to evaluate a proposal

Describe the task in one sentence. Try it in a new, untitled tab and an existing file. What happens offline, in a small window, or when the user cancels? What does someone who never uses this feature have to load or look at?

## Next ideas to explore

These are proposals. Start with a single command and a short acceptance test.

| Priority | Idea | A useful first version |
| --- | --- | --- |
| 1 | Print / Save as PDF | Print the active document, including unsaved edits. Use a light page, selectable text, readable code, links and rendered diagrams. Exclude tab controls, front matter and editing tools. Check page breaks and cancellation on each OS before promising PDF output. |
| 2 | Find in document | Open a small search field, move between matches with Enter and Shift+Enter, then return focus with Escape. Check prose and code separately. |
| 3 | Copy as Markdown | Copy the selected passage with Markdown syntax, or the whole body if there is no selection. Preserve links and Mermaid fences. |
| 4 | Jump to heading | Show headings from the active document in a temporary, filterable list. Jump with the keyboard and dismiss it. |
| 5 | Reveal file | Open the saved file’s location in the system file manager. Disable the action for untitled drafts. |

For PDF, first test a print stylesheet and the platform print dialog. Use a multi-page document with a long code line, a wide table and a Mermaid diagram open for editing. Export should leave the draft, scroll position, selection, theme and undo history intact.
