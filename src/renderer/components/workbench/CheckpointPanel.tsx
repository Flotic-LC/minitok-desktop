import { useCallback, useEffect, useState } from 'react';
import { Camera, FileDiff, RefreshCw, RotateCcw, Trash2 } from 'lucide-react';

export function CheckpointPanel() {
  const [items, setItems] = useState<CheckpointEntry[]>([]);
  const [label, setLabel] = useState('');
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState('');
  const [error, setError] = useState('');
  const [diff, setDiff] = useState<{ label: string; text: string } | null>(null);

  const refresh = useCallback(async () => {
    try {
      setItems(await window.minitok.checkpoint.list());
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const create = async () => {
    if (busy) return;
    setBusy(true);
    setError('');
    setLog('');
    try {
      const ck = await window.minitok.checkpoint.create(label.trim() || undefined);
      setLabel('');
      setLog(`Created checkpoint "${ck.label}" (${ck.sha.slice(0, 8)})`);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const restore = async (id: string, name: string) => {
    if (!window.confirm(`Restore checkpoint "${name}"? Working tree and index will be replaced by the snapshot.`)) return;
    setBusy(true);
    setError('');
    setLog('');
    try {
      const res = await window.minitok.checkpoint.restore(id);
      setLog(res.output);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string, name: string) => {
    if (!window.confirm(`Delete checkpoint "${name}"?`)) return;
    setBusy(true);
    setError('');
    setLog('');
    try {
      const res = await window.minitok.checkpoint.delete(id);
      setLog(res.output);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const showDiff = async (id: string, name: string) => {
    try {
      const res = await window.minitok.checkpoint.diff(id);
      setDiff({ label: name, text: res.text });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div className="ckpt-panel">
      <div className="sc-section-head">
        <span>Checkpoints ({items.length})</span>
        <button onClick={() => void refresh()} disabled={busy} title="Refresh"><RefreshCw size={12} /></button>
      </div>
      <div className="ckpt-create">
        <input
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="checkpoint label (optional)"
          onKeyDown={(e) => { if (e.key === 'Enter') void create(); }}
        />
        <button onClick={() => void create()} disabled={busy}><Camera size={12} /> Snapshot</button>
      </div>
      <div className="ckpt-list">
        {items.map((ck) => (
          <div key={ck.id} className="ckpt-item">
            <div className="ckpt-main">
              <span className="ckpt-label">{ck.label}</span>
              <span className="ckpt-meta">{new Date(ck.createdAt).toLocaleString()} · {ck.sha.slice(0, 8)}</span>
            </div>
            <button className="git-file-btn" title="Diff against working tree" onClick={() => void showDiff(ck.id, ck.label)}><FileDiff size={12} /></button>
            <button className="git-file-btn" title="Restore snapshot" onClick={() => void restore(ck.id, ck.label)} disabled={busy}><RotateCcw size={12} /></button>
            <button className="git-file-btn" title="Delete checkpoint" onClick={() => void remove(ck.id, ck.label)} disabled={busy}><Trash2 size={12} /></button>
          </div>
        ))}
        {items.length === 0 && (
          <div className="git-empty">
            No checkpoints yet. A snapshot is also created automatically before the agent writes files or runs commands.
          </div>
        )}
      </div>
      {log && <div className="git-log">{log}</div>}
      {error && <div className="git-log" style={{ color: 'var(--tint-red)' }}>{error}</div>}

      {diff && (
        <div className="git-diff-overlay" onClick={() => setDiff(null)}>
          <div className="git-diff-modal" onClick={(e) => e.stopPropagation()}>
            <div className="git-diff-head">
              <span>Checkpoint diff · {diff.label}</span>
              <button onClick={() => setDiff(null)}>Close</button>
            </div>
            <pre className="git-diff-body">{diff.text}</pre>
          </div>
        </div>
      )}
    </div>
  );
}
