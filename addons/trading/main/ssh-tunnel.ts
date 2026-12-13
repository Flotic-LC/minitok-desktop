import { spawn, ChildProcess } from 'node:child_process';
import { EventEmitter } from 'node:events';
import net from 'node:net';

export interface TunnelState {
  status: 'disconnected' | 'connecting' | 'connected' | 'error';
  localPorts?: Record<string, number>;
  error?: string;
  attempts?: number;
}

export interface TunnelOptions {
  host: string;
  username: string;
  privateKeyPath: string;
  localPorts: Record<string, number>;
  remoteTargets: Record<string, { host: string; port: number }>;
}

export class SshTunnel extends EventEmitter {
  private proc: ChildProcess | null = null;
  private opts: TunnelOptions;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private attempts = 0;
  private intentionalClose = false;

  constructor(opts: TunnelOptions) {
    super();
    this.opts = opts;
  }

  private emitState(state: TunnelState): void {
    this.emit('state', state);
  }

  async open(): Promise<void> {
    this.intentionalClose = false;
    this.emitState({ status: 'connecting', attempts: this.attempts });

    const forwards = Object.entries(this.opts.remoteTargets).map(([key, remote]) => {
      const local = this.opts.localPorts[key];
      return `-L${local}:${remote.host}:${remote.port}`;
    });

    const args = [
      '-N',
      '-o', 'StrictHostKeyChecking=no',
      '-o', 'ServerAliveInterval=30',
      '-o', 'ServerAliveCountMax=3',
      '-o', 'ExitOnForwardFailure=yes',
      '-o', 'ConnectTimeout=20',
      '-i', this.opts.privateKeyPath,
      ...forwards,
      `${this.opts.username}@${this.opts.host}`,
    ];

    await new Promise<void>((resolve, reject) => {
      const proc = spawn('ssh', args, { stdio: ['ignore', 'pipe', 'pipe'] });
      this.proc = proc;

      let stderrBuf = '';
      proc.stderr?.on('data', (d) => { stderrBuf += d.toString(); });

      const onError = (err: Error) => {
        cleanup();
        reject(err);
      };
      const onExit = (code: number | null) => {
        cleanup();
        reject(new Error(`ssh exited early with code ${code}: ${stderrBuf.trim()}`));
      };

      const cleanup = () => {
        proc.off('error', onError);
        proc.off('exit', onExit);
        clearTimeout(timeout);
      };

      proc.on('error', onError);
      proc.on('exit', onExit);

      const timeout = setTimeout(() => {
        cleanup();
        resolve();
      }, 1800);
    });

    await this.waitForForwardedPorts();

    this.proc?.on('exit', (code) => {
      this.emitState({ status: 'disconnected' });
      if (!this.intentionalClose && code !== 0) {
        this.scheduleReconnect();
      }
    });

    this.attempts = 0;
    this.emitState({
      status: 'connected',
      localPorts: this.opts.localPorts,
    });
  }

  private async waitForForwardedPorts(timeoutMs = 15000): Promise<void> {
    const start = Date.now();
    const ports = Object.values(this.opts.localPorts);
    while (Date.now() - start < timeoutMs) {
      const allReady = await Promise.all(
        ports.map((p) => this.probePort(p)),
      );
      if (allReady.every(Boolean)) return;
      await new Promise((r) => setTimeout(r, 250));
    }
    throw new Error('SSH port-forwards did not become ready in time');
  }

  private probePort(port: number): Promise<boolean> {
    return new Promise((resolve) => {
      const sock = new net.Socket();
      sock.once('connect', () => {
        sock.destroy();
        resolve(true);
      });
      sock.once('error', () => {
        sock.destroy();
        resolve(false);
      });
      sock.connect(port, '127.0.0.1');
    });
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer) return;
    this.attempts += 1;
    const delay = Math.min(30_000, 2000 * Math.pow(2, this.attempts - 1));
    this.emitState({
      status: 'connecting',
      attempts: this.attempts,
      error: `reconnecting in ${Math.round(delay / 1000)}s`,
    });
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      void this.open().catch(() => {
        /* error already emitted via state */
      });
    }, delay);
  }

  async close(): Promise<void> {
    this.intentionalClose = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.proc && !this.proc.killed) {
      this.proc.kill();
    }
    this.proc = null;
    this.emitState({ status: 'disconnected' });
  }
}
