const { app, utilityProcess } = require('electron');
const path = require('node:path');

app.whenReady().then(() => {
  const entryPath = path.join(__dirname, '..', 'dist', 'main', 'mcp', 'host-entry.js');
  const p = utilityProcess.fork(entryPath, [], {
    stdio: 'pipe',
    env: { ...process.env, MINITOK_USER_DATA: app.getPath('userData') },
  });

  let finished = false;
  const done = (code, msg) => {
    if (finished) return;
    finished = true;
    console.log(msg);
    try { p.kill(); } catch {}
    app.exit(code);
  };

  const timer = setTimeout(() => done(1, 'SMOKE_FAIL timeout'), 10000);

  p.on('message', (m) => {
    if (m.type === 'ready') {
      p.postMessage({ type: 'request', id: '1', method: 'loadConfigs', args: [] });
    }
    if (m.type === 'response') {
      clearTimeout(timer);
      done(m.ok ? 0 : 1, m.ok ? 'SMOKE_OK ' + JSON.stringify(m.result) : 'SMOKE_FAIL ' + m.error);
    }
  });

  p.stderr.on('data', (d) => console.error('[host]', d.toString()));
  p.on('exit', (code) => {
    clearTimeout(timer);
    done(1, `SMOKE_FAIL host exited with code ${code}`);
  });
});
