import { app, dialog, ipcMain } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { hookStore, HookStore } from './hooks.js';
import type {
  HookEvent,
  PluginCommand,
  PluginCommandResult,
  PluginHookSpec,
  PluginMcpServer,
  PluginSource,
  PluginSummary,
} from '../shared/types.js';

const HOOK_EVENTS: HookEvent[] = ['agent-start', 'tool-before', 'tool-after', 'agent-end'];
const MAX_OUTPUT = 100_000;
const MAX_PLUGINS = 100;
const COMMAND_TIMEOUT = 60_000;
const BLOCKED = [
  /\bformat\b/i,
  /\bshutdown\b/i,
  /\breboot\b/i,
  /\breg\s+(add|delete)\b/i,
  /\brm\s+-rf\s+\/(\s|$)/i,
];

interface Registry {
  folders: string[];
  disabled: string[];
}

interface RawManifest {
  name?: unknown;
  version?: unknown;
  description?: unknown;
  skills?: unknown;
  hooks?: unknown;
  mcpServers?: unknown;
  commands?: unknown;
}

function slug(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9_.-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'plugin';
}

function pluginId(name: string, dir: string): string {
  const hash = crypto.createHash('sha1').update(path.resolve(dir)).digest('hex').slice(0, 6);
  return `${slug(name)}-${hash}`;
}

function readManifest(dir: string): RawManifest | null {
  for (const file of ['plugin.json', 'manifest.json']) {
    const full = path.join(dir, file);
    try {
      const parsed = JSON.parse(fs.readFileSync(full, 'utf-8')) as RawManifest;
      if (parsed && typeof parsed === 'object') return parsed;
    } catch { /* try next */ }
  }
  return null;
}

