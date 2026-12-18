import { createRef } from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { Editor, type EditorHandle } from './Editor';

function renderEditor(markdown: string) {
  const ref = createRef<EditorHandle>();
  const { container } = render(
    <Editor ref={ref} initialValue={markdown} onChange={vi.fn()} active={false} textScale={1} />,
  );
  return { container, ref };
}

describe('Mermaid code blocks', () => {
  beforeAll(() => {
    // jsdom has no layout or canvas. Let CodeMirror and Mermaid use fallback measurements.
    Object.defineProperty(Range.prototype, 'getClientRects', { value: () => [] });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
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
    fireEvent.click(container.querySelector('.mermaid-error')!);
    await waitFor(() => expect(container.querySelector('.codemirror-host.hidden')).toBeNull());
    expect(container.querySelector('.cm-content')?.textContent).toContain('<em>invalid</em>');
    expect(ref.current?.getMarkdown()).toContain('<em>invalid</em>');
  });
});
