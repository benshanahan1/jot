import { open, save } from '@tauri-apps/plugin-dialog';
import { exists, readTextFile, rename, stat, writeTextFile } from '@tauri-apps/plugin-fs';
import type { EditorHandle } from './components/Editor';
import { splitFrontMatter } from './utils/frontMatter';
import { getDisplayName, getFileName } from './utils/path';

const FILE_FILTERS = [{ name: 'Markdown', extensions: ['md', 'markdown', 'txt'] }];

export interface MarkdownDocument {
  id: number;
  path: string | null;
  markdown: string;
  savedMarkdown: string;
  frontMatter: string;
}

export const isDocumentDirty = (doc: MarkdownDocument) => doc.markdown !== doc.savedMarkdown;

async function isSameFile(a: string, b: string): Promise<boolean> {
  const [left, right] = await Promise.all([stat(a), stat(b)]);
  if (left.ino === null || right.ino === null) return a.toLowerCase() === b.toLowerCase();
  return left.dev === right.dev && left.ino === right.ino;
}

// A single ordered stream prevents a slow save from overwriting a newer one, a
// rename from racing a write, or two concurrent opens from creating duplicate tabs.
function fileQueue() {
  let tail = Promise.resolve();
  return <T>(run: () => Promise<T>) => {
    const result = tail.then(run);
    tail = result.then(() => {}, () => {});
    return result;
  };
}

/** One session per window. The editor owns live text. React only needs changes
 * to the tab list, paths, active tab and clean/dirty transitions. */
