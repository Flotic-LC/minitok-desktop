import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
export function createEmbeddedServer() {
    const server = new McpServer({
        name: 'minitok-embedded',
        version: '0.1.0',
    });
    server.tool('ping', 'Health check tool', {}, async () => ({ content: [{ type: 'text', text: 'pong' }] }));
    return server;
}
//# sourceMappingURL=server.js.map