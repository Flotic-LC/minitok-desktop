import { utilityProcess, type UtilityProcess } from 'electron';
import { randomUUID } from 'node:crypto';

const REQUEST_TIMEOUT_MS = 30_000;
const READY_TIMEOUT_MS = 10_000;
const RESTART_DELAYS_MS = [500, 1_000, 2_000, 5_000, 10_000];

type Pending = { resolve: (v: unknown) => void; reject: (e: Error) => void; timer: NodeJS.Timeout };

export class McpHostClient {
  private proc: UtilityProcess | null = null;
  private pending = new Map<string, Pending>();
  private ready = false;
  private readyWaiters: Array<{ resolve: () => void; reject: (e: Error) => void }> = [];
  private restartAttempt = 0;
  private stopping = false;

  constructor(private readonly entryPath: string, private readonly userDataDir?: string) {}

  start(): void {
    if (this.proc || this.stopping) return;
    const proc = utilityProcess.fork(this.entryPath, [], {
      serviceName: 'minitok-mcp-host',
      stdio: 'pipe',
      env: { ...process.env, MINITOK_USER_DATA: this.userDataDir ?? '' },
    });
    this.proc = proc;
    proc.on('message', (msg: { type?: string; id?: string; ok?: boolean; result?: unknown; error?: string }) => {
      if (msg?.type === 'ready') {
        this.ready = true;
        this.restartAttempt = 0;
        for (const w of this.readyWaiters.splice(0)) w.resolve();
        return;
      }
      if (msg?.type === 'response' && msg.id) {
        const p = this.pending.get(msg.id);
        if (!p) return;
        this.pending.delete(msg.id);
        clearTimeout(p.timer);
        if (msg.ok) p.resolve(msg.result);
        else p.reject(new Error(msg.error ?? 'mcp host error'));
      }
    });
    proc.stdout?.on('data', (d: Buffer) => console.log('[mcp-host]', d.toString().trimEnd()));
    proc.stderr?.on('data', (d: Buffer) => console.warn('[mcp-host]', d.toString().trimEnd()));
    proc.on('exit', (code) => {
      this.proc = null;
      this.ready = false;
      this.failAll(new Error(`MCP host exited (code ${code})`));
      if (!this.stopping) {
        const delay = RESTART_DELAYS_MS[Math.min(this.restartAttempt, RESTART_DELAYS_MS.length - 1)];
        this.restartAttempt += 1;
        setTimeout(() => this.start(), delay);
      }
    });
  }

  stop(): void {
    this.stopping = true;
    this.proc?.kill();
    this.proc = null;
    this.failAll(new Error('MCP host stopped'));
  }

  async request<T>(method: string, ...args: unknown[]): Promise<T> {
    if (this.stopping) throw new Error('MCP host stopped');
    if (!this.proc) this.start();
    await this.waitReady();
    const proc = this.proc;
    if (!proc) throw new Error('MCP host unavailable');
    return new Promise<T>((resolve, reject) => {
      const id = randomUUID();
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`MCP host request timed out: ${method}`));
      }, REQUEST_TIMEOUT_MS);
      this.pending.set(id, { resolve: resolve as (v: unknown) => void, reject, timer });
      proc.postMessage({ type: 'request', id, method, args });
    });
  }

  private waitReady(): Promise<void> {
    if (this.ready) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const waiter = { resolve, reject };
      this.readyWaiters.push(waiter);
      setTimeout(() => {
        const i = this.readyWaiters.indexOf(waiter);
        if (i >= 0) {
          this.readyWaiters.splice(i, 1);
          reject(new Error('MCP host did not become ready'));
        }
      }, READY_TIMEOUT_MS);
    });
  }

  private failAll(err: Error): void {
    for (const [, p] of this.pending) { clearTimeout(p.timer); p.reject(err); }
    this.pending.clear();
    for (const w of this.readyWaiters.splice(0)) w.reject(err);
  }
}
