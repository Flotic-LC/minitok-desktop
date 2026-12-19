import { normalizeBrowserUrl } from './browser.js';

const FETCH_TIMEOUT_MS = 15_000;
const SEARCH_TIMEOUT_MS = 12_000;
const MAX_FETCH_CHARS = 40_000;
const MAX_SEARCH_RESULTS = 8;
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';

export interface WebSearchHit {
  title: string;
  url: string;
  snippet: string;
}

function stripHtml(html: string): string {
  let s = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<\/(p|div|li|h[1-6]|tr|br|section|article|header|footer)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');
  s = s
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
  return s.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
}

function decodeHtmlEntities(s: string): string {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/gi, "'");
}

function isBlockedHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal')) return true;
  if (/^127\./.test(h) || /^10\./.test(h) || /^192\.168\./.test(h) || /^169\.254\./.test(h)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(h)) return true;
  if (h === '::1' || h.startsWith('fe80:') || h.startsWith('fc') || h.startsWith('fd')) return true;
  return false;
}

function resolveHttpUrl(raw: string): URL | null {
  const normalized = normalizeBrowserUrl(raw);
  if (!normalized) return null;
  try {
    const url = new URL(normalized);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    if (isBlockedHost(url.hostname)) return null;
    return url;
  } catch {
    return null;
  }
}

export async function fetchUrlText(
  rawUrl: string,
  signal?: AbortSignal,
): Promise<{ ok: boolean; output: string }> {
  const url = resolveHttpUrl(rawUrl);
  if (!url) {
    return { ok: false, output: 'Error: only public http/https URLs are allowed (localhost and private ranges blocked).' };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  const onParentAbort = () => controller.abort();
  signal?.addEventListener('abort', onParentAbort, { once: true });
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        'user-agent': USER_AGENT,
        accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,text/plain;q=0.8,*/*;q=0.5',
        'accept-language': 'en-US,en;q=0.9',
      },
    });
    if (!res.ok) {
      return { ok: false, output: `Error: HTTP ${res.status} ${res.statusText} for ${url.href}` };
    }
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (contentType && !/text\/|html|xml|json|markdown/.test(contentType) && !contentType.includes('plain')) {
      return { ok: false, output: `Error: unsupported content-type "${contentType}" for ${url.href}` };
    }
    const raw = await res.text();
    const finalUrl = res.url || url.href;
    const text = /html|xml/.test(contentType) || /^\s*<!doctype html|^\s*<html/i.test(raw)
      ? stripHtml(raw)
      : raw;
    const capped = text.length > MAX_FETCH_CHARS
      ? `${text.slice(0, MAX_FETCH_CHARS)}\n... [truncated ${text.length - MAX_FETCH_CHARS} chars]`
      : text;
    if (!capped.trim()) {
      return { ok: true, output: `URL: ${finalUrl}\n(empty body)` };
    }
    return { ok: true, output: `URL: ${finalUrl}\n\n${capped}` };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return { ok: false, output: `Error: fetch timed out or aborted for ${url.href}` };
    }
    return { ok: false, output: `Error: ${err instanceof Error ? err.message : String(err)}` };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onParentAbort);
  }
}

function parseDdgHtml(html: string): WebSearchHit[] {
  const hits: WebSearchHit[] = [];
  const linkRe =
    /<a[^>]+class="[^"]*result__a[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
  const snippetRe =
    /<a[^>]+class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/a>|<td[^>]+class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/td>/gi;
  const snippets: string[] = [];
  let sm: RegExpExecArray | null;
  while ((sm = snippetRe.exec(html)) && snippets.length < MAX_SEARCH_RESULTS * 2) {
    snippets.push(stripHtml(decodeHtmlEntities((sm[1] || sm[2] || '').replace(/<[^>]+>/g, ' '))).slice(0, 300));
  }
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = linkRe.exec(html)) && i < MAX_SEARCH_RESULTS) {
    let href = decodeHtmlEntities(m[1] || '');
    if (href.startsWith('//')) href = `https:${href}`;
    // DDG redirects: //duckduckgo.com/l/?uddg=<encoded>
    const uddg = /[?&]uddg=([^&]+)/.exec(href);
    if (uddg) {
      try { href = decodeURIComponent(uddg[1]); } catch { /* keep raw */ }
    }
    if (!/^https?:\/\//i.test(href)) continue;
    try {
      const u = new URL(href);
      if (isBlockedHost(u.hostname)) continue;
    } catch { continue; }
    const title = stripHtml(decodeHtmlEntities(m[2] || '')).trim();
    if (!title) continue;
    hits.push({ title, url: href, snippet: snippets[i] || '' });
    i += 1;
  }
  if (hits.length === 0) {
    // Fallback: any external result links
    const anyRe = /<a[^>]+href="(https?:\/\/[^"]+)"[^>]*>([\s\S]{5,200}?)<\/a>/gi;
    while ((m = anyRe.exec(html)) && hits.length < MAX_SEARCH_RESULTS) {
      const href = decodeHtmlEntities(m[1]);
      if (/duckduckgo\.com|google\.|bing\./i.test(href)) continue;
      try {
        const u = new URL(href);
        if (isBlockedHost(u.hostname)) continue;
      } catch { continue; }
      const title = stripHtml(decodeHtmlEntities(m[2] || '')).trim();
      if (!title || title.length < 4) continue;
      hits.push({ title, url: href, snippet: '' });
    }
  }
  return hits;
}

