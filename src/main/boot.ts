import { app } from 'electron';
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
    app.on('second-instance', () => {
      import('./main.js').then((m) => {
        if (typeof m.focusOrCreateWindow === 'function') m.focusOrCreateWindow();
      }).catch((e) => console.error('[boot] main load failed on second-instance', e));
    });

    await import('./main.js');
  }
})();