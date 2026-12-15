import { ipcMain } from 'electron';
import {
  getEvolutionStats,
  getAllOutcomes,
  isOptInEnabled,
  enableOptIn,
  disableOptIn,
  getOptInStatus,
  clearEvolutionStore,
  buildEvolutionPrompt,
} from './evolution.js';

export function registerEvolutionIpc(): void {
  ipcMain.handle('evolution:stats', () => getEvolutionStats());

  ipcMain.handle('evolution:list', () => getAllOutcomes());

  ipcMain.handle('evolution:prompt', (_e, goal?: string) =>
    buildEvolutionPrompt(typeof goal === 'string' ? goal : undefined));

  ipcMain.handle('evolution:optin-get', () => getOptInStatus());

  ipcMain.handle('evolution:optin-set', (_e, enabled: boolean) => {
    if (enabled) enableOptIn();
    else disableOptIn();
    return { enabled: isOptInEnabled() };
  });

  ipcMain.handle('evolution:clear', () => {
    clearEvolutionStore();
    return { ok: true };
  });
}
