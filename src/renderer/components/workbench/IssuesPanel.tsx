import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Plus, Trash2, RefreshCw, CheckCircle2, Circle, Filter } from 'lucide-react';
import { Select } from '../ui/Select';

export function IssuesPanel() {
  const [issues, setIssues] = useState<Issue[]>([]);
  const [labels, setLabels] = useState<string[]>([]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<IssuePriority>('normal');
  const [labelInput, setLabelInput] = useState('');
  const [filterStatus, setFilterStatus] = useState<IssueStatus | ''>('');
  const [filterLabel, setFilterLabel] = useState('');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const [list, allLabels] = await Promise.all([
        window.minitok.issues.list({
          status: filterStatus || undefined,
          label: filterLabel || undefined,
          query: query.trim() || undefined,
        }),
        window.minitok.issues.labels(),
      ]);
      setIssues(list);
      setLabels(allLabels);
      setStatus('');
    } catch (err) {
      setStatus(err instanceof Error ? err.message : String(err));
    }
  }, [filterStatus, filterLabel, query]);

  useEffect(() => { void refresh(); }, [refresh]);

  const addIssue = async () => {
    const name = title.trim();
    if (!name || busy) return;
    setBusy(true);
    try {
      const parsedLabels = labelInput
        .split(',')
        .map((l) => l.trim())
        .filter(Boolean);
      await window.minitok.issues.save({
        title: name,
        description: description.trim(),
        priority,
        labels: parsedLabels,
      });
      setTitle('');
      setDescription('');
      setPriority('normal');
      setLabelInput('');
      await refresh();
    } catch (err) {
      setStatus(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const toggleStatus = async (issue: Issue) => {
    try {
      await window.minitok.issues.save({
        id: issue.id,
        status: issue.status === 'closed' ? 'open' : 'closed',
      });
      await refresh();
    } catch (err) {
      setStatus(err instanceof Error ? err.message : String(err));
    }
  };

  const removeIssue = async (id: string) => {
    await window.minitok.issues.remove(id);
    await refresh();
  };

  const priorityIcon = (p: IssuePriority) => {
    if (p === 'high') return <span className="issue-priority high" title="High priority">!!</span>;
    if (p === 'low') return <span className="issue-priority low" title="Low priority">·</span>;
    return <span className="issue-priority normal" title="Normal priority">!</span>;
  };

  const openCount = issues.filter((i) => i.status === 'open').length;
  const closedCount = issues.length - openCount;

  return (
    <div className="issues-panel">
      <div className="git-head">
        <div className="git-head-title"><AlertCircle size={14} /> Issues <span className="settings-count">{openCount} open · {closedCount} closed</span></div>
        <div className="git-head-actions">
          <button onClick={() => void refresh()} disabled={busy} title="Refresh"><RefreshCw size={12} /></button>
        </div>
      </div>

      <div className="issue-form">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="issue title"
          onKeyDown={(e) => { if (e.key === 'Enter') void addIssue(); }}
        />
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="description (optional)"
          rows={2}
        />
        <div className="issue-form-row">
          <Select
            value={priority}
            onChange={(v) => setPriority(v as IssuePriority)}
            aria-label="Priority"
            options={[
              { value: 'low', label: 'Low' },
              { value: 'normal', label: 'Normal' },
              { value: 'high', label: 'High' },
            ]}
          />
          <input
            value={labelInput}
            onChange={(e) => setLabelInput(e.target.value)}
            placeholder="labels (comma separated)"
          />
          <button onClick={() => void addIssue()} disabled={!title.trim() || busy}><Plus size={12} /> Add</button>
        </div>
      </div>

      <div className="issue-filters">
        <Filter size={12} />
        <Select
          value={filterStatus}
          onChange={(v) => setFilterStatus(v as IssueStatus | '')}
          aria-label="Status filter"
          options={[
            { value: '', label: 'All statuses' },
            { value: 'open', label: 'Open' },
            { value: 'closed', label: 'Closed' },
          ]}
        />
        <Select
          value={filterLabel}
          onChange={setFilterLabel}
          aria-label="Label filter"
          options={[
            { value: '', label: 'All labels' },
            ...labels.map((l) => ({ value: l, label: l })),
          ]}
        />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="search title / description / label"
        />
      </div>

      {status && <div className="git-log" style={{ margin: '0 12px 8px', color: 'var(--tint-red)' }}>{status}</div>}

      <div className="issue-list">
        {issues.map((issue) => (
          <div key={issue.id} className={`issue-item ${issue.status}`}>
            <div className="issue-main" onClick={() => setExpanded(expanded === issue.id ? null : issue.id)}>
              <button
                className="git-file-btn"
                title={issue.status === 'closed' ? 'Reopen' : 'Close'}
                onClick={(e) => { e.stopPropagation(); void toggleStatus(issue); }}
              >
                {issue.status === 'closed' ? <Circle size={12} /> : <CheckCircle2 size={12} />}
              </button>
              {priorityIcon(issue.priority)}
              <span className="issue-title">{issue.title}</span>
              {issue.labels.map((l) => (
                <span key={l} className="issue-label">{l}</span>
              ))}
              <span className="issue-meta">{new Date(issue.updatedAt).toLocaleDateString()}</span>
            </div>
            {expanded === issue.id && (
              <div className="issue-detail">
                {issue.description ? (
                  <div className="issue-desc">{issue.description}</div>
                ) : (
                  <div className="issue-desc empty">No description</div>
                )}
                <div className="issue-meta-row">
                  <span>Created: {new Date(issue.createdAt).toLocaleString()}</span>
                  {issue.closedAt && <span>Closed: {new Date(issue.closedAt).toLocaleString()}</span>}
                  <button className="git-file-btn" title="Delete issue" onClick={() => void removeIssue(issue.id)}>
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            )}
          </div>
        ))}
        {issues.length === 0 && (
          <div className="git-empty">
            No issues match the current filter.
          </div>
        )}
      </div>
    </div>
  );
}
