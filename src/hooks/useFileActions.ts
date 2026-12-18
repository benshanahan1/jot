import { useRef, useState } from 'react';
import { message } from '@tauri-apps/plugin-dialog';
import type { DocumentSession } from '../documents';
import { getFileName, getFileStem, isValidFileStem, replaceFileStem } from '../utils/path';

export function useFileActions(files: DocumentSession, closeWindow?: () => Promise<void>) {
  const [renamingId, setRenamingId] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const closing = useRef(false);

  async function attempt<T>(label: string, run: () => Promise<T>) {
    try {
      return await run();
    } catch (error) {
      setToast(`${label}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  const save = (id: number, as = false) => attempt("Couldn't save", () => files.saveDocument(id, as));
  const open = (paths?: string[]) => attempt("Couldn't open file", () => files.openFiles(paths));

  async function confirmClose(id: number) {
    if (!files.hasUnsavedChanges(id)) return true;
    const tab = files.getSnapshot().documents.find(doc => doc.id === id);
    if (!tab) return true;
    files.activate(id);
    const name = tab.label;
    if (!closeWindow) return window.confirm(`Discard unsaved changes to ${name}?`);

    const choice = await message(`Do you want to save the changes you made to ${name}?`, {
      title: 'Unsaved changes', kind: 'warning',
      buttons: { yes: 'Save', no: "Don't Save", cancel: 'Cancel' },
    });
    if (choice === "Don't Save") return true;
    if (choice !== 'Save' || !await save(id)) return false;
    // Edits made while the write was pending have not been saved.
    return !files.hasUnsavedChanges(id);
  }

  // Only one close decision may be in flight, even if the user repeats Cmd+W.
  async function confirmAll(ids = files.getDocuments().map(doc => doc.id)) {
    if (closing.current) return false;
    closing.current = true;
    try {
      for (const id of ids) if (!await confirmClose(id)) return false;
      return true;
    } finally {
      closing.current = false;
    }
  }

  function closeTab(id: number) {
    return attempt("Couldn't close tab", async () => {
      if (closeWindow && files.getDocuments().length === 1) return closeWindow();
      if (await confirmAll([id])) files.closeDocument(id);
    });
  }

  function startRename(id: number) {
    if (files.getDocument(id)?.path) setRenamingId(id);
    else void save(id, true);
  }

  function rename(id: number, value: string) {
    setRenamingId(null);
    const path = files.getDocument(id)?.path;
    const stem = value.trim();
    if (!path || !stem || stem === getFileStem(path)) return;
    if (!isValidFileStem(stem)) {
      setToast(`“${stem}” isn’t a valid file name`);
      return;
    }
    const next = replaceFileStem(path, stem);
    void attempt("Couldn't rename", async () => {
      if (await files.renameDocument(id, next)) setToast(`Renamed to ${getFileName(next)}`);
    });
  }

  return {
    toast, dismiss: () => setToast(null), open, save, confirmAll, closeTab,
    renamingId, startRename, cancelRename: () => setRenamingId(null), rename,
  };
}
