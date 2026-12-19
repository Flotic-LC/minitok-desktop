import { useState } from 'react';
import { Users, Plus, Trash2, Send } from 'lucide-react';
import { runGoal } from '../../lib/goalBus';
import { emitUiCommand } from '../../lib/uiBus';

interface TeamTask {
  role: string;
  task: string;
}

export function TeamPanel() {
  const [tasks, setTasks] = useState<TeamTask[]>([{ role: '', task: '' }, { role: '', task: '' }]);
  const [maxRounds, setMaxRounds] = useState(5);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  const update = (index: number, patch: Partial<TeamTask>) => {
    setTasks(prev => prev.map((t, i) => (i === index ? { ...t, ...patch } : t)));
  };

  const addRow = () => setTasks(prev => (prev.length >= 4 ? prev : [...prev, { role: '', task: '' }]));
  const removeRow = (index: number) => setTasks(prev => (prev.length <= 2 ? prev : prev.filter((_, i) => i !== index)));

  const send = () => {
    const usable = tasks
      .map((t, i) => ({ role: t.role.trim() || `member ${i + 1}`, task: t.task.trim() }))
      .filter(t => t.task.length > 0);
    if (usable.length < 2) {
      setError('Provide at least 2 tasks with instructions.');
      setSent(false);
      return;
    }
    setError('');
    setSent(true);
    const lines = usable.map((t, i) => `${i + 1}. Role: ${t.role} — ${t.task}`).join('\n');
    const prompt = [
      `Use the delegate_team tool to run these sub-tasks in parallel (max_rounds: ${maxRounds}).`,
      lines,
      'Then aggregate the team results and summarize the findings for me.',
    ].join('\n\n');
    runGoal(prompt);
    emitUiCommand('view:chat');
  };

  return (
    <div className="team-panel">
      <div className="git-head">
        <div className="git-head-title"><Users size={14} /> Agent Team <span className="settings-count">{tasks.length}</span></div>
        <div className="git-head-actions">
          <button onClick={addRow} disabled={tasks.length >= 4} title="Add member (max 4)"><Plus size={12} /></button>
        </div>
      </div>

      <div className="settings-hint" style={{ margin: '0 12px 8px' }}>
        Runs 2–4 sub-agents in parallel through <code>delegate_team</code>, each with a role and a self-contained task. Requires agent mode and a loaded model.
      </div>

      <div className="team-form">
        {tasks.map((task, index) => (
          <div key={index} className="team-row">
            <div className="team-row-head">
              <span className="team-index">{index + 1}</span>
              <input
                className="team-role"
                value={task.role}
                onChange={(e) => update(index, { role: e.target.value })}
                placeholder={`role (e.g. ${index === 0 ? 'test reviewer' : 'docs writer'})`}
              />
              <button className="git-file-btn" onClick={() => removeRow(index)} disabled={tasks.length <= 2} title="Remove member">
                <Trash2 size={12} />
              </button>
            </div>
            <textarea
              className="team-task"
              value={task.task}
              onChange={(e) => update(index, { task: e.target.value })}
              placeholder="self-contained task for this member"
              rows={2}
            />
          </div>
        ))}
      </div>

      <div className="team-actions">
        <label>
          max rounds
          <input
            type="number"
            min={1}
            max={10}
            value={maxRounds}
            onChange={(e) => setMaxRounds(Math.min(10, Math.max(1, Number(e.target.value) || 5)))}
          />
        </label>
        <button onClick={send}><Send size={12} /> Run team</button>
      </div>
      {error && <div className="git-log" style={{ margin: '0 12px 8px', color: 'var(--tint-red)' }}>{error}</div>}
      {sent && !error && (
        <div className="git-log" style={{ margin: '0 12px 8px' }}>
          Sent to the agent. Watch the chat for <code>sub:</code> tool events and the aggregated report.
        </div>
      )}
    </div>
  );
}
