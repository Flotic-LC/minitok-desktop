import { McpRegistry } from './registry.js';

const ALLOWED = new Set([
  'loadConfigs', 'saveConfigs', 'removeConfig', 'connect',
  'disconnect', 'statusAll', 'listTools', 'callTool',
  'disconnectAll',
]);

const registry = new McpRegistry();
const port = process.parentPort;
if (!port) throw new Error('mcp host must run inside utilityProcess');

port.on('message', (e: Electron.MessageEvent) => {
  const msg = e.data as { type?: string; id?: string; method?: string; args?: unknown[] };
  if (msg?.type !== 'request' || !msg.id) return;
  const { id, method, args } = msg;
  void (async () => {
    try {
      if (!method || !ALLOWED.has(method)) throw new Error(`method not allowed: ${method}`);
      const fn = (registry as unknown as Record<string, (...a: unknown[]) => unknown>)[method];
      const result = await fn.apply(registry, args ?? []);
      port.postMessage({ type: 'response', id, ok: true, result });
    } catch (err) {
      port.postMessage({ type: 'response', id, ok: false, error: err instanceof Error ? err.message : String(err) });
    }
  })();
});

port.postMessage({ type: 'ready' });
