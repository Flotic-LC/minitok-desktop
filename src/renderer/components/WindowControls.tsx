import { useEffect, useState } from 'react';
import { Minus, Square, Copy, X } from 'lucide-react';

export function WindowControls() {
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    void window.minitok.windowCtl.isMaximized().then(setMaximized).catch(() => {});
    return window.minitok.windowCtl.onMaximized(setMaximized);
  }, []);

  return (
    <div className="titlebar window-controls" role="group" aria-label="Window controls">
      <button
        className="wc-btn"
        onClick={() => void window.minitok.windowCtl.minimize()}
        title="Minimize"
        aria-label="Minimize"
      >
        <Minus size={13} />
      </button>
      <button
        className="wc-btn"
        onClick={() => void window.minitok.windowCtl.toggleMaximize().then(setMaximized)}
        title={maximized ? 'Restore' : 'Maximize'}
        aria-label={maximized ? 'Restore' : 'Maximize'}
      >
        {maximized ? <Copy size={13} /> : <Square size={13} />}
      </button>
      <button
        className="wc-btn wc-close"
        onClick={() => void window.minitok.windowCtl.close()}
        title="Close"
        aria-label="Close"
      >
        <X size={13} />
      </button>
    </div>
  );
}
