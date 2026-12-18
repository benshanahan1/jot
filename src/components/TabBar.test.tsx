import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createDocuments } from '../documents';
import { TabBar } from './TabBar';

vi.mock('@tauri-apps/plugin-fs', () => ({ exists: async () => false }));

async function setup() {
  const session = createDocuments();
  await session.openFiles(['/drafts/talk.md', 'C:\\public\\talk.md']);
  const [first, second] = session.getSnapshot().documents;
  session.activate(first.id);
  first.editor.onChange('draft');
  const props = {
    ...session.getSnapshot(),
    renamingId: null,
    onActivate: vi.fn(),
    onClose: vi.fn(),
    onNew: vi.fn(),
    onOpen: vi.fn(),
    onStartRename: vi.fn(),
    onCancelRename: vi.fn(),
    onRename: vi.fn(),
  };
  const view = render(<TabBar {...props} />);
  return { props, second, ...view };
}

describe('Tab bar', () => {
  it('distinguishes matching file names and announces unsaved work', async () => {
    await setup();
    const [first, second] = screen.getAllByRole('tab');
    expect(first.textContent).toContain('drafts');
    expect(first.getAttribute('aria-label')).toContain('unsaved changes');
    expect(second.textContent).toContain('public');
    expect(first.tabIndex).toBe(0);
    expect(second.tabIndex).toBe(-1);
  });

  it('wraps keyboard focus and routes rename and close to the focused tab', async () => {
    const { props, second: target } = await setup();
    const [first, second] = screen.getAllByRole('tab');
    fireEvent.keyDown(first, { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(second);
    expect(props.onActivate).toHaveBeenCalledWith(target.id);
    fireEvent.keyDown(second, { key: 'F2' });
    expect(props.onStartRename).toHaveBeenCalledWith(target.id);
    fireEvent.keyDown(second, { key: 'Delete' });
    expect(props.onClose).toHaveBeenCalledWith(target.id);
  });

  it('cancels rename without submitting and offers the stem for editing', async () => {
    const { props, rerender } = await setup();
    rerender(<TabBar {...props} renamingId={props.activeId} />);
    const input = screen.getByRole<HTMLInputElement>('textbox', { name: 'File name' });
    expect(input.value).toBe('talk');
    fireEvent.change(input, { target: { value: 'other' } });
    fireEvent.keyDown(input, { key: 'Escape' });
    fireEvent.blur(input);
    expect(props.onCancelRename).toHaveBeenCalledOnce();
    expect(props.onRename).not.toHaveBeenCalled();
  });
});
