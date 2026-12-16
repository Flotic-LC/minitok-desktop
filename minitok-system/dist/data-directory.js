import { ipcMain, app, shell, dialog, BrowserWindow } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
export function registerDataDirectoryIpc() {
    ipcMain.handle('data-directory:get', () => app.getPath('userData'));
    ipcMain.handle('data-directory:open', async () => {
        const p = app.getPath('userData');
        fs.mkdirSync(p, { recursive: true });
        const err = await shell.openPath(p);
        return { ok: !err, error: err || undefined };
    });
    ipcMain.handle('data-directory:select', async () => {
        const win = BrowserWindow.getFocusedWindow() ?? undefined;
        const res = await dialog.showOpenDialog(win ?? undefined, {
            properties: ['openDirectory', 'createDirectory'],
            defaultPath: app.getPath('userData'),
        });
        if (res.canceled || !res.filePaths[0])
            return null;
        const selected = res.filePaths[0];
        try {
            const p = path.join(app.getPath('userData'), 'data-directory.json');
            fs.writeFileSync(p, JSON.stringify({ path: selected, at: Date.now() }), 'utf8');
        }
        catch { /* ignore */ }
        return selected;
    });
}
//# sourceMappingURL=data-directory.js.map