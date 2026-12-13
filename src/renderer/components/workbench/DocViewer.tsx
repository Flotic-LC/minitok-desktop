import { useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import * as mammoth from 'mammoth';
import ExcelJS from 'exceljs';
import { extractPptxSlides, PptxSlide } from '../../../shared/pptx';

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function sanitizeHtml(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('script, style, iframe, object, embed, link, meta').forEach((el) => el.remove());
  doc.querySelectorAll('*').forEach((el) => {
    for (const attr of Array.from(el.attributes)) {
      if (/^on/i.test(attr.name)) el.removeAttribute(attr.name);
      if (attr.name === 'href' && /^javascript:/i.test(attr.value)) el.removeAttribute('href');
    }
  });
  return doc.body.innerHTML;
}

function PdfPreview({ data }: { data: ArrayBuffer }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1.2);
  const [numPages, setNumPages] = useState(0);
  const [rendered, setRendered] = useState(0);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        setError('');
        const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(data) }).promise;
        if (cancelled) return;
        setNumPages(pdf.numPages);
        const container = containerRef.current;
        if (!container) return;
        container.innerHTML = '';
        const limit = Math.min(pdf.numPages, 50);
        setRendered(limit);
        for (let i = 1; i <= limit; i++) {
          if (cancelled) return;
          const page = await pdf.getPage(i);
          const viewport = page.getViewport({ scale: zoom });
          const canvas = document.createElement('canvas');
          canvas.width = Math.floor(viewport.width);
          canvas.height = Math.floor(viewport.height);
          canvas.className = 'pdf-page';
          const context = canvas.getContext('2d');
          if (!context) continue;
          container.appendChild(canvas);
          await page.render({ canvas, canvasContext: context, viewport }).promise;
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err));
      }
    })();
    return () => { cancelled = true; };
  }, [data, zoom]);

  return (
    <div className="pdf-view">
      <div className="pdf-bar">
        <button onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.2).toFixed(2))))}>−</button>
        <span>{Math.round(zoom * 100)}%</span>
        <button onClick={() => setZoom((z) => Math.min(3, Number((z + 0.2).toFixed(2))))}>+</button>
        <span className="pdf-pages">{numPages > 0 ? `${rendered}/${numPages} pages` : 'loading…'}</span>
      </div>
      {error && <div className="doc-error">{error}</div>}
      <div className="doc-scroll pdf-scroll" ref={containerRef} />
    </div>
  );
}

function DocxPreview({ data }: { data: ArrayBuffer }) {
  const [html, setHtml] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const result = await mammoth.convertToHtml({ arrayBuffer: data });
        if (!cancelled) setHtml(sanitizeHtml(result.value));
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err));
      }
    })();
    return () => { cancelled = true; };
  }, [data]);

  if (error) return <div className="doc-error">{error}</div>;
  if (!html) return <div className="doc-empty">Rendering document…</div>;
  return (
    <div className="doc-scroll">
      <div className="docx-body" dangerouslySetInnerHTML={{ __html: html }} />
    </div>
  );
}

function cellText(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (value instanceof Date) return value.toISOString().slice(0, 19).replace('T', ' ');
  if (typeof value === 'object') {
    const v = value as {
      richText?: Array<{ text?: string }>;
      text?: string;
      result?: unknown;
      hyperlink?: string;
      formula?: string;
    };
    if (Array.isArray(v.richText)) return v.richText.map((r) => r.text ?? '').join('');
    if (v.text) return v.text;
    if (v.result !== undefined && v.result !== null) return String(v.result);
    if (v.hyperlink) return v.hyperlink;
    if (v.formula) return `=${v.formula}`;
  }
  return '';
}

