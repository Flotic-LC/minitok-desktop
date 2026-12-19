"use strict";

const FETCH_TIMEOUT_MS = 15000;
const SEARCH_TIMEOUT_MS = 12000;
const MAX_FETCH_CHARS = 40000;
const MAX_SEARCH_RESULTS = 8;
const MAX_FETCH_URLS = 3;
const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36";

function stripHtml(html) {
  let s = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<\/(p|div|li|h[1-6]|tr|br|section|article|header|footer)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  s = s
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
  return s.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
}

function decodeHtmlEntities(s) {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/gi, "'");
}

function isBlockedHost(hostname) {
  const h = String(hostname || "").toLowerCase();
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal")) return true;
  if (/^127\./.test(h) || /^10\./.test(h) || /^192\.168\./.test(h) || /^169\.254\./.test(h)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(h)) return true;
  if (h === "::1" || h.startsWith("fe80:") || h.startsWith("fc") || h.startsWith("fd")) return true;
  return false;
}

function normalizeHttpUrl(raw) {
  const value = String(raw || "").trim();
  if (!value) return null;
  let candidate = value;
  if (/^https?:\/\/[^\s]+$/i.test(candidate)) {
    // keep as-is
  } else if (/^localhost(:\d+)?([/?#].*)?$/i.test(candidate)) {
    candidate = `http://${candidate}`;
  } else if (/^[a-z][a-z0-9+.-]*:/i.test(candidate)) {
    return null;
  } else if (/^[\w-]+(\.[\w-]+)+([/?#].*)?$/i.test(candidate)) {
    candidate = `https://${candidate}`;
  } else {
    return null;
  }
  try {
    const url = new URL(candidate);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (isBlockedHost(url.hostname)) return null;
    return url;
  } catch {
    return null;
  }
}

function withTimeout(signal, ms) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  const onParent = () => controller.abort();
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener("abort", onParent, { once: true });
  }
  return {
    signal: controller.signal,
    cleanup() {
      clearTimeout(timer);
      if (signal) signal.removeEventListener("abort", onParent);
    },
  };
}

async function fetchUrlText(rawUrl, signal) {
  const url = normalizeHttpUrl(rawUrl);
  if (!url) {
    return { ok: false, output: "Error: only public http/https URLs are allowed (localhost and private ranges blocked)." };
  }
  const gate = withTimeout(signal, FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: gate.signal,
      redirect: "follow",
      headers: {
        "user-agent": USER_AGENT,
        accept: "text/html,application/xhtml+xml,application/xml;q=0.9,text/plain;q=0.8,*/*;q=0.5",
        "accept-language": "en-US,en;q=0.9",
      },
    });
    if (!res.ok) {
      return { ok: false, output: `Error: HTTP ${res.status} ${res.statusText} for ${url.href}` };
    }
    const contentType = (res.headers.get("content-type") || "").toLowerCase();
    if (contentType && !/text\/|html|xml|json|markdown/.test(contentType) && !contentType.includes("plain")) {
      return { ok: false, output: `Error: unsupported content-type "${contentType}" for ${url.href}` };
    }
    const raw = await res.text();
    const finalUrl = res.url || url.href;
    const text =
      /html|xml/.test(contentType) || /^\s*<!doctype html|^\s*<html/i.test(raw) ? stripHtml(raw) : raw;
    const capped =
      text.length > MAX_FETCH_CHARS
        ? `${text.slice(0, MAX_FETCH_CHARS)}\n... [truncated ${text.length - MAX_FETCH_CHARS} chars]`
        : text;
    if (!capped.trim()) {
      return { ok: true, output: `URL: ${finalUrl}\n(empty body)` };
    }
    return { ok: true, output: `URL: ${finalUrl}\n\n${capped}` };
  } catch (err) {
    if (err && err.name === "AbortError") {
      return { ok: false, output: `Error: fetch timed out or aborted for ${url.href}` };
    }
    return { ok: false, output: `Error: ${err && err.message ? err.message : String(err)}` };
  } finally {
    gate.cleanup();
  }
}

