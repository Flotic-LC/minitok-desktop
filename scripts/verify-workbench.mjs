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
const mouse = (type, x, y, extra = {}) =>
  send('Input.dispatchMouseEvent', { type, x, y, ...extra });
const centerOf = (selector) => evalJs(`(() => {
  const el = document.querySelector(${JSON.stringify(selector)});
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height };
})()`);

await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
await send('Page.enable');

const report = {};

// ---------- 0. Workbench mounted? ----------
report.mounted = await evalJs(`(() => ({
  workbench: !!document.querySelector('.workbench'),
  activityBar: !!document.querySelector('.workbench-activity-bar'),
  activityBtns: document.querySelectorAll('.activity-btn').length,
  splash: !!document.getElementById('mt-splash'),
  onboarding: !!document.querySelector('.onboarding-overlay'),
  cssActivity: (() => {
    for (const s of document.styleSheets) {
      try {
        for (const r of s.cssRules) {
          if (r.selectorText && r.selectorText.includes('.activity-btn:active') && /scale\\(\\.92\\)|scale\\(0\\.92\\)/.test(r.style.cssText)) return true;
        }
      } catch {}
    }
    return false;
  })()
}))()`);

// dismiss onboarding overlay (blocks pointer events until done)
if (report.mounted.onboarding) {
  const dismissed = await evalJs(`(() => {
    const skip = document.querySelector('.onboarding-skip');
    if (skip) { skip.click(); return 'skip'; }
    const b = [...document.querySelectorAll('button')].find(x => /start|done|finish|got it|continue|시작|완료|확인|건너뛰/i.test(x.textContent));
    if (b) { b.click(); return 'text'; }
    return 'none';
  })()`);
  await sleep(600);
  report.onboardingDismissMethod = dismissed;
  report.onboardingDismissed = await evalJs(`!document.querySelector('.onboarding-overlay')`);
}

// ---------- 1. Activity button press scale (expect matrix(0.92)) ----------
const actBtn = await evalJs(`(() => {
  const b = document.querySelector('.activity-btn');
  if (!b) return null;
  const r = b.getBoundingClientRect();
  b.setAttribute('data-wb', 'act');
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, title: b.getAttribute('title') };
})()`);
if (actBtn) {
  const probe = `(() => {
    const b = document.querySelector('[data-wb="act"]');
    const cs = getComputedStyle(b);
    return { isActive: b.matches(':active'), transform: cs.transform, transition: cs.transition.slice(0, 160), bg: cs.backgroundColor };
  })()`;
  report.activityBtn = { target: actBtn };
  report.activityBtn.baseline = await evalJs(probe);
  await mouse('mouseMoved', actBtn.x, actBtn.y);
  await sleep(250);
  report.activityBtn.hover = await evalJs(probe);
  await mouse('mousePressed', actBtn.x, actBtn.y, { button: 'left', clickCount: 1 });
  await sleep(200);
  report.activityBtn.pressed = await evalJs(probe);
  await mouse('mouseReleased', actBtn.x, actBtn.y, { button: 'left', clickCount: 1 });
  await sleep(350);
  report.activityBtn.afterRelease = await evalJs(probe);
}

// ---------- 2. Open Settings view via activity button ----------
const settingsBtn = await evalJs(`(() => {
  const b = [...document.querySelectorAll('.activity-btn')].find(x => (x.getAttribute('title') || '').includes('Settings'));
  if (!b) return null;
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
})()`);
if (settingsBtn) {
  await mouse('mouseMoved', settingsBtn.x, settingsBtn.y);
  await sleep(150);
  await mouse('mousePressed', settingsBtn.x, settingsBtn.y, { button: 'left', clickCount: 1 });
  await mouse('mouseReleased', settingsBtn.x, settingsBtn.y, { button: 'left', clickCount: 1 });
  await sleep(700);
}
report.settingsView = await evalJs(`(() => {
  const sec = document.querySelector('.settings-section');
  const activeBtn = document.querySelector('.activity-btn.active');
  return { activeTitle: activeBtn ? activeBtn.getAttribute('title') : null, section: !!sec };
})()`);

