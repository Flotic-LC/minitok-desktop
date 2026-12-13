import { app, ipcMain } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import type { AgentHistoryMessage } from '../shared/types.js';

const MAX_MESSAGES = 100;
const MAX_CONTENT = 16000;

function sanitize(input: unknown): AgentHistoryMessage[] {
  if (!Array.isArray(input)) return [];
  return input
    .filter((m): m is Record<string, unknown> => Boolean(m) && typeof m === 'object')
    .map((m) => ({
      role: m.role === 'assistant' ? 'assistant' as const : 'user' as const,
      content: String(m.content ?? '').slice(0, MAX_CONTENT),
    }))
    .filter((m) => m.content.trim().length > 0)
    .slice(-MAX_MESSAGES);
}

export class AgentHistoryStore {
  private messages: AgentHistoryMessage[] = [];
  readonly filePath: string;

  constructor(filePath: string) {
    this.filePath = filePath;
    this.messages = this.load();
  }

  private load(): AgentHistoryMessage[] {
    try {
      return sanitize(JSON.parse(fs.readFileSync(this.filePath, 'utf-8')) as unknown);
    } catch {
      return [];
    }
  }

  private persist(): void {
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      const tmp = `${this.filePath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.messages, null, 2), 'utf-8');
      fs.renameSync(tmp, this.filePath);
    } catch { /* ignore write errors */ }
  }

  get(): AgentHistoryMessage[] {
    return [...this.messages];
  }

  save(messages: unknown): AgentHistoryMessage[] {
    this.messages = sanitize(messages);
    this.persist();
    return this.get();
  }

  clear(): boolean {
    this.messages = [];
    this.persist();
    return true;
  }
}

let defaultStore: AgentHistoryStore | null = null;

export function agentHistoryStore(): AgentHistoryStore {
  if (!defaultStore) defaultStore = new AgentHistoryStore(path.join(app.getPath('userData'), 'agent-history.json'));
  return defaultStore;
}

export function registerAgentHistoryIpc(): void {
  ipcMain.handle('agent-history:get', () => agentHistoryStore().get());
  ipcMain.handle('agent-history:save', (_e, messages: unknown) => agentHistoryStore().save(messages));
  ipcMain.handle('agent-history:clear', () => agentHistoryStore().clear());
}
