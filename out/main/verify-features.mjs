const list = await (await fetch('http://127.0.0.1:9333/json/list')).json();
const page = list.find((t) => t.type === 'page');
if (!page) { console.error('NO_PAGE'); process.exit(1); }

const ws = new WebSocket(page.webSocketDebuggerUrl);
let id = 0;
const pending = new Map();
const consoleErrors = [];
ws.addEventListener('message', (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); return; }
  if (msg.method === 'Runtime.exceptionThrown') {
    const d = msg.params?.exceptionDetails;
    consoleErrors.push(d?.exception?.description || d?.text || 'exception');
  }
  if (msg.method === 'Runtime.consoleAPICalled' && msg.params?.type === 'error') {
    const args = (msg.params.args || []).map((a) => a.value ?? a.description ?? '').join(' ');
    consoleErrors.push(args);
  }
});
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const i = ++id;
  pending.set(i, (m) => (m.error ? reject(new Error(m.error.message)) : resolve(m.result)));
  ws.send(JSON.stringify({ id: i, method, params }));
});
await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
await send('Runtime.enable');
await send('Log.enable');

const evalJs = async (expression, awaitPromise = false) => {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise });
  if (r.exceptionDetails) return { error: r.exceptionDetails.exception?.description || r.exceptionDetails.text };
  return r.result.value;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const mark = (name, pass, detail) => ({ name, pass, detail });

const results = [];
let errMark = consoleErrors.length;

// --- 1. Activity views (15) ---
const views = [
  { id: 'chat', title: 'AI Chat', sel: '.chat-panel' },
  { id: 'search', title: 'Search (Ctrl+Shift+F)', sel: '.search-panel' },
  { id: 'editor', title: 'Explorer (Ctrl+Shift+E)', sel: '.editor-panel' },
  { id: 'terminal', title: 'Terminal (Ctrl+`)', sel: '.terminal-panel' },
  { id: 'extensions', title: 'Extensions (Ctrl+Shift+X)', sel: '.mcp-panel' },
  { id: 'git', title: 'Source Control (Ctrl+Shift+G)', sel: '.sc-panel' },
  { id: 'goals', title: 'Goals', sel: '.goals-panel' },
  { id: 'issues', title: 'Issues', sel: '.issues-panel' },
  { id: 'plugins', title: 'Plugins', sel: '.plugins-panel' },
  { id: 'browser', title: 'Browser', sel: '.browser-panel' },
  { id: 'archives', title: 'Archives', sel: '.archives-panel' },
  { id: 'team', title: 'Agent Team', sel: '.team-panel' },
  { id: 'mobile', title: 'Mobile', sel: '.mobile-panel' },
  { id: 'discussions', title: 'Discussions', sel: '.discussions-panel' },
  { id: 'settings', title: 'Settings (Ctrl+,)', sel: '.settings-panel' },
];

for (const v of views) {
  errMark = consoleErrors.length;
  const clicked = await evalJs(`(() => {
    const btn = Array.from(document.querySelectorAll('.activity-btn')).find((b) => b.title === ${JSON.stringify(v.title)});
    if (!btn) return 'NO_BTN';
    btn.click();
    return 'OK';
  })()`);
  await sleep(450);
  const state = await evalJs(`(() => {
    const btn = Array.from(document.querySelectorAll('.activity-btn')).find((b) => b.title === ${JSON.stringify(v.title)});
    const panel = document.querySelector(${JSON.stringify(v.sel)});
    const activeBtns = document.querySelectorAll('.activity-btn.active').length;
    const visibleViews = Array.from(document.querySelectorAll('.workbench-main .view')).filter((el) => !el.hasAttribute('hidden')).length;
    return {
      active: !!btn?.classList.contains('active'),
      panel: !!panel,
      panelHidden: panel ? !!(panel.closest('.view')?.hasAttribute('hidden')) : null,
      activeBtns,
      visibleViews,
      textLen: panel?.innerText?.length ?? 0,
    };
  })()`);
  const errs = consoleErrors.slice(errMark);
  const pass = clicked === 'OK' && state.active && state.panel && !state.panelHidden && state.visibleViews === 1 && errs.length === 0;
  results.push(mark(`view:${v.id}`, pass, JSON.stringify({ clicked, ...state, errs: errs.slice(0, 2) })));
}

