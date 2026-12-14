import { ipcMain, BrowserWindow, screen } from 'electron';

function win(): BrowserWindow | null {
  return BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows().find((w) => !w.isDestroyed()) ?? null;
}

export function registerWindowExtrasIpc(): void {
  ipcMain.handle('window:always-on-top-set', (_e, flag: boolean) => {
    win()?.setAlwaysOnTop(Boolean(flag));
    return true;
  });
  ipcMain.handle('window:toggle-maximized', () => {
    const w = win();
    if (!w) return false;
    if (w.isMaximized()) w.unmaximize();
    else w.maximize();
    return w.isMaximized();
  });
  ipcMain.handle('window:maximized-state-get', () => win()?.isMaximized() ?? false);
  ipcMain.handle('window:maximizable-state-get', () => win()?.isMaximizable() ?? false);
  ipcMain.handle('window:full-screen-state-get', () => win()?.isFullScreen() ?? false);
  ipcMain.handle('window:paste', () => {
    win()?.webContents.paste();
    return true;
  });
  ipcMain.handle('window:move-to-adjacent-display', () => {
    const w = win();
    if (!w) return false;
    const displays = screen.getAllDisplays();
    if (displays.length < 2) return false;
    const cur = screen.getDisplayMatching(w.getBounds());
    const idx = displays.findIndex((d) => d.id === cur.id);
    const next = displays[(idx + 1) % displays.length];
    const b = w.getBounds();
    w.setBounds({
      x: next.bounds.x + Math.max(0, Math.min(b.x - cur.bounds.x, next.bounds.width - b.width)),
      y: next.bounds.y + Math.max(0, Math.min(b.y - cur.bounds.y, next.bounds.height - b.height)),
      width: b.width,
      height: b.height,
    });
    return true;
  });
  ipcMain.handle('window:set-vibrancy', (_e, vibrancy: string | null) => {
    const w = win();
    if (!w || process.platform !== 'darwin') return false;
    try {
      w.setBackgroundColor?.(String(vibrancy ?? ''));
      return true;
    } catch {
      return false;
    }
  });
}
