import { ipcMain, app, dialog, BrowserWindow } from 'electron';
let splashDismissed = false;
let releaseIntroPending = false;
export function registerAppExtrasIpc() {
    ipcMain.handle('app:about-dialog-open', async () => {
        const win = BrowserWindow.getFocusedWindow() ?? undefined;
        await dialog.showMessageBox(win ?? undefined, {
            type: 'info',
            title: 'About',
            message: app.getName(),
            detail: `Version ${app.getVersion()}\nElectron ${process.versions.electron}\nNode ${process.versions.node}\nPlatform ${process.platform}`,
            buttons: ['OK'],
        });
        return true;
    });
    ipcMain.handle('app:get-platform-info', () => ({
        platform: process.platform,
        arch: process.arch,
        version: process.getSystemVersion?.() ?? process.versions.os,
        electron: process.versions.electron,
        node: process.versions.node,
        appVersion: app.getVersion(),
    }));
    ipcMain.handle('app:get-startup-state', () => ({
        firstLaunchSplashDismissed: splashDismissed,
        releaseIntroPending,
    }));
    ipcMain.handle('app:when-first-launch-splash-can-dismiss', () => {
        splashDismissed = true;
        return true;
    });
    ipcMain.handle('app:release-intro-is-pending', () => releaseIntroPending);
    ipcMain.handle('app:release-intro-mark-shown', () => {
        releaseIntroPending = false;
        return true;
    });
    ipcMain.handle('app:quit', () => {
        app.quit();
        return true;
    });
    ipcMain.handle('app:set-window-mode', (_e, mode) => {
        const w = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows().find((x) => !x.isDestroyed());
        if (!w)
            return false;
        const m = String(mode ?? 'normal');
        if (m === 'fullscreen')
            w.setFullScreen(!w.isFullScreen());
        else if (m === 'maximize')
            w.isMaximized() ? w.unmaximize() : w.maximize();
        else if (m === 'minimize')
            w.minimize();
        else if (m === 'normal') {
            if (w.isFullScreen())
                w.setFullScreen(false);
            if (w.isMaximized())
                w.unmaximize();
            w.show();
        }
        return true;
    });
    ipcMain.handle('app:set-application-language', (_e, lang) => {
        // Persist preference; renderer applies locale itself.
        try {
            const fs = require('node:fs');
            const path = require('node:path');
            const p = path.join(app.getPath('userData'), 'language.json');
            fs.writeFileSync(p, JSON.stringify({ lang: String(lang ?? 'en') }), 'utf8');
        }
        catch { /* ignore */ }
        return true;
    });
}
//# sourceMappingURL=app-extras.js.map