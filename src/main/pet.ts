import { app, BrowserWindow, ipcMain, Menu, screen } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { getSettings, updateSettings, onSettingsUpdated, type AppSettings } from './settings.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const isDev = !app.isPackaged;
const DEV_RENDERER_URL = 'http://localhost:5173';
const builtRenderer = path.join(__dirname, '..', 'renderer', 'index.html');
const useBuilt = !isDev || fs.existsSync(builtRenderer);

let petWindow: BrowserWindow | null = null;
let petDrag: { cursorX: number; cursorY: number; winX: number; winY: number } | null = null;
let lastPetStatus: Record<string, unknown> | null = null;
let lastPetStatusSenderId: number | null = null;
const petReports = new Map<number, Record<string, unknown>>();
const petReportWatchers = new Set<number>();
let petBubbleExtra = 0;
let petBaseBounds: Electron.Rectangle | null = null;
const PET_WIN_WIDTH = 240;
const PET_WIN_HEIGHT = 150;
const PET_BUBBLE_HEIGHT = 38;
const PET_BUBBLE_GAP = 6;
const PET_BUBBLE_HEADROOM = 32;

interface PetSessionStatus {
  id: string;
  title: string;
  phase: 'thinking' | 'streaming' | 'tool';
  summary: string;
  at: number;
}
// 'floating' (Electron's default level) makes it park the window behind the
// taskbar, which drops WS_EX_TOPMOST when the taskbar itself is not topmost.
const PET_TOPMOST_LEVEL = 'screen-saver';

function clampPetPosition(
  x: number,
  y: number,
  width: number = PET_WIN_WIDTH,
  height: number = PET_WIN_HEIGHT
): { x: number; y: number } {
  const primary = screen.getPrimaryDisplay();
  const cx = x + width / 2;
  const cy = y + height / 2;
  const display = screen.getAllDisplays().find((d) => (
    cx >= d.workArea.x && cx < d.workArea.x + d.workArea.width
    && cy >= d.workArea.y && cy < d.workArea.y + d.workArea.height
  )) ?? primary;
  const wa = display.workArea;
  return {
    x: Math.min(Math.max(Math.round(x), wa.x), Math.max(wa.x, wa.x + wa.width - width)),
    y: Math.min(Math.max(Math.round(y), wa.y), Math.max(wa.y, wa.y + wa.height - height)),
  };
}

function defaultPetPosition(): { x: number; y: number } {
  const wa = screen.getPrimaryDisplay().workArea;
  return { x: wa.x + wa.width - PET_WIN_WIDTH - 24, y: wa.y + wa.height - PET_WIN_HEIGHT - 24 };
}

function petWindowState(): { open: boolean; alwaysOnTop: boolean; visible: boolean; bounds: Electron.Rectangle | null } {
  const win = livePetWindow();
  if (!win) return { open: false, alwaysOnTop: false, visible: false, bounds: null };
  return { open: true, alwaysOnTop: win.isAlwaysOnTop(), visible: win.isVisible(), bounds: win.getBounds() };
}

function livePetWindow(): BrowserWindow | null {
  if (!petWindow || petWindow.isDestroyed()) return null;
  try {
    if (!petWindow.webContents || petWindow.webContents.isDestroyed()) return null;
  } catch {
    return null;
  }
  return petWindow;
}

function applyPetAlwaysOnTop(): void {
  const win = livePetWindow();
  if (!win) return;
  const keep = getSettings().desktopPetKeepOnTop !== false;
  if (keep) win.setAlwaysOnTop(true, PET_TOPMOST_LEVEL);
  else win.setAlwaysOnTop(false);
}

