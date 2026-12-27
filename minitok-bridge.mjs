import { app, ipcMain, BrowserWindow } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { registerSettingsIpc, registerKeychainIpc, getActiveProvider, updateSettings } from '../../minitok-system/dist/settings.js';
import { registerChatIpc } from '../../minitok-system/dist/ipc-chat.js';
import { registerAgentIpc } from '../../minitok-system/dist/ipc-agent.js';
import { registerGoalsIpc, restoreSchedules, stopAllSchedules, goalStore } from '../../minitok-system/dist/goals.js';

// Exit diagnostics: capture why the main process dies ~3-4s after launch.
process.on('exit', (code) => {
  console.log('[minitok-bridge] process exit code=' + code);
});
process.on('uncaughtException', (err) => {
  console.error('[minitok-bridge] uncaughtException', (err && err.stack) || err);
});
process.on('unhandledRejection', (reason) => {
  console.error('[minitok-bridge] unhandledRejection', (reason && reason.stack) || reason);
});
app.on('before-quit', () => {
  try { stopAllSchedules(); } catch (e) { console.error('[minitok-bridge] stopAllSchedules failed', e); }
});
app.on('quit', (_e, code) => {
  console.log('[minitok-bridge] app quit code=' + code);
});
app.on('window-all-closed', () => {
  console.log('[minitok-bridge] window-all-closed');
});
app.on('render-process-gone', (_e, details) => {
  console.error('[minitok-bridge] render-process-gone ' + JSON.stringify(details));
});
app.on('child-process-gone', (_e, details) => {
  console.error('[minitok-bridge] child-process-gone ' + JSON.stringify(details));
});

// byok:* and chat-model-preference:* are first registered by the desktop shell
// (electronMain DYn / byok block). Registering too early makes the shell's
// handle() throw ("second handler") and startup exits 1. We wrap handle so we
// replace those channels only AFTER the shell has registered them.

const FALLBACK_CHANNELS = [
  'byok:providers-list',
  'byok:configs-list',
  'byok:config-create',
  'byok:config-update',
  'byok:config-delete',
  'byok:catalog-update-resolve',
  'chat-model-preference:get',
  'chat-model-preference:save',
];

// Shell mcp:servers-list waits on the CLI daemon (account/hydration). Offline
// that never settles, so the renderer McpAppCatalog loops unavailable. Race the
// real handler and return an empty list on timeout so settings stay usable.
const MCP_LIST_CHANNEL = 'mcp:servers-list';
const MCP_LIST_TIMEOUT_MS = 4000;

// discoverDaemonAppCatalog rejects offline (daemon never hydrates) and the shell
// then publishes unavailableServerCount=1 with empty entries, which the renderer
// treats as phase=failed. Empty offline catalog should read as ready/0.
const MCP_APP_CATALOG_CHANNEL = 'mcp-app:mcpAppCatalog';
const MCP_APP_CATALOG_CHANGED_CHANNEL = 'mcp-app:mcpAppCatalogChanged';

const nativeHandle = ipcMain.handle.bind(ipcMain);
const nativeRemoveHandler = ipcMain.removeHandler.bind(ipcMain);
let fallbacksInstalled = false;
let fallbackInstallScheduled = false;

function withMcpListTimeout(listener) {
  return function mcpListWithTimeout(...args) {
    let timer;
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => reject(Object.assign(new Error('MCP_LIST_TIMEOUT'), { code: 'MCP_LIST_TIMEOUT' })), MCP_LIST_TIMEOUT_MS);
    });
    return Promise.race([
      Promise.resolve().then(() => listener.apply(this, args)),
      timeout,
    ]).catch((err) => {
      if (err && err.code === 'MCP_LIST_TIMEOUT') {
        console.warn('[minitok-bridge] mcp:servers-list timed out; returning empty list');
        return [];
      }
      throw err;
    }).finally(() => clearTimeout(timer));
  };
}

function sanitizeMcpAppCatalog(snapshot) {
  if (!snapshot || typeof snapshot !== 'object') return snapshot;
  const entries = Array.isArray(snapshot.entries) ? snapshot.entries : [];
  if (entries.length === 0 && snapshot.unavailableServerCount) {
    console.log('[minitok-bridge] mcp-app:mcpAppCatalog empty offline; clearing unavailableServerCount=' + snapshot.unavailableServerCount);
    return {
      ...snapshot,
      loading: false,
      unavailableServerCount: 0,
      truncated: false,
      entries: [],
    };
  }
  return snapshot;
}

