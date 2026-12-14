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

// ---------- 1. Open Settings panel ----------
report.openSettings = await evalJs(`(() => {
  const btn = document.querySelector('.activity-btn[title^="Settings"]');
  if (!btn) return { error: 'no settings button found' };
  btn.click();
  return { clicked: true };
})()`);
await sleep(800);

// ---------- 2. Verify AI Providers section exists ----------
report.providersSection = await evalJs(`(() => {
  const headings = [...document.querySelectorAll('.settings-heading')];
  const aiHead = headings.find(h => /AI Provider/i.test(h.textContent));
  if (!aiHead) return { error: 'no AI Providers heading', allHeadings: headings.map(h => h.textContent) };
  const section = aiHead.closest('.settings-section');
  const list = section?.querySelector('.settings-provider-list');
  const addBtn = section?.querySelector('.settings-provider-add');
  const items = section?.querySelectorAll('.settings-provider-item') ?? [];
  return {
    headingText: aiHead.textContent,
    hasList: !!list,
    hasAddButton: !!addBtn,
    addButtonText: addBtn?.textContent?.trim(),
    providerCount: items.length,
    providers: [...items].map(it => ({
      label: it.querySelector('.settings-provider-label')?.textContent?.trim(),
      meta: it.querySelector('.settings-provider-meta')?.textContent?.trim(),
      isActive: it.classList.contains('active'),
      isEditing: it.classList.contains('editing'),
    })),
  };
})()`);

// ---------- 3. Verify Evolution Roles section exists ----------
report.rolesSection = await evalJs(`(() => {
  const headings = [...document.querySelectorAll('.settings-heading')];
  const roleHead = headings.find(h => /Evolution Role/i.test(h.textContent));
  if (!roleHead) return { error: 'no Evolution Roles heading', allHeadings: headings.map(h => h.textContent) };
  const section = roleHead.closest('.settings-section');
  const grid = section?.querySelector('.settings-role-grid');
  const rows = section?.querySelectorAll('.settings-role-row') ?? [];
  return {
    headingText: roleHead.textContent,
    hasGrid: !!grid,
    rowCount: rows.length,
    roles: [...rows].map(r => {
      const label = r.querySelector('.settings-role-label');
      const select = r.querySelector('.search-scope, select');
      return {
        label: label?.querySelector('strong')?.textContent?.trim(),
        hint: label?.querySelector('.settings-hint')?.textContent?.trim(),
        hasSelect: !!select,
      };
    }),
  };
})()`);

// ---------- 4. Click "Add provider" and verify form appears ----------
report.addForm = await evalJs(`(() => {
  const addBtn = document.querySelector('.settings-provider-add');
  if (!addBtn) return { error: 'no add button' };
  addBtn.click();
  return { clicked: true };
})()`);
await sleep(400);
report.addFormState = await evalJs(`(() => {
  const form = document.querySelector('.settings-provider-form');
  if (!form) return { error: 'no form after click' };
  const inputs = form.querySelectorAll('input');
  const selects = form.querySelectorAll('select, .search-scope');
  const labels = [...form.querySelectorAll('.settings-label')].map(l => l.textContent?.trim());
  return {
    formPresent: true,
    inputCount: inputs.length,
    selectCount: selects.length,
    labels,
  };
})()`);

// ---------- 5. Read current settings via IPC to verify roleProviders shape ----------
report.settingsShape = await evalJs(`(async () => {
  const s = await window.minitok.settings.get();
  return {
    hasInference: !!s.inference,
    providerCount: Object.keys(s.inference?.providers ?? {}).length,
    activeProviderId: s.inference?.activeProviderId,
    roleProviders: s.inference?.roleProviders ?? null,
    roleProvidersKeys: s.inference?.roleProviders ? Object.keys(s.inference.roleProviders) : null,
  };
})()`);

// ---------- 6. Test role assignment via IPC ----------
report.roleAssignment = await evalJs(`(async () => {
  const s = await window.minitok.settings.get();
  const providerIds = Object.keys(s.inference.providers);
  if (providerIds.length === 0) return { error: 'no providers to assign' };
  const testId = providerIds[0];
  const saved = await window.minitok.settings.set({
    inference: {
      ...s.inference,
      roleProviders: { plan: testId, review: '', work: testId, intel: '' },
    },
  });
  const reloaded = await window.minitok.settings.get();
  return {
    assignedProviderId: testId,
    savedPlan: saved.inference.roleProviders?.plan,
    savedWork: saved.inference.roleProviders?.work,
    reloadedPlan: reloaded.inference.roleProviders?.plan,
    reloadedWork: reloaded.inference.roleProviders?.work,
    match: saved.inference.roleProviders?.plan === testId && reloaded.inference.roleProviders?.plan === testId,
  };
})()`);

// ---------- 7. Verify getProviderForRole routing (main process) ----------
report.providerRouting = await evalJs(`(async () => {
  const s = await window.minitok.settings.get();
  const providerIds = Object.keys(s.inference.providers);
  if (providerIds.length < 2) return { skipped: true, reason: 'need >= 2 providers to test routing' };
  const idA = providerIds[0];
  const idB = providerIds[1];
  const saved = await window.minitok.settings.set({
    inference: {
      ...s.inference,
      activeProviderId: idA,
      roleProviders: { plan: idB, review: '', work: idA, intel: '' },
    },
  });
  return {
    activeId: saved.inference.activeProviderId,
    planRoleId: saved.inference.roleProviders?.plan,
    workRoleId: saved.inference.roleProviders?.work,
    planDiffersFromActive: saved.inference.roleProviders?.plan !== saved.inference.activeProviderId,
  };
})()`);

console.log(JSON.stringify(report, null, 2));
ws.close();
process.exit(0);
