import { useCallback, useEffect, useState } from 'react';
import { Archive, Plus, RefreshCw, Trash2, RotateCcw } from 'lucide-react';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function ArchivesPanel() {
  const [archives, setArchives] = useState<ArchiveEntry[]>([]);
  const [label, setLabel] = useState('');
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState('');
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    try {
      setArchives(await window.minitok.archives.list());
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
      const entry = await window.minitok.archives.create(label.trim() || undefined);
      setLabel('');
      setLog(`Created "${entry.label}" · ${entry.fileCount} files · ${formatBytes(entry.size)}`);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const restore = async (entry: ArchiveEntry) => {
    if (!window.confirm(`Restore "${entry.label}" into the active workspace?\n\nExisting files may be overwritten.`)) return;
    setBusy(true);
    setError('');
    setLog('');
    try {
      const res = await window.minitok.archives.restore(entry.id);
      setLog(res.output);
      if (!res.ok) setError(res.output);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (entry: ArchiveEntry) => {
    if (!window.confirm(`Delete archive "${entry.label}"?`)) return;
    await window.minitok.archives.remove(entry.id);
    await refresh();
  };

  return (
    <div className="archives-panel">
      <div className="git-head">
        <div className="git-head-title"><Archive size={14} /> Archives <span className="settings-count">{archives.length}</span></div>
        <div className="git-head-actions">
          <button onClick={() => void refresh()} disabled={busy} title="Refresh"><RefreshCw size={12} /></button>
        </div>
      </div>

      <div className="archive-form">
        <input
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="snapshot label (optional)"
          onKeyDown={(e) => { if (e.key === 'Enter') void create(); }}
        />
        <button onClick={() => void create()} disabled={busy}><Plus size={12} /> Create snapshot</button>
      </div>
      <div className="settings-hint" style={{ margin: '0 12px 8px' }}>
        Zips the active workspace (up to 5,000 files / 200 MB, skipping node_modules, .git, dist).
      </div>

      {log && <div className="git-log" style={{ margin: '0 12px 6px' }}>{log}</div>}
      {error && <div className="git-log" style={{ margin: '0 12px 6px', color: 'var(--tint-red)' }}>{error}</div>}

      <div className="archive-list">
        {archives.map((entry) => (
          <div key={entry.id} className="archive-item">
            <div className="archive-main">
              <span className="archive-label">{entry.label}</span>
              <span className="archive-meta" title={entry.root}>
                {new Date(entry.createdAt).toLocaleString()} · {entry.fileCount} files · {formatBytes(entry.size)} · {entry.root}
              </span>
            </div>
            <button className="git-file-btn" title="Restore into workspace" onClick={() => void restore(entry)} disabled={busy}>
              <RotateCcw size={12} />
            </button>
            <button className="git-file-btn" title="Delete archive" onClick={() => void remove(entry)} disabled={busy}>
              <Trash2 size={12} />
            </button>
          </div>
        ))}
        {archives.length === 0 && (
          <div className="git-empty">No archives yet. Create a snapshot to preserve the current workspace state.</div>
        )}
      </div>
    </div>
  );
}
