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
const evalJs = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
  return r.result.value;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
await send('Page.enable');

const report = {};

// ---------- 1. Runtime stylesheet inventory ----------
report.stylesheets = await evalJs(`(() => {
  const out = [];
  for (const s of document.styleSheets) {
    let count = 'ERR', hasActivity = false, hasBtnActive = false, hasSpring = false;
    try {
      count = s.cssRules.length;
      const walk = (rules) => {
        for (const r of rules) {
          if (r.cssRules) { walk(r.cssRules); continue; }
          const sel = r.selectorText || '';
          const css = r.style ? r.style.cssText : '';
          if (sel.includes('activity-btn')) hasActivity = true;
          if (sel.includes(':active') && css.includes('scale(')) hasBtnActive = true;
          if (css.includes('ease-spring')) hasSpring = true;
        }
      };
      walk(s.cssRules);
    } catch (e) { count = 'THROW:' + e.message; }
    out.push({ href: (s.href || 'inline').split('/').pop(), count, hasActivity, hasBtnActive, hasSpring });
  }
  return out;
})()`);

// ---------- 2. Hit-test + hover delivery ----------
report.hitTest = await evalJs(`(() => {
  const btns = [...document.querySelectorAll('button')];
  const t = btns.find(b => b.textContent.trim() === 'Primary');
  if (!t) return { error: 'no button' };
  const r = t.getBoundingClientRect();
  const x = r.x + r.width / 2, y = r.y + r.height / 2;
  const el = document.elementFromPoint(x, y);
  const splash = document.getElementById('mt-splash');
  return {
    x, y,
    atPoint: el ? el.tagName + '|' + String(el.className).slice(0, 80) : null,
    isTarget: el === t || (el && t.contains(el)),
    hoverBefore: t.matches(':hover'),
    splashPresent: !!splash,
    splashHidden: splash ? splash.getAttribute('data-hidden') : null,
    dpr: devicePixelRatio,
    vw: innerWidth, vh: innerHeight
  };
})()`);

// mouseMoved to button, re-check :hover
if (report.hitTest.x) {
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: report.hitTest.x, y: report.hitTest.y });
  await sleep(300);
  report.hoverAfter = await evalJs(`(() => {
    const t = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Primary');
    const cs = getComputedStyle(t);
    return { hoverMatch: t.matches(':hover'), opacity: cs.opacity, isActive: t.matches(':active') };
  })()`);

  // press, check :active
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: report.hitTest.x, y: report.hitTest.y, button: 'left', clickCount: 1 });
  await sleep(200);
  report.pressDuring = await evalJs(`(() => {
    const t = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Primary');
    const cs = getComputedStyle(t);
    return { isActive: t.matches(':active'), transform: cs.transform, opacity: cs.opacity };
  })()`);
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: report.hitTest.x, y: report.hitTest.y, button: 'left', clickCount: 1 });
}

console.log(JSON.stringify(report, null, 2));
ws.close();
process.exit(0);
