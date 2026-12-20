import { app, BrowserWindow, ipcMain, shell, Tray, Menu, nativeImage, dialog, session, nativeTheme, screen } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function rmR(p: string, opts: { recursive?: boolean; force?: boolean } = { recursive: true, force: true }): void {
  const delays = [100, 300, 700, 1500, 3000];
  for (let i = 0; i <= delays.length; i++) {
    try {
      fs.rmSync(p, opts);
      return;
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code;
      if (i === delays.length || (code !== 'EPERM' && code !== 'EBUSY')) {
        console.warn('[rmR] cleanup failed (non-fatal):', p, code);
        return;
      }
      const sab = new Int32Array(new SharedArrayBuffer(4));
      Atomics.wait(sab, 0, 0, delays[i]);
    }
  }
}
import { registerChatIpc } from './ipc-chat.js';
import { McpRegistry } from './mcp/registry.js';
import { McpHostClient } from './mcp/host-client.js';

let mcpHostRef: McpHostClient | null = null;
import { registerSearchIpc } from './ipc-search.js';
import { registerAgentIpc, executeAgentTool } from './ipc-agent.js';
import { registerEvolutionIpc } from './ipc-evolution.js';
import { discoverSkills, readSkillDetail, readSkillReference, registerSkillsIpc } from './skills.js';
import { MemoryStore, buildMemoryPrompt, registerMemoryIpc } from './memory.js';
import {
  generateCommitMessage,
  gitBranches,
  gitCheckout,
  gitCreateBranch,
  gitDiff,
  gitFileAtHead,
  gitRevertFile,
  gitStage,
  gitStatus,
  gitUnstage,
  registerGitIpc,
} from './git.js';
import {
  checkpointDiff,
  createCheckpoint,
  createWorktree,
  deleteCheckpoint,
  listCheckpoints,
  listWorktrees,
  registerCheckpointIpc,
  removeWorktree,
  restoreCheckpoint,
} from './checkpoint.js';
import { HookStore, registerHooksIpc, runHooks } from './hooks.js';
import { docKindOf, readDocFile, registerDocsIpc } from './docs.js';
import { applyHunk, getHunks, registerHunksIpc } from './hunks.js';
import { registerSttIpc, transcribeBuffer } from './stt.js';
import http from 'node:http';
import { GoalStore, goalStore, registerGoalsIpc, restoreSchedules, stopAllSchedules } from './goals.js';
import { buildGoalTask, type GoalAutonomousRunEvent } from '../shared/goals.js';
import { AgentHistoryStore, registerAgentHistoryIpc } from './agent-history.js';
import { IssueStore, registerIssuesIpc } from './issues.js';
import { applyPluginHooks, PluginStore, registerPluginsIpc, runPluginCommand } from './plugins.js';
import { normalizeBrowserUrl, openExternalUrl } from './browser.js';
import { DiscussionStore, registerDiscussionsIpc } from './discussions.js';
import { ArchiveStore, createArchive, deleteArchive, registerArchivesIpc, restoreArchive } from './archives.js';
import { MobileServer, registerMobileIpc } from './mobile.js';
import { registerQuickNote } from './quick-note.js';
import { registerLiveVoice } from './live-voice.js';
import { registerNotificationsIpc, notifyAgentDone, notifyAgentError, notifyUpdateAvailable } from './notifications.js';
import { registerDeepLink } from './deep-link.js';
import { registerFilePreviewIpc } from './file-preview.js';
import { registerChatAttachmentIpc } from './chat-attachment.js';
import { registerFeedbackIpc } from './feedback.js';
import { registerAttentionIpc, attentionRequest } from './attention.js';
import { registerPromptSuggestionsIpc } from './prompt-suggestions.js';
import { registerNetworkDiagnosticsIpc } from './network-diagnostics.js';
import { registerSystemFileOpenIpc, queuePendingFiles } from './system-file-open.js';
import { registerWindowExtrasIpc } from './window-extras.js';
import { registerAppExtrasIpc } from './app-extras.js';
import { registerDirectoryPickerIpc } from './directory-picker.js';
import { registerDataDirectoryIpc } from './data-directory.js';
import { registerLogIpc } from './log.js';
import { registerOverlayChannelsIpc } from './overlay-channels.js';
import { registerLinkPreviewIpc } from './link-preview.js';
import { registerVideoPreviewIpc } from './video-preview.js';
import { registerBrowserDownloadsIpc } from './browser-downloads.js';
import { registerNetworkProxyIpc } from './network-proxy.js';
import { registerByokIpc } from './byok.js';
import { registerVoiceFnShortcutIpc } from './voice-fn-shortcut.js';
import { registerAppshotIpc } from './appshot.js';
import { registerAgentPolishIpc } from './agent-polish.js';
import { extractPptxSlides } from '../shared/pptx.js';
import JSZip from 'jszip';
import mammoth from 'mammoth';
import ExcelJS from 'exceljs';
import { getSettings, updateSettings, registerKeychainIpc, registerSettingsIpc, onSettingsUpdated, type AppSettings } from './settings.js';
import { initAutoUpdater, registerUpdaterIpc } from './updater.js';
import { registerSkillArchiveIpc } from './skill-archive.js';
import { TerminalManager } from './terminal/manager.js';
import { registerPluginHostIpc } from './plugin-host.js';
import { registerCollaborationIpc } from './collaboration/index.js';
import { registerInAppBrowserIpc } from './in-app-browser.js';

const isDev = !app.isPackaged;
const DEV_RENDERER_URL = 'http://localhost:5173';
const builtRenderer = path.join(__dirname, '..', 'renderer', 'index.html');
const hasBuiltRenderer = fs.existsSync(builtRenderer);
const useBuilt = !isDev || hasBuiltRenderer;

let mainWindow: BrowserWindow | null = null;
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
let tray: Tray | null = null;
const terminalManager = new TerminalManager();
const MAX_OPEN_BYTES = 2 * 1024 * 1024;
const MAX_SESSION_FILES = 12;
const MAX_WORKSPACE_ROOTS = 8;
const MAX_RECENT_FOLDERS = 10;

interface EditorSession {
  files: string[];
  active: string | null;
}

interface WorkspaceState {
  roots: string[];
  active: string | null;
  recent: string[];
}

let workspaceState: WorkspaceState = { roots: [], active: null, recent: [] };

function editorSessionFile(): string {
  return path.join(app.getPath('userData'), 'editor-session.json');
}

function normalizeSession(input: Partial<EditorSession> | null | undefined): EditorSession {
  const files = Array.isArray(input?.files)
    ? input.files.filter((p): p is string => typeof p === 'string' && fs.existsSync(p)).slice(0, MAX_SESSION_FILES)
    : [];
  const active = typeof input?.active === 'string' && files.includes(input.active)
    ? input.active
    : (files[0] ?? null);
  return { files, active };
}

function loadEditorSession(): EditorSession {
  try {
    return normalizeSession(JSON.parse(fs.readFileSync(editorSessionFile(), 'utf-8')) as Partial<EditorSession>);
  } catch {
    return { files: [], active: null };
  }
}

function saveEditorSession(input: Partial<EditorSession> | null | undefined): EditorSession {
  const next = normalizeSession(input);
  try {
    fs.mkdirSync(path.dirname(editorSessionFile()), { recursive: true });
    fs.writeFileSync(editorSessionFile(), JSON.stringify(next), 'utf-8');
  } catch { /* ignore */ }
  return next;
}

function workspaceStateFile(): string {
  return path.join(app.getPath('userData'), 'workspace.json');
}

