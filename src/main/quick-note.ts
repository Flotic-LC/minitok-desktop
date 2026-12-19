import { app, BrowserWindow, globalShortcut, ipcMain, clipboard, nativeTheme } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface QuickNoteItem {
  id: string;
  text: string;
  createdAt: number;
  updatedAt: number;
  archived: boolean;
}

interface QuickNoteStore {
  notes: QuickNoteItem[];
  activeId: string | null;
}

let win: BrowserWindow | null = null;

const notePath = () => path.join(app.getPath('userData'), 'quick-note.json');

function newId(): string {
  return crypto.randomUUID();
}

function migrate(raw: unknown): QuickNoteStore {
  if (raw && typeof raw === 'object' && Array.isArray((raw as QuickNoteStore).notes)) {
    const s = raw as QuickNoteStore;
    const notes = s.notes.filter((n) => n && typeof n.id === 'string');
    return {
      notes: notes.map((n) => ({
        id: n.id,
        text: String(n.text ?? ''),
        createdAt: Number(n.createdAt) || Date.now(),
        updatedAt: Number(n.updatedAt) || Date.now(),
        archived: n.archived === true,
      })),
      activeId: typeof s.activeId === 'string' && notes.some((n) => n.id === s.activeId)
        ? s.activeId
        : notes[0]?.id ?? null,
    };
  }
  // legacy single-note: { text, updatedAt }
  const legacy = (raw ?? {}) as { text?: string; updatedAt?: number };
  const text = String(legacy.text ?? '');
  if (!text.trim()) return { notes: [], activeId: null };
  const now = Number(legacy.updatedAt) || Date.now();
  const note: QuickNoteItem = { id: newId(), text, createdAt: now, updatedAt: now, archived: false };
  return { notes: [note], activeId: note.id };
}

function readStore(): QuickNoteStore {
  try {
    return migrate(JSON.parse(fs.readFileSync(notePath(), 'utf8')));
  } catch {
    return { notes: [], activeId: null };
  }
}

function writeStore(store: QuickNoteStore): void {
  fs.writeFileSync(notePath(), JSON.stringify(store, null, 2), 'utf8');
}

function activeNote(store: QuickNoteStore): QuickNoteItem | null {
  return store.notes.find((n) => n.id === store.activeId && !n.archived) ?? null;
}

function ensureNote(store: QuickNoteStore): QuickNoteItem {
  const existing = activeNote(store);
  if (existing) return existing;
  const note: QuickNoteItem = {
    id: newId(),
    text: '',
    createdAt: Date.now(),
    updatedAt: Date.now(),
    archived: false,
  };
  store.notes.unshift(note);
  store.activeId = note.id;
  return note;
}

function toggle() {
  if (win && !win.isDestroyed()) {
    if (win.isVisible()) win.hide();
    else { win.show(); win.focus(); }
    return;
  }
  win = new BrowserWindow({
    width: 360, height: 420, minWidth: 280, minHeight: 240,
    frame: false, alwaysOnTop: true, skipTaskbar: true, show: false,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#1c1c1e' : '#ffffff',
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'index.js'),
      contextIsolation: true,
      sandbox: false,
    },
  });
  win.loadFile(path.join(__dirname, '..', 'renderer', 'quick-note.html'));
  win.once('ready-to-show', () => win?.show());
  win.on('closed', () => { win = null; });
}

