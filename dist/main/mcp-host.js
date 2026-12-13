import { app } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { EventEmitter } from 'node:events';
/**
 * Minimal MCP client over stdio JSON-RPC 2.0 (newline-delimited),
 * modeled on Qoder's pluginHost protocol verbs (host.ping, plugin.activate,
 * extensions.read) but speaking the official MCP handshake
 * (initialize -> initialized -> tools/list -> tools/call).
 */
export class McpClient extends EventEmitter {
    config;
    id;
    proc = null;
    buf = '';
    nextId = 1;
    pending = new Map();
    serverInfo = {};
    toolsCache = null;
    started = false;
    constructor(config) {
        super();
        this.config = config;
        this.id = config.id;
    }
    get running() {
        return this.started && this.proc !== null && this.proc.exitCode === null;
    }
    async start() {
        if (this.started)
            return;
        if (!this.config.command) {
            throw new Error(`mcp server "${this.config.id}" has no command configured`);
        }
        const bin = this.config.command;
        const args = [...(this.config.args ?? [])];
        this.proc = spawn(bin, args, {
            cwd: this.config.cwd ?? app.getPath('home'),
            env: { ...process.env, ...(this.config.env ?? {}), ELECTRON_RUN_AS_NODE: '1' },
            stdio: ['pipe', 'pipe', 'pipe'],
        });
        this.proc.stdout.setEncoding('utf8');
        this.proc.stdout.on('data', (chunk) => this.onData(chunk));
        this.proc.stderr.setEncoding('utf8');
        this.proc.stderr.on('data', (d) => this.emit('stderr', d.trim()));
        this.proc.on('exit', (code) => {
            this.started = false;
            for (const [, p] of this.pending)
                p.reject(new Error(`server exited (${code})`));
            this.pending.clear();
            this.emit('exit', code);
        });
        const init = await this.request('initialize', {
            protocolVersion: '2024-11-05',
            capabilities: {},
            clientInfo: { name: 'minitok-desktop', version: app.getVersion() },
        });
        this.serverInfo = init ?? {};
        this.notify('notifications/initialized', {});
        this.started = true;
    }
    stop() {
        if (this.proc) {
            try {
                this.proc.kill();
            }
            catch { /* ignore */ }
            this.proc = null;
        }
        this.started = false;
    }
    request(method, params, timeoutMs = 30_000) {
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
    notify(method, params) {
        this.proc?.stdin.write(JSON.stringify({ jsonrpc: '2.0', method, params }) + '\n');
    }
    async listTools(force = false) {
        if (this.toolsCache && !force)
            return this.toolsCache;
        const res = (await this.request('tools/list', {}));
        this.toolsCache = res.tools ?? [];
        return this.toolsCache;
    }
    async callTool(name, args) {
        return this.request('tools/call', { name, arguments: args }, 60_000);
    }
    onData(chunk) {
        this.buf += chunk;
        let idx;
        while ((idx = this.buf.indexOf('\n')) >= 0) {
            const line = this.buf.slice(0, idx).trim();
            this.buf = this.buf.slice(idx + 1);
            if (!line)
                continue;
            let msg;
            try {
                msg = JSON.parse(line);
            }
            catch {
                continue;
            }
            if (typeof msg.id === 'number' && this.pending.has(msg.id)) {
                const p = this.pending.get(msg.id);
                this.pending.delete(msg.id);
                if (msg.error)
                    p.reject(new Error(`${p.method}: ${msg.error.message ?? 'rpc error'}`));
                else
                    p.resolve(msg.result);
            }
            else if (msg.method) {
                this.emit('notification', msg.method, msg.params);
            }
        }
    }
}
export class McpRegistry extends EventEmitter {
    clients = new Map();
    configFile = path.join(app.getPath('userData'), 'mcp-servers.json');
    loadConfigs() {
        try {
            return JSON.parse(fs.readFileSync(this.configFile, 'utf-8'));
        }
        catch {
            return [];
        }
    }
    saveConfigs(list) {
        fs.mkdirSync(path.dirname(this.configFile), { recursive: true });
        fs.writeFileSync(this.configFile, JSON.stringify(list, null, 2), 'utf-8');
    }
    async connect(config) {
        const existing = this.clients.get(config.id);
        if (existing)
            existing.stop();
        const client = new McpClient(config);
        client.on('stderr', (d) => this.emit('log', config.id, d));
        client.on('exit', (code) => this.emit('status', config.id, `exited:${code}`));
        this.clients.set(config.id, client);
        await client.start();
        this.emit('status', config.id, 'connected');
        return client;
    }
    disconnect(id) {
        this.clients.get(id)?.stop();
        this.clients.delete(id);
        this.emit('status', id, 'disconnected');
    }
    get(id) {
        return this.clients.get(id);
    }
    statusAll() {
        return this.loadConfigs().map((c) => ({
            id: c.id,
            running: this.clients.get(c.id)?.running ?? false,
        }));
    }
}
let activeCall = null;
export function registerMcpIpc(registry, getWindow) {
    const send = (channel, payload) => {
        getWindow()?.webContents.send(channel, payload);
    };
    ipcHandlers(registry, send);
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function ipcHandlers(registry, send) {
    // lazy import avoids circular typing issues in isolated builds
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { ipcMain } = require('electron');
    ipcMain.handle('mcp:list-configs', () => registry.loadConfigs());
    ipcMain.handle('mcp:save-config', (_e, config) => {
        const list = registry.loadConfigs().filter((c) => c.id !== config.id);
        list.push(config);
        registry.saveConfigs(list);
        return { ok: true };
    });
    ipcMain.handle('mcp:remove-config', (_e, id) => {
        registry.disconnect(id);
        registry.saveConfigs(registry.loadConfigs().filter((c) => c.id !== id));
        return { ok: true };
    });
    ipcMain.handle('mcp:connect', async (_e, id) => {
        const cfg = registry.loadConfigs().find((c) => c.id === id);
        if (!cfg)
            throw new Error(`unknown server ${id}`);
        await registry.connect(cfg);
        return { ok: true };
    });
    ipcMain.handle('mcp:disconnect', (_e, id) => {
        registry.disconnect(id);
        return { ok: true };
    });
    ipcMain.handle('mcp:status', () => registry.statusAll());
    ipcMain.handle('mcp:tools', async (_e, id) => {
        const client = registry.get(id);
        if (!client?.running)
            throw new Error('not connected');
        return client.listTools(true);
    });
    ipcMain.handle('mcp:call', async (_e, opts) => {
        const client = registry.get(opts.id);
        if (!client?.running)
            throw new Error('not connected');
        activeCall?.abort();
        activeCall = new AbortController();
        const result = await client.callTool(opts.tool, opts.args);
        activeCall = null;
        send('mcp:call-result', { id: opts.id, tool: opts.tool, result });
        return result;
    });
}
//# sourceMappingURL=mcp-host.js.map