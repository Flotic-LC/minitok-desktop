import { useEffect, useState } from 'react';

export function EventsPanel({ snap }: { snap: HealthSnapshot | null }) {
  const [events, setEvents] = useState<Array<{ ts: string; type: string }>>([]);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const summary = snap?.eventStoreSummary;

  const load = async () => {
    setLoading(true);
    setErr(null);
    try {
      const data = await window.minitok.daemon.fetchEvents({ limit: 200 }) as unknown;
      if (Array.isArray(data)) {
        setEvents(data.map((e: Record<string, unknown>) => ({
          ts: String(e.ts ?? e.timestamp ?? ''),
          type: String(e.type ?? e.event ?? ''),
        })));
      } else {
        setErr('unexpected response shape');
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { if (summary) void load(); /* eslint-disable-next-line */ }, []);

  return (
    <div className="panel">
      <h2>Event Store</h2>
      <div className="kpi-grid">
        <div className="kpi">
          <div className="label">Files</div>
          <div className="value">{summary?.files ?? '-'}</div>
        </div>
        <div className="kpi">
          <div className="label">Records</div>
          <div className="value">{summary?.records?.toLocaleString() ?? '-'}</div>
        </div>
        <div className="kpi">
          <div className="label">Retention</div>
          <div className="value">{summary?.retentionDays ?? '-'}d</div>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        <button onClick={load} disabled={loading}>{loading ? 'loading...' : 'Load latest'}</button>
        {err && <span style={{ color: '#ef4444', fontSize: 12 }}>{err}</span>}
      </div>
      <div className="events-list">
        {events.length === 0 && <div style={{ color: '#6b7280', padding: 8 }}>no events loaded</div>}
        {events.map((e, i) => (
          <div key={i} className="event">
            <span className="ts">{e.ts}</span>
            <span className="type">{e.type}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
