import { useLayoutEffect, useRef, useState } from 'react';
import { FolderOpen, Plus, X } from 'lucide-react';
import type { Tab } from '../documents';
import { getDisplayName, getFileStem } from '../utils/path';
import { withShortcut } from '../utils/shortcuts';

interface TabBarProps {
  documents: Tab[];
  onOpen?: () => void;
  activeId: number;
  renamingId: number | null;
  onActivate: (id: number) => void;
  onClose: (id: number) => void;
  onNew: () => void;
  onStartRename: (id: number) => void;
  onCancelRename: () => void;
  onRename: (id: number, newStem: string) => void;
}

function RenameInput({
  initialValue,
  onSubmit,
  onCancel,
}: {
  initialValue: string;
  onSubmit: (value: string) => void;
  onCancel: () => void;
}) {
  const [value, setValue] = useState(initialValue);
  const cancelledRef = useRef(false);

  return (
    <input
      type="text"
      className="tab-rename-input"
      aria-label="File name"
      value={value}
      size={Math.max(4, value.length)}
      onChange={(e) => setValue(e.target.value)}
      onFocus={(e) => e.currentTarget.select()}
      onBlur={() => {
        if (!cancelledRef.current) onSubmit(value);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.currentTarget.blur();
        } else if (e.key === 'Escape') {
          cancelledRef.current = true;
          onCancel();
        }
      }}
      autoFocus
    />
  );
}

export function TabBar({
  documents,
  activeId,
  renamingId,
  onActivate,
  onClose,
  onNew,
  onOpen,
  onStartRename,
  onCancelRename,
  onRename,
}: TabBarProps) {
  const list = useRef<HTMLDivElement>(null);
  const activeTab = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const reveal = () => activeTab.current?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    reveal();
    if (!list.current || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(reveal);
    observer.observe(list.current);
    return () => observer.disconnect();
  }, [activeId, documents.length, renamingId]);

  const names = documents.map(doc => getDisplayName(doc.path));
  const duplicates = new Set<string>();
  const seen = new Set<string>();
  for (const name of names) {
    if (seen.has(name)) duplicates.add(name);
    seen.add(name);
  }

  return (
    <div className="tab-bar">
      <div className="tabs" role="tablist" aria-label="Open documents" ref={list}>
        {documents.map(({ id, path, dirty }, index) => {
          const active = id === activeId;
          const name = names[index];
          const folder = path && duplicates.has(name) ? path.split(/[\\/]/).slice(-2)[0] : '';
          const label = !path && duplicates.has(name) ? `${name} ${id}` : name;
          const title = path ?? label;
          return (
            <div
              key={id}
              ref={active ? activeTab : undefined}
              className={`tab${active ? ' active' : ''}${dirty ? ' dirty' : ''}`}
              onMouseDown={event => {
                if (event.button === 1) {
                  event.preventDefault();
                  onClose(id);
                }
              }}
            >
              {renamingId === id && path ? (
                <RenameInput
                  initialValue={getFileStem(path)}
                  onSubmit={value => onRename(id, value)}
                  onCancel={onCancelRename}
                />
              ) : (
                <button
                  className="tab-select"
                  role="tab"
                  id={`tab-${id}`}
                  aria-selected={active}
                  aria-controls={`panel-${id}`}
                  aria-label={dirty ? `${title}, unsaved changes` : title}
                  tabIndex={active ? 0 : -1}
                  title={title}
                  onClick={() => onActivate(id)}
                  onDoubleClick={() => onStartRename(id)}
                  onKeyDown={event => {
                    const last = documents.length - 1;
                    let next: number;
                    switch (event.key) {
                      case 'ArrowRight': next = index === last ? 0 : index + 1; break;
                      case 'ArrowLeft': next = index === 0 ? last : index - 1; break;
                      case 'Home': next = 0; break;
                      case 'End': next = last; break;
                      case 'Delete': onClose(id); return;
                      case 'F2': onStartRename(id); return;
                      default: return;
                    }
                    event.preventDefault();
                    const target = documents[next].id;
                    list.current?.querySelector<HTMLButtonElement>(`#tab-${target}`)?.focus();
                    onActivate(target);
                  }}
                >
                  <span className="tab-label">{label}</span>
                  {folder && <span className="tab-folder">{folder}</span>}
                </button>
              )}
              <button
                className="tab-close"
                aria-label={`Close ${title}`}
                title={withShortcut(dirty ? 'Close unsaved tab' : 'Close tab', 'Mod+W')}
                tabIndex={active ? 0 : -1}
                onClick={() => onClose(id)}
              >
                <span className="tab-dirty-mark" aria-hidden />
                <X className="tab-close-icon" size={14} aria-hidden />
              </button>
            </div>
          );
        })}
      </div>
      <button className="tab-new" aria-label="New tab" title={withShortcut('New tab', 'Mod+N')} onClick={onNew}>
        <Plus size={16} aria-hidden />
      </button>
      {onOpen && (
        <button className="tab-open" aria-label="Open files" title={withShortcut('Open files', 'Mod+O')} onClick={onOpen}>
          <FolderOpen size={16} aria-hidden />
        </button>
      )}
    </div>
  );
}
