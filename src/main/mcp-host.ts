import { app, BrowserWindow } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import { spawn, ChildProcessWithoutNullStreams } from 'node:child_process';
import { EventEmitter } from 'node:events';
import type { McpServerConfig } from '../shared/types.js';

interface Pending {
  resolve: (v: unknown) => void;
  reject: (e: Error) => void;
  method: string;
}

/**
 * Minimal MCP client over stdio JSON-RPC 2.0 (newline-delimited),
 * modeled on Qoder's pluginHost protocol verbs (host.ping, plugin.activate,
 * extensions.read) but speaking the official MCP handshake
 * (initialize -> initialized -> tools/list -> tools/call).
 */
export class McpClient extends EventEmitter {
  readonly id: string;
  private proc: ChildProcessWithoutNullStreams | null = null;
  private buf = '';
  private nextId = 1;
  private pending = new Map<number, Pending>();
  private serverInfo: Record<string, unknown> = {};
  private toolsCache: unknown[] | null = null;
  private started = false;

  constructor(readonly config: McpServerConfig) {
    super();
    this.id = config.id;
  }

  get running(): boolean {
    return this.started && this.proc !== null && this.proc.exitCode === null;
  }

  async start(): Promise<void> {
    if (this.started) return;
    if (!this.config.command) {
      throw new Error(`mcp server "${this.config.id}" has no command configured`);
    }
    const bin = this.config.command;
    const args = [...(this.config.args ?? [])];

    this.proc = spawn(bin, args, {
      cwd: this.config.cwd ?? app.getPath('home'),
      env: { ...process.env, ...(this.config.env ?? {}), ELECTRON_RUN_AS_NODE: '1' },
      stdio: ['pipe', 'pipe', 'pipe'],
    }) as ChildProcessWithoutNullStreams;

    this.proc.stdout.setEncoding('utf8');
    this.proc.stdout.on('data', (chunk: string) => this.onData(chunk));
    this.proc.stderr.setEncoding('utf8');
    this.proc.stderr.on('data', (d: string) => this.emit('stderr', d.trim()));
    this.proc.on('exit', (code) => {
      this.started = false;
      for (const [, p] of this.pending) p.reject(new Error(`server exited (${code})`));
      this.pending.clear();
      this.emit('exit', code);
    });

    const init = await this.request('initialize', {
      protocolVersion: '2024-11-05',
      capabilities: {},
      clientInfo: { name: 'minitok-desktop', version: app.getVersion() },
    });
    this.serverInfo = (init as Record<string, unknown>) ?? {};
    this.notify('notifications/initialized', {});
    this.started = true;
  }

  stop(): void {
    if (this.proc) {
      try { this.proc.kill(); } catch { /* ignore */ }
      this.proc = null;
    }
    this.started = false;
  }

  request(method: string, params: Record<string, unknown>, timeoutMs = 30_000): Promise<unknown> {
    return new Promise((resolve, reject) => {
      if (!this.proc?.stdin.writable) {
        reject(new Error('mcp server not running'));
        return;
      }
      const id = this.nextId++;
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`${method} timed out`));
      }, timeoutMs);
      this.pending.set(id, {
        method,
        resolve: (v) => { clearTimeout(timer); resolve(v); },
        reject: (e) => { clearTimeout(timer); reject(e); },
      });
      this.proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
    });
  }

  notify(method: string, params: Record<string, unknown>): void {
    this.proc?.stdin.write(JSON.stringify({ jsonrpc: '2.0', method, params }) + '\n');
  }

  async listTools(force = false): Promise<unknown[]> {
    if (this.toolsCache && !force) return this.toolsCache;
    const res = (await this.request('tools/list', {})) as { tools?: unknown[] };
    this.toolsCache = res.tools ?? [];
    return this.toolsCache;
  }

  async callTool(name: string, args: Record<string, unknown>): Promise<unknown> {
    return this.request('tools/call', { name, arguments: args }, 60_000);
  }

  private onData(chunk: string): void {
    this.buf += chunk;
    let idx: number;
    while ((idx = this.buf.indexOf('\n')) >= 0) {
      const line = this.buf.slice(0, idx).trim();
      this.buf = this.buf.slice(idx + 1);
      if (!line) continue;
      let msg: {
        id?: number;
        result?: unknown;
        error?: { message?: string };
        method?: string;
        params?: unknown;
      };
      try {
        msg = JSON.parse(line);
      } catch {
        continue;
      }
      if (typeof msg.id === 'number' && this.pending.has(msg.id)) {
        const p = this.pending.get(msg.id)!;
        this.pending.delete(msg.id);
        if (msg.error) p.reject(new Error(`${p.method}: ${msg.error.message ?? 'rpc error'}`));
        else p.resolve(msg.result);
      } else if (msg.method) {
        this.emit('notification', msg.method, msg.params);
      }
    }
  }
}

