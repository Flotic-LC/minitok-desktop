import { useEffect, useRef, useState } from 'react';
import Editor, { DiffEditor, OnMount } from '@monaco-editor/react';
import { X, Save, FileDiff, RotateCcw, FileText, Layers } from 'lucide-react';
import { onOpenDiff, openDiff } from '../../lib/diffBus';
import { docKindOfPath } from '../../lib/docKind';
import { dispatchFilePreview } from '../FilePreview';
import { DocViewer } from './DocViewer';

interface OpenFile {
  path: string;
  name: string;
  content: string;
  language: string;
  modified: boolean;
  line?: number;
}

interface DiffTab {
  id: string;
  path: string;
  name: string;
  language: string;
  original: string;
  modified: string;
}

interface DocTab {
  id: string;
  path: string;
  name: string;
  kind: DocKind;
}

const LANGUAGE_MAP: Record<string, string> = {
  ts: 'typescript', tsx: 'typescript',
  js: 'javascript', jsx: 'javascript', mjs: 'javascript', cjs: 'javascript',
  json: 'json', md: 'markdown', py: 'python', rs: 'rust',
  toml: 'toml', yml: 'yaml', yaml: 'yaml',
  css: 'css', html: 'html', sh: 'shell', bash: 'shell',
  txt: 'plaintext', log: 'plaintext',
};

function fileMeta(filePath: string): { name: string; language: string } {
  const name = filePath.split(/[\\/]/).pop() || 'untitled';
  const ext = name.split('.').pop()?.toLowerCase() || '';
  return { name, language: LANGUAGE_MAP[ext] || 'plaintext' };
}

const monacoTheme = () =>
  (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: light)').matches)
    ? 'minitok-light'
    : 'minitok-dark';

