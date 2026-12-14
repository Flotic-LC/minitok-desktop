import { ProxyAgent, fetch as undiciFetch } from 'undici';

export type InferenceMode = 'byo' | 'local' | 'proxy';

export interface ProviderConfig {
  id: string;
  label: string;
  mode: InferenceMode;
  baseUrl: string;
  apiKey?: string;
  defaultModel: string;
  models?: string[];
  proxyUrl?: string;
}

export interface InferenceRequest {
  model: string;
  messages: Array<Record<string, unknown>>;
  tools?: unknown[];
  stream?: boolean;
  signal?: AbortSignal;
}

export interface NormalizedToolCall {
  index: number;
  id?: string;
  function?: { name?: string; arguments?: string };
}

export interface ChatCompletionChunk {
  delta: string;
  toolCalls?: NormalizedToolCall[];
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
    const agent = new ProxyAgent(proxyUrl);
    return ((url: string | URL | Request, init?: RequestInit) =>
      undiciFetch(url as string, { ...init, dispatcher: agent } as any)) as typeof fetch;
  } catch {
    return fetch;
  }
}

/** Coerce any content shape (string, array of parts, null) into plain text. */
function extractText(content: unknown): string {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((p) => {
        if (typeof p === 'string') return p;
        if (p && typeof p === 'object') {
          const part = p as Record<string, unknown>;
          if (typeof part.text === 'string') return part.text;
          if (typeof part.content === 'string') return part.content;
        }
        return '';
      })
      .join('');
  }
  return '';
}

function stringifyArgs(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value == null) return '';
  try {
    return JSON.stringify(value);
  } catch {
    return '';
  }
}

/** Normalize any tool-call dialect into a single accumulator shape. */
function normalizeToolCalls(raw: unknown): NormalizedToolCall[] {
  if (!Array.isArray(raw)) return [];
  const out: NormalizedToolCall[] = [];
  raw.forEach((item, fallbackIndex) => {
    if (!item || typeof item !== 'object') return;
    const tc = item as Record<string, unknown>;
    const fn = (tc.function ?? tc.function_call ?? tc.tool ?? {}) as Record<string, unknown>;
    const index = typeof tc.index === 'number' ? tc.index : fallbackIndex;
    const name =
      typeof fn.name === 'string'
        ? fn.name
        : typeof tc.name === 'string'
          ? tc.name
          : typeof tc.tool_name === 'string'
            ? tc.tool_name
            : undefined;
    const argsRaw = fn.arguments ?? tc.arguments ?? tc.parameters ?? tc.args;
    out.push({
      index,
      id: typeof tc.id === 'string' ? tc.id : typeof tc.tool_call_id === 'string' ? tc.tool_call_id : undefined,
      function: { name, arguments: argsRaw == null ? undefined : stringifyArgs(argsRaw) },
    });
  });
  return out;
}

/** Legacy single function_call object -> normalized list. */
function normalizeFunctionCall(raw: unknown): NormalizedToolCall[] {
  if (!raw || typeof raw !== 'object') return [];
  const fc = raw as Record<string, unknown>;
  return [
    {
      index: 0,
      id: typeof fc.id === 'string' ? fc.id : undefined,
      function: {
        name: typeof fc.name === 'string' ? fc.name : undefined,
        arguments: fc.arguments == null ? undefined : stringifyArgs(fc.arguments),
      },
    },
  ];
}

interface ParsedChoice {
  content: string;
  toolCalls: NormalizedToolCall[];
  finish: boolean;
}

function parseChoicePayload(json: unknown): ParsedChoice | null {
  if (!json || typeof json !== 'object') return null;
  const obj = json as Record<string, unknown>;
  // Some proxies surface errors as { error: {...} } inside a data event.
  if (obj.error) {
    const err = obj.error as Record<string, unknown>;
    throw new Error(`Inference error: ${String(err.message ?? err.type ?? JSON.stringify(err)).slice(0, 200)}`);
  }
  const choices = Array.isArray(obj.choices) ? obj.choices : undefined;
  const choice = (choices?.[0] ?? (obj.delta || obj.message ? obj : undefined)) as Record<string, unknown> | undefined;
  if (!choice) return null;
  const delta = (choice.delta ?? choice.message ?? choice) as Record<string, unknown>;
  const content = extractText(delta.content);
  let toolCalls = normalizeToolCalls(delta.tool_calls ?? (choice.message as any)?.tool_calls);
  if (toolCalls.length === 0) {
    toolCalls = normalizeFunctionCall(delta.function_call ?? (choice.message as any)?.function_call);
  }
  const finishReason = choice.finish_reason ?? choice.stop_reason;
  return { content, toolCalls, finish: finishReason != null };
}

/** Parse model-emitted tool calls embedded in plain text (XML / fenced JSON dialects). */
export function extractInlineToolCalls(content: string): NormalizedToolCall[] {
  if (!content || !/<tool_call|<function_call|<function=/.test(content)) return [];
  const calls: NormalizedToolCall[] = [];

  const pushJson = (raw: string) => {
    try {
      const parsed = JSON.parse(raw.trim());
      const obj = (Array.isArray(parsed) ? parsed[0] : parsed) as Record<string, unknown>;
      const name = (obj.name ?? obj.tool_name ?? obj.tool) as string | undefined;
      const args = obj.arguments ?? obj.parameters ?? obj.args ?? {};
      if (typeof name === 'string' && name) {
        calls.push({ index: calls.length, function: { name, arguments: stringifyArgs(args) } });
      }
    } catch {
      /* not JSON */
    }
  };

  // <tool_call>{...}</tool_call> and <function_call>{...}</function_call>
  const blockRe = /<(tool_call|function_call)>\s*([\s\S]*?)<\/\1>/gi;
  let m: RegExpExecArray | null;
  while ((m = blockRe.exec(content))) pushJson(m[2]);

  // <function=NAME>{...json...}</function>
  const fnRe = /<function=([A-Za-z0-9_.-]+)>\s*([\s\S]*?)<\/function>/gi;
  while ((m = fnRe.exec(content))) {
    const name = m[1];
    let args: unknown = {};
    try {
      args = JSON.parse(m[2].trim());
    } catch {
      args = { input: m[2].trim() };
    }
    calls.push({ index: calls.length, function: { name, arguments: stringifyArgs(args) } });
  }

  return calls;
}

