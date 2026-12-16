import { app, ipcMain } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
const MAX_ISSUES = 1000;
const MAX_LABELS = 8;
const MAX_LABEL_LEN = 40;
function isStatus(value) {
    return value === 'open' || value === 'closed';
}
function isPriority(value) {
    return value === 'low' || value === 'normal' || value === 'high';
}
function normalizeLabels(input) {
    if (!Array.isArray(input))
        return [];
    return input
        .filter((l) => typeof l === 'string')
        .map((l) => l.trim().slice(0, MAX_LABEL_LEN))
        .filter(Boolean)
        .slice(0, MAX_LABELS);
}
export class IssueStore {
    issues = [];
    filePath;
    constructor(filePath) {
        this.filePath = filePath;
        this.issues = this.load();
    }
    load() {
        try {
            const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf-8'));
            if (!Array.isArray(parsed))
                return [];
            return parsed
                .filter((i) => Boolean(i) && typeof i === 'object')
                .map((i) => ({
                id: String(i.id ?? crypto.randomUUID()),
                title: String(i.title ?? '').slice(0, 300),
                description: String(i.description ?? '').slice(0, 16000),
                status: isStatus(i.status) ? i.status : 'open',
                priority: isPriority(i.priority) ? i.priority : 'normal',
                labels: normalizeLabels(i.labels),
                createdAt: typeof i.createdAt === 'number' ? i.createdAt : Date.now(),
                updatedAt: typeof i.updatedAt === 'number' ? i.updatedAt : Date.now(),
                closedAt: typeof i.closedAt === 'number' ? i.closedAt : null,
            }))
                .filter((i) => i.title.length > 0)
                .slice(0, MAX_ISSUES);
        }
        catch {
            return [];
        }
    }
    persist() {
        try {
            fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
            const tmp = `${this.filePath}.tmp`;
            fs.writeFileSync(tmp, JSON.stringify(this.issues, null, 2), 'utf-8');
            fs.renameSync(tmp, this.filePath);
        }
        catch { /* ignore write errors */ }
    }
    list(filter) {
        let out = [...this.issues];
        if (filter?.status)
            out = out.filter((i) => i.status === filter.status);
        if (filter?.label)
            out = out.filter((i) => i.labels.includes(filter.label));
        if (filter?.query) {
            const q = filter.query.toLowerCase();
            out = out.filter((i) => i.title.toLowerCase().includes(q) ||
                i.description.toLowerCase().includes(q) ||
                i.labels.some((l) => l.toLowerCase().includes(q)));
        }
        return out.sort((a, b) => b.updatedAt - a.updatedAt);
    }
    get(id) {
        return this.issues.find((i) => i.id === id);
    }
    add(input) {
        const title = String(input.title ?? '').trim().slice(0, 300);
        if (!title)
            throw new Error('issue title is required');
        const now = Date.now();
        const issue = {
            id: crypto.randomUUID(),
            title,
            description: String(input.description ?? '').trim().slice(0, 16000),
            status: 'open',
            priority: isPriority(input.priority) ? input.priority : 'normal',
            labels: normalizeLabels(input.labels),
            createdAt: now,
            updatedAt: now,
            closedAt: null,
        };
        this.issues.push(issue);
        this.issues = this.issues.slice(-MAX_ISSUES);
        this.persist();
        return issue;
    }
    update(id, patch) {
        const issue = this.issues.find((i) => i.id === id);
        if (!issue)
            return null;
        if (typeof patch.title === 'string') {
            const title = patch.title.trim().slice(0, 300);
            if (title)
                issue.title = title;
        }
        if (typeof patch.description === 'string')
            issue.description = patch.description.trim().slice(0, 16000);
        if (isStatus(patch.status)) {
            issue.status = patch.status;
            issue.closedAt = patch.status === 'closed' ? Date.now() : null;
        }
        if (isPriority(patch.priority))
            issue.priority = patch.priority;
        if (patch.labels !== undefined)
            issue.labels = normalizeLabels(patch.labels);
        issue.updatedAt = Date.now();
        this.persist();
        return issue;
    }
    remove(id) {
        const before = this.issues.length;
        this.issues = this.issues.filter((i) => i.id !== id);
        if (this.issues.length === before)
            return false;
        this.persist();
        return true;
    }
    allLabels() {
        const set = new Set();
        for (const issue of this.issues)
            for (const label of issue.labels)
                set.add(label);
        return [...set].sort();
    }
}
let defaultStore = null;
export function issueStore() {
    if (!defaultStore)
        defaultStore = new IssueStore(path.join(app.getPath('userData'), 'issues.json'));
    return defaultStore;
}
export function registerIssuesIpc() {
    ipcMain.handle('issues:list', (_e, filter) => issueStore().list(filter));
    ipcMain.handle('issues:save', (_e, input) => {
        const store = issueStore();
        if (input && typeof input.id === 'string' && input.id) {
            return store.update(input.id, {
                title: typeof input.title === 'string' ? input.title : undefined,
                description: typeof input.description === 'string' ? input.description : undefined,
                status: input.status,
                priority: input.priority,
                labels: input.labels,
            });
        }
        if (!input || typeof input.title !== 'string' || !input.title.trim()) {
            throw new Error('title is required');
        }
        return store.add({
            title: input.title,
            description: input.description,
            priority: input.priority,
            labels: input.labels,
        });
    });
    ipcMain.handle('issues:remove', (_e, id) => issueStore().remove(String(id)));
    ipcMain.handle('issues:labels', () => issueStore().allLabels());
}
//# sourceMappingURL=issues.js.map