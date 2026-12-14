import fs from 'node:fs';
import path from 'node:path';
import { app } from 'electron';

/**
 * Evolution subsystem — self-improving agent through outcome analysis.
 *
 * Ported from minitok CLI's evolution/ module:
 * - KnowledgeStore: append-only outcome storage with file lock
 * - FailureAnalyzer: categorize failures, suggest repair strategies
 * - analyzeFailurePatterns: aggregate patterns, generate recommendations
 * - recommendPolicy: adjust execution policy based on patterns
 * - EscalationEngine: model escalation on repeated failure
 * - EvolutionOptIn: explicit consent for future upload (default OFF)
 * - sanitizeEvolutionOutcome: strict allowlist for future upload
 */

// ============================================================================
// Types
// ============================================================================

export type EvolutionStatus = 'success' | 'failure' | 'partial';
export type FailureCategory = 'type_error' | 'lint' | 'test' | 'validation' | 'syntax' | 'import' | 'timeout' | 'api_error' | 'unknown';

export interface EvolutionOutcome {
  id: string;
  timestamp: string; // ISO 8601
  goal: string;
  status: EvolutionStatus;
  cycles: number;
  duration_ms: number;
  files_changed: number;
  total_tokens?: number;
  failure_category?: FailureCategory;
  summary?: string;
  policy_snapshot?: {
    max_cycles: number;
    max_retries: number;
    timeout_sec: number;
  };
}

export interface FailurePattern {
  category: FailureCategory;
  count: number;
  last_occurrence: string;
}

export interface EvolutionStats {
  total: number;
  success_rate: number;
  avg_cycles: number;
  avg_duration_ms: number;
  avg_tokens: number;
  patterns: FailurePattern[];
  recommendations: string[];
}

// ============================================================================
// Constants
// ============================================================================

const MAX_OUTCOMES = 100;
const MAX_PROMPT_CHARS = 4000;
const LOCK_TIMEOUT_MS = 30000;
const LOCK_STALE_MS = 120000;
const LOCK_RETRY_DELAY_MS = 50;

const TIMEOUT_THRESHOLD = 3;
const LOW_SUCCESS_RATE = 0.5;

const MAX_TIMEOUT = 900;
const MAX_CYCLES = 5;
const MIN_RETRIES = 0;
const TIMEOUT_INCREASE_FACTOR = 1.3;

const HIGH_COMPLEXITY_CATEGORIES = new Set<FailureCategory>(['type_error', 'syntax', 'import', 'timeout']);

const FAILURE_CATEGORIES: FailureCategory[] = ['type_error', 'lint', 'test', 'validation', 'syntax', 'import', 'timeout', 'api_error', 'unknown'];

const CATEGORY_KEYWORDS: Record<FailureCategory, string[]> = {
  type_error: ['mypy', 'tsc', 'ts23', 'ts24', 'ts25', 'ts27', 'ts28', 'incompatible type', 'incompatible return', 'not assignable', 'no overload', 'does not exist on type', 'argument of type', 'expected type', 'cannot find name'],
  lint: ['lint', 'eslint', 'style', 'format'],
  test: ['test', 'assertion', 'expect', 'assert'],
  validation: ['validation', 'schema', 'type', 'typecheck'],
  syntax: ['syntax', 'parse', 'unexpected token'],
  import: ['import', 'require', 'module not found', 'cannot find module'],
  timeout: ['timeout', 'timed out', 'deadline exceeded'],
  api_error: ['api', 'rate limit', '429', '500', '503'],
  unknown: [],
};

