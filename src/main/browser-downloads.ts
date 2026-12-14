import { ipcMain, BrowserWindow, session } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { app } from 'electron';

export interface DownloadItem {
  id: string;
  filename: string;
  path: string;
  url: string;
  state: 'progressing' | 'done' | 'cancelled' | 'interrupted';
  received: number;
  total: number;
  startedAt: number;
  endedAt?: number;
}

const items: DownloadItem[] = [];
const MAX = 200;
let wired = false;

function statePath(): string {
  return path.join(app.getPath('userData'), 'browser-downloads.json');
}

function persist(): void {
  try {
    fs.writeFileSync(statePath(), JSON.stringify(items.slice(0, MAX), null, 2), 'utf8');
  } catch { /* ignore */ }
}

function load(): void {
  try {
    const raw = JSON.parse(fs.readFileSync(statePath(), 'utf8'));
    if (Array.isArray(raw)) items.push(...raw.filter((x) => x && typeof x.id === 'string'));
  } catch { /* none */ }
}

function broadcast(): void {
  const win = BrowserWindow.getAllWindows().find((w) => !w.isDestroyed());
  win?.webContents.send('browser-downloads:changed', items.slice(0, 50));
}

function wireSession(): void {
  if (wired) return;
  wired = true;
  try {
    const ses = session.fromPartition('persist:in-app-browser');
    ses.on('will-download', (_e, item) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const record: DownloadItem = {
        id,
        filename: item.getFilename(),
        path: item.getSavePath() || '',
        url: item.getURL(),
        state: 'progressing',
        received: 0,
        total: item.getTotalBytes(),
        startedAt: Date.now(),
      };
      items.unshift(record);
      if (items.length > MAX) items.length = MAX;
      broadcast();
      item.on('updated', (_ev, state) => {
        record.received = item.getReceivedBytes();
        record.total = item.getTotalBytes();
        if (state === 'interrupted') record.state = 'interrupted';
        broadcast();
      });
      item.once('done', (_ev, state) => {
        record.state = state === 'completed' ? 'done' : state === 'cancelled' ? 'cancelled' : 'interrupted';
        record.endedAt = Date.now();
        record.path = item.getSavePath() || record.path;
        persist();
        broadcast();
        const win = BrowserWindow.getAllWindows().find((w) => !w.isDestroyed());
        win?.webContents.send('browser-downloads:finished', record);
      });
    });
  } catch { /* headless */ }
}

export function registerBrowserDownloadsIpc(): void {
  load();
  wireSession();

  ipcMain.handle('browser-downloads:snapshot-get', () => items.slice(0, 50));
  ipcMain.handle('browser-downloads:search', (_e, query: string) => {
    const q = String(query ?? '').toLowerCase();
    if (!q) return items.slice(0, 50);
    return items.filter((i) => i.filename.toLowerCase().includes(q) || i.url.toLowerCase().includes(q)).slice(0, 50);
  });
  ipcMain.handle('browser-downloads:acknowledge', (_e, id: string) => {
    const idx = items.findIndex((i) => i.id === String(id));
    if (idx >= 0) {
      items.splice(idx, 1);
      persist();
      broadcast();
    }
    return true;
  });
  ipcMain.handle('browser-downloads:clear', () => {
    items.length = 0;
    persist();
    broadcast();
    return true;
  });
  ipcMain.handle('browser-downloads:action', (_e, input: { id?: string; action?: string }) => {
    const id = String(input?.id ?? '');
    const action = String(input?.action ?? '');
    const rec = items.find((i) => i.id === id);
    if (!rec) return false;
    if (action === 'show-folder' && rec.path) {
      try {
        require('electron').shell.showItemInFolder(rec.path);
        return true;
      } catch {
        return false;
      }
    }
    if (action === 'acknowledge') return ipcMain.emit('browser-downloads:acknowledge', {}, id) || true;
    return false;
  });
  ipcMain.handle('browser-downloads:show-folder', (_e, p: string) => {
    try {
      const target = String(p ?? '');
      if (!target || !fs.existsSync(target)) return false;
      require('electron').shell.showItemInFolder(target);
      return true;
    } catch {
      return false;
    }
  });
  ipcMain.handle('browser-downloads:configure', (_e, patch: { maxItems?: number }) => {
    if (typeof patch?.maxItems === 'number' && patch.maxItems > 0 && patch.maxItems <= 500) {
      if (items.length > patch.maxItems) {
        items.length = patch.maxItems;
        persist();
      }
    }
    return { maxItems: MAX };
  });
}
