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

// ensure previous instance closed
await evalJs(`(() => { const q = document.querySelector('.quick-open'); if (q) q.remove(); const o = document.querySelector('.quick-open-overlay'); if (o) o.remove(); return true; })()`);
await sleep(100);

// open QuickOpen (Ctrl+P, no shift)
await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'p', code: 'KeyP', modifiers: 2, windowsVirtualKeyCode: 80, nativeVirtualKeyCode: 80 });
await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'p', code: 'KeyP', modifiers: 2, windowsVirtualKeyCode: 80, nativeVirtualKeyCode: 80 });

// sample transform matrix every ~25ms for 350ms
const samples = [];
const t0 = Date.now();
while (Date.now() - t0 < 350) {
  const s = await evalJs(`(() => {
    const q = document.querySelector('.quick-open');
    if (!q) return null;
    const cs = getComputedStyle(q);
    const m = cs.transform === 'none' ? [1,0,0,1,0,0] : cs.transform.match(/matrix\\(([^)]+)\\)/)[1].split(',').map(Number);
    return { a: m[0], f: m[5], op: Number(cs.opacity), ease: cs.animationTimingFunction, name: cs.animationName, dur: cs.animationDuration };
  })()`);
  if (s) samples.push({ t: Date.now() - t0, ...s });
  await sleep(25);
}

const scales = samples.map((s) => s.a);
const ys = samples.map((s) => s.f);
const report = {
  sampleCount: samples.length,
  timingFn: samples[0]?.ease,
  animName: samples[0]?.name,
  dur: samples[0]?.dur,
  scale: { first: scales[0], max: Math.max(...scales), min: Math.min(...scales), last: scales[scales.length - 1] },
  translateY: { first: ys[0], max: Math.max(...ys), min: Math.min(...ys), last: ys[ys.length - 1] },
  // spring overshoot: scale crosses above 1 OR y crosses above 0 while entering from -6
  overshoot: Math.max(...scales) > 1.0001 || Math.max(...ys) > 0.0001,
  // monotone approach without overshoot => no spring curve in rendered output
  trajectory: samples.map((s) => ({ t: s.t, a: Number(s.a.toFixed(4)), f: Number(s.f.toFixed(3)), op: Number(s.op.toFixed(2)) }))
};

// close
await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });

console.log(JSON.stringify(report, null, 2));
ws.close();
process.exit(0);
