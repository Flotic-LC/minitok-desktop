import { BrowserWindow, ipcMain } from 'electron';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { getProviderForRole, resolveModelForRole, type EvolutionRole } from './settings.js';
import { streamChatCompletions, extractInlineToolCalls, type ChatCompletionChunk } from './inference/provider.js';
import { searchWorkspace } from './ipc-search.js';
import { discoverSkills, readSkillDetail, readSkillReference, skillDirs } from './skills.js';
import { buildMemoryPrompt, memoryStore } from './memory.js';
import { createCheckpoint } from './checkpoint.js';
import { hookStore, runHooks } from './hooks.js';
import { pluginSkillDirs } from './plugins.js';
import { normalizeBrowserUrl } from './browser.js';
import { fetchUrlText, webSearch } from './web-absorb.js';
import { classifyTool, requiresApproval } from './policy.js';
import { analyzeFailure } from './failure-analysis.js';
import {
  recordSuccess,
  recordFailure,
  recordOutcome,
  buildEvolutionPrompt,
  categorizeFailure,
  suggestRepair,
  EscalationEngine,
} from './evolution.js';
import { notifyAgentDone, notifyAgentError } from './notifications.js';
import type { AgentRunRequest, AgentToolEvent, AgentToolResult, SkillSummary } from '../shared/types.js';

interface PendingApproval {
  resolve: (decision: 'approve' | 'deny' | 'always') => void;
  tool: string;
}
const pendingApprovals = new Map<string, PendingApproval>();

function requestApproval(
  win: BrowserWindow,
  runId: string,
  gateId: string,
  tool: string,
  args: Record<string, unknown>,
  level: string,
  reason: string,
  signal: AbortSignal,
): Promise<'approve' | 'deny' | 'always'> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (decision: 'approve' | 'deny' | 'always') => {
      if (settled) return;
      settled = true;
      pendingApprovals.delete(gateId);
      signal.removeEventListener('abort', onAbort);
      resolve(decision);
    };
    const onAbort = () => finish('deny');
    pendingApprovals.set(gateId, { resolve: finish, tool });
    signal.addEventListener('abort', onAbort, { once: true });
    win.webContents.send('agent:approval-request', {
      runId, gateId, tool, args: capText(JSON.stringify(args), 2000), level, reason,
    });
  });
}

interface ToolContext {
  roots: string[];
  active: string | null;
  allowWrite: boolean;
  signal: AbortSignal;
  skills?: SkillSummary[];
  model?: string;
  depth?: number;
  runSubAgent?: (task: string, role: string | undefined, skillId: string | undefined, maxRounds: number) => Promise<AgentToolResult>;
  browserOpen?: (url: string) => void;
}

interface ToolCallAccumulator {
  index: number;
  id?: string;
  name: string;
  arguments: string;
}

const MAX_READ_BYTES = 1024 * 1024;
const MAX_READ_LINES = 2000;
const MAX_LIST_ENTRIES = 500;
const MAX_OUTPUT_CHARS = 100_000;

