import { useEffect, useRef, useState } from 'react';
import { Globe, ArrowLeft, ArrowRight, RotateCw, X as StopIcon, ExternalLink, Home } from 'lucide-react';
import { normalizeBrowserUrl } from '../../lib/browserUrl';

interface WebviewElement extends HTMLElement {
  loadURL: (u: string) => void;
  goBack: () => void;
  goForward: () => void;
  reload: () => void;
  stop: () => void;
  getURL: () => string;
  getTitle: () => string;
  canGoBack: () => boolean;
  canGoForward: () => boolean;
}

export function BrowserPanel() {
  const containerRef = useRef<HTMLDivElement>(null);
  const webviewRef = useRef<WebviewElement | null>(null);
  const [draft, setDraft] = useState('');
  const [url, setUrl] = useState('about:blank');
  const [title, setTitle] = useState('');
  const [loading, setLoading] = useState(false);
  const [canBack, setCanBack] = useState(false);
  const [canForward, setCanForward] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const container = containerRef.current;
    if (!container || webviewRef.current) return;
    const webview = document.createElement('webview') as unknown as WebviewElement;
    webview.setAttribute('src', 'about:blank');
    webview.setAttribute('allowpopups', 'false');
    webview.setAttribute('partition', 'persist:browser');
    webview.style.width = '100%';
    webview.style.height = '100%';
    webview.style.border = '0';
    webview.style.background = window.matchMedia?.('(prefers-color-scheme: light)').matches ? '#ffffff' : '#0a0a0a';

    webview.addEventListener('did-start-loading', () => setLoading(true));
    webview.addEventListener('did-stop-loading', () => setLoading(false));
    webview.addEventListener('did-navigate', (e: unknown) => {
      const ev = e as { url?: string };
      const next = ev.url ?? 'about:blank';
      setUrl(next);
      setDraft(next);
      setError('');
      setCanBack(webview.canGoBack());
      setCanForward(webview.canGoForward());
    });
    webview.addEventListener('did-navigate-in-page', () => {
      setUrl(webview.getURL());
      setDraft(webview.getURL());
      setCanBack(webview.canGoBack());
      setCanForward(webview.canGoForward());
    });
    webview.addEventListener('page-title-updated', (e: unknown) => {
      setTitle((e as { title?: string }).title ?? '');
    });
    webview.addEventListener('did-fail-load', (e: unknown) => {
      const ev = e as { errorCode?: number; errorDescription?: string; validatedURL?: string };
      if (ev.errorCode && ev.errorCode !== -3) {
        setError(`Load failed (${ev.errorCode}): ${ev.errorDescription ?? ''}`);
      }
    });

    container.appendChild(webview);
    webviewRef.current = webview;
    return () => {
      try { webview.remove(); } catch { /* ignore */ }
      webviewRef.current = null;
    };
  }, []);

  useEffect(() => {
    const off = window.minitok.browser.onOpen((target) => {
      const normalized = normalizeBrowserUrl(target);
      if (!normalized) return;
      setDraft(normalized);
      setUrl(normalized);
      setError('');
      webviewRef.current?.loadURL(normalized);
    });
    return off;
  }, []);

  const navigate = (input?: string) => {
    const raw = (input ?? draft).trim();
    if (!raw) return;
    const normalized = normalizeBrowserUrl(raw);
    if (!normalized) {
      setError('Invalid URL — only http/https is allowed');
      return;
    }
    setError('');
    setDraft(normalized);
    setUrl(normalized);
    webviewRef.current?.loadURL(normalized);
  };

  const goHome = () => {
    setDraft('about:blank');
    setUrl('about:blank');
    setTitle('');
    setError('');
    webviewRef.current?.loadURL('about:blank');
  };

  const openExternal = () => {
    if (url && /^https?:\/\//i.test(url)) {
      void window.minitok.browser.openExternal(url);
    }
  };

  const isHome = url === 'about:blank' || !url;

  return (
    <div className="browser-panel">
      <div className="browser-toolbar">
        <button
          className="browser-nav"
          onClick={() => webviewRef.current?.goBack()}
          disabled={!canBack || loading}
          title="Back"
        >
          <ArrowLeft size={14} />
        </button>
        <button
          className="browser-nav"
          onClick={() => webviewRef.current?.goForward()}
          disabled={!canForward || loading}
          title="Forward"
        >
          <ArrowRight size={14} />
        </button>
        <button
          className="browser-nav"
          onClick={() => (loading ? webviewRef.current?.stop() : webviewRef.current?.reload())}
          title={loading ? 'Stop' : 'Reload'}
        >
          {loading ? <StopIcon size={14} /> : <RotateCw size={14} />}
        </button>
        <button className="browser-nav" onClick={goHome} title="Home">
          <Home size={14} />
        </button>
        <form
          className="browser-url-form"
          onSubmit={(e) => { e.preventDefault(); navigate(); }}
        >
          <Globe size={12} className="browser-url-icon" />
          <input
            className="browser-url"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Enter URL or search term (http/https only)"
            spellCheck={false}
          />
          <button type="submit" className="browser-go" title="Go">Go</button>
        </form>
        <button
          className="browser-nav"
          onClick={openExternal}
          disabled={!/^https?:\/\//i.test(url)}
          title="Open in system browser"
        >
          <ExternalLink size={14} />
        </button>
      </div>
      {error && <div className="browser-error">{error}</div>}
      <div className="browser-titlebar" title={title}>
        <span className="browser-title">{title || (isHome ? 'Home' : url)}</span>
        {loading && <span className="browser-loading">Loading…</span>}
      </div>
      <div className="browser-view" ref={containerRef}>
        {isHome && !loading && (
          <div className="browser-home">
            <Globe size={48} className="browser-home-icon" />
            <div className="browser-home-title">In-app Browser</div>
            <div className="browser-home-hint">
              Enter a URL above, or ask the agent to open a page with the <code>open_browser</code> tool.
            </div>
            <div className="browser-home-samples">
              <button onClick={() => navigate('https://example.com')}>example.com</button>
              <button onClick={() => navigate('https://github.com')}>github.com</button>
              <button onClick={() => navigate('https://developer.mozilla.org')}>mdn</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
