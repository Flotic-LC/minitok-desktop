import { useCallback, useEffect, useState } from 'react';
import { Target, Play, Plus, Trash2, CheckCircle2, Circle, RefreshCw } from 'lucide-react';
import { runGoal } from '../../lib/goalBus';
import { emitUiCommand } from '../../lib/uiBus';

export function GoalsPanel() {
  const [goals, setGoals] = useState<Goal[]>([]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setGoals(await window.minitok.goals.list());
      setStatus('');
    } catch (err) {
      setStatus(err instanceof Error ? err.message : String(err));
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const addGoal = async () => {
    const name = title.trim();
    if (!name || busy) return;
    setBusy(true);
    try {
      await window.minitok.goals.save({ title: name, description: description.trim() });
      setTitle('');
      setDescription('');
      await refresh();
    } catch (err) {
      setStatus(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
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
    const task = [
      `Goal: ${goal.title}`,
      goal.description,
      'Work until this goal is achieved. Inspect the workspace with tools, make the necessary changes, and finish with a concise report of what you did and any remaining work.',
    ].filter(Boolean).join('\n\n');
    try {
      await window.minitok.goals.markRun(goal.id);
      await refresh();
      runGoal(task);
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
        <button onClick={() => void addGoal()} disabled={!title.trim() || busy}><Plus size={12} /> Add goal</button>
      </div>

      {status && <div className="git-log" style={{ margin: '0 12px 8px', color: 'var(--tint-red)' }}>{status}</div>}

      <div className="goal-list">
        {goals.map((goal) => (
          <div key={goal.id} className={`goal-item ${goal.status === 'done' ? 'done' : ''}`}>
            <div className="goal-main">
              <span className="goal-title">{goal.title}</span>
              {goal.description && <span className="goal-desc">{goal.description}</span>}
              <span className="goal-meta">
                <span className={`goal-status ${goal.status}`}>{goal.status}</span>
                runs: {goal.runs}{goal.lastRunAt ? ` · last ${new Date(goal.lastRunAt).toLocaleString()}` : ''}
              </span>
            </div>
            <button className="git-file-btn" title="Run goal in agent mode" onClick={() => void startGoal(goal)}><Play size={12} /></button>
            <button className="git-file-btn" title={goal.status === 'done' ? 'Mark active' : 'Mark done'} onClick={() => void toggleStatus(goal)}>
              {goal.status === 'done' ? <Circle size={12} /> : <CheckCircle2 size={12} />}
            </button>
            <button className="git-file-btn" title="Delete goal" onClick={() => void removeGoal(goal.id)}><Trash2 size={12} /></button>
          </div>
        ))}
        {goals.length === 0 && (
          <div className="git-empty">
            No goals yet. Add a goal, then press ▶ to run it in agent mode.
          </div>
        )}
      </div>
    </div>
  );
}
