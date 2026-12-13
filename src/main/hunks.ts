import { ipcMain } from 'electron';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { gitToplevel, runGit } from './git.js';
import type { DiffHunk, GitCommandResult, HunkAction } from '../shared/types.js';

const MAX_PATCH_BYTES = 2 * 1024 * 1024;

interface ParsedDiff {
  header: string;
  hunks: DiffHunk[];
}

export function parseDiff(text: string): ParsedDiff {
  const headerLines: string[] = [];
  const hunks: DiffHunk[] = [];
  let current: DiffHunk | null = null;

  for (const line of text.split(/\r?\n/)) {
    if (line.startsWith('@@')) {
      if (current) hunks.push(current);
      const match = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(line);
      current = {
        index: hunks.length,
        header: line,
        oldStart: match ? Number(match[1]) : 0,
        oldLines: match && match[2] !== undefined ? Number(match[2]) : 1,
        newStart: match ? Number(match[3]) : 0,
        newLines: match && match[4] !== undefined ? Number(match[4]) : 1,
        lines: [line],
      };
    } else if (current) {
      current.lines.push(line);
    } else {
      headerLines.push(line);
    }
  }
  if (current) hunks.push(current);
  return { header: headerLines.join('\n'), hunks };
}

function resolveRepoPath(root: string, workspaceRoot: string, file: string): string | null {
  const abs = path.resolve(workspaceRoot, file);
  const rel = path.relative(root, abs);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return null;
  return rel.split(path.sep).join('/');
}

async function diffText(root: string, rel: string, staged: boolean): Promise<string> {
  const args = ['-c', 'core.quotepath=false', 'diff'];
  if (staged) args.push('--cached');
  else args.push('HEAD');
  args.push('--', rel);
  const res = await runGit(root, args);
  return res.code === 0 ? res.stdout : '';
}

export async function getHunks(workspaceRoot: string, file: string, staged = false): Promise<DiffHunk[]> {
  const root = await gitToplevel(workspaceRoot);
  if (!root) return [];
  const rel = resolveRepoPath(root, workspaceRoot, file);
  if (!rel) return [];
  const text = await diffText(root, rel, staged);
  return parseDiff(text).hunks;
}

export async function applyHunk(
  workspaceRoot: string,
  file: string,
  index: number,
  action: HunkAction,
): Promise<GitCommandResult> {
  const root = await gitToplevel(workspaceRoot);
  if (!root) return { ok: false, output: 'Not a git repository' };
  const rel = resolveRepoPath(root, workspaceRoot, file);
  if (!rel) return { ok: false, output: 'path is outside the repository' };

  const stagedSource = action === 'unstage';
  const text = await diffText(root, rel, stagedSource);
  const parsed = parseDiff(text);
  const hunk = parsed.hunks[index];
  if (!hunk) return { ok: false, output: `Hunk ${index} not found (file may have changed)` };

  const patch = `${parsed.header}\n${hunk.lines.join('\n')}\n`;
  if (Buffer.byteLength(patch) > MAX_PATCH_BYTES) return { ok: false, output: 'Hunk patch is too large' };

  const tmp = path.join(os.tmpdir(), `minitok-hunk-${crypto.randomBytes(4).toString('hex')}.patch`);
  fs.writeFileSync(tmp, patch, 'utf-8');
  try {
    const args = ['apply'];
    if (action === 'stage') args.push('--cached');
    if (action === 'revert') args.push('-R');
    if (action === 'unstage') args.push('-R', '--cached');
    args.push(tmp);
    const res = await runGit(root, args);
    return {
      ok: res.code === 0,
      output: (res.stdout + res.stderr).trim() || `${action} applied to ${rel}`,
    };
  } finally {
    try { fs.rmSync(tmp, { force: true }); } catch { /* ignore */ }
  }
}

export function registerHunksIpc(getWorkspace: () => { active: string | null; roots: string[] }): void {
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

  ipcMain.handle('git:hunks', (_e, file: string, staged?: boolean, root?: string) =>
    getHunks(resolveRoot(root), String(file ?? ''), staged === true));
  ipcMain.handle('git:hunk-apply', (_e, file: string, index: number, action: HunkAction, root?: string) =>
    applyHunk(resolveRoot(root), String(file ?? ''), Number(index) || 0, action));
}