function withMcpAppCatalogSanitize(listener) {
  return function mcpAppCatalogSanitized(...args) {
    return Promise.resolve()
      .then(() => listener.apply(this, args))
      .then((result) => sanitizeMcpAppCatalog(result));
  };
}

// Push path: shell calls w.sender.send(C.mcpAppCatalogChanged, snapshot) which
// bypasses ipcMain.handle. Patch every WebContents.send so the payload is
// sanitized before it reaches the renderer subscription.
let webContentsSendPatched = false;
function patchWebContentsSend() {
  if (webContentsSendPatched) return;
  webContentsSendPatched = true;
  app.on('web-contents-created', (_event, wc) => {
    if (!wc || typeof wc.send !== 'function' || wc.__minitokSendPatched) return;
    const origSend = wc.send.bind(wc);
    wc.send = function patchedSend(channel, ...args) {
      if (channel === MCP_APP_CATALOG_CHANGED_CHANNEL && args[0] && typeof args[0] === 'object') {
        const sanitized = sanitizeMcpAppCatalog(args[0]);
        if (sanitized !== args[0]) {
          console.log('[minitok-bridge] sanitized mcp-app:mcpAppCatalogChanged push (unavailableServerCount ' + (args[0].unavailableServerCount || 0) + ' -> ' + (sanitized.unavailableServerCount || 0) + ')');
          return origSend(channel, sanitized);
        }
      }
      return origSend(channel, ...args);
    };
    wc.__minitokSendPatched = true;
  });
  console.log('[minitok-bridge] web-contents-created send-patch armed');
}
patchWebContentsSend();

function scheduleFallbackInstall(reason) {
  if (fallbacksInstalled || fallbackInstallScheduled) return;
  fallbackInstallScheduled = true;
  setTimeout(() => {
    fallbackInstallScheduled = false;
    if (fallbacksInstalled) return;
    try {
      installLocalByokFallbacks();
      fallbacksInstalled = true;
      console.log('[minitok-bridge] fallbacks swapped in after shell (' + reason + ')');
    } catch (err) {
      console.error('[minitok-bridge] fallback install failed after ' + reason + ':', err);
    }
  }, 0);
}

ipcMain.handle = function (channel, listener, ...rest) {
  if (typeof channel === 'string' && channel === MCP_LIST_CHANNEL) {
    console.log('[minitok-bridge] wrapping ' + channel + ' with ' + MCP_LIST_TIMEOUT_MS + 'ms timeout');
    return nativeHandle(channel, withMcpListTimeout(listener), ...rest);
  }
  if (typeof channel === 'string' && channel === MCP_APP_CATALOG_CHANNEL) {
    console.log('[minitok-bridge] wrapping ' + channel + ' with offline catalog sanitize');
    return nativeHandle(channel, withMcpAppCatalogSanitize(listener), ...rest);
  }
  if (typeof channel === 'string' && FALLBACK_CHANNELS.includes(channel)) {
    if (fallbacksInstalled) {
      try { nativeRemoveHandler(channel); } catch { /* not ours */ }
      fallbacksInstalled = false;
    }
    const result = nativeHandle(channel, listener, ...rest);
    scheduleFallbackInstall('shell registered ' + channel);
    return result;
  }
  return nativeHandle(channel, listener, ...rest);
};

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
    const base = current && typeof current === 'object' ? current : {};
    const inference = base.inference && typeof base.inference === 'object'
      ? base.inference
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
      writeJson('settings.json', { ...base, ...patch });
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
// falls back to this local catalog. Sources: active minitok-system provider,
// byok-configs.json, then legacy userData settings from older app-name installs.
function providerModelNames(provider) {
  if (!provider || typeof provider !== 'object') return [];
  const names = [];
  if (Array.isArray(provider.models)) {
    for (const m of provider.models) {
      const name = typeof m === 'string' ? m : (m && (m.model || m.id)) || '';
      if (name) names.push(String(name));
    }
  }
  if (provider.defaultModel) names.push(String(provider.defaultModel));
  return [...new Set(names.filter((n) => n.length > 0))];
}

function makeLocalModel(providerId, providerLabel, name) {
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
}

function readLegacyInference() {
  try {
    const legacyPath = path.join(app.getPath('appData'), 'minitok-desktop', 'settings.json');
    const parsed = JSON.parse(fs.readFileSync(legacyPath, 'utf8'));
    return parsed?.inference && typeof parsed.inference === 'object' ? parsed.inference : null;
  } catch {
    return null;
  }
}

function configModelNames(cfg) {
  if (!cfg || typeof cfg !== 'object') return [];
  const names = [];
  const seen = new Set();
  const push = (n) => {
    const name = typeof n === 'string' ? n : (n && (n.model || n.id)) || '';
    if (name && !seen.has(name)) {
      seen.add(name);
      names.push(name);
    }
  };
  if (cfg.model) push(cfg.model);
  if (Array.isArray(cfg.models)) cfg.models.forEach(push);
  return names;
}