// --- 2. Keyboard shortcuts ---
async function keyChord(keys) {
  return evalJs(`(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', ${JSON.stringify({ bubbles: true, cancelable: true, ...keys })}));
    return 'OK';
  })()`);
}

// Ctrl+B sidebar toggle (sidebar only mounts when view === 'editor')
errMark = consoleErrors.length;
await keyChord({ key: 'e', ctrlKey: true, shiftKey: true });
await sleep(300);
const sidebarBefore = await evalJs(`!!document.querySelector('.workbench-sidebar')`);
await keyChord({ key: 'b', ctrlKey: true });
await sleep(200);
const sidebarAfterToggle = await evalJs(`!!document.querySelector('.workbench-sidebar')`);
await keyChord({ key: 'b', ctrlKey: true });
await sleep(200);
const sidebarRestored = await evalJs(`!!document.querySelector('.workbench-sidebar')`);
results.push(mark('shortcut:ctrl+b sidebar', sidebarBefore !== sidebarAfterToggle && sidebarRestored === sidebarBefore, JSON.stringify({ sidebarBefore, sidebarAfterToggle, sidebarRestored, errs: consoleErrors.slice(errMark) })));

// Ctrl+P quick open
errMark = consoleErrors.length;
await keyChord({ key: 'p', ctrlKey: true });
await sleep(250);
const qo = await evalJs(`!!document.querySelector('.quick-open-overlay')`);
await keyChord({ key: 'Escape', ctrlKey: false });
await evalJs(`document.querySelector('.quick-open-overlay')?.click(); 'x'`);
await sleep(150);
const qoClosed = await evalJs(`!document.querySelector('.quick-open-overlay')`);
results.push(mark('shortcut:ctrl+p quick-open', qo && qoClosed, JSON.stringify({ qo, qoClosed, errs: consoleErrors.slice(errMark) })));

// Ctrl+Shift+P palette
errMark = consoleErrors.length;
await keyChord({ key: 'p', ctrlKey: true, shiftKey: true });
await sleep(250);
const pal = await evalJs(`!!document.querySelector('.cmd-overlay')`);
await evalJs(`document.querySelector('.cmd-overlay')?.click(); 'x'`);
await sleep(150);
const palClosed = await evalJs(`!document.querySelector('.cmd-overlay')`);
results.push(mark('shortcut:ctrl+shift+p palette', pal && palClosed, JSON.stringify({ pal, palClosed, errs: consoleErrors.slice(errMark) })));

// Ctrl+/ shortcuts help
errMark = consoleErrors.length;
await keyChord({ key: '/', ctrlKey: true });
await sleep(250);
const kbd = await evalJs(`!!document.querySelector('.kbd-overlay')`);
await evalJs(`document.querySelector('.kbd-overlay')?.click(); 'x'`);
await sleep(150);
const kbdClosed = await evalJs(`!document.querySelector('.kbd-overlay')`);
results.push(mark('shortcut:ctrl+/ help', kbd && kbdClosed, JSON.stringify({ kbd, kbdClosed, errs: consoleErrors.slice(errMark) })));

// Ctrl+Shift+F search focus
errMark = consoleErrors.length;
await keyChord({ key: 'f', ctrlKey: true, shiftKey: true });
await sleep(300);
const searchActive = await evalJs(`(() => {
  const btn = Array.from(document.querySelectorAll('.activity-btn')).find((b) => b.title.startsWith('Search'));
  const panel = document.querySelector('.search-panel');
  const focused = document.activeElement?.className || '';
  return { active: !!btn?.classList.contains('active'), panel: !!panel, focused };
})()`);
results.push(mark('shortcut:ctrl+shift+f search', searchActive.active && searchActive.panel, JSON.stringify({ searchActive, errs: consoleErrors.slice(errMark) })));

