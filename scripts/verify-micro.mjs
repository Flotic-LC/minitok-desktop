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
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ' ' + JSON.stringify(r.exceptionDetails.exception?.description));
  return r.result.value;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
await send('Page.enable');
await send('Input.setIgnoreInputEvents', { ignore: false });

const report = {};

// ---------- 1. Stylesheet rule scan ----------
report.rules = await evalJs(`(() => {
  const hits = { activeScale: [], hoverShadow: [], hoverBorder: [], keyframes: [], springEase: [] };
  for (const sheet of document.styleSheets) {
    let rules; try { rules = sheet.cssRules; } catch { continue; }
    const walk = (rs) => {
      for (const r of rs) {
        if (r.type === CSSRule.KEYFRAMES_RULE || r.type === CSSRule.WEBKIT_KEYFRAMES_RULE) {
          if (/msg-in|spring|island|dialog|fade/i.test(r.name)) hits.keyframes.push(r.name);
          continue;
        }
        if (r.type === CSSRule.STYLE_RULE) {
          const sel = r.selectorText || '';
          const css = r.style.cssText;
          if (/:active/.test(sel) && /scale\\(/.test(css)) hits.activeScale.push(sel + ' {' + css + '}');
          if (/:hover/.test(sel) && /box-shadow|shadow/.test(css)) hits.hoverShadow.push(sel + ' {' + css + '}');
          if (/:hover/.test(sel) && /border/.test(css)) hits.hoverBorder.push(sel + ' {' + css + '}');
          if (/cubic-bezier\\(\\.34|cubic-bezier\\(0\\.34|1\\.56/.test(css)) hits.springEase.push(sel + ' {' + css + '}');
        }
      }
    };
    walk(rules);
  }
  const cs = getComputedStyle(document.documentElement);
  hits.springVar = cs.getPropertyValue('--ease-spring').trim();
  return JSON.parse(JSON.stringify(hits));
})()`);

// ---------- 2. Button hover / press (real input events) ----------
const btnInfo = await evalJs(`(() => {
  const btns = [...document.querySelectorAll('button')];
  const target = btns.find(b => b.textContent.trim() === 'Primary') || btns.find(b => b.className.includes('activity-btn')) || btns[0];
  if (!target) return null;
  const r = target.getBoundingClientRect();
  target.setAttribute('data-micro', 'target');
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, cls: target.className, text: target.textContent.trim() };
})()`);
if (!btnInfo) { console.error('NO_BUTTON'); process.exit(1); }

const styleProbe = `(() => {
  const b = document.querySelector('[data-micro="target"]');
  const cs = getComputedStyle(b);
  return { transform: cs.transform, boxShadow: cs.boxShadow.slice(0, 120), backgroundColor: cs.backgroundColor, borderColor: cs.borderColor, transition: cs.transition.slice(0, 160) };
})()`;

report.button = { target: btnInfo };
report.button.baseline = await evalJs(styleProbe);

// hover
await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: btnInfo.x, y: btnInfo.y });
await sleep(350);
report.button.hover = await evalJs(styleProbe);
const hoverShot = await send('Page.captureScreenshot', { format: 'png' });
writeFileSync('C:/Users/J1/Documents/Qoder/2026-12-13/minitok-esm/release/ui-hover.png', Buffer.from(hoverShot.data, 'base64'));

// press (hold)
await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: btnInfo.x, y: btnInfo.y, button: 'left', clickCount: 1 });
await sleep(180);
report.button.pressed = await evalJs(styleProbe);
const pressShot = await send('Page.captureScreenshot', { format: 'png' });
writeFileSync('C:/Users/J1/Documents/Qoder/2026-12-13/minitok-esm/release/ui-pressed.png', Buffer.from(pressShot.data, 'base64'));

await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: btnInfo.x, y: btnInfo.y, button: 'left', clickCount: 1 });
await sleep(400);
report.button.afterRelease = await evalJs(styleProbe);

// ---------- 3. Activity-btn press scale (if present) ----------
const actInfo = await evalJs(`(() => {
  const b = document.querySelector('.activity-btn');
  if (!b) return null;
  const r = b.getBoundingClientRect();
  b.setAttribute('data-micro', 'act');
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, cls: b.className };
})()`);
if (actInfo) {
  report.activityBtn = { baseline: await evalJs(probeAct()) };
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: actInfo.x, y: actInfo.y, button: 'left', clickCount: 1 });
  await sleep(150);
  report.activityBtn.pressed = await evalJs(probeAct());
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: actInfo.x, y: actInfo.y, button: 'left', clickCount: 1 });
  await sleep(300);
  report.activityBtn.afterRelease = await evalJs(probeAct());
}
function probeAct() {
  return `(() => {
    const b = document.querySelector('[data-micro="act"]');
    const cs = getComputedStyle(b);
    return { transform: cs.transform, boxShadow: cs.boxShadow.slice(0, 100), backgroundColor: cs.backgroundColor, active: b.matches(':active') };
  })()`;
}

// ---------- 4. Spring animation: open Dialog, sample motion ----------
const dialogBtn = await evalJs(`(() => {
  const b = [...document.querySelectorAll('button')].find(x => x.textContent.trim() === 'Open Dialog');
  if (!b) return null;
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
})()`);
if (dialogBtn) {
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: dialogBtn.x, y: dialogBtn.y });
  await sleep(100);
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: dialogBtn.x, y: dialogBtn.y, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: dialogBtn.x, y: dialogBtn.y, button: 'left', clickCount: 1 });

  const samples = [];
  const t0 = Date.now();
  while (Date.now() - t0 < 900) {
    const s = await evalJs(`(() => {
      const d = document.querySelector('[role="dialog"], .dialog-content, [data-state]');
      if (!d) return null;
      const cs = getComputedStyle(d);
      const anims = document.getAnimations().map(a => {
        const t = a.effect && a.effect.getTiming ? a.effect.getTiming() : {};
        return { dur: t.duration, ease: t.easing, delay: t.delay, playState: a.playState };
      }).slice(0, 6);
      return { opacity: cs.opacity, transform: cs.transform, anims };
    })()`);
    if (s) samples.push({ t: Date.now() - t0, ...s });
    await sleep(40);
  }
  report.spring = { sampleCount: samples.length, first: samples[0], mid: samples[Math.floor(samples.length / 2)], last: samples[samples.length - 1], animsSeen: samples[0]?.anims || [] };

  // dialog mid-animation screenshot
  const midShot = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync('C:/Users/J1/Documents/Qoder/2026-12-13/minitok-esm/release/ui-dialog.png', Buffer.from(midShot.data, 'base64'));

  // close dialog (Esc)
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
}

console.log(JSON.stringify(report, null, 2));
ws.close();
process.exit(0);