const REPAIR_STRATEGIES: Record<FailureCategory, string[]> = {
  type_error: [
    'Run the static type checker to localize the diagnostic: `tsc --noEmit -p tsconfig.json`.',
    'Inspect the reported line: reconcile the inferred type with the expected type.',
    'Add explicit parameter/return types and fix TS error codes (e.g. TS2339, TS2345, TS2322).',
    'If the mismatch stems from a missing import or wrong generic parameterization, import the correct symbol.',
  ],
  lint: [
    'Re-run the linter (`eslint .` or `prettier --check .`) to reproduce the reported violations.',
    'Apply the formatter and fix unused variables, missing semicolons, and import order.',
  ],
  test: [
    'Re-run the failing test suite with verbose output to capture the exact assertion.',
    'Fix the assertion or the implementation logic; add a regression test if needed.',
  ],
  validation: [
    'Validate the changed data against the schema and correct field types or required keys.',
    'Check for missing properties or coercion mismatches.',
  ],
  syntax: [
    'Run the language parser/compiler to surface the parse error location.',
    'Fix the offending line (unexpected token, unbalanced bracket, or indentation).',
  ],
  import: [
    'Verify the module path and that the dependency is installed (`npm ls <pkg>`).',
    'Add the missing import statement or correct the relative path.',
  ],
  timeout: [
    'Reduce the operation scope: chunk large inputs, add pagination, raise the timeout.',
    'Profile the slow path and cut redundant work.',
  ],
  api_error: [
    'Inspect the provider error code (429/5xx) and honor Retry-After.',
    'Fall back to an alternative provider/model when available; cap request size.',
  ],
  unknown: [
    'Inspect the raw failure output and the verification command result.',
    'Narrow the change to a minimal diff and re-verify incrementally.',
  ],
};

// ============================================================================
// File Lock (simplified for Electron single-process)
// ============================================================================

function sleepSync(ms: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

interface LockState {
  fd: number;
  lock: string;
  token: string;
}

function acquireLock(file: string, timeoutMs = LOCK_TIMEOUT_MS): LockState {
  const lock = file + '.lock';
  const started = Date.now();
  fs.mkdirSync(path.dirname(file), { recursive: true });

  while (Date.now() - started < timeoutMs) {
    try {
      const token = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      const fd = fs.openSync(lock, 'wx', 0o600);
      fs.writeSync(fd, JSON.stringify({ pid: process.pid, token, created_at: Date.now() }), 0, 'utf8');
      return { fd, lock, token };
    } catch (error: any) {
      if (error.code !== 'EEXIST') throw error;
      try {
        const current = JSON.parse(fs.readFileSync(lock, 'utf8'));
        const stat = fs.statSync(lock);
        const heartbeatAt = Number(current.created_at || stat.mtimeMs);
        if (Date.now() - heartbeatAt > LOCK_STALE_MS) {
          fs.unlinkSync(lock);
        }
      } catch { /* ignore */ }
      sleepSync(LOCK_RETRY_DELAY_MS);
    }
  }
  throw new Error('KnowledgeStore lock acquisition timed out');
}

function releaseLock(lockState: LockState): void {
  try { fs.closeSync(lockState.fd); } catch { /* ignore */ }
  try {
    const owner = JSON.parse(fs.readFileSync(lockState.lock, 'utf8'));
    if (owner.token === lockState.token) fs.unlinkSync(lockState.lock);
  } catch (error: any) {
    if (error.code && error.code !== 'ENOENT') throw error;
  }
}

// ============================================================================
// KnowledgeStore
// ============================================================================

function storeFile(): string {
  return path.join(app.getPath('userData'), 'evolution', 'outcomes.json');
}

let cache: EvolutionOutcome[] | null = null;

function loadOutcomes(): EvolutionOutcome[] {
  if (cache) return cache;
  try {
    const raw = fs.readFileSync(storeFile(), 'utf-8');
    const parsed = JSON.parse(raw);
    cache = Array.isArray(parsed) ? parsed : [];
  } catch {
    cache = [];
  }
  return cache;
}

function saveOutcomes(outcomes: EvolutionOutcome[]): void {
  cache = outcomes;
  const file = storeFile();
  const dir = path.dirname(file);
  fs.mkdirSync(dir, { recursive: true });
  if (outcomes.length > MAX_OUTCOMES) {
    outcomes = outcomes.slice(-MAX_OUTCOMES);
    cache = outcomes;
  }
  const tmp = file + '.tmp.' + process.pid + '.' + Date.now();
  try {
    fs.writeFileSync(tmp, JSON.stringify(outcomes, null, 2), { encoding: 'utf-8', mode: 0o600 });
    fs.renameSync(tmp, file);
  } catch (e) {
    try { fs.unlinkSync(tmp); } catch { /* ignore */ }
    throw e;
  }
}

export function recordOutcome(outcome: Omit<EvolutionOutcome, 'id' | 'timestamp'>): EvolutionOutcome {
  const record: EvolutionOutcome = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
    timestamp: new Date().toISOString(),
    ...outcome,
  };
  const lockState = acquireLock(storeFile());
  try {
    const outcomes = loadOutcomes();
    outcomes.push(record);
    saveOutcomes(outcomes);
  } finally {
    releaseLock(lockState);
  }
  return record;
}

