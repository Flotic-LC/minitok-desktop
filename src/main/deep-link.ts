import { app, ipcMain } from 'electron';

const PROTOCOL = 'minitok';

export interface DeepLinkAction {
  action: string;
  payload: Record<string, string>;
}

function parseUrl(raw: string): DeepLinkAction | null {
  try {
    const u = new URL(raw);
    if (u.protocol !== `${PROTOCOL}:`) return null;
    // minitok://<action>?k=v  or  minitok://open?path=...
    const action = (u.hostname || u.pathname.replace(/^\//, '') || 'open').toLowerCase();
    const payload: Record<string, string> = {};
    u.searchParams.forEach((v, k) => { payload[k] = v; });
    return { action, payload };
  } catch {
    return null;
  }
}

let pending: DeepLinkAction | null = null;

function handle(raw: string): void {
  const parsed = parseUrl(raw);
  if (!parsed) return;
  pending = parsed;
  // deliver to renderer if ready, else keep for bootstrap
  const { BrowserWindow } = require('electron') as typeof import('electron');
  const win = BrowserWindow.getAllWindows().find((w) => !w.isDestroyed());
  if (win) {
    win.webContents.send('deep-link:action-changed', parsed);
    pending = null;
  }
}

export function registerDeepLink(): void {
  try {
    app.setAsDefaultProtocolClient(PROTOCOL);
  } catch { /* dev / unsupported */ }

  // Windows: argv may contain the deep link
  const fromArgv = process.argv.find((a) => a.startsWith(`${PROTOCOL}://`));
  if (fromArgv) handle(fromArgv);

  app.on('open-url', (e, url) => { e.preventDefault(); handle(url); });

  ipcMain.handle('deep-link:action-get', () => {
    const a = pending;
    pending = null;
    return a;
  });
  ipcMain.handle('deep-link:action-decide', (_e, decision: 'accept' | 'ignore') => {
    if (decision === 'ignore') pending = null;
    return true;
  });
}
