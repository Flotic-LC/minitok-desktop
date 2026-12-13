import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { SSEClientTransport } from '@modelcontextprotocol/sdk/client/sse.js';
import type { McpServerConfig } from '../../shared/types.js';

export interface ManagedClient {
  id: string;
  client: Client;
  transport: StdioClientTransport | SSEClientTransport;
}

export async function createMcpClient(config: McpServerConfig): Promise<ManagedClient> {
  let transport: StdioClientTransport | SSEClientTransport;

  if (config.command) {
    transport = new StdioClientTransport({
      command: config.command,
      args: config.args ?? [],
      cwd: config.cwd,
      env: config.env as Record<string, string> | undefined,
    });
  } else {
    throw new Error(`mcp server "${config.id}" has no command configured`);
  }

  const client = new Client(
    { name: 'minitok-desktop', version: '0.1.0' },
    { capabilities: {} },
  );

  await client.connect(transport);

  return { id: config.id, client, transport };
}

export async function destroyMcpClient(managed: ManagedClient): Promise<void> {
  try {
    await managed.client.close();
  } catch {
    // ignore cleanup errors
  }
}