export function recordSuccess(goal: string, cycles: number, duration_ms: number, files_changed: number, total_tokens?: number): EvolutionOutcome {
  return recordOutcome({
    goal: goal.slice(0, 500),
    status: 'success',
    cycles,
    duration_ms,
    files_changed,
    total_tokens,
  });
}

export function recordFailure(goal: string, cycles: number, duration_ms: number, files_changed: number, errorMessage: string, total_tokens?: number): EvolutionOutcome {
  const category = categorizeFailure(errorMessage);
  return recordOutcome({
    goal: goal.slice(0, 500),
    status: 'failure',
    cycles,
    duration_ms,
    files_changed,
    total_tokens,
    failure_category: category,
    summary: errorMessage.slice(0, 500),
  });
}

export function getAllOutcomes(): EvolutionOutcome[] {
  return [...loadOutcomes()];
}

export function getRecentOutcomes(n = 10): EvolutionOutcome[] {
  return loadOutcomes().slice(-n);
}

// ============================================================================
// FailureAnalyzer
// ============================================================================

export function categorizeFailure(message: string): FailureCategory {
  const lower = (message || '').toLowerCase();
  for (const [category, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
    if (keywords.some(kw => lower.includes(kw))) {
      return category as FailureCategory;
    }
  }
  return 'unknown';
}

export function suggestRepair(messageOrCategory: string): string[] {
  const category = FAILURE_CATEGORIES.includes(messageOrCategory as FailureCategory)
    ? messageOrCategory as FailureCategory
    : categorizeFailure(messageOrCategory);
  return REPAIR_STRATEGIES[category] || REPAIR_STRATEGIES.unknown;
}

export function analyzeFailureMessage(message: string): {
  category: FailureCategory;
  repairStrategies: string[];
  highComplexity: boolean;
  isTypeError: boolean;
} {
  const category = categorizeFailure(message);
  const repairStrategies = REPAIR_STRATEGIES[category] || REPAIR_STRATEGIES.unknown;
  return {
    category,
    repairStrategies,
    highComplexity: HIGH_COMPLEXITY_CATEGORIES.has(category),
    isTypeError: category === 'type_error',
  };
}

// ============================================================================
// Pattern Analysis
// ============================================================================

export function analyzeFailurePatterns(outcomes: EvolutionOutcome[]): {
  patterns: FailurePattern[];
  recommendations: string[];
} {
  const failures = outcomes.filter(o => o.status !== 'success');
  if (failures.length === 0) {
    return { patterns: [], recommendations: [] };
  }

  const categoryCounts: Record<string, { count: number; last_occurrence: string }> = {};
  for (const f of failures) {
    const cat = f.failure_category || categorizeFailure(f.summary || '');
    if (!categoryCounts[cat]) categoryCounts[cat] = { count: 0, last_occurrence: f.timestamp };
    categoryCounts[cat].count++;
    if (f.timestamp > categoryCounts[cat].last_occurrence) {
      categoryCounts[cat].last_occurrence = f.timestamp;
    }
  }

  const patterns: FailurePattern[] = Object.entries(categoryCounts)
    .map(([category, data]) => ({ category: category as FailureCategory, ...data }))
    .sort((a, b) => b.count - a.count);

  const recommendations: string[] = [];
  const totalRuns = outcomes.length;
  const totalFailures = failures.length;
  const successRate = 1 - (totalFailures / totalRuns);

  if (successRate < LOW_SUCCESS_RATE) {
    recommendations.push(`Low success rate (${(successRate * 100).toFixed(0)}%). Consider increasing max_cycles or breaking tasks into smaller steps.`);
  }

  const timeoutFailures = categoryCounts.timeout?.count || 0;
  if (timeoutFailures >= TIMEOUT_THRESHOLD) {
    recommendations.push(`${timeoutFailures} timeout failures detected. Consider reducing operation scope or increasing timeouts.`);
  }

  const apiErrors = categoryCounts.api_error?.count || 0;
  if (apiErrors >= 2) {
    recommendations.push(`${apiErrors} API errors detected. Consider adding provider fallback or reducing request frequency.`);
  }

  return { patterns, recommendations };
}

// ============================================================================
// Policy Recommendation
// ============================================================================

export interface ExecutionPolicy {
  timeout_sec: number;
  max_retries: number;
  max_cycles: number;
}

export function recommendPolicy(patterns: FailurePattern[], currentPolicy: Partial<ExecutionPolicy> = {}): {
  recommended: ExecutionPolicy;
  reasons: string[];
} {
  const reasons: string[] = [];
  const recommended: ExecutionPolicy = {
    timeout_sec: currentPolicy.timeout_sec || 600,
    max_retries: currentPolicy.max_retries || 3,
    max_cycles: currentPolicy.max_cycles || 3,
  };

  for (const pattern of patterns) {
    if (pattern.category === 'timeout' && pattern.count >= 3) {
      const newTimeout = Math.min(
        Math.round(recommended.timeout_sec * TIMEOUT_INCREASE_FACTOR),
        MAX_TIMEOUT
      );
      if (newTimeout > recommended.timeout_sec) {
        recommended.timeout_sec = newTimeout;
        reasons.push(`Timeout increased to ${newTimeout}s (${pattern.count} timeout failures)`);
      }
    }

    if (pattern.category === 'api_error' && pattern.count >= 2) {
      recommended.max_retries = Math.min(recommended.max_retries + 1, 5);
      reasons.push(`Retries increased to ${recommended.max_retries} (${pattern.count} API errors)`);
    }

    if (pattern.category === 'test' && pattern.count >= 3) {
      recommended.max_cycles = Math.min(recommended.max_cycles + 1, MAX_CYCLES);
      reasons.push(`Max cycles increased to ${recommended.max_cycles} (${pattern.count} test failures need more iterations)`);
    }
  }

  const successCount = patterns.find(p => p.category === '_success')?.count || 0;
  const totalCount = patterns.reduce((s, p) => s + p.count, 0);
  const successRate = totalCount > 0 ? successCount / totalCount : 0;

  if (successRate >= 0.8 && totalCount > 0) {
    const newCycles = Math.max(recommended.max_cycles - 1, 1);
    if (newCycles < recommended.max_cycles) {
      recommended.max_cycles = newCycles;
      reasons.push(`Max cycles decreased to ${newCycles} (${Math.round(successRate * 100)}% success rate)`);
    }
  }

  recommended.max_retries = Math.max(recommended.max_retries, MIN_RETRIES);
  recommended.max_cycles = Math.max(recommended.max_cycles, 1);

  return { recommended, reasons };
}

// ============================================================================
// EscalationEngine (adapted for desktop BYO models)
// ============================================================================

export interface EscalationDecision {
  escalate: boolean;
  stop: boolean;
  humanEscalation: boolean;
  reason?: string;
  stopReason?: string;
  injectReasoning?: boolean;
}

export class EscalationEngine {
  private failureThreshold: number;
  private tokenHardLimit: number;
  private tokenStopRatio: number;
  private state = new Map<string, {
    consecutiveFailures: number;
    escalated: boolean;
    totalTokens: number;
    lastCategory: FailureCategory;
  }>();

  constructor(options: {
    failureThreshold?: number;
    tokenHardLimit?: number;
    tokenStopRatio?: number;
  } = {}) {
    this.failureThreshold = options.failureThreshold || 2;
    this.tokenHardLimit = options.tokenHardLimit || 2_000_000;
    this.tokenStopRatio = options.tokenStopRatio || 0.9;
  }

  private ctx(goalKey: string) {
    if (!this.state.has(goalKey)) {
      this.state.set(goalKey, {
        consecutiveFailures: 0,
        escalated: false,
        totalTokens: 0,
        lastCategory: 'unknown',
      });
    }
    return this.state.get(goalKey)!;
  }

  reset(goalKey: string): void {
    this.state.delete(goalKey);
  }

  shouldStop(tokens: number): boolean {
    return tokens >= this.tokenHardLimit * this.tokenStopRatio;
  }

  recordCycleOutcome(goalKey: string, outcome: {
    success: boolean;
    category?: FailureCategory;
    tokens?: number;
  }): EscalationDecision {
    const ctx = this.ctx(goalKey);
    ctx.lastCategory = outcome.category || 'unknown';
    ctx.totalTokens += outcome.tokens || 0;

    if (this.shouldStop(ctx.totalTokens)) {
      return {
        escalate: false,
        stop: true,
        humanEscalation: true,
        reason: 'token_exhausted',
        stopReason: `Token hard limit approached (${ctx.totalTokens.toLocaleString()} tokens). Stopping and escalating to a human reviewer.`,
      };
    }

    if (outcome.success) {
      ctx.consecutiveFailures = 0;
      ctx.escalated = false;
      return { escalate: false, stop: false, humanEscalation: false };
    }

    ctx.consecutiveFailures += 1;

    const highComplexity = HIGH_COMPLEXITY_CATEGORIES.has(ctx.lastCategory);
    const thresholdMet = ctx.consecutiveFailures >= this.failureThreshold;

    if (!ctx.escalated && (thresholdMet || highComplexity)) {
      ctx.escalated = true;
      ctx.consecutiveFailures = 0;
      return {
        escalate: true,
        stop: false,
        humanEscalation: false,
        reason: highComplexity
          ? `High-complexity ${ctx.lastCategory} error — injecting reasoning instructions.`
          : `Repeated failures (≥${this.failureThreshold}) — injecting reasoning instructions.`,
        injectReasoning: true,
      };
    }

    return {
      escalate: false,
      stop: false,
      humanEscalation: false,
      reason: highComplexity ? `High-complexity ${ctx.lastCategory} flagged, awaiting escalation window.` : undefined,
    };
  }
}

// ============================================================================
// Evolution Opt-In (for future upload)
// ============================================================================

function optInFile(): string {
  return path.join(app.getPath('userData'), 'evolution', 'optin.json');
}

export function isOptInEnabled(): boolean {
  try {
    const data = fs.readFileSync(optInFile(), 'utf-8');
    const parsed = JSON.parse(data);
    return parsed.enabled === true;
  } catch {
    return false;
  }
}

export function enableOptIn(): void {
  const file = optInFile();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify({ enabled: true, enabled_at: new Date().toISOString() }, null, 2), 'utf-8');
  fs.renameSync(tmp, file);
}