function petSessionsFromReports(): PetSessionStatus[] {
  const out: PetSessionStatus[] = [];
  for (const [senderId, status] of petReports) {
    const rows = Array.isArray(status.sessions) ? status.sessions : [];
    if (rows.length === 0) {
      if (status.agentRunning !== true) continue;
      const phase: PetSessionStatus['phase'] =
        status.phase === 'thinking' ? 'thinking' : status.phase === 'tool' ? 'tool' : 'streaming';
      const tool = typeof status.message === 'string' && status.message ? status.message : '도구';
      out.push({
        id: `${senderId}:legacy`,
        title: '현재 작업',
        phase,
        summary: phase === 'thinking' ? '생각 중…' : phase === 'tool' ? `${tool} 실행 중…` : '작성 중…',
        at: typeof status.at === 'number' && Number.isFinite(status.at) ? status.at : Date.now(),
      });
      continue;
    }
    for (const raw of rows) {
      if (!raw || typeof raw !== 'object') continue;
      const row = raw as Record<string, unknown>;
      const phase =
        row.phase === 'thinking' || row.phase === 'tool' || row.phase === 'streaming' ? row.phase : 'idle';
      if (phase === 'idle') continue;
      const summary = typeof row.summary === 'string' ? row.summary.trim() : '';
      if (!summary) continue;
      const title = typeof row.title === 'string' && row.title.trim() ? row.title.trim() : '현재 작업';
      const rawId = typeof row.id === 'string' && row.id ? row.id : 'default';
      out.push({
        id: `${senderId}:${rawId}`,
        title,
        phase,
        summary,
        at: typeof row.at === 'number' && Number.isFinite(row.at) ? row.at : Date.now(),
      });
    }
  }
  out.sort((a, b) => a.at - b.at);
  return out;
}

function petStatusPayload(): Record<string, unknown> {
  return { ...(lastPetStatus ?? {}), sessions: petSessionsFromReports() };
}

function petBubbleExtraHeight(count: number): number {
  if (count <= 0) return 0;
  return Math.max(0, count * PET_BUBBLE_HEIGHT + (count - 1) * PET_BUBBLE_GAP - PET_BUBBLE_HEADROOM);
}

function ensurePetBaseBounds(): Electron.Rectangle | null {
  const win = livePetWindow();
  if (!win) return null;
  if (!petBaseBounds) {
    const current = win.getBounds();
    petBaseBounds = {
      x: current.x,
      y: current.y + petBubbleExtra,
      width: current.width,
      height: Math.max(PET_WIN_HEIGHT, current.height - petBubbleExtra),
    };
  }
  return petBaseBounds;
}

function applyPetSurfaceBounds(): void {
  const win = livePetWindow();
  if (!win) return;
  const base = ensurePetBaseBounds();
  if (!base) return;
  // Pass the stored base size on every call: Windows/Electron at fractional
  // scaling inflates bounds by 1 DIP when fed the previous inflated size.
  win.setBounds({
    x: base.x,
    y: base.y - petBubbleExtra,
    width: base.width,
    height: base.height + petBubbleExtra,
  });
}

function applyPetBubbleHeight(count: number): void {
  const nextExtra = petBubbleExtraHeight(count);
  if (!livePetWindow() || !ensurePetBaseBounds()) {
    petBubbleExtra = 0;
    petBaseBounds = null;
    return;
  }
  if (nextExtra === petBubbleExtra) return;
  petBubbleExtra = nextExtra;
  applyPetSurfaceBounds();
}

function pushPetStatus(force = false): void {
  const payload = petStatusPayload();
  const sessions = Array.isArray(payload.sessions) ? payload.sessions.length : 0;
  applyPetBubbleHeight(sessions);
  const win = livePetWindow();
  if (!win) return;
  try {
    if (force || !win.webContents.isLoading()) win.webContents.send('pet:status', payload);
  } catch {
    /* window closing */
  }
}

function watchPetReportSender(sender: Electron.WebContents): void {
  if (petReportWatchers.has(sender.id)) return;
  petReportWatchers.add(sender.id);
  sender.once('destroyed', () => {
    petReportWatchers.delete(sender.id);
    petReports.delete(sender.id);
    if (lastPetStatusSenderId === sender.id) {
      lastPetStatus = null;
      lastPetStatusSenderId = null;
    }
    pushPetStatus();
  });
}

