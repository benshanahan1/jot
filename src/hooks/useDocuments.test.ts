import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useDocuments } from './useDocuments';
import { createDocuments, isDocumentDirty } from '../documents';
import { open, save } from '@tauri-apps/plugin-dialog';
import { exists, readTextFile, rename, stat, writeTextFile } from '@tauri-apps/plugin-fs';

vi.mock('@tauri-apps/plugin-dialog', () => ({
  open: vi.fn(),
  save: vi.fn(),
}));

vi.mock('@tauri-apps/plugin-fs', () => ({
  exists: vi.fn(),
  readTextFile: vi.fn(),
  rename: vi.fn(),
  stat: vi.fn(),
  writeTextFile: vi.fn(),
}));

type Hook = ReturnType<typeof useDocuments>;

const active = (hook: Hook) => hook.getDocument(hook.activeId)!;
const editor = (hook: Hook, id: number) => hook.documents.find(tab => tab.id === id)!.editor;

describe('useDocuments', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(open).mockResolvedValue(null);
    vi.mocked(save).mockResolvedValue(null);
    vi.mocked(exists).mockResolvedValue(true);
    vi.mocked(readTextFile).mockImplementation(async (path) => `# ${path}`);
    vi.mocked(writeTextFile).mockResolvedValue(undefined);
    vi.mocked(rename).mockResolvedValue(undefined);
  });

  function setup() {
    return renderHook(() => useDocuments());
  }

  async function openAt(result: { current: Hook }, path: string) {
    await act(() => result.current.openFiles([path]));
    return result.current.activeId;
  }

  it('starts with one empty Untitled tab', () => {
    const { result } = setup();
    expect(result.current.documents).toHaveLength(1);
    expect(active(result.current)).toMatchObject({ path: null, markdown: '' });
  });

  it('opens files into the launch tab, then into new tabs, and reuses already-open files', async () => {
    const { result } = setup();

    await openAt(result, '/tmp/a.md');
    expect(result.current.documents).toHaveLength(1);

    const bId = await openAt(result, '/tmp/b.md');
    expect(result.current.documents.map((doc) => doc.path)).toEqual(['/tmp/a.md', '/tmp/b.md']);

    await openAt(result, '/tmp/a.md');
    expect(result.current.documents).toHaveLength(2);
    expect(active(result.current).path).toBe('/tmp/a.md');
    expect(readTextFile).toHaveBeenCalledTimes(2);

    act(() => result.current.activate(bId));
    expect(active(result.current).path).toBe('/tmp/b.md');
  });

  it('opens every file picked in the dialog', async () => {
    vi.mocked(open).mockResolvedValue(['/tmp/a.md', '/tmp/b.md'] as never);
    const { result } = setup();

    await act(() => result.current.openFiles());

    expect(result.current.documents.map((doc) => doc.path)).toEqual(['/tmp/a.md', '/tmp/b.md']);
  });

  it('starts an empty document at a path that does not exist yet', async () => {
    vi.mocked(exists).mockResolvedValue(false);
    const { result } = setup();

    await openAt(result, '/tmp/new.md');

    expect(readTextFile).not.toHaveBeenCalled();
    expect(active(result.current)).toMatchObject({ path: '/tmp/new.md', markdown: '' });
  });

  it('tracks dirty state per tab and saves the right one', async () => {
    const { result } = setup();
    const aId = await openAt(result, '/tmp/a.md');
    const bId = await openAt(result, '/tmp/b.md');

    act(() => editor(result.current, aId).onChange('edited a'));
    expect(isDocumentDirty(result.current.getDocument(aId)!)).toBe(true);
    expect(isDocumentDirty(result.current.getDocument(bId)!)).toBe(false);

    await act(() => result.current.saveDocument(aId));
    expect(writeTextFile).toHaveBeenCalledWith('/tmp/a.md', 'edited a');
    expect(isDocumentDirty(result.current.getDocument(aId)!)).toBe(false);
  });

  it('saves untitled documents through the dialog and reports cancellation', async () => {
    const { result } = setup();
    const id = result.current.activeId;
    act(() => editor(result.current, id).onChange('draft'));

    await act(async () => {
      expect(await result.current.saveDocument(id)).toBe(false);
    });
    expect(writeTextFile).not.toHaveBeenCalled();

    vi.mocked(save).mockResolvedValue('/tmp/draft.md');
    await act(async () => {
      expect(await result.current.saveDocument(id)).toBe(true);
    });
    expect(writeTextFile).toHaveBeenCalledWith('/tmp/draft.md', 'draft');
    expect(result.current.getDocument(id)).toMatchObject({ path: '/tmp/draft.md' });
    // Same document, so the editor (and its undo history) is kept.
    expect(result.current.activeId).toBe(id);
  });

  it('propagates write failures and stays dirty', async () => {
    vi.mocked(writeTextFile).mockRejectedValue(new Error('disk full'));
    const { result } = setup();
    const id = await openAt(result, '/tmp/a.md');
    act(() => editor(result.current, id).onChange('draft'));

    await act(async () => {
      await expect(result.current.saveDocument(id)).rejects.toThrow('disk full');
    });
    expect(isDocumentDirty(result.current.getDocument(id)!)).toBe(true);
  });

  it('saves the live editor content rather than the debounced onChange value', async () => {
    const { result } = setup();
    const id = await openAt(result, '/tmp/a.md');
    act(() => {
      editor(result.current, id).ref.current = { getMarkdown: () => 'typed just now' };
      editor(result.current, id).onChange('typed a moment ago');
    });

    act(() => {
      expect(result.current.hasUnsavedChanges(id)).toBe(true);
    });
    await act(() => result.current.saveDocument(id));

    expect(writeTextFile).toHaveBeenCalledWith('/tmp/a.md', 'typed just now');
    act(() => {
      expect(result.current.hasUnsavedChanges(id)).toBe(false);
    });
  });

  it("treats the editor's normalized form of a freshly loaded file as clean", async () => {
    vi.mocked(readTextFile).mockResolvedValue('* item');
    const { result } = setup();
    const id = await openAt(result, '/tmp/list.md');

    act(() => editor(result.current, id).onReady('- item\n'));

    expect(result.current.getDocument(id)).toMatchObject({ markdown: '- item\n', savedMarkdown: '- item\n' });
  });

  it('keeps front matter out of the editor and writes it back on save', async () => {
    vi.mocked(readTextFile).mockResolvedValue('---\ntitle: Post\n---\n# Body\n');
    const { result } = setup();
    const id = await openAt(result, '/tmp/post.md');
    expect(active(result.current).markdown).toBe('# Body\n');

    act(() => editor(result.current, id).onChange('# Edited\n'));
    await act(() => result.current.saveDocument(id));

    expect(writeTextFile).toHaveBeenCalledWith('/tmp/post.md', '---\ntitle: Post\n---\n# Edited\n');
  });

  it('starts new text on a fresh line after a front matter delimiter at EOF', async () => {
    const files = createDocuments();
    vi.mocked(readTextFile).mockResolvedValue('+++\r\na = 1\r\n+++');
    await files.openFiles(['/post']);
    const { id, editor } = files.getSnapshot().documents[0];
    editor.onChange('Body');
    await files.saveDocument(id);
    expect(writeTextFile).toHaveBeenCalledWith('/post', '+++\r\na = 1\r\n+++\r\nBody');
  });

  it('cycles and selects tabs', async () => {
    const { result } = setup();
    const aId = await openAt(result, '/tmp/a.md');
    const bId = await openAt(result, '/tmp/b.md');
    const cId = await openAt(result, '/tmp/c.md');

    act(() => result.current.activateRelative(1));
    expect(result.current.activeId).toBe(aId);
    act(() => result.current.activateRelative(-1));
    expect(result.current.activeId).toBe(cId);
    act(() => result.current.activateIndex(1));
    expect(result.current.activeId).toBe(bId);
    act(() => result.current.activateIndex(-1));
    expect(result.current.activeId).toBe(cId);
    act(() => result.current.activateIndex(7));
    expect(result.current.activeId).toBe(cId);
  });

  it('closes tabs, activating a neighbour and never leaving zero tabs', async () => {
    const { result } = setup();
    const aId = await openAt(result, '/tmp/a.md');
    const bId = await openAt(result, '/tmp/b.md');

    act(() => result.current.closeDocument(bId));
    expect(result.current.activeId).toBe(aId);

    act(() => result.current.closeDocument(aId));
    expect(result.current.documents).toHaveLength(1);
    expect(active(result.current)).toMatchObject({ path: null, markdown: '' });
  });

  it('publishes dirty transitions without refreshing the tab strip for every edit', () => {
    const files = createDocuments();
    const { id, editor } = files.getSnapshot().documents[0];
    editor.onChange('one');
    const dirty = files.getSnapshot();
    expect(dirty.documents[0].dirty).toBe(true);
    editor.onChange('two');
    expect(files.getSnapshot()).toBe(dirty);
    expect(files.getDocument(id)?.markdown).toBe('two');
    editor.onChange('');
    expect(files.getSnapshot().documents[0].dirty).toBe(false);
  });

  it('opens a batch in one update and deduplicates simultaneous requests', async () => {
    const files = createDocuments();
    const notify = vi.fn();
    files.subscribe(notify);
    const first = files.openFiles(['/a', '/a', '/b']);
    const second = files.openFiles(['/a']);
    await Promise.all([first, second]);
    expect(files.getDocuments().map(doc => doc.path)).toEqual(['/a', '/b']);
    expect(readTextFile).toHaveBeenCalledTimes(2);
    expect(notify).toHaveBeenCalledTimes(2);
    expect(files.getDocument(files.getActiveId())?.path).toBe('/a');
  });

  it('keeps readable files from a partial failure and accepts the next request', async () => {
    const files = createDocuments();
    vi.mocked(readTextFile).mockRejectedValueOnce(new Error('access denied'));
    await expect(files.openFiles(['/bad', '/good'])).rejects.toThrow('bad — access denied');
    await files.openFiles(['/next']);
    expect(files.getDocuments().map(doc => doc.path)).toEqual(['/good', '/next']);
  });

  it('serializes saves and keeps edits made during the first write dirty', async () => {
    const files = createDocuments();
    await files.openFiles(['/a']);
    const { id, editor } = files.getSnapshot().documents[0];
    let finish!: () => void;
    vi.mocked(writeTextFile).mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    editor.onChange('first');
    const first = files.saveDocument(id);
    await vi.waitFor(() => expect(writeTextFile).toHaveBeenCalledWith('/a', 'first'));
    editor.onChange('second');
    const second = files.saveDocument(id);
    await Promise.resolve();
    expect(writeTextFile).toHaveBeenCalledTimes(1);
    finish();
    await first;
    expect(files.hasUnsavedChanges(id)).toBe(true);
    await second;
    expect(writeTextFile).toHaveBeenLastCalledWith('/a', 'second');
    expect(files.hasUnsavedChanges(id)).toBe(false);
  });

  it('protects the destination of another open tab even before its file exists', async () => {
    const files = createDocuments();
    vi.mocked(exists).mockResolvedValue(false);
    await files.openFiles(['/a', '/b']);
    vi.mocked(save).mockResolvedValue('/a');
    const id = files.getActiveId();
    await expect(files.saveDocument(id, true)).rejects.toThrow('already open');
    await expect(files.renameDocument(id, '/a')).rejects.toThrow('already open');
    expect(writeTextFile).not.toHaveBeenCalled();
    expect(rename).not.toHaveBeenCalled();
  });

  // Fake inodes: paths differing only in case are the same file unless `caseSensitive`.
  function mockFilesystem(caseSensitive: boolean) {
    vi.mocked(stat).mockImplementation(async (path) => ({
      ino: [...(caseSensitive ? String(path) : String(path).toLowerCase())].reduce((n, c) => n * 31 + c.charCodeAt(0), 7),
      dev: 1,
    }) as never);
  }

  it('renames in place but refuses to overwrite another file', async () => {
    mockFilesystem(false);
    const { result } = setup();
    const id = await openAt(result, '/tmp/notes.md');

    await act(async () => {
      await expect(result.current.renameDocument(id, '/tmp/taken.md')).rejects.toThrow('taken.md already exists');
    });
    expect(rename).not.toHaveBeenCalled();

    vi.mocked(exists).mockResolvedValue(false);
    await act(() => result.current.renameDocument(id, '/tmp/ideas.md'));
    expect(rename).toHaveBeenCalledWith('/tmp/notes.md', '/tmp/ideas.md');
    expect(result.current.getDocument(id)?.path).toBe('/tmp/ideas.md');
  });

  it('allows case-only renames, unless a differently-cased file exists on a case-sensitive disk', async () => {
    const { result } = setup();
    const id = await openAt(result, '/tmp/notes.md');

    mockFilesystem(true);
    await act(async () => {
      await expect(result.current.renameDocument(id, '/tmp/Notes.md')).rejects.toThrow('Notes.md already exists');
    });
    expect(rename).not.toHaveBeenCalled();

    mockFilesystem(false);
    await act(() => result.current.renameDocument(id, '/tmp/Notes.md'));
    expect(rename).toHaveBeenCalledWith('/tmp/notes.md', '/tmp/Notes.md');
  });
});
