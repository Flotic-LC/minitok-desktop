import { ipcMain, net } from 'electron';

interface LinkPreview {
  url: string;
  title?: string;
  description?: string;
  favicon?: string;
  ok: boolean;
  error?: string;
}

function absolutize(base: string, href: string): string {
  try {
    return new URL(href, base).toString();
  } catch {
    return '';
  }
}

async function fetchHtml(url: string): Promise<{ html: string; finalUrl: string }> {
  const res = await net.fetch(url, {
    redirect: 'follow',
    signal: AbortSignal.timeout(8000),
    headers: { 'user-agent': 'Mozilla/5.0 (compatible; minitok-link-preview/1.0)' },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const html = await res.text();
  return { html, finalUrl: res.url || url };
}

function extractMeta(html: string, finalUrl: string): { title?: string; description?: string; favicon?: string } {
  const get = (re: RegExp): string | undefined => {
    const m = re.exec(html);
    return m?.[1]?.trim() || undefined;
  };
  const title =
    get(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i) ??
    get(/<title[^>]*>([^<]+)<\/title>/i);
  const description =
    get(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i) ??
    get(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i);
  const icon =
    get(/<link[^>]+rel=["'][^"']*icon[^"']*["'][^>]+href=["']([^"']+)["']/i) ??
    get(/<link[^>]+href=["']([^"']+)["'][^>]+rel=["'][^"']*icon[^"']*["']/i);
  return {
    title: title ? title.slice(0, 300) : undefined,
    description: description ? description.slice(0, 500) : undefined,
    favicon: icon ? absolutize(finalUrl, icon) : undefined,
  };
}

export function registerLinkPreviewIpc(): void {
  ipcMain.handle('link-preview:get', async (_e, url: string): Promise<LinkPreview> => {
    const raw = String(url ?? '').trim();
    if (!raw) return { url: raw, ok: false, error: 'empty url' };
    let parsed: URL;
    try {
      parsed = new URL(raw.startsWith('http') ? raw : `https://${raw}`);
    } catch {
      return { url: raw, ok: false, error: 'invalid url' };
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { url: raw, ok: false, error: 'unsupported protocol' };
    }
    try {
      const { html, finalUrl } = await fetchHtml(parsed.toString());
      const meta = extractMeta(html, finalUrl);
      return { url: finalUrl, ...meta, ok: true };
    } catch (err) {
      return { url: raw, ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

  ipcMain.handle('link-preview:favicon-get', async (_e, url: string): Promise<{ ok: boolean; favicon?: string; error?: string }> => {
    const raw = String(url ?? '').trim();
    if (!raw) return { ok: false, error: 'empty url' };
    try {
      const parsed = new URL(raw.startsWith('http') ? raw : `https://${raw}`);
      const candidates = [`${parsed.origin}/favicon.ico`];
      try {
        const { html, finalUrl } = await fetchHtml(parsed.toString());
        const meta = extractMeta(html, finalUrl);
        if (meta.favicon) candidates.unshift(meta.favicon);
      } catch { /* fall back to origin favicon */ }
      for (const c of candidates) {
        try {
          const res = await net.fetch(c, { method: 'HEAD', redirect: 'follow', signal: AbortSignal.timeout(5000) });
          if (res.ok) return { ok: true, favicon: res.url || c };
        } catch { /* try next */ }
      }
      return { ok: false, error: 'favicon not found' };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });
}
