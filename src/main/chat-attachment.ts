import { ipcMain, BrowserWindow, dialog, clipboard } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { pickImageFiles } from './file-preview.js';

const MAX_BYTES = 8 * 1024 * 1024;
const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp']);

function toDataUrl(p: string): { ok: boolean; dataUrl?: string; name?: string; error?: string } {
  try {
    const ext = path.extname(p).toLowerCase();
    if (!IMAGE_EXT.has(ext)) return { ok: false, error: 'not an image' };
    const st = fs.statSync(p);
    if (st.size > MAX_BYTES) return { ok: false, error: 'file too large (max 8MB)' };
    const buf = fs.readFileSync(p);
    const mime = ext === '.jpg' ? 'jpeg' : ext.replace('.', '');
    return {
      ok: true,
      dataUrl: `data:image/${mime};base64,${buf.toString('base64')}`,
      name: path.basename(p),
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export function registerChatAttachmentIpc(): void {
  ipcMain.handle('chat-attachment:pick', async () => {
    const win = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows().find((w) => !w.isDestroyed());
    const paths = await pickImageFiles(win ?? null);
    return paths.map((p) => ({ path: p, ...toDataUrl(p) })).filter((x) => x.ok);
  });

  ipcMain.handle('chat-attachment:stage-image', (_e, p: string) => toDataUrl(String(p ?? '')));

  ipcMain.handle('chat-attachment:preview-image', (_e, p: string) => toDataUrl(String(p ?? '')));

  ipcMain.handle('chat-attachment:materialize', (_e, dataUrl: string, name: string) => {
    try {
      const m = /^data:image\/[a-z+]+;base64,(.+)$/i.exec(String(dataUrl ?? ''));
      if (!m) return { ok: false, error: 'invalid data url' };
      const buf = Buffer.from(m[1], 'base64');
      const safe = path.basename(String(name || 'image.png')).replace(/[^\w.-]+/g, '_');
      const dir = path.join(path.dirname(dialog ? '' : ''), ''); // noop guard
      const dest = path.join(process.cwd(), '.minitok-attachments', `${Date.now()}-${safe}`);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, buf);
      return { ok: true, path: dest };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

  ipcMain.handle('chat-attachment:native-drop', (_e, paths: string[]) => {
    const list = Array.isArray(paths) ? paths : [];
    return list.map((p) => ({ path: p, ...toDataUrl(String(p)) })).filter((x) => x.ok);
  });

  ipcMain.handle('chat-attachment:clipboard-image', () => {
    try {
      const img = clipboard.readImage();
      if (img.isEmpty()) return { ok: false, error: 'no image in clipboard' };
      const png = img.toPNG();
      return {
        ok: true,
        dataUrl: `data:image/png;base64,${png.toString('base64')}`,
        name: 'clipboard.png',
      };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });
}
