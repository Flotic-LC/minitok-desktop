import { app, ipcMain } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { DiscussionMessage, DiscussionThread } from '../shared/types.js';

const MAX_THREADS = 500;
const MAX_MESSAGES_PER_THREAD = 2000;

interface StoredThread {
  thread: DiscussionThread;
  messages: DiscussionMessage[];
}

export class DiscussionStore {
  private threads = new Map<string, StoredThread>();
  readonly filePath: string;

  constructor(filePath: string) {
    this.filePath = filePath;
    this.load();
  }

  private load(): void {
    try {
      const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf-8')) as unknown;
      if (!Array.isArray(parsed)) return;
      for (const item of parsed) {
        if (!item || typeof item !== 'object') continue;
        const entry = item as { thread?: DiscussionThread; messages?: DiscussionMessage[] };
        if (!entry.thread || typeof entry.thread.id !== 'string') continue;
        this.threads.set(entry.thread.id, {
          thread: {
            ...entry.thread,
            title: String(entry.thread.title ?? '').slice(0, 300),
            author: String(entry.thread.author ?? 'anonymous').slice(0, 80),
            status: entry.thread.status === 'closed' ? 'closed' : 'open',
            messageCount: Array.isArray(entry.messages) ? entry.messages.length : 0,
          },
          messages: Array.isArray(entry.messages)
            ? entry.messages.slice(0, MAX_MESSAGES_PER_THREAD)
            : [],
        });
        if (this.threads.size >= MAX_THREADS) break;
      }
    } catch {
      this.threads = new Map();
    }
  }

  private persist(): void {
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      const tmp = `${this.filePath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify([...this.threads.values()], null, 2), 'utf-8');
      fs.renameSync(tmp, this.filePath);
    } catch { /* ignore write errors */ }
  }

  list(): DiscussionThread[] {
    return [...this.threads.values()]
      .map((entry) => ({ ...entry.thread, messageCount: entry.messages.length }))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }

  get(id: string): (DiscussionThread & { messages: DiscussionMessage[] }) | null {
    const entry = this.threads.get(id);
    if (!entry) return null;
    return {
      ...entry.thread,
      messageCount: entry.messages.length,
      messages: [...entry.messages].sort((a, b) => a.createdAt - b.createdAt),
    };
  }

  create(input: { title: string; author?: string; body?: string }): DiscussionThread {
    const title = String(input.title ?? '').trim().slice(0, 300);
    if (!title) throw new Error('title is required');
    const now = Date.now();
    const thread: DiscussionThread = {
      id: crypto.randomUUID(),
      title,
      author: String(input.author ?? 'you').trim().slice(0, 80) || 'you',
      status: 'open',
      createdAt: now,
      updatedAt: now,
      messageCount: 0,
    };
    const messages: DiscussionMessage[] = [];
    if (input.body && input.body.trim()) {
      messages.push({
        id: crypto.randomUUID(),
        threadId: thread.id,
        author: thread.author,
        body: input.body.trim().slice(0, 16000),
        createdAt: now,
      });
    }
    this.threads.set(thread.id, { thread, messages });
    this.persist();
    return { ...thread, messageCount: messages.length };
  }

  addMessage(threadId: string, input: { author?: string; body: string }): DiscussionMessage | null {
    const entry = this.threads.get(threadId);
    if (!entry) return null;
    const body = String(input.body ?? '').trim().slice(0, 16000);
    if (!body) return null;
    const msg: DiscussionMessage = {
      id: crypto.randomUUID(),
      threadId,
      author: String(input.author ?? 'you').trim().slice(0, 80) || 'you',
      body,
      createdAt: Date.now(),
    };
    entry.messages.push(msg);
    if (entry.messages.length > MAX_MESSAGES_PER_THREAD) {
      entry.messages = entry.messages.slice(-MAX_MESSAGES_PER_THREAD);
    }
    entry.thread.updatedAt = msg.createdAt;
    entry.thread.messageCount = entry.messages.length;
    this.persist();
    return msg;
  }

  setStatus(id: string, status: 'open' | 'closed'): DiscussionThread | null {
    const entry = this.threads.get(id);
    if (!entry) return null;
    entry.thread.status = status;
    entry.thread.updatedAt = Date.now();
    this.persist();
    return { ...entry.thread, messageCount: entry.messages.length };
  }

  remove(id: string): boolean {
    if (!this.threads.has(id)) return false;
    this.threads.delete(id);
    this.persist();
    return true;
  }
}

let defaultStore: DiscussionStore | null = null;

export function discussionStore(): DiscussionStore {
  if (!defaultStore) defaultStore = new DiscussionStore(path.join(app.getPath('userData'), 'discussions.json'));
  return defaultStore;
}

export function registerDiscussionsIpc(): void {
  ipcMain.handle('discussions:list', () => discussionStore().list());
  ipcMain.handle('discussions:get', (_e, id: string) => {
    const result = discussionStore().get(String(id ?? ''));
    if (!result) throw new Error(`discussion not found: ${id}`);
    return result;
  });
  ipcMain.handle('discussions:create', (_e, input: { title?: string; author?: string; body?: string }) => {
    return discussionStore().create({
      title: typeof input?.title === 'string' ? input.title : '',
      author: input?.author,
      body: input?.body,
    });
  });
  ipcMain.handle('discussions:add-message', (_e, threadId: string, input: { author?: string; body?: string }) => {
    const msg = discussionStore().addMessage(String(threadId ?? ''), {
      author: input?.author,
      body: typeof input?.body === 'string' ? input.body : '',
    });
    if (!msg) throw new Error(`thread not found or empty body: ${threadId}`);
    return msg;
  });
  ipcMain.handle('discussions:set-status', (_e, threadId: string, status: string) => {
    const result = discussionStore().setStatus(String(threadId ?? ''), status === 'closed' ? 'closed' : 'open');
    if (!result) throw new Error(`thread not found: ${threadId}`);
    return result;
  });
  ipcMain.handle('discussions:remove', (_e, threadId: string) =>
    discussionStore().remove(String(threadId ?? '')));
}
