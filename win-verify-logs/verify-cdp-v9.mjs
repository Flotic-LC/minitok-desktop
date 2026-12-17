import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const exe = 'C:/Users/J1/Documents/Qoder/2026-12-14/807ff4e3/minitok-desktop-0.2.0/release-v9/win-unpacked/minitok.exe';
const port = 9561;
const outDir = 'C:/Users/J1/Documents/Qoder/2026-12-14/807ff4e3/minitok-desktop-0.2.0/win-verify-logs';

const child = spawn(exe, [`--remote-debugging-port=${port}`, '--remote-allow-origins=*'], {
  detached: true,
  stdio: 'ignore',
});
child.unref();
console.log('launched pid', child.pid);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getTargets() {
  const res = await fetch(`http://127.0.0.1:${port}/json/list`);
  return res.json();
}

let targets = [];
for (let i = 0; i < 30; i++) {
  await sleep(1000);
  try {
    targets = await getTargets();
    if (targets.some((t) => t.type === 'page' && t.webSocketDebuggerUrl)) break;
  } catch {}
}

const page = targets.find((t) => t.type === 'page' && /workbench|primary|home|editor/i.test(t.title + t.url))
  || targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
if (!page) {
  console.log('NO_PAGE', JSON.stringify(targets.map((t) => ({ type: t.type, title: t.title, url: t.url }))));
  process.exit(1);
}
console.log('page', page.title, page.url);

const ws = new WebSocket(page.webSocketDebuggerUrl);
let id = 0;
const pending = new Map();
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg);
    pending.delete(msg.id);
  }
};
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });

function send(method, params = {}) {
  const mid = ++id;
  return new Promise((resolve, reject) => {
    pending.set(mid, (msg) => (msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result)));
    ws.send(JSON.stringify({ id: mid, method, params }));
  });
}

await send('Page.enable');
await send('Runtime.enable');
await sleep(4000);

const evalExpr = async (expr) => {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  return r?.result?.value;
};

const bodyText = await evalExpr('document.body ? document.body.innerText.slice(0, 8000) : ""');
const html = await evalExpr('document.documentElement ? document.documentElement.outerHTML.slice(0, 200000) : ""');
const fonts = await evalExpr(`(() => {
  const s = getComputedStyle(document.body);
  return { fontFamily: s.fontFamily, bg: s.backgroundColor, color: s.color };
})()`);

const hasQoder = /qoder|Qoduck|达鸭/i.test(bodyText + html);
const hasToki = /Toki|minitok/i.test(bodyText + html);
const hasChevronOrBlue = /#007aff|#0a84ff|rgb\(0, 122, 255\)|rgb\(10, 132, 255\)/i.test(html + JSON.stringify(fonts));
const fontSegoe = /Segoe UI Variable/i.test(fonts.fontFamily || '');
const fontInstrument = /Instrument Sans/i.test(fonts.fontFamily || '');

console.log('hasQoder', hasQoder, 'hasToki', hasToki, 'blueAccent', hasChevronOrBlue);
console.log('fonts', JSON.stringify(fonts));
console.log('fontSegoe', fontSegoe, 'fontInstrument', fontInstrument);
console.log('bodyHead', JSON.stringify(bodyText.slice(0, 500)));

// screenshot
try {
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(outDir, 'v9-runtime.png'), Buffer.from(shot.data, 'base64'));
  console.log('screenshot saved');
} catch (e) {
  console.log('screenshot fail', String(e));
}

ws.close();
try { process.kill(child.pid); } catch {}
// kill by process name if needed
try {
  const { execSync } = await import('node:child_process');
  execSync('taskkill /F /IM minitok.exe /T 2>/dev/null || true');
} catch {}

const pass = !hasQoder && hasToki && fontSegoe && !fontInstrument;
console.log(pass ? 'CDP_PASS' : 'CDP_FAIL');
process.exit(pass ? 0 : 1);
