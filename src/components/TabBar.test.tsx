import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createDocuments } from '../documents';
import { TabBar } from './TabBar';

function setup() {
  const session = createDocuments();
  session.newDocument();
  const [first, second] = session.getSnapshot().documents;
  const props = {
    documents: [
      { ...first, path: '/drafts/talk.md', dirty: true },
      { ...second, path: 'C:\\public\\talk.md' },
    ],
    activeId: first.id,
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
  return { props, ...view };
}

describe('Tab bar', () => {
  it('distinguishes matching file names and announces unsaved work', () => {
    setup();
    const [first, second] = screen.getAllByRole('tab');
    expect(first.textContent).toContain('drafts');
    expect(first.getAttribute('aria-label')).toContain('unsaved changes');
    expect(second.textContent).toContain('public');
    expect(first.tabIndex).toBe(0);
    expect(second.tabIndex).toBe(-1);
  });

  it('wraps keyboard focus and routes rename and close to the focused tab', () => {
    const { props } = setup();
    const [first, second] = screen.getAllByRole('tab');
    fireEvent.keyDown(first, { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(second);
    expect(props.onActivate).toHaveBeenCalledWith(2);
    fireEvent.keyDown(second, { key: 'F2' });
    expect(props.onStartRename).toHaveBeenCalledWith(2);
    fireEvent.keyDown(second, { key: 'Delete' });
    expect(props.onClose).toHaveBeenCalledWith(2);
  });

  it('cancels rename without submitting and offers the stem for editing', () => {
    const { props, rerender } = setup();
    rerender(<TabBar {...props} renamingId={1} />);
    const input = screen.getByRole<HTMLInputElement>('textbox', { name: 'File name' });
    expect(input.value).toBe('talk');
    fireEvent.change(input, { target: { value: 'other' } });
    fireEvent.keyDown(input, { key: 'Escape' });
    fireEvent.blur(input);
    expect(props.onCancelRename).toHaveBeenCalledOnce();
    expect(props.onRename).not.toHaveBeenCalled();
  });
});