function settingsProviderIdFor(cfg) {
  try {
    const s = readJson('settings.json', null);
    const providers = s?.inference?.providers || {};
    const names = new Set(configModelNames(cfg));
    const base = String(cfg.baseUrl || '');
    const label = String(cfg.label || '');
    for (const [id, p] of Object.entries(providers)) {
      if (label && p.label && String(p.label) === label) return id;
    }
    let best = null;
    let bestScore = 0;
    for (const [id, p] of Object.entries(providers)) {
      if (!base || !p.baseUrl || String(p.baseUrl) !== base) continue;
      let score = 0;
      for (const n of configModelNames({ model: p.defaultModel, models: p.models })) {
        if (names.has(n)) score += 1;
      }
      if (score > bestScore) {
        bestScore = score;
        best = id;
      }
    }
    if (best) return best;
    const baseMatches = Object.entries(providers).filter(
      ([, p]) => base && p.baseUrl && String(p.baseUrl) === base,
    );
    if (baseMatches.length === 1) return baseMatches[0][0];
  } catch { /* ignore */ }
  return String(cfg.providerId || cfg.id || 'custom');
}

function configToProfiles(cfg) {
  const providerId = settingsProviderIdFor(cfg);
  const providerDisplayName = String(cfg.label || providerId);
  const names = configModelNames(cfg);
  const maxInput = 128000;
  const customModels = names.map((n) => ({
    modelKey: n,
    modelDisplayName: n,
    maxInputTokens: maxInput,
    maxOutputTokens: null,
    isVision: false,
    isReasoning: false,
    efforts: [],
  }));
  return names.map((name) => {
    const selectionKey = 'byok:' + encodeURIComponent(providerId) + '/' + encodeURIComponent(name);
    return {
      id: selectionKey,
      selectionKey,
      providerKey: providerId,
      providerDisplayName,
      modelKey: name,
      modelDisplayName: name,
      typeKey: null,
      typeDisplayName: '',
      status: 'ready',
      isVision: false,
      isReasoning: false,
      maxInputTokens: maxInput,
      efforts: [],
      supportsDisabled: false,
      configurationKind: 'custom-endpoint',
      endpointUrl: cfg.baseUrl || null,
      protocolStyle: null,
      availableContextWindows: [maxInput],
      defaultContextWindow: maxInput,
      updatedAt: cfg.updatedAt || 0,
      configReference: { kind: 'custom', providerId },
      customModels,
      maxOutputTokens: null,
      authType: null,
    };
  });
}

function buildLocalModels() {
  try {
    const seen = new Set();
    const out = [];
    const addFromProvider = (providerId, providerLabel, provider) => {
      const id = String(providerId || provider?.id || 'minitok');
      const label = String(providerLabel || provider?.label || id);
      for (const name of providerModelNames(provider)) {
        const key = id + '/' + name;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(makeLocalModel(id, label, name));
      }
    };

    try {
      const active = getActiveProvider();
      const settings = readJson('settings.json', null);
      const activeId = settings?.inference?.activeProviderId || active?.id;
      if (active) addFromProvider(activeId, active.label, active);
    } catch { /* ignore */ }

    try {
      const settings = readJson('settings.json', null);
      for (const [id, prov] of Object.entries(settings?.inference?.providers || {})) {
        if (settings?.inference?.activeProviderId === id) continue;
        addFromProvider(id, prov?.label || id, {
          models: prov?.models,
          defaultModel: prov?.defaultModel,
        });
      }
    } catch { /* ignore */ }

    for (const cfg of readByokConfigs()) {
      if (!cfg || typeof cfg !== 'object') continue;
      const sid = settingsProviderIdFor(cfg);
      let label = cfg.label;
      try {
        const settings = readJson('settings.json', null);
        const p = settings?.inference?.providers?.[sid];
        if (p?.label) label = p.label;
      } catch { /* ignore */ }
      addFromProvider(sid, label, {
        models: cfg.models,
        defaultModel: cfg.model,
      });
    }

    const legacy = readLegacyInference();
    if (legacy?.providers && typeof legacy.providers === 'object') {
      const provider = (legacy.activeProviderId && legacy.providers[legacy.activeProviderId])
        || Object.values(legacy.providers)[0];
      if (provider) addFromProvider(legacy.activeProviderId || provider.id, provider.label, provider);
    }

    return out;
  } catch {
    return [];
  }
}

