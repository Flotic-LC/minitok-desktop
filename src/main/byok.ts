import { ipcMain, app } from 'electron';
import fs from 'node:fs';
import path from 'node:path';

export interface ByokConfig {
  id: string;
  providerId: string;
  label: string;
  baseUrl?: string;
  model?: string;
  createdAt: number;
  updatedAt: number;
}

const PROVIDERS = [
  { id: 'openai-compatible', label: 'OpenAI-compatible', keyless: false },
  { id: 'anthropic-compatible', label: 'Anthropic-compatible', keyless: false },
  { id: 'ollama', label: 'Ollama (local)', keyless: true },
  { id: 'custom', label: 'Custom endpoint', keyless: false },
];

function configPath(): string {
  return path.join(app.getPath('userData'), 'byok-configs.json');
}

function readConfigs(): ByokConfig[] {
  try {
    const raw = JSON.parse(fs.readFileSync(configPath(), 'utf8'));
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function writeConfigs(list: ByokConfig[]): void {
  try {
    fs.writeFileSync(configPath(), JSON.stringify(list, null, 2), 'utf8');
  } catch { /* ignore */ }
}

function broadcast(): void {
  const win = BrowserWindow.getAllWindows().find((w) => !w.isDestroyed());
  win?.webContents.send('byok:configs-changed', readConfigs());
}

import { BrowserWindow } from 'electron';

export function registerByokIpc(): void {
  ipcMain.handle('byok:providers-list', () => PROVIDERS);
  ipcMain.handle('byok:configs-list', () => readConfigs());
  ipcMain.handle('byok:config-create', (_e, input: { providerId?: string; label?: string; baseUrl?: string; model?: string }) => {
    const list = readConfigs();
    const now = Date.now();
    const cfg: ByokConfig = {
      id: `byok-${now}-${Math.random().toString(36).slice(2, 8)}`,
      providerId: String(input?.providerId ?? 'custom'),
      label: String(input?.label ?? 'Untitled'),
      baseUrl: input?.baseUrl ? String(input.baseUrl) : undefined,
      model: input?.model ? String(input.model) : undefined,
      createdAt: now,
      updatedAt: now,
    };
    list.push(cfg);
    writeConfigs(list);
    broadcast();
    return cfg;
  });
  ipcMain.handle('byok:config-update', (_e, id: string, patch: Partial<ByokConfig>) => {
    const list = readConfigs();
    const cfg = list.find((c) => c.id === String(id));
    if (!cfg) return null;
    if (patch?.label !== undefined) cfg.label = String(patch.label);
    if (patch?.baseUrl !== undefined) cfg.baseUrl = String(patch.baseUrl);
    if (patch?.model !== undefined) cfg.model = String(patch.model);
    if (patch?.providerId !== undefined) cfg.providerId = String(patch.providerId);
    cfg.updatedAt = Date.now();
    writeConfigs(list);
    broadcast();
    return cfg;
  });
  ipcMain.handle('byok:config-delete', (_e, id: string) => {
    const list = readConfigs();
    const idx = list.findIndex((c) => c.id === String(id));
    if (idx < 0) return false;
    list.splice(idx, 1);
    writeConfigs(list);
    broadcast();
    return true;
  });
  ipcMain.handle('byok:catalog-update-resolve', () => ({ providers: PROVIDERS, at: Date.now() }));
}
