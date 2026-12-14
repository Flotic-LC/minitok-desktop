import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Search, FolderOpen, CaseSensitive, Regex, X, ChevronDown, ChevronRight, FileCode2 } from 'lucide-react';
import { Select } from '../ui/Select';

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function highlightText(text: string, query: string, caseSensitive: boolean, regex: boolean): ReactNode {
  const q = query.trim();
  if (!q) return text;
  let re: RegExp;
  try {
    re = new RegExp(regex ? q : escapeRegExp(q), caseSensitive ? 'g' : 'gi');
  } catch {
    return text;
  }
  const parts: ReactNode[] = [];
  let last = 0;
  let match: RegExpExecArray | null;
  let guard = 0;
  while ((match = re.exec(text)) !== null && guard++ < 50) {
    if (match.index > last) parts.push(text.slice(last, match.index));
    parts.push(<mark key={parts.length} className="search-hit">{match[0]}</mark>);
    last = match.index + match[0].length;
    if (match[0].length === 0) re.lastIndex += 1;
  }
  if (parts.length === 0) return text;
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

interface Props {
  focusToken?: number;
  onOpenFile: () => void;
}

export function SearchPanel({ focusToken = 0, onOpenFile }: Props) {
  const [root, setRoot] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [result, setResult] = useState<SearchResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [regex, setRegex] = useState(false);
  const [scope, setScope] = useState<'active' | 'all'>('active');
  const [contextLines, setContextLines] = useState(1);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (focusToken > 0) inputRef.current?.focus();
  }, [focusToken]);

  useEffect(() => {
    void window.minitok.fs.getWorkspace()
      .then((w) => setRoot(w.active))
      .catch(() => {});
  }, []);

  const pickFolder = async () => {
    const picked = await window.minitok.fs.selectDirectory();
    if (picked) {
      const res = await window.minitok.fs.setWorkspace(picked);
      if (res.state) setRoot(res.state.active);
    }
  };

  const run = useCallback(async () => {
    if (!root || !query.trim() || busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await window.minitok.search.query({ query, limit: 100, caseSensitive, regex, scope, contextLines });
      setResult(res);
      setExpanded(new Set(res.files.map(f => f.path)));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }, [root, query, busy, caseSensitive, regex, scope, contextLines]);

  const openAt = (filePath: string, line?: number) => {
    void window.minitok.fs.openFile(filePath, line).then((res) => {
      if (res.tooLarge) {
        setError(`File too large to open (${Math.round((res.size ?? 0) / 1024 / 1024)} MB > 2 MB)`);
        return;
      }
      onOpenFile();
    });
  };

  const toggleExpanded = (path: string) => {
    setExpanded(prev => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  const clearQuery = () => {
    setQuery('');
    inputRef.current?.focus();
  };

  const totalMatches = result?.files.reduce((sum, f) => sum + f.matches.length, 0) ?? 0;

  return (
    <div className="search-panel">
      <div className="search-toolbar">
        <div className="search-input-wrap">
          <Search size={14} className="search-input-icon" />
          <input
            ref={inputRef}
            className="search-input"
            placeholder={root ? 'Search in files…' : 'Open a folder first'}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void run();
              if (e.key === 'Escape') clearQuery();
            }}
            disabled={!root}
          />
          {query && (
            <button className="search-clear" onClick={clearQuery} title="Clear">
              <X size={14} />
            </button>
          )}
        </div>
        <div className="search-options">
          <button
            className={`search-toggle ${caseSensitive ? 'active' : ''}`}
            onClick={() => setCaseSensitive(v => !v)}
            title="Match Case (Aa)"
          >
            <CaseSensitive size={14} />
          </button>
          <button
            className={`search-toggle ${regex ? 'active' : ''}`}
            onClick={() => setRegex(v => !v)}
            title="Use Regular Expression (.*)"
          >
            <Regex size={14} />
          </button>
          <Select
            className="search-scope"
            value={scope}
            onChange={(v) => setScope(v as 'active' | 'all')}
            title="Search scope"
            aria-label="Search scope"
            options={[
              { value: 'active', label: 'Active Root' },
              { value: 'all', label: 'All Roots' },
            ]}
          />
          <Select
            className="search-context"
            value={String(contextLines)}
            onChange={(v) => setContextLines(Number(v))}
            title="Context lines around matches"
            aria-label="Context lines"
            options={[
              { value: '0', label: 'No context' },
              { value: '1', label: '±1 line' },
              { value: '2', label: '±2 lines' },
              { value: '3', label: '±3 lines' },
            ]}
          />
          <button
            className="search-folder-btn"
            onClick={() => void pickFolder()}
            title="Change search folder"
            disabled={busy}
          >
            <FolderOpen size={14} />
          </button>
        </div>
      </div>

      {error && (
        <div className="search-banner search-banner--error">
          <span className="search-banner-icon">⚠</span>
          <span>{error}</span>
        </div>
      )}

      {result && (
        <div className="search-summary">
          <span className="search-summary-count">
            <strong>{totalMatches}</strong> {totalMatches === 1 ? 'match' : 'matches'} in <strong>{result.files.length}</strong> {result.files.length === 1 ? 'file' : 'files'}
          </span>
          <span className="search-summary-meta">
            {result.scanned.toLocaleString()} scanned · {result.elapsedMs}ms
            {result.roots && result.roots.length > 1 && ` · ${result.roots.length} roots`}
            {result.truncated && <span className="search-truncated"> (truncated)</span>}
          </span>
        </div>
      )}

      <div className="search-results">
        {result?.files.map((file) => {
          const isExpanded = expanded.has(file.path);
          return (
            <div key={file.path} className="search-file">
              <button
                className="search-file-head"
                onClick={() => toggleExpanded(file.path)}
              >
                {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                <FileCode2 size={14} className="search-file-icon" />
                <span className="search-file-name">{file.name}</span>
                <span className="search-file-path">{file.path}</span>
                <span className="search-file-count">{file.matches.length}</span>
              </button>
              {isExpanded && (
                <div className="search-file-body">
                  {file.matches.map((m, idx) => (
                    <div key={idx} className="search-match-group">
                      {m.contextBefore.map((ctx, ci) => (
                        <div key={`b${ci}`} className="search-context-line">
                          <span className="search-line">{m.line - m.contextBefore.length + ci}</span>
                          <span className="search-text">{ctx}</span>
                        </div>
                      ))}
                      <button
                        className="search-match"
                        onClick={() => openAt(file.path, m.line > 0 ? m.line : undefined)}
                      >
                        <span className="search-line search-line--active">{m.line > 0 ? m.line : '·'}</span>
                        <span className="search-text">{highlightText(m.text, query, caseSensitive, regex)}</span>
                      </button>
                      {m.contextAfter.map((ctx, ci) => (
                        <div key={`a${ci}`} className="search-context-line">
                          <span className="search-line">{m.line + ci + 1}</span>
                          <span className="search-text">{ctx}</span>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}

        {!result && root && (
          <div className="search-empty">
            <Search size={32} className="search-empty-icon" />
            <div className="search-empty-title">Search your workspace</div>
            <div className="search-empty-hint">Type a query above and press <kbd>Enter</kbd></div>
            <div className="search-empty-shortcuts">
              <span><kbd>Ctrl+Shift+F</kbd> Focus search</span>
              <span><kbd>Aa</kbd> Case sensitive</span>
              <span><kbd>.*</kbd> Regex</span>
            </div>
          </div>
        )}

        {!root && (
          <div className="search-empty">
            <FolderOpen size={32} className="search-empty-icon" />
            <div className="search-empty-title">No folder opened</div>
            <div className="search-empty-hint">Open a folder to start searching</div>
            <button className="primary search-empty-btn" onClick={() => void pickFolder()}>
              <FolderOpen size={14} />
              Open Folder
            </button>
          </div>
        )}

        {busy && (
          <div className="search-loading">
            <div className="search-loading-spinner" />
            <span>Searching…</span>
          </div>
        )}
      </div>
    </div>
  );
}