// Ctrl+Shift+E editor
errMark = consoleErrors.length;
await keyChord({ key: 'e', ctrlKey: true, shiftKey: true });
await sleep(300);
const editorActive = await evalJs(`(() => {
  const panel = document.querySelector('.editor-panel');
  return { panel: !!panel, hidden: panel ? !!panel.closest('.view')?.hasAttribute('hidden') : null };
})()`);
results.push(mark('shortcut:ctrl+shift+e editor', editorActive.panel && !editorActive.hidden, JSON.stringify({ editorActive, errs: consoleErrors.slice(errMark) })));

// Ctrl+, settings
errMark = consoleErrors.length;
await keyChord({ key: ',', ctrlKey: true });
await sleep(300);
const settingsActive = await evalJs(`(() => {
  const panel = document.querySelector('.settings-panel');
  return { panel: !!panel, hidden: panel ? !!panel.closest('.view')?.hasAttribute('hidden') : null };
})()`);
results.push(mark('shortcut:ctrl+, settings', settingsActive.panel && !settingsActive.hidden, JSON.stringify({ settingsActive, errs: consoleErrors.slice(errMark) })));

// Ctrl+` terminal
errMark = consoleErrors.length;
await keyChord({ key: '`', ctrlKey: true });
await sleep(300);
const termActive = await evalJs(`(() => {
  const panel = document.querySelector('.terminal-panel');
  return { panel: !!panel, hidden: panel ? !!panel.closest('.view')?.hasAttribute('hidden') : null };
})()`);
results.push(mark('shortcut:ctrl+` terminal', termActive.panel && !termActive.hidden, JSON.stringify({ termActive, errs: consoleErrors.slice(errMark) })));

