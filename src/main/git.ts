import { ipcMain } from 'electron';
import { execFile } from 'node:child_process';
import path from 'node:path';
import { getSettings } from './settings.js';
import type {
  GitBranch,
  GitCommandResult,
  GitCommitMessageResult,
  GitDiffResult,
  GitFileEntry,
  GitStatus,
} from '../shared/types.js';

const MAX_DIFF_CHARS = 200_000;
const MAX_AI_PATCH_CHARS = 8000;
const BRANCH_RE = /^[A-Za-z0-9._/-]{1,120}$/;

interface GitRunResult {
  code: number;
  stdout: string;
  stderr: string;
}

export function runGit(cwd: string, args: string[], timeoutMs = 20000, env?: NodeJS.ProcessEnv): Promise<GitRunResult> {
  return new Promise((resolve) => {
    execFile('git', args, { cwd, timeout: timeoutMs, maxBuffer: 16 * 1024 * 1024, windowsHide: true, env: env ?? process.env }, (err, stdout, stderr) => {
      let code = 0;
      if (err) {
        const raw = (err as { code?: unknown }).code;
        code = typeof raw === 'number' ? raw : 1;
      }
      resolve({ code, stdout: String(stdout ?? ''), stderr: String(stderr ?? '') });
    });
  });
}

export async function gitToplevel(workspaceRoot: string): Promise<string | null> {
  const res = await runGit(workspaceRoot, ['rev-parse', '--show-toplevel']);
  return res.code === 0 && res.stdout.trim() ? res.stdout.trim() : null;
}

