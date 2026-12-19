import { useCallback, useEffect, useState } from 'react';
import { FolderOpen, Plus, RefreshCw, Trash2 } from 'lucide-react';

export function WorktreePanel() {
  const [items, setItems] = useState<WorktreeEntry[]>([]);
  const [branch, setBranch] = useState('');
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState('');
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    try {
      setItems(await window.minitok.worktree.list());
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const create = async () => {
    const name = branch.trim();
    if (!name || busy) return;
    setBusy(true);
    setError('');
    setLog('');
    try {
      const res = await window.minitok.worktree.create(name);
      setLog(res.ok ? `Created worktree at ${res.path}` : res.output);
      if (res.ok) setBranch('');
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (target: string) => {
    if (!window.confirm(`Remove worktree at ${target}? The directory will be deleted.`)) return;
    setBusy(true);
    setError('');
    setLog('');
    try {
      const res = await window.minitok.worktree.remove(target);
      setLog(res.output);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const open = async (target: string) => {
    try {
      const res = await window.minitok.fs.setWorkspace(target);
      if (res?.ok) setLog(`Opened workspace folder: ${target}`);
      else setError('Could not open worktree folder');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div className="wt-panel">
      <div className="sc-section-head">
        <span>Worktrees ({items.length})</span>
        <button onClick={() => void refresh()} disabled={busy} title="Refresh"><RefreshCw size={12} /></button>
      </div>
      <div className="ckpt-create">
        <input
          value={branch}
          onChange={(e) => setBranch(e.target.value)}
          placeholder="new branch name"
          onKeyDown={(e) => { if (e.key === 'Enter') void create(); }}
        />
        <button onClick={() => void create()} disabled={busy || !branch.trim()}><Plus size={12} /> Add</button>
      </div>
      <div className="ckpt-list">
        {items.map((wt) => (
          <div key={wt.path} className="wt-item">
            <div className="ckpt-main">
              <span className="ckpt-label">
                {wt.branch ?? '(detached)'} {wt.current && <span className="wt-current">current</span>}
              </span>
              <span className="ckpt-meta">{wt.head || '—'} · {wt.path}</span>
            </div>
            <button className="git-file-btn" title="Open as workspace folder" onClick={() => void open(wt.path)} disabled={busy}><FolderOpen size={12} /></button>
            {!wt.current && (
              <button className="git-file-btn" title="Remove worktree" onClick={() => void remove(wt.path)} disabled={busy}><Trash2 size={12} /></button>
            )}
          </div>
        ))}
        {items.length === 0 && <div className="git-empty">No worktrees. Create one to work on a branch in an isolated directory.</div>}
      </div>
      {log && <div className="git-log">{log}</div>}
      {error && <div className="git-log" style={{ color: 'var(--tint-red)' }}>{error}</div>}
    </div>
  );
}