function parseDdgHtml(html) {
  const hits = [];
  const linkRe = /<a[^>]+class="[^"]*result__a[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
  const snippetRe =
    /<a[^>]+class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/a>|<td[^>]+class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/td>/gi;
  const snippets = [];
  let sm;
  while ((sm = snippetRe.exec(html)) && snippets.length < MAX_SEARCH_RESULTS * 2) {
    snippets.push(stripHtml(decodeHtmlEntities((sm[1] || sm[2] || "").replace(/<[^>]+>/g, " "))).slice(0, 300));
  }
  let m;
  let i = 0;
  while ((m = linkRe.exec(html)) && i < MAX_SEARCH_RESULTS) {
    let href = decodeHtmlEntities(m[1] || "");
    if (href.startsWith("//")) href = `https:${href}`;
    const uddg = /[?&]uddg=([^&]+)/.exec(href);
    if (uddg) {
      try {
        href = decodeURIComponent(uddg[1]);
      } catch {
        /* keep raw */
      }
    }
    if (!/^https?:\/\//i.test(href)) continue;
    try {
      const u = new URL(href);
      if (isBlockedHost(u.hostname)) continue;
    } catch {
      continue;
    }
    const title = stripHtml(decodeHtmlEntities(m[2] || "")).trim();
    if (!title) continue;
    hits.push({ title, url: href, snippet: snippets[i] || "" });
    i += 1;
  }
  if (hits.length === 0) {
    const anyRe = /<a[^>]+href="(https?:\/\/[^"]+)"[^>]*>([\s\S]{5,200}?)<\/a>/gi;
    while ((m = anyRe.exec(html)) && hits.length < MAX_SEARCH_RESULTS) {
      const href = decodeHtmlEntities(m[1]);
      if (/duckduckgo\.com|google\.|bing\./i.test(href)) continue;
      try {
        const u = new URL(href);
        if (isBlockedHost(u.hostname)) continue;
      } catch {
        continue;
      }
      const title = stripHtml(decodeHtmlEntities(m[2] || "")).trim();
      if (!title || title.length < 4) continue;
      hits.push({ title, url: href, snippet: "" });
    }
  }
  return hits;
}

function parseBingHtml(html) {
  const hits = [];
  const algoRe = /<li[^>]+class="[^"]*b_algo[^"]*"[^>]*>([\s\S]*?)<\/li>/gi;
  let am;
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
    } catch {
      continue;
    }
    const snippetM = /<p[^>]*>([\s\S]*?)<\/p>/i.exec(block);
    const snippet = snippetM ? stripHtml(decodeHtmlEntities(snippetM[1])).slice(0, 300) : "";
    hits.push({ title, url: href, snippet });
  }
  return hits;
}

async function webSearch(query, signal) {
  const q = String(query || "").trim();
  if (!q) return { ok: false, output: "Error: query required" };
  if (q.length > 400) return { ok: false, output: "Error: query too long (max 400 chars)" };
  const gate = withTimeout(signal, SEARCH_TIMEOUT_MS);
  try {
    let hits = [];
    try {
      const endpoint = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(q)}`;
      const res = await fetch(endpoint, {
        signal: gate.signal,
        redirect: "follow",
        headers: {
          "user-agent": USER_AGENT,
          accept: "text/html,application/xhtml+xml",
          "accept-language": "en-US,en;q=0.9",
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
          signal: gate.signal,
          redirect: "follow",
          headers: {
            "user-agent": USER_AGENT,
            accept: "text/html",
            "accept-language": "en-US,en;q=0.9",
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
      (h, idx) => `${idx + 1}. ${h.title}\n   ${h.url}${h.snippet ? `\n   ${h.snippet}` : ""}`,
    );
    return {
      ok: true,
      output: `Results for: ${q}\n\n${lines.join("\n\n")}\n\nUse fetch_url on the most relevant URL to pull full text into context.`,
    };
  } catch (err) {
    if (err && err.name === "AbortError") {
      return { ok: false, output: "Error: search timed out or aborted" };
    }
    return { ok: false, output: `Error: ${err && err.message ? err.message : String(err)}` };
  } finally {
    gate.cleanup();
  }
}

/**
 * Absorb web context for the intel phase: one keyless search + top public fetches.
 * Returns a markdown block suitable for prompt injection, or empty string on failure.
 */
async function gatherWebContext(task, signal) {
  const query = String(task || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 240);
  if (!query) return "";

  const search = await webSearch(query, signal);
  if (!search.ok || !search.output) return "";

  const urls = [];
  const urlRe = /https?:\/\/[^\s<>"')\]]+/gi;
  let m;
  while ((m = urlRe.exec(search.output)) && urls.length < MAX_FETCH_URLS) {
    const u = m[0].replace(/[.,;:!?]+$/, "");
    try {
      const parsed = new URL(u);
      if (isBlockedHost(parsed.hostname)) continue;
      if (urls.includes(u)) continue;
      urls.push(u);
    } catch {
      /* skip */
    }
  }

  const parts = [`### Web absorption (auto)\n\n${search.output}`];
  for (const url of urls) {
    const fetched = await fetchUrlText(url, signal);
    if (fetched.ok) {
      parts.push(`#### Fetched\n\n${fetched.output}`);
    }
  }
  return parts.join("\n\n");
}

module.exports = {
  fetchUrlText,
  webSearch,
  gatherWebContext,
  isBlockedHost,
  stripHtml,
};