function normalizeWorkspace(input: Partial<WorkspaceState> | { root?: unknown } | null | undefined): WorkspaceState {
  const raw = (input ?? {}) as Partial<WorkspaceState> & { root?: unknown };
  const legacyRoot = typeof raw.root === 'string' ? raw.root : null;
  const rawRoots = Array.isArray(raw.roots)
    ? raw.roots.filter((p): p is string => typeof p === 'string' && fs.existsSync(p))
    : [];
  const roots = legacyRoot && !rawRoots.includes(legacyRoot) && fs.existsSync(legacyRoot)
    ? [legacyRoot, ...rawRoots]
    : rawRoots;
  const unique = Array.from(new Set(roots)).slice(0, MAX_WORKSPACE_ROOTS);
  const active = typeof raw.active === 'string' && unique.includes(raw.active)
    ? raw.active
    : (unique[0] ?? null);
  const recent = Array.isArray(raw.recent)
    ? raw.recent.filter((p): p is string => typeof p === 'string').slice(0, MAX_RECENT_FOLDERS)
    : [];
  return { roots: unique, active, recent };
}

function loadWorkspaceState(): WorkspaceState {
  try {
    const parsed = JSON.parse(fs.readFileSync(workspaceStateFile(), 'utf-8')) as Partial<WorkspaceState> | { root?: string };
    return normalizeWorkspace(parsed);
  } catch {
    return { roots: [], active: null, recent: [] };
  }
}

function saveWorkspaceState(state: WorkspaceState): WorkspaceState {
  const next = normalizeWorkspace(state);
  try {
    fs.mkdirSync(path.dirname(workspaceStateFile()), { recursive: true });
    fs.writeFileSync(workspaceStateFile(), JSON.stringify(next), 'utf-8');
  } catch { /* ignore */ }
  return next;
}

function pushRecentFolder(recent: string[], folder: string): string[] {
  if (!folder) return recent;
  const filtered = recent.filter((p) => p !== folder);
  return [folder, ...filtered].slice(0, MAX_RECENT_FOLDERS);
}

function appIconPath(): string {
  return path.join(app.getAppPath(), 'resources', 'icon.png');
}

export function focusOrCreateWindow(): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  } else {
    createWindow();
  }
}

function createWindow(): void {
  const iconFile = appIconPath();
  mainWindow = new BrowserWindow({
    width: 1400, height: 900, minWidth: 480, minHeight: 640,
    title: 'minitok',
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#1c1c1e' : '#ffffff',
    autoHideMenuBar: true,
    frame: false,
    icon: fs.existsSync(iconFile) ? iconFile : undefined,
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'index.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: false,
      webviewTag: true,
    },
  });
  mainWindow.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  mainWindow.webContents.on('will-attach-webview', (e, webPreferences, params) => {
    delete (webPreferences as Record<string, unknown>).preload;
    webPreferences.nodeIntegration = false;
    webPreferences.contextIsolation = true;
    const src = String(params.src ?? '');
    if (src && src !== 'about:blank' && !/^https?:\/\//i.test(src)) {
      e.preventDefault();
    }
  });
  mainWindow.webContents.on('will-navigate', (e, url) => {
    const appUrl = isDev ? DEV_RENDERER_URL : 'file://';
    if (!url.startsWith(appUrl)) { e.preventDefault(); shell.openExternal(url); }
  });
  mainWindow.webContents.on('render-process-gone', (_e, details) => {
    console.error('[probe] render-process-gone', JSON.stringify(details));
  });
  mainWindow.webContents.on('did-fail-load', (_e, code, desc, url) => {
    console.error('[probe] did-fail-load', code, desc, url);
  });
  mainWindow.webContents.on('did-start-loading', () => {
    goalsRendererReady = false;
  });
  mainWindow.webContents.on('did-finish-load', () => {
    console.log('[probe] did-finish-load');
  });
  const win = mainWindow;
  win.on('closed', () => {
    if (mainWindow === win) {
      mainWindow = null;
      goalsRendererReady = false;
      petDrag = null;
      if (livePetWindow()) petWindow?.close();
    }
  });
  mainWindow.on('maximize', () => broadcast('window:maximized', true));
  mainWindow.on('unmaximize', () => broadcast('window:maximized', false));
  if (isDev && !useBuilt) mainWindow.loadURL(DEV_RENDERER_URL);
  else mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  syncPetWindow();
}

function createTray(): void {
  const iconFile = appIconPath();
  let icon: Electron.NativeImage;
  if (fs.existsSync(iconFile)) {
    const src = nativeImage.createFromPath(iconFile);
    icon = src.isEmpty() ? nativeImage.createEmpty() : src.resize({ width: 16, height: 16 });
  } else {
    icon = nativeImage.createEmpty();
  }
  tray = new Tray(icon);
  tray.setToolTip('minitok');
  const navigate = (view: string) => {
    mainWindow?.show();
    mainWindow?.webContents.send('tray:navigate', view);
  };
  const menu = Menu.buildFromTemplate([
    { label: 'Show', click: () => mainWindow?.show() },
    { label: 'New Window', click: () => createWindow() },
    { type: 'separator' },
    { label: 'Chat', click: () => navigate('chat') },
    { label: 'Agent', click: () => navigate('agent') },
    { label: 'Quick Note', click: () => navigate('quick-note') },
    { label: 'Settings', click: () => navigate('settings') },
    { type: 'separator' },
    { label: 'Quit', click: () => app.quit() },
  ]);
  tray.setContextMenu(menu);
  tray.on('click', () => mainWindow?.show());
}

function broadcast(channel: string, payload: unknown): void {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(channel, payload);
}

let goalsRendererReady = false;
const pendingGoalRuns: GoalAutonomousRunEvent[] = [];
const MAX_PENDING_GOAL_RUNS = 50;

function dispatchAutonomousGoal(goalId: string): void {
  const goal = goalStore().get(goalId);
  if (!goal || goal.status !== 'active') return;
  const event: GoalAutonomousRunEvent = {
    goalId: goal.id,
    title: goal.title,
    task: buildGoalTask(goal),
    scheduledAt: Date.now(),
  };
  if (!mainWindow || mainWindow.isDestroyed() || !goalsRendererReady) {
    if (pendingGoalRuns.length < MAX_PENDING_GOAL_RUNS) pendingGoalRuns.push(event);
    return;
  }
  mainWindow.webContents.send('goals:autonomous-run', event);
}

function flushPendingGoalRuns(): void {
  if (!mainWindow || mainWindow.isDestroyed() || !goalsRendererReady) return;
  while (pendingGoalRuns.length > 0) {
    const event = pendingGoalRuns.shift();
    if (!event) continue;
    const goal = goalStore().get(event.goalId);
    if (!goal || goal.status !== 'active') continue;
    mainWindow.webContents.send('goals:autonomous-run', event);
  }
}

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

