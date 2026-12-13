import { app, ipcMain } from 'electron';
import { autoUpdater } from 'electron-updater';

let initialized = false;

export function initAutoUpdater(): void {
  if (initialized || !app.isPackaged) return;
  initialized = true;
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on('update-available', (info) => {
    const wins = require('electron').BrowserWindow.getAllWindows();
    for (const w of wins) {
      if (!w.isDestroyed()) w.webContents.send('updater:update-available', info);
    }
  });
  autoUpdater.on('download-progress', (progress) => {
    const wins = require('electron').BrowserWindow.getAllWindows();
    for (const w of wins) {
      if (!w.isDestroyed()) w.webContents.send('updater:download-progress', progress);
    }
  });
  autoUpdater.on('update-downloaded', (info) => {
    const wins = require('electron').BrowserWindow.getAllWindows();
    for (const w of wins) {
      if (!w.isDestroyed()) w.webContents.send('updater:update-downloaded', info);
    }
  });
  autoUpdater.on('error', (err) => {
    console.error('[updater]', err.message);
  });
}

export function registerUpdaterIpc(): void {
  ipcMain.handle('updater:check', async () => {
    if (!app.isPackaged) return { ok: false, error: 'Not packaged' };
    try {
      const result = await autoUpdater.checkForUpdates();
      return { ok: true, version: result?.updateInfo?.version ?? null };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });
  ipcMain.handle('updater:download', async () => {
    if (!app.isPackaged) return { ok: false };
    try {
      await autoUpdater.downloadUpdate();
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });
  ipcMain.handle('updater:install', () => {
    if (!app.isPackaged) return { ok: false };
    autoUpdater.quitAndInstall();
    return { ok: true };
  });
}