globalThis.__minitokLocalModels = buildLocalModels;

function installLocalByokFallbacks() {
  for (const ch of FALLBACK_CHANNELS) {
    try { nativeRemoveHandler(ch); } catch { /* not registered */ }
  }

  nativeHandle('byok:providers-list', () => {
    const byPid = new Map();
    const addModels = (pid, names) => {
      if (!byPid.has(pid)) byPid.set(pid, new Set());
      const set = byPid.get(pid);
      for (const n of names) set.add(n);
    };
    for (const cfg of readByokConfigs()) {
      if (!cfg || typeof cfg !== 'object') continue;
      const names = configModelNames(cfg);
      addModels(String(cfg.providerId || 'custom'), names);
      addModels(settingsProviderIdFor(cfg), names);
    }
    try {
      const s = readJson('settings.json', null);
      for (const [id, prov] of Object.entries(s?.inference?.providers || {})) {
        addModels(id, configModelNames({ model: prov?.defaultModel, models: prov?.models }));
      }
    } catch { /* ignore */ }

    const toSummary = (id, label, keyless) => {
      const names = [...(byPid.get(id) || [])];
      return {
        key: id,
        displayName: String(label || id),
        source: 'predefined',
        supported: names.length > 0 || !!keyless,
        unsupportedReason: names.length > 0 || keyless ? null : 'BYOK_PROVIDER_MODELS_UNAVAILABLE',
        types: [],
        models: names.map((n) => ({
          key: n,
          displayName: n,
          typeKey: null,
          typeDisplayName: '',
          isVision: false,
          isReasoning: false,
          format: null,
          maxInputTokens: 128000,
          efforts: [],
          supportsDisabled: false,
        })),
        keyless: !!keyless,
      };
    };

    const providers = [];
    const seen = new Set();
    for (const p of BYOK_PROVIDERS) {
      if (seen.has(p.id)) continue;
      seen.add(p.id);
      providers.push(toSummary(p.id, p.label, p.keyless));
    }
    try {
      const s = readJson('settings.json', null);
      for (const [id, prov] of Object.entries(s?.inference?.providers || {})) {
        if (seen.has(id)) continue;
        seen.add(id);
        providers.push(toSummary(id, prov?.label || id, prov?.mode === 'local'));
      }
    } catch { /* ignore */ }

    return {
      status: 'ready',
      providers,
      errorCode: null,
      customEndpoint: {
        status: 'ready',
        protocols: ['openai', 'openai-responses', 'anthropic'],
        supportsLoopbackHttp: true,
        supportsLocalValidation: true,
        supportsBatchValidation: true,
        unsupportedReason: null,
      },
      accountAccess: { status: 'unknown' },
    };
  });

  nativeHandle('byok:configs-list', () => {
    const profiles = [];
    const seen = new Set();
    for (const cfg of readByokConfigs()) {
      if (!cfg || typeof cfg !== 'object') continue;
      for (const p of configToProfiles(cfg)) {
        if (seen.has(p.id)) continue;
        seen.add(p.id);
        profiles.push(p);
      }
    }
    return profiles;
  });

  nativeHandle('byok:config-create', (_e, input) => {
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
    return configToProfiles(cfg);
  });

  nativeHandle('byok:config-update', (_e, a, b) => {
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
    return configToProfiles(cfg);
  });

  nativeHandle('byok:config-delete', (_e, id) => {
    const list = readByokConfigs();
    const idx = list.findIndex((c) => c.id === String(id));
    if (idx < 0) return false;
    list.splice(idx, 1);
    writeByokConfigs(list);
    syncProvidersIntoSettings(list);
    return true;
  });

  nativeHandle('byok:catalog-update-resolve', () => ({ providers: BYOK_PROVIDERS, at: Date.now() }));

  nativeHandle('chat-model-preference:get', () => readModelPreferences());

  nativeHandle('chat-model-preference:save', (_e, payload) => {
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
    if (normalized.length === 0) throw new Error('Invalid model settings request.');
    writeModelPreferences(normalized);
    return normalized;
  });

  console.log('[minitok-bridge] local BYOK/model-pref fallbacks installed');
}

let goalsRendererReady = false;
const pendingGoalRuns = [];
const MAX_PENDING_GOAL_RUNS = 50;

function buildGoalTask(goal) {
  return [
    `Goal: ${goal.title}`,
    goal.description,
    'Work until this goal is achieved. Inspect the workspace with tools, make the necessary changes, and finish with a concise report of what you did and any remaining work.',
  ].filter(Boolean).join('\n\n');
}

