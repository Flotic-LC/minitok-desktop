const list = await (await fetch('http://127.0.0.1:9333/json/list')).json();
const page = list.find((t) => t.type === 'page' && t.url.includes('dist/renderer'));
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
const evalJs = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
  return r.result.value;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
await send('Page.enable');

// make sure a chat input isn't swallowing Ctrl+P: click empty area first
await evalJs(`(() => { const el = document.querySelector('.workbench-activity-bar'); if (el) el.dispatchEvent(new MouseEvent('mousedown', {bubbles:true})); return true; })()`);

// open QuickOpen via keyboard (Workbench handler: Ctrl+P without shift)
await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'p', code: 'KeyP', modifiers: 2, windowsVirtualKeyCode: 80, nativeVirtualKeyCode: 80 });
await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'p', code: 'KeyP', modifiers: 2, windowsVirtualKeyCode: 80, nativeVirtualKeyCode: 80 });

const report = {};
const samples = [];
const t0 = Date.now();
while (Date.now() - t0 < 600) {
  const s = await evalJs(`(() => {
    const q = document.querySelector('.quick-open');
    if (!q) return { open: false };
    const cs = getComputedStyle(q);
    const anims = document.getAnimations().map(a => {
      const t = a.effect && a.effect.getTiming ? a.effect.getTiming() : {};
      const target = a.effect && a.effect.target ? a.effect.target : null;
      return {
        cls: target ? String(target.className).slice(0, 40) : '',
        name: (a.effect && a.effect.getKeyframes ? '' : ''),
        dur: t.duration, ease: t.easing, play: a.playState
      };
    }).filter(a => a.play === 'running');
    return { open: true, animCount: anims.length, anims: anims.slice(0, 6), animationProp: cs.animation.slice(0, 160), opacity: cs.opacity, transform: cs.transform.slice(0, 80) };
  })()`);
  samples.push({ t: Date.now() - t0, ...s });
  await sleep(35);
}
report.opened = samples.some((s) => s.open);
report.spring = {
  sampleCount: samples.length,
  first: samples.find((s) => s.open) || null,
  mid: samples.filter((s) => s.open)[Math.floor(samples.filter((s) => s.open).length / 2)] || null,
  last: samples[samples.length - 1],
  easingsSeen: [...new Set(samples.flatMap((s) => (s.anims || []).map((a) => a.ease)))],
  springEasingSeen: samples.some((s) => (s.anims || []).some((a) => /0\.34,\s*1\.56|1\.56/.test(String(a.ease))))
};

// close with Escape
await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
await sleep(300);
report.closed = await evalJs(`!document.querySelector('.quick-open')`);

console.log(JSON.stringify(report, null, 2));
ws.close();
process.exit(0);
