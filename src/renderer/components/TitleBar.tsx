import { useEffect, useRef, useState } from 'react';
import { Minus, Square, Copy, X, Menu } from 'lucide-react';
import { emitUiCommand } from '../lib/uiBus';
import { AboutDialog } from './AboutDialog';

const MENU_ITEMS: Array<{ label: string; shortcut?: string; run: () => void } | { separator: true }> = [
  { label: 'Quick Open…', shortcut: 'Ctrl+P', run: () => emitUiCommand('quick-open') },
  { label: 'Search in Folder', shortcut: 'Ctrl+Shift+F', run: () => emitUiCommand('search-focus') },
  { label: 'Explorer', shortcut: 'Ctrl+Shift+E', run: () => emitUiCommand('view:editor') },
  { label: 'Source Control', shortcut: 'Ctrl+Shift+G', run: () => emitUiCommand('view:git') },
  { label: 'Goals', run: () => emitUiCommand('view:goals') },
  { label: 'Issues', run: () => emitUiCommand('view:issues') },
  { label: 'Plugins', run: () => emitUiCommand('view:plugins') },
  { label: 'Browser', run: () => emitUiCommand('view:browser') },
  { label: 'Archives', run: () => emitUiCommand('view:archives') },
  { label: 'Mobile', run: () => emitUiCommand('view:mobile') },
  { label: 'Agent Team', run: () => emitUiCommand('view:team') },
  { label: 'Terminal', shortcut: 'Ctrl+`', run: () => emitUiCommand('view:terminal') },
  { label: 'Extensions', shortcut: 'Ctrl+Shift+X', run: () => emitUiCommand('view:extensions') },
  { label: 'AI Chat', run: () => emitUiCommand('view:chat') },
  { label: 'Settings', run: () => emitUiCommand('view:settings') },
  { separator: true },
  { label: 'Toggle Sidebar', shortcut: 'Ctrl+B', run: () => emitUiCommand('toggle-sidebar') },
  { label: 'Keyboard Shortcuts', shortcut: 'Ctrl+/', run: () => emitUiCommand('shortcuts') },
  { label: 'Command Palette', shortcut: 'Ctrl+Shift+P', run: () => emitUiCommand('command-palette') },
  { separator: true },
  { label: 'Quit', run: () => void window.minitok.windowCtl.close() },
];

export function TitleBar() {
  const [maximized, setMaximized] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const items: typeof MENU_ITEMS = [
    { label: 'About Minitok', run: () => setAboutOpen(true) },
    { separator: true },
    ...MENU_ITEMS,
  ];

  useEffect(() => {
    void window.minitok.windowCtl.isMaximized().then(setMaximized);
    return window.minitok.windowCtl.onMaximized(setMaximized);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [menuOpen]);

  return (
    <div className="titlebar">
      <div className="tb-menu-wrap" ref={menuRef}>
        <button
          className={`tb-menu-btn ${menuOpen ? 'open' : ''}`}
          onClick={() => setMenuOpen(v => !v)}
          title="Menu"
        >
          <Menu size={14} />
        </button>
        {menuOpen && (
          <div className="tb-dropdown">
            {items.map((item, idx) =>
              'separator' in item ? (
                <div key={idx} className="tb-dropdown-sep" />
              ) : (
                <button
                  key={idx}
                  className="tb-dropdown-item"
                  onClick={() => { setMenuOpen(false); item.run(); }}
                >
                  <span>{item.label}</span>
                  {item.shortcut && <span className="tb-shortcut">{item.shortcut}</span>}
                </button>
              ),
            )}
          </div>
        )}
      </div>
      <div className="tb-drag" />
      <div className="tb-controls">
        <button
          className="tb-btn"
          onClick={() => void window.minitok.windowCtl.minimize()}
          title="Minimize"
        >
          <Minus size={14} />
        </button>
        <button
          className="tb-btn"
          onClick={() => void window.minitok.windowCtl.toggleMaximize().then(setMaximized)}
          title={maximized ? 'Restore' : 'Maximize'}
        >
          {maximized ? <Copy size={14} /> : <Square size={14} />}
        </button>
        <button
          className="tb-btn tb-close"
          onClick={() => void window.minitok.windowCtl.close()}
          title="Close"
        >
          <X size={14} />
        </button>
      </div>
      <AboutDialog open={aboutOpen} onClose={() => setAboutOpen(false)} />
    </div>
  );
}