function syncPetWindow(s: AppSettings = getSettings()): void {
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

function registerIpc(): void {
  ipcMain.handle('app:getVersion', () => app.getVersion());
  ipcMain.handle('app:getInfo', () => ({
    version: app.getVersion(),
    electron: process.versions.electron,
    node: process.versions.node,
    chrome: process.versions.chrome,
  }));
  registerSettingsIpc();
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

  ipcMain.handle('window:minimize', () => { mainWindow?.minimize(); });
  ipcMain.handle('window:toggle-maximize', () => {
    if (!mainWindow) return false;
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
    return mainWindow.isMaximized();
  });
  ipcMain.handle('window:close', () => { mainWindow?.close(); });
  ipcMain.handle('window:is-maximized', () => mainWindow?.isMaximized() ?? false);

  ipcMain.handle('fs:getWorkspace', () => ({
    roots: workspaceState.roots,
    active: workspaceState.active,
    recent: workspaceState.recent,
  }));
  ipcMain.handle('fs:setWorkspace', async (_e, root: string) => {
    if (typeof root !== 'string' || !fs.existsSync(root)) return { ok: false };
    const roots = workspaceState.roots.includes(root)
      ? workspaceState.roots
      : [...workspaceState.roots, root].slice(0, MAX_WORKSPACE_ROOTS);
    workspaceState = saveWorkspaceState({
      roots,
      active: root,
      recent: pushRecentFolder(workspaceState.recent, root),
    });
    return { ok: true, state: workspaceState };
  });
  ipcMain.handle('fs:setActiveWorkspace', (_e, root: string) => {
    if (!workspaceState.roots.includes(root)) return { ok: false };
    workspaceState = saveWorkspaceState({ ...workspaceState, active: root });
    return { ok: true, state: workspaceState };
  });
  ipcMain.handle('fs:removeWorkspace', (_e, root: string) => {
    const roots = workspaceState.roots.filter((r) => r !== root);
    const active = roots.includes(workspaceState.active ?? '') ? workspaceState.active : (roots[0] ?? null);
    workspaceState = saveWorkspaceState({ ...workspaceState, roots, active });
    return { ok: true, state: workspaceState };
  });
  ipcMain.handle('fs:clearRecent', () => {
    workspaceState = saveWorkspaceState({ ...workspaceState, recent: [] });
    return { ok: true, state: workspaceState };
  });

  ipcMain.handle('fs:selectDirectory', async () => {
    if (!mainWindow) return null;
    const result = await dialog.showOpenDialog(mainWindow, { properties: ['openDirectory'] });
    return result.canceled ? null : result.filePaths[0];
  });
  ipcMain.handle('fs:readDir', async (_e, dirPath: string) => {
    const entries = await fs.promises.readdir(dirPath, { withFileTypes: true });
    return entries
      .filter(e => !e.name.startsWith('.') && e.name !== 'node_modules')
      .map(e => ({ name: e.name, path: path.join(dirPath, e.name), type: e.isDirectory() ? 'directory' : 'file' }))
      .sort((a, b) => {
        if (a.type !== b.type) return a.type === 'directory' ? -1 : 1;
        return a.name.localeCompare(b.name);
      });
  });
  ipcMain.handle('fs:readFile', async (_e, filePath: string) => {
    const stat = await fs.promises.stat(filePath);
    if (stat.size > MAX_OPEN_BYTES) throw new Error('file too large to load');
    return await fs.promises.readFile(filePath, 'utf-8');
  });
  ipcMain.handle('fs:openFile', async (_e, filePath: string, line?: number) => {
    if (docKindOf(filePath)) {
      broadcast('fs:fileOpened', { path: filePath, content: '', line: typeof line === 'number' && line > 0 ? line : null });
      return { ok: true };
    }
    const stat = await fs.promises.stat(filePath);
    if (stat.size > MAX_OPEN_BYTES) return { ok: false, tooLarge: true, size: stat.size };
    const content = await fs.promises.readFile(filePath, 'utf-8');
    broadcast('fs:fileOpened', { path: filePath, content, line: typeof line === 'number' && line > 0 ? line : null });
    return { ok: true };
  });
  ipcMain.handle('fs:saveFile', async (_e, filePath: string, content: string) => {
    await fs.promises.writeFile(filePath, content, 'utf-8');
    return { ok: true };
  });

  ipcMain.handle('editor:getSession', () => loadEditorSession());
  ipcMain.handle('editor:setSession', (_e, session: Partial<EditorSession> | null) => saveEditorSession(session));

  terminalManager.on('data', ({ id, data }: { id: string; data: string }) => {
    broadcast(`terminal:data:${id}`, data);
  });
  terminalManager.on('exit', ({ id, exitCode }: { id: string; exitCode: number }) => {
    broadcast(`terminal:exit:${id}`, exitCode);
  });

  ipcMain.handle('terminal:create', async (_e, opts: { cols?: number; rows?: number; cwd?: string; shell?: string; args?: string[] }) => {
    const session = terminalManager.create({
      cols: opts.cols ?? 80,
      rows: opts.rows ?? 24,
      cwd: opts.cwd ?? app.getPath('home'),
      shell: opts.shell,
      args: opts.args,
    });
    return session.id;
  });
  ipcMain.handle('terminal:write', async (_e, id: string, data: string) => {
    terminalManager.write(id, data);
    return { ok: true };
  });
  ipcMain.handle('terminal:resize', async (_e, id: string, cols: number, rows: number) => {
    terminalManager.resize(id, cols, rows);
    return { ok: true };
  });
  ipcMain.handle('terminal:kill', async (_e, id: string) => {
    terminalManager.kill(id);
    return { ok: true };
  });
}

async function runSelfTest(): Promise<void> {
  const wc = mainWindow?.webContents;
  if (!wc) return;
  await new Promise(r => setTimeout(r, 1500));
  try {
    const cwdJson = JSON.stringify(process.cwd());
    const out = await wc.executeJavaScript(
      '(async (cwd) => {' +
      '  const wsSet = await window.minitok.fs.setWorkspace(cwd);' +
      '  const ws = await window.minitok.fs.getWorkspace();' +
      '  const wsActive = await window.minitok.fs.setActiveWorkspace(cwd);' +
      '  const search = await window.minitok.search.query({ query: "ChatPanel", limit: 5 });' +
      '  const searchAll = await window.minitok.search.query({ query: "ChatPanel", scope: "all", limit: 5 });' +
      '  const listing = await window.minitok.files.list();' +
      '  const opened = await window.minitok.fs.openFile(listing.files[0], 5);' +
      '  const st = await window.minitok.settings.get();' +
      '  const saved = await window.minitok.settings.set({ ollamaUrl: st.ollamaUrl });' +
      '  const cs = await window.minitok.search.query({ query: "CHATPANEL", caseSensitive: true, limit: 5 });' +
      '  const c0 = await window.minitok.search.query({ query: "useEffect", limit: 10, contextLines: 0 });' +
      '  const c3 = await window.minitok.search.query({ query: "useEffect", limit: 10, contextLines: 3 });' +
      '  const maxBefore = (r) => Math.max(0, ...r.files.map(f => Math.max(0, ...f.matches.map(m => m.contextBefore.length))));' +
      '  const es = await window.minitok.editor.getSession();' +
      '  const es2 = await window.minitok.editor.setSession(es);' +
      '  const max = await window.minitok.windowCtl.isMaximized();' +
      '  return JSON.stringify({ roots: ws.roots.length, active: ws.active, recent: ws.recent.length, setOk: wsSet.ok, activeOk: wsActive.ok, files: search.files.length, allRoots: searchAll.roots.length, allFiles: searchAll.files.length, listed: listing.files.length, listedRoots: listing.roots.length, opened: opened.ok ? 1 : 0, csFiles: cs.files.length, ctx0: maxBefore(c0), ctx3: maxBefore(c3), settingsUrl: saved.ollamaUrl, sessionFiles: es2.files.length, max });' +
      `})(${cwdJson})`
    );
    console.log('[selftest]', out);

    const toolCtx = {
      roots: [process.cwd()],
      active: process.cwd(),
      allowWrite: true,
      signal: new AbortController().signal,
    };
    const toolDir = path.join(process.cwd(), '.minitok-selftest');
    rmR(toolDir, { recursive: true, force: true });
    fs.mkdirSync(toolDir, { recursive: true });
    const w = await executeAgentTool('write_file', { path: path.join(toolDir, 'agent.txt'), content: 'agent-ok' }, toolCtx);
    const r = await executeAgentTool('read_file', { path: path.join(toolDir, 'agent.txt') }, toolCtx);
    const l = await executeAgentTool('list_dir', { path: toolDir }, toolCtx);
    const s = await executeAgentTool('search_files', { query: 'ChatPanel', limit: 5 }, toolCtx);
    const c = await executeAgentTool('run_command', { command: 'echo minitok-agent-ok' }, toolCtx);
    const blocked = await executeAgentTool('run_command', { command: 'git push origin main' }, toolCtx);
    const noWrite = await executeAgentTool('write_file', { path: 'guard.txt', content: 'x' }, { ...toolCtx, allowWrite: false });
    const delegateNoRunner = await executeAgentTool('delegate_task', { task: 'noop' }, toolCtx);
    const delegateDepthGuard = await executeAgentTool('delegate_task', { task: 'noop' }, {
      ...toolCtx,
      depth: 1,
      runSubAgent: async () => ({ ok: true, output: 'x' }),
    });
    let teamCalls = 0;
    const teamRes = await executeAgentTool('delegate_team', {
      tasks: [{ role: 'A', task: 't1' }, { role: 'B', task: 't2' }],
    }, {
      ...toolCtx,
      runSubAgent: async (task: string, role?: string) => {
        teamCalls += 1;
        await new Promise((resolve) => setTimeout(resolve, 5));
        return { ok: true, output: `${role}-done:${task}` };
      },
    });
    const teamGuardFew = await executeAgentTool('delegate_team', { tasks: [{ task: 'only-one' }] }, {
      ...toolCtx,
      runSubAgent: async () => ({ ok: true, output: 'x' }),
    });
    const teamGuardNoRunner = await executeAgentTool('delegate_team', { tasks: [{ task: 'a' }, { task: 'b' }] }, toolCtx);
    const reviewRepo = path.join(os.tmpdir(), `minitok-review-${Date.now()}`);
    fs.mkdirSync(reviewRepo, { recursive: true });
    execFileSync('git', ['init', '-q'], { cwd: reviewRepo });
    fs.writeFileSync(path.join(reviewRepo, 'r.txt'), 'base\n');
    execFileSync('git', ['add', '.'], { cwd: reviewRepo });
    execFileSync('git', ['-c', 'user.email=a@b.c', '-c', 'user.name=t', 'commit', '-q', '-m', 'base'], { cwd: reviewRepo });
    fs.writeFileSync(path.join(reviewRepo, 'r.txt'), 'base\nchanged\n');
    let reviewTask = '';
    const reviewRes = await executeAgentTool('review_changes', { scope: 'all' }, {
      roots: [reviewRepo],
      active: reviewRepo,
      allowWrite: false,
      signal: new AbortController().signal,
      runSubAgent: async (task: string) => {
        reviewTask = task;
        return { ok: true, output: 'review-report-ok' };
      },
    });
    rmR(reviewRepo, { recursive: true, force: true });
    const reviewNoRunner = await executeAgentTool('review_changes', {}, toolCtx);
    rmR(toolDir, { recursive: true, force: true });
    console.log('[selftest] agentTools', JSON.stringify({
      write: w.ok,
      read: r.ok && r.output.includes('agent-ok'),
      list: l.ok,
      search: s.ok,
      cmd: c.ok && c.output.includes('minitok-agent-ok'),
      blocked: blocked.ok === false,
      noWriteGuard: noWrite.ok === false,
      delegateNoRunner: delegateNoRunner.ok === false && delegateNoRunner.output.includes('unavailable'),
      delegateDepthGuard: delegateDepthGuard.ok === false && delegateDepthGuard.output.includes('delegate further'),
      teamParallel: teamRes.ok && teamCalls === 2 && teamRes.output.includes('A-done:t1') && teamRes.output.includes('B-done:t2'),
      teamGuardFew: teamGuardFew.ok === false && teamGuardFew.output.includes('2-4 tasks'),
      teamGuardNoRunner: teamGuardNoRunner.ok === false && teamGuardNoRunner.output.includes('unavailable'),
      reviewOk: reviewRes.ok === true && reviewRes.output === 'review-report-ok' && reviewTask.includes('code reviewer') && reviewTask.includes('changed'),
      reviewNoRunner: reviewNoRunner.ok === false && reviewNoRunner.output.includes('unavailable'),
    }));

    const skillRoot = path.join(os.tmpdir(), `minitok-skill-${Date.now()}`);
    const skillDir = path.join(skillRoot, 'demo-skill');
    fs.mkdirSync(path.join(skillDir, 'references'), { recursive: true });
    fs.writeFileSync(path.join(skillDir, 'SKILL.md'), '---\nname: demo-skill\ndescription: Demo skill for selftest\n---\n\n# Demo\nUse me.');
    fs.writeFileSync(path.join(skillDir, 'references', 'note.txt'), 'ref-ok');
    const found = discoverSkills([skillRoot]);
    const detail = found.length ? readSkillDetail(found[0]) : null;
    const ref = found.length ? readSkillReference(found[0], 'references/note.txt') : { ok: false, content: '' };
    const skillTool = await executeAgentTool('read_skill', { name: 'demo-skill' }, { ...toolCtx, skills: found });
    rmR(skillRoot, { recursive: true, force: true });
    console.log('[selftest] skills', JSON.stringify({
      found: found.length,
      name: found[0]?.name ?? '',
      desc: found[0]?.description ?? '',
      body: detail ? detail.content.includes('Use me') : false,
      refs: detail?.references.length ?? 0,
      ref: ref.ok && ref.content.includes('ref-ok'),
      tool: skillTool.ok && skillTool.output.includes('Use me'),
    }));

    const memFile = path.join(os.tmpdir(), `minitok-memory-${Date.now()}.json`);
    const mem = new MemoryStore(memFile);
    const m1 = mem.add({ content: 'User prefers Korean replies', tags: ['language'], scope: 'global' });
    const m2 = mem.add({ content: 'Project minitok-desktop uses Electron and React', tags: ['stack'], scope: 'project' });
    const dup = mem.add({ content: 'User prefers Korean replies' });
    const relevant = mem.relevant('Which stack does this project use?', 5);
    const updatedMem = mem.update(m1.id, { content: 'User prefers Korean replies and concise reports' });
    const removed = mem.remove(m2.id);
    const memPrompt = buildMemoryPrompt(mem.list());
    const memCount = mem.list().length;
    rmR(memFile, { force: true });
    console.log('[selftest] memory', JSON.stringify({
      count: memCount,
      dup: dup.id === m1.id,
      relevant: relevant.some((e) => e.id === m2.id),
      updated: updatedMem ? updatedMem.content.includes('concise') : false,
      removed,
      prompt: memPrompt.includes('Korean'),
    }));

    const gitRoot = path.join(os.tmpdir(), `minitok-git-${Date.now()}`);
    fs.mkdirSync(gitRoot, { recursive: true });
    const git = (...args: string[]) => execFileSync('git', args, { cwd: gitRoot, stdio: 'pipe' });
    let gitChecks: Record<string, unknown> = { error: 'not run' };
    let ckptChecks: Record<string, unknown> = { error: 'not run' };
    let wtChecks: Record<string, unknown> = { error: 'not run' };
    try {
      git('init', '-q');
      git('config', 'user.email', 'selftest@example.com');
      git('config', 'user.name', 'Selftest');
      fs.writeFileSync(path.join(gitRoot, 'a.txt'), 'one');
      git('add', '.');
      git('commit', '-q', '-m', 'init');
      fs.writeFileSync(path.join(gitRoot, 'a.txt'), 'two');

      const st1 = await gitStatus(gitRoot);
      const diff1 = await gitDiff(gitRoot, 'a.txt', false);
      const stageRes = await gitStage(gitRoot, ['a.txt']);
      const st2 = await gitStatus(gitRoot);
      const unstageRes = await gitUnstage(gitRoot, ['a.txt']);
      const branches1 = await gitBranches(gitRoot);
      const originalBranch = branches1.find((b) => b.current)?.name ?? 'master';
      const created = await gitCreateBranch(gitRoot, 'selftest-branch');
      const branches2 = await gitBranches(gitRoot);
      const checkoutRes = await gitCheckout(gitRoot, originalBranch);
      const badBranch = await gitCreateBranch(gitRoot, '../bad');
      const ai = await Promise.race([
        generateCommitMessage(gitRoot),
        new Promise<{ ok: boolean }>((resolve) => setTimeout(() => resolve({ ok: false }), 20000)),
      ]);
      const headFile = await gitFileAtHead(gitRoot, 'a.txt');
      const revertRes = await gitRevertFile(gitRoot, 'a.txt');
      const st3 = await gitStatus(gitRoot);

      const hunkPath = path.join(gitRoot, 'h.txt');
      const baseLines = Array.from({ length: 20 }, (_, i) => `line${i + 1}`);
      fs.writeFileSync(hunkPath, `${baseLines.join('\n')}\n`);
      git('add', 'h.txt');
      git('commit', '-q', '-m', 'hunks');
      const modifiedLines = [...baseLines];
      modifiedLines[1] = 'line2-changed';
      modifiedLines[17] = 'line18-changed';
      fs.writeFileSync(hunkPath, `${modifiedLines.join('\n')}\n`);

      const parsedHunks = await getHunks(gitRoot, 'h.txt', false);
      const stageHunkRes = await applyHunk(gitRoot, 'h.txt', 0, 'stage');
      const stagedHunks = await getHunks(gitRoot, 'h.txt', true);
      const revertHunkRes = await applyHunk(gitRoot, 'h.txt', 1, 'revert');
      const afterRevert = fs.readFileSync(hunkPath, 'utf-8');
      const unstageHunkRes = await applyHunk(gitRoot, 'h.txt', 0, 'unstage');
      const stagedAfterUnstage = await getHunks(gitRoot, 'h.txt', true);

      gitChecks = {
        isRepo: st1.isRepo,
        branch: Boolean(st1.branch),
        dirty: st1.files.some((f) => f.path === 'a.txt'),
        diff: diff1.ok && diff1.text.includes('+two'),
        staged: stageRes.ok && st2.files.some((f) => f.path === 'a.txt' && f.staged),
        unstaged: unstageRes.ok,
        branches: branches1.length >= 1,
        created: created.ok && branches2.some((b) => b.name === 'selftest-branch'),
        checkoutBack: checkoutRes.ok,
        badBranchGuard: badBranch.ok === false,
        ai: ai.ok ? 'generated' : 'offline-or-no-model',
        headOriginal: headFile.existsAtHead && headFile.original.includes('one'),
        reverted: revertRes.ok && !st3.files.some((f) => f.path === 'a.txt'),
        hunks: parsedHunks.length >= 2,
        hunkStaged: stageHunkRes.ok && stagedHunks.length === 1,
        hunkReverted: revertHunkRes.ok && afterRevert.includes('line2-changed') && !afterRevert.includes('line18-changed'),
        hunkUnstaged: unstageHunkRes.ok && stagedAfterUnstage.length === 0,
      };

      const ckFile = path.join(gitRoot, 'b.txt');
      fs.writeFileSync(ckFile, 'v1');
      const ck = await createCheckpoint(gitRoot, 'selftest snapshot');
      const ckList1 = await listCheckpoints(gitRoot);
      fs.writeFileSync(ckFile, 'v2');
      const ckRestore = await restoreCheckpoint(gitRoot, ck.id);
      const ckDiff = await checkpointDiff(gitRoot, ck.id);
      const ckDeleted = await deleteCheckpoint(gitRoot, ck.id);
      const ckList2 = await listCheckpoints(gitRoot);
      ckptChecks = {
        created: Boolean(ck.id) && ckList1.some((c) => c.id === ck.id),
        restored: ckRestore.ok && fs.readFileSync(ckFile, 'utf-8') === 'v1',
        diff: ckDiff.ok,
        deleted: ckDeleted.ok && !ckList2.some((c) => c.id === ck.id),
      };

      const wt = await createWorktree(gitRoot, 'selftest-wt');
      const wtList = await listWorktrees(gitRoot);
      const wtRemove = wt.path ? await removeWorktree(gitRoot, wt.path) : { ok: false, output: 'no path' };
      const wtList2 = await listWorktrees(gitRoot);
      wtChecks = {
        created: wt.ok && Boolean(wt.path),
        listed: wtList.some((w) => w.branch === 'selftest-wt'),
        removed: wtRemove.ok && !wtList2.some((w) => w.branch === 'selftest-wt'),
      };
      rmR(`${gitRoot}.worktrees`, { recursive: true, force: true });
    } catch (err) {
      gitChecks = { error: err instanceof Error ? err.message : String(err) };
    } finally {
      rmR(gitRoot, { recursive: true, force: true });
    }
    console.log('[selftest] git', JSON.stringify(gitChecks));
    console.log('[selftest] checkpoints', JSON.stringify(ckptChecks));
    console.log('[selftest] worktrees', JSON.stringify(wtChecks));

    const hooksFile = path.join(os.tmpdir(), `minitok-hooks-${Date.now()}.json`);
    const hookStoreTest = new HookStore(hooksFile);
    const hookOk = hookStoreTest.add({ name: 'ok-hook', event: 'tool-before', command: 'git --version' });
    const hookBlock = hookStoreTest.add({ name: 'block-hook', event: 'tool-before', command: 'git rev-parse --verify __minitok_missing_ref__' });
    const hookRun = await runHooks(hookStoreTest, 'tool-before', { test: true }, process.cwd());
    hookStoreTest.update(hookBlock.id, { enabled: false });
    const hookRunDisabled = await runHooks(hookStoreTest, 'tool-before', { test: true }, process.cwd());
    const hookRunOther = await runHooks(hookStoreTest, 'agent-end', { test: true }, process.cwd());
    const hookRemoved = hookStoreTest.remove(hookOk.id) && hookStoreTest.remove(hookBlock.id);
    rmR(hooksFile, { force: true });
    console.log('[selftest] hooks', JSON.stringify({
      added: Boolean(hookOk.id && hookBlock.id),
      blocked: hookRun.blocked,
      ran: hookRun.results.length === 2,
      unblockedWhenDisabled: !hookRunDisabled.blocked,
      eventFilter: hookRunOther.results.length === 0,
      removed: hookRemoved,
    }));

    const docDir = path.join(os.tmpdir(), `minitok-docs-${Date.now()}`);
    fs.mkdirSync(docDir, { recursive: true });
    const pdfPath = path.join(docDir, 'sample.pdf');
    fs.writeFileSync(pdfPath, '%PDF-1.4\n%%EOF');
    const docxPath = path.join(docDir, 'sample.docx');
    fs.writeFileSync(docxPath, Buffer.from([0x50, 0x4b, 0x03, 0x04, 0, 0, 0, 0]));
    const xlsxPath = path.join(docDir, 'sample.xlsx');
    fs.writeFileSync(xlsxPath, Buffer.from([0x50, 0x4b, 0x03, 0x04, 0, 0, 0, 0]));
    const pdfDoc = await readDocFile(pdfPath);
    const docxDoc = await readDocFile(docxPath);
    const xlsxDoc = await readDocFile(xlsxPath);
    const unknownKind = docKindOf(path.join(docDir, 'note.exe'));
    rmR(docDir, { recursive: true, force: true });
    console.log('[selftest] docs', JSON.stringify({
      pdf: pdfDoc.kind === 'pdf' && pdfDoc.data.byteLength > 0,
      docx: docxDoc.kind === 'docx' && docxDoc.data.byteLength > 0,
      xlsx: xlsxDoc.kind === 'xlsx',
      unsupported: unknownKind === null,
    }));

    const stt = await transcribeBuffer(
      { url: 'http://127.0.0.1:8080/inference', model: '', language: 'ko' },
      new Uint8Array([1, 2, 3, 4]).buffer,
      (async (_input: unknown, init?: RequestInit) => {
        const form = init?.body as FormData;
        return new Response(JSON.stringify({ text: `hello-${form.get('language')}` }), { status: 200 });
      }) as typeof fetch,
    );
    const sttBadUrl = await transcribeBuffer({ url: 'not-a-url', model: '', language: '' }, new Uint8Array([1]).buffer);
    console.log('[selftest] stt', JSON.stringify({
      ok: stt.ok && (stt.text ?? '').includes('hello-ko'),
      badUrlGuard: sttBadUrl.ok === false,
    }));

    const goalsFile = path.join(os.tmpdir(), `minitok-goals-${Date.now()}.json`);
    const goalStoreTest = new GoalStore(goalsFile);
    const goal1 = goalStoreTest.add({ title: 'Stage 12 goal', description: 'Verify goals' });
    const goalsList1 = goalStoreTest.list();
    const goalUpdated = goalStoreTest.update(goal1.id, { status: 'done' });
    const goalRun = goalStoreTest.markRun(goal1.id);
    const goalRemoved = goalStoreTest.remove(goal1.id);
    rmR(goalsFile, { force: true });
    console.log('[selftest] goals', JSON.stringify({
      added: Boolean(goal1.id) && goalsList1.some((g) => g.id === goal1.id),
      updated: goalUpdated?.status === 'done',
      ran: goalRun?.runs === 1 && goalRun?.lastRunAt !== null,
      removed: goalRemoved && goalStoreTest.list().length === 0,
    }));

    const issuesFile = path.join(os.tmpdir(), `minitok-issues-${Date.now()}.json`);
    const issueStoreTest = new IssueStore(issuesFile);
    const issue1 = issueStoreTest.add({ title: 'Fix login bug', description: 'Repro steps', priority: 'high', labels: ['bug', 'auth'] });
    const issue2 = issueStoreTest.add({ title: 'Add dark mode', labels: ['feature'] });
    const issuesOpen = issueStoreTest.list({ status: 'open' });
    const issuesBug = issueStoreTest.list({ label: 'bug' });
    const issuesQuery = issueStoreTest.list({ query: 'login' });
    const issueClosed = issueStoreTest.update(issue1.id, { status: 'closed' });
    const issueLabels = issueStoreTest.allLabels();
    const issueRemoved = issueStoreTest.remove(issue2.id);
    rmR(issuesFile, { force: true });
    console.log('[selftest] issues', JSON.stringify({
      added: Boolean(issue1.id) && issuesOpen.length >= 1,
      filtered: issuesBug.length === 1 && issuesBug[0].id === issue1.id,
      queried: issuesQuery.length === 1,
      closed: issueClosed?.status === 'closed' && issueClosed?.closedAt !== null,
      labels: issueLabels.includes('bug') && issueLabels.includes('feature'),
      removed: issueRemoved && issueStoreTest.list().length === 1,
    }));

    const pluginDir = path.join(os.tmpdir(), `minitok-plugin-${Date.now()}`);
    fs.mkdirSync(path.join(pluginDir, 'skills', 'demo'), { recursive: true });
    fs.writeFileSync(path.join(pluginDir, 'skills', 'demo', 'SKILL.md'), '---\nname: plugin-skill\ndescription: Plugin skill\n---\n\n# Plugin skill');
    fs.writeFileSync(path.join(pluginDir, 'plugin.json'), JSON.stringify({
      name: 'selftest-plugin',
      version: '1.0.0',
      description: 'Plugin selftest',
      skills: ['skills'],
      hooks: [{ name: 'h1', event: 'tool-before', command: 'git --version' }],
      mcpServers: [{ id: 'demo-mcp', command: 'node', args: ['-v'] }],
      commands: [{ name: 'hello', command: 'echo plugin-ok' }],
    }));
    const pluginRegistry = path.join(os.tmpdir(), `minitok-plugins-${Date.now()}.json`);
    const pluginStoreTest = new PluginStore(pluginRegistry);
    const pluginAdded = pluginStoreTest.addFolder(pluginDir);
    const pluginList = pluginStoreTest.list();
    pluginStoreTest.setEnabled(pluginAdded.id, false);
    const pluginDisabled = pluginStoreTest.list().find((p) => p.id === pluginAdded.id)?.enabled === false;
    pluginStoreTest.setEnabled(pluginAdded.id, true);
    const pluginHooksFile = path.join(os.tmpdir(), `minitok-plugin-hooks-${Date.now()}.json`);
    const pluginHookStore = new HookStore(pluginHooksFile);
    const hookApply = applyPluginHooks(pluginAdded, pluginHookStore);
    const pluginRun = await runPluginCommand(pluginAdded, 'hello', pluginDir);
    rmR(pluginDir, { recursive: true, force: true });
    rmR(pluginRegistry, { force: true });
    rmR(pluginHooksFile, { force: true });
    console.log('[selftest] plugins', JSON.stringify({
      added: Boolean(pluginAdded.id) && pluginList.some((p) => p.id === pluginAdded.id),
      counts: pluginAdded.skillsDirs.length === 1 && pluginAdded.hooks.length === 1 && pluginAdded.mcpServers.length === 1 && pluginAdded.commands.length === 1,
      toggle: pluginDisabled,
      hooksApplied: hookApply.added === 1 && pluginHookStore.list().length === 1,
      command: pluginRun.ok && pluginRun.output.includes('plugin-ok'),
    }));

    const browserHttps = normalizeBrowserUrl('https://example.com');
    const browserAutoScheme = normalizeBrowserUrl('example.com');
    const browserLocalhost = normalizeBrowserUrl('localhost:8080/path');
    const browserJsBlocked = normalizeBrowserUrl('javascript:alert(1)');
    const browserFileBlocked = normalizeBrowserUrl('file:///etc/passwd');
    let browserOpenCaptured = '';
    const browserToolOk = await executeAgentTool('open_browser', { url: 'example.com' }, {
      ...toolCtx,
      browserOpen: (u: string) => { browserOpenCaptured = u; },
    });
    const browserToolBad = await executeAgentTool('open_browser', { url: 'javascript:alert(1)' }, {
      ...toolCtx,
      browserOpen: () => { browserOpenCaptured = 'LEAKED'; },
    });
    console.log('[selftest] browser', JSON.stringify({
      https: browserHttps === 'https://example.com',
      autoScheme: browserAutoScheme === 'https://example.com',
      localhost: browserLocalhost === 'http://localhost:8080/path',
      jsBlocked: browserJsBlocked === null,
      fileBlocked: browserFileBlocked === null,
      toolOk: browserToolOk.ok && browserOpenCaptured === 'https://example.com',
      toolBad: browserToolBad.ok === false && browserOpenCaptured === 'https://example.com',
    }));

    const archiveWs = path.join(os.tmpdir(), `minitok-arch-${Date.now()}`);
    fs.mkdirSync(path.join(archiveWs, 'sub'), { recursive: true });
    fs.mkdirSync(path.join(archiveWs, 'node_modules'), { recursive: true });
    fs.writeFileSync(path.join(archiveWs, 'a.txt'), 'archive-a');
    fs.writeFileSync(path.join(archiveWs, 'sub', 'b.txt'), 'archive-b');
    fs.writeFileSync(path.join(archiveWs, 'node_modules', 'skip.txt'), 'skip');
    const archiveStoreTest = new ArchiveStore(path.join(os.tmpdir(), `minitok-arch-store-${Date.now()}`));
    const archived = await createArchive(archiveStoreTest, archiveWs, 'selftest');
    const archiveList1 = archiveStoreTest.list();
    const restoreDir = path.join(os.tmpdir(), `minitok-arch-restore-${Date.now()}`);
    const restored = await restoreArchive(archiveStoreTest, archived.id, restoreDir);
    const restoreOk = restored.ok
      && fs.readFileSync(path.join(restoreDir, 'a.txt'), 'utf-8') === 'archive-a'
      && fs.readFileSync(path.join(restoreDir, 'sub', 'b.txt'), 'utf-8') === 'archive-b'
      && !fs.existsSync(path.join(restoreDir, 'node_modules', 'skip.txt'));
    const archiveRemoved = deleteArchive(archiveStoreTest, archived.id);
    rmR(archiveWs, { recursive: true, force: true });
    rmR(restoreDir, { recursive: true, force: true });
    rmR(archiveStoreTest.dir, { recursive: true, force: true });
    console.log('[selftest] archives', JSON.stringify({
      created: archived.fileCount === 2 && archiveList1.some((a) => a.id === archived.id),
      restored: restoreOk && restored.restored === 2,
      removed: archiveRemoved && archiveStoreTest.list().length === 0,
    }));

    const pptxZip = new JSZip();
    pptxZip.file('ppt/slides/slide1.xml', '<p:sld xmlns:a="a"><a:t>Hello</a:t><a:t>World</a:t></p:sld>');
    pptxZip.file('ppt/slides/slide2.xml', '<p:sld xmlns:a="a"><a:t>Second &amp; last</a:t></p:sld>');
    const pptxBuf = await pptxZip.generateAsync({ type: 'nodebuffer' });
    const pptxData = pptxBuf.buffer.slice(pptxBuf.byteOffset, pptxBuf.byteOffset + pptxBuf.byteLength) as ArrayBuffer;
    const pptxSlides = await extractPptxSlides(pptxData);
    console.log('[selftest] pptx', JSON.stringify({
      slides: pptxSlides.length === 2,
      text: pptxSlides[0]?.texts.includes('Hello') === true && pptxSlides[0]?.texts.includes('World') === true,
      second: pptxSlides[1]?.texts.includes('Second & last') === true,
    }));

    const docxZip = new JSZip();
    docxZip.file('word/document.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Docx smoke test</w:t></w:r></w:p></w:body></w:document>');
    const docxBuf = await docxZip.generateAsync({ type: 'nodebuffer' });
    const docxResult = await mammoth.extractRawText({ buffer: docxBuf });
    const docxOk = docxResult.value.includes('Docx smoke test');

    const xlsxWorkbook = new ExcelJS.Workbook();
    const xlsxSheet = xlsxWorkbook.addWorksheet('Test');
    xlsxSheet.addRow(['alpha', 'beta']);
    xlsxSheet.addRow(['one', 'two']);
    const xlsxBuf = await xlsxWorkbook.xlsx.writeBuffer();
    const xlsxReload = new ExcelJS.Workbook();
    await (xlsxReload.xlsx.load as (b: ArrayBuffer) => Promise<unknown>)(xlsxBuf as ArrayBuffer);
    const xlsxSheetReload = xlsxReload.getWorksheet('Test');
    const xlsxOk = xlsxSheetReload?.getCell('A1').value === 'alpha' && xlsxSheetReload?.getCell('B2').value === 'two';

    console.log('[selftest] docRender', JSON.stringify({ docx: docxOk, xlsx: xlsxOk }));

    const sttServer = http.createServer((req, res) => {
      let body = Buffer.alloc(0);
      req.on('data', (chunk: Buffer) => { body = Buffer.concat([body, chunk]); });
      req.on('end', () => {
        if (req.url === '/inference' && req.method === 'POST') {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ text: `stt-http-e2e-ok bytes=${body.length}` }));
        } else {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'not found' }));
        }
      });
    });
    await new Promise<void>((resolve) => sttServer.listen(0, '127.0.0.1', resolve));
    const sttAddr = sttServer.address();
    const sttPort = typeof sttAddr === 'object' && sttAddr ? sttAddr.port : 0;
    let sttHttpOk = false;
    let sttTextMatch = false;
    try {
      const sttResult = await transcribeBuffer(
        { url: `http://127.0.0.1:${sttPort}/inference`, model: '', language: 'ko' },
        new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]).buffer,
      );
      sttHttpOk = sttResult.ok === true;
      sttTextMatch = (sttResult.text ?? '').includes('stt-http-e2e-ok');
    } catch {
      sttHttpOk = false;
    }
    await new Promise<void>((resolve) => sttServer.close(() => resolve()));
    console.log('[selftest] sttHttp', JSON.stringify({ httpOk: sttHttpOk, textMatch: sttTextMatch }));

    const uiSettings = getSettings();
    console.log('[selftest] ui', JSON.stringify({
      pet: typeof uiSettings.desktopPet === 'boolean',
      island: typeof uiSettings.dynamicIsland === 'boolean',
    }));

    const mobileTest = new MobileServer(() => ({ active: process.cwd(), roots: [process.cwd()] }), 0);
    const mobileStatus = await mobileTest.start();
    let mobileOk = false;
    let mobileUnauth = 0;
    try {
      const auth = await fetch(`http://127.0.0.1:${mobileStatus.port}/api/status?token=${mobileStatus.token}`);
      const payload = await auth.json() as { ok?: boolean; workspace?: string };
      mobileOk = auth.status === 200 && payload.ok === true && typeof payload.workspace === 'string';
      const unauth = await fetch(`http://127.0.0.1:${mobileStatus.port}/api/status`);
      mobileUnauth = unauth.status;
    } catch {
      mobileOk = false;
    }
    await mobileTest.stop();
    console.log('[selftest] mobile', JSON.stringify({
      start: mobileStatus.running && mobileStatus.port > 0,
      statusOk: mobileOk,
      tokenGuard: mobileUnauth === 401,
    }));

    const histFile = path.join(os.tmpdir(), `minitok-agent-history-${Date.now()}.json`);
    const histStore = new AgentHistoryStore(histFile);
    histStore.save([{ role: 'user', content: 'persist-me' }, { role: 'assistant', content: 'persisted-ok' }]);
    const histLoaded = new AgentHistoryStore(histFile).get();
    const histCleared = histStore.clear();
    const histEmpty = new AgentHistoryStore(histFile).get().length === 0;
    rmR(histFile, { force: true });
    console.log('[selftest] agentHistory', JSON.stringify({
      persisted: histLoaded.length === 2 && histLoaded[1]?.content === 'persisted-ok',
      roles: histLoaded[0]?.role === 'user' && histLoaded[1]?.role === 'assistant',
      cleared: histCleared && histEmpty,
    }));

    console.log('[selftest] SELFTEST_OK');
  } catch (err) {
    console.log('[selftest] SELFTEST_FAIL', err instanceof Error ? err.message : String(err));
    if (err instanceof Error && err.stack) console.log('[selftest] STACK', err.stack);
  }
  setTimeout(() => app.quit(), 300);
}

