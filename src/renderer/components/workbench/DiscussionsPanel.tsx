import { useCallback, useEffect, useState } from 'react';
import { MessageCircle, Plus, RefreshCw, Trash2, Circle, CheckCircle2 } from 'lucide-react';

export function DiscussionsPanel() {
  const [threads, setThreads] = useState<DiscussionThread[]>([]);
  const [active, setActive] = useState<DiscussionThreadDetail | null>(null);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    try {
      setThreads(await window.minitok.discussions.list());
      if (active) {
        const detail = await window.minitok.discussions.get(active.id);
        setActive(detail);
      }
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, [active]);

  useEffect(() => { void refresh(); }, [refresh]);

  const create = async () => {
    const name = title.trim();
    if (!name || busy) return;
    setBusy(true);
    try {
      const thread = await window.minitok.discussions.create({ title: name, body: body.trim() || undefined });
      const detail = await window.minitok.discussions.get(thread.id);
      setActive(detail as DiscussionThreadDetail);
      setTitle('');
      setBody('');
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const addReply = async () => {
    if (!active || !reply.trim() || busy) return;
    setBusy(true);
    try {
      await window.minitok.discussions.addMessage(active.id, { body: reply.trim() });
      setReply('');
      const detail = await window.minitok.discussions.get(active.id);
      setActive(detail as DiscussionThreadDetail);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const toggleStatus = async (thread: DiscussionThread) => {
    try {
      await window.minitok.discussions.setStatus(thread.id, thread.status === 'closed' ? 'open' : 'closed');
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const remove = async (id: string) => {
    if (!window.confirm('Delete this discussion?')) return;
    await window.minitok.discussions.remove(id);
    if (active?.id === id) setActive(null);
    await refresh();
  };

  return (
    <div className="discussions-panel">
      <div className="git-head">
        <div className="git-head-title">
          <MessageCircle size={14} /> Discussions <span className="settings-count">{threads.length}</span>
        </div>
        <div className="git-head-actions">
          <button onClick={() => void refresh()} disabled={busy} title="Refresh"><RefreshCw size={12} /></button>
        </div>
      </div>

      <div className="disc-form">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="discussion title"
          onKeyDown={(e) => { if (e.key === 'Enter') void create(); }}
        />
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="initial message (optional)"
          rows={2}
        />
        <button onClick={() => void create()} disabled={!title.trim() || busy}>
          <Plus size={12} /> Start discussion
        </button>
      </div>

      {error && <div className="git-log" style={{ margin: '0 12px 6px', color: 'var(--tint-red)' }}>{error}</div>}

      <div className="disc-split">
        <div className="disc-list">
          {threads.map((t) => (
            <div
              key={t.id}
              className={`disc-item ${active?.id === t.id ? 'active' : ''} ${t.status}`}
              onClick={() => void window.minitok.discussions.get(t.id).then((d) => setActive(d as DiscussionThreadDetail))}
            >
              <span className="disc-title">{t.title}</span>
              <span className="disc-meta">
                <span className={`disc-status-pill ${t.status}`}>{t.status}</span>
                {t.messageCount} · {t.author} · {new Date(t.updatedAt).toLocaleDateString()}
              </span>
            </div>
          ))}
          {threads.length === 0 && <div className="git-empty">No discussions yet.</div>}
        </div>

        <div className="disc-detail">
          {!active && <div className="disc-empty">Select a discussion or start a new one.</div>}
          {active && (
            <>
              <div className="disc-detail-head">
                <span className="disc-detail-title">{active.title}</span>
                <button
                  className="git-file-btn"
                  title={active.status === 'closed' ? 'Reopen' : 'Close'}
                  onClick={() => void toggleStatus(active)}
                >
                  {active.status === 'closed' ? <Circle size={12} /> : <CheckCircle2 size={12} />}
                </button>
                <button className="git-file-btn" title="Delete" onClick={() => void remove(active.id)}>
                  <Trash2 size={12} />
                </button>
              </div>
              <div className="disc-messages">
                {(active.messages ?? []).map((msg) => (
                  <div key={msg.id} className="disc-message">
                    <div className="disc-message-head">
                      <span className="disc-author">{msg.author}</span>
                      <span className="disc-time">{new Date(msg.createdAt).toLocaleString()}</span>
                    </div>
                    <div className="disc-body">{msg.body}</div>
                  </div>
                ))}
              </div>
              <div className="disc-reply">
                <textarea
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  placeholder="Reply…"
                  rows={2}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void addReply(); }
                  }}
                />
                <button onClick={() => void addReply()} disabled={!reply.trim() || busy}>Reply</button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
