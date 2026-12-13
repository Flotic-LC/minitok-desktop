import { useState } from 'react';

interface Props {
  tunnel: TunnelState;
  onConnect: () => void;
  onDisconnect: () => void;
  onRefresh: () => void;
}

export function Topbar({ tunnel, onConnect, onDisconnect, onRefresh }: Props) {
  const [token, setToken] = useState('');
  const [showToken, setShowToken] = useState(false);

  const setAdmin = async () => {
    if (token) {
      await window.minitok.daemon.setAdminToken(token);
      setShowToken(false);
    }
  };

  return (
    <div className="topbar">
      <span className="brand">MINITOK</span>
      <span>
        <span className={`status-dot ${tunnel.status}`} />
        {tunnel.status}
        {tunnel.attempts ? ` (${tunnel.attempts})` : ''}
        {tunnel.error ? ` — ${tunnel.error}` : ''}
      </span>
      <div className="spacer" />
      {showToken ? (
        <>
          <input
            type="password"
            placeholder="admin token"
            value={token}
            onChange={(e) => setToken(e.target.value)}
          />
          <button onClick={setAdmin}>Save</button>
          <button onClick={() => setShowToken(false)}>Cancel</button>
        </>
      ) : (
        <button onClick={() => setShowToken(true)}>Set Admin Token</button>
      )}
      <button onClick={onRefresh}>Refresh</button>
      {tunnel.status === 'connected' ? (
        <button onClick={onDisconnect}>Disconnect</button>
      ) : (
        <button className="primary" onClick={onConnect}>Connect</button>
      )}
    </div>
  );
}
