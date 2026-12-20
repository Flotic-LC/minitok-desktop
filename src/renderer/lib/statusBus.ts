export interface SessionStatus {
  id: string;
  title: string;
  phase: 'idle' | 'thinking' | 'streaming' | 'tool';
  summary: string;
  at: number;
}

export interface AppStatus {
  view?: string;
  agentRunning?: boolean;
  phase?: 'idle' | 'thinking' | 'streaming' | 'tool';
  message?: string;
  tone?: 'info' | 'success' | 'warning' | 'error';
  at?: number;
  sessions?: SessionStatus[];
}

type Listener = (status: AppStatus) => void;

const listeners = new Set<Listener>();
let current: AppStatus = {};

export function emitStatus(update: AppStatus): void {
  current = { ...current, ...update, at: Date.now() };
  if (typeof document === 'undefined' || document.documentElement.dataset.surface !== 'pet') {
    try { window.minitok?.pet?.reportStatus?.(current); } catch { /* ignore */ }
  }
  for (const listener of listeners) {
    try {
      listener(current);
    } catch {
      /* ignore listener errors */
    }
  }
}

export function replaceStatus(update: AppStatus): void {
  current = { ...update };
  for (const listener of listeners) {
    try {
      listener(current);
    } catch {
      /* ignore listener errors */
    }
  }
}

export function onStatus(listener: Listener): () => void {
  listeners.add(listener);
  listener(current);
  return () => listeners.delete(listener);
}

export function getStatus(): AppStatus {
  return current;
}
