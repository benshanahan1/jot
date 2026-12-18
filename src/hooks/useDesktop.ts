import { useEffect, useEffectEvent, useState } from 'react';
import { invoke, isTauri } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { homeDir } from '@tauri-apps/api/path';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { abbreviateHome, getDisplayName } from '../utils/path';
import type { Tab } from '../documents';
import type { Preferences } from './usePreferences';

export function closeWindow() {
  return getCurrentWindow().close();
}

interface DesktopOptions {
  active: Tab;
  preferences: Preferences;
  commands: Record<string, () => unknown>;
  confirmClose: () => Promise<boolean>;
  openFiles: (paths: string[]) => Promise<void>;
}

export function useDesktop({ active, preferences, commands, confirmClose, openFiles }: DesktopOptions) {
  const [home, setHome] = useState<string>();
  const [viewClicks, setViewClicks] = useState(0);
  const { themeMode, fontFamily, widthMode } = preferences;
  const desktop = isTauri();

  const onCommand = useEffectEvent((id: string) => {
    if (!Object.prototype.hasOwnProperty.call(commands, id)) return;
    void commands[id]();
    // Native check items toggle even when reselecting the current value.
    if (id.startsWith('view.') && !id.startsWith('view.zoom')) setViewClicks(count => count + 1);
  });
  const onClose = useEffectEvent(confirmClose);
  const onOpen = useEffectEvent(openFiles);

  useEffect(() => {
    if (!desktop) return;
    let disposed = false;
    const claim = async () => {
      if (disposed) return;
      const paths = await invoke<string[]>('take_pending_files');
      if (paths.length) await onOpen(paths);
    };
    const report = (error: unknown) => console.error('Native event failed', error);
    const pending = listen('pending-files', () => void claim().catch(report));
    // Subscribe before draining the queue so a second launch cannot be missed.
    void pending.then(claim).catch(report);
    const menu = listen<string>('menu-action', ({ payload }) => onCommand(payload));
    const close = getCurrentWindow().onCloseRequested(async event => {
      try {
        if (!await onClose()) event.preventDefault();
      } catch (error) {
        event.preventDefault();
        report(error);
      }
    });
    void homeDir().then(setHome, report);
    return () => {
      disposed = true;
      for (const subscription of [pending, menu, close]) {
        void subscription.then(unlisten => unlisten()).catch(report);
      }
    };
  }, [desktop]);

  useEffect(() => {
    if (!desktop) return;
    void getCurrentWindow().setTheme(themeMode === 'system' ? null : themeMode).catch(console.error);
  }, [desktop, themeMode]);

  useEffect(() => {
    if (!desktop) return;
    const checked = [`view.theme.${themeMode}`, `view.font.${fontFamily}`];
    if (widthMode === 'wide') checked.push('view.wide');
    void invoke('sync_view_menu', { checked }).catch(console.error);
  }, [desktop, themeMode, fontFamily, widthMode, viewClicks]);

  const { path, dirty } = active;
  useEffect(() => {
    const name = path && home ? abbreviateHome(path, home) : path ?? getDisplayName(null);
    document.title = dirty ? `${name} *` : name;
    if (desktop) void getCurrentWindow().setTitle(document.title).catch(console.error);
  }, [desktop, path, dirty, home]);
}