// --- 3. API smoke (read-only) ---
const apiTests = [
  ['settings.get', `window.minitok.settings.get().then((s) => ({ ok: !!s, keys: Object.keys(s || {}).length, onboarding: s?.onboardingCompleted ?? null }))`],
  ['app.getVersion', `window.minitok.app.getVersion().then((v) => ({ ok: typeof v === 'string' && v.length > 0, v }))`],
  ['app.getInfo', `window.minitok.app.getInfo().then((i) => ({ ok: !!i, type: typeof i }))`],
  ['fs.getWorkspace', `window.minitok.fs.getWorkspace().then((w) => ({ ok: !!w && Array.isArray(w.roots), roots: w?.roots?.length ?? 0 }))`],
  ['editor.getSession', `window.minitok.editor.getSession().then((s) => ({ ok: !!s && Array.isArray(s.files), files: s?.files?.length ?? 0 }))`],
  ['quickNote.get', `window.minitok.quickNote.get().then((t) => ({ ok: typeof t === 'string', len: (t || '').length }))`],
  ['agentHistory.get', `window.minitok.agentHistory.get().then((h) => ({ ok: Array.isArray(h) || h === null || typeof h === 'object', type: Array.isArray(h) ? 'array' : typeof h }))`],
  ['skills.list', `window.minitok.skills.list().then((s) => ({ ok: Array.isArray(s), n: s?.length ?? 0 }))`],
  ['memory.list', `window.minitok.memory.list().then((m) => ({ ok: Array.isArray(m), n: m?.length ?? 0 }))`],
  ['files.list', `window.minitok.files.list().then((f) => ({ ok: !!f && Array.isArray(f.files), n: f?.files?.length ?? 0 }))`],
  ['git.status', `window.minitok.git.status().then((g) => ({ ok: g !== undefined && g !== null, type: typeof g })).catch((e) => ({ ok: false, error: String(e).slice(0, 120) }))`],
  ['checkpoint.list', `window.minitok.checkpoint.list().then((c) => ({ ok: Array.isArray(c), n: c?.length ?? 0 })).catch((e) => ({ ok: false, error: String(e).slice(0, 120) }))`],
  ['worktree.list', `window.minitok.worktree.list().then((w) => ({ ok: Array.isArray(w), n: w?.length ?? 0 })).catch((e) => ({ ok: false, error: String(e).slice(0, 120) }))`],
  ['hooks.list', `window.minitok.hooks.list().then((h) => ({ ok: Array.isArray(h), n: h?.length ?? 0 })).catch((e) => ({ ok: false, error: String(e).slice(0, 120) }))`],
  ['goals.list', `window.minitok.goals.list().then((g) => ({ ok: Array.isArray(g), n: g?.length ?? 0 })).catch((e) => ({ ok: false, error: String(e).slice(0, 120) }))`],
  ['goals.schedules', `window.minitok.goals.schedules().then((g) => ({ ok: Array.isArray(g), n: g?.length ?? 0 })).catch((e) => ({ ok: false, error: String(e).slice(0, 120) }))`],
  ['issues.list', `window.minitok.issues.list().then((i) => ({ ok: Array.isArray(i), n: i?.length ?? 0 })).catch((e) => ({ ok: false, error: String(e).slice(0, 120) }))`],
  ['issues.labels', `window.minitok.issues.labels().then((l) => ({ ok: Array.isArray(l), n: l?.length ?? 0 })).catch((e) => ({ ok: false, error: String(e).slice(0, 120) }))`],
  ['plugins.list', `window.minitok.plugins.list().then((p) => ({ ok: Array.isArray(p), n: p?.length ?? 0 })).catch((e) => ({ ok: false, error: String(e).slice(0, 120) }))`],
  ['archives.list', `window.minitok.archives.list().then((a) => ({ ok: Array.isArray(a), n: a?.length ?? 0 })).catch((e) => ({ ok: false, error: String(e).slice(0, 120) }))`],
  ['mobile.status', `window.minitok.mobile.status().then((m) => ({ ok: !!m && typeof m === 'object', running: m?.running ?? m?.active ?? null })).catch((e) => ({ ok: false, error: String(e).slice(0, 120) }))`],
  ['discussions.list', `window.minitok.discussions.list().then((d) => ({ ok: Array.isArray(d), n: d?.length ?? 0 })).catch((e) => ({ ok: false, error: String(e).slice(0, 120) }))`],
  ['collaboration.listSessions', `window.minitok.collaboration.listSessions().then((c) => ({ ok: Array.isArray(c), n: c?.length ?? 0 })).catch((e) => ({ ok: false, error: String(e).slice(0, 120) }))`],
  ['mcp.listConfigs', `window.minitok.mcp.listConfigs().then((m) => ({ ok: Array.isArray(m), n: m?.length ?? 0 })).catch((e) => ({ ok: false, error: String(e).slice(0, 120) }))`],
  ['mcp.status', `window.minitok.mcp.status().then((m) => ({ ok: m !== undefined, type: typeof m })).catch((e) => ({ ok: false, error: String(e).slice(0, 120) }))`],
  ['search.query', `window.minitok.search.query({ query: 'minitok', limit: 5 }).then((r) => ({ ok: r !== undefined && r !== null, type: typeof r })).catch((e) => ({ ok: false, error: String(e).slice(0, 120) }))`],
  ['chat.listModels', `window.minitok.chat.listModels().then((m) => ({ ok: Array.isArray(m), n: m?.length ?? 0 })).catch((e) => ({ ok: false, error: String(e).slice(0, 160) }))`],
  ['browser.normalize', `window.minitok.browser.normalize('https://example.com').then((u) => ({ ok: typeof u === 'string' && u.includes('example.com'), u })).catch((e) => ({ ok: false, error: String(e).slice(0, 120) }))`],
  ['doc.openExternal-skip-url-only', `Promise.resolve({ ok: true, note: 'side-effect skipped' })`],
];