export function disableOptIn(): void {
  const file = optInFile();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify({ enabled: false, disabled_at: new Date().toISOString() }, null, 2), 'utf-8');
  fs.renameSync(tmp, file);
}

export function getOptInStatus(): { enabled: boolean; enabled_at?: string; disabled_at?: string } {
  try {
    const data = fs.readFileSync(optInFile(), 'utf-8');
    return JSON.parse(data);
  } catch {
    return { enabled: false };
  }
}

// ============================================================================
// Sanitizer (for future upload)
// ============================================================================

const ALLOWED_FIELDS: Record<string, { type: 'enum' | 'integer'; required: boolean; min?: number; max?: number; values?: string[] }> = {
  status: { type: 'enum', required: true, values: ['success', 'failure', 'partial'] },
  cycles: { type: 'integer', required: true, min: 0, max: 100 },
  duration_ms: { type: 'integer', required: true, min: 0, max: 3_600_000 },
  files_changed: { type: 'integer', required: true, min: 0, max: 1000 },
  total_tokens: { type: 'integer', required: false, min: 0, max: 10_000_000 },
  failure_category: { type: 'enum', required: false, values: ['lint', 'test', 'validation', 'type_error', 'timeout', 'api_error', 'unknown'] },
};

export function sanitizeEvolutionOutcome(outcome: EvolutionOutcome): {
  ok: boolean;
  payload?: Record<string, unknown>;
  reason?: string;
} {
  if (!outcome || typeof outcome !== 'object' || Array.isArray(outcome)) {
    return { ok: false, reason: 'Outcome must be a non-null object' };
  }

  const allowedKeys = new Set(Object.keys(ALLOWED_FIELDS));
  for (const key of Object.keys(outcome)) {
    if (!allowedKeys.has(key)) {
      return { ok: false, reason: `Forbidden field: ${key}` };
    }
  }

  const result: Record<string, unknown> = {};

  for (const [field, spec] of Object.entries(ALLOWED_FIELDS)) {
    const value = (outcome as any)[field];

    if (value === undefined || value === null) {
      if (spec.required) {
        return { ok: false, reason: `Missing required field: ${field}` };
      }
      continue;
    }

    if (spec.type === 'enum') {
      if (typeof value !== 'string' || !spec.values?.includes(value)) {
        return { ok: false, reason: `Invalid value for ${field}: ${JSON.stringify(value)}` };
      }
      result[field] = value;
    } else if (spec.type === 'integer') {
      if (typeof value !== 'number' || !Number.isInteger(value)) {
        return { ok: false, reason: `Field ${field} must be an integer` };
      }
      if (spec.min !== undefined && value < spec.min) {
        return { ok: false, reason: `Field ${field} out of range [${spec.min}, ${spec.max}]: ${value}` };
      }
      if (spec.max !== undefined && value > spec.max) {
        return { ok: false, reason: `Field ${field} out of range [${spec.min}, ${spec.max}]: ${value}` };
      }
      result[field] = value;
    }
  }

  return { ok: true, payload: result };
}

