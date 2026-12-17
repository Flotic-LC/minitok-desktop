import fs from 'node:fs';
import path from 'node:path';

const port = 9561;
const outDir = 'C:/Users/J1/Documents/Qoder/2026-12-14/807ff4e3/minitok-desktop-0.2.0/win-verify-logs';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const listRes = await fetch(`http://127.0.0.1:${port}/json/list`);
const targets = await listRes.json();
const page = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl && t.url && t.url.includes('workbench'))
  || targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl && t.title);
if (!page) {
  console.log('NO_PAGE');
  process.exit(1);
}
console.log('attach', page.title.slice(0, 80));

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
  const t = setTimeout(() => rej(new Error('ws open timeout')), 8000);
  ws.onopen = () => { clearTimeout(t); res(); };
  ws.onerror = () => { clearTimeout(t); rej(new Error('ws error')); };
});

function send(method, params = {}) {
  const mid = ++id;
  return new Promise((resolve, reject) => {
    pending.set(mid, { resolve, reject });
    ws.send(JSON.stringify({ id: mid, method, params }));
    setTimeout(() => {
      if (pending.has(mid)) {
        pending.delete(mid);
        reject(new Error('timeout ' + method));
      }
    }, 12000);
  });
}

await send('Runtime.enable');
await sleep(3000);

async function evalx(expr) {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text || 'eval error');
  return r?.result?.value;
}

const bodyText = await evalx('document.body ? document.body.innerText.slice(0, 6000) : ""');
const html = await evalx('document.documentElement ? document.documentElement.outerHTML.slice(0, 150000) : ""');
const fontStr = await evalx('JSON.stringify({fontFamily:getComputedStyle(document.body).fontFamily,bg:getComputedStyle(document.body).backgroundColor,color:getComputedStyle(document.body).color})');
const fontObj = JSON.parse(fontStr || '{}');
const combined = String(bodyText || '') + String(html || '') + fontStr;

const hasQoder = /qoder|Qoduck|达鸭/i.test(combined);
const hasToki = /Toki|minitok/i.test(combined);
const hasBlue = /#007aff|#0a84ff|rgb\(0,\s*122,\s*255\)|rgb\(10,\s*132,\s*255\)/i.test(combined);
const fontSegoe = /Segoe UI Variable/i.test(fontObj.fontFamily || '');
const fontInstrument = /Instrument Sans/i.test(fontObj.fontFamily || '');

console.log('hasQoder', hasQoder, 'hasToki', hasToki, 'blue', hasBlue);
console.log('fonts', fontStr);
console.log('bodyHead', JSON.stringify(String(bodyText || '').slice(0, 400)));

try {
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(outDir, 'v9-runtime.png'), Buffer.from(shot.data, 'base64'));
  console.log('screenshot ok');
} catch (e) {
  console.log('screenshot fail', String(e).slice(0, 120));
}

ws.close();
const pass = !hasQoder && hasToki && fontSegoe && !fontInstrument;
console.log(pass ? 'CDP_PASS' : 'CDP_FAIL');
process.exit(pass ? 0 : 1);
