import { useEffect, useState } from 'react';
import { X } from 'lucide-react';

export const PREVIEW_EVENT = 'minitok:preview-file';

export function dispatchFilePreview(path: string): void {
  window.dispatchEvent(new CustomEvent(PREVIEW_EVENT, { detail: { path } }));
}

export function FilePreview() {
  const [path, setPath] = useState<string | null>(null);
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [text, setText] = useState<string | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const handler = (e: Event) => {
      const p = (e as CustomEvent<{ path?: string }>).detail?.path;
      if (p) setPath(p);
    };
    window.addEventListener(PREVIEW_EVENT, handler);
    return () => window.removeEventListener(PREVIEW_EVENT, handler);
  }, []);

  useEffect(() => {
    if (!path) return;
    setDataUrl(null);
    setText(null);
    setError('');
    let cancelled = false;
    void (async () => {
      const kind = await window.minitok.filePreview.resolvePathKind(path);
      if (cancelled) return;
      if (kind.kind === 'image') {
        const r = await window.minitok.filePreview.readImage(path);
        if (!cancelled) {
          if (r.ok && r.dataUrl) setDataUrl(r.dataUrl);
          else setError(r.error ?? '이미지를 읽을 수 없습니다');
        }
      } else if (kind.kind === 'text') {
        const r = await window.minitok.filePreview.readText(path);
        if (!cancelled) {
          if (r.ok && r.text != null) setText(r.truncated ? `${r.text}\n… (truncated)` : r.text);
          else setError(r.error ?? '파일을 읽을 수 없습니다');
        }
      } else if (kind.kind === 'binary') {
        setError('미리보기를 지원하지 않는 파일 형식입니다');
      } else {
        setError('파일을 찾을 수 없습니다');
      }
    })();
    return () => { cancelled = true; };
  }, [path]);

  if (!path) return null;
  const name = path.split(/[\\/]/).pop() ?? path;

  return (
    <div className="file-preview-overlay" role="dialog" aria-modal="true" aria-label={`Preview ${name}`}>
      <div className="file-preview-card">
        <div className="file-preview-header">
          <span className="file-preview-name" title={path}>{name}</span>
          <button type="button" className="file-preview-close" onClick={() => setPath(null)} aria-label="Close preview">
            <X size={14} />
          </button>
        </div>
        <div className="file-preview-body">
          {dataUrl && <img src={dataUrl} alt={name} className="file-preview-image" />}
          {text != null && <pre className="file-preview-text">{text}</pre>}
          {error && <div className="file-preview-error">{error}</div>}
          {!dataUrl && text == null && !error && <div className="file-preview-loading">불러오는 중…</div>}
        </div>
      </div>
    </div>
  );
}
