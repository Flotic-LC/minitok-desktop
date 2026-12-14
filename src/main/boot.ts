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
    app.on('second-instance', (_e, argv) => {
      import('./main.js').then((m) => {
        if (typeof m.focusOrCreateWindow === 'function') m.focusOrCreateWindow();
        const files = (argv || []).filter((a) => typeof a === 'string' && /\.(png|jpe?g|gif|webp|bmp|svg|txt|md|json|csv|pdf)$/i.test(a));
        if (files.length && typeof (m as unknown as { queuePendingFiles?: (p: string[]) => void }).queuePendingFiles === 'function') {
          (m as unknown as { queuePendingFiles: (p: string[]) => void }).queuePendingFiles(files);
        }
      }).catch((e) => console.error('[boot] main load failed on second-instance', e));
    });

    await import('./main.js');
  }
})();