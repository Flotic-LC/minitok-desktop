import { BrowserWindow, ipcMain, session } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ALLOWED_CHANNELS = new Set([
    'plugin-view:message',
    'settings:get',
    'files:list',
]);
const activeViews = new Map();
let counter = 0;
export function loadPluginManifest(pluginDir) {
    const manifestPath = path.join(pluginDir, 'plugin.json');
    if (!fs.existsSync(manifestPath))
        return null;
    try {
        const raw = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
        return {
            name: raw.name ?? 'Unknown Plugin',
            id: raw.id ?? path.basename(pluginDir),
            entrypoint: raw.entrypoint ?? 'index.html',
            permissions: Array.isArray(raw.permissions) ? raw.permissions : [],
            icon: raw.icon,
            description: raw.description,
            version: raw.version,
        };
    }
    catch {
        return null;
    }
}
export function openPluginView(parentWindow, pluginDir, manifest) {
    const id = `plugin-${++counter}`;
    const entryUrl = `file://${path.join(pluginDir, manifest.entrypoint)}`;
    const pluginSession = session.fromPartition(`persist:plugin-${manifest.id}`);
    const view = new BrowserWindow({
        parent: parentWindow,
        width: 480,
        height: 360,
        frame: false,
        resizable: true,
        minimizable: false,
        maximizable: false,
        webPreferences: {
            session: pluginSession,
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
            preload: path.join(__dirname, '..', 'preload', 'plugin-sandbox.cjs'),
        },
    });
    view.loadURL(entryUrl);
    const viewSession = { id, window: view, manifest };
    activeViews.set(id, viewSession);
    view.on('closed', () => {
        activeViews.delete(id);
        parentWindow.webContents.send('plugin-view:closed', id);
    });
    return id;
}
export function closePluginView(id) {
    const view = activeViews.get(id);
    if (!view)
        return false;
    view.window.close();
    activeViews.delete(id);
    return true;
}
export function sendToPluginView(id, message) {
    const view = activeViews.get(id);
    if (!view || view.window.isDestroyed())
        return false;
    view.window.webContents.send('plugin-view:message', message);
    return true;
}
export function registerPluginHostIpc(mainWindow) {
    ipcMain.handle('plugin-view:open', async (_e, opts) => {
        const manifest = loadPluginManifest(opts.pluginDir);
        if (!manifest)
            throw new Error('Invalid plugin manifest');
        return openPluginView(mainWindow, opts.pluginDir, manifest);
    });
    ipcMain.handle('plugin-view:close', async (_e, id) => {
        return closePluginView(id);
    });
    ipcMain.on('plugin-view:message', (_e, payload) => {
        if (payload.targetId) {
            sendToPluginView(payload.targetId, payload.data);
        }
        else {
            for (const [id] of activeViews) {
                sendToPluginView(id, payload.data);
            }
        }
    });
}
//# sourceMappingURL=plugin-host.js.map