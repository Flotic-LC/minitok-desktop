(() => {
  if (window.__minitokGoalsPanel) return;
  window.__minitokGoalsPanel = true;

  const api = window.minitokGoals;
  if (!api) {
    console.warn('[goals-panel] minitokGoals API missing');
    return;
  }

  const STYLE = `
#minitok-goals-fab{
  position:fixed;right:18px;bottom:72px;z-index:2147483000;
  width:44px;height:44px;border-radius:14px;border:1px solid color-mix(in srgb,currentColor 22%,transparent);
  background:var(--q5eeff6,#fbfaf7);color:#0f766e;cursor:pointer;
  box-shadow:0 4px 14px rgba(0,0,0,.12);display:flex;align-items:center;justify-content:center;
  font:600 16px/1 system-ui,sans-serif;
}
#minitok-goals-fab:hover{background:#e2f4f1}
#minitok-goals-panel{
  position:fixed;right:18px;bottom:128px;z-index:2147483001;
  width:min(380px,calc(100vw - 36px));max-height:min(560px,calc(100vh - 160px));
  display:none;flex-direction:column;gap:10px;padding:14px;
  background:var(--q5eeff6,#fbfaf7);color:var(--q7862da,#201c18);
  border:1px solid color-mix(in srgb,currentColor 14%,transparent);
  border-radius:14px;box-shadow:0 12px 40px rgba(0,0,0,.18);
  font:13px/1.45 system-ui,-apple-system,sans-serif;overflow:auto;
}
#minitok-goals-panel.open{display:flex}
#minitok-goals-panel h2{margin:0;font-size:14px;font-weight:650;letter-spacing:.01em}
#minitok-goals-panel .row{display:flex;gap:8px;align-items:center}
#minitok-goals-panel input,#minitok-goals-panel textarea{
  flex:1;min-width:0;padding:7px 9px;border-radius:8px;
  border:1px solid color-mix(in srgb,currentColor 18%,transparent);
  background:color-mix(in srgb,currentColor 4%,transparent);color:inherit;font:inherit;
}
#minitok-goals-panel textarea{min-height:56px;resize:vertical}
#minitok-goals-panel button{
  padding:7px 11px;border-radius:8px;border:1px solid color-mix(in srgb,currentColor 18%,transparent);
  background:color-mix(in srgb,currentColor 6%,transparent);color:inherit;cursor:pointer;font:inherit;
}
#minitok-goals-panel button.primary{background:#0d9488;color:#fff;border-color:#0d9488}
#minitok-goals-panel button.ghost{opacity:.75}
#minitok-goals-panel .status{min-height:1.2em;font-size:12px;opacity:.75}
#minitok-goals-panel .goal{
  display:flex;flex-direction:column;gap:6px;padding:9px 10px;border-radius:10px;
  border:1px solid color-mix(in srgb,currentColor 12%,transparent);
  background:color-mix(in srgb,currentColor 3%,transparent);
}
#minitok-goals-panel .goal .title{font-weight:600}
#minitok-goals-panel .goal .meta{font-size:11px;opacity:.7}
#minitok-goals-panel .goal .sched{display:flex;gap:6px;align-items:center}
#minitok-goals-panel .empty{opacity:.6;font-size:12px;padding:6px 0}
#minitok-goals-panel .close{margin-left:auto;padding:4px 8px}
`;

  const style = document.createElement('style');
  style.id = 'minitok-goals-panel-style';
  style.textContent = STYLE;
  document.head.appendChild(style);

  const fab = document.createElement('button');
  fab.id = 'minitok-goals-fab';
  fab.type = 'button';
  fab.title = 'Goals';
  fab.setAttribute('aria-label', 'Goals');
  fab.textContent = '◎';

  const panel = document.createElement('div');
  panel.id = 'minitok-goals-panel';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'Goals');
  panel.innerHTML = `
    <div class="row"><h2>Goals</h2><button type="button" class="close ghost" data-act="close" aria-label="Close">✕</button></div>
    <div class="row"><input data-f="title" placeholder="Goal title" maxlength="200" /></div>
    <div class="row"><textarea data-f="description" placeholder="Description (optional)" maxlength="8000"></textarea></div>
    <div class="row"><input data-f="schedule" placeholder="Cron (e.g. 0 9 * * *)" /></div>
    <div class="row"><button type="button" class="primary" data-act="add">Add goal</button></div>
    <div class="status" data-el="status" role="status"></div>
    <div data-el="list" class="empty">Loading…</div>
  `;

  document.body.appendChild(fab);
  document.body.appendChild(panel);

  const statusEl = panel.querySelector('[data-el="status"]');
  const listEl = panel.querySelector('[data-el="list"]');
  const titleEl = panel.querySelector('[data-f="title"]');
  const descEl = panel.querySelector('[data-f="description"]');
  const schedEl = panel.querySelector('[data-f="schedule"]');
  const drafts = Object.create(null);

  const fmtNext = (at) => (at ? new Date(at).toLocaleString() : '');

  function setStatus(msg) {
    statusEl.textContent = msg || '';
  }

  async function refresh() {
    try {
      const [goals, schedules] = await Promise.all([api.list(), api.schedules()]);
      const map = Object.create(null);
      for (const s of schedules || []) map[s.id] = s;
      if (!Array.isArray(goals) || goals.length === 0) {
        listEl.className = 'empty';
        listEl.textContent = 'No goals yet.';
        return;
      }
      listEl.className = '';
      listEl.innerHTML = '';
      for (const g of goals) {
        const s = map[g.id];
        const expr = drafts[g.id] ?? s?.expression ?? g.schedule ?? '';
        const card = document.createElement('div');
        card.className = 'goal';
        card.innerHTML = `
          <div class="title"></div>
          <div class="meta"></div>
          <div class="sched">
            <input data-id="${g.id}" placeholder="Cron expression" value="" />
            <button type="button" data-act="schedule" data-id="${g.id}">Schedule</button>
            <button type="button" class="ghost" data-act="unschedule" data-id="${g.id}">Clear</button>
            <button type="button" class="ghost" data-act="remove" data-id="${g.id}">Delete</button>
          </div>`;
        card.querySelector('.title').textContent = g.title;
        const bits = [`status: ${g.status}`, `runs: ${g.runs ?? 0}`];
        if (g.lastRunAt) bits.push(`last: ${new Date(g.lastRunAt).toLocaleString()}`);
        if (s?.nextRunAt) bits.push(`next: ${fmtNext(s.nextRunAt)}`);
        card.querySelector('.meta').textContent = bits.join(' · ');
        const input = card.querySelector('input');
        input.value = expr;
        listEl.appendChild(card);
      }
    } catch (err) {
      listEl.className = 'empty';
      listEl.textContent = String(err && err.message ? err.message : err);
    }
  }

  async function addGoal() {
    const title = titleEl.value.trim();
    if (!title) {
      setStatus('Title is required.');
      return;
    }
    try {
      const created = await api.save({ title, description: descEl.value.trim() });
      let message = 'Goal saved.';
      const expr = schedEl.value.trim();
      if (created && created.id && expr) {
        const res = await api.schedule(created.id, expr);
        message = res && res.ok
          ? `Scheduled: ${expr}${res.nextRunAt ? ` · next ${fmtNext(res.nextRunAt)}` : ''}`
          : (res && res.error) || 'Schedule failed';
      }
      titleEl.value = '';
      descEl.value = '';
      schedEl.value = '';
      setStatus(message);
      await refresh();
    } catch (err) {
      setStatus(String(err && err.message ? err.message : err));
    }
  }

  panel.addEventListener('click', async (ev) => {
    const btn = ev.target.closest('button[data-act]');
    if (!btn) return;
    const act = btn.getAttribute('data-act');
    const id = btn.getAttribute('data-id');
    try {
      if (act === 'close') {
        panel.classList.remove('open');
        return;
      }
      if (act === 'add') {
        await addGoal();
        return;
      }
      if (act === 'schedule') {
        const input = panel.querySelector(`input[data-id="${id}"]`);
        const expr = (input && input.value || '').trim();
        if (!expr) {
          setStatus('Cron expression is required.');
          return;
        }
        const res = await api.schedule(id, expr);
        setStatus(res && res.ok
          ? `Scheduled: ${expr}${res.nextRunAt ? ` · next ${fmtNext(res.nextRunAt)}` : ''}`
          : ((res && res.error) || 'Schedule failed'));
        await refresh();
        return;
      }
      if (act === 'unschedule') {
        await api.unschedule(id);
        setStatus('Schedule cleared.');
        await refresh();
        return;
      }
      if (act === 'remove') {
        await api.remove(id);
        setStatus('Goal removed.');
        await refresh();
        return;
      }
    } catch (err) {
      setStatus(String(err && err.message ? err.message : err));
    }
  });

  fab.addEventListener('click', () => {
    const open = panel.classList.toggle('open');
    if (open) {
      void api.ready().catch(() => {});
      void refresh();
      titleEl.focus();
    }
  });

  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && panel.classList.contains('open')) {
      panel.classList.remove('open');
    }
  });

  if (typeof api.onAutonomousRun === 'function') {
    try {
      api.onAutonomousRun(() => {
        if (panel.classList.contains('open')) void refresh();
      });
    } catch { /* ignore */ }
  }

  void api.ready().catch(() => {});
  void refresh();
})();
