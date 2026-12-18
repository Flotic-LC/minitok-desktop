import { app, ipcMain, BrowserWindow } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { registerSettingsIpc, registerKeychainIpc, getActiveProvider, updateSettings } from '../../minitok-system/dist/settings.js';
import { registerChatIpc } from '../../minitok-system/dist/ipc-chat.js';
import { registerAgentIpc } from '../../minitok-system/dist/ipc-agent.js';

// byok:* channels are already owned by the desktop shell (electronMain C.byok*).
// Re-registering them makes ipcMain.handle throw and kills startup (ZKn -> app.exit(1)).
// After the shell registers on ready we removeHandler and install local fallbacks so
// model settings work without the CLI daemon.

let workspaceState = { active: null, roots: [] };

function userDataFile(name) {
  return path.join(app.getPath('userData'), name);
}

function readJson(name, fallback) {
  try {
    return JSON.parse(fs.readFileSync(userDataFile(name), 'utf8'));
  } catch {
    return fallback;
  }
}

function writeJson(name, value) {
  try {
    fs.mkdirSync(path.dirname(userDataFile(name)), { recursive: true });
    fs.writeFileSync(userDataFile(name), JSON.stringify(value, null, 2), 'utf8');
  } catch { /* ignore */ }
}

const BYOK_PROVIDERS = [
  { id: 'openai-compatible', label: 'OpenAI-compatible', keyless: false },
  { id: 'anthropic-compatible', label: 'Anthropic-compatible', keyless: false },
  { id: 'ollama', label: 'Ollama (local)', keyless: true },
  { id: 'custom', label: 'Custom endpoint', keyless: false },
];

function readByokConfigs() {
  const list = readJson('byok-configs.json', []);
  return Array.isArray(list) ? list : [];
}

function writeByokConfigs(list) {
  writeJson('byok-configs.json', list);
  const win = BrowserWindow.getAllWindows().find((w) => !w.isDestroyed());
  win?.webContents.send('byok:configs-changed', list);
}

function syncProvidersIntoSettings(configs) {
  try {
    const current = readJson('settings.json', null);
    if (!current || typeof current !== 'object') return;
    const inference = current.inference && typeof current.inference === 'object'
      ? current.inference
      : { activeProviderId: '', providers: {} };
    const providers = inference.providers && typeof inference.providers === 'object'
      ? { ...inference.providers }
      : {};
    for (const cfg of configs) {
      if (!cfg || typeof cfg !== 'object') continue;
      const id = String(cfg.providerId || cfg.id || 'custom');
      const models = [];
      if (cfg.model) models.push(String(cfg.model));
      if (Array.isArray(cfg.models)) {
        for (const m of cfg.models) {
          const name = typeof m === 'string' ? m : (m && m.model) || (m && m.id);
          if (name) models.push(String(name));
        }
      }
      providers[id] = {
        id,
        label: String(cfg.label || id),
        mode: cfg.providerId === 'ollama' || id === 'ollama' ? 'local' : 'byo',
        baseUrl: String(cfg.baseUrl || ''),
        defaultModel: models[0] || '',
        models,
      };
    }
    const activeProviderId = inference.activeProviderId && providers[inference.activeProviderId]
      ? inference.activeProviderId
      : (Object.keys(providers)[0] || '');
    const patch = { inference: { ...inference, activeProviderId, providers } };
    try {
      updateSettings(patch);
    } catch {
      writeJson('settings.json', { ...current, ...patch });
    }
  } catch { /* ignore */ }
}

function readModelPreferences() {
  const list = readJson('model-preferences.json', []);
  return Array.isArray(list) ? list : [];
}

function writeModelPreferences(list) {
  writeJson('model-preferences.json', list);
  const win = BrowserWindow.getAllWindows().find((w) => !w.isDestroyed());
  win?.webContents.send('chat-model-preference:changed', list);
}

