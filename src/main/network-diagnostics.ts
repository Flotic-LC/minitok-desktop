import { ipcMain } from 'electron';

export interface DiagTarget {
  name: string;
  url: string;
}

export interface DiagResult {
  name: string;
  url: string;
  ok: boolean;
  status?: number;
  ms: number;
  error?: string;
}

const DEFAULT_TARGETS: DiagTarget[] = [
  { name: 'DNS (example.com)', url: 'https://example.com' },
  { name: 'HTTP (httpbin)', url: 'https://httpbin.org/get' },
];

async function probe(t: DiagTarget): Promise<DiagResult> {
  const started = Date.now();
  try {
    const res = await fetch(t.url, { method: 'GET', signal: AbortSignal.timeout(8000) });
    return { name: t.name, url: t.url, ok: res.ok, status: res.status, ms: Date.now() - started };
  } catch (err) {
    return {
      name: t.name,
      url: t.url,
      ok: false,
      ms: Date.now() - started,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export function registerNetworkDiagnosticsIpc(): void {
  ipcMain.handle('network-diagnostics:run', async (_e, targets?: DiagTarget[]) => {
    const list = Array.isArray(targets) && targets.length > 0 ? targets : DEFAULT_TARGETS;
    const results = await Promise.all(list.map((t) => probe({ name: String(t.name ?? t.url), url: String(t.url) })));
    return { ok: results.some((r) => r.ok), results };
  });
}
