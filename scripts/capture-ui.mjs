import { writeFileSync } from 'node:fs';

const list = await (await fetch('http://127.0.0.1:9333/json/list')).json();
const page = list.find((t) => t.type === 'page');
if (!page) { console.error('NO_PAGE'); process.exit(1); }

const ws = new WebSocket(page.webSocketDebuggerUrl);
let id = 0;
const pending = new Map();
ws.addEventListener('message', (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
});
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const i = ++id;
  pending.set(i, (m) => (m.error ? reject(new Error(m.error.message)) : resolve(m.result)));
  ws.send(JSON.stringify({ id: i, method, params }));
});

await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });

await send('Page.enable');
await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
await new Promise((r) => setTimeout(r, 800));
const dark = await send('Page.captureScreenshot', { format: 'png' });
writeFileSync('C:/Users/J1/Documents/Qoder/2026-12-13/minitok-esm/release/ui-dark.png', Buffer.from(dark.data, 'base64'));

await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
await new Promise((r) => setTimeout(r, 800));
const light = await send('Page.captureScreenshot', { format: 'png' });
writeFileSync('C:/Users/J1/Documents/Qoder/2026-12-13/minitok-esm/release/ui-light.png', Buffer.from(light.data, 'base64'));

console.log('CAPTURED dark=', dark.data.length, 'light=', light.data.length);
ws.close();
process.exit(0);
