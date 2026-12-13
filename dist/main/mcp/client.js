import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
export async function createMcpClient(config) {
    let transport;
    if (config.command) {
        transport = new StdioClientTransport({
            command: config.command,
            args: config.args ?? [],
            cwd: config.cwd,
            env: config.env,
        });
    }
    else {
        throw new Error(`mcp server "${config.id}" has no command configured`);
    }
    const client = new Client({ name: 'minitok-desktop', version: '0.1.0' }, { capabilities: {} });
    await client.connect(transport);
    return { id: config.id, client, transport };
}
export async function destroyMcpClient(managed) {
    try {
        await managed.client.close();
    }
    catch {
        // ignore cleanup errors
    }
}
//# sourceMappingURL=client.js.map