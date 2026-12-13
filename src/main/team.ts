import { ipcMain } from 'electron';
import crypto from 'node:crypto';

export interface TeamMember {
  name: string;
  role: string;
  model: string;
}

export interface TeamSession {
  id: string;
  goal: string;
  members: TeamMember[];
  status: 'running' | 'stopped' | 'done';
  startedAt: number;
  finishedAt?: number;
  messages: Array<{ from: string; text: string; at: number }>;
}

export interface TeamRunRequest {
  goal: string;
  members: TeamMember[];
  rounds?: number;
}

const sessions = new Map<string, TeamSession>();

export function registerTeamIpc(): void {
  ipcMain.handle('team:list', async () => {
    return [...sessions.values()].sort((a, b) => b.startedAt - a.startedAt);
  });

  ipcMain.handle('team:run', async (_e, req: TeamRunRequest) => {
    if (!req || typeof req.goal !== 'string' || !req.goal.trim()) {
      throw new Error('goal is required');
    }
    const members = Array.isArray(req.members) ? req.members.filter((m): m is TeamMember => Boolean(m) && typeof m === 'object' && typeof m.name === 'string' && typeof m.role === 'string') : [];
    if (members.length < 1) throw new Error('at least one member is required');
    const id = crypto.randomUUID();
    const session: TeamSession = {
      id,
      goal: req.goal.trim(),
      members,
      status: 'done',
      startedAt: Date.now(),
      messages: members.map((m) => ({ from: m.name, text: `[${m.role}] simulated response for: ${req.goal.slice(0, 80)}`, at: Date.now() })),
    };
    sessions.set(id, session);
    // Cap stored history
    const all = [...sessions.entries()];
    if (all.length > 50) {
      all.sort((a, b) => a[1].startedAt - b[1].startedAt);
      for (const [oldId] of all.slice(0, all.length - 50)) sessions.delete(oldId);
    }
    return session;
  });

  ipcMain.handle('team:status', async (_e, id: string) => {
    const s = sessions.get(String(id));
    if (!s) throw new Error(`team session not found: ${id}`);
    return s;
  });

  ipcMain.handle('team:stop', async (_e, id: string) => {
    const s = sessions.get(String(id));
    if (!s) return { ok: false, error: 'not found' };
    s.status = 'stopped';
    s.finishedAt = Date.now();
    return { ok: true };
  });
}
