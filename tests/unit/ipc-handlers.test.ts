import { describe, it, expect, vi, beforeEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const handlers = new Map<string, (...args: unknown[]) => unknown>();

vi.mock('electron', () => ({
  ipcMain: { handle: (ch: string, fn: unknown) => handlers.set(ch, fn as never) },
  BrowserWindow: { fromWebContents: () => null },
  app: {
    getPath: (n: string) => path.join(os.tmpdir(), `minitok-test-${n}-${Date.now()}`),
    on: () => {},
  },
  session: { defaultSession: { setPermissionRequestHandler: () => {} } },
  shell: { openExternal: () => Promise.resolve() },
  dialog: { showSaveDialog: () => Promise.resolve({ canceled: true }) },
  Menu: { buildFromTemplate: () => ({}), setApplicationMenu: () => {} },
  Tray: class { setToolTip() {} setContextMenu() {} },
  nativeImage: { createFromPath: () => ({}) },
}));

vi.mock('../../src/main/mcp/client.js', () => ({
  createMcpClient: () => Promise.resolve({ client: { listTools: () => ({ tools: [] }), callTool: () => ({ content: [] }) } }),
  destroyMcpClient: () => Promise.resolve(),
}));

describe('settings IPC handlers', () => {
  beforeEach(async () => {
    handlers.clear();
    const { registerSettingsIpc } = await import('../../src/main/settings.js');
    registerSettingsIpc();
  });

  it('settings:get returns object with ollamaUrl', async () => {
    const handler = handlers.get('settings:get');
    expect(handler).toBeDefined();
    const result = await handler!() as Record<string, unknown>;
    expect(result).toHaveProperty('ollamaUrl');
    expect(typeof result.ollamaUrl).toBe('string');
  });

  it('settings:set persists patch and returns updated settings', async () => {
    const setHandler = handlers.get('settings:set');
    expect(setHandler).toBeDefined();
    const result = await setHandler!(null, { ollamaUrl: 'http://test:11434' }) as Record<string, unknown>;
    expect(result.ollamaUrl).toBe('http://test:11434');
    const getHandler = handlers.get('settings:get');
    const after = await getHandler!() as Record<string, unknown>;
    expect(after.ollamaUrl).toBe('http://test:11434');
  });
});

describe('McpRegistry unit tests', () => {
  it('throws without userDataDir or env', async () => {
    delete process.env.MINITOK_USER_DATA;
    const { McpRegistry } = await import('../../src/main/mcp/registry.js');
    expect(() => {
      new McpRegistry();
    }).toThrow('requires userDataDir');
  });

  it('loadConfigs returns empty array when file missing', async () => {
    const { McpRegistry } = await import('../../src/main/mcp/registry.js');
    const tmpDir = path.join(os.tmpdir(), `minitok-mcp-test-${Date.now()}`);
    fs.mkdirSync(tmpDir, { recursive: true });
    const reg = new McpRegistry(tmpDir);
    expect(reg.loadConfigs()).toEqual([]);
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('saveConfigs and loadConfigs round-trip', async () => {
    const { McpRegistry } = await import('../../src/main/mcp/registry.js');
    const tmpDir = path.join(os.tmpdir(), `minitok-mcp-test-${Date.now()}`);
    fs.mkdirSync(tmpDir, { recursive: true });
    const reg = new McpRegistry(tmpDir);
    const configs = [{ id: 'test-server', command: 'node', args: ['-v'] }];
    reg.saveConfigs(configs as never);
    expect(reg.loadConfigs()).toEqual(configs);
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('statusAll returns running:false for unconnected', async () => {
    const { McpRegistry } = await import('../../src/main/mcp/registry.js');
    const tmpDir = path.join(os.tmpdir(), `minitok-mcp-test-${Date.now()}`);
    fs.mkdirSync(tmpDir, { recursive: true });
    const reg = new McpRegistry(tmpDir);
    reg.saveConfigs([{ id: 'a', command: 'x' }] as never);
    const status = reg.statusAll();
    expect(status).toEqual([{ id: 'a', running: false }]);
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('disconnect on unknown id does not throw', async () => {
    const { McpRegistry } = await import('../../src/main/mcp/registry.js');
    const tmpDir = path.join(os.tmpdir(), `minitok-mcp-test-${Date.now()}`);
    fs.mkdirSync(tmpDir, { recursive: true });
    const reg = new McpRegistry(tmpDir);
    await expect(reg.disconnect('nonexistent')).resolves.toBeUndefined();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });
});

describe('browser URL normalization', () => {
  it('normalizes https URL', async () => {
    const { normalizeBrowserUrl } = await import('../../src/main/browser.js');
    expect(normalizeBrowserUrl('https://example.com')).toBe('https://example.com');
  });

  it('adds https to bare domain', async () => {
    const { normalizeBrowserUrl } = await import('../../src/main/browser.js');
    expect(normalizeBrowserUrl('example.com')).toBe('https://example.com');
  });

  it('blocks javascript: scheme', async () => {
    const { normalizeBrowserUrl } = await import('../../src/main/browser.js');
    expect(normalizeBrowserUrl('javascript:alert(1)')).toBeNull();
  });

  it('blocks file: scheme', async () => {
    const { normalizeBrowserUrl } = await import('../../src/main/browser.js');
    expect(normalizeBrowserUrl('file:///etc/passwd')).toBeNull();
  });

  it('allows localhost with port', async () => {
    const { normalizeBrowserUrl } = await import('../../src/main/browser.js');
    expect(normalizeBrowserUrl('localhost:8080/path')).toBe('http://localhost:8080/path');
  });
});
