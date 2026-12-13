import { useState, useEffect, useCallback } from 'react';
import { Button } from './ui/Button';
import { Input } from './ui/Input';
import { cn } from '../lib/utils';

interface BrowserState {
  url: string;
  title: string;
  canGoBack: boolean;
  canGoForward: boolean;
  isLoading: boolean;
}

export function BrowserPanel() {
  const [urlInput, setUrlInput] = useState('https://github.com');
  const [state, setState] = useState<BrowserState>({
    url: '',
    title: '',
    canGoBack: false,
    canGoForward: false,
    isLoading: false,
  });

  useEffect(() => {
    const cleanup = window.minitok?.dynamicIsland?.onUpdate?.((update) => {
      if (update.type === 'running' && update.label.includes('Loading')) {
        // Dynamic Island already shows loading state
      }
    });
    return cleanup;
  }, []);

  useEffect(() => {
    const handler = (_e: unknown, s: BrowserState) => setState(s);
    const ipcRenderer = (window as unknown as Record<string, unknown>).__electron_ipc as
      | { on: (ch: string, cb: (...args: unknown[]) => void) => void; removeListener: (ch: string, cb: (...args: unknown[]) => void) => void }
      | undefined;
    if (ipcRenderer && typeof ipcRenderer.on === 'function') {
      const wrapped = (...args: unknown[]) => handler(args[0], args[1] as BrowserState);
      ipcRenderer.on('browser:state', wrapped);
      return () => ipcRenderer.removeListener('browser:state', wrapped);
    }
  }, []);

  const navigate = useCallback(async () => {
    let url = urlInput.trim();
    if (!url) return;
    if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
    const result = await window.minitok?.browser?.openExternal?.(url).catch(() => ({ ok: false, error: 'failed' }));
    if (!result?.ok) {
      console.error('Navigate failed:', result?.error);
    }
  }, [urlInput]);

  const goBack = useCallback(() => {
    void window.minitok?.inAppBrowser?.back?.();
  }, []);

  const goForward = useCallback(() => {
    void window.minitok?.inAppBrowser?.forward?.();
  }, []);

  const reload = useCallback(() => {
    void window.minitok?.inAppBrowser?.reload?.();
  }, []);

  return (
    <div className="flex flex-col gap-3 p-4">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="sm" disabled={!state.canGoBack} onClick={goBack}>
          ←
        </Button>
        <Button variant="ghost" size="sm" disabled={!state.canGoForward} onClick={goForward}>
          →
        </Button>
        <Button variant="ghost" size="sm" onClick={reload}>
          ↻
        </Button>
        <Input
          className="flex-1"
          placeholder="Enter URL..."
          value={urlInput}
          onChange={(e) => setUrlInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void navigate();
          }}
        />
        <Button variant="primary" size="sm" onClick={() => void navigate()}>
          Go
        </Button>
      </div>

      {state.isLoading && (
        <div className="h-1 w-full overflow-hidden rounded-full bg-bg-elevated">
          <div className="h-full animate-pulse rounded-full bg-accent" style={{ width: '60%' }} />
        </div>
      )}

      {state.title && (
        <p className="truncate text-xs text-text-secondary">{state.title}</p>
      )}

      <div className="rounded-md border border-separator bg-bg-elevated p-8 text-center text-sm text-text-tertiary">
        In-app browser uses a partitioned session with CSP domain whitelist.
        <br />
        Navigate to an allowed domain to browse safely.
      </div>
    </div>
  );
}