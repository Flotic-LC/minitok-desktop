import { useEffect } from 'react';
import { X } from 'lucide-react';

interface Props {
  open: boolean;
  onClose: () => void;
}

const SHORTCUT_GROUPS: Array<{
  title: string;
  items: Array<{ keys: string[]; label: string }>;
}> = [
  {
    title: 'General',
    items: [
      { keys: ['Ctrl', 'P'], label: 'Quick Open' },
      { keys: ['Ctrl', ','], label: 'Settings' },
      { keys: ['Ctrl', 'B'], label: 'Toggle Sidebar' },
      { keys: ['Ctrl', '/'], label: 'Keyboard Shortcuts' },
      { keys: ['Ctrl', 'Alt', 'V'], label: 'Live Voice' },
    ],
  },
  {
    title: 'Views',
    items: [
      { keys: ['Ctrl', 'Shift', 'F'], label: 'Search in Folder' },
      { keys: ['Ctrl', 'Shift', 'E'], label: 'Explorer' },
      { keys: ['Ctrl', 'Shift', 'X'], label: 'Extensions' },
      { keys: ['Ctrl', 'Shift', 'G'], label: 'Source Control' },
      { keys: ['Ctrl', '`'], label: 'Terminal' },
    ],
  },
];

export function KeyboardShortcuts({ open, onClose }: Props) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); onClose(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="kbd-overlay" onClick={onClose}>
      <div className="kbd-card" role="dialog" aria-modal="true" aria-label="Keyboard shortcuts" onClick={(e) => e.stopPropagation()}>
        <div className="kbd-head">
          <span className="kbd-title">Keyboard Shortcuts</span>
          <button className="kbd-close" onClick={onClose} title="Close (Esc)">
            <X size={14} />
          </button>
        </div>
        <div className="kbd-body">
          {SHORTCUT_GROUPS.map((group) => (
            <div key={group.title} className="kbd-group">
              <div className="kbd-group-title">{group.title}</div>
              <ul className="kbd-list">
                {group.items.map((item) => (
                  <li key={item.label} className="kbd-row">
                    <span className="kbd-row-label">{item.label}</span>
                    <span className="kbd-keys">
                      {item.keys.map((k, i) => (
                        <kbd key={`${i}-${k}`}>{k}</kbd>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="kbd-foot">Press <kbd>Esc</kbd> to close</div>
      </div>
    </div>
  );
}
