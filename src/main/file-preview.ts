import { ipcMain, dialog, BrowserWindow } from 'electron';
import fs from 'node:fs';
import path from 'node:path';

const TEXT_EXT = new Set([
  '.txt', '.md', '.json', '.js', '.ts', '.tsx', '.jsx', '.css', '.html', '.yml', '.yaml',
  '.toml', '.ini', '.cfg', '.log', '.csv', '.xml', '.sh', '.py', '.rb', '.go', '.rs',
  '.c', '.h', '.cpp', '.java', '.kt', '.swift', '.sql', '.env', '.gitignore',
]);
const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp', '.svg']);
const MAX_TEXT = 512 * 1024;

function resolveKind(p: string): 'image' | 'text' | 'binary' | 'missing' {
  if (!fs.existsSync(p)) return 'missing';
  const ext = path.extname(p).toLowerCase();
  if (IMAGE_EXT.has(ext)) return 'image';
  if (TEXT_EXT.has(ext)) return 'text';
  try {
    const st = fs.statSync(p);
    if (st.size > 5 * 1024 * 1024) return 'binary';
    const fd = fs.openSync(p, 'r');
    const buf = Buffer.alloc(512);
    const n = fs.readSync(fd, buf, 0, 512, 0);
    fs.closeSync(fd);
    for (let i = 0; i < n; i++) if (buf[i] === 0) return 'binary';
    return 'text';
  } catch {
    return 'binary';
  }
}

export function registerFilePreviewIpc(): void {
  ipcMain.handle('file-preview:resolve-path-kind', (_e, p: string) => {
    const abs = path.resolve(String(p ?? ''));
    return { kind: resolveKind(abs), path: abs };
  });

  ipcMain.handle('file-preview:read-text', (_e, p: string) => {
    const abs = path.resolve(String(p ?? ''));
    if (resolveKind(abs) === 'missing') return { ok: false, error: 'not found' };
    try {
      const raw = fs.readFileSync(abs, 'utf8');
      const truncated = raw.length > MAX_TEXT;
      return { ok: true, text: truncated ? raw.slice(0, MAX_TEXT) : raw, truncated };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

  ipcMain.handle('file-preview:read-image', (_e, p: string) => {
    const abs = path.resolve(String(p ?? ''));
    if (resolveKind(abs) !== 'image') return { ok: false, error: 'not an image' };
    try {
      const buf = fs.readFileSync(abs);
      const ext = path.extname(abs).toLowerCase().replace('.', '');
      const mime = ext === 'jpg' ? 'jpeg' : ext;
      return { ok: true, dataUrl: `data:image/${mime};base64,${buf.toString('base64')}` };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

  ipcMain.handle('file-preview:write-text', (_e, p: string, content: string) => {
    try {
      const abs = path.resolve(String(p ?? ''));
      fs.writeFileSync(abs, String(content ?? ''), 'utf8');
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });
}

/** Open a native file picker for images (used by chat attachment). */
export async function pickImageFiles(win: BrowserWindow | null): Promise<string[]> {
  const res = await dialog.showOpenDialog(win ?? BrowserWindow.getFocusedWindow() ?? undefined!, {
    properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp'] }],
  });
  return res.canceled ? [] : res.filePaths;
}