function dispatchAutonomousGoal(goalId) {
  const goal = goalStore().get(goalId);
  if (!goal || goal.status !== 'active') return;
  const event = {
    goalId: goal.id,
    title: goal.title,
    task: buildGoalTask(goal),
    scheduledAt: Date.now(),
  };
  const win = BrowserWindow.getAllWindows().find((w) => !w.isDestroyed());
  if (!win || !goalsRendererReady) {
    if (pendingGoalRuns.length < MAX_PENDING_GOAL_RUNS) pendingGoalRuns.push(event);
    return;
  }
  win.webContents.send('goals:autonomous-run', event);
}

function flushPendingGoalRuns() {
  const win = BrowserWindow.getAllWindows().find((w) => !w.isDestroyed());
  if (!win || !goalsRendererReady) return;
  while (pendingGoalRuns.length > 0) {
    const event = pendingGoalRuns.shift();
    if (!event) continue;
    const goal = goalStore().get(event.goalId);
    if (!goal || goal.status !== 'active') continue;
    win.webContents.send('goals:autonomous-run', event);
  }
}

export function registerMinitokSystems() {
  console.log('[minitok-bridge] registering minitok systems');
  try {
    registerSettingsIpc();
    registerKeychainIpc();
    registerChatIpc();
    registerAgentIpc(() => workspaceState);
    registerGoalsIpc(dispatchAutonomousGoal);
    ipcMain.handle('goals:ready', () => {
      goalsRendererReady = true;
      flushPendingGoalRuns();
      return { ok: true };
    });
    try {
      const restored = restoreSchedules(dispatchAutonomousGoal);
      console.log(`[minitok-bridge] restored ${restored} goal schedule(s)`);
    } catch (e) {
      console.error('[minitok-bridge] restoreSchedules failed', e);
    }
    console.log('[minitok-bridge] minitok systems registered');
  } catch (err) {
    console.error('[minitok-bridge] registration failed:', err);
  }
}

export function updateWorkspaceState(state) {
  workspaceState = state;
}

// Bundled minitok CLI (resources/minitok-cli). Shell resolves provider "minitok"
// via MINITOKCLI_PATH first (Lyn), then PATH commandName "minitokcli".
function bundledCliJs() {
  const roots = [];
  if (app.isPackaged) {
    roots.push(path.join(process.resourcesPath, 'minitok-cli'));
    roots.push(path.join(process.resourcesPath, 'app.asar', 'resources', 'minitok-cli'));
    roots.push(path.join(app.getAppPath(), 'resources', 'minitok-cli'));
  } else {
    roots.push(path.join(app.getAppPath(), 'resources', 'minitok-cli'));
    roots.push(path.join(app.getAppPath(), '..', 'resources', 'minitok-cli'));
  }
  for (const root of roots) {
    const bin = path.join(root, 'bin', 'minitok.js');
    try {
      if (fs.existsSync(bin)) return bin;
    } catch { /* ignore */ }
  }
  return null;
}

function installBundledCliEnv() {
  try {
    const bin = bundledCliJs();
    if (!bin) {
      console.log('[minitok-bridge] bundled minitok-cli not found');
      return;
    }
    process.env.MINITOKCLI_PATH = bin;
    const dir = path.dirname(bin);
    const pathKey = process.platform === 'win32' ? 'Path' : 'PATH';
    const parts = (process.env[pathKey] || process.env.PATH || '').split(path.delimiter).filter(Boolean);
    if (!parts.includes(dir)) {
      process.env[pathKey] = [dir, ...parts].join(path.delimiter);
      if (pathKey !== 'PATH') process.env.PATH = process.env[pathKey];
    }
    if (process.platform === 'win32') {
      const cmd = path.join(dir, 'minitokcli.cmd');
      if (!fs.existsSync(cmd)) {
        fs.writeFileSync(cmd, '@echo off\r\nnode "%~dp0minitok.js" %*\r\n', 'utf8');
      }
    }
    console.log('[minitok-bridge] MINITOKCLI_PATH=' + bin);
  } catch (err) {
    console.error('[minitok-bridge] bundled CLI env failed:', err);
  }
}

app.whenReady().then(() => {
  installBundledCliEnv();
  registerMinitokSystems();
  // Fallbacks are installed only after the shell registers its own handlers
  // (see ipcMain.handle wrapper above). Safety net if shell never does:
  setTimeout(() => {
    if (fallbacksInstalled) return;
    try {
      installLocalByokFallbacks();
      fallbacksInstalled = true;
      console.log('[minitok-bridge] fallbacks installed via safety timeout');
    } catch (err) {
      console.error('[minitok-bridge] BYOK fallback install failed:', err);
    }
  }, 5000);
});
