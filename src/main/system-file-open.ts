import { ipcMain, BrowserWindow } from 'electron';

let pending: string[] = [];

export function queuePendingFiles(paths: string[]): void {
  const filtered = paths.filter((p) => typeof p === 'string' && p.length > 0);
  if (filtered.length === 0) return;
  pending.push(...filtered);
  const win = BrowserWindow.getAllWindows().find((w) => !w.isDestroyed());
  if (win) {
    win.webContents.send('system-file-open:changed', { paths: filtered });
    pending = [];
  }
}

export function registerSystemFileOpenIpc(): void {
  ipcMain.handle('system-file-open:get', () => {
    const out = pending.slice();
    pending = [];
    return out;
  });
  ipcMain.handle('system-file-open:acknowledge', (_e, paths: string[]) => {
    const set = new Set(paths.map(String));
    pending = pending.filter((p) => !set.has(p));
    return true;
  });
}