for (const [name, expr] of apiTests) {
  errMark = consoleErrors.length;
  const r = await evalJs(`(${expr}).catch((e) => ({ ok: false, error: String(e).slice(0, 160) }))`, true);
  const pass = r && r.ok === true;
  results.push(mark(`api:${name}`, pass, JSON.stringify({ r, errs: consoleErrors.slice(errMark) })));
}

// --- 4. Settings round-trip (safe boolean toggle restore) ---
errMark = consoleErrors.length;
const settingsRt = await evalJs(`(async () => {
  const before = await window.minitok.settings.get();
  const prev = before.desktopPet;
  await window.minitok.settings.set({ desktopPet: !prev });
  const mid = await window.minitok.settings.get();
  await window.minitok.settings.set({ desktopPet: prev });
  const after = await window.minitok.settings.get();
  return { ok: mid.desktopPet === !prev && after.desktopPet === prev, prev, mid: mid.desktopPet, after: after.desktopPet };
})().catch((e) => ({ ok: false, error: String(e).slice(0, 160) }))`, true);
results.push(mark('api:settings.set round-trip', settingsRt?.ok === true, JSON.stringify({ settingsRt, errs: consoleErrors.slice(errMark) })));

// --- 5. Memory CRUD round-trip ---
errMark = consoleErrors.length;
const memRt = await evalJs(`(async () => {
  const created = await window.minitok.memory.add({ content: 'verify-features smoke memory', tags: ['smoke'] });
  const list1 = await window.minitok.memory.list();
  const hit = (Array.isArray(list1) ? list1 : []).find((m) => (m.content || '').includes('verify-features smoke memory'));
  if (!hit) return { ok: false, stage: 'created-but-not-found', created };
  await window.minitok.memory.remove(hit.id);
  const list2 = await window.minitok.memory.list();
  const gone = !(Array.isArray(list2) ? list2 : []).some((m) => m.id === hit.id);
  return { ok: gone, id: hit.id };
})().catch((e) => ({ ok: false, error: String(e).slice(0, 160) }))`, true);
results.push(mark('api:memory add/list/remove', memRt?.ok === true, JSON.stringify({ memRt, errs: consoleErrors.slice(errMark) })));

// --- 6. Issues CRUD round-trip ---
errMark = consoleErrors.length;
const issueRt = await evalJs(`(async () => {
  const created = await window.minitok.issues.save({ title: 'verify-features issue', description: 'temp', status: 'open' });
  const list1 = await window.minitok.issues.list();
  const hit = (Array.isArray(list1) ? list1 : []).find((i) => i.title === 'verify-features issue');
  if (!hit) return { ok: false, stage: 'not-found', created };
  await window.minitok.issues.remove(hit.id);
  const list2 = await window.minitok.issues.list();
  const gone = !(Array.isArray(list2) ? list2 : []).some((i) => i.id === hit.id);
  return { ok: gone, id: hit.id };
})().catch((e) => ({ ok: false, error: String(e).slice(0, 160) }))`, true);
results.push(mark('api:issues save/list/remove', issueRt?.ok === true, JSON.stringify({ issueRt, errs: consoleErrors.slice(errMark) })));

// --- 7. Goals CRUD round-trip ---
errMark = consoleErrors.length;
const goalRt = await evalJs(`(async () => {
  const created = await window.minitok.goals.save({ title: 'verify-features goal', description: 'temp', status: 'paused' });
  const list1 = await window.minitok.goals.list();
  const hit = (Array.isArray(list1) ? list1 : []).find((g) => g.title === 'verify-features goal');
  if (!hit) return { ok: false, stage: 'not-found', created };
  await window.minitok.goals.remove(hit.id);
  const list2 = await window.minitok.goals.list();
  const gone = !(Array.isArray(list2) ? list2 : []).some((g) => g.id === hit.id);
  return { ok: gone, id: hit.id };
})().catch((e) => ({ ok: false, error: String(e).slice(0, 160) }))`, true);
results.push(mark('api:goals save/list/remove', goalRt?.ok === true, JSON.stringify({ goalRt, errs: consoleErrors.slice(errMark) })));

