// Spawns dist/main/mcp-runtime.js as a child (like the app's McpClient does),
// speaks MCP over stdio, prints responses. Run with ELECTRON_RUN_AS_NODE=1.
const { spawn } = require('child_process');
const p = spawn(process.execPath, ['dist/main/mcp-runtime.js'], {
  env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
  stdio: ['pipe', 'pipe', 'inherit'],
});
let buf = '';
p.stdout.on('data', (d) => {
  buf += d;
  let i;
  while ((i = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, i).trim();
    buf = buf.slice(i + 1);
    if (!line) continue;
    const m = JSON.parse(line);
    if (m.id === 2) {
      const text = m.result?.content?.[0]?.text ?? JSON.stringify(m.error);
      console.log('TOOL_CALL_ID2:', text.slice(0, 240));
      p.kill();
      process.exit(0);
    } else {
      console.log('resp', line.slice(0, 120));
    }
  }
});
const send = (o) => p.stdin.write(JSON.stringify(o) + '\n');
send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'e2e', version: '0' } } });
send({ jsonrpc: '2.0', method: 'notifications/initialized', params: {} });
setTimeout(() => send({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'ws_status', arguments: {} } }), 300);
setTimeout(() => { console.log('TIMEOUT waiting for id2'); p.kill(); process.exit(1); }, 20000);