function XlsxPreview({ data }: { data: ArrayBuffer }) {
  const [sheets, setSheets] = useState<Array<{ name: string; rows: string[][] }>>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const workbook = new ExcelJS.Workbook();
        await (workbook.xlsx.load as (buffer: ArrayBuffer) => Promise<unknown>)(data);
        if (cancelled) return;
        const out: Array<{ name: string; rows: string[][] }> = [];
        workbook.eachSheet((worksheet) => {
          const rows: string[][] = [];
          worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
            if (rowNumber > 200) return;
            const cells: string[] = [];
            row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
              if (colNumber > 30) return;
              cells.push(cellText(cell.value));
            });
            rows.push(cells);
          });
          out.push({ name: worksheet.name, rows });
        });
        setSheets(out.slice(0, 5));
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err));
      }
    })();
    return () => { cancelled = true; };
  }, [data]);

  if (error) return <div className="doc-error">{error}</div>;
  if (sheets.length === 0) return <div className="doc-empty">Rendering spreadsheet…</div>;
  return (
    <div className="doc-scroll xlsx-body">
      {sheets.map((sheet) => (
        <div key={sheet.name} className="xlsx-sheet">
          <div className="xlsx-sheet-name">{sheet.name}</div>
          <table className="xlsx-table">
            <tbody>
              {sheet.rows.map((row, ri) => (
                <tr key={ri}>
                  {row.map((cell, ci) => <td key={ci}>{cell}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
}

function ImagePreview({ data, name }: { data: ArrayBuffer; name: string }) {
  const url = useMemo(() => URL.createObjectURL(new Blob([data])), [data]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  return (
    <div className="doc-scroll image-body">
      <img src={url} alt={name} />
    </div>
  );
}

function PptxPreview({ data }: { data: ArrayBuffer }) {
  const [slides, setSlides] = useState<PptxSlide[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const parsed = await extractPptxSlides(data);
        if (!cancelled) setSlides(parsed);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err));
      }
    })();
    return () => { cancelled = true; };
  }, [data]);

  if (error) return <div className="doc-error">{error}</div>;
  if (slides.length === 0) return <div className="doc-empty">Rendering slides…</div>;
  return (
    <div className="doc-scroll pptx-body">
      {slides.map((slide) => (
        <div key={slide.index} className="pptx-slide">
          <div className="pptx-slide-num">Slide {slide.index}</div>
          <div className="pptx-title">{slide.texts[0] ?? ''}</div>
          {slide.texts.slice(1).map((text, i) => (
            <div key={i} className="pptx-text">{text}</div>
          ))}
          {slide.texts.length === 0 && <div className="pptx-text empty">(no text on this slide)</div>}
        </div>
      ))}
    </div>
  );
}

export function DocViewer({ path, kind, name }: { path: string; kind: DocKind; name: string }) {
  const [doc, setDoc] = useState<DocReadResult | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setDoc(null);
    setError('');
    void window.minitok.doc.read(path)
      .then((res) => { if (!cancelled) setDoc(res); })
      .catch((err) => { if (!cancelled) setError(err instanceof Error ? err.message : String(err)); });
    return () => { cancelled = true; };
  }, [path]);

  return (
    <div className="doc-viewer">
      <div className="doc-toolbar">
        <span className="doc-title">{name}</span>
        <span className="doc-meta">{kind.toUpperCase()}{doc ? ` · ${formatBytes(doc.size)}` : ''}</span>
        <button onClick={() => void window.minitok.doc.openExternal(path)} title="Open with the OS default app">
          <ExternalLink size={12} /> Open externally
        </button>
      </div>
      {error ? (
        <div className="doc-error">{error}</div>
      ) : !doc ? (
        <div className="doc-empty">Loading…</div>
      ) : doc.kind === 'pdf' ? (
        <PdfPreview data={doc.data} />
      ) : doc.kind === 'docx' ? (
        <DocxPreview data={doc.data} />
      ) : doc.kind === 'xlsx' ? (
        <XlsxPreview data={doc.data} />
      ) : doc.kind === 'image' ? (
        <ImagePreview data={doc.data} name={doc.name} />
      ) : (
        <PptxPreview data={doc.data} />
      )}
    </div>
  );
}
