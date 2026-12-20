import { app, ipcMain } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { Cron } from 'croner';
import type { Goal, GoalStatus } from '../shared/types.js';

const MAX_GOALS = 200;

function isStatus(value: unknown): value is GoalStatus {
  return value === 'active' || value === 'done' || value === 'paused';
}

export class GoalStore {
  private goals: Goal[] = [];
  readonly filePath: string;

  constructor(filePath: string) {
    this.filePath = filePath;
    this.goals = this.load();
  }

  private load(): Goal[] {
    try {
      const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf-8')) as unknown;
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter((g): g is Record<string, unknown> => Boolean(g) && typeof g === 'object')
        .map((g) => {
          const rawSchedule = typeof g.schedule === 'string' ? g.schedule.trim() : '';
          return {
            id: String(g.id ?? crypto.randomUUID()),
            title: String(g.title ?? '').slice(0, 200),
            description: String(g.description ?? '').slice(0, 8000),
            status: isStatus(g.status) ? g.status : 'active',
            createdAt: typeof g.createdAt === 'number' ? g.createdAt : Date.now(),
            updatedAt: typeof g.updatedAt === 'number' ? g.updatedAt : Date.now(),
            runs: typeof g.runs === 'number' ? Math.max(0, Math.floor(g.runs)) : 0,
            lastRunAt: typeof g.lastRunAt === 'number' ? g.lastRunAt : null,
            ...(rawSchedule ? { schedule: rawSchedule } : {}),
          };
        })
        .filter((g) => g.title.length > 0)
        .slice(0, MAX_GOALS);
    } catch {
      return [];
    }
  }

