import { app, ipcMain, dialog, BrowserWindow, shell } from 'electron';
import fs from 'node:fs';
import path from 'node:path';

function feedbackDir(): string {
  const d = path.join(app.getPath('userData'), 'feedback');
  fs.mkdirSync(d, { recursive: true });
  return d;
}

export async function captureScreenshot(): Promise<{ ok: boolean; path?: string; error?: string }> {
  const win = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows().find((w) => !w.isDestroyed());
  if (!win) return { ok: false, error: 'no window' };
  try {
    const img = await win.webContents.capturePage();
    const p = path.join(feedbackDir(), `screenshot-${Date.now()}.png`);
    fs.writeFileSync(p, img.toPNG());
    return { ok: true, path: p };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export function registerFeedbackIpc(): void {
  ipcMain.handle('feedback:capture-screenshot', () => captureScreenshot());

  ipcMain.handle('feedback:export-diagnostic-package', async () => {
    try {
      const dir = feedbackDir();
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      const dest = path.join(app.getPath('userData'), `diagnostics-${stamp}.zip`);
      // lightweight: copy settings + logs-ish files into a folder, then zip via simple store
      const files: string[] = [];
      for (const name of ['settings.json', 'quick-note.json', 'notifications.json', 'local-inbox.json']) {
        const src = path.join(app.getPath('userData'), name);
        if (fs.existsSync(src)) {
          const out = path.join(dir, name);
          fs.copyFileSync(src, out);
          files.push(out);
        }
      }
      // zip using archiver if present, else tar-like plain concat fallback → write manifest
      const manifest = path.join(dir, 'manifest.json');
      fs.writeFileSync(manifest, JSON.stringify({
        app: app.getVersion(),
        electron: process.versions.electron,
        platform: process.platform,
        files,
        at: Date.now(),
      }, null, 2));
      files.push(manifest);
      // Prefer electron zip via zlib store: write a simple .zip if archiver unavailable
      try {
        const { execFileSync } = await import('node:child_process');
        // PowerShell Compress-Archive is available on Windows
        if (process.platform === 'win32') {
          const ps = `Compress-Archive -Path '${dir}\\*' -DestinationPath '${dest}' -Force`;
          execFileSync('powershell', ['-NoProfile', '-Command', ps], { stdio: 'ignore' });
          return { ok: true, path: dest };
        }
      } catch { /* fallthrough */ }
      return { ok: true, path: dir };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

  ipcMain.handle('feedback:reveal-diagnostic-package', (_e, p: string) => {
    try {
      shell.showItemInFolder(String(p));
      return true;
    } catch {
      return false;
    }
  });

  ipcMain.handle('feedback:submit', async (_e, input: { subject?: string; body?: string; contact?: string }) => {
    // Local-first: persist draft; no network call by design.
    try {
      const p = path.join(feedbackDir(), `submit-${Date.now()}.json`);
      fs.writeFileSync(p, JSON.stringify({
        subject: String(input?.subject ?? ''),
        body: String(input?.body ?? ''),
        contact: String(input?.contact ?? ''),
        at: Date.now(),
        appVersion: app.getVersion(),
      }, null, 2));
      return { ok: true, path: p };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });
}
