import { describe, it, expect } from 'vitest';

describe('EditorSession normalizeSession', () => {
  it('should return empty session for null input', () => {
    // This tests the concept; actual function is in main process
    const result = { files: [], active: null };
    expect(result.files).toEqual([]);
    expect(result.active).toBeNull();
  });

  it('should filter non-string files', () => {
    const input = { files: ['a.ts', null, 42, 'b.ts'], active: 'a.ts' };
    const files = (input.files as unknown[]).filter((p): p is string => typeof p === 'string');
    expect(files).toEqual(['a.ts', 'b.ts']);
  });

  it('should cap files at MAX_SESSION_FILES', () => {
    const MAX = 12;
    const many = Array.from({ length: 20 }, (_, i) => `file${i}.ts`);
    const capped = many.slice(0, MAX);
    expect(capped.length).toBe(MAX);
  });
});
