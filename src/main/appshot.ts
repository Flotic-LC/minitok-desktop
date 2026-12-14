import { ipcMain, app, globalShortcut, desktopCapturer, BrowserWindow, screen } from 'electron';
import fs from 'node:fs';
import path from 'node:path';

interface AppshotConfig {
  shortcut: string;
  target: 'fullscreen' | 'window';
}

interface PendingCapture {
  id: string;
  path: string;
  at: number;
}

const DEFAULT: AppshotConfig = { shortcut: 'CommandOrControl+Shift+4', target: 'fullscreen' };
const pending: PendingCapture[] = [];
let lastShortcutState = { ...DEFAULT, registered: false };

function configPath(): string {
  return path.join(app.getPath('userData'), 'appshot.json');
}

function readConfig(): AppshotConfig {
  try {
    return { ...DEFAULT, ...JSON.parse(fs.readFileSync(configPath(), 'utf8')) };
  } catch {
    return { ...DEFAULT };
  }
}

function writeConfig(cfg: AppshotConfig): void {
  try {
    fs.writeFileSync(configPath(), JSON.stringify(cfg, null, 2), 'utf8');
  } catch { /* ignore */ }
}

function shotsDir(): string {
  const d = path.join(app.getPath('userData'), 'appshots');
  fs.mkdirSync(d, { recursive: true });
  return d;
}

function broadcast(channel: string, payload: unknown): void {
  const win = BrowserWindow.getAllWindows().find((w) => !w.isDestroyed());
  win?.webContents.send(channel, payload);
}

async function capture(target: 'fullscreen' | 'window'): Promise<PendingCapture | null> {
  try {
    const win = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows().find((w) => !w.isDestroyed());
    let img: Electron.NativeImage;
    if (target === 'window' && win) {
      img = await win.webContents.capturePage();
    } else {
      const primary = screen.getPrimaryDisplay();
      const sources = await desktopCapturer.getSources({
        types: ['screen'],
        thumbnailSize: { width: primary.size.width * primary.scaleFactor, height: primary.size.height * primary.scaleFactor },
      });
      const src = sources.find((s) => s.display_id === String(primary.id)) ?? sources[0];
      if (!src) return null;
      img = src.thumbnail;
    }
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const p = path.join(shotsDir(), `shot-${id}.png`);
    fs.writeFileSync(p, img.toPNG());
    const rec: PendingCapture = { id, path: p, at: Date.now() };
    pending.unshift(rec);
    if (pending.length > 50) pending.length = 50;
    return rec;
  } catch {
    return null;
  }
}

function registerShortcut(cfg: AppshotConfig): boolean {
  try { globalShortcut.unregister(cfg.shortcut); } catch { /* ignore */ }
  try {
    return globalShortcut.register(cfg.shortcut, () => {
      void (async () => {
        const rec = await capture(readConfig().target);
        if (rec) broadcast('appshot:capture-updated', rec);
      })();
    });
  } catch {
    return false;
  }
}

export function registerAppshotIpc(): void {
  const cfg = readConfig();
  const registered = app.isPackaged ? registerShortcut(cfg) : false;
  lastShortcutState = { ...cfg, registered };

  ipcMain.handle('appshot:get-availability', () => ({
    available: true,
    supported: process.platform === 'win32' || process.platform === 'darwin' || process.platform === 'linux',
  }));
  ipcMain.handle('appshot:get-shortcut-state', () => lastShortcutState);
  ipcMain.handle('appshot:configure-shortcut', (_e, patch: Partial<AppshotConfig>) => {
    const next: AppshotConfig = {
      shortcut: typeof patch?.shortcut === 'string' && patch.shortcut.trim() ? patch.shortcut.trim() : readConfig().shortcut,
      target: patch?.target === 'window' ? 'window' : patch?.target === 'fullscreen' ? 'fullscreen' : readConfig().target,
    };
    writeConfig(next);
    const ok = app.isPackaged ? registerShortcut(next) : false;
    lastShortcutState = { ...next, registered: ok };
    broadcast('appshot:shortcut-state-changed', lastShortcutState);
    return lastShortcutState;
  });
  ipcMain.handle('appshot:set-target', (_e, target: string) => {
    const next = { ...readConfig(), target: target === 'window' ? ('window' as const) : ('fullscreen' as const) };
    writeConfig(next);
    lastShortcutState = { ...next, registered: lastShortcutState.registered };
    broadcast('appshot:shortcut-state-changed', lastShortcutState);
    return lastShortcutState;
  });
  ipcMain.handle('appshot:trigger-capture', async () => {
    const rec = await capture(readConfig().target);
    if (rec) broadcast('appshot:capture-updated', rec);
    return rec;
  });
  ipcMain.handle('appshot:get-pending-captures', () => pending.slice(0, 20));
  ipcMain.handle('appshot:dismiss-capture', (_e, id: string) => {
    const idx = pending.findIndex((p) => p.id === String(id));
    if (idx >= 0) {
      pending.splice(idx, 1);
      broadcast('appshot:capture-updated', null);
      return true;
    }
    return false;
  });
  ipcMain.handle('appshot:cancel-capture', () => {
    pending.length = 0;
    broadcast('appshot:capture-updated', null);
    return true;
  });

  app.on('will-quit', () => {
    try { globalShortcut.unregisterAll(); } catch { /* noop */ }
  });
}
