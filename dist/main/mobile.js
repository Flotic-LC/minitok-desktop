import { app, ipcMain } from 'electron';
import http from 'node:http';
import os from 'node:os';
import crypto from 'node:crypto';
function escapeHtml(text) {
    return text.replace(/[&<>"']/g, (ch) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[ch] ?? ch));
}
function lanUrls(port) {
    const urls = [];
    const interfaces = os.networkInterfaces();
    for (const name of Object.keys(interfaces)) {
        for (const info of interfaces[name] ?? []) {
            if (info.family === 'IPv4' && !info.internal)
                urls.push(`http://${info.address}:${port}/`);
        }
    }
    return urls;
}
export class MobileServer {
    server = null;
    token = '';
    port = 0;
    startedAt = 0;
    defaultPort;
    getContext;
    constructor(getContext, defaultPort = 45871) {
        this.getContext = getContext;
        this.defaultPort = defaultPort;
    }
    status() {
        const running = Boolean(this.server);
        return {
            running,
            port: running ? this.port : 0,
            token: running ? this.token : '',
            urls: running ? [`http://localhost:${this.port}/`, ...lanUrls(this.port)] : [],
            startedAt: running ? this.startedAt : null,
        };
    }
    async start() {
        if (this.server)
            return this.status();
        this.token = crypto.randomBytes(12).toString('hex');
        const server = http.createServer((req, res) => this.handle(req, res));
        await new Promise((resolve, reject) => {
            const onError = (err) => {
                if (err.code === 'EADDRINUSE') {
                    server.removeListener('error', onError);
                    server.once('error', reject);
                    server.listen(0, '0.0.0.0', resolve);
                }
                else {
                    reject(err);
                }
            };
            server.once('error', onError);
            server.listen(this.defaultPort, '0.0.0.0', resolve);
        });
        const address = server.address();
        this.server = server;
        this.port = typeof address === 'object' && address ? address.port : this.defaultPort;
        this.startedAt = Date.now();
        return this.status();
    }
    async stop() {
        const server = this.server;
        this.server = null;
        if (server)
            await new Promise((resolve) => server.close(() => resolve()));
        this.token = '';
        this.port = 0;
        this.startedAt = 0;
        return this.status();
    }
    handle(req, res) {
        const url = new URL(req.url ?? '/', `http://127.0.0.1:${this.port}`);
        const token = url.searchParams.get('token') ?? '';
        if (url.pathname === '/api/status') {
            if (token !== this.token) {
                res.writeHead(401, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ ok: false, error: 'invalid token' }));
                return;
            }
            const ctx = this.getContext();
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({
                ok: true,
                app: 'Minitok Desktop',
                version: app.getVersion?.() ?? '',
                workspace: ctx.active,
                roots: ctx.roots,
                uptimeMs: Date.now() - this.startedAt,
            }));
            return;
        }
        if (url.pathname === '/') {
            if (token !== this.token) {
                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
                res.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Minitok Mobile</title><body style="font-family:-apple-system,system-ui,background:#0b0b0b;color:#ddd;padding:24px"><h2>Minitok Mobile</h2><p>Enter the pairing token shown in Minitok &rarr; Mobile.</p><form method="get" action="/"><input name="token" placeholder="token" style="padding:8px;border-radius:8px;border:1px solid #333;background:#161616;color:#eee;width:80%"><button style="padding:8px 12px;margin-left:6px;border-radius:8px;border:none;background:#0a84ff;color:#fff">Connect</button></form></body>');
                return;
            }
            const ctx = this.getContext();
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            res.end(`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Minitok Mobile</title><body style="font-family:-apple-system,system-ui;background:#0b0b0b;color:#ddd;padding:24px;line-height:1.5"><h2 style="color:#0a84ff">Minitok Desktop</h2><p><b>Active workspace</b><br>${escapeHtml(ctx.active ?? '(none)')}</p><p><b>Roots</b><br>${ctx.roots.map((r) => escapeHtml(r)).join('<br>') || '(none)'}</p><pre id="s" style="background:#111;padding:12px;border-radius:8px;overflow:auto;font-size:11px"></pre><script>const t=${JSON.stringify(this.token)};const load=async()=>{try{const r=await fetch('/api/status?token='+t);document.getElementById('s').textContent=JSON.stringify(await r.json(),null,2)}catch(e){document.getElementById('s').textContent=String(e)}};load();setInterval(load,5000);</script></body>`);
            return;
        }
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('not found');
    }
}
let defaultServer = null;
export function mobileServer(getContext) {
    if (!defaultServer)
        defaultServer = new MobileServer(getContext);
    return defaultServer;
}
export function registerMobileIpc(getWorkspace) {
    ipcMain.handle('mobile:status', () => mobileServer(getWorkspace).status());
    ipcMain.handle('mobile:start', () => mobileServer(getWorkspace).start());
    ipcMain.handle('mobile:stop', () => mobileServer(getWorkspace).stop());
}
//# sourceMappingURL=mobile.js.map