import { Notification, ipcMain, app, BrowserWindow } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
const DEFAULTS = { enabled: true, agentDone: true, agentError: true, updates: true };
let prefs = { ...DEFAULTS };
function prefsPath() {
    return path.join(app.getPath('userData'), 'notifications.json');
}
function load() {
    try {
        prefs = { ...DEFAULTS, ...JSON.parse(fs.readFileSync(prefsPath(), 'utf8')) };
    }
    catch {
        prefs = { ...DEFAULTS };
    }
}
function save() {
    try {
        fs.writeFileSync(prefsPath(), JSON.stringify(prefs, null, 2), 'utf8');
    }
    catch { /* ignore */ }
}
export function showNotification(title, body, opts) {
    if (!prefs.enabled)
        return;
    try {
        const n = new Notification({ title, body, silent: opts?.silent ?? true });
        n.on('click', () => {
            const win = BrowserWindow.getAllWindows().find((w) => !w.isDestroyed());
            if (win) {
                if (win.isMinimized())
                    win.restore();
                win.focus();
                win.webContents.send('desktop-notification:activated', { title, body });
            }
        });
        n.on('close', () => {
            const win = BrowserWindow.getAllWindows().find((w) => !w.isDestroyed());
            win?.webContents.send('desktop-notification:dismiss', { title, body });
        });
        n.show();
    }
    catch { /* headless / unsupported */ }
}
export function notifyAgentDone(label) {
    if (prefs.agentDone)
        showNotification('Agent finished', label);
}
export function notifyAgentError(label) {
    if (prefs.agentError)
        showNotification('Agent error', label);
}
export function notifyUpdateAvailable(version) {
    if (prefs.updates)
        showNotification('Update available', `Version ${version} is ready to download.`);
}
export function registerNotificationsIpc() {
    load();
    ipcMain.handle('desktop-notification:state-get', () => ({ ...prefs }));
    ipcMain.handle('desktop-notification:preferences-update', (_e, patch) => {
        prefs = { ...prefs, ...(patch ?? {}) };
        save();
        return { ...prefs };
    });
    ipcMain.handle('desktop-notification:show', (_e, title, body) => {
        showNotification(String(title ?? ''), String(body ?? ''));
        return true;
    });
    ipcMain.handle('desktop-notification:permission-request', () => {
        // Electron on Windows/macOS: Notification.isSupported()
        return { supported: typeof Notification !== 'undefined' && Notification.isSupported() };
    });
    ipcMain.handle('desktop-notification:open-settings', () => {
        const win = BrowserWindow.getAllWindows().find((w) => !w.isDestroyed());
        win?.webContents.send('tray:navigate', 'settings');
        return true;
    });
    ipcMain.handle('desktop-notification:registration-confirm', () => ({ registered: true }));
}
//# sourceMappingURL=notifications.js.map