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
  ipcMain.handle('updater:check', async () => {
    if (!app.isPackaged) return { ok: false, error: 'Not packaged' };
    try {
      const { autoUpdater } = await import('electron-updater');
      const result = await autoUpdater.checkForUpdates();
      return { ok: true, version: result?.updateInfo?.version ?? null };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });
  ipcMain.handle('updater:download', async () => {
    if (!app.isPackaged) return { ok: false };
    try {
      const { autoUpdater } = await import('electron-updater');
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
}
