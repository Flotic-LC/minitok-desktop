export function HealthPanel({ snap }: { snap: HealthSnapshot | null }) {
  if (!snap) return <div className="panel"><h2>Daemon Health</h2><p>awaiting snapshot...</p></div>;

  const health = (snap.health as Record<string, unknown>) ?? {};
  const ws = (snap.ws as Record<string, unknown>) ?? {};
  const tc = snap.tradingControls ?? (health.tradingControls as TradingControls | null);
  const uptime = typeof health.uptime === 'number' ? health.uptime : 0;
  const hours = Math.floor(uptime / 3600);
  const minutes = Math.floor((uptime % 3600) / 60);

  return (
    <div className="panel">
      <h2>Daemon Health</h2>
      <div className="kpi-grid">
        <div className="kpi">
          <div className="label">Status</div>
          <div className="value">
            <span className={`pill ${String(health.status ?? '') === 'ok' ? 'ok' : 'bad'}`}>
              {String(health.status ?? 'unknown')}
            </span>
          </div>
        </div>
        <div className="kpi">
          <div className="label">Uptime</div>
          <div className="value">{hours}h {minutes}m</div>
        </div>
        <div className="kpi">
          <div className="label">Mode</div>
          <div className="value">
            <span className={`pill ${String(tc?.mode ?? health.mode ?? '') === 'live' ? 'ok' : 'warn'}`}>
              {String(tc?.mode ?? health.mode ?? 'unknown')}
            </span>
          </div>
        </div>
        <div className="kpi">
          <div className="label">WS Connected</div>
          <div className="value">
            <span className={`pill ${ws.connected ? 'ok' : 'bad'}`}>
              {ws.connected ? 'yes' : 'no'}
            </span>
          </div>
        </div>
        <div className="kpi">
          <div className="label">Open Positions</div>
          <div className="value">{String(health.openPositions ?? 0)}</div>
        </div>
        <div className="kpi">
          <div className="label">Sidecar</div>
          <div className="value">
            <span className={`pill ${((snap.sidecarHealth as Record<string, unknown>)?.status === 'healthy') ? 'ok' : 'bad'}`}>
              {String(((snap.sidecarHealth as Record<string, unknown>)?.status ?? 'n/a'))}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
