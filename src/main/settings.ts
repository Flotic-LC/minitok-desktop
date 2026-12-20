import { app, ipcMain } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { storeApiKey, retrieveApiKey, deleteApiKey } from './keychain.js';

export type InferenceMode = 'byo' | 'local' | 'proxy';

export interface ProviderConfig {
  id: string;
  label: string;
  mode: InferenceMode;
  baseUrl: string;
  apiKey?: string;
  defaultModel: string;
  models?: string[];
}

export type EvolutionRole = 'plan' | 'review' | 'work' | 'intel';

export interface AppSettings {
  ollamaUrl: string;
  defaultModel: string;
  inference: {
    activeProviderId: string;
    providers: Record<string, ProviderConfig>;
    roleProviders?: Record<EvolutionRole, string>;
    roleModels?: Partial<Record<EvolutionRole, string>>;
  };
  sttUrl: string;
  sttModel: string;
  sttLanguage: string;
  desktopPet: boolean;
  desktopPetSizePercent: number;
  desktopPetX?: number;
  desktopPetY?: number;
  desktopPetKeepOnTop: boolean;
  dynamicIsland: boolean;
  dynamicIslandAutoHideMs: number;
  companionActivity: boolean;
  companionActivityWidth: number;
  onboardingCompleted: boolean;
  earnedStickers: string[];
}

const DEFAULTS: AppSettings = {
  ollamaUrl: 'http://127.0.0.1:11434',
  defaultModel: '',
  inference: {
    activeProviderId: '',
    providers: {},
  },
  sttUrl: 'http://127.0.0.1:8080/inference',
  sttModel: '',
  sttLanguage: '',
  desktopPet: false,
  desktopPetSizePercent: 100,
  desktopPetKeepOnTop: true,
  dynamicIsland: true,
  dynamicIslandAutoHideMs: 2000,
  companionActivity: false,
  companionActivityWidth: 320,
  onboardingCompleted: false,
  earnedStickers: [],
};

let cache: AppSettings | null = null;

type SettingsListener = (settings: AppSettings) => void;
const settingsListeners = new Set<SettingsListener>();

export function onSettingsUpdated(listener: SettingsListener): () => void {
  settingsListeners.add(listener);
  return () => settingsListeners.delete(listener);
}

function settingsFile(): string {
  return path.join(app.getPath('userData'), 'settings.json');
}

function migrateLegacy(parsed: Partial<AppSettings>): AppSettings {
  const base = { ...DEFAULTS, ...parsed };
  if (!base.inference) {
    base.inference = { activeProviderId: '', providers: {} };
  }
  if (!base.inference.providers) {
    base.inference.providers = {};
  }
  if (!base.inference.roleModels) {
    base.inference.roleModels = undefined;
  }
  if (!base.inference.activeProviderId) {
    const first = Object.keys(base.inference.providers)[0];
    base.inference.activeProviderId = first ?? '';
  }
  const legacyUrl = (parsed.ollamaUrl ?? '').trim().replace(/\/+$/, '');
  if (legacyUrl && legacyUrl !== DEFAULTS.ollamaUrl && !base.inference.providers.local) {
    base.inference.providers.local = {
      id: 'local',
      label: 'Local (Ollama)',
      mode: 'local',
      baseUrl: legacyUrl,
      defaultModel: '',
    };
    if (!base.inference.activeProviderId) {
      base.inference.activeProviderId = 'local';
    }
  }
  const legacyModel = (parsed.defaultModel ?? '').trim();
  if (legacyModel) {
    const targetId = base.inference.activeProviderId || 'local';
    const target = base.inference.providers[targetId];
    if (target) {
      target.defaultModel = legacyModel;
    } else if (legacyUrl && legacyUrl !== DEFAULTS.ollamaUrl) {
      base.inference.providers.local = {
        id: 'local',
        label: 'Local (Ollama)',
        mode: 'local',
        baseUrl: legacyUrl,
        defaultModel: legacyModel,
      };
      if (!base.inference.activeProviderId) {
        base.inference.activeProviderId = 'local';
      }
    }
  }
  return base;
}

function clampNum(v: unknown, fallback: number, min: number, max: number): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function clampPercent(v: unknown, fallback: number): number {
  return clampNum(v, fallback, 50, 200);
}

export function getSettings(): AppSettings {
  if (!cache) {
    try {
      const parsed = JSON.parse(fs.readFileSync(settingsFile(), 'utf-8')) as Partial<AppSettings>;
      cache = migrateLegacy(parsed);
    } catch {
      cache = { ...DEFAULTS };
    }
  }
  return { ...cache };
}

