import { useEffect, useState } from 'react';

export function useTunnelState() {
  const [state, setState] = useState<TunnelState>({ status: 'disconnected' });
  useEffect(() => {
    const off = window.minitok.tunnel.onState((s) => setState(s as TunnelState));
    return off;
  }, []);
  return state;
}

export function useHealthSnapshot() {
  const [snap, setSnap] = useState<HealthSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const off1 = window.minitok.daemon.onSnapshot((s) => setSnap(s as HealthSnapshot));
    const off2 = window.minitok.daemon.onError((e) => setError(e.message));
    return () => { off1(); off2(); };
  }, []);
  return { snap, error };
}
