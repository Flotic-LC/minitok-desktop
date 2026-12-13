import { ipcMain } from 'electron';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { gitToplevel, runGit } from './git.js';
import type {
  CheckpointEntry,
  GitCommandResult,
  GitDiffResult,
  WorktreeCreateResult,
  WorktreeEntry,
} from '../shared/types.js';

const REF_PREFIX = 'refs/minitok/checkpoints';
const MAX_DIFF_CHARS = 200_000;
const BRANCH_RE = /^[A-Za-z0-9._/-]{1,120}$/;

function refFor(id: string): string {
  return `${REF_PREFIX}/${id}`;
}

async function repoRoot(workspaceRoot: string): Promise<string | null> {
  return gitToplevel(workspaceRoot);
}

export async function createCheckpoint(workspaceRoot: string, label?: string): Promise<CheckpointEntry> {
  const root = await repoRoot(workspaceRoot);
  if (!root) throw new Error('Not a git repository');
  const head = await runGit(root, ['rev-parse', 'HEAD']);
  if (head.code !== 0) throw new Error('Repository has no commits yet');

  const id = `${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
  const indexFile = path.join(os.tmpdir(), `minitok-ckpt-index-${id}`);
  const env: NodeJS.ProcessEnv = { ...process.env, GIT_INDEX_FILE: indexFile };
  const safeLabel = (label ?? '').trim().slice(0, 200) || 'checkpoint';
  try {
    const readTree = await runGit(root, ['read-tree', 'HEAD'], 20000, env);
    if (readTree.code !== 0) throw new Error(readTree.stderr.trim() || 'read-tree failed');
    const add = await runGit(root, ['add', '-A'], 60000, env);
    if (add.code !== 0) throw new Error(add.stderr.trim() || 'add failed');
    const tree = await runGit(root, ['write-tree'], 20000, env);
    if (tree.code !== 0) throw new Error(tree.stderr.trim() || 'write-tree failed');
    const commit = await runGit(root, [
      '-c', 'user.name=Minitok',
      '-c', 'user.email=minitok@localhost',
      'commit-tree', tree.stdout.trim(),
      '-p', head.stdout.trim(),
      '-m', `minitok checkpoint: ${safeLabel}`,
    ], 20000, env);
    if (commit.code !== 0) throw new Error(commit.stderr.trim() || 'commit-tree failed');
    const sha = commit.stdout.trim();
    const update = await runGit(root, ['update-ref', refFor(id), sha]);
    if (update.code !== 0) throw new Error(update.stderr.trim() || 'update-ref failed');
    return { id, sha, label: safeLabel, createdAt: Date.now() };
  } finally {
    try { fs.rmSync(indexFile, { force: true }); } catch { /* ignore */ }
  }
}

export async function listCheckpoints(workspaceRoot: string): Promise<CheckpointEntry[]> {
  const root = await repoRoot(workspaceRoot);
  if (!root) return [];
  const res = await runGit(root, [
    'for-each-ref',
    '--format=%(refname:short)%09%(objectname)%09%(creatordate:unix)%09%(subject)',
    REF_PREFIX,
  ]);
  const entries: CheckpointEntry[] = [];
  for (const line of res.stdout.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const [ref, sha, unix, subject] = line.split('\t');
    const id = ref?.split('/').pop() ?? '';
    if (!id || !sha) continue;
    entries.push({
      id,
      sha,
      label: (subject ?? '').replace(/^minitok checkpoint:\s*/, '') || 'checkpoint',
      createdAt: Number(unix ?? 0) * 1000,
    });
  }
  return entries.sort((a, b) => b.createdAt - a.createdAt);
}

export async function restoreCheckpoint(workspaceRoot: string, id: string): Promise<GitCommandResult> {
  const root = await repoRoot(workspaceRoot);
  if (!root) return { ok: false, output: 'Not a git repository' };
  const verify = await runGit(root, ['rev-parse', '--verify', refFor(id)]);
  if (verify.code !== 0) return { ok: false, output: `Checkpoint not found: ${id}` };
  const sha = verify.stdout.trim();
  const res = await runGit(root, ['restore', '--source', sha, '--worktree', '--staged', '--', '.'], 60000);
  if (res.code !== 0) return { ok: false, output: res.stderr.trim() || 'restore failed' };
  return { ok: true, output: `Restored ${id}. Files created after the snapshot are kept.` };
}

export async function deleteCheckpoint(workspaceRoot: string, id: string): Promise<GitCommandResult> {
  const root = await repoRoot(workspaceRoot);
  if (!root) return { ok: false, output: 'Not a git repository' };
  const res = await runGit(root, ['update-ref', '-d', refFor(id)]);
  return { ok: res.code === 0, output: res.stderr.trim() || `deleted ${id}` };
}

export async function checkpointDiff(workspaceRoot: string, id: string): Promise<GitDiffResult> {
  const root = await repoRoot(workspaceRoot);
  if (!root) return { ok: false, text: 'Not a git repository' };
  const verify = await runGit(root, ['rev-parse', '--verify', refFor(id)]);
  if (verify.code !== 0) return { ok: false, text: `Checkpoint not found: ${id}` };
  const res = await runGit(root, ['-c', 'core.quotepath=false', 'diff', verify.stdout.trim()]);
  if (res.code !== 0) return { ok: false, text: res.stderr.trim() || 'diff failed' };
  const text = res.stdout || '(no differences)';
  return { ok: true, text: text.length > MAX_DIFF_CHARS ? `${text.slice(0, MAX_DIFF_CHARS)}\n... (truncated)` : text };
}

export async function listWorktrees(workspaceRoot: string): Promise<WorktreeEntry[]> {
  const root = await repoRoot(workspaceRoot);
  if (!root) return [];
  const res = await runGit(root, ['worktree', 'list', '--porcelain']);
  const entries: WorktreeEntry[] = [];
  let current: Partial<WorktreeEntry> = {};
  const flush = () => {
    if (current.path) {
      entries.push({
        path: current.path,
        branch: current.branch ?? null,
        head: current.head ?? '',
        current: path.resolve(current.path) === path.resolve(root),
      });
    }
    current = {};
  };
  for (const line of res.stdout.split(/\r?\n/)) {
    if (!line.trim()) { flush(); continue; }
    if (line.startsWith('worktree ')) current.path = line.slice(9).trim();
    else if (line.startsWith('HEAD ')) current.head = line.slice(5, 13);
    else if (line.startsWith('branch ')) current.branch = line.slice(7).replace('refs/heads/', '');
  }
  flush();
  return entries;
}

export async function createWorktree(workspaceRoot: string, branch: string): Promise<WorktreeCreateResult> {
  const root = await repoRoot(workspaceRoot);
  if (!root) return { ok: false, output: 'Not a git repository' };
  const name = typeof branch === 'string' ? branch.trim() : '';
  if (!BRANCH_RE.test(name) || name.startsWith('-')) return { ok: false, output: 'Invalid branch name' };
  const parent = path.dirname(root);
  const base = path.basename(root);
  const target = path.join(parent, `${base}.worktrees`, name);
  if (fs.existsSync(target)) return { ok: false, output: `Target already exists: ${target}` };
  try { fs.mkdirSync(path.dirname(target), { recursive: true }); } catch { /* ignore */ }
  const res = await runGit(root, ['worktree', 'add', '-b', name, target], 60000);
  const output = (res.stdout + res.stderr).trim() || target;
  return { ok: res.code === 0, output, path: res.code === 0 ? target : undefined };
}

export async function removeWorktree(workspaceRoot: string, target: string): Promise<GitCommandResult> {
  const root = await repoRoot(workspaceRoot);
  if (!root) return { ok: false, output: 'Not a git repository' };
  const entries = await listWorktrees(root);
  const entry = entries.find((e) => path.resolve(e.path) === path.resolve(target));
  if (!entry) return { ok: false, output: `Not a registered worktree: ${target}` };
  if (entry.current) return { ok: false, output: 'Cannot remove the main worktree' };
  const res = await runGit(root, ['worktree', 'remove', entry.path], 60000);
  return { ok: res.code === 0, output: (res.stdout + res.stderr).trim() || `removed ${entry.path}` };
}

export function registerCheckpointIpc(getWorkspace: () => { active: string | null; roots: string[] }): void {
  const root = (override?: string): string => {
    const { active, roots } = getWorkspace();
    const allowed = roots.length > 0 ? roots : (active ? [active] : []);
    const candidate = override ?? active;
    if (!candidate) throw new Error('no workspace folder opened');
    const resolved = path.resolve(candidate);
    const match = allowed.find((r) => path.resolve(r) === resolved);
    if (!match) throw new Error(`root not in workspace: ${candidate}`);
    return match;
  };

  ipcMain.handle('checkpoint:list', () => listCheckpoints(root()));
  ipcMain.handle('checkpoint:create', (_e, label?: string) => createCheckpoint(root(), typeof label === 'string' ? label : undefined));
  ipcMain.handle('checkpoint:restore', (_e, id: string) => restoreCheckpoint(root(), String(id ?? '')));
  ipcMain.handle('checkpoint:delete', (_e, id: string) => deleteCheckpoint(root(), String(id ?? '')));
  ipcMain.handle('checkpoint:diff', (_e, id: string) => checkpointDiff(root(), String(id ?? '')));

  ipcMain.handle('worktree:list', () => listWorktrees(root()));
  ipcMain.handle('worktree:create', (_e, branch: string) => createWorktree(root(), String(branch ?? '')));
  ipcMain.handle('worktree:remove', (_e, target: string) => removeWorktree(root(), String(target ?? '')));
}
