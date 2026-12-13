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

const report = {};

// ---------- 1. Recursive stylesheet rule scan (including @media) ----------
report.rules = await evalJs(`(() => {
  const hits = { activeScale: [], hoverShadow: [], hoverBorder: [], hoverOpacity: [], keyframes: [], springEase: [], springVarUsage: [] };
  const walk = (rules) => {
    for (const r of rules) {
      if (r.type === CSSRule.MEDIA_RULE || r.type === CSSRule.SUPPORTS_RULE) {
        if (r.cssRules) walk(r.cssRules);
        continue;
      }
      if (r.type === CSSRule.KEYFRAMES_RULE || r.type === CSSRule.WEBKIT_KEYFRAMES_RULE) {
        if (/msg-in|spring|island|dialog|fade|panel-pop|modal-enter|about-in|onboarding-in|companion-in/i.test(r.name)) hits.keyframes.push(r.name);
        continue;
      }
      if (r.type === CSSRule.STYLE_RULE) {
        const sel = r.selectorText || '';
        const css = r.style.cssText;
        if (/:active/.test(sel) && /scale\\(/.test(css)) hits.activeScale.push(sel + ' {' + css + '}');
        if (/:hover/.test(sel) && /box-shadow|shadow/.test(css)) hits.hoverShadow.push(sel + ' {' + css + '}');
        if (/:hover/.test(sel) && /border/.test(css)) hits.hoverBorder.push(sel + ' {' + css + '}');
        if (/:hover/.test(sel) && /opacity/.test(css)) hits.hoverOpacity.push(sel + ' {' + css + '}');
        if (/cubic-bezier\\(\\.34|cubic-bezier\\(0\\.34|1\\.56/.test(css)) hits.springEase.push(sel + ' {' + css + '}');
        if (/var\\(--ease-spring\\)/.test(css)) hits.springVarUsage.push(sel + ' {' + css.slice(0, 120) + '}');
      }
    }
  };
  for (const sheet of document.styleSheets) {
    let rules; try { rules = sheet.cssRules; } catch { continue; }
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
  return { transform: cs.transform, boxShadow: cs.boxShadow.slice(0, 120), backgroundColor: cs.backgroundColor, borderColor: cs.borderColor, opacity: cs.opacity, transition: cs.transition.slice(0, 160), isActive: b.matches(':active') };
})()`;

report.button = { target: btnInfo };
report.button.baseline = await evalJs(styleProbe);

// hover
await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: btnInfo.x, y: btnInfo.y });
await sleep(350);
report.button.hover = await evalJs(styleProbe);

// press (hold)
await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: btnInfo.x, y: btnInfo.y, button: 'left', clickCount: 1 });
await sleep(180);
report.button.pressed = await evalJs(styleProbe);

await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: btnInfo.x, y: btnInfo.y, button: 'left', clickCount: 1 });
await sleep(400);
report.button.afterRelease = await evalJs(styleProbe);

// ---------- 3. Spring animation: open About dialog (uses spring var) ----------
const aboutBtn = await evalJs(`(() => {
  const b = [...document.querySelectorAll('button')].find(x => x.textContent.trim() === 'About' || x.textContent.includes('About'));
  if (!b) return null;
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
})()`);

if (aboutBtn) {
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: aboutBtn.x, y: aboutBtn.y });
  await sleep(100);
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: aboutBtn.x, y: aboutBtn.y, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: aboutBtn.x, y: aboutBtn.y, button: 'left', clickCount: 1 });

  const samples = [];
  const t0 = Date.now();
  while (Date.now() - t0 < 900) {
    const s = await evalJs(`(() => {
      const d = document.querySelector('[role="dialog"], .dialog-content, .about-dialog, [data-state]');
      if (!d) return null;
      const cs = getComputedStyle(d);
      const anims = document.getAnimations().map(a => {
        const t = a.effect && a.effect.getTiming ? a.effect.getTiming() : {};
        return { dur: t.duration, ease: t.easing, delay: t.delay, playState: a.playState };
      }).slice(0, 6);
      return { opacity: cs.opacity, transform: cs.transform, animation: cs.animation.slice(0, 200), anims };
    })()`);
    if (s) samples.push({ t: Date.now() - t0, ...s });
    await sleep(40);
  }
  report.spring = { sampleCount: samples.length, first: samples[0], mid: samples[Math.floor(samples.length / 2)], last: samples[samples.length - 1], animsSeen: samples[0]?.anims || [] };

  // close dialog (Esc)
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
} else {
  report.spring = { error: 'About button not found' };
}

// ---------- 4. Check if Workbench is mounted ----------
report.workbenchMounted = await evalJs(`(() => {
  const actBtn = document.querySelector('.activity-btn');
  const settingsSec = document.querySelector('.settings-section');
  return { activityBtn: !!actBtn, settingsSection: !!settingsSec };
})()`);

console.log(JSON.stringify(report, null, 2));
ws.close();
process.exit(0);