export function EditorPanel() {
  const [openFiles, setOpenFiles] = useState<OpenFile[]>([]);
  const [activeFile, setActiveFile] = useState<string | null>(null);
  const [saveError, setSaveError] = useState('');
  const [hydrated, setHydrated] = useState(false);
  const [mountTick, setMountTick] = useState(0);
  const [editorTheme, setEditorTheme] = useState(monacoTheme);
  const editorRef = useRef<Parameters<OnMount>[0] | null>(null);
  const decoRef = useRef<ReturnType<Parameters<OnMount>[0]['createDecorationsCollection']> | null>(null);
  const [diffTabs, setDiffTabs] = useState<DiffTab[]>([]);
  const [activeDiff, setActiveDiff] = useState<string | null>(null);
  const [diffStatus, setDiffStatus] = useState('');
  const [sideBySide, setSideBySide] = useState(false);
  const [docTabs, setDocTabs] = useState<DocTab[]>([]);
  const [activeDoc, setActiveDoc] = useState<string | null>(null);
  const [hunks, setHunks] = useState<DiffHunk[] | null>(null);
  const [hunksOpen, setHunksOpen] = useState(false);
  const [hunkBusy, setHunkBusy] = useState(false);
  const [hunkStatus, setHunkStatus] = useState('');

  useEffect(() => {
    void (async () => {
      try {
        const session = await window.minitok.editor.getSession();
        const loaded: OpenFile[] = [];
        const docs: DocTab[] = [];
        for (const path of session.files) {
          const kind = docKindOfPath(path);
          if (kind) {
            const meta = fileMeta(path);
            docs.push({ id: `doc:${path}`, path, name: meta.name, kind });
            continue;
          }
          try {
            const content = await window.minitok.fs.readFile(path);
            loaded.push({ path, ...fileMeta(path), content, modified: false });
          } catch {
            /* file missing or too large */
          }
        }
        setOpenFiles(loaded);
        setDocTabs(docs);
        if (session.active && docs.some(d => d.path === session.active)) {
          setActiveDoc(`doc:${session.active}`);
          setActiveFile(session.active);
        } else if (session.active && loaded.some(f => f.path === session.active)) {
          setActiveFile(session.active);
        } else if (loaded.length > 0) {
          setActiveFile(loaded[0].path);
        }
      } finally {
        setHydrated(true);
      }
    })();
  }, []);

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<{ path?: string }>).detail;
      if (detail && detail.path) {
        window.minitok.fs.openFile(detail.path).catch(() => { /* ignore */ });
      }
    };
    window.addEventListener('minitok:open-file', handler);
    return () => window.removeEventListener('minitok:open-file', handler);
  }, []);

  useEffect(() => {
    const unsubscribe = window.minitok.fs.onFileOpened((file) => {
      const kind = docKindOfPath(file.path);
      if (kind) {
        const meta = fileMeta(file.path);
        const id = `doc:${file.path}`;
        setDocTabs(prev => (prev.some(t => t.id === id) ? prev : [...prev, { id, path: file.path, name: meta.name, kind }]));
        setActiveDoc(id);
        setActiveDiff(null);
        setSaveError('');
        return;
      }
      if (/\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(file.path)) {
        dispatchFilePreview(file.path);
        return;
      }
      const targetLine = typeof file.line === 'number' && file.line > 0 ? file.line : undefined;
      setOpenFiles(prev => {
        const existing = prev.find(f => f.path === file.path);
        if (!existing) {
          return [...prev, { path: file.path, ...fileMeta(file.path), content: file.content, modified: false, line: targetLine }];
        }
        if (targetLine) {
          return prev.map(f => f.path === file.path ? { ...f, line: targetLine } : f);
        }
        return prev;
      });
      setActiveFile(file.path);
      setActiveDiff(null);
      setActiveDoc(null);
      setSaveError('');
    });
    return unsubscribe;
  }, []);

  useEffect(() => onOpenDiff((path) => {
    void (async () => {
      try {
        const [head, modified] = await Promise.all([
          window.minitok.git.fileAtHead(path),
          window.minitok.fs.readFile(path),
        ]);
        const meta = fileMeta(path);
        const id = `diff:${path}`;
        const tab: DiffTab = {
          id,
          path,
          name: meta.name,
          language: meta.language,
          original: head.existsAtHead ? head.original : '',
          modified,
        };
        setDiffTabs((prev) => (prev.some((t) => t.id === id) ? prev.map((t) => (t.id === id ? tab : t)) : [...prev, tab]));
        setActiveDiff(id);
        setDiffStatus(head.existsAtHead ? '' : 'New file — not in HEAD');
        setHunks(null);
        setHunksOpen(false);
        setHunkStatus('');
        setSaveError('');
      } catch (err) {
        setSaveError(err instanceof Error ? err.message : String(err));
      }
    })();
  }), []);

  useEffect(() => {
    if (!hydrated) return;
    const timer = setTimeout(() => {
      void window.minitok.editor.setSession({
        files: openFiles.map(f => f.path),
        active: activeFile,
      });
    }, 400);
    return () => clearTimeout(timer);
  }, [hydrated, openFiles, activeFile]);

  useEffect(() => {
    const file = openFiles.find(f => f.path === activeFile);
    const editor = editorRef.current;
    if (!file?.line || !editor) return;
    const line = file.line;
    editor.revealLineInCenter(line);
    editor.setPosition({ lineNumber: line, column: 1 });
    editor.focus();
    decoRef.current?.set([{
      range: { startLineNumber: line, startColumn: 1, endLineNumber: line, endColumn: 1 },
      options: { isWholeLine: true, className: 'line-highlight' },
    }]);
    setOpenFiles(prev => prev.map(f => f.path === file.path ? { ...f, line: undefined } : f));
  }, [activeFile, openFiles, mountTick]);

  const saveFile = async (path: string) => {
    const file = openFiles.find(f => f.path === path);
    if (!file) return;
    try {
      await window.minitok.fs.saveFile(path, file.content);
      setOpenFiles(prev => prev.map(f => f.path === path ? { ...f, modified: false } : f));
      setSaveError('');
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : String(err));
    }
  };

  const saveRef = useRef(saveFile);
  saveRef.current = saveFile;

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (activeFile && !activeDiff && !activeDoc) void saveRef.current(activeFile);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [activeFile, activeDiff, activeDoc]);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    const sync = () => setEditorTheme(mq.matches ? 'minitok-light' : 'minitok-dark');
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const handleMount: OnMount = (editor) => {
    editorRef.current = editor;
    decoRef.current = editor.createDecorationsCollection();
    setMountTick(t => t + 1);
  };

  const closeFile = (path: string) => {
    setOpenFiles(prev => {
      const newFiles = prev.filter(f => f.path !== path);
      if (activeFile === path) {
        setActiveFile(newFiles.length > 0 ? newFiles[newFiles.length - 1].path : null);
      }
      return newFiles;
    });
  };

  const closeDiff = (id: string) => {
    setDiffTabs(prev => prev.filter(t => t.id !== id));
    if (activeDiff === id) setActiveDiff(null);
  };

  const closeDoc = (id: string) => {
    setDocTabs(prev => prev.filter(t => t.id !== id));
    if (activeDoc === id) setActiveDoc(null);
  };

  const revertDiff = async (tab: DiffTab) => {
    if (!window.confirm(`Revert "${tab.name}" to HEAD? All local changes to this file will be discarded.`)) return;
    try {
      const res = await window.minitok.git.revertFile(tab.path);
      if (!res.ok) {
        setSaveError(res.output);
        return;
      }
      const modified = await window.minitok.fs.readFile(tab.path).catch(() => '');
      setDiffTabs(prev => prev.map(t => (t.id === tab.id ? { ...t, modified } : t)));
      setOpenFiles(prev => prev.map(f => (f.path === tab.path ? { ...f, content: modified, modified: false } : f)));
      setDiffStatus('Reverted to HEAD');
      setSaveError('');
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleEditorChange = (value: string | undefined) => {
    if (value !== undefined && activeFile) {
      setOpenFiles(prev => prev.map(f =>
        f.path === activeFile ? { ...f, content: value, modified: true } : f
      ));
    }
  };

  const currentFile = openFiles.find(f => f.path === activeFile);
  const currentDiff = diffTabs.find(t => t.id === activeDiff) ?? null;
  const currentDoc = docTabs.find(t => t.id === activeDoc) ?? null;

  const loadHunks = async (path: string) => {
    try {
      setHunks(await window.minitok.git.hunks(path, false));
    } catch (err) {
      setHunkStatus(err instanceof Error ? err.message : String(err));
    }
  };

  const toggleHunks = async () => {
    if (!currentDiff) return;
    const next = !hunksOpen;
    setHunksOpen(next);
    if (next && hunks === null) await loadHunks(currentDiff.path);
  };

  const applyHunkAction = async (index: number, action: 'stage' | 'revert') => {
    if (!currentDiff || hunkBusy) return;
    if (action === 'revert' && !window.confirm('Revert this hunk? Only these lines will be discarded.')) return;
    setHunkBusy(true);
    setHunkStatus('');
    try {
      const res = await window.minitok.git.applyHunk(currentDiff.path, index, action);
      setHunkStatus(res.output);
      if (res.ok) {
        const [head, modified] = await Promise.all([
          window.minitok.git.fileAtHead(currentDiff.path),
          window.minitok.fs.readFile(currentDiff.path),
        ]);
        setDiffTabs(prev => prev.map(t => (t.id === currentDiff.id ? { ...t, original: head.existsAtHead ? head.original : '', modified } : t)));
        setOpenFiles(prev => prev.map(f => (f.path === currentDiff.path ? { ...f, content: modified } : f)));
        await loadHunks(currentDiff.path);
        window.dispatchEvent(new CustomEvent('minitok:git-changed'));
      }
    } catch (err) {
      setHunkStatus(err instanceof Error ? err.message : String(err));
    } finally {
      setHunkBusy(false);
    }
  };

  return (
    <div className="editor-panel">
      <div className="editor-tabs">
        {openFiles.map(file => (
          <div
            key={file.path}
            className={`editor-tab ${file.path === activeFile && !activeDiff && !activeDoc ? 'active' : ''} ${file.modified ? 'modified' : ''}`}
            onClick={() => { setActiveFile(file.path); setActiveDiff(null); setActiveDoc(null); }}
          >
            <span>{file.name}{file.modified && ' ●'}</span>
            <button onClick={(e) => { e.stopPropagation(); closeFile(file.path); }}>
              <X size={12} />
            </button>
          </div>
        ))}
        {diffTabs.map(tab => (
          <div
            key={tab.id}
            className={`editor-tab diff-tab ${activeDiff === tab.id ? 'active' : ''}`}
            onClick={() => { setActiveDiff(tab.id); setActiveDoc(null); }}
            title={`${tab.path} (HEAD ↔ working)`}
          >
            <span><FileDiff size={12} /> {tab.name}</span>
            <button onClick={(e) => { e.stopPropagation(); closeDiff(tab.id); }}>
              <X size={12} />
            </button>
          </div>
        ))}
        {docTabs.map(tab => (
          <div
            key={tab.id}
            className={`editor-tab doc-tab ${activeDoc === tab.id ? 'active' : ''}`}
            onClick={() => { setActiveDoc(tab.id); setActiveDiff(null); }}
            title={tab.path}
          >
            <span><FileText size={12} /> {tab.name}</span>
            <button onClick={(e) => { e.stopPropagation(); closeDoc(tab.id); }}>
              <X size={12} />
            </button>
          </div>
        ))}
        {currentFile?.modified && !activeDiff && !activeDoc && (
          <button className="save-btn" onClick={() => void saveFile(currentFile.path)} title="Save (Ctrl+S)">
            <Save size={14} />
          </button>
        )}
        {currentFile && !activeDiff && !activeDoc && (
          <button className="save-btn diff-btn" onClick={() => openDiff(currentFile.path)} title="Diff with HEAD">
            <FileDiff size={14} />
          </button>
        )}
        {saveError && <span className="editor-save-error">{saveError}</span>}
      </div>
      <div className="editor-content">
        {currentDiff ? (
          <div className="diff-view">
            <div className="diff-toolbar">
              <span className="diff-title">{currentDiff.name} · HEAD ↔ working</span>
              {diffStatus && <span className="diff-note">{diffStatus}</span>}
              <button onClick={() => setSideBySide(v => !v)}>
                {sideBySide ? 'Inline' : 'Side by side'}
              </button>
              <button onClick={() => void toggleHunks()}>
                <Layers size={12} /> Hunks{hunks ? ` (${hunks.length})` : ''}
              </button>
              <button
                className="diff-revert"
                onClick={() => void revertDiff(currentDiff)}
                title="Discard local changes to this file"
              >
                <RotateCcw size={12} /> Revert to HEAD
              </button>
            </div>
            {hunksOpen && (
              <div className="diff-hunks">
                {hunkStatus && <div className="hunk-status">{hunkStatus}</div>}
                {!hunks || hunks.length === 0 ? (
                  <div className="hunk-empty">No hunks.</div>
                ) : (
                  hunks.map((h) => {
                    const preview = h.lines.filter((l) => l.startsWith('+') || l.startsWith('-')).slice(0, 12);
                    return (
                      <div key={h.index} className="hunk-item">
                        <div className="hunk-head">
                          <span className="hunk-header">{h.header}</span>
                          <button onClick={() => void applyHunkAction(h.index, 'stage')} disabled={hunkBusy}>Stage</button>
                          <button className="hunk-revert" onClick={() => void applyHunkAction(h.index, 'revert')} disabled={hunkBusy}>Revert</button>
                        </div>
                        <pre className="hunk-lines">{preview.join('\n')}</pre>
                      </div>
                    );
                  })
                )}
              </div>
            )}
            <div className="diff-editor">
              <DiffEditor
                height="100%"
                theme={editorTheme}
                language={currentDiff.language}
                original={currentDiff.original}
                modified={currentDiff.modified}
                options={{
                  readOnly: true,
                  renderSideBySide: sideBySide,
                  minimap: { enabled: false },
                  fontSize: 13,
                  scrollBeyondLastLine: false,
                  automaticLayout: true,
                }}
              />
            </div>
          </div>
        ) : currentDoc ? (
          <DocViewer path={currentDoc.path} kind={currentDoc.kind} name={currentDoc.name} />
        ) : currentFile ? (
          <Editor
            height="100%"
            language={currentFile.language}
            value={currentFile.content}
            onChange={handleEditorChange}
            onMount={handleMount}
            theme={editorTheme}
            options={{
              minimap: { enabled: true },
              fontSize: 13,
              lineNumbers: 'on',
              scrollBeyondLastLine: false,
              automaticLayout: true,
            }}
          />
        ) : (
          <div className="editor-empty">
            <p>No file open</p>
            <p>Select a file from the explorer to edit</p>
          </div>
        )}
      </div>
    </div>
  );
}
