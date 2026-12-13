import { app } from 'electron';
import fs from 'node:fs';
import path from 'node:path';

export interface AppSettings {
  ollamaUrl: string;
  defaultModel: string;
  sttUrl: string;
  sttModel: string;
  sttLanguage: string;
  desktopPet: boolean;
  dynamicIsland: boolean;
  companionActivity: boolean;
  onboardingCompleted: boolean;
}

const DEFAULTS: AppSettings = {
  ollamaUrl: 'http://127.0.0.1:11434',
  defaultModel: '',
  sttUrl: 'http://127.0.0.1:8080/inference',
  sttModel: '',
  sttLanguage: '',
  desktopPet: false,
  dynamicIsland: true,
  companionActivity: false,
  onboardingCompleted: false,
};

let cache: AppSettings | null = null;

function settingsFile(): string {
  return path.join(app.getPath('userData'), 'settings.json');
}

export function getSettings(): AppSettings {
  if (!cache) {
    try {
      const parsed = JSON.parse(fs.readFileSync(settingsFile(), 'utf-8')) as Partial<AppSettings>;
      cache = { ...DEFAULTS, ...parsed };
    } catch {
      cache = { ...DEFAULTS };
    }
  }
  return { ...cache };
}

export function updateSettings(patch: Partial<AppSettings>): AppSettings {
  const next: AppSettings = { ...getSettings(), ...patch };
  next.ollamaUrl = next.ollamaUrl.trim().replace(/\/+$/, '');
  if (!/^https?:\/\/[^\s]+$/i.test(next.ollamaUrl)) {
    throw new Error('ollamaUrl must start with http:// or https://');
  }
  next.sttUrl = (next.sttUrl ?? '').trim().replace(/\/+$/, '');
  if (next.sttUrl && !/^https?:\/\/[^\s]+$/i.test(next.sttUrl)) {
    throw new Error('sttUrl must start with http:// or https://');
  }
  next.sttModel = (next.sttModel ?? '').trim();
  next.sttLanguage = (next.sttLanguage ?? '').trim();
  next.desktopPet = next.desktopPet === true;
  next.dynamicIsland = next.dynamicIsland !== false;
  next.companionActivity = next.companionActivity === true;
  next.onboardingCompleted = next.onboardingCompleted === true;
  cache = next;
  try {
    fs.mkdirSync(path.dirname(settingsFile()), { recursive: true });
    fs.writeFileSync(settingsFile(), JSON.stringify(next, null, 2), 'utf-8');
  } catch { /* ignore write errors */ }
  return { ...next };
}
