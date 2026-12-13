import { app, ipcMain } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
const MAX_THREADS = 500;
const MAX_MESSAGES_PER_THREAD = 2000;
export class DiscussionStore {
    threads = new Map();
    filePath;
    constructor(filePath) {
        this.filePath = filePath;
        this.load();
    }
    load() {
        try {
            const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf-8'));
            if (!Array.isArray(parsed))
                return;
            for (const item of parsed) {
                if (!item || typeof item !== 'object')
                    continue;
                const entry = item;
                if (!entry.thread || typeof entry.thread.id !== 'string')
                    continue;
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
                if (this.threads.size >= MAX_THREADS)
                    break;
            }
        }
        catch {
            this.threads = new Map();
        }
    }
    persist() {
        try {
            fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
            const tmp = `${this.filePath}.tmp`;
            fs.writeFileSync(tmp, JSON.stringify([...this.threads.values()], null, 2), 'utf-8');
            fs.renameSync(tmp, this.filePath);
        }
        catch { /* ignore write errors */ }
    }
    list() {
        return [...this.threads.values()]
            .map((entry) => ({ ...entry.thread, messageCount: entry.messages.length }))
            .sort((a, b) => b.updatedAt - a.updatedAt);
    }
    get(id) {
        const entry = this.threads.get(id);
        if (!entry)
            return null;
        return {
            ...entry.thread,
            messageCount: entry.messages.length,
            messages: [...entry.messages].sort((a, b) => a.createdAt - b.createdAt),
        };
    }
    create(input) {
        const title = String(input.title ?? '').trim().slice(0, 300);
        if (!title)
            throw new Error('title is required');
        const now = Date.now();
        const thread = {
            id: crypto.randomUUID(),
            title,
            author: String(input.author ?? 'you').trim().slice(0, 80) || 'you',
            status: 'open',
            createdAt: now,
            updatedAt: now,
            messageCount: 0,
        };
        const messages = [];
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
    addMessage(threadId, input) {
        const entry = this.threads.get(threadId);
        if (!entry)
            return null;
        const body = String(input.body ?? '').trim().slice(0, 16000);
        if (!body)
            return null;
        const msg = {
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
    setStatus(id, status) {
        const entry = this.threads.get(id);
        if (!entry)
            return null;
        entry.thread.status = status;
        entry.thread.updatedAt = Date.now();
        this.persist();
        return { ...entry.thread, messageCount: entry.messages.length };
    }
    remove(id) {
        if (!this.threads.has(id))
            return false;
        this.threads.delete(id);
        this.persist();
        return true;
    }
}
let defaultStore = null;
export function discussionStore() {
    if (!defaultStore)
        defaultStore = new DiscussionStore(path.join(app.getPath('userData'), 'discussions.json'));
    return defaultStore;
}
export function registerDiscussionsIpc() {
    ipcMain.handle('discussions:list', () => discussionStore().list());
    ipcMain.handle('discussions:get', (_e, id) => {
        const result = discussionStore().get(String(id ?? ''));
        if (!result)
            throw new Error(`discussion not found: ${id}`);
        return result;
    });
    ipcMain.handle('discussions:create', (_e, input) => {
        return discussionStore().create({
            title: typeof input?.title === 'string' ? input.title : '',
            author: input?.author,
            body: input?.body,
        });
    });
    ipcMain.handle('discussions:add-message', (_e, threadId, input) => {
        const msg = discussionStore().addMessage(String(threadId ?? ''), {
            author: input?.author,
            body: typeof input?.body === 'string' ? input.body : '',
        });
        if (!msg)
            throw new Error(`thread not found or empty body: ${threadId}`);
        return msg;
    });
    ipcMain.handle('discussions:set-status', (_e, threadId, status) => {
        const result = discussionStore().setStatus(String(threadId ?? ''), status === 'closed' ? 'closed' : 'open');
        if (!result)
            throw new Error(`thread not found: ${threadId}`);
        return result;
    });
    ipcMain.handle('discussions:remove', (_e, threadId) => discussionStore().remove(String(threadId ?? '')));
}
//# sourceMappingURL=discussions.js.map