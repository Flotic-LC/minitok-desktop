import { app } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { createMcpClient, destroyMcpClient } from './client.js';
export class McpRegistry {
    clients = new Map();
    configFile = path.join(app.getPath('userData'), 'mcp-servers.json');
    loadConfigs() {
        try {
            return JSON.parse(fs.readFileSync(this.configFile, 'utf-8'));
        }
        catch {
            return [];
        }
    }
    saveConfigs(list) {
        fs.mkdirSync(path.dirname(this.configFile), { recursive: true });
        fs.writeFileSync(this.configFile, JSON.stringify(list, null, 2), 'utf-8');
    }
    async connect(config) {
        const existing = this.clients.get(config.id);
        if (existing)
            await this.disconnect(config.id);
        const managed = await createMcpClient(config);
        this.clients.set(config.id, managed);
    }
    async disconnect(id) {
        const managed = this.clients.get(id);
        if (managed) {
            await destroyMcpClient(managed);
            this.clients.delete(id);
        }
    }
    async listTools(id) {
        const managed = this.clients.get(id);
        if (!managed)
            throw new Error(`not connected: ${id}`);
        const result = await managed.client.listTools();
        return result.tools;
    }
    async callTool(id, name, args) {
        const managed = this.clients.get(id);
        if (!managed)
            throw new Error(`not connected: ${id}`);
        const result = await managed.client.callTool({ name, arguments: args });
        return result.content;
    }
    statusAll() {
        return this.loadConfigs().map((c) => ({
            id: c.id,
            running: this.clients.has(c.id),
        }));
    }
    async disconnectAll() {
        for (const id of [...this.clients.keys()]) {
            await this.disconnect(id);
        }
    }
}
//# sourceMappingURL=registry.js.map