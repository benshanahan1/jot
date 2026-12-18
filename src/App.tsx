import type { CSSProperties } from 'react';
import { isTauri } from '@tauri-apps/api/core';
import { openUrl } from '@tauri-apps/plugin-opener';
import { Editor } from './components/Editor';
import { TabBar } from './components/TabBar';
import { Toast } from './components/Toast';
import { closeWindow, useDesktop } from './hooks/useDesktop';
import { useDocuments } from './hooks/useDocuments';
import { useFileActions } from './hooks/useFileActions';
import { useHotkeys } from './hooks/useHotkeys';
import { FONT_FAMILIES, THEME_MODES, usePreferences } from './hooks/usePreferences';
import './fonts.css';
import './App.css';
import './editor.css';
import './toast.css';

export default function App() {
  const files = useDocuments();
  const { documents, activeId, activateRelative, getActiveId } = files;
  const actions = useFileActions(files, isTauri() ? closeWindow : undefined);
  const { preferences, updatePreferences, zoomIn, zoomOut, resetZoom } = usePreferences();
  const { fontFamily, widthMode, textScale } = preferences;
  const next = () => activateRelative(1);
  const previous = () => activateRelative(-1);

  useHotkeys({
    onNextTab: next, onPreviousTab: previous, onSelectTab: files.activateIndex,
    onZoomIn: zoomIn, onZoomOut: zoomOut, onZoomReset: resetZoom,
  });

  useDesktop({
    active: documents.find(doc => doc.id === activeId)!,
    preferences,
    confirmClose: actions.confirmAll,
    openFiles: actions.open,
    commands: {
      'app.quit': closeWindow,
      'file.new': files.newDocument,
      'file.open': () => actions.open(),
      'file.save': () => actions.save(getActiveId()),
      'file.save_as': () => actions.save(getActiveId(), true),
      'file.rename': () => actions.startRename(getActiveId()),
      'file.close_tab': () => actions.closeTab(getActiveId()),
      'file.close_window': closeWindow,
      ...Object.fromEntries(THEME_MODES.map(themeMode => [
        `view.theme.${themeMode}`, () => updatePreferences({ themeMode }),
      ])),
      ...Object.fromEntries(FONT_FAMILIES.map(fontFamily => [
        `view.font.${fontFamily}`, () => updatePreferences({ fontFamily }),
      ])),
      'view.wide': () => updatePreferences({ widthMode: widthMode === 'wide' ? 'narrow' : 'wide' }),
      'view.zoom_in': zoomIn,
      'view.zoom_out': zoomOut,
      'view.zoom_reset': resetZoom,
      'window.next_tab': next,
      'window.previous_tab': previous,
      'help.docs': () => openUrl('https://github.com/benshanahan1/jot#keyboard-shortcuts'),
    },
  });

  return (
    <div className="app-container">
      <TabBar
        documents={documents}
        activeId={activeId}
        renamingId={actions.renamingId}
        onActivate={files.activate}
        onClose={actions.closeTab}
        onNew={files.newDocument}
        onOpen={isTauri() ? () => void actions.open() : undefined}
        onStartRename={actions.startRename}
        onCancelRename={actions.cancelRename}
        onRename={actions.rename}
      />
      <main
        className={`editor-wrapper font-${fontFamily} width-${widthMode}`}
        style={{ '--editor-scale': String(textScale) } as CSSProperties}
      >
        {documents.map(({ id, editor }) => (
          <Editor key={id} tabId={id} {...editor} textScale={textScale} active={id === activeId} />
        ))}
      </main>
      {actions.toast && <Toast message={actions.toast} onClose={actions.dismiss} />}
    </div>
  );
}