export function createDocuments() {
  let nextId = 1;
  const enqueue = fileQueue();
  const listeners = new Set<() => void>();

  function createTab(path: string | null, content: string) {
    const [frontMatter, markdown] = splitFrontMatter(content);
    const id = nextId++;
    const doc: MarkdownDocument = { id, path, markdown, savedMarkdown: markdown, frontMatter };
    const ref = { current: null as EditorHandle | null };
    const editor = {
      ref,
      initialValue: markdown,
      onReady(normalized: string) {
        // Milkdown normalizes e.g. list markers when opening an untouched file.
        if (!isDocumentDirty(doc)) doc.savedMarkdown = doc.markdown = normalized;
      },
      onChange(value: string) {
        if (doc.markdown === value) return;
        const wasDirty = isDocumentDirty(doc);
        doc.markdown = value;
        if (wasDirty !== isDocumentDirty(doc)) publish();
      },
    };
    return { doc, editor };
  }

  const tabs = [createTab(null, '')];
  let activeId = tabs[0].doc.id;
  const find = (id: number) => tabs.find(tab => tab.doc.id === id);
  const getDocument = (id: number) => find(id)?.doc;
  const getDocuments = () => tabs.map(tab => tab.doc);
  const getActiveId = () => activeId;

  function snapshot() {
    const counts = new Map<string, number>();
    const documents = tabs.map(({ doc, editor }) => {
      const label = getDisplayName(doc.path);
      counts.set(label, (counts.get(label) ?? 0) + 1);
      return { id: doc.id, path: doc.path, dirty: isDocumentDirty(doc), editor, label, folder: '' };
    });
    // Use the same draft names in tabs, window titles and close prompts.
    for (const tab of documents) {
      if (counts.get(tab.label) === 1) continue;
      if (tab.path) tab.folder = tab.path.split(/[\\/]/).slice(-2)[0];
      else tab.label += ` ${tab.id}`;
    }
    return { activeId, documents };
  }
  let current = snapshot();
  function publish() {
    current = snapshot();
    listeners.forEach(notify => notify());
  }

  function sync(id: number) {
    const tab = find(id);
    if (!tab) return;
    const latest = tab.editor.ref.current?.getMarkdown();
    if (latest !== undefined) tab.editor.onChange(latest);
    return tab.doc;
  }

  function hasUnsavedChanges(id: number) {
    const doc = sync(id);
    return !!doc && isDocumentDirty(doc);
  }

  function activate(id: number) {
    if (activeId === id || !find(id)) return;
    activeId = id;
    publish();
  }

  function activateIndex(index: number) {
    const tab = tabs[index === -1 ? tabs.length - 1 : index];
    if (tab) activate(tab.doc.id);
  }

  function activateRelative(offset: number) {
    const index = tabs.findIndex(tab => tab.doc.id === activeId);
    activateIndex((index + offset + tabs.length) % tabs.length);
  }

  function newDocument() {
    const tab = createTab(null, '');
    tabs.push(tab);
    activate(tab.doc.id);
  }

  async function openFiles(paths?: string[]) {
    const selected = paths ?? await open({ multiple: true, filters: FILE_FILTERS });
    if (!selected?.length) return;

    return enqueue(async () => {
      // Prepare a batch before publishing. Only its last successful tab needs
      // an editor. Continue after a bad path (native requests are drained once).
      const loaded = new Map<string, string>();
      const errors: string[] = [];
      const known = new Set(tabs.map(tab => tab.doc.path));
      for (const path of new Set(selected)) {
        if (known.has(path)) continue;
        try {
          loaded.set(path, await exists(path) ? await readTextFile(path) : '');
        } catch (error) {
          errors.push(`${getFileName(path)} — ${error instanceof Error ? error.message : String(error)}`);
        }
      }
      const active = sync(activeId);
      if (loaded.size && active && !active.path && !active.markdown.trim() && !isDocumentDirty(active)) {
        tabs.splice(tabs.findIndex(tab => tab.doc === active), 1);
      }
      for (const [path, content] of loaded) tabs.push(createTab(path, content));
      const ids = new Map(tabs.map(tab => [tab.doc.path, tab.doc.id]));
      for (const path of selected) activeId = ids.get(path) ?? activeId;
      publish();
      if (errors.length) throw new Error(errors.join('\n'));
    });
  }

  function checkDestination(id: number, path: string) {
    if (tabs.some(({ doc }) => doc.id !== id && doc.path === path)) {
      throw new Error(`${getFileName(path)} is already open in another tab`);
    }
  }

  function saveDocument(id: number, saveAs = false) {
    return enqueue(async () => {
      const original = getDocument(id);
      if (!original) return false;
      const path = saveAs || !original.path
        ? await save({ filters: FILE_FILTERS, defaultPath: original.path ?? 'untitled.md' })
        : original.path;
      if (!path) return false;

      const doc = sync(id);
      if (!doc) return false;
      checkDestination(id, path);
      const written = doc.markdown;
      // A front-matter-only file can end immediately after the closing delimiter.
      const gap = doc.frontMatter && written && !doc.frontMatter.endsWith('\n')
        ? (doc.frontMatter.includes('\r\n') ? '\r\n' : '\n')
        : '';
      await writeTextFile(path, doc.frontMatter + gap + written);
      if (!sync(id)) return false;
      doc.path = path;
      doc.savedMarkdown = written;
      publish();
      return true;
    });
  }

  function renameDocument(id: number, newPath: string) {
    return enqueue(async () => {
      const doc = getDocument(id);
      if (!doc?.path || doc.path === newPath) return false;
      checkDestination(id, newPath);
      if (await exists(newPath) && !(await isSameFile(doc.path, newPath))) {
        throw new Error(`${getFileName(newPath)} already exists`);
      }
      await rename(doc.path, newPath);
      doc.path = newPath;
      publish();
      return true;
    });
  }

  function closeDocument(id: number) {
    const index = tabs.findIndex(tab => tab.doc.id === id);
    if (index < 0) return;
    tabs.splice(index, 1);
    if (!tabs.length) tabs.push(createTab(null, ''));
    if (id === activeId) activeId = tabs[Math.min(index, tabs.length - 1)].doc.id;
    publish();
  }

  return {
    subscribe(notify: () => void) {
      listeners.add(notify);
      return () => { listeners.delete(notify); };
    },
    getSnapshot: () => current,
    getDocument, getDocuments, getActiveId, hasUnsavedChanges,
    activate, activateRelative, activateIndex, newDocument, openFiles,
    saveDocument, renameDocument, closeDocument,
  };
}

export type DocumentSession = ReturnType<typeof createDocuments>;
export type Tab = ReturnType<DocumentSession['getSnapshot']>['documents'][number];