// ============================================================================
// Prompt Builder (wired into agent loop)
// ============================================================================

export function buildEvolutionPrompt(currentGoal?: string): string {
  const outcomes = loadOutcomes();
  if (outcomes.length === 0) return '';

  const relevant = currentGoal
    ? outcomes.filter(o => o.goal.toLowerCase().includes(currentGoal.toLowerCase())).slice(-10)
    : outcomes.slice(-10);

  if (relevant.length === 0) return '';

  const failures = relevant.filter(o => o.status === 'failure');
  const successes = relevant.filter(o => o.status === 'success');

  const parts: string[] = ['## Evolution Knowledge (past agent experiences)'];

  if (failures.length > 0) {
    parts.push('\n### Past failures to avoid:');
    for (const f of failures.slice(-5)) {
      let line = `- ${f.goal.slice(0, 100)}`;
      if (f.failure_category) line += ` [${f.failure_category}]`;
      if (f.summary) line += ` → ${f.summary.slice(0, 100)}`;
      const repair = f.failure_category ? REPAIR_STRATEGIES[f.failure_category] : null;
      if (repair && repair.length > 0) {
        line += ` → Fix: ${repair[0]}`;
      }
      parts.push(line);
    }
  }

  if (successes.length > 0) {
    parts.push('\n### Past successes to follow:');
    for (const s of successes.slice(-5)) {
      parts.push(`- ${s.goal.slice(0, 100)} (${s.cycles} cycles, ${s.files_changed} files)`);
    }
  }

  const result = parts.join('\n');
  return result.length > MAX_PROMPT_CHARS ? result.slice(0, MAX_PROMPT_CHARS) + '\n...(truncated)' : result;
}

