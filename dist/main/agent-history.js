import { app, ipcMain } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
const MAX_MESSAGES = 100;
const MAX_CONTENT = 16000;
function sanitize(input) {
    if (!Array.isArray(input))
        return [];
    return input
        .filter((m) => Boolean(m) && typeof m === 'object')
        .map((m) => ({
        role: m.role === 'assistant' ? 'assistant' : 'user',
        content: String(m.content ?? '').slice(0, MAX_CONTENT),
    }))
        .filter((m) => m.content.trim().length > 0)
        .slice(-MAX_MESSAGES);
}
export class AgentHistoryStore {
    messages = [];
    filePath;
    constructor(filePath) {
        this.filePath = filePath;
        this.messages = this.load();
    }
    load() {
        try {
            return sanitize(JSON.parse(fs.readFileSync(this.filePath, 'utf-8')));
        }
        catch {
            return [];
        }
    }
    persist() {
        try {
            fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
            const tmp = `${this.filePath}.tmp`;
            fs.writeFileSync(tmp, JSON.stringify(this.messages, null, 2), 'utf-8');
            fs.renameSync(tmp, this.filePath);
        }
        catch { /* ignore write errors */ }
    }
    get() {
        return [...this.messages];
    }
    save(messages) {
        this.messages = sanitize(messages);
        this.persist();
        return this.get();
    }
    clear() {
        this.messages = [];
        this.persist();
        return true;
    }
}
let defaultStore = null;
export function agentHistoryStore() {
    if (!defaultStore)
        defaultStore = new AgentHistoryStore(path.join(app.getPath('userData'), 'agent-history.json'));
    return defaultStore;
}
export function registerAgentHistoryIpc() {
    ipcMain.handle('agent-history:get', () => agentHistoryStore().get());
    ipcMain.handle('agent-history:save', (_e, messages) => agentHistoryStore().save(messages));
    ipcMain.handle('agent-history:clear', () => agentHistoryStore().clear());
}
//# sourceMappingURL=agent-history.js.map