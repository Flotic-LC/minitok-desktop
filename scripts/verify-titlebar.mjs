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

await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
await send('Page.enable');

const report = {};

// ---------- 0. Dismiss onboarding if present ----------
report.onboarding = await evalJs(`(() => {
  const ov = document.querySelector('.onboarding-overlay');
  if (!ov) return { present: false };
  const skip = document.querySelector('.onboarding-skip');
  if (skip) { skip.click(); return { present: true, dismissed: 'skip' }; }
  const b = [...document.querySelectorAll('button')].find(x => /start|done|finish|got it|continue|시작|완료|확인|건너뛰/i.test(x.textContent));
  if (b) { b.click(); return { present: true, dismissed: 'text' }; }
  return { present: true, dismissed: 'none' };
})()`);
await sleep(700);

// ---------- 1. Titlebar strip geometry ----------
report.strip = await evalJs(`(() => {
  const el = document.querySelector('.window-controls');
  if (!el) return { error: 'no .window-controls' };
  const r = el.getBoundingClientRect();
  const cs = getComputedStyle(el);
  return {
    rect: { x: r.x, y: r.y, w: r.width, h: r.height },
    position: cs.position,
    zIndex: cs.zIndex,
    appRegion: cs.webkitAppRegion,
    background: cs.background.slice(0, 80),
    backdropFilter: cs.backdropFilter,
    borderBottom: cs.borderBottom,
  };
})()`);

// ---------- 2. Button presence & rest state ----------
report.buttons = await evalJs(`(() => {
  const btns = [...document.querySelectorAll('.wc-btn')];
  return btns.map(b => {
    const r = b.getBoundingClientRect();
    const cs = getComputedStyle(b);
    const svg = b.querySelector('svg');
    const svgCs = svg ? getComputedStyle(svg) : null;
    return {
      ariaLabel: b.getAttribute('aria-label'),
      classes: b.className,
      rect: { x: r.x, y: r.y, w: r.width, h: r.height },
      appRegion: cs.webkitAppRegion,
      color: cs.color,
      background: cs.background,
      borderRadius: cs.borderRadius,
      svgOpacity: svgCs ? svgCs.opacity : null,
      svgColor: svgCs ? svgCs.color : null,
    };
  });
})()`);

// ---------- 3. Hover state on middle (maximize) button ----------
const maxBtn = await evalJs(`(() => {
  const b = [...document.querySelectorAll('.wc-btn')].find(x => (x.getAttribute('aria-label') || '').includes('Maximize'));
  if (!b) return null;
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
})()`);
if (maxBtn) {
  const probe = `(() => {
    const b = [...document.querySelectorAll('.wc-btn')].find(x => (x.getAttribute('aria-label') || '').includes('Maximize'));
    const cs = getComputedStyle(b);
    return { bg: cs.background, color: cs.color };
  })()`;
  report.hoverMax = {};
  report.hoverMax.baseline = await evalJs(probe);
  await mouse('mouseMoved', maxBtn.x, maxBtn.y);
  await sleep(250);
  report.hoverMax.hover = await evalJs(probe);
  await mouse('mouseMoved', 5, 5);
  await sleep(250);
  report.hoverMax.afterLeave = await evalJs(probe);
}

// ---------- 4. Close button hover (should turn red) ----------
const closeBtn = await evalJs(`(() => {
  const b = document.querySelector('.wc-btn.wc-close');
  if (!b) return null;
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
})()`);
if (closeBtn) {
  const probe = `(() => {
    const b = document.querySelector('.wc-btn.wc-close');
    const cs = getComputedStyle(b);
    const svg = b.querySelector('svg');
    const svgCs = svg ? getComputedStyle(svg) : null;
    return { bg: cs.background, color: cs.color, svgColor: svgCs ? svgCs.color : null };
  })()`;
  report.hoverClose = {};
  report.hoverClose.baseline = await evalJs(probe);
  await mouse('mouseMoved', closeBtn.x, closeBtn.y);
  await sleep(250);
  report.hoverClose.hover = await evalJs(probe);
  await mouse('mouseMoved', 5, 5);
  await sleep(250);
  report.hoverClose.afterLeave = await evalJs(probe);
}

// ---------- 5. Update banner & dynamic island top offsets ----------
report.offsets = await evalJs(`(() => {
  const ub = document.querySelector('.update-banner');
  const di = document.querySelector('.dynamic-island');
  const ubR = ub ? ub.getBoundingClientRect() : null;
  const diR = di ? di.getBoundingClientRect() : null;
  return {
    updateBanner: ubR ? { top: ubR.top, present: true } : { present: false },
    dynamicIsland: diR ? { top: diR.top, present: true } : { present: false },
  };
})()`);

// ---------- 6. Drag region test: click in middle of titlebar (not on button) ----------
report.dragRegion = await evalJs(`(() => {
  const el = document.querySelector('.window-controls');
  if (!el) return { error: 'no .window-controls' };
  const r = el.getBoundingClientRect();
  // midpoint of strip, well left of buttons
  return { clickX: r.x + 80, clickY: r.y + r.height / 2, stripWidth: r.width };
})()`);

// ---------- 7. Workbench clears the 36px strip ----------
report.workbench = await evalJs(`(() => {
  const wb = document.querySelector('.workbench');
  if (!wb) return { error: 'no .workbench' };
  const cs = getComputedStyle(wb);
  const r = wb.getBoundingClientRect();
  return { paddingTop: cs.paddingTop, rectTop: r.top, height: r.height };
})()`);

// ---------- 8. Maximize toggle round-trip (safe: reverts) ----------
report.maximize = {};
report.maximize.before = await evalJs(`window.minitok.windowCtl.isMaximized()`);
const maxCenter = await evalJs(`(() => {
  const b = [...document.querySelectorAll('.wc-btn')].find(x => /Maximize|Restore/.test(x.getAttribute('aria-label') || ''));
  if (!b) return null;
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
})()`);
if (maxCenter) {
  await mouse('mouseMoved', maxCenter.x, maxCenter.y);
  await sleep(150);
  await mouse('mousePressed', maxCenter.x, maxCenter.y, { button: 'left', clickCount: 1 });
  await mouse('mouseReleased', maxCenter.x, maxCenter.y, { button: 'left', clickCount: 1 });
  await sleep(700);
  report.maximize.afterClick = await evalJs(`window.minitok.windowCtl.isMaximized()`);
  report.maximize.stripAfterMax = await evalJs(`(() => {
    const r = document.querySelector('.window-controls').getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height };
  })()`);
  const restoreCenter = await evalJs(`(() => {
    const b = [...document.querySelectorAll('.wc-btn')].find(x => /Restore/.test(x.getAttribute('aria-label') || ''));
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`);
  if (restoreCenter) {
    await mouse('mouseMoved', restoreCenter.x, restoreCenter.y);
    await sleep(150);
    await mouse('mousePressed', restoreCenter.x, restoreCenter.y, { button: 'left', clickCount: 1 });
    await mouse('mouseReleased', restoreCenter.x, restoreCenter.y, { button: 'left', clickCount: 1 });
    await sleep(700);
  }
  report.maximize.afterRestore = await evalJs(`window.minitok.windowCtl.isMaximized()`);
  report.maximize.labelRestored = await evalJs(`(document.querySelector('.wc-btn[aria-label="Maximize"]') ? 'Maximize' : document.querySelector('.wc-btn[aria-label="Restore"]') ? 'Restore' : 'missing')`);
} else {
  report.maximize.error = 'no maximize button';
}

console.log(JSON.stringify(report, null, 2));
ws.close();
process.exit(0);