  private persist(): void {
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      const tmp = `${this.filePath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.goals, null, 2), 'utf-8');
      fs.renameSync(tmp, this.filePath);
    } catch { /* ignore write errors */ }
  }

  list(): Goal[] {
    return [...this.goals].sort((a, b) => b.updatedAt - a.updatedAt);
  }

  get(id: string): Goal | undefined {
    return this.goals.find((g) => g.id === id);
  }

  add(input: { title: string; description?: string }): Goal {
    const title = String(input.title ?? '').trim().slice(0, 200);
    if (!title) throw new Error('goal title is required');
    const now = Date.now();
    const goal: Goal = {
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

  update(id: string, patch: Partial<Pick<Goal, 'title' | 'description' | 'status'>>): Goal | null {
    const goal = this.goals.find((g) => g.id === id);
    if (!goal) return null;
    if (typeof patch.title === 'string') {
      const title = patch.title.trim().slice(0, 200);
      if (title) goal.title = title;
    }
    if (typeof patch.description === 'string') goal.description = patch.description.trim().slice(0, 8000);
    if (isStatus(patch.status)) goal.status = patch.status;
    goal.updatedAt = Date.now();
    this.persist();
    return goal;
  }

  setSchedule(id: string, expression: string | undefined): Goal | null {
    const goal = this.goals.find((g) => g.id === id);
    if (!goal) return null;
    const next = typeof expression === 'string' ? expression.trim() : '';
    if (next) goal.schedule = next;
    else delete goal.schedule;
    this.persist();
    return goal;
  }

  remove(id: string): boolean {
    const before = this.goals.length;
    this.goals = this.goals.filter((g) => g.id !== id);
    if (this.goals.length === before) return false;
    this.persist();
    return true;
  }

  markRun(id: string): Goal | null {
    const goal = this.goals.find((g) => g.id === id);
    if (!goal) return null;
    goal.runs += 1;
    goal.lastRunAt = Date.now();
    this.persist();
    return goal;
  }
}

let defaultStore: GoalStore | null = null;

export function goalStore(): GoalStore {
  if (!defaultStore) defaultStore = new GoalStore(path.join(app.getPath('userData'), 'goals.json'));
  return defaultStore;
}

interface ScheduledGoal {
  job: Cron;
  expression: string;
}

const scheduledGoals = new Map<string, ScheduledGoal>();

function stopScheduledJob(id: string): boolean {
  const entry = scheduledGoals.get(id);
  if (!entry) return false;
  entry.job.stop();
  scheduledGoals.delete(id);
  return true;
}

export function scheduleGoal(
  id: string,
  expression: string,
  onTick: (goalId: string) => void,
): { ok: boolean; error?: string; nextRunAt?: number | null } {
  const store = goalStore();
  const goal = store.get(id);
  if (!goal) return { ok: false, error: 'Unknown goal' };
  if (goal.status !== 'active') return { ok: false, error: 'Goal is not active' };
  const expr = String(expression ?? '').trim();
  if (!expr) return { ok: false, error: 'Cron expression is required' };
  try {
    const job = new Cron(expr, { maxRuns: Infinity }, () => {
      const current = store.get(id);
      if (!current || current.status !== 'active') {
        stopScheduledJob(id);
        return;
      }
      store.markRun(id);
      onTick(id);
    });
    stopScheduledJob(id);
    scheduledGoals.set(id, { job, expression: expr });
    store.setSchedule(id, expr);
    return { ok: true, nextRunAt: job.nextRun()?.getTime() ?? null };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export function unscheduleGoal(id: string): boolean {
  const stopped = stopScheduledJob(id);
  const goal = goalStore().get(id);
  const hadSchedule = Boolean(goal?.schedule);
  if (hadSchedule) goalStore().setSchedule(id, undefined);
  return stopped || hadSchedule;
}

export function listScheduledGoals(): Array<{ id: string; expression: string; nextRunAt: number | null }> {
  return [...scheduledGoals.entries()].map(([id, entry]) => ({
    id,
    expression: entry.expression,
    nextRunAt: entry.job.nextRun()?.getTime() ?? null,
  }));
}

export function stopAllSchedules(): void {
  for (const entry of scheduledGoals.values()) entry.job.stop();
  scheduledGoals.clear();
}

export function restoreSchedules(onTick: (goalId: string) => void): number {
  let restored = 0;
  for (const goal of goalStore().list()) {
    if (goal.status !== 'active' || !goal.schedule) continue;
    const result = scheduleGoal(goal.id, goal.schedule, onTick);
    if (result.ok) restored += 1;
    else console.error(`[goals] failed to restore schedule for "${goal.title}": ${result.error}`);
  }
  return restored;
}

function reconcileSchedule(goal: Goal | null, onTick: (goalId: string) => void): void {
  if (!goal) return;
  if (goal.status !== 'active') {
    stopScheduledJob(goal.id);
    return;
  }
  if (goal.schedule && !scheduledGoals.has(goal.id)) {
    const result = scheduleGoal(goal.id, goal.schedule, onTick);
    if (!result.ok) console.error(`[goals] failed to reschedule "${goal.title}": ${result.error}`);
  }
}

export function registerGoalsIpc(onScheduledRun?: (goalId: string) => void): void {
  const tick = (goalId: string) => { onScheduledRun?.(goalId); };
  ipcMain.handle('goals:schedule', (_e, id: string, expression: string) =>
    scheduleGoal(String(id), String(expression), tick),
  );
  ipcMain.handle('goals:unschedule', (_e, id: string) => unscheduleGoal(String(id)));
  ipcMain.handle('goals:schedules', () => listScheduledGoals());
  ipcMain.handle('goals:list', () => goalStore().list());
  ipcMain.handle('goals:save', (_e, input: { id?: string; title?: string; description?: string; status?: GoalStatus }) => {
    const store = goalStore();
    if (input && typeof input.id === 'string' && input.id) {
      const updated = store.update(input.id, {
        title: typeof input.title === 'string' ? input.title : undefined,
        description: typeof input.description === 'string' ? input.description : undefined,
        status: input.status,
      });
      reconcileSchedule(updated, tick);
      return updated;
    }
    if (!input || typeof input.title !== 'string' || !input.title.trim()) {
      throw new Error('title is required');
    }
    return store.add({ title: input.title, description: input.description });
  });
  ipcMain.handle('goals:remove', (_e, id: string) => {
    stopScheduledJob(String(id));
    return goalStore().remove(String(id));
  });
  ipcMain.handle('goals:mark-run', (_e, id: string) => goalStore().markRun(String(id)));
}