function normalizePreference(item) {
  if (!item || typeof item !== 'object') return null;
  const modelKey = typeof item.modelKey === 'string' ? item.modelKey.trim() : '';
  if (!modelKey || modelKey.length > 256) return null;
  const visible = item.visible === true;
  const contextWindow = (item.contextWindow === null || item.contextWindow === undefined || typeof item.contextWindow === 'number')
    ? (item.contextWindow ?? null)
    : null;
  const reasoningEffort = (item.reasoningEffort === null || item.reasoningEffort === undefined || typeof item.reasoningEffort === 'string')
    ? (item.reasoningEffort ?? null)
    : null;
  return { modelKey, visible, contextWindow, reasoningEffort };
}

// Shell model IPC hangs forever without the CLI daemon; electronMain races it and
// falls back to this local catalog derived from minitok-system provider settings.
function buildLocalModels() {
  try {
    const provider = getActiveProvider();
    if (!provider) return [];
    const names = Array.isArray(provider.models) && provider.models.length > 0
      ? provider.models
      : provider.defaultModel
        ? [provider.defaultModel]
        : [];
    const providerId = provider.id || 'minitok';
    const providerLabel = provider.label || providerId;
    return [...new Set(names.filter((name) => typeof name === 'string' && name.length > 0))].map((name) => {
      const selectionKey = 'byok:' + encodeURIComponent(providerId) + '/' + encodeURIComponent(name);
      return {
        id: selectionKey,
        selectionKey,
        key: selectionKey,
        providerKey: providerId,
        providerDisplayName: providerLabel,
        modelKey: name,
        modelDisplayName: name,
        displayName: name,
        description: '',
        typeKey: null,
        typeDisplayName: '',
        source: 'user',
        status: 'ready',
        enabled: true,
        isDefault: false,
        isNew: false,
        isVision: false,
        isReasoning: false,
        efforts: [],
        supportsDisabled: false,
        tags: [],
        priceFactor: null,
        originalPriceFactor: null,
        maxInputTokens: 128000,
        maxOutputTokens: null,
        availableContextWindows: [128000],
        defaultContextWindow: 128000,
        updatedAt: 0,
        authType: null,
        byok: {
          profileId: providerId,
          modelKey: name,
          providerKey: providerId,
          providerDisplayName: providerLabel,
          executionScope: 'local-builtin-minitok',
          status: 'ready',
          isVision: false,
          isReasoning: false,
        },
      };
    });
  } catch {
    return [];
  }
}

globalThis.__minitokLocalModels = buildLocalModels;

