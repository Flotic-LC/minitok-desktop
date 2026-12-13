import { ipcMain, BrowserWindow } from 'electron';
import { getSettings } from './settings.js';
import { buildMemoryPrompt, memoryStore } from './memory.js';
function ollamaBase() {
    return process.env.MINITOK_OLLAMA_URL ?? getSettings().ollamaUrl;
}
let abortController = null;
function getMainWindow() {
    const wins = BrowserWindow.getAllWindows();
    return wins.length > 0 ? wins[0] : null;
}
export function registerChatIpc() {
    ipcMain.handle('chat:list-models', async () => {
        try {
            const res = await fetch(`${ollamaBase()}/api/tags`, { signal: AbortSignal.timeout(5000) });
            if (!res.ok)
                return [];
            const data = (await res.json());
            return (data.models ?? []).map((m) => ({
                name: String(m.name ?? ''),
                size: typeof m.size === 'number' ? m.size : 0,
                modified_at: String(m.modified_at ?? ''),
            }));
        }
        catch {
            return [];
        }
    });
    ipcMain.handle('chat:send', async (_e, req) => {
        const win = getMainWindow();
        if (!win)
            throw new Error('No window');
        abortController?.abort();
        abortController = new AbortController();
        const controller = abortController;
        const messageId = crypto.randomUUID();
        const lastUser = [...req.messages].reverse().find((m) => m.role === 'user')?.content ?? '';
        const memoryPrompt = buildMemoryPrompt(memoryStore().relevant(lastUser, 8));
        const systemParts = [req.system, memoryPrompt].filter((part) => typeof part === 'string' && part.trim().length > 0);
        const body = {
            model: req.model,
            messages: systemParts.length
                ? [{ role: 'system', content: systemParts.join('\n\n') }, ...req.messages]
                : req.messages,
            stream: true,
        };
        (async () => {
            try {
                const res = await fetch(`${ollamaBase()}/api/chat`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(body),
                    signal: controller.signal,
                });
                if (!res.ok) {
                    const errText = await res.text().catch(() => '');
                    win.webContents.send('chat:error', {
                        messageId,
                        error: `Ollama ${res.status}: ${errText.slice(0, 200)}`,
                    });
                    return;
                }
                const reader = res.body?.getReader();
                if (!reader) {
                    win.webContents.send('chat:error', { messageId, error: 'No response body' });
                    return;
                }
                const decoder = new TextDecoder();
                let buffer = '';
                while (true) {
                    const { done, value } = await reader.read();
                    if (done)
                        break;
                    buffer += decoder.decode(value, { stream: true });
                    const lines = buffer.split('\n');
                    buffer = lines.pop() ?? '';
                    for (const line of lines) {
                        const trimmed = line.trim();
                        if (!trimmed)
                            continue;
                        try {
                            const json = JSON.parse(trimmed);
                            const delta = json.message?.content ?? '';
                            const isDone = json.done === true;
                            win.webContents.send('chat:chunk', { messageId, delta, done: isDone });
                            if (isDone)
                                return;
                        }
                        catch {
                            /* skip malformed line */
                        }
                    }
                }
                win.webContents.send('chat:chunk', { messageId, delta: '', done: true });
            }
            catch (err) {
                if (err instanceof Error && err.name === 'AbortError') {
                    win.webContents.send('chat:chunk', { messageId, delta: '', done: true });
                }
                else {
                    win.webContents.send('chat:error', {
                        messageId,
                        error: err instanceof Error ? err.message : 'Stream failed',
                    });
                }
            }
            finally {
                if (abortController === controller)
                    abortController = null;
            }
        })();
        return { messageId };
    });
    ipcMain.handle('chat:stop', async () => {
        abortController?.abort();
        abortController = null;
    });
}
//# sourceMappingURL=ipc-chat.js.map