import { EventEmitter } from 'events';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
// eslint-disable-next-line @typescript-eslint/no-require-imports
const pty = require('node-pty');
export class TerminalManager extends EventEmitter {
    sessions = new Map();
    counter = 0;
    create(opts = {}) {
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
            env: env,
        });
        const session = { id, pty: proc, cwd, shell };
        this.sessions.set(id, session);
        proc.onData((data) => {
            this.emit('data', { id, data });
        });
        proc.onExit(({ exitCode }) => {
            this.sessions.delete(id);
            this.emit('exit', { id, exitCode });
        });
        return session;
    }
    write(id, data) {
        this.sessions.get(id)?.pty.write(data);
    }
    resize(id, cols, rows) {
        try {
            this.sessions.get(id)?.pty.resize(cols, rows);
        }
        catch {
            // ignore invalid sizes during teardown
        }
    }
    kill(id) {
        const session = this.sessions.get(id);
        if (session) {
            session.pty.kill();
            this.sessions.delete(id);
        }
    }
    killAll() {
        for (const [id] of this.sessions) {
            this.kill(id);
        }
    }
    list() {
        return [...this.sessions.keys()];
    }
    defaultShell() {
        if (process.platform === 'win32') {
            return process.env.COMSPEC ?? 'powershell.exe';
        }
        return process.env.SHELL ?? '/bin/bash';
    }
}
//# sourceMappingURL=manager.js.map