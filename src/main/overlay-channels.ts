import { ipcMain, BrowserWindow } from 'electron';
import { getSettings, updateSettings } from './settings.js';

function broadcast(channel: string, payload: unknown): void {
  const win = BrowserWindow.getAllWindows().find((w) => !w.isDestroyed());
  win?.webContents.send(channel, payload);
}

export function registerOverlayChannelsIpc(): void {
  // dynamic-island preferences backed by settings
  ipcMain.handle('dynamic-island:preferences-get', () => {
    const s = getSettings();
    return { autoHideMs: s.dynamicIslandAutoHideMs, enabled: s.dynamicIsland !== false };
  });
  ipcMain.handle('dynamic-island:preferences-update', (_e, patch: { autoHideMs?: number; enabled?: boolean }) => {
    const p: Record<string, unknown> = {};
    if (typeof patch?.autoHideMs === 'number') p.dynamicIslandAutoHideMs = patch.autoHideMs;
    if (typeof patch?.enabled === 'boolean') p.dynamicIsland = patch.enabled;
    updateSettings(p as never);
    const s = getSettings();
    const out = { autoHideMs: s.dynamicIslandAutoHideMs, enabled: s.dynamicIsland !== false };
    broadcast('dynamic-island:preferences-changed', out);
    return out;
  });
  ipcMain.handle('dynamic-island:state', () => ({ visible: getSettings().dynamicIsland !== false }));
  ipcMain.handle('dynamic-island:bootstrap', () => {
    const s = getSettings();
    return { autoHideMs: s.dynamicIslandAutoHideMs, enabled: s.dynamicIsland !== false };
  });

  // onboarding first-launch flags backed by settings
  ipcMain.handle('onboarding-overlay:first-launch-enabled-get', () => getSettings().onboardingCompleted !== true);
  ipcMain.handle('onboarding-overlay:first-launch-enabled-set', (_e, enabled: boolean) => {
    updateSettings({ onboardingCompleted: enabled !== true });
    return enabled !== true;
  });
  ipcMain.handle('onboarding-overlay:reset-first-launch', () => {
    updateSettings({ onboardingCompleted: false });
    return true;
  });
  ipcMain.handle('onboarding-overlay:progress', (_e, step: number) => ({ step: Number(step) || 0 }));
  ipcMain.handle('onboarding-overlay:ready', () => true);
  ipcMain.handle('onboarding-overlay:bootstrap', () => ({
    firstLaunchEnabled: getSettings().onboardingCompleted !== true,
  }));
  ipcMain.handle('onboarding-overlay:close', () => true);
  ipcMain.handle('onboarding-overlay:complete', () => {
    updateSettings({ onboardingCompleted: true });
    return true;
  });
  ipcMain.handle('onboarding-overlay:show-preview', () => true);

  // companion-activity state backed by settings
  ipcMain.handle('companion-activity:bootstrap', () => {
    const s = getSettings();
    return { enabled: s.companionActivity === true, width: s.companionActivityWidth };
  });
  ipcMain.handle('companion-activity:state', () => {
    const s = getSettings();
    return { enabled: s.companionActivity === true, width: s.companionActivityWidth };
  });
  ipcMain.handle('companion-activity:action', (_e, action: string) => {
    broadcast('companion-activity:action-event', { action: String(action ?? '') });
    return true;
  });

  // live-voice-overlay state
  ipcMain.handle('live-voice-overlay:bootstrap', () => ({ available: true }));
  ipcMain.handle('live-voice-overlay:state', () => ({ available: true }));
  ipcMain.handle('live-voice-overlay:action', (_e, action: string) => {
    broadcast('live-voice-overlay:action-event', { action: String(action ?? '') });
    return true;
  });
}
