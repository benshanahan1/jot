import { EditorView } from '@codemirror/view';
import { createRef } from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { Editor, type EditorHandle } from './Editor';

function renderEditor(markdown: string) {
  const ref = createRef<EditorHandle>();
  const onChange = vi.fn();
  const { container } = render(
    <Editor tabId={1} ref={ref} initialValue={markdown} onChange={onChange} active textScale={1} />,
  );
  return { container, ref, onChange };
}

describe('Editor', () => {
  beforeAll(() => {
    // jsdom has no layout or canvas. Let CodeMirror and Mermaid use fallback measurements.
    Object.defineProperty(Range.prototype, 'getClientRects', { value: () => [] });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  });

  it('waits for the first visit and reuses the same editor across tab and zoom changes', async () => {
    const props = { tabId: 1, initialValue: '# Test', onChange: vi.fn(), textScale: 1 };
    const { container, rerender } = render(<Editor {...props} active={false} />);
    expect(container.querySelector('.milkdown')).toBeNull();
    rerender(<Editor {...props} active />);
    await waitFor(() => expect(container.querySelector('h1')?.textContent).toBe('Test'));
    const original = container.querySelector('.ProseMirror');
    rerender(<Editor {...props} active={false} />);
    rerender(<Editor {...props} active textScale={2} />);
    expect(container.querySelector('.ProseMirror')).toBe(original);
    expect(props.onChange).not.toHaveBeenCalled();
  });

  it('reads live code edits immediately and coalesces change notifications', async () => {
    const { container, ref, onChange } = renderEditor('```js\nx\n```');
    await waitFor(() => expect(ref.current?.getMarkdown()).toContain('x'));
    const view = EditorView.findFromDOM(container.querySelector<HTMLElement>('.cm-editor')!)!;
    view.dispatch({ changes: { from: 1, insert: 'y' } });
    expect(ref.current?.getMarkdown()).toContain('xy');
    view.dispatch({ changes: { from: 2, insert: 'z' } });
    expect(ref.current?.getMarkdown()).toContain('xyz');
    expect(onChange).not.toHaveBeenCalled();
    await waitFor(() => expect(onChange).toHaveBeenCalledExactlyOnceWith(ref.current?.getMarkdown()));
  });

  it('previews diagrams without changing the Markdown or previewing ordinary code', async () => {
    const markdown = [
      '```mermaid\nflowchart LR\n  Start --> Finish\n```',
      '```js\nconst x = 1;\n```',
      '```Mermaid\nsequenceDiagram\n  Alice->>Bob: Hello\n```',
    ].join('\n\n');
    const { container, ref } = renderEditor(markdown);

    await waitFor(() => expect(container.querySelectorAll('.preview img')).toHaveLength(2), { timeout: 3000 });
    const images = container.querySelectorAll<HTMLImageElement>('.preview img');
    expect(decodeURIComponent(images[0].src)).toContain('>Finish<');
    expect(decodeURIComponent(images[1].src)).toContain('>Hello<');
    expect(container.querySelectorAll('.preview')).toHaveLength(2);
    expect(ref.current?.getMarkdown()?.trim()).toBe(markdown);
  });

  it('opens only the clicked diagram for editing and can hide its source again', async () => {
    const diagram = '```mermaid\nflowchart LR\n  A --> B\n```';
    const markdown = [diagram, diagram].join('\n\n');
    const { container, ref } = renderEditor(markdown);
    await waitFor(() => expect(container.querySelectorAll('.preview img')).toHaveLength(2), { timeout: 3000 });
    expect(container.querySelectorAll('.codemirror-host.hidden')).toHaveLength(2);
    expect(container.querySelector('.preview-label')).toBeNull();
    const blocks = container.querySelectorAll('.milkdown-code-block');
    fireEvent.click(blocks[0].querySelector('.mermaid-diagram')!);
    await waitFor(() => expect(document.activeElement).toBe(blocks[0].querySelector('.cm-content')));
    expect(blocks[0].querySelector('.codemirror-host.hidden')).toBeNull();
    expect(blocks[1].querySelector('.codemirror-host.hidden')).toBeTruthy();
    expect(blocks[0].querySelector('.preview img')).toBeTruthy();
    fireEvent.click(blocks[0].querySelector('.preview-toggle-button')!);
    await waitFor(() => expect(blocks[0].querySelector('.codemirror-host.hidden')).toBeTruthy());
    expect(ref.current?.getMarkdown()?.trim()).toBe(markdown);
  });

  it('keeps the source open inside the block and hides it when clicking another diagram or prose', async () => {
    const diagram = '```mermaid\nflowchart LR\n  A --> B\n```';
    const markdown = [diagram, diagram, 'Notes'].join('\n\n');
    const { container, ref } = renderEditor(markdown);
    await waitFor(() => expect(container.querySelectorAll('.mermaid-diagram')).toHaveLength(2), { timeout: 3000 });
    const [first, second] = container.querySelectorAll('.milkdown-code-block');

    fireEvent.click(first.querySelector('.mermaid-diagram')!);
    await waitFor(() => expect(first.querySelector('.preview-label')).toBeTruthy());
    fireEvent.click(first.querySelector('.cm-content')!);
    fireEvent.click(first.querySelector('.language-button')!);
    await waitFor(() => expect(first.querySelector('.language-list')).toBeTruthy());
    expect(first.querySelector('.preview-label')).toBeTruthy();

    fireEvent.click(second.querySelector('.mermaid-diagram')!);
    await waitFor(() => expect(second.querySelector('.preview-label')).toBeTruthy());
    expect(first.querySelector('.codemirror-host.hidden')).toBeTruthy();
    fireEvent.click(container.querySelector('p')!);
    await waitFor(() => expect(container.querySelectorAll('.codemirror-host.hidden')).toHaveLength(2));
    expect(ref.current?.getMarkdown()?.trim()).toBe(markdown);
  });

  it('shows errors as text and leaves invalid source editable', async () => {
    const { container, ref } = renderEditor('```mermaid\n<em>invalid</em>\n```');
    await waitFor(() => expect(container.querySelector('.mermaid-error')).toBeTruthy(), { timeout: 3000 });
    expect(container.querySelector('.mermaid-error em')).toBeNull();
    const error = container.querySelector('.mermaid-error')!;
    expect(error.getAttribute('role')).toBe('button');
    fireEvent.keyDown(error, { key: 'Enter' });
    await waitFor(() => expect(container.querySelector('.codemirror-host.hidden')).toBeNull());
    expect(container.querySelector('.cm-content')?.textContent).toContain('<em>invalid</em>');
    expect(ref.current?.getMarkdown()).toContain('<em>invalid</em>');
  });
});
