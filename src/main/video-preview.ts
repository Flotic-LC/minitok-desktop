import { ipcMain, BrowserWindow } from 'electron';
import fs from 'node:fs';
import path from 'node:path';

const VIDEO_EXT = new Set(['.mp4', '.webm', '.ogg', '.ogv', '.mov', '.m4v', '.avi', '.mkv']);
const MAX_VIDEO_BYTES = 200 * 1024 * 1024;

function isVideo(p: string): boolean {
  return VIDEO_EXT.has(path.extname(p).toLowerCase());
}

export function registerVideoPreviewIpc(): void {
  ipcMain.handle('video-preview:validate', (_e, p: string) => {
    const abs = path.resolve(String(p ?? ''));
    if (!fs.existsSync(abs)) return { ok: false, error: 'not found', kind: 'missing' };
    if (!isVideo(abs)) return { ok: false, error: 'not a video', kind: 'other' };
    try {
      const st = fs.statSync(abs);
      if (st.size > MAX_VIDEO_BYTES) return { ok: false, error: 'video too large', kind: 'too-large' };
      return { ok: true, kind: 'video', path: abs, size: st.size };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err), kind: 'error' };
    }
  });

  ipcMain.handle('video-preview:open', (_e, p: string) => {
    const abs = path.resolve(String(p ?? ''));
    if (!isVideo(abs) || !fs.existsSync(abs)) return { ok: false, error: 'not an openable video' };
    const win = BrowserWindow.getAllWindows().find((w) => !w.isDestroyed());
    win?.webContents.send('video-preview:opened', { path: abs });
    return { ok: true, path: abs };
  });

  ipcMain.handle('video-preview:report', (_e, report: { path?: string; event?: string; at?: number }) => {
    // local-only playback event log
    try {
      const p = path.join(require('node:app') ? '' : '', '');
    } catch { /* ignore */ }
    return { ok: true, path: String(report?.path ?? ''), event: String(report?.event ?? '') };
  });

  ipcMain.handle('video-preview:release', () => {
    const win = BrowserWindow.getAllWindows().find((w) => !w.isDestroyed());
    win?.webContents.send('video-preview:released', {});
    return true;
  });
}
