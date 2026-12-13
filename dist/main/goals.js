import { app, ipcMain } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
const MAX_GOALS = 200;
function isStatus(value) {
    return value === 'active' || value === 'done' || value === 'paused';
}
export class GoalStore {
    goals = [];
    filePath;
    constructor(filePath) {
        this.filePath = filePath;
        this.goals = this.load();
    }
    load() {
        try {
            const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf-8'));
            if (!Array.isArray(parsed))
                return [];
            return parsed
                .filter((g) => Boolean(g) && typeof g === 'object')
                .map((g) => ({
                id: String(g.id ?? crypto.randomUUID()),
                title: String(g.title ?? '').slice(0, 200),
                description: String(g.description ?? '').slice(0, 8000),
                status: isStatus(g.status) ? g.status : 'active',
                createdAt: typeof g.createdAt === 'number' ? g.createdAt : Date.now(),
                updatedAt: typeof g.updatedAt === 'number' ? g.updatedAt : Date.now(),
                runs: typeof g.runs === 'number' ? Math.max(0, Math.floor(g.runs)) : 0,
                lastRunAt: typeof g.lastRunAt === 'number' ? g.lastRunAt : null,
            }))
                .filter((g) => g.title.length > 0)
                .slice(0, MAX_GOALS);
        }
        catch {
            return [];
        }
    }
    persist() {
        try {
            fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
            const tmp = `${this.filePath}.tmp`;
            fs.writeFileSync(tmp, JSON.stringify(this.goals, null, 2), 'utf-8');
            fs.renameSync(tmp, this.filePath);
        }
        catch { /* ignore write errors */ }
    }
    list() {
        return [...this.goals].sort((a, b) => b.updatedAt - a.updatedAt);
    }
    get(id) {
        return this.goals.find((g) => g.id === id);
    }
    add(input) {
        const title = String(input.title ?? '').trim().slice(0, 200);
        if (!title)
            throw new Error('goal title is required');
        const now = Date.now();
        const goal = {
            id: crypto.randomUUID(),
            title,
            description: String(input.description ?? '').trim().slice(0, 8000),
            status: 'active',
            createdAt: now,
            updatedAt: now,
            runs: 0,
            lastRunAt: null,
        };
        this.goals.push(goal);
        this.goals = this.goals.slice(-MAX_GOALS);
        this.persist();
        return goal;
    }
    update(id, patch) {
        const goal = this.goals.find((g) => g.id === id);
        if (!goal)
            return null;
        if (typeof patch.title === 'string') {
            const title = patch.title.trim().slice(0, 200);
            if (title)
                goal.title = title;
        }
        if (typeof patch.description === 'string')
            goal.description = patch.description.trim().slice(0, 8000);
        if (isStatus(patch.status))
            goal.status = patch.status;
        goal.updatedAt = Date.now();
        this.persist();
        return goal;
    }
    remove(id) {
        const before = this.goals.length;
        this.goals = this.goals.filter((g) => g.id !== id);
        if (this.goals.length === before)
            return false;
        this.persist();
        return true;
    }
    markRun(id) {
        const goal = this.goals.find((g) => g.id === id);
        if (!goal)
            return null;
        goal.runs += 1;
        goal.lastRunAt = Date.now();
        this.persist();
        return goal;
    }
}
let defaultStore = null;
export function goalStore() {
    if (!defaultStore)
        defaultStore = new GoalStore(path.join(app.getPath('userData'), 'goals.json'));
    return defaultStore;
}
export function registerGoalsIpc() {
    ipcMain.handle('goals:list', () => goalStore().list());
    ipcMain.handle('goals:save', (_e, input) => {
        const store = goalStore();
        if (input && typeof input.id === 'string' && input.id) {
            return store.update(input.id, {
                title: typeof input.title === 'string' ? input.title : undefined,
                description: typeof input.description === 'string' ? input.description : undefined,
                status: input.status,
            });
        }
        if (!input || typeof input.title !== 'string' || !input.title.trim()) {
            throw new Error('title is required');
        }
        return store.add({ title: input.title, description: input.description });
    });
    ipcMain.handle('goals:remove', (_e, id) => goalStore().remove(String(id)));
    ipcMain.handle('goals:mark-run', (_e, id) => goalStore().markRun(String(id)));
}
//# sourceMappingURL=goals.js.map