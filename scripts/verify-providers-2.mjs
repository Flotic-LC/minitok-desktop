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
await evalJs(`(() => {
  const ov = document.querySelector('.onboarding-overlay');
  if (!ov) return;
  const skip = document.querySelector('.onboarding-skip');
  if (skip) { skip.click(); return; }
  const b = [...document.querySelectorAll('button')].find(x => /start|done|finish|got it|continue|시작|완료|확인|건너뛰/i.test(x.textContent));
  if (b) b.click();
})()`);
await sleep(500);

// ---------- 1. Open Settings ----------
await evalJs(`document.querySelector('.activity-btn[title^="Settings"]')?.click()`);
await sleep(800);

// ---------- 2. Snapshot pre-state ----------
report.before = await evalJs(`(() => {
  const items = [...document.querySelectorAll('.settings-provider-item')];
  return {
    providerCount: items.length,
    providers: items.map(it => ({
      label: it.querySelector('.settings-provider-label')?.childNodes[0]?.textContent?.trim(),
      isActive: it.classList.contains('active'),
    })),
  };
})()`);

// ---------- 3. Click "Add provider" to open form ----------
const addBtnRect = await evalJs(`(() => {
  const btn = document.querySelector('.settings-provider-add');
  if (!btn) return null;
  const r = btn.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
})()`);
report.addBtnFound = !!addBtnRect;
if (addBtnRect) {
  await mouse('mouseMoved', addBtnRect.x, addBtnRect.y);
  await sleep(100);
  await mouse('mousePressed', addBtnRect.x, addBtnRect.y, { button: 'left', clickCount: 1 });
  await mouse('mouseReleased', addBtnRect.x, addBtnRect.y, { button: 'left', clickCount: 1 });
  await sleep(400);
}

// Snapshot provider ids before add so we can identify the NEW id afterwards
const preIds = await evalJs(`window.minitok.settings.get().then(s => Object.keys(s.inference.providers))`);

// ---------- 4. Fill in the new provider form (the form with an "Add provider" submit) ----------
report.formFilled = await evalJs(`(() => {
  const form = [...document.querySelectorAll('.settings-provider-form')].find(f =>
    [...f.querySelectorAll('button')].some(b => /Add provider/i.test(b.textContent))
  );
  if (!form) return { error: 'no add form' };
  const inputs = form.querySelectorAll('input');
  // inputs order: Label, Base URL, Default model, API Key (password)
  const setNativeValue = (el, val) => {
    const proto = el.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
    setter.call(el, val);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  };
  const labelInput = inputs[0];
  const baseUrlInput = inputs[1];
  const modelInput = inputs[2];
  if (!labelInput || !baseUrlInput) return { error: 'missing inputs', inputCount: inputs.length };
  setNativeValue(labelInput, 'E2E Test Provider');
  setNativeValue(baseUrlInput, 'https://e2e-test.example.com/v1');
  setNativeValue(modelInput, 'e2e-model');
  return { ok: true, inputCount: inputs.length };
})()`);
await sleep(200);

// ---------- 5. Click "Add provider" button inside the add form ----------
const formAddBtnRect = await evalJs(`(() => {
  const form = [...document.querySelectorAll('.settings-provider-form')].find(f =>
    [...f.querySelectorAll('button')].some(b => /Add provider/i.test(b.textContent))
  );
  if (!form) return null;
  const btn = [...form.querySelectorAll('button')].find(b => /Add provider/i.test(b.textContent));
  if (!btn) return null;
  const r = btn.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, disabled: btn.disabled };
})()`);
report.formAddBtn = formAddBtnRect;
if (formAddBtnRect && !formAddBtnRect.disabled) {
  await mouse('mouseMoved', formAddBtnRect.x, formAddBtnRect.y);
  await sleep(100);
  await mouse('mousePressed', formAddBtnRect.x, formAddBtnRect.y, { button: 'left', clickCount: 1 });
  await mouse('mouseReleased', formAddBtnRect.x, formAddBtnRect.y, { button: 'left', clickCount: 1 });
  await sleep(800);
}

// ---------- 6. Verify provider list now has 2 items ----------
report.afterAdd = await evalJs(`(() => {
  const items = [...document.querySelectorAll('.settings-provider-item')];
  return {
    providerCount: items.length,
    providers: items.map(it => ({
      label: it.querySelector('.settings-provider-label')?.childNodes[0]?.textContent?.trim(),
      meta: it.querySelector('.settings-provider-meta')?.textContent?.trim(),
      isActive: it.classList.contains('active'),
    })),
  };
})()`);

// ---------- 7. Identify the newly added provider by id diff ----------
report.newProviderId = await evalJs(`(async () => {
  const pre = new Set(${JSON.stringify(preIds)});
  const s = await window.minitok.settings.get();
  const fresh = Object.entries(s.inference.providers).find(([id]) => !pre.has(id));
  return fresh ? { id: fresh[0], baseUrl: fresh[1].baseUrl, model: fresh[1].defaultModel } : null;
})()`);

