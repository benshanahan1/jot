import { LanguageDescription, LanguageSupport } from '@codemirror/language';
import { ViewPlugin } from '@codemirror/view';
import type { CodeBlockConfig } from '@milkdown/kit/component/code-block';
import { nextTick, onWatcherCleanup } from 'vue';

// Crepe's previewOnlyByDefault is shared with LaTeX. Use its toggle once when
// Mermaid is attached, leaving new blocks and edits in progress alone.
const diagramControls = ViewPlugin.define((view) => {
  const block = view.dom.closest('.milkdown-code-block');
  const toggle = () => block?.querySelector<HTMLButtonElement>('.preview-toggle-button')?.click();
  const sourceHidden = () => view.dom.parentElement?.classList.contains('hidden');

  if (view.state.doc.toString().trim() && !view.hasFocus && !sourceHidden()) toggle();

  function editDiagram(event: Event) {
    if (!(event.target instanceof Element) || !event.target.matches('.mermaid-diagram, .mermaid-error')) return;
    if (event instanceof KeyboardEvent) {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      event.stopPropagation();
    }
    if (sourceHidden()) toggle();
    // Wait until Vue has made the CodeMirror host visible before measuring and focusing it.
    void nextTick(() => {
      view.requestMeasure();
      view.focus();
    });
  }

  function hideOnOutsideClick(event: MouseEvent) {
    if (sourceHidden() || !(event.target instanceof Element) || block?.contains(event.target)) return;
    // Another diagram may be toggling itself in response to this same click.
    if (!event.isTrusted && event.target.matches('.preview-toggle-button')) return;
    toggle();
  }

  block?.addEventListener('click', editDiagram);
  block?.addEventListener('keydown', editDiagram);
  // Wait for click so collapsing the source doesn't move the target before mouseup.
  document.addEventListener('click', hideOnOutsideClick, true);
  return {
    destroy() {
      block?.removeEventListener('click', editDiagram);
      block?.removeEventListener('keydown', editDiagram);
      document.removeEventListener('click', hideOnOutsideClick, true);
    },
  };
});

export const mermaidLanguage = LanguageDescription.of({
  name: 'mermaid',
  load: async () => {
    const { mermaidLanguage } = await import('codemirror-lang-mermaid');
    return new LanguageSupport(mermaidLanguage, diagramControls);
  },
});

async function renderDiagram(source: string): Promise<HTMLElement> {
  try {
    const { render } = await import('mermaid');
    const { svg, width, diagramType } = await render('diagram', source, {
      config: {
        theme: 'auto',
        // The default palette hard-codes light fills even when labels turn light in dark mode.
        themeVariables: { bkgColorArray: [] },
        securityLevel: 'stricter',
      },
    });

    // An image isolates diagram markup from the editor and inherits Jot's color-scheme.
    const image = document.createElement('img');
    image.className = 'mermaid-diagram';
    image.alt = `Mermaid ${diagramType} diagram`;
    image.title = 'Edit Mermaid source';
    image.draggable = false;
    image.style.setProperty('--diagram-width', `${width}px`);
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    return image;
  } catch (error) {
    const message = document.createElement('div');
    message.className = 'mermaid-error';
    message.title = 'Edit Mermaid source';
    message.textContent = error instanceof Error
      ? error.message.split('\n')[0]
      : 'Could not render Mermaid diagram.';
    return message;
  }
}

export const renderMermaidPreview: CodeBlockConfig['renderPreview'] = (language, source, applyPreview) => {
  if (language.toLowerCase() !== 'mermaid' || !source.trim()) return null;

  // Milkdown calls renderPreview inside a Vue watcher for each code block.
  // Its cleanup also runs on language changes and when the block is removed.
  let cancelled = false;
  const timer = window.setTimeout(async () => {
    const preview = await renderDiagram(source);
    if (cancelled) return;
    preview.tabIndex = 0;
    preview.setAttribute('role', 'button');
    preview.setAttribute('aria-label', `Edit Mermaid source. ${preview instanceof HTMLImageElement ? preview.alt : preview.textContent}`);
    applyPreview(preview);
  }, 200);

  onWatcherCleanup(() => {
    window.clearTimeout(timer);
    cancelled = true;
  });
};
