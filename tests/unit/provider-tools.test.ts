import { describe, it, expect } from 'vitest';
import { extractInlineToolCalls, toWireMessages } from '../../src/main/inference/provider.js';

describe('extractInlineToolCalls', () => {
  it('parses <tool_call> JSON blocks', () => {
    const text = 'Sure.\n<tool_call>{"name":"read_file","arguments":{"path":"a.ts"}}</tool_call>';
    const calls = extractInlineToolCalls(text);
    expect(calls).toHaveLength(1);
    expect(calls[0].function?.name).toBe('read_file');
    expect(JSON.parse(calls[0].function?.arguments ?? '{}')).toEqual({ path: 'a.ts' });
  });

  it('parses <function_call> variants and parameters key', () => {
    const text = '<function_call>{"name":"search_files","parameters":{"query":"TODO"}}</function_call>';
    const calls = extractInlineToolCalls(text);
    expect(calls).toHaveLength(1);
    expect(calls[0].function?.name).toBe('search_files');
    expect(JSON.parse(calls[0].function?.arguments ?? '{}')).toEqual({ query: 'TODO' });
  });

  it('parses <function=NAME> blocks', () => {
    const text = '<function=run_command>{"command":"ls"}</function>';
    const calls = extractInlineToolCalls(text);
    expect(calls).toHaveLength(1);
    expect(calls[0].function?.name).toBe('run_command');
  });

  it('returns empty for plain text', () => {
    expect(extractInlineToolCalls('just a normal answer')).toEqual([]);
  });
});

describe('toWireMessages', () => {
  it('normalizes assistant tool_calls to OpenAI wire shape', () => {
    const wire = toWireMessages([
      { role: 'assistant', content: '', tool_calls: [{ index: 0, id: 'c1', name: 'read_file', arguments: '{"path":"x"}' }] },
    ]);
    const msg = wire[0] as any;
    expect(msg.role).toBe('assistant');
    expect(msg.tool_calls[0]).toEqual({
      id: 'c1',
      type: 'function',
      function: { name: 'read_file', arguments: '{"path":"x"}' },
    });
  });

  it('maps tool results to tool_call_id + name', () => {
    const wire = toWireMessages([{ role: 'tool', tool_call_id: 'c1', name: 'read_file', content: 'ok' }]);
    expect(wire[0]).toEqual({ role: 'tool', tool_call_id: 'c1', name: 'read_file', content: 'ok' });
  });

  it('coerces array content to text', () => {
    const wire = toWireMessages([{ role: 'user', content: [{ type: 'text', text: 'hi' }] }]);
    expect((wire[0] as any).content).toBe('hi');
  });
});
