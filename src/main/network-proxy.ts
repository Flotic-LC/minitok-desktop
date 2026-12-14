import { ipcMain, session, app, net } from 'electron';
import fs from 'node:fs';
import path from 'node:path';

interface ProxyConfig {
  mode: 'system' | 'direct' | 'fixedServers' | 'pacScript';
  proxyRules?: string;
  proxyBypassRules?: string;
  pacUrl?: string;
}

const DEFAULT: ProxyConfig = { mode: 'system' };

function configPath(): string {
  return path.join(app.getPath('userData'), 'network-proxy.json');
}

function readConfig(): ProxyConfig {
  try {
    return { ...DEFAULT, ...JSON.parse(fs.readFileSync(configPath(), 'utf8')) };
  } catch {
    return { ...DEFAULT };
  }
}

function writeConfig(cfg: ProxyConfig): void {
  try {
    fs.writeFileSync(configPath(), JSON.stringify(cfg, null, 2), 'utf8');
  } catch { /* ignore */ }
}

function applyConfig(cfg: ProxyConfig): Promise<void> {
  const ses = session.defaultSession;
  if (cfg.mode === 'system') return ses.setProxy({ mode: 'system' });
  if (cfg.mode === 'direct') return ses.setProxy({ mode: 'direct' });
  if (cfg.mode === 'pacScript' && cfg.pacUrl) {
    return ses.setProxy({ mode: 'pac_script', pacScript: cfg.pacUrl });
  }
  return ses.setProxy({
    mode: 'fixed_servers',
    proxyRules: cfg.proxyRules || undefined,
    proxyBypassRules: cfg.proxyBypassRules || undefined,
  });
}

export function registerNetworkProxyIpc(): void {
  ipcMain.handle('network-proxy:get', () => readConfig());
  ipcMain.handle('network-proxy:save', async (_e, cfg: Partial<ProxyConfig>) => {
    const next: ProxyConfig = {
      mode: (['system', 'direct', 'fixedServers', 'pacScript'] as const).includes(cfg?.mode as never)
        ? (cfg.mode as ProxyConfig['mode'])
        : readConfig().mode,
      proxyRules: cfg?.proxyRules !== undefined ? String(cfg.proxyRules) : readConfig().proxyRules,
      proxyBypassRules: cfg?.proxyBypassRules !== undefined ? String(cfg.proxyBypassRules) : readConfig().proxyBypassRules,
      pacUrl: cfg?.pacUrl !== undefined ? String(cfg.pacUrl) : readConfig().pacUrl,
    };
    writeConfig(next);
    try {
      await applyConfig(next);
      return { ok: true, config: next };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err), config: next };
    }
  });
  ipcMain.handle('network-proxy:test', async (_e, url?: string) => {
    const target = String(url ?? 'https://example.com');
    const started = Date.now();
    try {
      const res = await net.fetch(target, { redirect: 'follow', signal: AbortSignal.timeout(8000) });
      return { ok: res.ok, status: res.status, ms: Date.now() - started, url: target };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err), ms: Date.now() - started, url: target };
    }
  });
  ipcMain.handle('network-proxy:restart', async () => {
    try {
      await applyConfig(readConfig());
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });
  ipcMain.handle('network-proxy:pac-import', async (_e, pacUrl: string) => {
    const url = String(pacUrl ?? '').trim();
    if (!/^https?:\/\//i.test(url)) return { ok: false, error: 'invalid pac url' };
    const cfg = { ...readConfig(), mode: 'pacScript' as const, pacUrl: url };
    writeConfig(cfg);
    try {
      await applyConfig(cfg);
      return { ok: true, config: cfg };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });
}