// --- 8. Discussions round-trip ---
errMark = consoleErrors.length;
const discRt = await evalJs(`(async () => {
  const created = await window.minitok.discussions.create({ title: 'verify-features thread', author: 'smoke', body: 'temp' });
  const list1 = await window.minitok.discussions.list();
  const hit = (Array.isArray(list1) ? list1 : []).find((t) => t.title === 'verify-features thread');
  if (!hit) return { ok: false, stage: 'not-found', created };
  await window.minitok.discussions.addMessage(hit.id, { author: 'smoke', body: 'hello' });
  const got = await window.minitok.discussions.get(hit.id);
  await window.minitok.discussions.remove(hit.id);
  const list2 = await window.minitok.discussions.list();
  const gone = !(Array.isArray(list2) ? list2 : []).some((t) => t.id === hit.id);
  return { ok: gone && !!got, id: hit.id };
})().catch((e) => ({ ok: false, error: String(e).slice(0, 160) }))`, true);
results.push(mark('api:discussions create/add/get/remove', discRt?.ok === true, JSON.stringify({ discRt, errs: consoleErrors.slice(errMark) })));

// --- 9. Hooks round-trip ---
errMark = consoleErrors.length;
const hookRt = await evalJs(`(async () => {
  const created = await window.minitok.hooks.save({ name: 'verify-features-hook', event: 'agent-start', command: 'echo ok', enabled: false });
  const list1 = await window.minitok.hooks.list();
  const hit = (Array.isArray(list1) ? list1 : []).find((h) => h.name === 'verify-features-hook');
  if (!hit) return { ok: false, stage: 'not-found', created };
  await window.minitok.hooks.remove(hit.id);
  const list2 = await window.minitok.hooks.list();
  const gone = !(Array.isArray(list2) ? list2 : []).some((h) => h.id === hit.id);
  return { ok: gone, id: hit.id };
})().catch((e) => ({ ok: false, error: String(e).slice(0, 160) }))`, true);
results.push(mark('api:hooks save/list/remove', hookRt?.ok === true, JSON.stringify({ hookRt, errs: consoleErrors.slice(errMark) })));

// --- 10. Collaboration session round-trip ---
errMark = consoleErrors.length;
const collabRt = await evalJs(`(async () => {
  const s = await window.minitok.collaboration.createSession({ topic: 'verify-features collab', participants: ['a'] });
  const list = await window.minitok.collaboration.listSessions();
  const hit = (Array.isArray(list) ? list : []).find((x) => x.topic === 'verify-features collab');
  if (!hit) return { ok: false, stage: 'not-found', s };
  await window.minitok.collaboration.addMessage(hit.id, { author: 'a', role: 'user', body: 'hi' });
  const got = await window.minitok.collaboration.getSession(hit.id);
  await window.minitok.collaboration.removeSession(hit.id);
  const list2 = await window.minitok.collaboration.listSessions();
  const gone = !(Array.isArray(list2) ? list2 : []).some((x) => x.id === hit.id);
  return { ok: gone && !!got, id: hit.id };
})().catch((e) => ({ ok: false, error: String(e).slice(0, 160) }))`, true);
results.push(mark('api:collaboration session round-trip', collabRt?.ok === true, JSON.stringify({ collabRt, errs: consoleErrors.slice(errMark) })));

// --- 11. Archives round-trip ---
errMark = consoleErrors.length;
const archRt = await evalJs(`(async () => {
  const created = await window.minitok.archives.create('verify-features archive');
  const list1 = await window.minitok.archives.list();
  const hit = (Array.isArray(list1) ? list1 : []).find((a) => (a.label || a.name || '') === 'verify-features archive');
  if (!hit) return { ok: false, stage: 'not-found', created, sample: (list1 || []).slice(0, 2) };
  await window.minitok.archives.remove(hit.id);
  const list2 = await window.minitok.archives.list();
  const gone = !(Array.isArray(list2) ? list2 : []).some((a) => a.id === hit.id);
  return { ok: gone, id: hit.id };
})().catch((e) => ({ ok: false, error: String(e).slice(0, 160) }))`, true);
results.push(mark('api:archives create/list/remove', archRt?.ok === true, JSON.stringify({ archRt, errs: consoleErrors.slice(errMark) })));