export function toWireMessages(messages: Array<Record<string, unknown>>): Array<Record<string, unknown>> {
  return messages.map((m) => {
    if (m.role === 'assistant' && Array.isArray(m.tool_calls)) {
      const toolCalls = (m.tool_calls as Array<Record<string, unknown>>).map((tc) => {
        if (tc && tc.type === 'function' && tc.function) return tc;
        const fn = (tc.function ?? {}) as Record<string, unknown>;
        const name = fn.name ?? tc.name ?? '';
        const args = fn.arguments ?? tc.arguments ?? '';
        return {
          id: typeof tc.id === 'string' && tc.id ? tc.id : `call_${Math.random().toString(36).slice(2, 12)}`,
          type: 'function',
          function: { name, arguments: stringifyArgs(args) },
        };
      });
      return { role: 'assistant', content: extractText(m.content), tool_calls: toolCalls };
    }
    if (m.role === 'tool') {
      const wire: Record<string, unknown> = {
        role: 'tool',
        content: extractText(m.content),
      };
      if (typeof m.tool_call_id === 'string') wire.tool_call_id = m.tool_call_id;
      else if (typeof m.id === 'string') wire.tool_call_id = m.id;
      if (typeof m.name === 'string') wire.name = m.name;
      else if (typeof m.tool_name === 'string') wire.name = m.tool_name;
      return wire;
    }
    if (typeof m.content !== 'string') {
      return { ...m, content: extractText(m.content) };
    }
    return m;
  });
}

function buildBody(provider: ProviderConfig, req: InferenceRequest): Record<string, unknown> {
  const body: Record<string, unknown> = {
    model: req.model || provider.defaultModel,
    messages: toWireMessages(req.messages),
    stream: true,
  };
  if (req.tools && req.tools.length > 0) {
    body.tools = req.tools;
    body.tool_choice = 'auto';
  }
  return body;
}

export async function* streamChatCompletions(
  provider: ProviderConfig,
  req: InferenceRequest,
): AsyncGenerator<ChatCompletionChunk> {
  const url = `${normalizeBaseUrl(provider.baseUrl)}/chat/completions`;

  const fetchFn = getFetchFn(provider);
  const res = await fetchFn(url, {
    method: 'POST',
    headers: buildHeaders(provider),
    body: JSON.stringify(buildBody(provider, req)),
    signal: req.signal,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Inference ${res.status}: ${errText.slice(0, 200)}`);
  }

  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  const reader = res.body?.getReader();
  if (!reader) throw new Error('No response body');

  const decoder = new TextDecoder();
  let buffer = '';
  let sawSse = false;

  const emitJson = (payloadText: string, out: ChatCompletionChunk[]): void => {
    let json: unknown;
    try {
      json = JSON.parse(payloadText);
    } catch {
      return;
    }
    const parsed = parseChoicePayload(json);
    if (!parsed) return;
    out.push({ delta: parsed.content, toolCalls: parsed.toolCalls.length ? parsed.toolCalls : undefined, done: parsed.finish });
  };

  // Non-SSE providers (JSON body) or SSE announced by content-type.
  if (!contentType.includes('text/event-stream') && !contentType.includes('application/x-ndjson')) {
    const whole = buffer + decoder.decode(await reader.read().then((r) => r.value ?? new Uint8Array()).catch(() => new Uint8Array()), { stream: false });
    // Read the remainder of the body.
    let rest = whole;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      rest += decoder.decode(value, { stream: true });
    }
    const trimmed = rest.trim();
    if (trimmed && !trimmed.includes('data:')) {
      const out: ChatCompletionChunk[] = [];
      emitJson(trimmed, out);
      if (out.length === 0) {
        // Fall back to inline tool-call parsing on the raw text.
        const inline = extractInlineToolCalls(trimmed);
        if (inline.length) yield { delta: trimmed, toolCalls: inline, done: true };
        else yield { delta: trimmed, done: true };
        return;
      }
      for (const chunk of out) yield chunk;
      yield { delta: '', done: true };
      return;
    }
    buffer = rest;
  }

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      if (trimmed.startsWith(':')) continue; // SSE comment/keepalive
      if (trimmed.startsWith('event:')) continue;
      if (!trimmed.startsWith('data:')) {
        // Tolerate proxies that omit the SSE prefix on JSON lines.
        if (trimmed.startsWith('{')) {
          const out: ChatCompletionChunk[] = [];
          emitJson(trimmed, out);
          for (const chunk of out) yield chunk;
        }
        continue;
      }
      sawSse = true;
      const payload = trimmed.slice(5).trim();
      if (payload === '[DONE]') {
        yield { delta: '', done: true };
        return;
      }
      const out: ChatCompletionChunk[] = [];
      emitJson(payload, out);
      for (const chunk of out) yield chunk;
    }
  }

  // Stream ended without an explicit [DONE].
  if (!sawSse && buffer.trim()) {
    const out: ChatCompletionChunk[] = [];
    emitJson(buffer.trim(), out);
    for (const chunk of out) yield chunk;
  }
  yield { delta: '', done: true };
}