// ---------- 8. Open the Plan role's select and pick the new provider ----------
if (report.newProviderId) {
  const planTriggerRect = await evalJs(`(() => {
    const rows = [...document.querySelectorAll('.settings-role-row')];
    const planRow = rows.find(r => r.querySelector('strong')?.textContent?.trim() === 'Plan');
    if (!planRow) return null;
    planRow.scrollIntoView({ block: 'center' });
    const trigger = planRow.querySelector('.mt-select-trigger');
    if (!trigger) return null;
    const r = trigger.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, viewportH: window.innerHeight };
  })()`);
  report.planTriggerFound = !!planTriggerRect;
  await sleep(300);
  if (planTriggerRect) {
    await mouse('mouseMoved', planTriggerRect.x, planTriggerRect.y);
    await sleep(100);
    await mouse('mousePressed', planTriggerRect.x, planTriggerRect.y, { button: 'left', clickCount: 1 });
    await mouse('mouseReleased', planTriggerRect.x, planTriggerRect.y, { button: 'left', clickCount: 1 });
    await sleep(300);

    // Verify menu opened and list options
    report.planMenu = await evalJs(`(() => {
      const rows = [...document.querySelectorAll('.settings-role-row')];
      const planRow = rows.find(r => r.querySelector('strong')?.textContent?.trim() === 'Plan');
      if (!planRow) return { error: 'no plan row' };
      const menu = planRow.querySelector('.mt-select-menu');
      if (!menu) return { error: 'menu not open' };
      const options = [...menu.querySelectorAll('.mt-select-option')].map(o => ({
        label: o.querySelector('.mt-select-option-label')?.textContent?.trim(),
        selected: o.classList.contains('selected'),
      }));
      return { optionCount: options.length, options };
    })()`);

    // Click the "E2E Test Provider" option (exact label match to avoid "Active (E2E Test Provider)")
    const testOptionRect = await evalJs(`(() => {
      const rows = [...document.querySelectorAll('.settings-role-row')];
      const planRow = rows.find(r => r.querySelector('strong')?.textContent?.trim() === 'Plan');
      if (!planRow) return null;
      const opt = [...planRow.querySelectorAll('.mt-select-option')].find(o => {
        const lbl = o.querySelector('.mt-select-option-label')?.textContent?.trim();
        return lbl === 'E2E Test Provider';
      });
      if (!opt) return null;
      const r = opt.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`);
    report.testOptionFound = !!testOptionRect;
    if (testOptionRect) {
      await mouse('mouseMoved', testOptionRect.x, testOptionRect.y);
      await sleep(100);
      await mouse('mousePressed', testOptionRect.x, testOptionRect.y, { button: 'left', clickCount: 1 });
      await mouse('mouseReleased', testOptionRect.x, testOptionRect.y, { button: 'left', clickCount: 1 });
      await sleep(500);
    }

    // Verify roleProviders.plan === newProviderId
    report.roleAssignment = await evalJs(`(async () => {
      const s = await window.minitok.settings.get();
      const entries = Object.entries(s.inference.providers);
      const testEntry = entries.find(([id, p]) => p.label === 'E2E Test Provider');
      return {
        planRole: s.inference.roleProviders?.plan,
        testProviderId: testEntry ? testEntry[0] : null,
        match: s.inference.roleProviders?.plan === (testEntry ? testEntry[0] : null),
        planDiffersFromActive: s.inference.roleProviders?.plan !== s.inference.activeProviderId,
      };
    })()`);
  }
}

// ---------- 9. Cleanup: delete the test provider ----------
report.cleanup = await evalJs(`(async () => {
  const s = await window.minitok.settings.get();
  const entries = Object.entries(s.inference.providers);
  const testEntry = entries.find(([id, p]) => p.label === 'E2E Test Provider');
  if (!testEntry) return { skipped: true, reason: 'no test provider to clean' };
  const testId = testEntry[0];
  const { [testId]: _removed, ...rest } = s.inference.providers;
  const roleProviders = { ...(s.inference.roleProviders ?? { plan: '', review: '', work: '', intel: '' }) };
  for (const role of Object.keys(roleProviders)) {
    if (roleProviders[role] === testId) roleProviders[role] = '';
  }
  const saved = await window.minitok.settings.set({
    inference: { ...s.inference, providers: rest, roleProviders },
  });
  return {
    removed: testId,
    remainingCount: Object.keys(saved.inference.providers).length,
    planRoleAfter: saved.inference.roleProviders?.plan,
  };
})()`);

// ---------- 10. Final state ----------
report.final = await evalJs(`(() => {
  const items = [...document.querySelectorAll('.settings-provider-item')];
  return { providerCount: items.length };
})()`);

console.log(JSON.stringify(report, null, 2));
ws.close();
process.exit(0);