function insideDir(base: string, candidate: string): boolean {
  const rel = path.relative(path.resolve(base), path.resolve(candidate));
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

function normalizeHooks(input: unknown): PluginHookSpec[] {
  if (!Array.isArray(input)) return [];
  return input
    .filter((h): h is Record<string, unknown> => Boolean(h) && typeof h === 'object')
    .map((h) => ({
      name: String(h.name ?? '').trim().slice(0, 80) || 'plugin-hook',
      event: (HOOK_EVENTS as string[]).includes(String(h.event)) ? (h.event as HookEvent) : 'tool-before',
      command: String(h.command ?? '').trim().slice(0, 2000),
      enabled: h.enabled !== false,
      timeoutMs: typeof h.timeoutMs === 'number' ? h.timeoutMs : undefined,
    }))
    .filter((h) => h.command.length > 0)
    .slice(0, 20);
}

function normalizeCommands(input: unknown): PluginCommand[] {
  if (!Array.isArray(input)) return [];
  return input
    .filter((c): c is Record<string, unknown> => Boolean(c) && typeof c === 'object')
    .map((c) => ({
      name: String(c.name ?? '').trim().slice(0, 80),
      command: String(c.command ?? '').trim().slice(0, 2000),
      description: typeof c.description === 'string' ? c.description.slice(0, 300) : undefined,
    }))
    .filter((c) => c.name && c.command)
    .slice(0, 30);
}

function normalizeMcp(input: unknown): PluginMcpServer[] {
  if (!Array.isArray(input)) return [];
  return input
    .filter((s): s is Record<string, unknown> => Boolean(s) && typeof s === 'object')
    .map((s) => ({
      id: String(s.id ?? s.name ?? '').trim().slice(0, 80),
      label: typeof s.label === 'string' ? s.label.slice(0, 120) : undefined,
      command: String(s.command ?? '').trim().slice(0, 2000),
      args: Array.isArray(s.args) ? s.args.filter((a): a is string => typeof a === 'string').slice(0, 20) : [],
    }))
    .filter((s) => s.id && s.command)
    .slice(0, 20);
}

function normalizeSkillDirs(dir: string, input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  return input
    .filter((s): s is string => typeof s === 'string')
    .map((s) => path.resolve(dir, s))
    .filter((abs) => insideDir(dir, abs))
    .slice(0, 30);
}

function summarize(dir: string, manifest: RawManifest, enabled: boolean, source: PluginSource): PluginSummary {
  const name = String(manifest.name ?? '').trim().slice(0, 120) || path.basename(dir);
  return {
    id: pluginId(name, dir),
    name,
    version: String(manifest.version ?? '0.0.0').slice(0, 40),
    description: String(manifest.description ?? '').slice(0, 500),
    dir,
    source,
    enabled,
    skillsDirs: normalizeSkillDirs(dir, manifest.skills),
    hooks: normalizeHooks(manifest.hooks),
    mcpServers: normalizeMcp(manifest.mcpServers),
    commands: normalizeCommands(manifest.commands),
  };
}

export class PluginStore {
  private registry: Registry = { folders: [], disabled: [] };
  readonly filePath: string;

  constructor(filePath: string) {
    this.filePath = filePath;
    this.registry = this.load();
  }

  private load(): Registry {
    try {
      const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf-8')) as Partial<Registry>;
      return {
        folders: Array.isArray(parsed.folders) ? parsed.folders.filter((f): f is string => typeof f === 'string').slice(0, MAX_PLUGINS) : [],
        disabled: Array.isArray(parsed.disabled) ? parsed.disabled.filter((id): id is string => typeof id === 'string') : [],
      };
    } catch {
      return { folders: [], disabled: [] };
    }
  }

  private persist(): void {
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      const tmp = `${this.filePath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.registry, null, 2), 'utf-8');
      fs.renameSync(tmp, this.filePath);
    } catch { /* ignore write errors */ }
  }

  private scanDir(dir: string, source: PluginSource): PluginSummary | null {
    try {
      if (!fs.statSync(dir).isDirectory()) return null;
    } catch {
      return null;
    }
    const manifest = readManifest(dir);
    if (!manifest) return null;
    const name = String(manifest.name ?? '').trim() || path.basename(dir);
    const id = pluginId(name, dir);
    return summarize(dir, manifest, !this.registry.disabled.includes(id), source);
  }

  private scanChildren(base: string, source: PluginSource): PluginSummary[] {
    let entries: fs.Dirent[] = [];
    try {
      entries = fs.readdirSync(base, { withFileTypes: true });
    } catch {
      return [];
    }
    const out: PluginSummary[] = [];
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const plugin = this.scanDir(path.join(base, entry.name), source);
      if (plugin) out.push(plugin);
    }
    return out;
  }

  list(workspaceRoot?: string | null): PluginSummary[] {
    const seen = new Set<string>();
    const out: PluginSummary[] = [];
    const push = (plugin: PluginSummary | null) => {
      if (!plugin || seen.has(plugin.id)) return;
      seen.add(plugin.id);
      out.push(plugin);
    };

    for (const folder of this.registry.folders) push(this.scanDir(folder, 'registered'));
    push(null);
    for (const plugin of this.scanChildren(path.join(app.getPath('userData'), 'plugins'), 'user')) push(plugin);
    if (workspaceRoot) {
      for (const plugin of this.scanChildren(path.join(workspaceRoot, '.minitok', 'plugins'), 'workspace')) push(plugin);
    }
    return out.slice(0, MAX_PLUGINS).sort((a, b) => a.name.localeCompare(b.name));
  }

  addFolder(dir: string): PluginSummary {
    const abs = path.resolve(dir);
    if (!readManifest(abs)) throw new Error('plugin.json (or manifest.json) not found in the selected folder');
    if (!this.registry.folders.includes(abs)) {
      this.registry.folders.push(abs);
      this.registry.folders = this.registry.folders.slice(-MAX_PLUGINS);
      this.persist();
    }
    const plugin = this.scanDir(abs, 'registered');
    if (!plugin) throw new Error('failed to load plugin manifest');
    return plugin;
  }

  setEnabled(id: string, enabled: boolean): boolean {
    const disabled = new Set(this.registry.disabled);
    if (enabled) disabled.delete(id);
    else disabled.add(id);
    this.registry.disabled = [...disabled];
    this.persist();
    return true;
  }
}

let defaultStore: PluginStore | null = null;

export function pluginStore(): PluginStore {
  if (!defaultStore) defaultStore = new PluginStore(path.join(app.getPath('userData'), 'plugins.json'));
  return defaultStore;
}

export function pluginSkillDirs(roots: string[]): string[] {
  try {
    const dirs: string[] = [];
    for (const plugin of pluginStore().list(roots[0] ?? null)) {
      if (!plugin.enabled) continue;
      for (const dir of plugin.skillsDirs) dirs.push(dir);
    }
    return dirs;
  } catch {
    return [];
  }
}

export function applyPluginHooks(plugin: PluginSummary, store: HookStore): { added: number; total: number } {
  const existing = store.list();
  let added = 0;
  for (const hook of plugin.hooks) {
    if (existing.some((h) => h.name === hook.name && h.command === hook.command && h.event === hook.event)) continue;
    try {
      store.add({
        name: `${plugin.name}: ${hook.name}`.slice(0, 80),
        event: hook.event,
        command: hook.command,
        enabled: hook.enabled !== false,
        timeoutMs: hook.timeoutMs,
      });
      added += 1;
    } catch { /* skip invalid hook */ }
  }
  return { added, total: plugin.hooks.length };
}

export async function runPluginCommand(
  plugin: PluginSummary,
  commandName: string,
  cwd?: string,
): Promise<PluginCommandResult> {
  const command = plugin.commands.find((c) => c.name === commandName);
  if (!command) return { ok: false, output: `Unknown command: ${commandName}` };
  if (BLOCKED.some((re) => re.test(command.command))) {
    return { ok: false, output: `Command blocked by safety policy: ${command.command}` };
  }
  const workdir = cwd && fs.existsSync(cwd) ? cwd : plugin.dir;

  return await new Promise<PluginCommandResult>((resolve) => {
    let stdout = '';
    let stderr = '';
    let settled = false;
    let timer: NodeJS.Timeout | undefined;
    const finish = (ok: boolean, output: string) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      resolve({ ok, output: output.slice(0, MAX_OUTPUT) });
    };
    let child;
    try {
      child = spawn(command.command, {
        shell: true,
        cwd: workdir,
        env: { ...process.env, MINITOK_PLUGIN_ID: plugin.id },
        windowsHide: true,
      });
    } catch (err) {
      finish(false, err instanceof Error ? err.message : String(err));
      return;
    }
    child.stdout?.on('data', (d: Buffer) => { stdout = (stdout + d.toString()).slice(0, MAX_OUTPUT); });
    child.stderr?.on('data', (d: Buffer) => { stderr = (stderr + d.toString()).slice(0, MAX_OUTPUT); });
    child.on('error', (err) => finish(false, err.message));
    child.on('close', (code) => finish(code === 0, `exit ${code ?? 'null'}\n${stdout}${stderr ? `\n${stderr}` : ''}`));
    timer = setTimeout(() => {
      try { child.kill(); } catch { /* ignore */ }
      finish(false, `timed out after ${COMMAND_TIMEOUT} ms\n${stdout}${stderr ? `\n${stderr}` : ''}`);
    }, COMMAND_TIMEOUT);
  });
}

export function registerPluginsIpc(getWorkspace: () => { active: string | null; roots: string[] }): void {
  ipcMain.handle('plugins:list', () => pluginStore().list(getWorkspace().active));
  ipcMain.handle('plugins:pick-folder', async () => {
    const result = await dialog.showOpenDialog({ properties: ['openDirectory'] });
    return { canceled: result.canceled, path: result.filePaths[0] ?? null };
  });
  ipcMain.handle('plugins:add', (_e, dir: string) => pluginStore().addFolder(String(dir ?? '')));
  ipcMain.handle('plugins:enable', (_e, id: string, enabled: boolean) =>
    pluginStore().setEnabled(String(id ?? ''), enabled === true));
  ipcMain.handle('plugins:apply-hooks', (_e, id: string) => {
    const plugin = pluginStore().list(getWorkspace().active).find((p) => p.id === id);
    if (!plugin) throw new Error(`plugin not found: ${id}`);
    return applyPluginHooks(plugin, hookStore());
  });
  ipcMain.handle('plugins:run-command', async (_e, id: string, command: string) => {
    const plugin = pluginStore().list(getWorkspace().active).find((p) => p.id === id);
    if (!plugin) return { ok: false, output: `plugin not found: ${id}` };
    return runPluginCommand(plugin, String(command ?? ''), getWorkspace().active ?? undefined);
  });
}