export function updateSettings(patch: Partial<AppSettings>): AppSettings {
  const next: AppSettings = { ...getSettings(), ...patch };
  if (patch.inference) {
    next.inference = { ...getSettings().inference, ...patch.inference };
    if (patch.inference.providers) {
      next.inference.providers = { ...patch.inference.providers };
    }
    if (patch.inference.roleProviders) {
      next.inference.roleProviders = { ...patch.inference.roleProviders };
    }
    if (patch.inference.roleModels) {
      next.inference.roleModels = { ...patch.inference.roleModels };
    }
  }
  next.ollamaUrl = next.ollamaUrl.trim().replace(/\/+$/, '');
  if (!/^https?:\/\/[^\s]+$/i.test(next.ollamaUrl)) {
    throw new Error('ollamaUrl must start with http:// or https://');
  }
  for (const [id, prov] of Object.entries(next.inference.providers)) {
    prov.baseUrl = prov.baseUrl.trim().replace(/\/+$/, '');
    if (!/^https?:\/\/[^\s]+$/i.test(prov.baseUrl)) {
      throw new Error(`Provider ${id} baseUrl must start with http:// or https://`);
    }
    prov.id = id;
    prov.defaultModel = (prov.defaultModel ?? '').trim();
    prov.label = (prov.label ?? '').trim() || id;
  }
  if (!next.inference.providers[next.inference.activeProviderId]) {
    next.inference.activeProviderId = Object.keys(next.inference.providers)[0] ?? '';
  }
  next.sttUrl = (next.sttUrl ?? '').trim().replace(/\/+$/, '');
  if (next.sttUrl && !/^https?:\/\/[^\s]+$/i.test(next.sttUrl)) {
    throw new Error('sttUrl must start with http:// or https://');
  }
  next.sttModel = (next.sttModel ?? '').trim();
  next.sttLanguage = (next.sttLanguage ?? '').trim();
  next.desktopPet = next.desktopPet === true;
  next.desktopPetSizePercent = clampPercent(next.desktopPetSizePercent, 100);
  next.desktopPetKeepOnTop = next.desktopPetKeepOnTop !== false;
  for (const key of ['desktopPetX', 'desktopPetY'] as const) {
    const v = next[key];
    if (typeof v === 'number' && Number.isFinite(v)) next[key] = Math.round(v);
    else delete next[key];
  }
  next.dynamicIsland = next.dynamicIsland !== false;
  next.dynamicIslandAutoHideMs = clampNum(next.dynamicIslandAutoHideMs, 2000, 500, 15000);
  next.companionActivity = next.companionActivity === true;
  next.companionActivityWidth = clampNum(next.companionActivityWidth, 320, 200, 560);
  next.onboardingCompleted = next.onboardingCompleted === true;
  next.earnedStickers = Array.isArray(next.earnedStickers)
    ? [...new Set(next.earnedStickers.filter((s) => typeof s === 'string'))]
    : [];
  cache = next;
  try {
    fs.mkdirSync(path.dirname(settingsFile()), { recursive: true });
    fs.writeFileSync(settingsFile(), JSON.stringify(next, null, 2), 'utf-8');
  } catch { /* ignore write errors */ }
  for (const listener of settingsListeners) {
    try { listener({ ...next }); } catch { /* ignore listener errors */ }
  }
  return { ...next };
}

export function getActiveProvider(): ProviderConfig | null {
  const s = getSettings();
  return s.inference.providers[s.inference.activeProviderId] ?? null;
}

export function getProviderForRole(role: EvolutionRole): ProviderConfig | null {
  const s = getSettings();
  const roleProviderId = s.inference.roleProviders?.[role];
  if (roleProviderId && s.inference.providers[roleProviderId]) {
    return s.inference.providers[roleProviderId];
  }
  return getActiveProvider();
}

export function getModelForRole(role: EvolutionRole): string {
  const s = getSettings();
  return (s.inference.roleModels?.[role] ?? '').trim();
}

export function resolveModelForRole(role: EvolutionRole, fallback: string): string {
  const roleModel = getModelForRole(role);
  if (roleModel) return roleModel;
  const provider = getProviderForRole(role);
  if (provider?.defaultModel) return provider.defaultModel;
  return fallback;
}

export function registerSettingsIpc(): void {
  ipcMain.handle('settings:get', () => ({
    ...getSettings(),
    envOverride: process.env.MINITOK_OLLAMA_URL ?? null,
  }));
  ipcMain.handle('settings:set', (_e, patch: Partial<AppSettings>) => updateSettings(patch ?? {}));
}

export function registerKeychainIpc(): void {
  ipcMain.handle('keychain:store', async (_e, providerId: string, apiKey: string) => {
    if (typeof providerId !== 'string' || !providerId.trim()) throw new Error('providerId required');
    if (typeof apiKey !== 'string') throw new Error('apiKey must be string');
    return storeApiKey(providerId.trim(), apiKey);
  });
  ipcMain.handle('keychain:retrieve', async (_e, providerId: string) => {
    if (typeof providerId !== 'string' || !providerId.trim()) return null;
    return retrieveApiKey(providerId.trim());
  });
  ipcMain.handle('keychain:delete', async (_e, providerId: string) => {
    if (typeof providerId !== 'string' || !providerId.trim()) return false;
    return deleteApiKey(providerId.trim());
  });
}