function installLocalByokFallbacks() {
  const channels = [
    'byok:providers-list',
    'byok:configs-list',
    'byok:config-create',
    'byok:config-update',
    'byok:config-delete',
    'byok:catalog-update-resolve',
    'chat-model-preference:get',
    'chat-model-preference:save',
  ];
  for (const ch of channels) {
    try { ipcMain.removeHandler(ch); } catch { /* not registered */ }
  }

  ipcMain.handle('byok:providers-list', () => {
    const fromSettings = [];
    try {
      const s = readJson('settings.json', null);
      const providers = s?.inference?.providers || {};
      for (const [id, prov] of Object.entries(providers)) {
        fromSettings.push({
          id,
          label: prov?.label || id,
          keyless: prov?.mode === 'local',
        });
      }
    } catch { /* ignore */ }
    const seen = new Set();
    const merged = [];
    for (const p of [...BYOK_PROVIDERS, ...fromSettings]) {
      if (!p || seen.has(p.id)) continue;
      seen.add(p.id);
      merged.push(p);
    }
    return merged;
  });

  ipcMain.handle('byok:configs-list', () => readByokConfigs());

  ipcMain.handle('byok:config-create', (_e, input) => {
    const list = readByokConfigs();
    const now = Date.now();
    const rawModels = Array.isArray(input?.models) ? input.models : [];
    const models = rawModels
      .map((m) => (typeof m === 'string' ? m : (m && (m.model || m.id)) || ''))
      .filter(Boolean);
    const model = input?.model ? String(input.model) : (models[0] || '');
    if (model && !models.includes(model)) models.unshift(model);
    const cfg = {
      id: `byok-${now}-${Math.random().toString(36).slice(2, 8)}`,
      providerId: String(input?.providerId || input?.connection?.providerKey || 'custom'),
      label: String(input?.label || input?.displayName || input?.connection?.providerKey || 'Untitled'),
      baseUrl: input?.baseUrl ? String(input.baseUrl) : undefined,
      model: model || undefined,
      models,
      createdAt: now,
      updatedAt: now,
    };
    if (input && typeof input === 'object' && input.connection) {
      const conn = input.connection;
      cfg.providerId = String(conn.providerKey || conn.kind || cfg.providerId);
      if (conn.baseUrl) cfg.baseUrl = String(conn.baseUrl);
      if (conn.typeKey) cfg.typeKey = String(conn.typeKey);
      if (typeof input.apiKey === 'string' && input.apiKey) {
        cfg.hasApiKey = true;
      }
    }
    list.push(cfg);
    writeByokConfigs(list);
    syncProvidersIntoSettings(list);
    return cfg;
  });

  ipcMain.handle('byok:config-update', (_e, a, b) => {
    const list = readByokConfigs();
    let id, patch;
    if (a && typeof a === 'object' && !Array.isArray(a)) {
      id = a.id;
      patch = a.patch || a;
    } else {
      id = a;
      patch = b;
    }
    const cfg = list.find((c) => c.id === String(id));
    if (!cfg) return null;
    if (patch?.label !== undefined) cfg.label = String(patch.label);
    if (patch?.baseUrl !== undefined) cfg.baseUrl = String(patch.baseUrl);
    if (patch?.model !== undefined) cfg.model = String(patch.model);
    if (patch?.models !== undefined && Array.isArray(patch.models)) {
      cfg.models = patch.models.map((m) => (typeof m === 'string' ? m : (m && (m.model || m.id)) || '')).filter(Boolean);
    }
    if (patch?.providerId !== undefined) cfg.providerId = String(patch.providerId);
    cfg.updatedAt = Date.now();
    writeByokConfigs(list);
    syncProvidersIntoSettings(list);
    return cfg;
  });

  ipcMain.handle('byok:config-delete', (_e, id) => {
    const list = readByokConfigs();
    const idx = list.findIndex((c) => c.id === String(id));
    if (idx < 0) return false;
    list.splice(idx, 1);
    writeByokConfigs(list);
    syncProvidersIntoSettings(list);
    return true;
  });

  ipcMain.handle('byok:catalog-update-resolve', () => ({ providers: BYOK_PROVIDERS, at: Date.now() }));

  ipcMain.handle('chat-model-preference:get', () => readModelPreferences());

  ipcMain.handle('chat-model-preference:save', (_e, payload) => {
    const items = payload && Array.isArray(payload.preferences)
      ? payload.preferences
      : (payload && Array.isArray(payload) ? payload : []);
    const normalized = [];
    const seen = new Set();
    for (const raw of items) {
      const n = normalizePreference(raw);
      if (!n || seen.has(n.modelKey)) continue;
      seen.add(n.modelKey);
      normalized.push(n);
    }
    if (normalized.length === 0) throw new Error('模型设置请求无效。');
    writeModelPreferences(normalized);
    return normalized;
  });

  console.log('[minitok-bridge] local BYOK/model-pref fallbacks installed');
}

export function registerMinitokSystems() {
  console.log('[minitok-bridge] registering minitok systems');
  try {
    registerSettingsIpc();
    registerKeychainIpc();
    registerChatIpc();
    registerAgentIpc(() => workspaceState);
    console.log('[minitok-bridge] minitok systems registered');
  } catch (err) {
    console.error('[minitok-bridge] registration failed:', err);
  }
}

export function updateWorkspaceState(state) {
  workspaceState = state;
}

app.whenReady().then(() => {
  registerMinitokSystems();
  // Shell registers BYOK handlers during its own ready chain; wait one turn then replace.
  setTimeout(() => {
    try {
      installLocalByokFallbacks();
    } catch (err) {
      console.error('[minitok-bridge] BYOK fallback install failed:', err);
    }
  }, 0);
});