export function registerQuickNote() {
  let lastDeleted: { note: QuickNoteItem; index: number } | null = null;
  ipcMain.handle('quicknote:list', () => {
    const store = readStore();
    return { notes: store.notes, activeId: store.activeId };
  });

  ipcMain.handle('quicknote:add', () => {
    const store = readStore();
    const note: QuickNoteItem = {
      id: newId(),
      text: '',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      archived: false,
    };
    store.notes.unshift(note);
    store.activeId = note.id;
    writeStore(store);
    return { notes: store.notes, activeId: store.activeId };
  });

  ipcMain.handle('quicknote:update', (_e, id: string, text: string) => {
    const store = readStore();
    const note = store.notes.find((n) => n.id === id);
    if (!note) return false;
    note.text = String(text);
    note.updatedAt = Date.now();
    writeStore(store);
    return true;
  });

  ipcMain.handle('quicknote:delete', (_e, id: string) => {
    const store = readStore();
    const idx = store.notes.findIndex((n) => n.id === id);
    if (idx < 0) return false;
    lastDeleted = { note: store.notes[idx], index: idx };
    store.notes.splice(idx, 1);
    if (store.activeId === id) store.activeId = store.notes.find((n) => !n.archived)?.id ?? null;
    writeStore(store);
    return true;
  });

  ipcMain.handle('quicknote:set-archived', (_e, id: string, archived: boolean) => {
    const store = readStore();
    const note = store.notes.find((n) => n.id === id);
    if (!note) return false;
    note.archived = archived === true;
    note.updatedAt = Date.now();
    if (note.archived && store.activeId === id) {
      store.activeId = store.notes.find((n) => !n.archived)?.id ?? null;
    }
    writeStore(store);
    return true;
  });

  ipcMain.handle('quicknote:select', (_e, id: string) => {
    const store = readStore();
    if (!store.notes.some((n) => n.id === id)) return false;
    store.activeId = id;
    writeStore(store);
    return true;
  });

  // legacy: active note text
  ipcMain.handle('quicknote:get', () => activeNote(readStore())?.text ?? '');

  ipcMain.handle('quicknote:save', (_e, text: string) => {
    const store = readStore();
    const note = ensureNote(store);
    note.text = String(text);
    note.updatedAt = Date.now();
    writeStore(store);
    return true;
  });

  ipcMain.handle('quicknote:toggle', () => { toggle(); return true; });
  ipcMain.on('quicknote:hide', () => { win?.hide(); });

  ipcMain.handle('quicknote:copy', (_e, id: string) => {
    try {
      const store = readStore();
      const note = store.notes.find((n) => n.id === id);
      if (!note) return false;
      clipboard.writeText(note.text);
      return true;
    } catch {
      return false;
    }
  });

  ipcMain.handle('quicknote:copy-selection', (_e, text: string) => {
    try {
      clipboard.writeText(String(text ?? ''));
      return true;
    } catch {
      return false;
    }
  });

  ipcMain.handle('quicknote:read-clipboard', () => {
    try {
      return clipboard.readText();
    } catch {
      return '';
    }
  });

  ipcMain.handle('quicknote:delete-undo', () => {
    if (!lastDeleted) return false;
    const store = readStore();
    const at = Math.min(lastDeleted.index, store.notes.length);
    store.notes.splice(at, 0, lastDeleted.note);
    if (!store.activeId) store.activeId = lastDeleted.note.id;
    lastDeleted = null;
    writeStore(store);
    return true;
  });

  ipcMain.handle('quicknote:show-window', () => {
    if (win && !win.isDestroyed()) { win.show(); win.focus(); }
    else toggle();
    return true;
  });
  ipcMain.handle('quicknote:close-window', () => {
    win?.hide();
    return true;
  });

  ipcMain.handle('quicknote:image-save', (_e, input: { dataUrl?: string; name?: string }) => {
    try {
      const raw = String(input?.dataUrl ?? '');
      const m = /^data:image\/(png|jpe?g|gif|webp);base64,(.+)$/.exec(raw);
      if (!m) return { ok: false, error: 'not an image data url' };
      const dir = path.join(app.getPath('userData'), 'quick-note-images');
      fs.mkdirSync(dir, { recursive: true });
      const ext = m[1] === 'jpeg' ? 'jpg' : m[1];
      const fname = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      fs.writeFileSync(path.join(dir, fname), Buffer.from(m[2], 'base64'));
      return { ok: true, path: path.join(dir, fname) };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

  const viewStatePath = () => path.join(app.getPath('userData'), 'quick-note-view-state.json');
  ipcMain.handle('quicknote:view-state-get', () => {
    try {
      return JSON.parse(fs.readFileSync(viewStatePath(), 'utf8'));
    } catch {
      return {};
    }
  });
  ipcMain.handle('quicknote:view-state-update', (_e, state: Record<string, unknown>) => {
    try {
      fs.writeFileSync(viewStatePath(), JSON.stringify(state ?? {}, null, 2), 'utf8');
      return true;
    } catch {
      return false;
    }
  });

  ipcMain.handle('quicknote:window-appearance-get', () => ({
    theme: process.platform === 'win32' ? 'dark' : 'light',
  }));

  ipcMain.handle('quicknote:track-interaction', (_e, kind: string) => {
    // local-only counter, no telemetry export
    try {
      const p = path.join(app.getPath('userData'), 'quick-note-interactions.json');
      const cur = JSON.parse(fs.readFileSync(p, 'utf8')) as Record<string, number>;
      const k = String(kind ?? 'unknown');
      cur[k] = (cur[k] ?? 0) + 1;
      fs.writeFileSync(p, JSON.stringify(cur, null, 2), 'utf8');
      return true;
    } catch {
      return false;
    }
  });

  ipcMain.handle('quicknote:onboarding-required', () => {
    try {
      const p = path.join(app.getPath('userData'), 'quick-note-onboarding.json');
      return !fs.existsSync(p);
    } catch {
      return false;
    }
  });
  ipcMain.handle('quicknote:onboarding-ensure', () => {
    try {
      const p = path.join(app.getPath('userData'), 'quick-note-onboarding.json');
      if (!fs.existsSync(p)) fs.writeFileSync(p, JSON.stringify({ at: Date.now() }), 'utf8');
      return true;
    } catch {
      return false;
    }
  });

  try {
    globalShortcut.register('CommandOrControl+Alt+N', toggle);
  } catch {
    // ignore shortcut registration failures (e.g., headless CI)
  }
  app.on('will-quit', () => {
    try { globalShortcut.unregister('CommandOrControl+Alt+N'); } catch { /* noop */ }
  });
}