function createPetWindow(): void {
  if (livePetWindow()) return;
  const s = getSettings();
  if (s.desktopPet !== true) return;
  petBubbleExtra = 0;
  petBaseBounds = null;
  const hasPos = typeof s.desktopPetX === 'number' && typeof s.desktopPetY === 'number';
  const fallback = defaultPetPosition();
  const pos = clampPetPosition(hasPos ? s.desktopPetX! : fallback.x, hasPos ? s.desktopPetY! : fallback.y);
  const win = new BrowserWindow({
    width: PET_WIN_WIDTH, height: PET_WIN_HEIGHT, x: pos.x, y: pos.y,
    title: 'minitok pet',
    frame: false, transparent: true, backgroundColor: '#00000000',
    hasShadow: false, resizable: false, movable: true,
    minimizable: false, maximizable: false, fullscreenable: false,
    skipTaskbar: true, show: false,
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'index.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: false,
      backgroundThrottling: false,
    },
  });
  petWindow = win;
  applyPetAlwaysOnTop();
  if (process.platform !== 'win32') {
    try { win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true }); } catch { /* unsupported platform */ }
  }
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e, url) => {
    const allowed = isDev && !useBuilt ? url.startsWith(DEV_RENDERER_URL) : url.startsWith('file://');
    if (!allowed) e.preventDefault();
  });
  win.once('ready-to-show', () => {
    if (win.isDestroyed()) return;
    win.showInactive();
    applyPetAlwaysOnTop();
  });
  win.on('show', () => { applyPetAlwaysOnTop(); });
  win.webContents.on('did-finish-load', () => {
    if (win.isDestroyed()) return;
    win.webContents.send('pet:settings', { desktopPetSizePercent: getSettings().desktopPetSizePercent });
    pushPetStatus(true);
  });
  win.on('closed', () => {
    if (petWindow === win) {
      petWindow = null;
      petDrag = null;
      petBubbleExtra = 0;
      petBaseBounds = null;
    }
  });
  if (isDev && !useBuilt) void win.loadURL(`${DEV_RENDERER_URL}?surface=pet`);
  else void win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'), { query: { surface: 'pet' } });
}

export function syncPetWindow(s: AppSettings = getSettings()): void {
  if (s.desktopPet === true) {
    createPetWindow();
    const win = livePetWindow();
    if (win) {
      applyPetAlwaysOnTop();
      try {
        if (!win.webContents.isLoading()) {
          win.webContents.send('pet:settings', { desktopPetSizePercent: s.desktopPetSizePercent });
        }
      } catch {
        /* window closing */
      }
    }
    return;
  }
  petDrag = null;
  const win = livePetWindow();
  if (win) win.close();
}

export function handleMainWindowClosed(): void {
  petDrag = null;
  if (livePetWindow()) petWindow?.close();
}

export function registerPetIpc(): void {
  onSettingsUpdated((s) => syncPetWindow(s));
  ipcMain.on('pet:status-report', (event, status: unknown) => {
    watchPetReportSender(event.sender);
    const senderId = event.sender.id;
    if (status && typeof status === 'object') {
      lastPetStatus = status as Record<string, unknown>;
      lastPetStatusSenderId = senderId;
      petReports.set(senderId, lastPetStatus);
    } else {
      petReports.delete(senderId);
      if (lastPetStatusSenderId === senderId) {
        lastPetStatus = null;
        lastPetStatusSenderId = null;
      }
    }
    pushPetStatus();
  });
  ipcMain.on('pet:drag-start', () => {
    if (!livePetWindow()) return;
    const base = ensurePetBaseBounds();
    if (!base) return;
    const cursor = screen.getCursorScreenPoint();
    petDrag = { cursorX: cursor.x, cursorY: cursor.y, winX: base.x, winY: base.y };
  });
  ipcMain.on('pet:drag-move', () => {
    if (!livePetWindow() || !petDrag) return;
    const base = ensurePetBaseBounds();
    if (!base) return;
    const cursor = screen.getCursorScreenPoint();
    const next = clampPetPosition(
      petDrag.winX + (cursor.x - petDrag.cursorX),
      petDrag.winY + (cursor.y - petDrag.cursorY) - petBubbleExtra,
      base.width,
      base.height + petBubbleExtra
    );
    petBaseBounds = { ...base, x: next.x, y: next.y + petBubbleExtra };
    applyPetSurfaceBounds();
  });
  ipcMain.on('pet:drag-end', () => {
    petDrag = null;
    if (!livePetWindow()) return;
    const base = ensurePetBaseBounds();
    if (!base) return;
    updateSettings({ desktopPetX: base.x, desktopPetY: base.y });
  });
  ipcMain.handle('pet:window-state', () => petWindowState());
  ipcMain.on('pet:context-menu', () => {
    const win = livePetWindow();
    if (!win) return;
    const keepOnTop = getSettings().desktopPetKeepOnTop !== false;
    const template: Electron.MenuItemConstructorOptions[] = [
      {
        label: '유지하기',
        type: 'checkbox',
        checked: keepOnTop,
        click: (item) => {
          updateSettings({ desktopPetKeepOnTop: item.checked });
          applyPetAlwaysOnTop();
        },
      },
      {
        label: '숨기기',
        click: () => {
          updateSettings({ desktopPet: false });
        },
      },
    ];
    const menu = Menu.buildFromTemplate(template);
    menu.popup({ window: win });
  });
}
