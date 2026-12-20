import { ipcMain, BrowserWindow } from 'electron';
import type { ChatRequest, ModelInfo } from '../shared/types.js';
import { getActiveProvider } from './settings.js';
import { buildMemoryPrompt, memoryStore } from './memory.js';
import { streamChatCompletions, normalizeBaseUrl } from './inference/provider.js';

const chatAborts = new Map<string, AbortController>();

function getMainWindow(): BrowserWindow | null {
  const wins = BrowserWindow.getAllWindows();
  return wins.length > 0 ? wins[0] : null;
}

function sendToWindow(win: BrowserWindow, channel: string, payload: unknown): void {
  if (win.isDestroyed() || win.webContents.isDestroyed()) return;
  win.webContents.send(channel, payload);
}

export function registerChatIpc(): void {
  ipcMain.handle('chat:fetch-models', async (
    _e,
    req: { baseUrl: string; apiKey?: string; mode?: string },
  ): Promise<string[]> => {
    const baseUrl = typeof req?.baseUrl === 'string' ? req.baseUrl.trim() : '';
    if (!baseUrl) throw new Error('Base URL required');
    const headers: Record<string, string> = {};
    if (req.apiKey) headers.Authorization = `Bearer ${req.apiKey}`;
    let url: string;
    if (req.mode === 'local') {
      url = `${baseUrl.replace(/\/+$/, '')}/api/tags`;
    } else {
      url = `${normalizeBaseUrl(baseUrl)}/models`;
    }
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`Models request failed (${res.status})`);
    const data = await res.json() as {
      data?: Array<{ id?: string }>;
      models?: Array<{ name?: string }>;
    };
    const names = req.mode === 'local'
      ? (data.models ?? []).map((m) => String(m.name ?? ''))
      : (data.data ?? []).map((m) => String(m.id ?? ''));
    const unique = [...new Set(names.filter(Boolean))];
    if (unique.length === 0) throw new Error('No models returned by endpoint');
    return unique;
  });
  ipcMain.handle('chat:list-models', async (): Promise<ModelInfo[]> => {
    const provider = getActiveProvider();
    if (!provider) return [];
    if (provider.mode !== 'local') {
      if (provider.models && provider.models.length > 0) {
        return provider.models.map((name) => ({ name, size: 0, modified_at: '' }));
      }
      return provider.defaultModel
        ? [{ name: provider.defaultModel, size: 0, modified_at: '' }]
        : [];
    }
    try {
      const res = await fetch(`${provider.baseUrl}/api/tags`, { signal: AbortSignal.timeout(5000) });
      if (!res.ok) return [];
      const data = (await res.json()) as { models?: Array<Record<string, unknown>> };
      return (data.models ?? []).map((m) => ({
        name: String(m.name ?? ''),
        size: typeof m.size === 'number' ? m.size : 0,
        modified_at: String(m.modified_at ?? ''),
      }));
    } catch {
      return [];
    }
  });

  ipcMain.handle('chat:send', async (event, req: ChatRequest) => {
    const win = BrowserWindow.fromWebContents(event.sender) ?? getMainWindow();
    if (!win) throw new Error('No window');

    const messageId = typeof req.messageId === 'string' && req.messageId ? req.messageId : crypto.randomUUID();
    const sessionId = typeof req.sessionId === 'string' && req.sessionId ? req.sessionId : undefined;
    const streamKey = sessionId ?? messageId;

    chatAborts.get(streamKey)?.abort();
    const controller = new AbortController();
    chatAborts.set(streamKey, controller);

    const lastUser = [...req.messages].reverse().find((m) => m.role === 'user')?.content ?? '';
    const memoryPrompt = buildMemoryPrompt(memoryStore().relevant(lastUser, 8));
    const systemParts = [req.system, memoryPrompt].filter(
      (part): part is string => typeof part === 'string' && part.trim().length > 0,
    );

    const messages = systemParts.length
      ? [{ role: 'system', content: systemParts.join('\n\n') }, ...req.messages]
      : req.messages;

    const provider = getActiveProvider();
    if (!provider) {
      if (chatAborts.get(streamKey) === controller) chatAborts.delete(streamKey);
      throw new Error('No AI provider configured. Add one in Settings.');
    }

    const meta = sessionId ? { sessionId } : {};
    const sendChunk = (delta: string, done: boolean) => {
      sendToWindow(win, 'chat:chunk', { messageId, ...meta, delta, done });
    };
    const sendError = (error: string) => {
      sendToWindow(win, 'chat:error', { messageId, ...meta, error });
    };

    (async () => {
      try {
        let fullContent = '';
        for await (const chunk of streamChatCompletions(provider, {
          model: req.model || provider.defaultModel,
          messages: messages as Array<{ role: string; content: string }>,
          signal: controller.signal,
        })) {
          if (chunk.delta) {
            fullContent += chunk.delta;
            sendChunk(chunk.delta, false);
          }
          if (chunk.done) {
            sendChunk('', true);
            return;
          }
        }
        sendChunk('', true);
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          sendChunk('', true);
        } else {
          sendError(err instanceof Error ? err.message : 'Stream failed');
        }
      } finally {
        if (chatAborts.get(streamKey) === controller) chatAborts.delete(streamKey);
      }
    })();

    return { messageId };
  });

  ipcMain.handle('chat:stop', async (_e, sessionId?: string) => {
    if (typeof sessionId === 'string' && sessionId) {
      chatAborts.get(sessionId)?.abort();
      chatAborts.delete(sessionId);
      return;
    }
    for (const controller of chatAborts.values()) controller.abort();
    chatAborts.clear();
  });
}
