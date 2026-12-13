import fs from 'node:fs';
import path from 'node:path';
import type { McpServerConfig } from '../../shared/types.js';
import { createMcpClient, destroyMcpClient, type ManagedClient } from './client.js';

export class McpRegistry {
  private clients = new Map<string, ManagedClient>();
  private configFile: string;

  constructor(userDataDir?: string) {
    const dir = userDataDir ?? process.env.MINITOK_USER_DATA ?? '';
    if (!dir) throw new Error('McpRegistry requires userDataDir or MINITOK_USER_DATA env');
    this.configFile = path.join(dir, 'mcp-servers.json');
  }

  loadConfigs(): McpServerConfig[] {
    try {
      return JSON.parse(fs.readFileSync(this.configFile, 'utf-8')) as McpServerConfig[];
    } catch {
      return [];
    }
  }

  saveConfigs(list: McpServerConfig[]): void {
    fs.mkdirSync(path.dirname(this.configFile), { recursive: true });
    fs.writeFileSync(this.configFile, JSON.stringify(list, null, 2), 'utf-8');
  }

  async connect(config: McpServerConfig): Promise<void> {
    const existing = this.clients.get(config.id);
    if (existing) await this.disconnect(config.id);
    const managed = await createMcpClient(config);
    this.clients.set(config.id, managed);
  }

  async disconnect(id: string): Promise<void> {
    const managed = this.clients.get(id);
    if (managed) {
      await destroyMcpClient(managed);
      this.clients.delete(id);
    }
  }

  async listTools(id: string): Promise<unknown[]> {
    const managed = this.clients.get(id);
    if (!managed) throw new Error(`not connected: ${id}`);
    const result = await managed.client.listTools();
    return result.tools;
  }

  async callTool(id: string, name: string, args: Record<string, unknown>): Promise<unknown> {
    const managed = this.clients.get(id);
    if (!managed) throw new Error(`not connected: ${id}`);
    const result = await managed.client.callTool({ name, arguments: args });
    return result.content;
  }

  statusAll(): Array<{ id: string; running: boolean }> {
    return this.loadConfigs().map((c) => ({
      id: c.id,
      running: this.clients.has(c.id),
    }));
  }

  async disconnectAll(): Promise<void> {
    for (const id of [...this.clients.keys()]) {
      await this.disconnect(id);
    }
  }
}
