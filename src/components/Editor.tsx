import { memo, useEffectEvent, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from 'react';
import { Crepe } from '@milkdown/crepe';
import { editorViewCtx } from '@milkdown/kit/core';
import { Plugin } from '@milkdown/kit/prose/state';
import { $prose } from '@milkdown/kit/utils';
import { languages } from '@codemirror/language-data';
import { EditorView } from '@codemirror/view';
import '@milkdown/crepe/theme/frame.css';
import { codeHighlighting } from './codeHighlighting';
import { mermaidLanguage, renderMermaidPreview } from './mermaidPreview';

export interface EditorHandle {
  /** Synchronous, including edits made before the next change notification. */
  getMarkdown: () => string | undefined;
}

interface EditorProps {
  initialValue: string;
  onReady?: (markdown: string) => void;
  onChange: (markdown: string) => void;
  tabId: number;
  textScale: number;
  active: boolean;
  ref?: Ref<EditorHandle>;
}

// Crepe's Markdown listener serializes each transaction. Keep one trailing
// timer per view and let saves read the exact same snapshot immediately.
function observeChanges(crepe: Crepe, notify: (markdown: string) => void) {
  let cached: string | undefined;
  const read = () => cached ??= crepe.getMarkdown();

  crepe.editor.use($prose(() => new Plugin({
    view() {
      let timer: number | undefined;
      return {
        update(view, previous) {
          if (view.state.doc === previous.doc) return;
          cached = undefined;
          window.clearTimeout(timer);
          timer = window.setTimeout(() => notify(read()), 180);
        },
        destroy: () => window.clearTimeout(timer),
      };
    },
  })));
  return read;
}

export const Editor = memo(function Editor({ initialValue, onReady, onChange, tabId, textScale, active, ref }: EditorProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const mounted = useRef<{ crepe: Crepe; read: () => string } | null>(null);
  const [failed, setFailed] = useState(false);
  // Bulk-opened tabs wait until their first visit. After that keep undo history.
  const [visited, setVisited] = useState(active);
  if (active && !visited) setVisited(true);
  const notify = useEffectEvent(onChange);
  const ready = useEffectEvent((markdown: string) => onReady?.(markdown));
  const focus = useEffectEvent(() => {
    if (!active || document.activeElement?.closest('.tab-rename-input, [role="tab"]:focus-visible')) return;
    mounted.current?.crepe.editor.action(ctx => ctx.get(editorViewCtx).focus());
  });

  useImperativeHandle(ref, () => ({ getMarkdown: () => mounted.current?.read() }), []);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || !visited) return;
    // Each asynchronous create gets its own host, including StrictMode remounts.
    const host = document.createElement('div');
    root.appendChild(host);
    let disposed = false;
    const crepe = new Crepe({
      root: host,
      defaultValue: initialValue,
      featureConfigs: {
        [Crepe.Feature.Placeholder]: { text: 'Start writing', mode: 'doc' },
        [Crepe.Feature.CodeMirror]: {
          theme: codeHighlighting,
          languages: [...languages, mermaidLanguage],
          renderPreview: renderMermaidPreview,
        },
      },
    });
    const read = observeChanges(crepe, markdown => {
      if (!disposed) notify(markdown);
    });
    const created = crepe.create();
    void created.then(() => {
      if (disposed) return;
      mounted.current = { crepe, read };
      ready(read());
      focus();
    }).catch(error => {
      if (!disposed) {
        console.error('Editor failed to load', error);
        setFailed(true);
      }
    });
    return () => {
      disposed = true;
      mounted.current = null;
      host.remove();
      void created.then(() => crepe.destroy(), () => {});
    };
  }, [initialValue, visited]);

  useLayoutEffect(() => {
    if (active) focus();
  }, [active]);

  useLayoutEffect(() => {
    if (!active) return;
    // Measure only this tab's code blocks. Zoom should never move the caret.
    const frame = requestAnimationFrame(() => {
      rootRef.current?.querySelectorAll<HTMLElement>('.cm-editor').forEach(element => {
        EditorView.findFromDOM(element)?.requestMeasure();
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [textScale, active]);

  return (
    <div
      ref={rootRef}
      className="editor-container"
      id={`panel-${tabId}`}
      role="tabpanel"
      aria-labelledby={`tab-${tabId}`}
      hidden={!active}
    >
      {failed && <p role="alert">Couldn’t load the editor. Close this tab and reopen the file.</p>}
    </div>
  );
});
