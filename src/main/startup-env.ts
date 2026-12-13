import { openSync, constants, fstatSync, readSync, closeSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { parseEnv } from 'node:util';

const MAX_BYTES = 64 * 1024;
const NAME_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;
const FORBIDDEN_EXACT = /^(?:HOME|USERPROFILE|NODE_OPTIONS|NODE_PATH|ELECTRON_RUN_AS_NODE|LD_PRELOAD|LD_LIBRARY_PATH|DYLD_.*)$/i;
const FORBIDDEN_TOKEN = /(?:^|_)(?:TOKEN|TOKENS|SECRET|SECRETS|PASSWORD|PASSWD|COOKIE|COOKIES|AUTH|AUTHORIZATION|KEY|APIKEY|CREDENTIALS?)(?:_|$)/i;

export interface StartupEnvOptions {
  isPackaged: boolean;
  releaseChannel: 'stable' | 'canary' | 'dev';
  homeDirectory?: string;
  environment?: NodeJS.ProcessEnv;
  productDir?: string;
}

function readFileSafe(file: string): string | undefined {
  let fd: number | undefined;
  try {
    fd = openSync(file, constants.O_RDONLY | constants.O_NONBLOCK);
    const st = fstatSync(fd);
    if (!st.isFile() || st.size > MAX_BYTES) {
      throw new Error('DESKTOP_STARTUP_ENVIRONMENT_UNREADABLE');
    }
    const buf = Buffer.alloc(MAX_BYTES + 1);
    let read = 0;
    while (read < buf.length) {
      const n = readSync(fd, buf, read, buf.length - read, null);
      if (n === 0) break;
      read += n;
    }
    if (read > MAX_BYTES) throw new Error('DESKTOP_STARTUP_ENVIRONMENT_UNREADABLE');
    return buf.subarray(0, read).toString('utf8');
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === 'ENOENT') return undefined;
    throw new Error('DESKTOP_STARTUP_ENVIRONMENT_UNREADABLE', { cause: err });
  } finally {
    if (fd !== undefined) {
      try { closeSync(fd); } catch { /* ignore */ }
    }
  }
}

export function loadStartupEnvironment(opts: StartupEnvOptions): void {
  const env = opts.environment ?? process.env;
  const home = opts.homeDirectory ?? homedir();
  const channel = opts.isPackaged ? opts.releaseChannel : 'dev';
  const base = opts.productDir ?? join(home, '.minitok');
  const file = join(base, 'app', `${channel}.env`);
  const raw = readFileSafe(file);
  if (raw === undefined) return;

  const parsed = Object.entries(parseEnv(raw));
  for (const [name, value] of parsed) {
    if (typeof value !== 'string') {
      throw new Error('DESKTOP_STARTUP_ENVIRONMENT_INVALID');
    }
    if (!NAME_RE.test(name)) {
      throw new Error('DESKTOP_STARTUP_ENVIRONMENT_INVALID');
    }
    if (FORBIDDEN_EXACT.test(name)) {
      throw new Error('DESKTOP_STARTUP_ENVIRONMENT_INVALID');
    }
    if (FORBIDDEN_TOKEN.test(name)) {
      throw new Error('DESKTOP_STARTUP_ENVIRONMENT_INVALID');
    }
    if (value.includes('\0')) {
      throw new Error('DESKTOP_STARTUP_ENVIRONMENT_INVALID');
    }
    if (env[name] === undefined) {
      env[name] = value;
    }
  }
}
