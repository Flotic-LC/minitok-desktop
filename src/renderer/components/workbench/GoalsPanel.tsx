import { useCallback, useEffect, useState } from 'react';
import { Target, Play, Plus, Trash2, CheckCircle2, Circle, RefreshCw, Clock, X } from 'lucide-react';
import { runGoal } from '../../lib/goalBus';
import { emitUiCommand } from '../../lib/uiBus';
import { buildGoalTask } from '../../../shared/goals';

type ScheduleMap = Record<string, { expression: string; nextRunAt: number | null }>;

function formatNextRun(at: number | null | undefined): string {
  return at ? new Date(at).toLocaleString() : '';
}

export function GoalsPanel() {
  const [goals, setGoals] = useState<Goal[]>([]);
  const [schedules, setSchedules] = useState<ScheduleMap>({});
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [newSchedule, setNewSchedule] = useState('');
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  const applyScheduleList = useCallback((list: Array<{ id: string; expression: string; nextRunAt: number | null }>) => {
    const map: ScheduleMap = {};
    for (const s of list) map[s.id] = { expression: s.expression, nextRunAt: s.nextRunAt };
    setSchedules(map);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const [list, sched] = await Promise.all([window.minitok.goals.list(), window.minitok.goals.schedules()]);
      setGoals(list);
      const map: ScheduleMap = {};
      for (const s of sched) map[s.id] = { expression: s.expression, nextRunAt: s.nextRunAt };
      setSchedules(map);
      setDrafts((prev) => {
        const next = { ...prev };
        for (const g of list) {
          if (next[g.id] === undefined) next[g.id] = map[g.id]?.expression ?? g.schedule ?? '';
        }
        return next;
      });
      setStatus('');
    } catch (err) {
      setStatus(err instanceof Error ? err.message : String(err));
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      void window.minitok.goals.schedules().then(applyScheduleList).catch(() => { /* ignore */ });
    }, 30000);
    return () => window.clearInterval(timer);
  }, [applyScheduleList]);

  useEffect(() => {
    const off = window.minitok.goals.onAutonomousRun(() => { void refresh(); });
    return off;
  }, [refresh]);

  const addGoal = async () => {
    const name = title.trim();
    if (!name || busy) return;
    setBusy(true);
    try {
      const created = await window.minitok.goals.save({ title: name, description: description.trim() });
      let message = '';
      const expr = newSchedule.trim();
      if (created && expr) {
        const res = await window.minitok.goals.schedule(created.id, expr);
        message = res.ok
          ? `예약됨: ${expr}${res.nextRunAt ? ` · 다음 실행 ${formatNextRun(res.nextRunAt)}` : ''}`
          : (res.error || 'Failed to schedule goal');
      }
      setTitle('');
      setDescription('');
      setNewSchedule('');
      await refresh();
      if (message) setStatus(message);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const scheduleForGoal = async (goal: Goal) => {
    const expr = (drafts[goal.id] ?? goal.schedule ?? '').trim();
    if (!expr) {
      setStatus('Cron 식을 입력하세요. 예: 0 9 * * *');
      return;
    }
    try {
      const res = await window.minitok.goals.schedule(goal.id, expr);
      if (!res.ok) {
        setStatus(res.error || 'Failed to schedule goal');
        return;
      }
      await refresh();
      setStatus(`예약됨: ${expr}${res.nextRunAt ? ` · 다음 실행 ${formatNextRun(res.nextRunAt)}` : ''}`);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : String(err));
    }
  };

  const unschedule = async (goal: Goal) => {
    try {
      await window.minitok.goals.unschedule(goal.id);
      setDrafts((prev) => ({ ...prev, [goal.id]: '' }));
      await refresh();
      setStatus('예약이 해제되었습니다.');
    } catch (err) {
      setStatus(err instanceof Error ? err.message : String(err));
    }
  };

  const toggleStatus = async (goal: Goal) => {
    try {
      await window.minitok.goals.save({ id: goal.id, status: goal.status === 'done' ? 'active' : 'done' });
      await refresh();
    } catch (err) {
      setStatus(err instanceof Error ? err.message : String(err));
    }
  };

  const removeGoal = async (id: string) => {
    await window.minitok.goals.remove(id);
    await refresh();
  };

  const startGoal = async (goal: Goal) => {
    const task = buildGoalTask(goal);
    try {
      await window.minitok.goals.markRun(goal.id);
      await refresh();
      runGoal(task, { goalId: goal.id, title: goal.title });
      emitUiCommand('view:chat');
    } catch (err) {
      setStatus(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div className="goals-panel">
      <div className="git-head">
        <div className="git-head-title"><Target size={14} /> Goals <span className="settings-count">{goals.length}</span></div>
        <div className="git-head-actions">
          <button onClick={() => void refresh()} disabled={busy} title="Refresh"><RefreshCw size={12} /></button>
        </div>
      </div>

      <div className="goal-form">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="goal title"
          onKeyDown={(e) => { if (e.key === 'Enter') void addGoal(); }}
        />
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="details / completion criteria (optional)"
          rows={2}
        />
        <input
          value={newSchedule}
          onChange={(e) => setNewSchedule(e.target.value)}
          placeholder="cron 예약 (선택) · 예: 0 9 * * *"
          aria-label="Cron schedule"
          onKeyDown={(e) => { if (e.key === 'Enter') void addGoal(); }}
        />
        <button onClick={() => void addGoal()} disabled={!title.trim() || busy}><Plus size={12} /> Add goal</button>
      </div>

      {status && <div className="git-log" style={{ margin: '0 12px 8px', color: 'var(--tint-red)' }}>{status}</div>}

      <div className="goal-list">
        {goals.map((goal) => {
          const scheduled = schedules[goal.id];
          const storedSchedule = goal.schedule;
          const draft = drafts[goal.id] ?? storedSchedule ?? '';
          return (
            <div key={goal.id} className={`goal-item ${goal.status === 'done' ? 'done' : ''}`}>
              <div className="goal-main">
                <span className="goal-title">{goal.title}</span>
                {goal.description && <span className="goal-desc">{goal.description}</span>}
                <span className="goal-meta">
                  <span className={`goal-status ${goal.status}`}>{goal.status}</span>
                  runs: {goal.runs}{goal.lastRunAt ? ` · last ${new Date(goal.lastRunAt).toLocaleString()}` : ''}
                  {scheduled && (
                    <span className="goal-schedule-pill" title={scheduled.nextRunAt ? `다음 실행: ${formatNextRun(scheduled.nextRunAt)}` : undefined}>
                      <Clock size={10} /> {scheduled.expression}{scheduled.nextRunAt ? ` · ${formatNextRun(scheduled.nextRunAt)}` : ''}
                    </span>
                  )}
                  {!scheduled && storedSchedule && goal.status !== 'active' && (
                    <span className="goal-schedule-pill paused"><Clock size={10} /> {storedSchedule} (일시정지)</span>
                  )}
                </span>
                <div className="goal-schedule-row">
                  <input
                    value={draft}
                    onChange={(e) => setDrafts((prev) => ({ ...prev, [goal.id]: e.target.value }))}
                    placeholder="cron 예: 0 9 * * *"
                    aria-label={`Cron schedule for ${goal.title}`}
                    onKeyDown={(e) => { if (e.key === 'Enter') void scheduleForGoal(goal); }}
                  />
                  <button
                    className="git-file-btn"
                    title="자율 예약 설정"
                    disabled={goal.status !== 'active'}
                    onClick={() => void scheduleForGoal(goal)}
                  >
                    <Clock size={12} />
                  </button>
                  {(scheduled || storedSchedule) && (
                    <button className="git-file-btn" title="예약 해제" onClick={() => void unschedule(goal)}>
                      <X size={12} />
                    </button>
                  )}
                </div>
              </div>
              <button className="git-file-btn" title="Run goal in agent mode" onClick={() => void startGoal(goal)}><Play size={12} /></button>
              <button className="git-file-btn" title={goal.status === 'done' ? 'Mark active' : 'Mark done'} onClick={() => void toggleStatus(goal)}>
                {goal.status === 'done' ? <Circle size={12} /> : <CheckCircle2 size={12} />}
              </button>
              <button className="git-file-btn" title="Delete goal" onClick={() => void removeGoal(goal.id)}><Trash2 size={12} /></button>
            </div>
          );
        })}
        {goals.length === 0 && (
          <div className="git-empty">
            No goals yet. Add a goal, then press ▶ to run it in agent mode, or set a cron schedule to run it autonomously.
          </div>
        )}
      </div>
    </div>
  );
}
