import { useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';

interface Command {
  id: string;
  label: string;
  shortcut?: string;
  category: 'View' | 'Action';
}

const COMMANDS: Command[] = [
  { id: 'view:chat', label: 'AI Chat', category: 'View' },
  { id: 'view:search', label: 'Search in Folder', shortcut: 'Ctrl+Shift+F', category: 'View' },
  { id: 'view:editor', label: 'Explorer', shortcut: 'Ctrl+Shift+E', category: 'View' },
  { id: 'view:terminal', label: 'Terminal', shortcut: 'Ctrl+`', category: 'View' },
  { id: 'view:extensions', label: 'Extensions', shortcut: 'Ctrl+Shift+X', category: 'View' },
  { id: 'view:git', label: 'Source Control', shortcut: 'Ctrl+Shift+G', category: 'View' },
  { id: 'view:goals', label: 'Goals', category: 'View' },
  { id: 'view:issues', label: 'Issues', category: 'View' },
  { id: 'view:plugins', label: 'Plugins', category: 'View' },
  { id: 'view:browser', label: 'Browser', category: 'View' },
  { id: 'view:archives', label: 'Archives', category: 'View' },
  { id: 'view:team', label: 'Agent Team', category: 'View' },
  { id: 'view:mobile', label: 'Mobile', category: 'View' },
  { id: 'view:discussions', label: 'Discussions', category: 'View' },
  { id: 'view:settings', label: 'Settings', shortcut: 'Ctrl+,', category: 'View' },
  { id: 'quick-open', label: 'Quick Open File', shortcut: 'Ctrl+P', category: 'Action' },
  { id: 'toggle-sidebar', label: 'Toggle Sidebar', shortcut: 'Ctrl+B', category: 'Action' },
  { id: 'shortcuts', label: 'Keyboard Shortcuts', shortcut: 'Ctrl+/', category: 'Action' },
];

function fuzzyScore(text: string, q: string): number | null {
  const t = text.toLowerCase();
  let ti = 0;
  let score = 0;
  let last = -1;
  for (const ch of q) {
    const idx = t.indexOf(ch, ti);
    if (idx === -1) return null;
    score += idx === last + 1 ? 4 : 0;
    score += idx === 0 ? 6 : 0;
    score -= Math.min(idx * 0.01, 2);
    last = idx;
    ti = idx + 1;
  }
  if (t.includes(q)) score += 12;
  return score;
}

interface Props {
  open: boolean;
  onClose: () => void;
  onCommand: (cmd: string) => void;
}

export function CommandPalette({ open, onClose, onCommand }: Props) {
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setIndex(0);
    const timer = setTimeout(() => inputRef.current?.focus(), 0);
    return () => clearTimeout(timer);
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return COMMANDS;
    const scored: Array<{ cmd: Command; score: number }> = [];
    for (const cmd of COMMANDS) {
      const score = fuzzyScore(cmd.label, q);
      if (score !== null) scored.push({ cmd, score });
    }
    scored.sort((a, b) => b.score - a.score);
    return scored.map((s) => s.cmd);
  }, [query]);

  useEffect(() => {
    if (index >= filtered.length) setIndex(Math.max(0, filtered.length - 1));
  }, [filtered.length, index]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); onClose(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const handleKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setIndex((i) => Math.min(i + 1, filtered.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const cmd = filtered[index];
      if (cmd) { onCommand(cmd.id); onClose(); }
    }
  };

  if (!open) return null;

  const groups: Record<string, Command[]> = {};
  for (const cmd of filtered) {
    if (!groups[cmd.category]) groups[cmd.category] = [];
    groups[cmd.category].push(cmd);
  }
  let flatIndex = 0;

  return (
    <div className="cmd-overlay" onClick={onClose}>
      <div
        className="cmd-card"
        role="dialog"
        aria-modal="true"
        aria-label="Command Palette"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="cmd-input-wrap">
          <input
            ref={inputRef}
            className="cmd-input"
            placeholder="Type a command…"
            value={query}
            onChange={(e) => { setQuery(e.target.value); setIndex(0); }}
            onKeyDown={handleKey}
          />
          <button className="cmd-close" onClick={onClose} title="Close (Esc)">
            <X size={14} />
          </button>
        </div>
        <div className="cmd-list">
          {filtered.length === 0 && (
            <div className="cmd-empty">No matching commands.</div>
          )}
          {Object.entries(groups).map(([category, cmds]) => (
            <div key={category} className="cmd-group">
              <div className="cmd-group-title">{category}</div>
              {cmds.map((cmd) => {
                const i = flatIndex++;
                return (
                  <button
                    key={cmd.id}
                    className={`cmd-item ${i === index ? 'active' : ''}`}
                    onClick={() => { onCommand(cmd.id); onClose(); }}
                    onMouseEnter={() => setIndex(i)}
                  >
                    <span className="cmd-item-label">{cmd.label}</span>
                    {cmd.shortcut && <span className="cmd-item-shortcut">{cmd.shortcut}</span>}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
        <div className="cmd-foot">
          <kbd>↑↓</kbd> navigate · <kbd>↵</kbd> run · <kbd>esc</kbd> close
        </div>
      </div>
    </div>
  );
}
