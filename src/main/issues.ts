import { app, ipcMain } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { Issue, IssuePriority, IssueStatus } from '../shared/types.js';

const MAX_ISSUES = 1000;
const MAX_LABELS = 8;
const MAX_LABEL_LEN = 40;

function isStatus(value: unknown): value is IssueStatus {
  return value === 'open' || value === 'closed';
}

function isPriority(value: unknown): value is IssuePriority {
  return value === 'low' || value === 'normal' || value === 'high';
}

function normalizeLabels(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  return input
    .filter((l): l is string => typeof l === 'string')
    .map((l) => l.trim().slice(0, MAX_LABEL_LEN))
    .filter(Boolean)
    .slice(0, MAX_LABELS);
}

export class IssueStore {
  private issues: Issue[] = [];
  readonly filePath: string;

  constructor(filePath: string) {
    this.filePath = filePath;
    this.issues = this.load();
  }

  private load(): Issue[] {
    try {
      const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf-8')) as unknown;
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter((i): i is Record<string, unknown> => Boolean(i) && typeof i === 'object')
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
    } catch {
      return [];
    }
  }

  private persist(): void {
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      const tmp = `${this.filePath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.issues, null, 2), 'utf-8');
      fs.renameSync(tmp, this.filePath);
    } catch { /* ignore write errors */ }
  }

  list(filter?: { status?: IssueStatus; label?: string; query?: string }): Issue[] {
    let out = [...this.issues];
    if (filter?.status) out = out.filter((i) => i.status === filter.status);
    if (filter?.label) out = out.filter((i) => i.labels.includes(filter.label!));
    if (filter?.query) {
      const q = filter.query.toLowerCase();
      out = out.filter((i) =>
        i.title.toLowerCase().includes(q) ||
        i.description.toLowerCase().includes(q) ||
        i.labels.some((l) => l.toLowerCase().includes(q)),
      );
    }
    return out.sort((a, b) => b.updatedAt - a.updatedAt);
  }

  get(id: string): Issue | undefined {
    return this.issues.find((i) => i.id === id);
  }

  add(input: { title: string; description?: string; priority?: IssuePriority; labels?: string[] }): Issue {
    const title = String(input.title ?? '').trim().slice(0, 300);
    if (!title) throw new Error('issue title is required');
    const now = Date.now();
    const issue: Issue = {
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

  update(id: string, patch: Partial<Pick<Issue, 'title' | 'description' | 'status' | 'priority' | 'labels'>>): Issue | null {
    const issue = this.issues.find((i) => i.id === id);
    if (!issue) return null;
    if (typeof patch.title === 'string') {
      const title = patch.title.trim().slice(0, 300);
      if (title) issue.title = title;
    }
    if (typeof patch.description === 'string') issue.description = patch.description.trim().slice(0, 16000);
    if (isStatus(patch.status)) {
      issue.status = patch.status;
      issue.closedAt = patch.status === 'closed' ? Date.now() : null;
    }
    if (isPriority(patch.priority)) issue.priority = patch.priority;
    if (patch.labels !== undefined) issue.labels = normalizeLabels(patch.labels);
    issue.updatedAt = Date.now();
    this.persist();
    return issue;
  }

  remove(id: string): boolean {
    const before = this.issues.length;
    this.issues = this.issues.filter((i) => i.id !== id);
    if (this.issues.length === before) return false;
    this.persist();
    return true;
  }

  allLabels(): string[] {
    const set = new Set<string>();
    for (const issue of this.issues) for (const label of issue.labels) set.add(label);
    return [...set].sort();
  }
}

let defaultStore: IssueStore | null = null;

export function issueStore(): IssueStore {
  if (!defaultStore) defaultStore = new IssueStore(path.join(app.getPath('userData'), 'issues.json'));
  return defaultStore;
}

export function registerIssuesIpc(): void {
  ipcMain.handle('issues:list', (_e, filter?: { status?: IssueStatus; label?: string; query?: string }) =>
    issueStore().list(filter));
  ipcMain.handle('issues:save', (_e, input: {
    id?: string;
    title?: string;
    description?: string;
    status?: IssueStatus;
    priority?: IssuePriority;
    labels?: string[];
  }) => {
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
  ipcMain.handle('issues:remove', (_e, id: string) => issueStore().remove(String(id)));
  ipcMain.handle('issues:labels', () => issueStore().allLabels());
}
