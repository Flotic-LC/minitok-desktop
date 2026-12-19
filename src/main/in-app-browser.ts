import { BrowserWindow, ipcMain, session, nativeTheme } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import { app } from 'electron';

const ALLOWED_DOMAINS = new Set([
  'localhost',
  '127.0.0.1',
  'github.com',
  'stackoverflow.com',
  'developer.mozilla.org',
  'www.electronjs.org',
]);

interface BrowserState {
  url: string;
  title: string;
  canGoBack: boolean;
  canGoForward: boolean;
  isLoading: boolean;
}

let browserView: BrowserWindow | null = null;
let parentWindow: BrowserWindow | null = null;

function isAllowedUrl(urlStr: string): boolean {
  try {
    const u = new URL(urlStr);
    if (u.protocol === 'file:') return true;
    return ALLOWED_DOMAINS.has(u.hostname);
  } catch {
    return false;
  }
}

function sendState(): void {
  if (!parentWindow || parentWindow.isDestroyed()) return;
  const wc = browserView?.webContents;
  const state: BrowserState = {
    url: wc?.getURL() ?? '',
    title: wc?.getTitle() ?? '',
    canGoBack: wc?.canGoBack() ?? false,
    canGoForward: wc?.canGoForward() ?? false,
    isLoading: wc?.isLoading() ?? false,
  };
  parentWindow.webContents.send('browser:state', state);
}

export function registerInAppBrowserIpc(mainWindow: BrowserWindow): void {
  parentWindow = mainWindow;

  ipcMain.handle('browser:navigate', async (_e, url: string) => {
    if (!isAllowedUrl(url)) {
      return { ok: false, error: `Domain not allowed: ${url}` };
    }
    if (!browserView || browserView.isDestroyed()) {
      const ses = session.fromPartition('persist:in-app-browser');
      browserView = new BrowserWindow({
        parent: mainWindow,
        width: 900,
        height: 700,
        show: false,
        backgroundColor: nativeTheme.shouldUseDarkColors ? '#1c1c1e' : '#ffffff',
        webPreferences: {
          session: ses,
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: true,
        },
      });
      browserView.on('closed', () => {
        browserView = null;
        sendState();
      });
      browserView.webContents.on('did-navigate', () => sendState());
      browserView.webContents.on('did-navigate-in-page', () => sendState());
      browserView.webContents.on('page-title-updated', () => sendState());
      browserView.webContents.on('did-start-loading', () => sendState());
      browserView.webContents.on('did-stop-loading', () => sendState());
    }
    await browserView.loadURL(url);
    browserView.show();
    sendState();
    return { ok: true };
  });

  ipcMain.handle('browser:back', async () => {
    if (browserView && !browserView.isDestroyed() && browserView.webContents.canGoBack()) {
      browserView.webContents.goBack();
    }
    sendState();
  });

  ipcMain.handle('browser:forward', async () => {
    if (browserView && !browserView.isDestroyed() && browserView.webContents.canGoForward()) {
      browserView.webContents.goForward();
    }
    sendState();
  });

  ipcMain.handle('browser:reload', async () => {
    if (browserView && !browserView.isDestroyed()) {
      browserView.webContents.reload();
    }
    sendState();
  });
}