// ---------- 3. settings-section hover elevation ----------
const secInfo = await centerOf('.settings-section');
if (secInfo) {
  const probe = `(() => {
    const s = document.querySelector('.settings-section');
    const cs = getComputedStyle(s);
    return { hover: s.matches(':hover'), borderColor: cs.borderColor.slice(0, 60), boxShadow: cs.boxShadow.slice(0, 140), transform: cs.transform, transition: cs.transition.slice(0, 160) };
  })()`;
  report.sectionHover = {};
  report.sectionHover.baseline = await evalJs(probe);
  await mouse('mouseMoved', secInfo.x, secInfo.y);
  await sleep(400);
  report.sectionHover.hover = await evalJs(probe);
  await mouse('mouseMoved', 5, 5);
  await sleep(400);
  report.sectionHover.afterLeave = await evalJs(probe);
} else {
  report.sectionHover = { error: 'no .settings-section' };
}

// ---------- 4. Spring animation on view switch ----------
async function switchAndSample(titlePrefix) {
  const b = await evalJs(`(() => {
    const el = [...document.querySelectorAll('.activity-btn')].find(x => (x.getAttribute('title') || '').startsWith(${JSON.stringify(titlePrefix)}));
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`);
  if (!b) return { error: 'no button: ' + titlePrefix };
  await mouse('mouseMoved', b.x, b.y);
  await sleep(100);
  await mouse('mousePressed', b.x, b.y, { button: 'left', clickCount: 1 });
  await mouse('mouseReleased', b.x, b.y, { button: 'left', clickCount: 1 });
  const samples = [];
  const t0 = Date.now();
  while (Date.now() - t0 < 500) {
    const s = await evalJs(`(() => {
      const anims = document.getAnimations().map(a => {
        const t = a.effect && a.effect.getTiming ? a.effect.getTiming() : {};
        const target = a.effect && a.effect.target ? a.effect.target : null;
        return {
          cls: target ? String(target.className).slice(0, 50) : '',
          dur: t.duration, ease: t.easing, play: a.playState
        };
      }).filter(a => a.play === 'running');
      return { count: anims.length, sample: anims.slice(0, 6) };
    })()`);
    samples.push({ t: Date.now() - t0, ...s });
    await sleep(40);
  }
  const easings = [...new Set(samples.flatMap((s) => s.sample.map((a) => a.ease)))];
  const anyRunning = samples.some((s) => s.count > 0);
  return {
    anyRunning,
    easings,
    firstRunning: samples.find((s) => s.count > 0) || null,
    peakCount: Math.max(...samples.map((s) => s.count)),
    viewNow: await evalJs(`(document.querySelector('.activity-btn.active')||{}).title || null`)
  };
}
report.viewSwitch = {
  toEditor: await switchAndSample('Explorer'),
  toTerminal: await switchAndSample('Terminal'),
};

// ---------- 5. Keyframes present ----------
report.keyframes = await evalJs(`(() => {
  const names = [];
  const walk = (rules) => {
    for (const r of rules) {
      if (r.type === CSSRule.KEYFRAMES_RULE || r.type === CSSRule.WEBKIT_KEYFRAMES_RULE) {
        names.push(r.name);
        continue;
      }
      if (r.type === CSSRule.STYLE_RULE) continue;
      if (r.cssRules && r.cssRules.length) walk(r.cssRules);
    }
  };
  for (const s of document.styleSheets) { try { walk(s.cssRules); } catch {} }
  return [...new Set(names.filter(n => /msg-in|modal-enter|panel-pop|about-in|onboarding|companion|view/i.test(n)))];
})()`);

console.log(JSON.stringify(report, null, 2));
ws.close();
process.exit(0);
