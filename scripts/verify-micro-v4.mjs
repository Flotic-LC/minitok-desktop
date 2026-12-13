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
const mouse = async (type, x, y, extra = {}) =>
  send('Input.dispatchMouseEvent', { type, x, y, ...extra });

await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
await send('Page.enable');

const report = {};

// ---------- 1. Fixed stylesheet walk (check STYLE_RULE before nesting) ----------
report.rules = await evalJs(`(() => {
  const hits = { activeScale: [], hoverShadow: [], springUsage: [], keyframes: [] };
  const walk = (rules) => {
    for (const r of rules) {
      if (r.type === CSSRule.KEYFRAMES_RULE) {
        if (/msg-in|modal-enter|panel-pop|about-in|onboarding|companion/i.test(r.name)) hits.keyframes.push(r.name);
        continue;
      }
      if (r.type === CSSRule.STYLE_RULE) {
        const sel = r.selectorText || '';
        const css = r.style ? r.style.cssText : '';
        if (/:active/.test(sel) && /scale\\(/.test(css)) hits.activeScale.push((sel + ' {' + css + '}').slice(0, 160));
        if (/:hover/.test(sel) && /box-shadow/.test(css)) hits.hoverShadow.push((sel + ' {' + css + '}').slice(0, 160));
        if (/ease-spring/.test(css)) hits.springUsage.push((sel + ' {' + css + '}').slice(0, 160));
        continue;
      }
      if (r.cssRules && r.cssRules.length) walk(r.cssRules);
    }
  };
  for (const s of document.styleSheets) {
    try { walk(s.cssRules); } catch {}
  }
  return JSON.parse(JSON.stringify(hits));
})()`);

// ---------- 2. Card hover elevation ----------
report.cardHover = await evalJs(`(() => {
  const card = document.querySelector('main .card, main [class*="rounded"]') || document.querySelector('main > div > div');
  if (!card) return { error: 'no card' };
  card.setAttribute('data-micro', 'card');
  const r = card.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, shadowBefore: getComputedStyle(card).boxShadow.slice(0, 140), transformBefore: getComputedStyle(card).transform };
})()`);
if (report.cardHover.x) {
  await mouse('mouseMoved', report.cardHover.x, report.cardHover.y);
  await sleep(400);
  report.cardHover.shadowAfter = await evalJs(`(() => {
    const c = document.querySelector('[data-micro="card"]');
    const cs = getComputedStyle(c);
    return { shadow: cs.boxShadow.slice(0, 140), transform: cs.transform, hover: c.matches(':hover') };
  })()`);
}

// ---------- 3. Spring animation: Open Dialog ----------
const dlgBtn = await evalJs(`(() => {
  const b = [...document.querySelectorAll('button')].find(x => x.textContent.trim() === 'Open Dialog');
  if (!b) return null;
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
})()`);
if (dlgBtn) {
  await mouse('mouseMoved', dlgBtn.x, dlgBtn.y);
  await sleep(100);
  await mouse('mousePressed', dlgBtn.x, dlgBtn.y, { button: 'left', clickCount: 1 });
  await mouse('mouseReleased', dlgBtn.x, dlgBtn.y, { button: 'left', clickCount: 1 });

  const samples = [];
  const t0 = Date.now();
  while (Date.now() - t0 < 700) {
    const s = await evalJs(`(() => {
      const anims = document.getAnimations().map(a => {
        const t = a.effect && a.effect.getTiming ? a.effect.getTiming() : {};
        const target = a.effect && a.effect.target ? a.effect.target : null;
        return {
          cls: target ? String(target.className).slice(0, 60) : '',
          dur: t.duration, ease: t.easing,
          kf: (() => { try { const k = a.effect.getKeyframes(); return k.map(x => x.transform || x.opacity || '').slice(0, 3); } catch { return []; } })()
        };
      });
      const overlay = document.querySelector('[role="dialog"]');
      const cs = overlay ? getComputedStyle(overlay.parentElement || overlay) : null;
      return { anims: anims.slice(0, 8), overlayAnim: cs ? cs.animation.slice(0, 160) : null, overlayOpacity: cs ? cs.opacity : null };
    })()`);
    samples.push({ t: Date.now() - t0, ...s });
    await sleep(50);
  }
  const withAnim = samples.find((s) => s.anims && s.anims.length > 0) || samples[0];
  report.spring = {
    sampleCount: samples.length,
    firstWithAnims: withAnim,
    last: samples[samples.length - 1],
    easingsSeen: [...new Set(samples.flatMap((s) => (s.anims || []).map((a) => a.ease)))],
    durationsSeen: [...new Set(samples.flatMap((s) => (s.anims || []).map((a) => a.dur)))]
  };

  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await sleep(300);
}

// ---------- 4. Press scale re-confirm ----------
const btn = await evalJs(`(() => {
  const b = [...document.querySelectorAll('button')].find(x => x.textContent.trim() === 'Primary');
  if (!b) return null;
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
})()`);
if (btn) {
  await mouse('mouseMoved', btn.x, btn.y);
  await sleep(150);
  await mouse('mousePressed', btn.x, btn.y, { button: 'left', clickCount: 1 });
  await sleep(200);
  report.press = await evalJs(`(() => {
    const b = [...document.querySelectorAll('button')].find(x => x.textContent.trim() === 'Primary');
    const cs = getComputedStyle(b);
    return { isActive: b.matches(':active'), transform: cs.transform, transition: cs.transition.slice(0, 140) };
  })()`);
  await mouse('mouseReleased', btn.x, btn.y, { button: 'left', clickCount: 1 });
  await sleep(300);
  report.afterRelease = await evalJs(`(() => {
    const b = [...document.querySelectorAll('button')].find(x => x.textContent.trim() === 'Primary');
    return { isActive: b.matches(':active'), transform: getComputedStyle(b).transform };
  })()`);
}

console.log(JSON.stringify(report, null, 2));
ws.close();
process.exit(0);
