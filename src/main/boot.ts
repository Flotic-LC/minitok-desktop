import { app } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import lockfile from 'proper-lockfile';
import { loadStartupEnvironment } from './startup-env.js';

(async () => {
  const gotLock = app.requestSingleInstanceLock();
  if (!gotLock) {
    app.quit();
    return;
  }

  let envFailed = false;
  try {
    loadStartupEnvironment({
      isPackaged: app.isPackaged,
      releaseChannel: app.getVersion().includes('-canary.') ? 'canary' : 'stable',
    });
  } catch (err) {
    envFailed = true;
    console.error('[boot] DESKTOP_STARTUP_ENVIRONMENT_LOAD_FAILED', err);
    app.exit(1);
  }

  if (!envFailed) {
    const userDataDir = app.getPath('userData');
    fs.mkdirSync(userDataDir, { recursive: true });
    const lockPath = path.join(userDataDir, '.lock');
    fs.writeFileSync(lockPath, '', 'utf-8');
    let releaseLock: (() => Promise<void>) | null = null;
    try {
      releaseLock = await lockfile.lock(lockPath, {
        stale: 30000,
        retries: { retries: 3, minTimeout: 500, maxTimeout: 2000 },
      });
    } catch (err) {
      console.error('[boot] LOCKFILE_ACQUIRE_FAILED — another instance may be running', err);
      app.exit(1);
    }

    app.on('second-instance', () => {
      import('./main.js').then((m) => {
        if (typeof m.focusOrCreateWindow === 'function') m.focusOrCreateWindow();
      }).catch((e) => console.error('[boot] main load failed on second-instance', e));
    });

    app.on('before-quit', async () => {
      if (releaseLock) {
        try { await releaseLock(); } catch { /* ignore */ }
      }
    });

    await import('./main.js');
  }
})();
