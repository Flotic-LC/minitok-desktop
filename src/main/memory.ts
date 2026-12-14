import { app, ipcMain, BrowserWindow } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export type MemoryScope = 'global' | 'project';

export interface MemoryEntry {
  id: string;
  content: string;
  tags: string[];
  scope: MemoryScope;
  createdAt: number;
  updatedAt: number;
}

export interface MemoryInput {
  content: string;
  tags?: string[];
  scope?: MemoryScope;
}

const MAX_ENTRIES = 300;
const MAX_CONTENT = 2000;
const MAX_TAGS = 8;
const MAX_PROMPT_CHARS = 4000;

function normalizeTags(tags: unknown): string[] {
  if (!Array.isArray(tags)) return [];
  return tags
    .filter((t): t is string => typeof t === 'string')
    .map((t) => t.trim().toLowerCase())
    .filter((t) => t.length > 0 && t.length <= 32)
    .slice(0, MAX_TAGS);
}

function normalizeScope(scope: unknown): MemoryScope {
  return scope === 'project' ? 'project' : 'global';
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9가-힣_]+/)
    .filter((t) => t.length >= 2)
    .slice(0, 60);
}

export class MemoryStore {
  private entries: MemoryEntry[] = [];
  readonly filePath: string;

  constructor(filePath: string) {
    this.filePath = filePath;
    this.entries = this.load();
  }

  private load(): MemoryEntry[] {
    try {
      const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf-8')) as unknown;
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter((e): e is MemoryEntry => Boolean(e) && typeof e === 'object' && typeof (e as MemoryEntry).id === 'string' && typeof (e as MemoryEntry).content === 'string')
        .map((e) => ({
          id: e.id,
          content: String(e.content).slice(0, MAX_CONTENT),
          tags: normalizeTags(e.tags),
          scope: normalizeScope(e.scope),
          createdAt: typeof e.createdAt === 'number' ? e.createdAt : Date.now(),
          updatedAt: typeof e.updatedAt === 'number' ? e.updatedAt : Date.now(),
        }))
        .slice(0, MAX_ENTRIES);
    } catch {
      return [];
    }
  }

