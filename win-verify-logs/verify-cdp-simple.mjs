import fs from 'node:fs';
import path from 'node:path';
import { spawn, execSync } from 'node:child_process';

const exe = 'C:/Users/J1/Documents/Qoder/2026-12-14/807ff4e3/minitok-desktop-0.2.0/release-v9/win-unpacked/minitok.exe';
const port = 9561;
const outDir = 'C:/Users/J1/Documents/Qoder/2026-12-14/807ff4e3/minitok-desktop-0.2.0/win-verify-logs';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

try { execSync('taskkill /F /IM minitok.exe /T', { stdio: 'ignore' }); } catch {}
await sleep(500);

const child = spawn(exe, [`--remote-debugging-port=${port}`, '--remote-allow-origins=*'], {
  detached: true,
  stdio: 'ignore',
});
child.unref();
console.log('pid', child.pid);

let targets = [];
for (let i = 0; i < 40; i++) {
  await sleep(1000);
  try {
    const res = await fetch(`http://127.0.0.1:${port}/json/list`);
    targets = await res.json();
    const pages = targets.filter((t) => t.type === 'page' && t.webSocketDebuggerUrl);
    if (pages.length) { console.log('pages', pages.map((p) => p.title + '|' + p.url).join(' ;; ')); break; }
  } catch (e) {
    if (i % 5 === 0) console.log('wait', i, String(e).slice(0, 80));
  }
}

const page = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
if (!page) {
  console.log('NO_PAGE', JSON.stringify(targets.map((t) => ({ type: t.type, title: t.title }))));
  try { process.kill(child.pid); } catch {}
  try { execSync('taskkill /F /IM minitok.exe /T', { stdio: 'ignore' }); } catch {}
  process.exit(1);
}

const ws = new WebSocket(page.webSocketDebuggerUrl);
let id = 0;
const pending = new Map();
ws.onmessage = (ev) => {
  const msg = JSON.parse(String(ev.data));
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(JSON.stringify(msg.error)));
    else resolve(msg.result);
  }
};
await new Promise((res, rej) => {
  ws.onopen = res;
  ws.onerror = () => rej(new Error('ws error'));
  setTimeout(() => rej(new Error('ws timeout')), 10000);
});

function send(method, params = {}) {
  const mid = ++id;
  return new Promise((resolve, reject) => {
    pending.set(mid, { resolve, reject });
    ws.send(JSON.stringify({ id: mid, method, params }));
    setTimeout(() => {
      if (pending.has(mid)) {
        pending.delete(mid);
        reject(new Error('send timeout ' + method));
      }
    }, 15000);
  });
}

await send('Runtime.enable');
await sleep(6000);

async function evalx(expr) {
  const r = await send('Runtime.evaluate', {
    expression: expr,
    returnByValue: true,
    awaitPromise: true,
  });
  return r?.result?.value;
}

const bodyText = await evalx('document.body ? document.body.innerText.slice(0, 6000) : ""');
const html = await evalx('document.documentElement ? document.documentElement.outerHTML.slice(0, 150000) : ""');
const fonts = await evalx(`(function(){
  var s = getComputedStyle(document.body);
  return JSON.stringify({fontFamily: s.fontFamily, bg: s.backgroundColor, color: s.color});
})()`);
const fontObj = JSON.parse(fonts || '{}');
const combined = String(bodyText || '') + String(html || '') + fonts;

const hasQoder = /qoder|Qoduck|达鸭/i.test(combined);
const hasToki = /Toki|minitok/i.test(combined);
const hasBlue = /#007aff|#0a84ff|rgb\(0,\s*122,\s*255\)|rgb\(10,\s*132,\s*255\)/i.test(combined);
const fontSegoe = /Segoe UI Variable/i.test(fontObj.fontFamily || '');
const fontInstrument = /Instrument Sans/i.test(fontObj.fontFamily || '');

console.log('hasQoder', hasQoder, 'hasToki', hasToki, 'blue', hasBlue);
console.log('fonts', fonts);
console.log('bodyHead', JSON.stringify(String(bodyText || '').slice(0, 400)));

try {
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(outDir, 'v9-runtime.png'), Buffer.from(shot.data, 'base64'));
  console.log('screenshot ok');
} catch (e) {
  console.log('screenshot fail', String(e).slice(0, 120));
}

ws.close();
try { process.kill(child.pid); } catch {}
try { execSync('taskkill /F /IM minitok.exe /T', { stdio: 'ignore' }); } catch {}

const pass = !hasQoder && hasToki && fontSegoe && !fontInstrument;
console.log(pass ? 'CDP_PASS' : 'CDP_FAIL');
process.exit(pass ? 0 : 1);