export async function gitStatus(workspaceRoot: string): Promise<GitStatus> {
  const root = await gitToplevel(workspaceRoot);
  if (!root) {
    return { isRepo: false, branch: null, upstream: null, ahead: 0, behind: 0, files: [] };
  }
  const res = await runGit(root, ['-c', 'core.quotepath=false', 'status', '--porcelain=v1', '-b']);
  const lines = res.stdout.split(/\r?\n/);
  const header = lines.shift() ?? '';

  let branch: string | null = null;
  let upstream: string | null = null;
  if (header.startsWith('## ')) {
    const rest = header.slice(3);
    if (rest.startsWith('HEAD (no branch)')) {
      branch = null;
    } else if (rest.startsWith('No commits yet on ')) {
      branch = rest.slice('No commits yet on '.length).replace(/\s*\[.*$/, '').trim();
    } else {
      const [left, right] = rest.split('...');
      branch = left.trim() || null;
      upstream = right ? right.replace(/\s*\[.*$/, '').trim() : null;
    }
  }
  const ahead = Number(/ahead (\d+)/.exec(header)?.[1] ?? 0);
  const behind = Number(/behind (\d+)/.exec(header)?.[1] ?? 0);

  const files: GitFileEntry[] = [];
  for (const line of lines) {
    if (!line.trim() || line.startsWith('!!')) continue;
    const x = line[0];
    const y = line[1];
    let file = line.slice(3).trim();
    if (file.includes(' -> ')) file = file.split(' -> ').pop() ?? file;
    if (file.startsWith('"') && file.endsWith('"')) file = file.slice(1, -1);
    if (!file) continue;
    if (x === '?' && y === '?') {
      files.push({ path: file, status: '?', staged: false });
      continue;
    }
    const conflict = x === 'U' || y === 'U' || (x === 'A' && y === 'A') || (x === 'D' && y === 'D');
    if (conflict) {
      files.push({ path: file, status: 'U', staged: false });
      continue;
    }
    if (x !== ' ' && x !== '?') files.push({ path: file, status: x, staged: true });
    if (y !== ' ') files.push({ path: file, status: y, staged: false });
  }

  return { isRepo: true, branch, upstream, ahead, behind, files };
}

export async function gitDiff(workspaceRoot: string, file?: string, staged = false): Promise<GitDiffResult> {
  const root = await gitToplevel(workspaceRoot);
  if (!root) return { ok: false, text: 'Not a git repository' };
  const args = ['-c', 'core.quotepath=false', 'diff'];
  if (staged) args.push('--cached');
  if (file) args.push('--', file);
  const res = await runGit(root, args);
  if (res.code !== 0) return { ok: false, text: res.stderr.trim() || 'git diff failed' };
  const text = res.stdout || '(no changes)';
  return {
    ok: true,
    text: text.length > MAX_DIFF_CHARS ? `${text.slice(0, MAX_DIFF_CHARS)}\n... (truncated)` : text,
  };
}

export async function gitStage(workspaceRoot: string, paths: string[]): Promise<GitCommandResult> {
  const root = await gitToplevel(workspaceRoot);
  if (!root) return { ok: false, output: 'Not a git repository' };
  const list = Array.isArray(paths) ? paths.filter((p): p is string => typeof p === 'string' && p.length > 0) : [];
  if (list.length === 0) return { ok: false, output: 'No paths to stage' };
  const res = await runGit(root, ['add', '--', ...list]);
  return { ok: res.code === 0, output: (res.stdout + res.stderr).trim() || 'staged' };
}

export async function gitUnstage(workspaceRoot: string, paths: string[]): Promise<GitCommandResult> {
  const root = await gitToplevel(workspaceRoot);
  if (!root) return { ok: false, output: 'Not a git repository' };
  const list = Array.isArray(paths) ? paths.filter((p): p is string => typeof p === 'string' && p.length > 0) : [];
  if (list.length === 0) return { ok: false, output: 'No paths to unstage' };
  const res = await runGit(root, ['restore', '--staged', '--', ...list]);
  return { ok: res.code === 0, output: (res.stdout + res.stderr).trim() || 'unstaged' };
}

export async function gitCommit(workspaceRoot: string, message: string): Promise<GitCommandResult> {
  const root = await gitToplevel(workspaceRoot);
  if (!root) return { ok: false, output: 'Not a git repository' };
  const msg = typeof message === 'string' ? message.trim() : '';
  if (!msg) return { ok: false, output: 'Commit message is required' };
  if (msg.length > 8000) return { ok: false, output: 'Commit message is too long (max 8000 chars)' };
  const res = await runGit(root, ['commit', '-m', msg]);
  return { ok: res.code === 0, output: (res.stdout + res.stderr).trim() };
}

export async function gitBranches(workspaceRoot: string): Promise<GitBranch[]> {
  const root = await gitToplevel(workspaceRoot);
  if (!root) return [];
  const res = await runGit(root, ['for-each-ref', '--format=%(refname:short)%09%(HEAD)', 'refs/heads']);
  return res.stdout
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .map((line) => {
      const [name, head] = line.split('\t');
      return { name: name.trim(), current: head?.trim() === '*' };
    })
    .filter((b) => b.name)
    .sort((a, b) => (a.current === b.current ? a.name.localeCompare(b.name) : a.current ? -1 : 1));
}

export async function gitCheckout(workspaceRoot: string, name: string): Promise<GitCommandResult> {
  const root = await gitToplevel(workspaceRoot);
  if (!root) return { ok: false, output: 'Not a git repository' };
  const branch = typeof name === 'string' ? name.trim() : '';
  if (!BRANCH_RE.test(branch)) return { ok: false, output: 'Invalid branch name' };
  const res = await runGit(root, ['checkout', branch]);
  return { ok: res.code === 0, output: (res.stdout + res.stderr).trim() };
}

export async function gitCreateBranch(workspaceRoot: string, name: string): Promise<GitCommandResult> {
  const root = await gitToplevel(workspaceRoot);
  if (!root) return { ok: false, output: 'Not a git repository' };
  const branch = typeof name === 'string' ? name.trim() : '';
  if (!BRANCH_RE.test(branch) || branch.startsWith('-')) return { ok: false, output: 'Invalid branch name' };
  const res = await runGit(root, ['checkout', '-b', branch]);
  return { ok: res.code === 0, output: (res.stdout + res.stderr).trim() };
}

export async function gitPush(workspaceRoot: string): Promise<GitCommandResult> {
  const root = await gitToplevel(workspaceRoot);
  if (!root) return { ok: false, output: 'Not a git repository' };
  let res = await runGit(root, ['push'], 60000);
  if (res.code !== 0 && /no upstream branch|set-upstream/i.test(res.stderr)) {
    const status = await gitStatus(root);
    if (status.branch) {
      res = await runGit(root, ['push', '-u', 'origin', status.branch], 60000);
    }
  }
  return { ok: res.code === 0, output: (res.stdout + res.stderr).trim() || `exit code ${res.code}` };
}

function ollamaBase(): string {
  return process.env.MINITOK_OLLAMA_URL ?? getSettings().ollamaUrl;
}

async function resolveModel(): Promise<string> {
  const configured = getSettings().defaultModel?.trim();
  if (configured) return configured;
  try {
    const res = await fetch(`${ollamaBase()}/api/tags`, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return '';
    const data = (await res.json()) as { models?: Array<{ name?: string }> };
    return data.models?.[0]?.name ?? '';
  } catch {
    return '';
  }
}

export async function generateCommitMessage(workspaceRoot: string): Promise<GitCommitMessageResult> {
  const status = await gitStatus(workspaceRoot);
  if (!status.isRepo) return { ok: false, error: 'Not a git repository' };
  if (status.files.length === 0) return { ok: false, error: 'No changes to describe' };

  const hasStaged = status.files.some((f) => f.staged);
  const diff = await gitDiff(workspaceRoot, undefined, hasStaged);
  const summary = status.files
    .map((f) => `${f.staged ? '[staged]' : '[unstaged]'} ${f.status} ${f.path}`)
    .join('\n');

  const model = await resolveModel();
  if (!model) return { ok: false, error: 'No Ollama model available. Set a default model in Settings.' };

  const userPrompt = [
    'Write a git commit message for the changes below.',
    'Use Conventional Commits format: type(scope): subject.',
    'Add a short body only when it clarifies the change.',
    'Output only the commit message, without code fences or commentary.',
    '',
    'Changed files:',
    summary,
    '',
    'Diff (may be truncated):',
    diff.text.slice(0, MAX_AI_PATCH_CHARS),
  ].join('\n');

  try {
    const res = await fetch(`${ollamaBase()}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        stream: false,
        messages: [
          { role: 'system', content: 'You write concise Conventional Commits messages. Output only the message.' },
          { role: 'user', content: userPrompt },
        ],
        options: { temperature: 0.2 },
      }),
      signal: AbortSignal.timeout(60000),
    });
    if (!res.ok) return { ok: false, error: `Ollama ${res.status}` };
    const data = (await res.json()) as { message?: { content?: string } };
    const message = (data.message?.content ?? '')
      .trim()
      .replace(/^```[a-z]*\r?\n?/i, '')
      .replace(/\r?\n?```$/i, '')
      .trim()
      .slice(0, 4000);
    return message ? { ok: true, message } : { ok: false, error: 'Empty response from model' };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

function resolveRepoPath(workspaceRoot: string, root: string, file: string): string | null {
  const abs = path.resolve(workspaceRoot, file);
  const rel = path.relative(root, abs);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return null;
  return rel.split(path.sep).join('/');
}

export async function gitFileAtHead(
  workspaceRoot: string,
  file: string,
): Promise<{ original: string; existsAtHead: boolean }> {
  const root = await gitToplevel(workspaceRoot);
  if (!root) throw new Error('Not a git repository');
  const rel = resolveRepoPath(workspaceRoot, root, file);
  if (!rel) throw new Error('path is outside the repository');
  const res = await runGit(root, ['show', `HEAD:${rel}`]);
  if (res.code !== 0) return { original: '', existsAtHead: false };
  return { original: res.stdout, existsAtHead: true };
}

export async function gitRevertFile(workspaceRoot: string, file: string): Promise<GitCommandResult> {
  const root = await gitToplevel(workspaceRoot);
  if (!root) return { ok: false, output: 'Not a git repository' };
  const rel = resolveRepoPath(workspaceRoot, root, file);
  if (!rel) return { ok: false, output: 'path is outside the repository' };
  const res = await runGit(root, ['checkout', 'HEAD', '--', rel]);
  return { ok: res.code === 0, output: (res.stdout + res.stderr).trim() || `reverted ${rel} to HEAD` };
}

export function registerGitIpc(getWorkspace: () => { active: string | null; roots: string[] }): void {
  const resolveRoot = (override?: string): string => {
    const { active, roots } = getWorkspace();
    const candidate = override ?? active;
    if (!candidate) throw new Error('no workspace folder opened');
    const resolved = path.resolve(candidate);
    const allowed = roots.length > 0 ? roots : active ? [active] : [];
    const match = allowed.find((r) => path.resolve(r) === resolved);
    if (!match) throw new Error(`root not in workspace: ${candidate}`);
    return match;
  };

  ipcMain.handle('git:status', (_e, root?: string) => gitStatus(resolveRoot(root)));
  ipcMain.handle('git:diff', (_e, file?: string, staged?: boolean, root?: string) =>
    gitDiff(resolveRoot(root), typeof file === 'string' ? file : undefined, staged === true));
  ipcMain.handle('git:stage', (_e, paths: string[], root?: string) =>
    gitStage(resolveRoot(root), Array.isArray(paths) ? paths : []));
  ipcMain.handle('git:unstage', (_e, paths: string[], root?: string) =>
    gitUnstage(resolveRoot(root), Array.isArray(paths) ? paths : []));
  ipcMain.handle('git:commit', (_e, message: string, root?: string) => gitCommit(resolveRoot(root), String(message ?? '')));
  ipcMain.handle('git:branches', (_e, root?: string) => gitBranches(resolveRoot(root)));
  ipcMain.handle('git:checkout', (_e, name: string, root?: string) => gitCheckout(resolveRoot(root), String(name ?? '')));
  ipcMain.handle('git:create-branch', (_e, name: string, root?: string) =>
    gitCreateBranch(resolveRoot(root), String(name ?? '')));
  ipcMain.handle('git:push', (_e, root?: string) => gitPush(resolveRoot(root)));
  ipcMain.handle('git:generate-commit-message', (_e, root?: string) => generateCommitMessage(resolveRoot(root)));
  ipcMain.handle('git:file-at-head', (_e, file: string, root?: string) =>
    gitFileAtHead(resolveRoot(root), String(file ?? '')));
  ipcMain.handle('git:revert-file', (_e, file: string, root?: string) =>
    gitRevertFile(resolveRoot(root), String(file ?? '')));
}