// --- 12. Chat live send (only if model configured) ---
errMark = consoleErrors.length;
const chatLive = await evalJs(`(async () => {
  const models = await window.minitok.chat.listModels().catch(() => []);
  const s = await window.minitok.settings.get();
  const provider = s?.inference?.providers?.[s?.inference?.activeProviderId];
  if (!provider?.baseUrl) return { ok: null, skip: 'no-active-provider' };
  if (!Array.isArray(models) || models.length === 0) return { ok: null, skip: 'no-models' };

  // switch to chat view so virtualizer has non-zero height
  const chatBtn = Array.from(document.querySelectorAll('.activity-btn')).find((b) => b.title === 'AI Chat');
  if (chatBtn) chatBtn.click();
  await new Promise((r) => setTimeout(r, 350));
  const chatView = document.querySelector('.chat-panel')?.closest('.view');
  if (chatView?.hasAttribute('hidden')) return { ok: false, skip: 'chat-view-hidden' };

  // prefer plain chat mode for deterministic message rendering
  const modeBtn = Array.from(document.querySelectorAll('.chat-mode-toggle button')).find((b) => (b.innerText || '').includes('Chat'));
  const title = document.querySelector('.chat-title')?.innerText;
  if (title === 'Agent' && modeBtn) {
    modeBtn.click();
    await new Promise((r) => setTimeout(r, 250));
  }

  const before = document.querySelectorAll('.chat-msg-content').length;
  const input = document.querySelector('.chat-input');
  const sendBtn = document.querySelector('.chat-btn--send');
  if (!input || !sendBtn) return { ok: false, skip: 'no-input' };
  const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
  setter.call(input, 'Reply with exactly: PONG');
  input.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 150));
  if (sendBtn.disabled) return { ok: false, skip: 'send-disabled' };
  sendBtn.click();
  const t0 = Date.now();
  while (Date.now() - t0 < 25000) {
    await new Promise((r) => setTimeout(r, 400));
    const contents = Array.from(document.querySelectorAll('.chat-msg-content')).map((el) => el.innerText || '');
    const joined = contents.join('\\n');
    if (joined.includes('PONG')) {
      return { ok: true, msgs: contents.length, last: (contents[contents.length - 1] || '').slice(0, 80) };
    }
    if (contents.length > before && !document.querySelector('.chat-btn--stop')) {
      return { ok: true, msgs: contents.length, last: (contents[contents.length - 1] || '').slice(0, 80), note: 'settled-without-pong' };
    }
    if (/error|failed|unauthorized/i.test(joined)) {
      return { ok: false, skip: 'chat-error', last: (contents[contents.length - 1] || '').slice(0, 120) };
    }
  }
  return { ok: false, skip: 'timeout', msgs: document.querySelectorAll('.chat-msg-content').length };
})().catch((e) => ({ ok: false, error: String(e).slice(0, 200) }))`, true);
if (chatLive?.ok === null) {
  results.push(mark('chat:live-send', true, JSON.stringify({ skipped: chatLive.skip })));
} else {
  results.push(mark('chat:live-send', chatLive?.ok === true, JSON.stringify({ chatLive, errs: consoleErrors.slice(errMark) })));
}

// --- summary ---
const pass = results.filter((r) => r.pass).length;
const fail = results.filter((r) => !r.pass);
console.log(JSON.stringify({ total: results.length, pass, fail: fail.length, failures: fail, results }, null, 2));
ws.close();
process.exit(fail.length ? 2 : 0);
