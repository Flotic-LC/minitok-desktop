import fs from 'node:fs';
import path from 'node:path';
import { app } from 'electron';

interface EvolutionEntry {
  id: string;
  timestamp: number;
  tool: string;
  taskSummary: string;
  outcome: 'success' | 'failure';
  errorMessage?: string;
  resolution?: string;
}

interface EvolutionStore {
  entries: EvolutionEntry[];
}

const MAX_ENTRIES = 200;
const MAX_PROMPT_CHARS = 4000;

function storeFile(): string {
  return path.join(app.getPath('userData'), 'evolution-knowledge.json');
}

let cache: EvolutionStore | null = null;

function load(): EvolutionStore {
  if (cache) return cache;
  try {
    const raw = fs.readFileSync(storeFile(), 'utf-8');
    cache = JSON.parse(raw) as EvolutionStore;
  } catch {
    cache = { entries: [] };
  }
  return cache;
}

function save(store: EvolutionStore): void {
  cache = store;
  try {
    fs.mkdirSync(path.dirname(storeFile()), { recursive: true });
    fs.writeFileSync(storeFile(), JSON.stringify(store, null, 2), 'utf-8');
  } catch { /* ignore */ }
}

export function recordSuccess(tool: string, taskSummary: string): void {
  const store = load();
  store.entries.push({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: Date.now(),
    tool,
    taskSummary: taskSummary.slice(0, 200),
    outcome: 'success',
  });
  if (store.entries.length > MAX_ENTRIES) {
    store.entries = store.entries.slice(-MAX_ENTRIES);
  }
  save(store);
}

export function recordFailure(tool: string, taskSummary: string, errorMessage: string, resolution?: string): void {
  const store = load();
  store.entries.push({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: Date.now(),
    tool,
    taskSummary: taskSummary.slice(0, 200),
    outcome: 'failure',
    errorMessage: errorMessage?.slice(0, 500),
    resolution: resolution?.slice(0, 300),
  });
  if (store.entries.length > MAX_ENTRIES) {
    store.entries = store.entries.slice(-MAX_ENTRIES);
  }
  save(store);
}

export function buildEvolutionPrompt(currentTool?: string): string {
  const store = load();
  if (store.entries.length === 0) return '';

  const relevant = currentTool
    ? store.entries.filter(e => e.tool === currentTool).slice(-10)
    : store.entries.slice(-10);

  if (relevant.length === 0) return '';

  const failures = relevant.filter(e => e.outcome === 'failure');
  const successes = relevant.filter(e => e.outcome === 'success');

  const parts: string[] = ['## Evolution Knowledge (past agent experiences)'];

  if (failures.length > 0) {
    parts.push('\n### Past failures to avoid:');
    for (const f of failures.slice(-5)) {
      let line = `- ${f.tool}: ${f.taskSummary}`;
      if (f.errorMessage) line += ` → Error: ${f.errorMessage.slice(0, 100)}`;
      if (f.resolution) line += ` → Fixed by: ${f.resolution}`;
      parts.push(line);
    }
  }

  if (successes.length > 0) {
    parts.push('\n### Past successes to follow:');
    for (const s of successes.slice(-5)) {
      parts.push(`- ${s.tool}: ${s.taskSummary}`);
    }
  }

  const result = parts.join('\n');
  return result.length > MAX_PROMPT_CHARS ? result.slice(0, MAX_PROMPT_CHARS) + '\n...(truncated)' : result;
}

export function getEvolutionStats(): { total: number; successes: number; failures: number } {
  const store = load();
  return {
    total: store.entries.length,
    successes: store.entries.filter(e => e.outcome === 'success').length,
    failures: store.entries.filter(e => e.outcome === 'failure').length,
  };
}
