import { app, ipcMain } from 'electron';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { storeApiKey, retrieveApiKey, deleteApiKey } from './keychain.js';
const DEFAULTS = {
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
    dynamicIsland: true,
    dynamicIslandAutoHideMs: 2000,
    companionActivity: false,
    companionActivityWidth: 320,
    onboardingCompleted: false,
    earnedStickers: [],
};
let cache = null;
function settingsFile() {
    return path.join(app.getPath('userData'), 'settings.json');
}
function migrateLegacy(parsed) {
    const base = { ...DEFAULTS, ...parsed };
    if (!base.inference) {
        base.inference = { activeProviderId: '', providers: {} };
    }
    if (!base.inference.providers) {
        base.inference.providers = {};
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
        }
        else if (legacyUrl && legacyUrl !== DEFAULTS.ollamaUrl) {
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
function clampNum(v, fallback, min, max) {
    const n = typeof v === 'number' && Number.isFinite(v) ? v : fallback;
    return Math.min(max, Math.max(min, Math.round(n)));
}
function clampPercent(v, fallback) {
    return clampNum(v, fallback, 50, 200);
}
export function getSettings() {
    if (!cache) {
        try {
            const parsed = JSON.parse(fs.readFileSync(settingsFile(), 'utf-8'));
            cache = migrateLegacy(parsed);
        }
        catch {
            cache = { ...DEFAULTS };
        }
    }
    return { ...cache };
}
export function updateSettings(patch) {
    const next = { ...getSettings(), ...patch };
    if (patch.inference) {
        next.inference = { ...getSettings().inference, ...patch.inference };
        if (patch.inference.providers) {
            next.inference.providers = { ...patch.inference.providers };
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
    }
    catch { /* ignore write errors */ }
    return { ...next };
}
export function getActiveProvider() {
    const s = getSettings();
    return s.inference.providers[s.inference.activeProviderId] ?? null;
}
export function getProviderForRole(role) {
    const s = getSettings();
    const roleProviderId = s.inference.roleProviders?.[role];
    let provider;
    if (roleProviderId && s.inference.providers[roleProviderId]) {
        provider = s.inference.providers[roleProviderId];
    } else {
        provider = getActiveProvider();
    }
    // Bridge: use roleModels from localStorage sync
    const roleModel = s.inference.roleModels?.[role];
    if (roleModel && provider) {
        const modelName = extractModelFromKey(roleModel);
        if (modelName) {
            return { ...provider, defaultModel: modelName };
        }
    }
    return provider;
}
function extractModelFromKey(key) {
    const m = String(key).match(/^byok:[^/]+\/(.+)$/);
    return m ? decodeURIComponent(m[1]) : key;
}
function extractProviderFromKey(key) {
    const m = String(key).match(/^byok:([^/]+)\//);
    return m ? decodeURIComponent(m[1]) : '';
}
function cliConfigFile() {
    if (process.env.APPDATA)
        return path.join(process.env.APPDATA, 'minitok', 'config.yml');
    return path.join(os.homedir(), '.config', 'minitok', 'config.yml');
}
// Mirror roleModels into the CLI global config so pipeline roleOpts picks up
// the same assignments the desktop Settings UI writes to localStorage.
function syncCliRoleModels(roleModels) {
    const file = cliConfigFile();
    let text;
    try {
        text = fs.readFileSync(file, 'utf-8');
    }
    catch {
        return;
    }
    const roles = ['plan', 'review', 'work', 'intel'];
    const lines = text.split(/\r?\n/);
    let start = lines.findIndex((l) => /^roles:\s*$/.test(l));
    const block = [];
    for (const role of roles) {
        const key = roleModels?.[role];
        if (!key)
            continue;
        const provider = extractProviderFromKey(key);
        const model = extractModelFromKey(key);
        if (!model)
            continue;
        block.push(`  ${role}: { provider: ${provider}, model: ${model} }`);
    }
    if (block.length === 0)
        return;
    if (start >= 0) {
        let end = start + 1;
        while (end < lines.length && (/^\s/.test(lines[end]) || lines[end].trim() === ''))
            end++;
        lines.splice(start, end - start, 'roles:', ...block);
    }
    else {
        if (lines.length && lines[lines.length - 1].trim() !== '')
            lines.push('');
        lines.push('roles:', ...block);
    }
    fs.writeFileSync(file, lines.join('\n'), 'utf-8');
}
export function registerSettingsIpc() {
    ipcMain.handle('settings:get', () => ({
        ...getSettings(),
        envOverride: process.env.MINITOK_OLLAMA_URL ?? null,
    }));
    ipcMain.handle('settings:set', (_e, patch) => updateSettings(patch ?? {}));
    // Bridge: sync roleModels from renderer localStorage
    ipcMain.handle('roleModels:sync', (_e, roleModels) => {
        const s = getSettings();
        const next = { ...s, inference: { ...s.inference, roleModels } };
        cache = next;
        try {
            fs.mkdirSync(path.dirname(settingsFile()), { recursive: true });
            fs.writeFileSync(settingsFile(), JSON.stringify(next, null, 2), 'utf-8');
        } catch {}
        try {
            syncCliRoleModels(roleModels);
        } catch {}
        return { ok: true };
    });
}
export function registerKeychainIpc() {
    ipcMain.handle('keychain:store', async (_e, providerId, apiKey) => {
        if (typeof providerId !== 'string' || !providerId.trim())
            throw new Error('providerId required');
        if (typeof apiKey !== 'string')
            throw new Error('apiKey must be string');
        return storeApiKey(providerId.trim(), apiKey);
    });
    ipcMain.handle('keychain:retrieve', async (_e, providerId) => {
        if (typeof providerId !== 'string' || !providerId.trim())
            return null;
        return retrieveApiKey(providerId.trim());
    });
    ipcMain.handle('keychain:delete', async (_e, providerId) => {
        if (typeof providerId !== 'string' || !providerId.trim())
            return false;
        return deleteApiKey(providerId.trim());
    });
}
//# sourceMappingURL=settings.js.map