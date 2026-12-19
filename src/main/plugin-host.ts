import { BrowserWindow, ipcMain, session, nativeTheme } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface PluginManifest {
  name: string;
  id: string;
  entrypoint: string;
  permissions: string[];
  icon?: string;
  description?: string;
  version?: string;
}

const ALLOWED_CHANNELS = new Set([
  'plugin-view:message',
  'settings:get',
  'files:list',
]);

interface PluginViewSession {
  id: string;
  window: BrowserWindow;
  manifest: PluginManifest;
}

const activeViews = new Map<string, PluginViewSession>();
let counter = 0;

export function loadPluginManifest(pluginDir: string): PluginManifest | null {
  const manifestPath = path.join(pluginDir, 'plugin.json');
  if (!fs.existsSync(manifestPath)) return null;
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
  } catch {
    return null;
  }
}

export function openPluginView(
  parentWindow: BrowserWindow,
  pluginDir: string,
  manifest: PluginManifest,
): string {
  const id = `plugin-${++counter}`;
  const entryUrl = `file://${path.join(pluginDir, manifest.entrypoint)}`;

  const pluginSession = session.fromPartition(`persist:plugin-${manifest.id}`);

  const view = new BrowserWindow({
    parent: parentWindow,
    width: 480,
    height: 360,
    frame: false,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#1c1c1e' : '#ffffff',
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

  const viewSession: PluginViewSession = { id, window: view, manifest };
  activeViews.set(id, viewSession);

  view.on('closed', () => {
    activeViews.delete(id);
    parentWindow.webContents.send('plugin-view:closed', id);
  });

  return id;
}

export function closePluginView(id: string): boolean {
  const view = activeViews.get(id);
  if (!view) return false;
  view.window.close();
  activeViews.delete(id);
  return true;
}

export function sendToPluginView(id: string, message: unknown): boolean {
  const view = activeViews.get(id);
  if (!view || view.window.isDestroyed()) return false;
  view.window.webContents.send('plugin-view:message', message);
  return true;
}

export function registerPluginHostIpc(mainWindow: BrowserWindow): void {
  ipcMain.handle('plugin-view:open', async (_e, opts: { pluginDir: string }) => {
    const manifest = loadPluginManifest(opts.pluginDir);
    if (!manifest) throw new Error('Invalid plugin manifest');
    return openPluginView(mainWindow, opts.pluginDir, manifest);
  });

  ipcMain.handle('plugin-view:close', async (_e, id: string) => {
    return closePluginView(id);
  });

  ipcMain.on('plugin-view:message', (_e, payload: { targetId?: string; data: unknown }) => {
    if (payload.targetId) {
      sendToPluginView(payload.targetId, payload.data);
    } else {
      for (const [id] of activeViews) {
        sendToPluginView(id, payload.data);
      }
    }
  });
}
