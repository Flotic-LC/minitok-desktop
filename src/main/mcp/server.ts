import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';

export function createEmbeddedServer(): McpServer {
  const server = new McpServer({
    name: 'minitok-embedded',
    version: '0.1.0',
  });

  server.tool(
    'ping',
    'Health check tool',
    {},
    async () => ({ content: [{ type: 'text', text: 'pong' }] }),
  );

  return server;
}