  private persist(): void {
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      const tmp = `${this.filePath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.entries, null, 2), 'utf-8');
      fs.renameSync(tmp, this.filePath);
    } catch { /* ignore write failures */ }
  }

  list(query?: string): MemoryEntry[] {
    if (!query || !query.trim()) return [...this.entries].sort((a, b) => b.updatedAt - a.updatedAt);
    return this.relevant(query, 50);
  }

  add(input: MemoryInput): MemoryEntry {
    const content = typeof input?.content === 'string' ? input.content.trim() : '';
    if (!content) throw new Error('content is required');
    if (content.length > MAX_CONTENT) throw new Error(`content exceeds ${MAX_CONTENT} characters`);
    const duplicate = this.entries.find((e) => e.content === content);
    if (duplicate) return duplicate;

    const now = Date.now();
    const entry: MemoryEntry = {
      id: crypto.randomUUID(),
      content,
      tags: normalizeTags(input.tags),
      scope: normalizeScope(input.scope),
      createdAt: now,
      updatedAt: now,
    };
    this.entries.unshift(entry);
    this.entries = this.entries.slice(0, MAX_ENTRIES);
    this.persist();
    return entry;
  }

  update(id: string, patch: { content?: string; tags?: string[]; scope?: MemoryScope }): MemoryEntry | null {
    const entry = this.entries.find((e) => e.id === id);
    if (!entry) return null;
    if (typeof patch?.content === 'string') {
      const content = patch.content.trim();
      if (!content) throw new Error('content cannot be empty');
      if (content.length > MAX_CONTENT) throw new Error(`content exceeds ${MAX_CONTENT} characters`);
      entry.content = content;
    }
    if (patch?.tags !== undefined) entry.tags = normalizeTags(patch.tags);
    if (patch?.scope !== undefined) entry.scope = normalizeScope(patch.scope);
    entry.updatedAt = Date.now();
    this.persist();
    return entry;
  }

  remove(id: string): boolean {
    const before = this.entries.length;
    this.entries = this.entries.filter((e) => e.id !== id);
    if (this.entries.length === before) return false;
    this.persist();
    return true;
  }

  clear(): void {
    this.entries = [];
    this.persist();
  }

  relevant(text: string, limit = 8): MemoryEntry[] {
    const queryTokens = tokenize(text);
    if (queryTokens.length === 0) return this.entries.slice(0, limit);
    const N = this.entries.length || 1;
    const docFreq = new Map<string, number>();
    for (const entry of this.entries) {
      const hay = `${entry.content} ${entry.tags.join(' ')}`.toLowerCase();
      const seen = new Set<string>();
      for (const t of queryTokens) {
        if (!seen.has(t) && hay.includes(t)) {
          docFreq.set(t, (docFreq.get(t) ?? 0) + 1);
          seen.add(t);
        }
      }
    }
    const avgLen = this.entries.reduce((sum, e) => sum + e.content.length, 0) / N;
    const k1 = 1.5;
    const b = 0.75;
    const scored = this.entries.map((entry) => {
      const hay = `${entry.content} ${entry.tags.join(' ')}`.toLowerCase();
      const docLen = entry.content.length;
      let score = 0;
      for (const token of new Set(queryTokens)) {
        if (!hay.includes(token)) continue;
        const df = docFreq.get(token) ?? 0;
        const idf = Math.log((N - df + 0.5) / (df + 0.5) + 1);
        const tf = (hay.split(token).length - 1);
        const normTf = (tf * (k1 + 1)) / (tf + k1 * (1 - b + b * docLen / (avgLen || 1)));
        score += idf * normTf;
      }
      const recency = (entry.updatedAt / Date.now()) * 0.1;
      return { entry, score: score + recency };
    }).filter((s) => s.score > 0).sort((a, b) => b.score - a.score);
    if (scored.length === 0) return [...this.entries].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, limit);
    return scored.slice(0, limit).map((s) => s.entry);
  }

  query(opts: { text?: string; tags?: string[]; scope?: MemoryScope; limit?: number }): MemoryEntry[] {
    let results = opts.text ? this.relevant(opts.text, opts.limit ?? 20) : [...this.entries].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, opts.limit ?? 20);
    if (opts.tags && opts.tags.length > 0) {
      const tagSet = new Set(opts.tags.map((t) => t.toLowerCase()));
      results = results.filter((e) => e.tags.some((t) => tagSet.has(t)));
    }
    if (opts.scope) {
      results = results.filter((e) => e.scope === opts.scope);
    }
    return results;
  }

  upsert(input: MemoryInput & { id?: string }): MemoryEntry {
    if (input.id) {
      const existing = this.update(input.id, input);
      if (existing) return existing;
    }
    return this.add(input);
  }
}

let defaultStore: MemoryStore | null = null;

export function memoryStore(): MemoryStore {
  if (!defaultStore) defaultStore = new MemoryStore(path.join(app.getPath('userData'), 'memory.json'));
  return defaultStore;
}

export function buildMemoryPrompt(entries: MemoryEntry[]): string {
  if (entries.length === 0) return '';
  const lines = entries.map((e) => `- [${e.scope}] ${e.content}${e.tags.length ? ` (tags: ${e.tags.join(', ')})` : ''}`);
  return `Long-term memory (durable user preferences and project facts; respect them unless the user changes them):\n${lines.join('\n')}`.slice(0, MAX_PROMPT_CHARS);
}

export interface UserMemorySettings {
  autoCapture: boolean;
  promptInjection: boolean;
  scope: MemoryScope;
}

const USER_MEMORY_DEFAULTS: UserMemorySettings = { autoCapture: true, promptInjection: true, scope: 'global' };

function userMemorySettingsPath(): string {
  return path.join(app.getPath('userData'), 'user-memory-settings.json');
}

function readUserMemorySettings(): UserMemorySettings {
  try {
    const parsed = JSON.parse(fs.readFileSync(userMemorySettingsPath(), 'utf8')) as Partial<UserMemorySettings>;
    return {
      autoCapture: typeof parsed.autoCapture === 'boolean' ? parsed.autoCapture : USER_MEMORY_DEFAULTS.autoCapture,
      promptInjection:
        typeof parsed.promptInjection === 'boolean' ? parsed.promptInjection : USER_MEMORY_DEFAULTS.promptInjection,
      scope: parsed.scope === 'project' || parsed.scope === 'global' ? parsed.scope : USER_MEMORY_DEFAULTS.scope,
    };
  } catch {
    return { ...USER_MEMORY_DEFAULTS };
  }
}

export function registerMemoryIpc(): void {
  ipcMain.handle('memory:list', (_e, query?: string) => memoryStore().list(typeof query === 'string' ? query : undefined));
  ipcMain.handle('memory:add', (_e, input: MemoryInput) => memoryStore().add(input));
  ipcMain.handle('memory:update', (_e, id: string, patch: { content?: string; tags?: string[]; scope?: MemoryScope }) =>
    memoryStore().update(String(id), patch ?? {}));
  ipcMain.handle('memory:delete', (_e, id: string) => memoryStore().remove(String(id)));
  ipcMain.handle('memory:clear', () => { memoryStore().clear(); return { ok: true }; });
  ipcMain.handle('memory:query', (_e, opts: { text?: string; tags?: string[]; scope?: MemoryScope; limit?: number }) =>
    memoryStore().query(opts ?? {}));
  ipcMain.handle('memory:upsert', (_e, input: MemoryInput & { id?: string }) => memoryStore().upsert(input));

  ipcMain.handle('user-memory:read', () => {
    const settings = readUserMemorySettings();
    const entries = memoryStore().list();
    return { settings, entries };
  });
  ipcMain.handle('user-memory:clear', () => {
    memoryStore().clear();
    return { ok: true };
  });
  ipcMain.handle('user-memory:settings-update', (_e, patch: Partial<UserMemorySettings>) => {
    const next: UserMemorySettings = {
      autoCapture: typeof patch?.autoCapture === 'boolean' ? patch.autoCapture : readUserMemorySettings().autoCapture,
      promptInjection:
        typeof patch?.promptInjection === 'boolean' ? patch.promptInjection : readUserMemorySettings().promptInjection,
      scope: patch?.scope === 'project' || patch?.scope === 'global' ? patch.scope : readUserMemorySettings().scope,
    };
    try {
      fs.writeFileSync(userMemorySettingsPath(), JSON.stringify(next, null, 2), 'utf8');
    } catch { /* ignore */ }
    const win = BrowserWindow.getAllWindows().find((w) => !w.isDestroyed());
    win?.webContents.send('user-memory:settings-changed', next);
    return next;
  });
  ipcMain.handle('user-memory:get-settings', () => readUserMemorySettings());
  ipcMain.handle('user-memory:open', () => {
    const win = BrowserWindow.getAllWindows().find((w) => !w.isDestroyed());
    win?.webContents.send('tray:navigate', 'memory');
    return { ok: true };
  });
}
