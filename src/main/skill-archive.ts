import fs from 'node:fs';
import path from 'node:path';
import { unzipSync } from 'fflate';
import { app, dialog, ipcMain } from 'electron';

function skillsDir(): string {
  return path.join(app.getPath('userData'), 'skills');
}

export async function installSkillFromZip(zipPath: string): Promise<{ ok: boolean; name?: string; error?: string }> {
  try {
    const buf = fs.readFileSync(zipPath);
    const entries = unzipSync(new Uint8Array(buf));
    let skillName = '';
    const dir = skillsDir();
    fs.mkdirSync(dir, { recursive: true });
    for (const [entryPath, data] of Object.entries(entries)) {
      if (entryPath.endsWith('/')) continue;
      const parts = entryPath.split('/');
      if (!skillName && parts.length > 0) skillName = parts[0];
      const dest = path.join(dir, entryPath);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, Buffer.from(data));
    }
    if (!skillName) return { ok: false, error: 'Empty archive' };
    return { ok: true, name: skillName };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export function registerSkillArchiveIpc(): void {
  ipcMain.handle('skills:install-zip', async () => {
    const win = require('electron').BrowserWindow.getAllWindows()[0];
    if (!win) return { ok: false, error: 'No window' };
    const result = await dialog.showOpenDialog(win, {
      properties: ['openFile'],
      filters: [{ name: 'Skill Archive', extensions: ['zip', 'skill'] }],
    });
    if (result.canceled || !result.filePaths[0]) return { ok: false, error: 'Cancelled' };
    return installSkillFromZip(result.filePaths[0]);
  });
}
