import { app, BrowserWindow, globalShortcut, ipcMain } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
let win = null;
const notePath = () => path.join(app.getPath('userData'), 'quick-note.json');
function readNote() {
    try {
        return JSON.parse(fs.readFileSync(notePath(), 'utf8')).text ?? '';
    }
    catch {
        return '';
    }
}
function toggle() {
    if (win && !win.isDestroyed()) {
        if (win.isVisible())
            win.hide();
        else {
            win.show();
            win.focus();
        }
        return;
    }
    win = new BrowserWindow({
        width: 360, height: 420, minWidth: 280, minHeight: 240,
        frame: false, alwaysOnTop: true, skipTaskbar: true, show: false,
        backgroundColor: '#1c1c1e',
        webPreferences: {
            preload: path.join(__dirname, '..', 'preload', 'index.js'),
            contextIsolation: true,
            sandbox: false,
        },
    });
    win.loadFile(path.join(__dirname, '..', 'renderer', 'quick-note.html'));
    win.once('ready-to-show', () => win?.show());
    win.on('closed', () => { win = null; });
}
export function registerQuickNote() {
    ipcMain.handle('quicknote:get', () => readNote());
    ipcMain.handle('quicknote:save', (_e, text) => {
        fs.writeFileSync(notePath(), JSON.stringify({ text: String(text), updatedAt: Date.now() }, null, 2));
        return true;
    });
    ipcMain.handle('quicknote:toggle', () => { toggle(); return true; });
    ipcMain.on('quicknote:hide', () => { win?.hide(); });
    try {
        globalShortcut.register('CommandOrControl+Alt+N', toggle);
    }
    catch {
        // ignore shortcut registration failures (e.g., headless CI)
    }
    app.on('will-quit', () => {
        try {
            globalShortcut.unregister('CommandOrControl+Alt+N');
        }
        catch { /* noop */ }
    });
}
//# sourceMappingURL=quick-note.js.map