// ============================================================================
// Stats
// ============================================================================

export function getEvolutionStats(): EvolutionStats {
  const outcomes = loadOutcomes();
  const total = outcomes.length;

  if (total === 0) {
    return {
      total: 0,
      success_rate: 0,
      avg_cycles: 0,
      avg_duration_ms: 0,
      avg_tokens: 0,
      patterns: [],
      recommendations: [],
    };
  }

  const successes = outcomes.filter(o => o.status === 'success').length;
  const avgCycles = outcomes.reduce((s, o) => s + o.cycles, 0) / total;
  const avgDuration = outcomes.reduce((s, o) => s + o.duration_ms, 0) / total;
  const avgTokens = outcomes.reduce((s, o) => s + (o.total_tokens || 0), 0) / total;

  const { patterns, recommendations } = analyzeFailurePatterns(outcomes);

  return {
    total,
    success_rate: successes / total,
    avg_cycles: Math.round(avgCycles * 100) / 100,
    avg_duration_ms: Math.round(avgDuration),
    avg_tokens: Math.round(avgTokens),
    patterns,
    recommendations,
  };
}

export function clearEvolutionStore(): void {
  const lockState = acquireLock(storeFile());
  try {
    saveOutcomes([]);
  } finally {
    releaseLock(lockState);
  }
}
