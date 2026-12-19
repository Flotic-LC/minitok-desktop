import { useCallback, useEffect, useState } from 'react';
import { GitBranch, Plus, RefreshCw, Sparkles, Upload, ArrowUp, ArrowDown, FileDiff, RotateCcw, ClipboardCheck } from 'lucide-react';
import { openDiff } from '../../lib/diffBus';
import { emitUiCommand } from '../../lib/uiBus';
import { runGoal } from '../../lib/goalBus';
import { Select } from '../ui/Select';

export function GitPanel() {
  const [status, setStatus] = useState<GitStatus | null>(null);
  const [branches, setBranches] = useState<GitBranch[]>([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [genBusy, setGenBusy] = useState(false);
  const [log, setLog] = useState('');
  const [error, setError] = useState('');
  const [newBranch, setNewBranch] = useState('');
  const [showNewBranch, setShowNewBranch] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const [st, br] = await Promise.all([window.minitok.git.status(), window.minitok.git.branches()]);
      setStatus(st);
      setBranches(br);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  useEffect(() => {
    const handler = () => { void refresh(); };
    window.addEventListener('minitok:git-changed', handler);
    return () => window.removeEventListener('minitok:git-changed', handler);
  }, [refresh]);

  const run = async (fn: () => Promise<GitCommandResult>) => {
    if (busy) return;
    setBusy(true);
    setLog('');
    setError('');
    try {
      const res = await fn();
      setLog(res.output);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const staged = status?.files.filter((f) => f.staged) ?? [];
  const unstaged = status?.files.filter((f) => !f.staged) ?? [];
  const canCommit = message.trim().length > 0 && staged.length > 0 && !busy;

  const stageAll = () => { void run(() => window.minitok.git.stage(unstaged.map((f) => f.path))); };
  const unstageAll = () => { void run(() => window.minitok.git.unstage(staged.map((f) => f.path))); };

  const commit = async () => {
    if (!canCommit) return;
    await run(async () => {
      const res = await window.minitok.git.commit(message);
      if (res.ok) setMessage('');
      return res;
    });
  };

  const generate = async () => {
    if (genBusy) return;
    setGenBusy(true);
    setError('');
    try {
      const res = await window.minitok.git.generateCommitMessage();
      if (res.ok && res.message) setMessage(res.message);
      else setError(res.error ?? 'Failed to generate commit message');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setGenBusy(false);
    }
  };

  const showDiff = (file: string) => {
    openDiff(file);
    emitUiCommand('view:editor');
  };

  const revert = async (file: string) => {
    if (!window.confirm(`Revert "${file}" to HEAD? Local changes to this file will be discarded.`)) return;
    await run(() => window.minitok.git.revertFile(file));
  };

  const switchBranch = async (name: string) => {
    if (!name || name === status?.branch) return;
    await run(() => window.minitok.git.checkout(name));
  };

  const createBranch = async () => {
    const name = newBranch.trim();
    if (!name) return;
    await run(async () => {
      const res = await window.minitok.git.createBranch(name);
      if (res.ok) {
        setNewBranch('');
        setShowNewBranch(false);
      }
      return res;
    });
  };

  const push = () => { void run(() => window.minitok.git.push()); };

  const statusLabel = (f: GitFileEntry) => (f.status === '?' ? 'U' : f.status);

  return (
    <div className="git-panel">
      <div className="git-head">
        <div className="git-head-title"><GitBranch size={14} /> Source Control</div>
        <div className="git-head-actions">
          <button onClick={() => void refresh()} title="Refresh"><RefreshCw size={12} /></button>
          <button onClick={push} disabled={busy || !status?.isRepo} title="Push to remote">
            <Upload size={12} /> Push
          </button>
        </div>
      </div>

      {!status ? (
        <div className="git-empty">{error || 'Loading…'}</div>
      ) : !status.isRepo ? (
        <div className="git-empty">Not a git repository.<br />Open a folder inside a Git work tree.</div>
      ) : (
        <>
          <div className="git-branch-row">
            <Select
              className="git-branch-select"
              value={status.branch ?? ''}
              onChange={(v) => void switchBranch(v)}
              disabled={busy}
              aria-label="Branch"
              options={[
                ...(!status.branch ? [{ value: '', label: '(detached)' }] : []),
                ...branches.map((b) => ({ value: b.name, label: b.name })),
              ]}
            />
            {(status.ahead > 0 || status.behind > 0) && (
              <span className="git-sync">
                {status.ahead > 0 && <span><ArrowUp size={12} />{status.ahead}</span>}
                {status.behind > 0 && <span><ArrowDown size={12} />{status.behind}</span>}
              </span>
            )}
            <button
              className="git-icon-btn"
              title="New branch"
              onClick={() => setShowNewBranch((v) => !v)}
            >
              <Plus size={12} />
            </button>
          </div>

          {showNewBranch && (
            <div className="git-new-branch">
              <input
                value={newBranch}
                onChange={(e) => setNewBranch(e.target.value)}
                placeholder="new-branch-name"
                onKeyDown={(e) => { if (e.key === 'Enter') void createBranch(); }}
              />
              <button onClick={() => void createBranch()} disabled={!newBranch.trim() || busy}>Create</button>
            </div>
          )}

          <div className="git-groups">
            <div className="git-group">
              <div className="git-group-head">
                <span>Staged ({staged.length})</span>
                {staged.length > 0 && <button onClick={unstageAll} disabled={busy}>Unstage all</button>}
              </div>
              {staged.map((f) => (
                <div key={`s-${f.path}`} className="git-file">
                  <span className="git-file-status">{statusLabel(f)}</span>
                  <span className="git-file-path" title={f.path}>{f.path}</span>
                  <button className="git-file-btn" title="Show diff" onClick={() => showDiff(f.path)}><FileDiff size={12} /></button>
                  {f.status !== '?' && (
                    <button className="git-file-btn" title="Revert to HEAD" onClick={() => void revert(f.path)} disabled={busy}><RotateCcw size={12} /></button>
                  )}
                  <button className="git-file-btn" title="Unstage" onClick={() => void run(() => window.minitok.git.unstage([f.path]))} disabled={busy}>−</button>
                </div>
              ))}
            </div>
            <div className="git-group">
              <div className="git-group-head">
                <span>Changes ({unstaged.length})</span>
                {unstaged.length > 0 && <button onClick={stageAll} disabled={busy}>Stage all</button>}
              </div>
              {unstaged.map((f) => (
                <div key={`u-${f.path}`} className="git-file">
                  <span className="git-file-status">{statusLabel(f)}</span>
                  <span className="git-file-path" title={f.path}>{f.path}</span>
                  <button className="git-file-btn" title="Show diff" onClick={() => showDiff(f.path)}><FileDiff size={12} /></button>
                  {f.status !== '?' && (
                    <button className="git-file-btn" title="Revert to HEAD" onClick={() => void revert(f.path)} disabled={busy}><RotateCcw size={12} /></button>
                  )}
                  <button className="git-file-btn" title="Stage" onClick={() => void run(() => window.minitok.git.stage([f.path]))} disabled={busy}>+</button>
                </div>
              ))}
              {unstaged.length === 0 && staged.length === 0 && <div className="git-clean">Working tree clean</div>}
            </div>
          </div>

          <div className="git-commit">
            <textarea
              className="git-commit-input"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Commit message"
              rows={3}
            />
            <div className="git-commit-actions">
              <button onClick={() => void generate()} disabled={genBusy || busy} title="Generate commit message with AI">
                <Sparkles size={12} /> {genBusy ? 'Generating…' : 'Generate'}
              </button>
              <button
                onClick={() => {
                  runGoal('Use the review_changes tool to review the current git diff (all changes). Produce a structured report covering correctness, security, performance, style, and concrete suggestions.');
                  emitUiCommand('view:chat');
                }}
                disabled={busy}
                title="AI code review of current changes"
              >
                <ClipboardCheck size={12} /> Review
              </button>
              <button className="primary" onClick={() => void commit()} disabled={!canCommit}>Commit</button>
            </div>
          </div>
          {log && <div className="git-log">{log}</div>}
          {error && <div className="git-log" style={{ color: 'var(--tint-red)' }}>{error}</div>}
        </>
      )}

    </div>
  );
}