const TOOL_DEFS = [
  {
    type: 'function',
    function: {
      name: 'list_dir',
      description: 'List files and folders in a workspace directory.',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Directory path. Relative paths resolve against the active workspace root.' },
        },
        required: [],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'read_file',
      description: 'Read a UTF-8 text file inside the workspace.',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'File path inside the workspace.' },
          start_line: { type: 'number', description: 'First line to return (1-based).' },
          end_line: { type: 'number', description: 'Last line to return (inclusive).' },
        },
        required: ['path'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'write_file',
      description: 'Create or overwrite a UTF-8 text file inside the workspace. Requires write permission.',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'File path inside the workspace.' },
          content: { type: 'string', description: 'Full file content to write.' },
        },
        required: ['path', 'content'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'search_files',
      description: 'Search workspace files for a text or regex query.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Text or regex to search.' },
          limit: { type: 'number', description: 'Max matching files (default 20, max 50).' },
          regex: { type: 'boolean', description: 'Treat query as regex.' },
          case_sensitive: { type: 'boolean', description: 'Match case.' },
        },
        required: ['query'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'run_command',
      description: 'Run a shell command inside the workspace. Requires write permission. Destructive commands blocked.',
      parameters: {
        type: 'object',
        properties: {
          command: { type: 'string', description: 'Shell command.' },
          cwd: { type: 'string', description: 'Working directory inside workspace.' },
          timeout_ms: { type: 'number', description: 'Timeout ms (default 60000, max 120000).' },
        },
        required: ['command'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'read_skill',
      description: 'Load a skill\'s instructions by id or name. Skills are reusable workflows listed in the system prompt.',
      parameters: {
        type: 'object',
        properties: {
          name: { type: 'string', description: 'Skill id or name.' },
        },
        required: ['name'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'read_skill_file',
      description: 'Read a reference file inside a skill directory (path relative to the skill folder).',
      parameters: {
        type: 'object',
        properties: {
          skill: { type: 'string', description: 'Skill id or name.' },
          path: { type: 'string', description: 'Reference path relative to the skill folder, e.g. references/guide.md.' },
        },
        required: ['skill', 'path'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'save_memory',
      description: 'Persist a durable user preference or project fact to long-term memory. Use only for information worth remembering across sessions.',
      parameters: {
        type: 'object',
        properties: {
          content: { type: 'string', description: 'The fact or preference, in one concise sentence.' },
          tags: { type: 'array', items: { type: 'string' }, description: 'Optional lowercase tags.' },
          scope: { type: 'string', enum: ['global', 'project'], description: 'global for user preferences, project for repository facts.' },
        },
        required: ['content'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'list_memories',
      description: 'List stored long-term memories, optionally filtered by a text query.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Optional text filter.' },
        },
        required: [],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'forget_memory',
      description: 'Delete a long-term memory by id.',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Memory id.' },
        },
        required: ['id'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'delegate_task',
      description: 'Delegate a self-contained sub-task to a sub-agent with a fresh context. The sub-agent inspects files and runs tools, then returns a concise report. Use for isolated investigations; sub-agents cannot delegate further.',
      parameters: {
        type: 'object',
        properties: {
          task: { type: 'string', description: 'Self-contained instruction for the sub-agent.' },
          role: { type: 'string', description: 'Optional role or persona for the sub-agent, e.g. "test reviewer".' },
          skill: { type: 'string', description: 'Optional skill id the sub-agent should follow.' },
          max_rounds: { type: 'number', description: 'Max tool rounds for the sub-agent (default 6, max 10).' },
        },
        required: ['task'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'open_browser',
      description: 'Open an http/https URL in the in-app browser panel for the user. Only http/https URLs are allowed.',
      parameters: {
        type: 'object',
        properties: {
          url: { type: 'string', description: 'URL to open, e.g. https://example.com or example.com.' },
        },
        required: ['url'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'delegate_team',
      description: 'Run 2-4 independent sub-agent tasks in parallel and aggregate their reports. Use for work that can be split across roles. Sub-agents cannot delegate further.',
      parameters: {
        type: 'object',
        properties: {
          tasks: {
            type: 'array',
            description: '2-4 independent tasks to run in parallel.',
            items: {
              type: 'object',
              properties: {
                role: { type: 'string', description: 'Short role name, e.g. "test reviewer".' },
                task: { type: 'string', description: 'Self-contained instruction.' },
                skill: { type: 'string', description: 'Optional skill id.' },
              },
              required: ['task'],
            },
          },
          max_rounds: { type: 'number', description: 'Max rounds per sub-agent (default 5, max 10).' },
        },
        required: ['tasks'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'review_changes',
      description: 'Run an AI code review on the current git diff (staged, unstaged, or all changes). Returns a structured review report covering correctness, security, style, and suggestions.',
      parameters: {
        type: 'object',
        properties: {
          scope: { type: 'string', enum: ['staged', 'unstaged', 'all'], description: 'Which changes to review (default: all).' },
          focus: { type: 'string', description: 'Optional focus area, e.g. "security" or "performance".' },
        },
        required: [],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'web_search',
      description: 'Search the public web for a query and return ranked titles, URLs, and snippets. Use when the task needs current or external knowledge not in the workspace. Follow up with fetch_url on the best hit.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Search query (max 400 chars).' },
        },
        required: ['query'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'fetch_url',
      description: 'Fetch a public http/https URL and return readable text (HTML stripped) for context injection. Use after web_search, or for known docs/API pages. Private/localhost URLs are blocked.',
      parameters: {
        type: 'object',
        properties: {
          url: { type: 'string', description: 'Public http/https URL to fetch.' },
        },
        required: ['url'],
      },
    },
  },
];

const BLOCKED_CMDS = [
  /\brm\s+(-[a-zA-Z]*r|\-\-recursive)\b/,
  /\bformat\b/i,
  /\bdel\s+\/\s*[/qs]/i,
  /\bgit\s+push\b/,
  /\bshutdown\b/i,
  /\breboot\b/i,
  /\breg\s+(add|delete)\b/i,
];



function clampInt(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.floor(value)));
}

function capText(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max)}\n... [truncated ${text.length - max} chars]`;
}

function workspaceRoots(ctx: ToolContext): string[] {
  if (ctx.roots.length > 0) return ctx.roots;
  return ctx.active ? [ctx.active] : [];
}

function resolveInWorkspace(input: string | undefined, ctx: ToolContext): string {
  const roots = workspaceRoots(ctx);
  if (roots.length === 0) throw new Error('no workspace folder opened');
  const base = ctx.active ?? roots[0];
  const abs = path.resolve(base, input && input.trim() ? input : '.');
  const inside = roots.some((root) => {
    const rel = path.relative(path.resolve(root), abs);
    return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
  });
  if (!inside) throw new Error('path is outside the workspace roots');
  return abs;
}

async function toolListDir(args: Record<string, unknown>, ctx: ToolContext): Promise<AgentToolResult> {
  const dir = resolveInWorkspace(typeof args.path === 'string' ? args.path : undefined, ctx);
  const entries = await fs.promises.readdir(dir, { withFileTypes: true });
  const sorted = entries.sort((a, b) => {
    if (a.isDirectory() !== b.isDirectory()) return a.isDirectory() ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
  const lines = sorted.slice(0, MAX_LIST_ENTRIES).map((e) => `${e.isDirectory() ? '[D]' : '[F]'} ${e.name}`);
  if (sorted.length > MAX_LIST_ENTRIES) lines.push(`... ${sorted.length - MAX_LIST_ENTRIES} more entries`);
  return { ok: true, output: `${dir}\n${lines.join('\n')}` };
}

async function toolReadFile(args: Record<string, unknown>, ctx: ToolContext): Promise<AgentToolResult> {
  if (typeof args.path !== 'string' || !args.path.trim()) return { ok: false, output: 'Error: path is required' };
  const file = resolveInWorkspace(args.path, ctx);
  const stat = await fs.promises.stat(file);
  if (!stat.isFile()) return { ok: false, output: `Error: not a file: ${file}` };
  if (stat.size > MAX_READ_BYTES) return { ok: false, output: `Error: file is ${Math.round(stat.size / 1024)} KB, over ${MAX_READ_BYTES / 1024} KB limit` };
  const raw = await fs.promises.readFile(file, 'utf-8');
  if (raw.includes('\u0000')) return { ok: false, output: 'Error: binary file' };
  const lines = raw.split('\n');
  const start = typeof args.start_line === 'number' ? Math.max(1, Math.floor(args.start_line)) : 1;
  const endArg = typeof args.end_line === 'number' ? Math.floor(args.end_line) : lines.length;
  const end = Math.min(lines.length, Math.max(start, endArg), start + MAX_READ_LINES - 1);
  const slice = lines.slice(start - 1, end).join('\n');
  return { ok: true, output: `# ${file} (lines ${start}-${end} of ${lines.length})\n${capText(slice, MAX_OUTPUT_CHARS)}` };
}

async function toolWriteFile(args: Record<string, unknown>, ctx: ToolContext): Promise<AgentToolResult> {
  if (!ctx.allowWrite) return { ok: false, output: 'Error: write permission disabled. Enable "Allow edits & commands".' };
  if (typeof args.path !== 'string' || !args.path.trim()) return { ok: false, output: 'Error: path is required' };
  if (typeof args.content !== 'string') return { ok: false, output: 'Error: content must be a string' };
  const file = resolveInWorkspace(args.path, ctx);
  await fs.promises.mkdir(path.dirname(file), { recursive: true });
  await fs.promises.writeFile(file, args.content, 'utf-8');
  return { ok: true, output: `wrote ${Buffer.byteLength(args.content, 'utf-8')} bytes to ${file}` };
}

async function toolSearchFiles(args: Record<string, unknown>, ctx: ToolContext): Promise<AgentToolResult> {
  const query = typeof args.query === 'string' ? args.query.trim() : '';
  if (!query) return { ok: false, output: 'Error: query is required' };
  const roots = workspaceRoots(ctx);
  if (roots.length === 0) return { ok: false, output: 'Error: no workspace folder opened' };
  const limit = clampInt(typeof args.limit === 'number' ? args.limit : 20, 1, 50);
  const perRoot = Math.max(5, Math.ceil(limit / roots.length));
  const results = await Promise.all(roots.map((root) => searchWorkspace(root, query, perRoot, {
    caseSensitive: args.case_sensitive === true,
    regex: args.regex === true,
    contextLines: 0,
  })));
  const parts: string[] = [];
  for (const res of results) {
    for (const file of res.files) {
      const hits = file.matches.slice(0, 5).map((m) => `  ${m.line}: ${m.text}`).join('\n');
      parts.push(`${file.path}\n${hits}`);
      if (parts.length >= limit) break;
    }
    if (parts.length >= limit) break;
  }
  return { ok: true, output: parts.length ? capText(parts.join('\n\n'), MAX_OUTPUT_CHARS) : `No matches for "${query}"` };
}

async function toolRunCommand(args: Record<string, unknown>, ctx: ToolContext): Promise<AgentToolResult> {
  if (!ctx.allowWrite) return { ok: false, output: 'Error: command permission disabled. Enable "Allow edits & commands".' };
  const command = typeof args.command === 'string' ? args.command.trim() : '';
  if (!command) return { ok: false, output: 'Error: command is required' };
  if (BLOCKED_CMDS.some((re) => re.test(command))) {
    return { ok: false, output: `Error: command blocked by safety policy: ${command}` };
  }
  const cwd = resolveInWorkspace(typeof args.cwd === 'string' ? args.cwd : undefined, ctx);
  const stat = await fs.promises.stat(cwd).catch(() => null);
  if (!stat || !stat.isDirectory()) return { ok: false, output: `Error: not a directory: ${cwd}` };
  const timeout = clampInt(typeof args.timeout_ms === 'number' ? args.timeout_ms : 60000, 1000, 120000);

  return await new Promise<AgentToolResult>((resolve) => {
    let stdout = '';
    let stderr = '';
    let settled = false;
    let timer: NodeJS.Timeout | undefined;
    const child = spawn(command, { shell: true, cwd, env: process.env, windowsHide: true });
    const finish = (ok: boolean, output: string) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      ctx.signal.removeEventListener('abort', onAbort);
      resolve({ ok, output });
    };
    const onAbort = () => {
      try { child.kill(); } catch { /* ignore */ }
      finish(false, `aborted\nstdout:\n${stdout}\nstderr:\n${stderr}`);
    };
    child.stdout?.on('data', (d: Buffer) => { stdout = capText(stdout + d.toString(), MAX_OUTPUT_CHARS); });
    child.stderr?.on('data', (d: Buffer) => { stderr = capText(stderr + d.toString(), MAX_OUTPUT_CHARS); });
    child.on('error', (err) => finish(false, `Error: ${err.message}`));
    child.on('close', (code) => {
      finish(code === 0, `exit_code: ${code ?? 'null'}\nstdout:\n${stdout}\nstderr:\n${stderr}`);
    });
    ctx.signal.addEventListener('abort', onAbort, { once: true });
    timer = setTimeout(() => {
      try { child.kill(); } catch { /* ignore */ }
      finish(false, `timed out after ${timeout} ms\nstdout:\n${stdout}\nstderr:\n${stderr}`);
    }, timeout);
  });
}

function findSkillInCtx(ctx: ToolContext, idOrName: string): SkillSummary | undefined {
  const needle = idOrName.trim().toLowerCase();
  return (ctx.skills ?? []).find(
    (skill) => skill.id.toLowerCase() === needle || skill.name.toLowerCase() === needle,
  );
}

async function toolReadSkill(args: Record<string, unknown>, ctx: ToolContext): Promise<AgentToolResult> {
  const name = typeof args.name === 'string' ? args.name.trim() : '';
  if (!name) return { ok: false, output: 'Error: name is required' };
  const skill = findSkillInCtx(ctx, name);
  if (!skill) {
    const available = (ctx.skills ?? []).map((s) => s.id).join(', ') || '(none)';
    return { ok: false, output: `Error: unknown skill "${name}". Available: ${available}` };
  }
  const detail = readSkillDetail(skill);
  const refs = detail.references.length
    ? `\n\nReferences:\n${detail.references.map((r) => `- ${r.path}`).join('\n')}`
    : '';
  const header = `# Skill: ${detail.name}${detail.description ? `\n${detail.description}` : ''}`;
  return { ok: true, output: capText(`${header}\n\n${detail.content}${refs}`, MAX_OUTPUT_CHARS) };
}

async function toolReadSkillFile(args: Record<string, unknown>, ctx: ToolContext): Promise<AgentToolResult> {
  const skillName = typeof args.skill === 'string' ? args.skill.trim() : '';
  const relPath = typeof args.path === 'string' ? args.path.trim() : '';
  if (!skillName || !relPath) return { ok: false, output: 'Error: skill and path are required' };
  const skill = findSkillInCtx(ctx, skillName);
  if (!skill) return { ok: false, output: `Error: unknown skill "${skillName}"` };
  const result = readSkillReference(skill, relPath);
  return result.ok
    ? { ok: true, output: capText(result.content, MAX_OUTPUT_CHARS) }
    : { ok: false, output: result.content };
}

async function toolSaveMemory(args: Record<string, unknown>): Promise<AgentToolResult> {
  const content = typeof args.content === 'string' ? args.content.trim() : '';
  if (!content) return { ok: false, output: 'Error: content is required' };
  const tags = Array.isArray(args.tags) ? args.tags.filter((t): t is string => typeof t === 'string') : [];
  try {
    const entry = memoryStore().add({
      content,
      tags,
      scope: args.scope === 'project' ? 'project' : 'global',
    });
    return { ok: true, output: `saved memory ${entry.id}: ${entry.content}` };
  } catch (err) {
    return { ok: false, output: `Error: ${err instanceof Error ? err.message : String(err)}` };
  }
}

async function toolListMemories(args: Record<string, unknown>): Promise<AgentToolResult> {
  const query = typeof args.query === 'string' ? args.query : undefined;
  const entries = memoryStore().list(query).slice(0, 50);
  if (entries.length === 0) return { ok: true, output: 'No memories stored.' };
  const lines = entries.map((e) => `${e.id} [${e.scope}] ${e.content}`);
  return { ok: true, output: capText(lines.join('\n'), MAX_OUTPUT_CHARS) };
}

async function toolForgetMemory(args: Record<string, unknown>): Promise<AgentToolResult> {
  const id = typeof args.id === 'string' ? args.id.trim() : '';
  if (!id) return { ok: false, output: 'Error: id is required' };
  return memoryStore().remove(id)
    ? { ok: true, output: `deleted ${id}` }
    : { ok: false, output: `Error: memory not found: ${id}` };
}

async function toolDelegateTask(args: Record<string, unknown>, ctx: ToolContext): Promise<AgentToolResult> {
  const task = typeof args.task === 'string' ? args.task.trim() : '';
  if (!task) return { ok: false, output: 'Error: task is required' };
  if ((ctx.depth ?? 0) > 0) return { ok: false, output: 'Error: subagents cannot delegate further' };
  if (!ctx.runSubAgent) return { ok: false, output: 'Error: delegation is unavailable' };
  const role = typeof args.role === 'string' ? args.role.trim().slice(0, 120) : undefined;
  const skillId = typeof args.skill === 'string' ? args.skill.trim() : undefined;
  const maxRounds = clampInt(typeof args.max_rounds === 'number' ? args.max_rounds : 6, 1, 10);
  try {
    return await ctx.runSubAgent(task, role || undefined, skillId || undefined, maxRounds);
  } catch (err) {
    return { ok: false, output: `Error: ${err instanceof Error ? err.message : String(err)}` };
  }
}

async function toolDelegateTeam(args: Record<string, unknown>, ctx: ToolContext): Promise<AgentToolResult> {
  if ((ctx.depth ?? 0) > 0) return { ok: false, output: 'Error: subagents cannot delegate further' };
  if (!ctx.runSubAgent) return { ok: false, output: 'Error: team delegation is unavailable' };
  const rawTasks = Array.isArray(args.tasks) ? args.tasks : [];
  const tasks = rawTasks
    .filter((t): t is Record<string, unknown> => Boolean(t) && typeof t === 'object')
    .map((t) => ({
      task: typeof t.task === 'string' ? t.task.trim() : '',
      role: typeof t.role === 'string' ? t.role.trim().slice(0, 60) : '',
      skill: typeof t.skill === 'string' ? t.skill.trim() : '',
    }))
    .filter((t) => t.task.length > 0)
    .slice(0, 4);
  if (tasks.length < 2) return { ok: false, output: 'Error: provide 2-4 tasks (each with a task string)' };
  const maxRounds = clampInt(typeof args.max_rounds === 'number' ? args.max_rounds : 5, 1, 10);
  const runner = ctx.runSubAgent;

  const results = await Promise.all(tasks.map(async (t, index) => {
    try {
      const res = await runner(t.task, t.role || undefined, t.skill || undefined, maxRounds);
      return { ...res, role: t.role || `member ${index + 1}`, task: t.task };
    } catch (err) {
      return { ok: false, output: err instanceof Error ? err.message : String(err), role: t.role || `member ${index + 1}`, task: t.task };
    }
  }));

  const okCount = results.filter((r) => r.ok).length;
  const sections = results.map((r, i) => [
    `### ${i + 1}. ${r.role} — ${capText(r.task, 200)}`,
    r.ok ? 'status: ok' : 'status: error',
    capText(r.output, 8000),
  ].join('\n'));
  return {
    ok: okCount === results.length,
    output: capText([
      `## Team results (${results.length} tasks, ${okCount} ok)`,
      ...sections,
    ].join('\n\n'), 30000),
  };
}

async function toolReviewChanges(args: Record<string, unknown>, ctx: ToolContext): Promise<AgentToolResult> {
  if (!ctx.runSubAgent) return { ok: false, output: 'Error: review is unavailable' };
  const scope = args.scope === 'staged' ? 'staged' : args.scope === 'unstaged' ? 'unstaged' : 'all';
  const focus = typeof args.focus === 'string' ? args.focus.trim().slice(0, 200) : '';
  const roots = workspaceRoots(ctx);
  if (roots.length === 0) return { ok: false, output: 'Error: no workspace folder opened' };
  const gitArgs = scope === 'staged' ? ['diff', '--cached'] : scope === 'unstaged' ? ['diff'] : ['diff', 'HEAD'];
  let diff = '';
  try {
    const result = await new Promise<string>((resolve) => {
      const child = spawn('git', gitArgs, { cwd: ctx.active ?? roots[0], windowsHide: true });
      let out = '';
      child.stdout?.on('data', (d: Buffer) => { out += d.toString(); });
      child.on('close', () => resolve(out.slice(0, 80_000)));
      child.on('error', () => resolve(''));
    });
    diff = result;
  } catch {
    diff = '';
  }
  if (!diff.trim()) return { ok: false, output: `Error: no ${scope} changes to review` };
  const task = [
    'You are a senior code reviewer. Analyze the following git diff and produce a structured review.',
    focus ? `Focus area: ${focus}` : '',
    'Cover these sections in your report:',
    '1. **Summary** — what the changes do (2-3 sentences)',
    '2. **Correctness** — logic errors, edge cases, off-by-one',
    '3. **Security** — injection, secrets, unsafe parsing, path traversal',
    '4. **Performance** — unnecessary allocations, N+1, blocking calls',
    '5. **Style / maintainability** — naming, duplication, dead code',
    '6. **Suggestions** — concrete improvements with code snippets where useful',
    'If a section has no issues, write "No concerns." Keep the total report under 1500 words.',
    '',
    '```diff',
    diff,
    '```',
  ].filter(Boolean).join('\n');
  try {
    return await ctx.runSubAgent(task, 'code reviewer', undefined, 4);
  } catch (err) {
    return { ok: false, output: `Error: ${err instanceof Error ? err.message : String(err)}` };
  }
}

async function toolOpenBrowser(args: Record<string, unknown>, ctx: ToolContext): Promise<AgentToolResult> {
  const url = normalizeBrowserUrl(typeof args.url === 'string' ? args.url : '');
  if (!url) return { ok: false, output: 'Error: invalid URL (http/https only)' };
  if (!ctx.browserOpen) return { ok: false, output: 'Error: browser is unavailable' };
  ctx.browserOpen(url);
  return { ok: true, output: `opened ${url} in the in-app browser` };
}

async function toolWebSearch(args: Record<string, unknown>, ctx: ToolContext): Promise<AgentToolResult> {
  const query = typeof args.query === 'string' ? args.query : '';
  return webSearch(query, ctx.signal);
}

async function toolFetchUrl(args: Record<string, unknown>, ctx: ToolContext): Promise<AgentToolResult> {
  const url = typeof args.url === 'string' ? args.url : '';
  return fetchUrlText(url, ctx.signal);
}

export async function executeAgentTool(
  name: string,
  rawArgs: Record<string, unknown>,
  ctx: ToolContext,
): Promise<AgentToolResult> {
  try {
    switch (name) {
      case 'list_dir': return await toolListDir(rawArgs, ctx);
      case 'read_file': return await toolReadFile(rawArgs, ctx);
      case 'write_file': return await toolWriteFile(rawArgs, ctx);
      case 'search_files': return await toolSearchFiles(rawArgs, ctx);
      case 'run_command': return await toolRunCommand(rawArgs, ctx);
      case 'read_skill': return await toolReadSkill(rawArgs, ctx);
      case 'read_skill_file': return await toolReadSkillFile(rawArgs, ctx);
      case 'save_memory': return await toolSaveMemory(rawArgs);
      case 'list_memories': return await toolListMemories(rawArgs);
      case 'forget_memory': return await toolForgetMemory(rawArgs);
      case 'delegate_task': return await toolDelegateTask(rawArgs, ctx);
      case 'delegate_team': return await toolDelegateTeam(rawArgs, ctx);
      case 'review_changes': return await toolReviewChanges(rawArgs, ctx);
      case 'open_browser': return await toolOpenBrowser(rawArgs, ctx);
      case 'web_search': return await toolWebSearch(rawArgs, ctx);
      case 'fetch_url': return await toolFetchUrl(rawArgs, ctx);
      default: return { ok: false, output: `Error: unknown tool "${name}"` };
    }
  } catch (err) {
    return { ok: false, output: `Error: ${err instanceof Error ? err.message : String(err)}` };
  }
}

function parseArgs(value: unknown): Record<string, unknown> {
  if (value && typeof value === 'object' && !Array.isArray(value)) return value as Record<string, unknown>;
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
    } catch { /* not JSON */ }
  }
  return {};
}

let toolCallSeq = 0;

function newToolCallId(): string {
  toolCallSeq += 1;
  return `call_${Date.now().toString(36)}_${toolCallSeq}`;
}

async function streamAgentChat(
  model: string,
  messages: Array<Record<string, unknown>>,
  signal: AbortSignal,
  onDelta: (delta: string) => void,
  role: EvolutionRole = 'work',
): Promise<{ content: string; toolCalls: ToolCallAccumulator[] }> {
  const provider = getProviderForRole(role);
  if (!provider) {
    throw new Error('No AI provider configured. Add one in Settings.');
  }
  let content = '';
  const toolCallMap = new Map<number, ToolCallAccumulator>();
  const idToIndex = new Map<string, number>();

  for await (const chunk of streamChatCompletions(provider, {
    model: resolveModelForRole(role, model),
    messages,
    tools: TOOL_DEFS,
    stream: true,
    signal,
  })) {
    if (chunk.delta) {
      content += chunk.delta;
      onDelta(chunk.delta);
    }
    if (chunk.toolCalls) {
      for (const tc of chunk.toolCalls) {
        // Prefer id continuity when the provider omits or reuses an index.
        let index = tc.index;
        if (tc.id && idToIndex.has(tc.id)) index = idToIndex.get(tc.id)!;
        let acc = toolCallMap.get(index);
        if (!acc) {
          acc = { index, id: tc.id || newToolCallId(), name: '', arguments: '' };
          toolCallMap.set(index, acc);
        }
        if (tc.id) {
          acc.id = tc.id;
          idToIndex.set(tc.id, index);
        }
        if (tc.function?.name) acc.name = tc.function.name;
        if (tc.function?.arguments) acc.arguments += tc.function.arguments;
      }
    }
    if (chunk.done) break;
  }

  let toolCalls = Array.from(toolCallMap.values()).filter((c) => c.name);
  // Text-embedded tool dialect fallback (e.g. <tool_call>{...}</tool_call>).
  if (toolCalls.length === 0 && content) {
    const inline = extractInlineToolCalls(content);
    if (inline.length > 0) {
      toolCalls = inline.map((c, i) => ({
        index: c.index ?? i,
        id: c.id || newToolCallId(),
        name: c.function?.name || '',
        arguments: c.function?.arguments || '',
      })).filter((c) => c.name);
    }
  }
  for (const call of toolCalls) {
    if (!call.id) call.id = newToolCallId();
  }
  return { content, toolCalls };
}

function assistantToolMessage(
  content: string,
  toolCalls: ToolCallAccumulator[],
): Record<string, unknown> {
  return {
    role: 'assistant',
    content,
    tool_calls: toolCalls.map((c) => ({
      id: c.id || newToolCallId(),
      type: 'function',
      function: { name: c.name, arguments: c.arguments || '{}' },
    })),
  };
}

function toolResultMessage(
  call: ToolCallAccumulator,
  name: string,
  content: string,
): Record<string, unknown> {
  return { role: 'tool', tool_call_id: call.id, name, content };
}

function systemPrompt(roots: string[], active: string | null, skills: SkillSummary[], memory: string): string {
  const rootList = roots.length ? roots.map((r) => `- ${r}`).join('\n') : '- (no folder opened)';
  const skillList = skills.length
    ? skills.map((s) => `- ${s.id}: ${s.description || s.name}`).join('\n')
    : '- (none installed)';
  return [
    'You are Minitok Agent, a local coding agent inside the minitok workbench.',
    `Active workspace root: ${active ?? '(none)'}`,
    `Workspace roots:\n${rootList}`,
    `Available skills (call read_skill with the id when a skill matches the task):\n${skillList}`,
    ...(memory ? [memory] : []),
    'Rules:',
    '- Use tools to inspect files before changing them. Prefer minimal, focused edits.',
    '- All paths must stay inside workspace roots. Relative paths resolve against the active root.',
    '- write_file and run_command require the user to enable write permission; if disabled, explain and stop.',
    '- Never run destructive commands. git push and system-destructive commands are blocked by policy.',
    '- For current or external knowledge, call web_search then fetch_url on the best hit; cite the source URL in your answer.',
    '- Save durable preferences or project facts with save_memory when the user states them.',
    '- After finishing, summarize what you inspected or changed.',
    '- Reply in the same language the user uses.',
  ].join('\n');
}

function subAgentPrompt(
  roots: string[],
  active: string | null,
  skills: SkillSummary[],
  memory: string,
  role: string | undefined,
): string {
  const rootList = roots.length ? roots.map((r) => `- ${r}`).join('\n') : '- (no folder opened)';
  const skillList = skills.length
    ? skills.map((s) => `- ${s.id}: ${s.description || s.name}`).join('\n')
    : '- (none installed)';
  return [
    'You are a Minitok sub-agent. You receive one self-contained task from the main agent.',
    role ? `Role: ${role}` : '',
    `Active workspace root: ${active ?? '(none)'}`,
    `Workspace roots:\n${rootList}`,
    `Available skills (call read_skill when useful):\n${skillList}`,
    ...(memory ? [memory] : []),
    'Rules:',
    '- Work only on the delegated task. Use tools to gather evidence before concluding.',
    '- All paths must stay inside workspace roots.',
    '- Sub-agents cannot delegate further; do the work directly.',
    '- write_file and run_command require write permission; if disabled, report what you would change instead.',
    '- Finish with a concise report: findings, file paths, and any changes made.',
  ].filter(Boolean).join('\n');
}

const agentAborts = new Map<string, AbortController>();

async function runAgentLoop(
  runId: string,
  req: AgentRunRequest,
  ws: { active: string | null; roots: string[] },
  win: BrowserWindow,
): Promise<void> {
  const controller = new AbortController();
  agentAborts.set(runId, controller);
  const island = (state: { type: 'idle' | 'running' | 'success' | 'error'; label: string; progress?: number; detail?: string }) => {
    if (!win.isDestroyed()) win.webContents.send('dynamic-island:update', state);
  };
  const taskLabel = req.task.replace(/\s+/g, ' ').slice(0, 48);
  const runStartedAt = Date.now();
  let roundsUsed = 0;
  let filesChanged = 0;
  const escalation = new EscalationEngine();
  const send = (ev: Omit<AgentToolEvent, 'runId'>) => {
    if (!win.isDestroyed()) win.webContents.send('agent:event', { runId, ...ev });
    if (ev.type === 'tool-start') {
      island({ type: 'running', label: `${taskLabel} — ${ev.tool}`, detail: ev.args });
    } else if (ev.type === 'done') {
      notifyAgentDone(taskLabel);
      if (agentAborts.size <= 1) {
        island({ type: 'success', label: 'Agent finished', detail: taskLabel });
        setTimeout(() => {
          if (agentAborts.size === 0) island({ type: 'idle', label: '' });
        }, 2500);
      }
    } else if (ev.type === 'error') {
      island({ type: 'error', label: 'Agent error', detail: ev.error });
      notifyAgentError(String(ev.error ?? taskLabel));
    }
  };
  const skills = discoverSkills([...skillDirs(ws.roots), ...pluginSkillDirs(ws.roots)]);
  const ctx: ToolContext = {
    roots: ws.roots,
    active: ws.active,
    allowWrite: req.allowWrite === true,
    signal: controller.signal,
    skills,
    model: req.model,
    depth: 0,
    browserOpen: (url: string) => {
      if (!win.isDestroyed()) win.webContents.send('browser:open', { url });
    },
  };
  ctx.runSubAgent = async (task, role, skillId, maxRounds) => {
    const subCtx: ToolContext = { ...ctx, depth: 1, runSubAgent: undefined };
    const subMemory = buildMemoryPrompt(memoryStore().relevant(task, 5));
    const messages: Array<Record<string, unknown>> = [
      { role: 'system', content: subAgentPrompt(workspaceRoots(subCtx), subCtx.active, skills, subMemory, role) },
    ];
    if (skillId) {
      const skill = findSkillInCtx(subCtx, skillId);
      if (skill) {
        const detail = readSkillDetail(skill);
        messages.push({ role: 'system', content: `Active skill "${detail.name}":\n\n${detail.content}` });
      }
    }
    messages.push({ role: 'user', content: task });

    let subCheckpointed = false;
    let finalText = '';
    try {
      for (let round = 0; round < maxRounds; round++) {
        if (controller.signal.aborted) return { ok: false, output: 'Sub-agent aborted' };
        const { content, toolCalls } = await streamAgentChat(req.model, messages, controller.signal, () => {}, role as EvolutionRole);
        if (content) finalText += content;
        if (toolCalls.length === 0) {
          return { ok: true, output: capText(finalText.trim() || '(sub-agent produced no output)', 20000) };
        }
        messages.push(assistantToolMessage(content, toolCalls));
        for (const call of toolCalls) {
          if (controller.signal.aborted) return { ok: false, output: 'Sub-agent aborted' };
          const toolName = call.name || 'unknown';
          const toolArgs = parseArgs(call.arguments);
          if (!subCheckpointed && subCtx.allowWrite && ws.active && (toolName === 'write_file' || toolName === 'run_command')) {
            subCheckpointed = true;
            try {
              await createCheckpoint(ws.active, `before subagent: ${task.replace(/\s+/g, ' ').slice(0, 60)}`);
            } catch { /* ignore */ }
          }
          send({ type: 'tool-start', tool: `sub:${toolName}`, args: capText(JSON.stringify(toolArgs), 800), round: 0 });
          const result = await executeAgentTool(toolName, toolArgs, subCtx);
          send({ type: 'tool-result', tool: `sub:${toolName}`, ok: result.ok, result: capText(result.output, 2000), round: 0 });
          messages.push(toolResultMessage(call, toolName, capText(result.output, 12000)));
        }
      }
      return {
        ok: true,
        output: capText(finalText.trim() || `Sub-agent stopped after ${maxRounds} rounds without a final answer.`, 20000),
      };
    } catch (err) {
      return { ok: false, output: `Sub-agent error: ${err instanceof Error ? err.message : String(err)}` };
    }
  };
  const memoryPrompt = buildMemoryPrompt(memoryStore().relevant(req.task, 8));
  const evoPrompt = buildEvolutionPrompt(req.task.slice(0, 200));
  const messages: Array<Record<string, unknown>> = [
    {
      role: 'system',
      content: evoPrompt
        ? `${systemPrompt(workspaceRoots(ctx), ctx.active, skills, memoryPrompt)}\n\n${evoPrompt}`
        : systemPrompt(workspaceRoots(ctx), ctx.active, skills, memoryPrompt),
    },
  ];
  if (typeof req.skillId === 'string' && req.skillId.trim()) {
    const skill = findSkillInCtx(ctx, req.skillId);
    if (skill) {
      const detail = readSkillDetail(skill);
      const refs = detail.references.length
        ? `\n\nReferences:\n${detail.references.map((r) => `- ${r.path}`).join('\n')}`
        : '';
      messages.push({
        role: 'system',
        content: `Active skill "${detail.name}" — follow these instructions:\n\n${detail.content}${refs}`,
      });
    }
  }
  if (Array.isArray(req.history)) {
    for (const h of req.history.slice(-8)) {
      if (h && (h.role === 'user' || h.role === 'assistant') && typeof h.content === 'string') {
        messages.push({ role: h.role, content: h.content.slice(0, 8000) });
      }
    }
  }
  messages.push({ role: 'user', content: req.task });
  const maxRounds = clampInt(typeof req.maxRounds === 'number' ? req.maxRounds : 12, 1, 20);
  let checkpointed = false;
  const hookCwd = ws.active ?? undefined;
  let hookStatus: 'done' | 'error' | 'aborted' = 'done';
  void runHooks(hookStore(), 'agent-start', { runId, task: req.task, model: req.model, workspace: ws.active }, hookCwd).catch(() => {});
  island({ type: 'running', label: taskLabel, progress: 0, detail: `model: ${req.model}` });

  try {
    for (let round = 1; round <= maxRounds; round++) {
      roundsUsed = round;
      const { content, toolCalls } = await streamAgentChat(req.model, messages, controller.signal, (delta) => {
        send({ type: 'text', delta });
      }, 'work');
      if (controller.signal.aborted) return;
      if (toolCalls.length === 0) {
        recordSuccess(req.task, roundsUsed, Date.now() - runStartedAt, filesChanged);
        send({ type: 'done' });
        return;
      }
      messages.push(assistantToolMessage(content, toolCalls));
      for (const call of toolCalls) {
        const name = call.name || 'unknown';
        const args = parseArgs(call.arguments);
        if (!checkpointed && ctx.allowWrite && ws.active && (name === 'write_file' || name === 'run_command')) {
          checkpointed = true;
          const label = `before agent: ${req.task.replace(/\s+/g, ' ').slice(0, 80)}`;
          send({ type: 'tool-start', tool: 'checkpoint', args: JSON.stringify({ label }), round });
          try {
            const ck = await createCheckpoint(ws.active, label);
            send({ type: 'tool-result', tool: 'checkpoint', ok: true, result: `snapshot ${ck.id}`, round });
          } catch (err) {
            send({
              type: 'tool-result',
              tool: 'checkpoint',
              ok: false,
              result: err instanceof Error ? err.message : String(err),
              round,
            });
          }
        }
        send({ type: 'tool-start', tool: name, args: capText(JSON.stringify(args), 1000), round });
        const policy = classifyTool(name, args);
        if (requiresApproval(policy.level, ctx.allowWrite)) {
          const gateId = `${runId}-${round}-${name}-${Date.now()}`;
          send({ type: 'tool-start', tool: 'approval-gate', args: JSON.stringify({ gateId, level: policy.level, reason: policy.reason }), round });
          const decision = await requestApproval(win, runId, gateId, name, args, policy.level, policy.reason, controller.signal);
          if (decision === 'deny') {
            send({ type: 'tool-result', tool: name, ok: false, result: 'Denied by user approval gate.', round });
            messages.push(toolResultMessage(call, name, 'User denied this tool execution.'));
            continue;
          }
          if (decision === 'always') {
            ctx.allowWrite = true;
          }
        }
        const pre = await runHooks(hookStore(), 'tool-before', { runId, tool: name, args, workspace: ws.active }, hookCwd);
        let result: AgentToolResult;
        if (pre.blocked) {
          const reason = pre.results
            .filter((r) => !r.ok)
            .map((r) => `${r.name}: ${(r.stderr || r.stdout || `exit ${r.code}`).slice(0, 500)}`)
            .join('\n');
          result = { ok: false, output: `Blocked by hook.\n${reason}` };
        } else {
          result = await executeAgentTool(name, args, ctx);
        }
        if (!result.ok && result.output) {
          const failure = analyzeFailure(name, result.output, checkpointed);
          if (failure.action !== 'manual') {
            result = { ...result, output: `${result.output}\n\n[Failure Analysis] ${failure.summary} (action: ${failure.action})` };
          }
          const category = categorizeFailure(result.output);
          const decision = escalation.recordCycleOutcome(runId, { success: false, category });
          if (decision.injectReasoning) {
            const strategies = suggestRepair(category).slice(0, 3);
            result = {
              ...result,
              output: `${result.output}\n\n[Evolution] Repeated ${category} failure detected. Repair strategies:\n${strategies.map((s) => `- ${s}`).join('\n')}`,
            };
          }
        } else if (result.ok) {
          if (/write|edit|patch/i.test(name)) filesChanged++;
          escalation.recordCycleOutcome(runId, { success: true });
        }
        send({ type: 'tool-result', tool: name, ok: result.ok, result: capText(result.output, 4000), round });
        messages.push(toolResultMessage(call, name, capText(result.output, 30000)));
        if (!pre.blocked) {
          void runHooks(hookStore(), 'tool-after', {
            runId,
            tool: name,
            args,
            ok: result.ok,
            output: result.output.slice(0, 4000),
            workspace: ws.active,
          }, hookCwd).catch(() => {});
        }
        if (controller.signal.aborted) return;
      }
    }
    recordOutcome({
      goal: req.task.slice(0, 500),
      status: 'partial',
      cycles: roundsUsed,
      duration_ms: Date.now() - runStartedAt,
      files_changed: filesChanged,
      summary: `Stopped after ${maxRounds} rounds`,
    });
    send({ type: 'error', error: `Stopped after ${maxRounds} rounds. Send another message to continue.` });
    send({ type: 'done' });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      hookStatus = 'aborted';
      send({ type: 'done' });
    } else {
      hookStatus = 'error';
      recordFailure(req.task, roundsUsed, Date.now() - runStartedAt, filesChanged, err instanceof Error ? err.message : String(err));
      send({ type: 'error', error: err instanceof Error ? err.message : String(err) });
    }
  } finally {
    if (agentAborts.get(runId) === controller) agentAborts.delete(runId);
    void runHooks(hookStore(), 'agent-end', { runId, status: hookStatus, workspace: ws.active }, hookCwd).catch(() => {});
  }
}

export function registerAgentIpc(getWorkspace: () => { active: string | null; roots: string[] }): void {
  ipcMain.handle('agent:run', async (event, req: AgentRunRequest) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win) throw new Error('No window');
    if (!req || typeof req.model !== 'string' || !req.model || typeof req.task !== 'string' || !req.task.trim()) {
      throw new Error('model and task are required');
    }
    let runId = typeof req.runId === 'string' && req.runId ? req.runId : crypto.randomUUID();
    if (agentAborts.has(runId)) runId = crypto.randomUUID();
    void runAgentLoop(runId, req, getWorkspace(), win);
    return { runId };
  });

  ipcMain.handle('agent:stop', async (_e, runId?: string) => {
    if (typeof runId === 'string') agentAborts.get(runId)?.abort();
    else for (const controller of agentAborts.values()) controller.abort();
  });

  ipcMain.handle('agent:approval-response', async (_e, gateId: string, decision: 'approve' | 'deny' | 'always') => {
    const pending = pendingApprovals.get(gateId);
    if (pending) {
      pending.resolve(decision);
      return { ok: true };
    }
    return { ok: false, error: 'Unknown or expired gate' };
  });
}
