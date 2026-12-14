import { ipcMain } from 'electron';
import {
  getEvolutionStats,
  getAllOutcomes,
  isOptInEnabled,
  enableOptIn,
  disableOptIn,
  getOptInStatus,
  clearEvolutionStore,
  recordOutcome,
  buildEvolutionPrompt,
  type EvolutionOutcome,
} from './evolution.js';

export function registerEvolutionIpc(): void {
  ipcMain.handle('evolution:stats', () => getEvolutionStats());

  ipcMain.handle('evolution:list', () => getAllOutcomes());

  ipcMain.handle('evolution:record', (_e, outcome: Omit<EvolutionOutcome, 'id' | 'timestamp'>) => {
    if (!outcome || typeof outcome !== 'object' || typeof outcome.goal !== 'string' || !outcome.goal.trim()) {
      throw new Error('goal is required');
    }
    const status = outcome.status;
    if (status !== 'success' && status !== 'failure' && status !== 'partial') {
      throw new Error('status must be success | failure | partial');
    }
    return recordOutcome({
      ...outcome,
      goal: outcome.goal.slice(0, 500),
      cycles: Number(outcome.cycles) || 0,
      duration_ms: Number(outcome.duration_ms) || 0,
      files_changed: Number(outcome.files_changed) || 0,
      total_tokens: typeof outcome.total_tokens === 'number' ? outcome.total_tokens : undefined,
      summary: typeof outcome.summary === 'string' ? outcome.summary.slice(0, 500) : undefined,
    });
  });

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
