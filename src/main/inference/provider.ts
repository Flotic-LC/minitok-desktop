import { ProxyAgent, fetch as undiciFetch } from 'undici';
import { SocksProxyAgent } from 'socks';

export type InferenceMode = 'byo' | 'local' | 'proxy';

export interface ProviderConfig {
  id: string;
  label: string;
  mode: InferenceMode;
  baseUrl: string;
  apiKey?: string;
  defaultModel: string;
  proxyUrl?: string;
}

export interface InferenceRequest {
  model: string;
  messages: Array<{ role: string; content: string }>;
  tools?: unknown[];
  stream?: boolean;
  signal?: AbortSignal;
}

export interface ChatCompletionChunk {
  delta: string;
  toolCalls?: Array<{
    index: number;
    id?: string;
    function?: { name?: string; arguments?: string };
  }>;
  done: boolean;
}

export function normalizeBaseUrl(url: string): string {
  const trimmed = url.trim().replace(/\/+$/, '');
  if (/\/v1$/i.test(trimmed)) return trimmed;
  if (/\/api$/i.test(trimmed)) return `${trimmed}/v1`;
  return `${trimmed}/v1`;
}

export function buildHeaders(provider: ProviderConfig): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (provider.apiKey) {
    headers['Authorization'] = `Bearer ${provider.apiKey}`;
  }
  return headers;
}

function getFetchFn(provider: ProviderConfig): typeof fetch {
  const proxyUrl = provider.proxyUrl || process.env.HTTPS_PROXY || process.env.HTTP_PROXY || process.env.ALL_PROXY;
  if (!proxyUrl) return fetch;
  try {
    if (/^socks[45]?:\/\//i.test(proxyUrl)) {
      const agent = new SocksProxyAgent(proxyUrl);
      return ((url: string | URL | Request, init?: RequestInit) =>
        undiciFetch(url as string, { ...init, dispatcher: agent as any })) as typeof fetch;
    }
    const agent = new ProxyAgent(proxyUrl);
    return ((url: string | URL | Request, init?: RequestInit) =>
      undiciFetch(url as string, { ...init, dispatcher: agent })) as typeof fetch;
  } catch {
    return fetch;
  }
}

export async function* streamChatCompletions(
  provider: ProviderConfig,
  req: InferenceRequest,
): AsyncGenerator<ChatCompletionChunk> {
  const url = `${normalizeBaseUrl(provider.baseUrl)}/chat/completions`;
  const body = {
    model: req.model || provider.defaultModel,
    messages: req.messages,
    stream: true,
    ...(req.tools && req.tools.length > 0 ? { tools: req.tools } : {}),
  };

  const fetchFn = getFetchFn(provider);
  const res = await fetchFn(url, {
    method: 'POST',
    headers: buildHeaders(provider),
    body: JSON.stringify(body),
    signal: req.signal,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Inference ${res.status}: ${errText.slice(0, 200)}`);
  }

  const reader = res.body?.getReader();
  if (!reader) throw new Error('No response body');

  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || !trimmed.startsWith('data:')) continue;
      const payload = trimmed.slice(5).trim();
      if (payload === '[DONE]') {
        yield { delta: '', done: true };
        return;
      }
      try {
        const json = JSON.parse(payload) as {
          choices?: Array<{
            delta?: {
              content?: string;
              tool_calls?: Array<{
                index: number;
                id?: string;
                function?: { name?: string; arguments?: string };
              }>;
            };
            finish_reason?: string | null;
          }>;
        };
        const choice = json.choices?.[0];
        if (!choice) continue;
        yield {
          delta: choice.delta?.content ?? '',
          toolCalls: choice.delta?.tool_calls,
          done: choice.finish_reason != null,
        };
      } catch {
        /* skip malformed SSE line */
      }
    }
  }
  yield { delta: '', done: true };
}
