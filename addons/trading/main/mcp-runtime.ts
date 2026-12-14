/**
 * Standalone MCP server run as plain Node (ELECTRON_RUN_AS_NODE) so the app can
 * expose its own trading-daemon tools to any MCP client — mirrors the
 * host mcp-runtime pattern. Newline-delimited JSON-RPC 2.0 over stdio.
 */
const DAEMON_URL = process.env.MINITOK_DAEMON_URL ?? 'http://127.0.0.1:19102';

interface ToolDef {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  handler: (args: Record<string, unknown>) => Promise<unknown>;
}

async function daemonFetch(pathname: string): Promise<unknown> {
  const res = await fetch(DAEMON_URL + pathname, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`daemon ${res.status}`);
  return res.json();
}

const tools: ToolDef[] = [
  {
    name: 'daemon_health',
    description: 'Read minitok trading daemon /health snapshot (mode, kill switch, positions, event store).',
    inputSchema: { type: 'object', properties: {} },
    handler: () => daemonFetch('/health'),
  },
  {
    name: 'ws_status',
    description: 'Read websocket feed status from the trading daemon.',
    inputSchema: { type: 'object', properties: {} },
    handler: () => daemonFetch('/api/v1/ws/status'),
  },
  {
    name: 'profitability_funnel',
    description: 'Read profitability funnel metrics from the trading daemon.',
    inputSchema: { type: 'object', properties: {} },
    handler: () => daemonFetch('/api/v1/profitability/funnel'),
  },
];

let initialized = false;

function send(msg: Record<string, unknown>): void {
  process.stdout.write(JSON.stringify(msg) + '\n');
}

function handle(req: {
  id?: number | string;
  method: string;
  params?: Record<string, unknown>;
}): void {
  const { id, method } = req;
  try {
    if (method === 'initialize') {
      initialized = true;
      send({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: '2024-11-05',
          capabilities: { tools: {} },
          serverInfo: { name: 'minitok-desktop-mcp', version: '0.1.0' },
        },
      });
      return;
    }
    if (method === 'notifications/initialized') return;
    if (!initialized && id !== undefined) {
      send({ jsonrpc: '2.0', id, error: { code: -32002, message: 'Server not initialized' } });
      return;
    }
    if (method === 'tools/list') {
      send({
        jsonrpc: '2.0',
        id,
        result: {
          tools: tools.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })),
        },
      });
      return;
    }
    if (method === 'tools/call') {
      const name = String((req.params?.name as string) ?? '');
      const tool = tools.find((t) => t.name === name);
      if (!tool) {
        send({ jsonrpc: '2.0', id, error: { code: -32601, message: `unknown tool ${name}` } });
        return;
      }
      void Promise.resolve(tool.handler((req.params?.arguments as Record<string, unknown>) ?? {}))
        .then((value) => {
          send({
            jsonrpc: '2.0',
            id,
            result: { content: [{ type: 'text', text: JSON.stringify(value).slice(0, 100_000) }] },
          });
        })
        .catch((err: Error) => {
          send({
            jsonrpc: '2.0',
            id,
            result: { content: [{ type: 'text', text: `error: ${err.message}` }], isError: true },
          });
        });
      return;
    }
    if (id !== undefined) {
      send({ jsonrpc: '2.0', id, error: { code: -32601, message: `method not found: ${method}` } });
    }
  } catch (err) {
    if (id !== undefined) {
      send({ jsonrpc: '2.0', id, error: { code: -32603, message: String(err) } });
    }
  }
}

let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk: string) => {
  buf += chunk;
  let idx: number;
  while ((idx = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, idx).trim();
    buf = buf.slice(idx + 1);
    if (!line) continue;
    try {
      handle(JSON.parse(line));
    } catch {
      /* skip malformed */
    }
  }
});
process.stdin.on('end', () => process.exit(0));
