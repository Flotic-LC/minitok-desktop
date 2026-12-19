import { useEffect, useMemo, useRef, useState } from 'react';
import { File } from 'lucide-react';

function fuzzyScore(path: string, q: string): number | null {
  const p = path.toLowerCase();
  let pi = 0;
  let score = 0;
  let last = -1;
  for (const ch of q) {
    const idx = p.indexOf(ch, pi);
    if (idx === -1) return null;
    score += idx === last + 1 ? 4 : 0;
    score -= Math.min(idx * 0.01, 2);
    last = idx;
    pi = idx + 1;
  }
  const base = p.split(/[\\/]/).pop() || '';
  if (base.includes(q)) score += 10;
  return score;
}

interface Props {
  open: boolean;
  onClose: () => void;
  onOpened: () => void;
}

export function QuickOpen({ open, onClose, onOpened }: Props) {
  const [root, setRoot] = useState<string | null>(null);
  const [roots, setRoots] = useState<string[]>([]);
  const [files, setFiles] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const [notice, setNotice] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setIndex(0);
    setNotice('');
    void (async () => {
      const ws = await window.minitok.fs.getWorkspace();
      setRoot(ws.active);
      const listing = await window.minitok.files.list();
      setRoots(listing.roots);
      setFiles(listing.files);
    })();
    const timer = setTimeout(() => inputRef.current?.focus(), 0);
    return () => clearTimeout(timer);
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return files.slice(0, 100);
    const scored: Array<{ file: string; score: number }> = [];
    for (const file of files) {
      const score = fuzzyScore(file, q);
      if (score !== null) scored.push({ file, score });
    }
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, 100).map((s) => s.file);
  }, [files, query]);

  if (!open) return null;

  const relative = (p: string) => {
    const candidates = roots.length > 0 ? roots : (root ? [root] : []);
    for (const r of candidates) {
      if (p.startsWith(r + '/') || p.startsWith(r + '\\')) {
        return p.slice(r.length + 1);
      }
    }
    return p;
  };

  const choose = (p: string) => {
    void window.minitok.fs.openFile(p).then((res) => {
      if (res.tooLarge) {
        setNotice('File too large to open (> 2 MB)');
        return;
      }
      onOpened();
      onClose();
    });
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setIndex((i) => Math.min(i + 1, filtered.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filtered[index]) choose(filtered[index]);
    }
  };

  return (
    <div className="quick-open-overlay" onClick={onClose}>
      <div className="quick-open" onClick={(e) => e.stopPropagation()}>
        <input
          ref={inputRef}
          className="quick-open-input"
          placeholder="Search files by name…"
          value={query}
          onChange={(e) => { setQuery(e.target.value); setIndex(0); }}
          onKeyDown={onKeyDown}
        />
        <div className="quick-open-list">
          {filtered.length === 0 && (
            <div className="quick-open-empty">
              {root ? 'No matching files.' : 'Open a folder first (Explorer).'}
            </div>
          )}
          {filtered.map((p, i) => (
            <button
              key={p}
              className={`quick-open-item ${i === index ? 'active' : ''}`}
              onMouseEnter={() => setIndex(i)}
              onClick={() => choose(p)}
            >
              <File size={12} />
              <span className="quick-open-name">{relative(p)}</span>
            </button>
          ))}
        </div>
        <div className="quick-open-hint">
          {notice ? <span style={{ color: 'var(--tint-red)' }}>{notice}</span> : 'Enter to open · Esc to close · ↑↓ to navigate'}
        </div>
      </div>
    </div>
  );
}
