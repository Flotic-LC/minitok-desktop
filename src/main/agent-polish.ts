import { ipcMain } from 'electron';
import { getActiveProvider, getSettings } from './settings.js';
import { streamChatCompletions } from './inference/provider.js';

interface PolishResult {
  ok: boolean;
  text?: string;
  error?: string;
}

async function complete(system: string, user: string, maxChars = 8000): Promise<PolishResult> {
  const provider = getActiveProvider();
  if (!provider) return { ok: false, error: 'No AI provider configured. Add one in Settings.' };
  const model = provider.defaultModel || getSettings().defaultModel;
  if (!model) return { ok: false, error: 'No default model configured. Set one in Settings.' };
  try {
    let out = '';
    for await (const chunk of streamChatCompletions(provider, {
      model,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
      signal: AbortSignal.timeout(60000),
    })) {
      if (chunk.delta) out += chunk.delta;
      if (chunk.done) break;
    }
    out = out.trim();
    return out ? { ok: true, text: out.slice(0, maxChars) } : { ok: false, error: 'Empty response from model' };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

function stripFences(text: string): string {
  return text.replace(/^```[a-z]*\r?\n?/i, '').replace(/\r?\n?```$/i, '').trim();
}

export function registerAgentPolishIpc(): void {
  ipcMain.handle('agent:polish-prompt', async (_e, text: string): Promise<PolishResult> => {
    const input = typeof text === 'string' ? text.trim() : '';
    if (!input) return { ok: false, error: 'text is required' };
    const res = await complete(
      'You polish a user prompt for an AI coding agent. Improve clarity, structure and specificity while preserving the original intent and language. Output only the polished prompt, no preamble or code fences.',
      input,
      4000,
    );
    return res.ok ? { ok: true, text: stripFences(res.text!) } : res;
  });

  ipcMain.handle('agent:explain-tool-call', async (_e, payload: { tool?: string; args?: unknown; result?: string }): Promise<PolishResult> => {
    const tool = typeof payload?.tool === 'string' ? payload.tool : '';
    if (!tool) return { ok: false, error: 'tool is required' };
    const args = payload?.args !== undefined ? JSON.stringify(payload.args, null, 2).slice(0, 4000) : '';
    const result = typeof payload?.result === 'string' ? payload.result.slice(0, 4000) : '';
    const user = [`Tool call: ${tool}`, args ? `Arguments:\n${args}` : '', result ? `Result:\n${result}` : '']
      .filter(Boolean)
      .join('\n\n');
    return complete(
      'Explain the tool call below in plain language: what it does, why it might be invoked, and what its result means. Keep it under 120 words. Output only the explanation.',
      user,
      1500,
    );
  });

  ipcMain.handle('agent:explain-webpage', async (_e, payload: { url?: string; text?: string }): Promise<PolishResult> => {
    const url = typeof payload?.url === 'string' ? payload.url.trim() : '';
    let content = typeof payload?.text === 'string' ? payload.text.trim() : '';
    if (!url && !content) return { ok: false, error: 'url or text is required' };
    if (url && !content) {
      try {
        const res = await fetch(url, { signal: AbortSignal.timeout(8000), redirect: 'follow' });
        const html = await res.text();
        content = html
          .replace(/<script[\s\S]*?<\/script>/gi, ' ')
          .replace(/<style[\s\S]*?<\/style>/gi, ' ')
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 6000);
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : String(err) };
      }
    }
    const user = [url ? `URL: ${url}` : '', content ? `Page content:\n${content}` : ''].filter(Boolean).join('\n\n');
    return complete(
      'Summarize the webpage for a developer: what the page is about, its key points, and anything actionable. Keep it under 150 words. Output only the summary.',
      user,
      2000,
    );
  });
}
