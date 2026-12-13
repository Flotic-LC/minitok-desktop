import { EventEmitter } from 'events';
import { createRequire } from 'module';
import type { IPty, IPtyForkOptions } from './pty-types.js';
const require = createRequire(import.meta.url);
// eslint-disable-next-line @typescript-eslint/no-require-imports
const pty = require('node-pty') as { spawn: (file: string, args: string[] | string, options: IPtyForkOptions) => IPty };

export interface TerminalSession {
  id: string;
  pty: IPty;
  cwd: string;
  shell: string;
}

export interface CreateOptions {
  id?: string;
  cols?: number;
  rows?: number;
  cwd?: string;
  shell?: string;
  args?: string[];
  env?: Record<string, string>;
}

export class TerminalManager extends EventEmitter {
  private sessions = new Map<string, TerminalSession>();
  private counter = 0;

  create(opts: CreateOptions = {}): TerminalSession {
    const id = opts.id ?? `term-${++this.counter}`;
    const shell = opts.shell ?? this.defaultShell();
    const cwd = opts.cwd ?? process.env.HOME ?? process.env.USERPROFILE ?? '.';
    const cols = opts.cols ?? 80;
    const rows = opts.rows ?? 24;

    const env = { ...process.env, ...(opts.env ?? {}) };
    const args = opts.args ?? [];
    const proc = pty.spawn(shell, args, {
      name: 'xterm-256color',
      cols,
      rows,
      cwd,
      env: env as Record<string, string>,
    });

    const session: TerminalSession = { id, pty: proc, cwd, shell };
    this.sessions.set(id, session);

    proc.onData((data: string) => {
      this.emit('data', { id, data });
    });

    proc.onExit(({ exitCode }: { exitCode: number }) => {
      this.sessions.delete(id);
      this.emit('exit', { id, exitCode });
    });

    return session;
  }

  write(id: string, data: string): void {
    this.sessions.get(id)?.pty.write(data);
  }

  resize(id: string, cols: number, rows: number): void {
    try {
      this.sessions.get(id)?.pty.resize(cols, rows);
    } catch {
      // ignore invalid sizes during teardown
    }
  }

  kill(id: string): void {
    const session = this.sessions.get(id);
    if (session) {
      session.pty.kill();
      this.sessions.delete(id);
    }
  }

  killAll(): void {
    for (const [id] of this.sessions) {
      this.kill(id);
    }
  }

  list(): string[] {
    return [...this.sessions.keys()];
  }

  private defaultShell(): string {
    if (process.platform === 'win32') {
      return process.env.COMSPEC ?? 'powershell.exe';
    }
    return process.env.SHELL ?? '/bin/bash';
  }
}
