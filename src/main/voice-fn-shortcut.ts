import { ipcMain, globalShortcut, BrowserWindow, app } from 'electron';
import fs from 'node:fs';
import path from 'node:path';

interface ShortcutState {
  enabled: boolean;
  combo: string;
  target: 'hold' | 'toggle';
}

const DEFAULT: ShortcutState = { enabled: false, combo: 'CommandOrControl+Shift+Space', target: 'hold' };

function statePath(): string {
  return path.join(app.getPath('userData'), 'voice-fn-shortcut.json');
}

function readState(): ShortcutState {
  try {
    return { ...DEFAULT, ...JSON.parse(fs.readFileSync(statePath(), 'utf8')) };
  } catch {
    return { ...DEFAULT };
  }
}

function writeState(s: ShortcutState): void {
  try {
    fs.writeFileSync(statePath(), JSON.stringify(s, null, 2), 'utf8');
  } catch { /* ignore */ }
}

function broadcast(state: ShortcutState): void {
  const win = BrowserWindow.getAllWindows().find((w) => !w.isDestroyed());
  win?.webContents.send('voice-fn-shortcut:state-changed', state);
}

function press(): void {
  const win = BrowserWindow.getAllWindows().find((w) => !w.isDestroyed());
  win?.webContents.send('voice-fn-shortcut:pressed', readState());
}

function registerCombo(combo: string): boolean {
  try {
    globalShortcut.unregister(combo);
  } catch { /* ignore */ }
  try {
    return globalShortcut.register(combo, press);
  } catch {
    return false;
  }
}

export function registerVoiceFnShortcutIpc(): void {
  const state = readState();
  if (state.enabled) registerCombo(state.combo);

  ipcMain.handle('voice-fn-shortcut:get-state', () => readState());
  ipcMain.handle('voice-fn-shortcut:set-target', (_e, target: string) => {
    const s = readState();
    s.target = target === 'toggle' ? 'toggle' : 'hold';
    writeState(s);
    broadcast(s);
    return s;
  });
  ipcMain.handle('voice-fn-shortcut:configure', (_e, patch: Partial<ShortcutState>) => {
    const s = readState();
    if (typeof patch?.enabled === 'boolean') s.enabled = patch.enabled;
    if (typeof patch?.combo === 'string' && patch.combo.trim()) s.combo = patch.combo.trim();
    if (patch?.target === 'hold' || patch?.target === 'toggle') s.target = patch.target;
    writeState(s);
    if (s.enabled) registerCombo(s.combo);
    else {
      try { globalShortcut.unregister(s.combo); } catch { /* ignore */ }
    }
    broadcast(s);
    return s;
  });
  ipcMain.handle('voice-fn-shortcut:open-permission-settings', () => {
    // global shortcuts do not require OS permission on desktop; surface renderer hint
    const win = BrowserWindow.getAllWindows().find((w) => !w.isDestroyed());
    win?.webContents.send('voice-fn-shortcut:state-changed', readState());
    return { required: false };
  });
  ipcMain.handle('voice-fn-shortcut:open-conflict-settings', () => ({ conflicts: [] }));

  app.on('will-quit', () => {
    try { globalShortcut.unregisterAll(); } catch { /* noop */ }
  });
}
