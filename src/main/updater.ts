import { app, ipcMain, BrowserWindow } from 'electron';
import { notifyUpdateAvailable } from './notifications.js';

let initialized = false;

export async function initAutoUpdater(): Promise<void> {
  if (initialized || !app.isPackaged) return;
  initialized = true;
  try {
    const { autoUpdater } = await import('electron-updater');
    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.on('update-available', (info: unknown) => {
      const version = (info as { version?: string })?.version ?? '';
      if (version) notifyUpdateAvailable(version);
      for (const w of BrowserWindow.getAllWindows()) {
        if (!w.isDestroyed()) w.webContents.send('updater:update-available', info);
      }
    });
    autoUpdater.on('download-progress', (progress: unknown) => {
      for (const w of BrowserWindow.getAllWindows()) {
        if (!w.isDestroyed()) w.webContents.send('updater:download-progress', progress);
      }
    });
    autoUpdater.on('update-downloaded', (info: unknown) => {
      for (const w of BrowserWindow.getAllWindows()) {
        if (!w.isDestroyed()) w.webContents.send('updater:update-downloaded', info);
      }
    });
    autoUpdater.on('error', (err: Error) => {
      console.error('[updater]', err.message);
    });
  } catch (err) {
    console.error('[updater] init failed:', err instanceof Error ? err.message : String(err));
  }
}

export function registerUpdaterIpc(): void {
  let lastState: { phase: 'idle' | 'available' | 'downloading' | 'downloaded'; version?: string; skipped?: boolean } = { phase: 'idle' };

  const broadcast = (channel: string, payload: unknown) => {
    for (const w of BrowserWindow.getAllWindows()) {
      if (!w.isDestroyed()) w.webContents.send(channel, payload);
    }
  };

  ipcMain.handle('updater:check', async () => {
    if (!app.isPackaged) return { ok: false, error: 'Not packaged' };
    try {
      const { autoUpdater } = await import('electron-updater');
      const result = await autoUpdater.checkForUpdates();
      const version = result?.updateInfo?.version ?? null;
      if (version) {
        lastState = { phase: 'available', version };
        broadcast('update-notification:changed', lastState);
      }
      return { ok: true, version };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });
  ipcMain.handle('updater:download', async () => {
    if (!app.isPackaged) return { ok: false };
    try {
      const { autoUpdater } = await import('electron-updater');
      lastState = { ...lastState, phase: 'downloading' };
      broadcast('update-notification:changed', lastState);
      await autoUpdater.downloadUpdate();
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });
  ipcMain.handle('updater:install', async () => {
    if (!app.isPackaged) return { ok: false };
    try {
      const { autoUpdater } = await import('electron-updater');
      autoUpdater.quitAndInstall();
      return { ok: true };
    } catch {
      return { ok: false };
    }
  });

  // update-notification / product-update aliases (feature parity)
  ipcMain.handle('update-notification:get', () => lastState);
  ipcMain.handle('update-notification:fetch', async () => {
    if (!app.isPackaged) return { ok: false, state: lastState };
    try {
      const { autoUpdater } = await import('electron-updater');
      const result = await autoUpdater.checkForUpdates();
      const version = result?.updateInfo?.version ?? undefined;
      lastState = version ? { phase: 'available', version } : { phase: 'idle' };
      broadcast('update-notification:changed', lastState);
      return { ok: true, state: lastState };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err), state: lastState };
    }
  });
  ipcMain.handle('update-notification:interact', (_e, action: string) => {
    const a = String(action ?? '');
    if (a === 'check') void (async () => {
      try {
        const { autoUpdater } = await import('electron-updater');
        const result = await autoUpdater.checkForUpdates();
        const version = result?.updateInfo?.version ?? undefined;
        lastState = version ? { phase: 'available', version } : { phase: 'idle' };
        broadcast('update-notification:changed', lastState);
      } catch { /* ignore */ }
    })();
    else if (a === 'download') ipcMain.emit('noop');
    else if (a === 'skip') {
      lastState = { ...lastState, skipped: true };
      broadcast('update-notification:changed', lastState);
    } else if (a === 'dismiss') {
      lastState = { phase: 'idle' };
      broadcast('update-notification:changed', lastState);
    }
    return lastState;
  });
  ipcMain.handle('product-update:get-state', () => lastState);
  ipcMain.handle('product-update:state-changed', () => lastState);
  ipcMain.handle('product-update:check', async () => {
    if (!app.isPackaged) return { ok: false, error: 'Not packaged' };
    try {
      const { autoUpdater } = await import('electron-updater');
      const result = await autoUpdater.checkForUpdates();
      const version = result?.updateInfo?.version ?? null;
      lastState = version ? { phase: 'available', version } : { phase: 'idle' };
      broadcast('update-notification:changed', lastState);
      return { ok: true, version };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });
  ipcMain.handle('product-update:download', async () => {
    if (!app.isPackaged) return { ok: false };
    try {
      const { autoUpdater } = await import('electron-updater');
      lastState = { ...lastState, phase: 'downloading' };
      broadcast('update-notification:changed', lastState);
      await autoUpdater.downloadUpdate();
      lastState = { ...lastState, phase: 'downloaded' };
      broadcast('update-notification:changed', lastState);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });
  ipcMain.handle('product-update:apply', async () => {
    if (!app.isPackaged) return { ok: false };
    try {
      const { autoUpdater } = await import('electron-updater');
      autoUpdater.quitAndInstall();
      return { ok: true };
    } catch {
      return { ok: false };
    }
  });
  ipcMain.handle('product-update:skip', () => {
    lastState = { ...lastState, skipped: true };
    broadcast('update-notification:changed', lastState);
    return lastState;
  });
}
