import { app, ipcMain, BrowserWindow } from 'electron';
import fs from 'node:fs';
import path from 'node:path';

export interface AttentionItem {
  id: string;
  source: string;
  title: string;
  body?: string;
  at: number;
  read: boolean;
}

const MAX = 200;

function inboxPath(): string {
  return path.join(app.getPath('userData'), 'local-inbox.json');
}

function readInbox(): AttentionItem[] {
  try {
    const raw = JSON.parse(fs.readFileSync(inboxPath(), 'utf8'));
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function writeInbox(items: AttentionItem[]): void {
  try {
    fs.writeFileSync(inboxPath(), JSON.stringify(items.slice(0, MAX), null, 2), 'utf8');
  } catch { /* ignore */ }
}

function broadcast(channel: string, payload: unknown): void {
  const win = BrowserWindow.getAllWindows().find((w) => !w.isDestroyed());
  win?.webContents.send(channel, payload);
}

export function attentionRequest(input: { source: string; title: string; body?: string }): AttentionItem {
  const item: AttentionItem = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    source: String(input.source ?? 'app'),
    title: String(input.title ?? ''),
    body: input.body ? String(input.body) : undefined,
    at: Date.now(),
    read: false,
  };
  const items = readInbox();
  items.unshift(item);
  writeInbox(items);
  broadcast('attention:changed', { unread: items.filter((i) => !i.read).length, latest: item });
  return item;
}

function unreadCount(): number {
  return readInbox().filter((i) => !i.read).length;
}

export function registerAttentionIpc(): void {
  ipcMain.handle('attention:request', (_e, input: { source: string; title: string; body?: string }) =>
    attentionRequest(input ?? { source: 'app', title: '' }));
  ipcMain.handle('attention:sources-list', () => {
    const items = readInbox();
    return [...new Set(items.map((i) => i.source))];
  });
  ipcMain.handle('attention:changed', () => ({ unread: unreadCount() }));
  ipcMain.handle('attention:badge-count-report', (_e, count: number) => {
    // Renderer reports its own badge count; we rebroadcast the authoritative inbox count.
    return { unread: unreadCount(), reported: Number(count) || 0 };
  });
  let mutedSources: string[] = [];
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(app.getPath('userData'), 'attention-policy.json'), 'utf8'));
    if (Array.isArray(raw.muted)) mutedSources = raw.muted.map(String);
  } catch { /* none */ }
  ipcMain.handle('attention:policy-set', (_e, policy: { mutedSources?: string[] }) => {
    if (Array.isArray(policy?.mutedSources)) mutedSources = policy.mutedSources.map(String);
    try {
      fs.writeFileSync(path.join(app.getPath('userData'), 'attention-policy.json'), JSON.stringify({ muted: mutedSources }, null, 2), 'utf8');
    } catch { /* ignore */ }
    return { mutedSources };
  });
  ipcMain.handle('attention:usage-report', () => {
    const items = readInbox();
    const bySource: Record<string, number> = {};
    for (const i of items) bySource[i.source] = (bySource[i.source] ?? 0) + 1;
    return { total: items.length, unread: items.filter((i) => !i.read).length, bySource };
  });

  ipcMain.handle('local-inbox:list', () => readInbox());
  ipcMain.handle('local-inbox:history', () => readInbox());
  ipcMain.handle('local-inbox:mark-read', (_e, id: string) => {
    const items = readInbox();
    const t = items.find((i) => i.id === id);
    if (t) t.read = true;
    writeInbox(items);
    broadcast('attention:changed', { unread: unreadCount() });
    return true;
  });
  ipcMain.handle('local-inbox:read-summary', () => {
    const items = readInbox();
    return {
      unread: items.filter((i) => !i.read).length,
      total: items.length,
      latest: items[0] ?? null,
    };
  });
}