app.whenReady().then(() => {
  workspaceState = loadWorkspaceState();
  session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => {
    callback(permission === 'media');
  });
  registerIpc();
  registerKeychainIpc();
  registerUpdaterIpc();
  registerSkillArchiveIpc();
  initAutoUpdater();
  registerChatIpc();
  registerSearchIpc(() => ({ active: workspaceState.active, roots: workspaceState.roots }));
  registerAgentIpc(() => ({ active: workspaceState.active, roots: workspaceState.roots }));
  registerSkillsIpc(() => ({ active: workspaceState.active, roots: workspaceState.roots }));
  registerMemoryIpc();
  registerEvolutionIpc();
  registerQuickNote();
  registerLiveVoice(() => mainWindow);
  if (mainWindow) registerPluginHostIpc(mainWindow);
  if (mainWindow) registerInAppBrowserIpc(mainWindow);
  registerGitIpc(() => ({ active: workspaceState.active, roots: workspaceState.roots }));
  registerHunksIpc(() => ({ active: workspaceState.active, roots: workspaceState.roots }));
  registerCheckpointIpc(() => ({ active: workspaceState.active, roots: workspaceState.roots }));
  registerHooksIpc();
  registerDocsIpc();
  registerSttIpc();
  registerGoalsIpc(dispatchAutonomousGoal);
  ipcMain.handle('goals:ready', () => {
    goalsRendererReady = true;
    flushPendingGoalRuns();
    return { ok: true };
  });
  registerAgentHistoryIpc();
  registerIssuesIpc();
  registerPluginsIpc(() => ({ active: workspaceState.active, roots: workspaceState.roots }));
  ipcMain.handle('browser:open-external', (_e, url: string) => openExternalUrl(String(url ?? '')));
  ipcMain.handle('browser:normalize', (_e, url: string) => normalizeBrowserUrl(String(url ?? '')));
  registerArchivesIpc(() => ({ active: workspaceState.active }));
  registerMobileIpc(() => ({ active: workspaceState.active, roots: workspaceState.roots }));
  registerDiscussionsIpc();
  registerCollaborationIpc();
  registerNotificationsIpc();
  registerDeepLink();
  registerFilePreviewIpc();
  registerChatAttachmentIpc();
  registerFeedbackIpc();
  registerAttentionIpc();
  registerPromptSuggestionsIpc();
  registerNetworkDiagnosticsIpc();
  registerSystemFileOpenIpc();
  registerWindowExtrasIpc();
  registerAppExtrasIpc();
  registerDirectoryPickerIpc();
  registerDataDirectoryIpc();
  registerLogIpc();
  registerOverlayChannelsIpc();
  registerLinkPreviewIpc();
  registerVideoPreviewIpc();
  registerBrowserDownloadsIpc();
  registerNetworkProxyIpc();
  registerByokIpc();
  registerVoiceFnShortcutIpc();
  registerAppshotIpc();
  registerAgentPolishIpc();
  const openedArgvFiles = process.argv.filter((a) => /\.(png|jpe?g|gif|webp|bmp|svg|txt|md|json|csv|pdf)$/i.test(a));
  if (openedArgvFiles.length) queuePendingFiles(openedArgvFiles);

  ipcMain.handle('canvas:save', async (_e, data: unknown) => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const dir = path.join(app.getPath('userData'), 'canvases');
    fs.mkdirSync(dir, { recursive: true });
    const id = `canvas-${Date.now()}`;
    fs.writeFileSync(path.join(dir, `${id}.json`), JSON.stringify(data, null, 2), 'utf-8');
    return { ok: true, id };
  });
  ipcMain.handle('canvas:load', async (_e, id: string) => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const file = path.join(app.getPath('userData'), 'canvases', `${id}.json`);
    if (!fs.existsSync(file)) return null;
    return JSON.parse(fs.readFileSync(file, 'utf-8'));
  });
  ipcMain.handle('canvas:export', async (_e, data: unknown) => {
    const { dialog } = await import('electron');
    const fs = await import('node:fs');
    const result = await dialog.showSaveDialog({ defaultPath: 'canvas.json', filters: [{ name: 'JSON', extensions: ['json'] }] });
    if (result.canceled || !result.filePath) return { ok: false };
    fs.writeFileSync(result.filePath, JSON.stringify(data, null, 2), 'utf-8');
    return { ok: true, path: result.filePath };
  });

  const mcpHost = new McpHostClient(path.join(__dirname, 'mcp', 'host-entry.js'), app.getPath('userData'));
  mcpHostRef = mcpHost;
  mcpHost.start();
  ipcMain.handle('mcp:list-configs', () => mcpHost.request('loadConfigs'));
  ipcMain.handle('mcp:save-config', async (_e, config: import('../shared/types.js').McpServerConfig) => {
    const list = (await mcpHost.request<import('../shared/types.js').McpServerConfig[]>('loadConfigs')).filter((c) => c.id !== config.id);
    list.push(config);
    await mcpHost.request('saveConfigs', list);
    return { ok: true };
  });
  ipcMain.handle('mcp:remove-config', async (_e, id: string) => {
    await mcpHost.request('disconnect', id);
    const list = (await mcpHost.request<import('../shared/types.js').McpServerConfig[]>('loadConfigs')).filter((c) => c.id !== id);
    await mcpHost.request('saveConfigs', list);
    return { ok: true };
  });
  ipcMain.handle('mcp:connect', async (_e, id: string) => {
    const configs = await mcpHost.request<import('../shared/types.js').McpServerConfig[]>('loadConfigs');
    const cfg = configs.find((c) => c.id === id);
    if (!cfg) throw new Error(`unknown server ${id}`);
    await mcpHost.request('connect', cfg);
    return { ok: true };
  });
  ipcMain.handle('mcp:disconnect', async (_e, id: string) => {
    await mcpHost.request('disconnect', id);
    return { ok: true };
  });
  ipcMain.handle('mcp:status', () => mcpHost.request('statusAll'));
  ipcMain.handle('mcp:tools', async (_e, id: string) => mcpHost.request('listTools', id));
  ipcMain.handle('mcp:call', async (_e, opts: { id: string; tool: string; args: Record<string, unknown> }) =>
    mcpHost.request('callTool', opts.id, opts.tool, opts.args),
  );
  ipcMain.handle('mcp:resource-read', async (_e, _uri: string) => {
    return { content: [], mimeType: 'text/plain' };
  });

  createWindow();
  createTray();
  if (!process.argv.includes('--probe') && !process.argv.includes('--selftest')) {
    try {
      restoreSchedules(dispatchAutonomousGoal);
    } catch (e) {
      console.error('[goals] restoreSchedules failed', e);
    }
  }
  if (process.argv.includes('--probe') && mainWindow) {
    const wc = mainWindow.webContents;
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      console.log(ok ? '[probe] PROBE_OK' : '[probe] PROBE_FAIL');
      setTimeout(() => app.quit(), 200);
    };
    wc.once('did-finish-load', () => setTimeout(() => finish(true), 3000));
    wc.once('did-fail-load', () => finish(false));
    wc.once('render-process-gone', () => finish(false));
    setTimeout(() => finish(false), 15000);
  }
  if (process.argv.includes('--selftest') && mainWindow) {
    mainWindow.webContents.once('did-finish-load', () => { void runSelfTest(); });
    setTimeout(() => app.quit(), 60000);
  }
  app.on('activate', () => { if (!mainWindow || mainWindow.isDestroyed()) createWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('before-quit', () => {
  try { mcpHostRef?.stop(); } catch (e) { console.error('[quit] mcpHost.stop failed', e); }
  try { stopAllSchedules(); } catch (e) { console.error('[quit] stopAllSchedules failed', e); }
  try { terminalManager.killAll(); } catch (e) { console.error('[quit] killAll failed', e); }
  if (tray && !tray.isDestroyed()) { tray.destroy(); tray = null; }
});
