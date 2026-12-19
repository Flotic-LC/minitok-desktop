import { useCallback, useEffect, useState } from 'react';
import { Smartphone, Play, Square, RefreshCw, ExternalLink } from 'lucide-react';

export function MobilePanel() {
  const [status, setStatus] = useState<MobileStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    try {
      const s = await window.minitok.mobile.status();
      setStatus({ ...s, urls: s.urls || [], startedAt: s.startedAt || null });
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => { void refresh(); }, 5000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  const start = async () => {
    setBusy(true);
    try {
      setStatus(await window.minitok.mobile.start());
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const stop = async () => {
    setBusy(true);
    try {
      await window.minitok.mobile.stop();
      setStatus(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const running = status?.running === true;

  return (
    <div className="mobile-panel">
      <div className="git-head">
        <div className="git-head-title">
          <Smartphone size={14} /> Mobile
          <span className={`settings-count ${running ? 'mobile-running' : ''}`}>
            {running ? 'live' : 'off'}
          </span>
        </div>
        <div className="git-head-actions">
          <button onClick={() => void refresh()} disabled={busy} title="Refresh"><RefreshCw size={12} /></button>
        </div>
      </div>

      <div className="settings-hint" style={{ margin: '0 12px 10px' }}>
        Exposes a read-only dashboard over HTTP so a phone on the same network can view workspace status. The token is required for API access.
      </div>

      <div className="mobile-actions">
        {running ? (
          <button className="mobile-stop" onClick={() => void stop()} disabled={busy}><Square size={12} /> Stop server</button>
        ) : (
          <button className="mobile-start" onClick={() => void start()} disabled={busy}><Play size={12} /> Start server</button>
        )}
      </div>

      {error && <div className="git-log" style={{ margin: '0 12px 8px', color: 'var(--tint-red)' }}>{error}</div>}

      {status && running && (
        <div className="mobile-card">
          <div className="mobile-row">
            <span className="mobile-label">Port</span>
            <span className="mobile-value">{status.port}</span>
          </div>
          <div className="mobile-row">
            <span className="mobile-label">Token</span>
            <code className="mobile-token">{status.token}</code>
          </div>
          <div className="mobile-row column">
            <span className="mobile-label">Open on phone</span>
            {status.urls.map((url) => (
              <div key={url} className="mobile-url">
                <code>{url}?token={status.token}</code>
                <button
                  className="git-file-btn"
                  title="Open in system browser"
                  onClick={() => void window.minitok.browser.openExternal(`${url}?token=${status.token}`)}
                >
                  <ExternalLink size={12} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {!running && (
        <div className="git-empty">Server is stopped. Start it to pair a phone on this LAN.</div>
      )}
    </div>
  );
}