function parseBingHtml(html: string): WebSearchHit[] {
  const hits: WebSearchHit[] = [];
  const algoRe = /<li[^>]+class="[^"]*b_algo[^"]*"[^>]*>([\s\S]*?)<\/li>/gi;
  let am: RegExpExecArray | null;
  while ((am = algoRe.exec(html)) && hits.length < MAX_SEARCH_RESULTS) {
    const block = am[1];
    const linkM = /<a[^>]+href="(https?:\/\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/i.exec(block);
    if (!linkM) continue;
    let href = decodeHtmlEntities(linkM[1]);
    const title = stripHtml(decodeHtmlEntities(linkM[2])).trim();
    if (!title) continue;
    try {
      const u = new URL(href);
      if (isBlockedHost(u.hostname)) continue;
    } catch { continue; }
    const snippetM = /<p[^>]*>([\s\S]*?)<\/p>/i.exec(block);
    const snippet = snippetM ? stripHtml(decodeHtmlEntities(snippetM[1])).slice(0, 300) : '';
    hits.push({ title, url: href, snippet });
  }
  return hits;
}

export async function webSearch(
  query: string,
  signal?: AbortSignal,
): Promise<{ ok: boolean; output: string }> {
  const q = (query ?? '').trim();
  if (!q) return { ok: false, output: 'Error: query required' };
  if (q.length > 400) return { ok: false, output: 'Error: query too long (max 400 chars)' };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SEARCH_TIMEOUT_MS);
  const onParentAbort = () => controller.abort();
  signal?.addEventListener('abort', onParentAbort, { once: true });
  try {
    let hits: WebSearchHit[] = [];
    try {
      const endpoint = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(q)}`;
      const res = await fetch(endpoint, {
        signal: controller.signal,
        redirect: 'follow',
        headers: {
          'user-agent': USER_AGENT,
          accept: 'text/html,application/xhtml+xml',
          'accept-language': 'en-US,en;q=0.9',
        },
      });
      if (res.ok) {
        const html = await res.text();
        hits = parseDdgHtml(html);
      }
    } catch {
      /* DDG failed, try Bing */
    }
    if (hits.length === 0) {
      try {
        const bingRes = await fetch(`https://www.bing.com/search?q=${encodeURIComponent(q)}&setlang=en`, {
          signal: controller.signal,
          redirect: 'follow',
          headers: {
            'user-agent': USER_AGENT,
            accept: 'text/html',
            'accept-language': 'en-US,en;q=0.9',
          },
        });
        if (bingRes.ok) {
          const bingHtml = await bingRes.text();
          hits = parseBingHtml(bingHtml);
        }
      } catch {
        /* Bing also failed */
      }
    }
    if (hits.length === 0) {
      return {
        ok: true,
        output: `No results for: ${q}\n(If this persists, open a known docs URL with fetch_url instead.)`,
      };
    }
    const lines = hits.map(
      (h, i) =>
        `${i + 1}. ${h.title}\n   ${h.url}${h.snippet ? `\n   ${h.snippet}` : ''}`,
    );
    return {
      ok: true,
      output: `Results for: ${q}\n\n${lines.join('\n\n')}\n\nUse fetch_url on the most relevant URL to pull full text into context.`,
    };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return { ok: false, output: 'Error: search timed out or aborted' };
    }
    return { ok: false, output: `Error: ${err instanceof Error ? err.message : String(err)}` };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onParentAbort);
  }
}
