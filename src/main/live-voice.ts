import { app, BrowserWindow, globalShortcut } from 'electron';

const SHORTCUT = 'CommandOrControl+Alt+V';

export function registerLiveVoice(getWindow: () => BrowserWindow | null): void {
  try {
    globalShortcut.register(SHORTCUT, () => {
      const win = getWindow();
      if (win && !win.isDestroyed()) win.webContents.send('live-voice:toggle');
    });
  } catch {
    /* ignore shortcut registration failures (e.g., headless CI) */
  }
  app.on('will-quit', () => {
    try { globalShortcut.unregister(SHORTCUT); } catch { /* noop */ }
  });
}