export class McpRegistry extends EventEmitter {
  private clients = new Map<string, McpClient>();
  private configFile = path.join(app.getPath('userData'), 'mcp-servers.json');

  loadConfigs(): McpServerConfig[] {
    try {
      return JSON.parse(fs.readFileSync(this.configFile, 'utf-8')) as McpServerConfig[];
    } catch {
      return [];
    }
  }

  saveConfigs(list: McpServerConfig[]): void {
    fs.mkdirSync(path.dirname(this.configFile), { recursive: true });
    fs.writeFileSync(this.configFile, JSON.stringify(list, null, 2), 'utf-8');
  }

  async connect(config: McpServerConfig): Promise<McpClient> {
    const existing = this.clients.get(config.id);
    if (existing) existing.stop();
    const client = new McpClient(config);
    client.on('stderr', (d: string) => this.emit('log', config.id, d));
    client.on('exit', (code: number | null) => this.emit('status', config.id, `exited:${code}`));
    this.clients.set(config.id, client);
    await client.start();
    this.emit('status', config.id, 'connected');
    return client;
  }

  disconnect(id: string): void {
    this.clients.get(id)?.stop();
    this.clients.delete(id);
    this.emit('status', id, 'disconnected');
  }

  get(id: string): McpClient | undefined {
    return this.clients.get(id);
  }

  statusAll(): Array<{ id: string; running: boolean }> {
    return this.loadConfigs().map((c) => ({
      id: c.id,
      running: this.clients.get(c.id)?.running ?? false,
    }));
  }
}

let activeCall: AbortController | null = null;

export function registerMcpIpc(
  registry: McpRegistry,
  getWindow: () => BrowserWindow | null,
): void {
  const send = (channel: string, payload: unknown) => {
    getWindow()?.webContents.send(channel, payload);
  };

  ipcHandlers(registry, send);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function ipcHandlers(registry: McpRegistry, send: (c: string, p: any) => void): void {
  // lazy import avoids circular typing issues in isolated builds
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { ipcMain } = require('electron') as typeof import('electron');

  ipcMain.handle('mcp:list-configs', () => registry.loadConfigs());

  ipcMain.handle('mcp:save-config', (_e, config: McpServerConfig) => {
    const list = registry.loadConfigs().filter((c) => c.id !== config.id);
    list.push(config);
    registry.saveConfigs(list);
    return { ok: true };
  });

  ipcMain.handle('mcp:remove-config', (_e, id: string) => {
    registry.disconnect(id);
    registry.saveConfigs(registry.loadConfigs().filter((c) => c.id !== id));
    return { ok: true };
  });

  ipcMain.handle('mcp:connect', async (_e, id: string) => {
    const cfg = registry.loadConfigs().find((c) => c.id === id);
    if (!cfg) throw new Error(`unknown server ${id}`);
    await registry.connect(cfg);
    return { ok: true };
  });

  ipcMain.handle('mcp:disconnect', (_e, id: string) => {
    registry.disconnect(id);
    return { ok: true };
  });

  ipcMain.handle('mcp:status', () => registry.statusAll());

  ipcMain.handle('mcp:tools', async (_e, id: string) => {
    const client = registry.get(id);
    if (!client?.running) throw new Error('not connected');
    return client.listTools(true);
  });

  ipcMain.handle('mcp:call', async (_e, opts: { id: string; tool: string; args: Record<string, unknown> }) => {
    const client = registry.get(opts.id);
    if (!client?.running) throw new Error('not connected');
    activeCall?.abort();
    activeCall = new AbortController();
    const result = await client.callTool(opts.tool, opts.args);
    activeCall = null;
    send('mcp:call-result', { id: opts.id, tool: opts.tool, result });
    return result;
  });
}
