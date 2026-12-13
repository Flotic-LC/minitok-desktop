import { app, ipcMain } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import type { HookConfig, HookEvent, HookRunResult, HookRunSummary } from '../shared/types.js';

const HOOK_EVENTS: HookEvent[] = ['agent-start', 'tool-before', 'tool-after', 'agent-end'];
const MAX_HOOKS = 50;
const MAX_OUTPUT = 20_000;
const DEFAULT_TIMEOUT = 15_000;

function isHookEvent(value: unknown): value is HookEvent {
  return typeof value === 'string' && (HOOK_EVENTS as string[]).includes(value);
}

function clampTimeout(value: unknown): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? Math.floor(value) : DEFAULT_TIMEOUT;
  return Math.max(1000, Math.min(60000, n));
}

function cap(text: string): string {
  return text.length > MAX_OUTPUT ? `${text.slice(0, MAX_OUTPUT)}\n... (truncated)` : text;
}

export class HookStore {
  private hooks: HookConfig[] = [];
  readonly filePath: string;

  constructor(filePath: string) {
    this.filePath = filePath;
    this.hooks = this.load();
  }

  private load(): HookConfig[] {
    try {
      const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf-8')) as unknown;
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter((h): h is Record<string, unknown> => Boolean(h) && typeof h === 'object')
        .map((h) => ({
          id: String(h.id ?? crypto.randomUUID()),
          name: String(h.name ?? '').slice(0, 80) || 'hook',
          event: isHookEvent(h.event) ? h.event : 'tool-before',
          command: String(h.command ?? '').slice(0, 2000),
          enabled: h.enabled !== false,
          timeoutMs: clampTimeout(h.timeoutMs),
        }))
        .filter((h) => h.command.length > 0)
        .slice(0, MAX_HOOKS);
    } catch {
      return [];
    }
  }

  private persist(): void {
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      const tmp = `${this.filePath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.hooks, null, 2), 'utf-8');
      fs.renameSync(tmp, this.filePath);
    } catch { /* ignore write failures */ }
  }

  list(): HookConfig[] {
    return [...this.hooks];
  }

  get(id: string): HookConfig | undefined {
    return this.hooks.find((h) => h.id === id);
  }

  add(input: Partial<HookConfig> & { command: string; event: HookEvent }): HookConfig {
    const command = String(input.command ?? '').trim();
    if (!command) throw new Error('command is required');
    if (command.length > 2000) throw new Error('command is too long (max 2000 chars)');
    const hook: HookConfig = {
      id: crypto.randomUUID(),
      name: String(input.name ?? '').trim().slice(0, 80) || command.slice(0, 40),
      event: isHookEvent(input.event) ? input.event : 'tool-before',
      command,
      enabled: input.enabled !== false,
      timeoutMs: clampTimeout(input.timeoutMs),
    };
    this.hooks.push(hook);
    this.hooks = this.hooks.slice(-MAX_HOOKS);
    this.persist();
    return hook;
  }

  update(id: string, patch: Partial<HookConfig>): HookConfig | null {
    const hook = this.hooks.find((h) => h.id === id);
    if (!hook) return null;
    if (typeof patch.name === 'string') hook.name = patch.name.trim().slice(0, 80) || hook.name;
    if (isHookEvent(patch.event)) hook.event = patch.event;
    if (typeof patch.command === 'string') {
      const command = patch.command.trim();
      if (!command) throw new Error('command cannot be empty');
      if (command.length > 2000) throw new Error('command is too long (max 2000 chars)');
      hook.command = command;
    }
    if (typeof patch.enabled === 'boolean') hook.enabled = patch.enabled;
    if (patch.timeoutMs !== undefined) hook.timeoutMs = clampTimeout(patch.timeoutMs);
    this.persist();
    return hook;
  }

  remove(id: string): boolean {
    const before = this.hooks.length;
    this.hooks = this.hooks.filter((h) => h.id !== id);
    if (this.hooks.length === before) return false;
    this.persist();
    return true;
  }
}

let defaultStore: HookStore | null = null;

export function hookStore(): HookStore {
  if (!defaultStore) defaultStore = new HookStore(path.join(app.getPath('userData'), 'hooks.json'));
  return defaultStore;
}

function runOne(
  hook: HookConfig,
  payload: Record<string, unknown>,
  cwd?: string,
): Promise<HookRunResult> {
  return new Promise((resolve) => {
    const started = Date.now();
    let stdout = '';
    let stderr = '';
    let settled = false;
    let timer: NodeJS.Timeout | undefined;

    const finish = (code: number, extra?: string) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      if (extra) stderr = `${stderr}\n${extra}`.trim();
      resolve({
        id: hook.id,
        name: hook.name,
        event: hook.event,
        ok: code === 0,
        code,
        stdout: cap(stdout),
        stderr: cap(stderr),
        durationMs: Date.now() - started,
      });
    };

    let child;
    try {
      child = spawn(hook.command, {
        shell: true,
        cwd,
        env: { ...process.env, MINITOK_HOOK_EVENT: hook.event, MINITOK_HOOK_ID: hook.id },
        windowsHide: true,
      });
    } catch (err) {
      finish(1, err instanceof Error ? err.message : String(err));
      return;
    }

    child.stdout?.on('data', (d: Buffer) => { stdout = cap(stdout + d.toString()); });
    child.stderr?.on('data', (d: Buffer) => { stderr = cap(stderr + d.toString()); });
    child.on('error', (err) => finish(1, err.message));
    child.on('close', (code) => finish(code ?? 1));
    try { child.stdin?.end(JSON.stringify(payload)); } catch { /* ignore */ }
    timer = setTimeout(() => {
      try { child.kill(); } catch { /* ignore */ }
      finish(124, `timed out after ${hook.timeoutMs} ms`);
    }, hook.timeoutMs);
  });
}

export async function runHooks(
  store: HookStore,
  event: HookEvent,
  payload: Record<string, unknown>,
  cwd?: string,
): Promise<HookRunSummary> {
  const hooks = store.list().filter((h) => h.enabled && h.event === event).slice(0, 20);
  const results: HookRunResult[] = [];
  for (const hook of hooks) results.push(await runOne(hook, payload, cwd));
  return { blocked: event === 'tool-before' && results.some((r) => !r.ok), results };
}

export function testHook(hook: HookConfig, cwd?: string): Promise<HookRunResult> {
  return runOne(hook, { test: true, tool: 'read_file', args: {}, workspace: cwd ?? null }, cwd);
}

export function registerHooksIpc(): void {
  ipcMain.handle('hooks:list', () => hookStore().list());
  ipcMain.handle('hooks:save', (_e, input: Partial<HookConfig>) => {
    const store = hookStore();
    if (input && typeof input.id === 'string' && input.id) {
      return store.update(input.id, input);
    }
    if (!input || typeof input.command !== 'string' || !isHookEvent(input.event)) {
      throw new Error('command and event are required');
    }
    return store.add(input as Partial<HookConfig> & { command: string; event: HookEvent });
  });
  ipcMain.handle('hooks:remove', (_e, id: string) => hookStore().remove(String(id)));
  ipcMain.handle('hooks:test', async (_e, id: string) => {
    const hook = hookStore().get(String(id));
    if (!hook) throw new Error(`hook not found: ${id}`);
    return testHook(hook);
  });
}
