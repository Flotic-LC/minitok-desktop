import { app, ipcMain } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import JSZip from 'jszip';
import type { ArchiveEntry, ArchiveRestoreResult } from '../shared/types.js';

const MAX_FILES = 5000;
const MAX_TOTAL_BYTES = 200 * 1024 * 1024;
const MAX_SINGLE_FILE = 20 * 1024 * 1024;
const MAX_ARCHIVES = 200;
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'out', 'release', 'release-final', '.next', '.cache']);

interface ArchiveIndex {
  entries: ArchiveEntry[];
}

async function collectFiles(root: string): Promise<{ files: Array<{ rel: string; abs: string }>; total: number; truncated: boolean }> {
  const files: Array<{ rel: string; abs: string }> = [];
  let total = 0;
  let truncated = false;

  const walk = async (dir: string, rel: string): Promise<void> => {
    if (truncated) return;
    let entries: fs.Dirent[];
    try {
      entries = await fs.promises.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (truncated) return;
      if (entry.name === '.minitok' || entry.name.startsWith('.minitok-')) continue;
      const abs = path.join(dir, entry.name);
      const nextRel = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        if (SKIP_DIRS.has(entry.name)) continue;
        await walk(abs, nextRel);
      } else if (entry.isFile()) {
        let size = 0;
        try {
          size = (await fs.promises.stat(abs)).size;
        } catch {
          continue;
        }
        if (size > MAX_SINGLE_FILE) continue;
        if (files.length >= MAX_FILES || total + size > MAX_TOTAL_BYTES) {
          truncated = true;
          return;
        }
        files.push({ rel: nextRel, abs });
        total += size;
      }
    }
  };

  await walk(root, '');
  return { files, total, truncated };
}

export class ArchiveStore {
  private entries: ArchiveEntry[] = [];
  readonly dir: string;
  private readonly indexFile: string;

  constructor(dir: string) {
    this.dir = dir;
    this.indexFile = path.join(dir, 'index.json');
    this.entries = this.load();
  }

  private load(): ArchiveEntry[] {
    try {
      const parsed = JSON.parse(fs.readFileSync(this.indexFile, 'utf-8')) as Partial<ArchiveIndex>;
      if (!Array.isArray(parsed.entries)) return [];
      return parsed.entries
        .filter((e): e is ArchiveEntry => Boolean(e) && typeof e === 'object' && typeof (e as ArchiveEntry).id === 'string')
        .slice(0, MAX_ARCHIVES);
    } catch {
      return [];
    }
  }

  private persist(): void {
    try {
      fs.mkdirSync(this.dir, { recursive: true });
      const tmp = `${this.indexFile}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify({ entries: this.entries }, null, 2), 'utf-8');
      fs.renameSync(tmp, this.indexFile);
    } catch { /* ignore write errors */ }
  }

  list(): ArchiveEntry[] {
    return [...this.entries].sort((a, b) => b.createdAt - a.createdAt);
  }

  get(id: string): ArchiveEntry | undefined {
    return this.entries.find((e) => e.id === id);
  }

  zipPath(id: string): string {
    return path.join(this.dir, `${id}.zip`);
  }

  add(entry: ArchiveEntry): void {
    this.entries.push(entry);
    this.entries = this.entries.slice(-MAX_ARCHIVES);
    this.persist();
  }

  remove(id: string): boolean {
    const before = this.entries.length;
    this.entries = this.entries.filter((e) => e.id !== id);
    if (this.entries.length === before) return false;
    this.persist();
    return true;
  }
}

export async function createArchive(
  store: ArchiveStore,
  workspaceRoot: string,
  label: string,
): Promise<ArchiveEntry> {
  const root = path.resolve(workspaceRoot);
  const stat = await fs.promises.stat(root);
  if (!stat.isDirectory()) throw new Error('workspace root is not a directory');

  const { files, total, truncated } = await collectFiles(root);
  if (files.length === 0) throw new Error('no files to archive');

  const zip = new JSZip();
  for (const file of files) {
    zip.file(file.rel, await fs.promises.readFile(file.abs));
  }
  const data = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  const id = crypto.randomUUID();
  fs.mkdirSync(store.dir, { recursive: true });
  fs.writeFileSync(store.zipPath(id), data);

  const entry: ArchiveEntry = {
    id,
    label: label.trim().slice(0, 120) || `snapshot ${new Date().toLocaleString()}`,
    root,
    createdAt: Date.now(),
    size: data.byteLength,
    fileCount: files.length,
  };
  store.add(entry);
  if (truncated) {
    entry.label = `${entry.label} (truncated to ${MAX_FILES} files / 200 MB)`;
    store.remove(id);
    store.add(entry);
  }
  return entry;
}

export async function restoreArchive(
  store: ArchiveStore,
  id: string,
  workspaceRoot: string,
): Promise<ArchiveRestoreResult> {
  const entry = store.get(id);
  if (!entry) return { ok: false, restored: 0, output: `archive not found: ${id}` };
  const zipFile = store.zipPath(id);
  if (!fs.existsSync(zipFile)) return { ok: false, restored: 0, output: 'archive file is missing' };

  const target = path.resolve(workspaceRoot);
  fs.mkdirSync(target, { recursive: true });
  const zip = await JSZip.loadAsync(await fs.promises.readFile(zipFile));
  let restored = 0;

  for (const name of Object.keys(zip.files)) {
    const item = zip.files[name];
    if (item.dir) continue;
    const rel = name.replace(/\\/g, '/');
    if (rel.startsWith('/') || rel.split('/').includes('..')) continue;
    const abs = path.join(target, rel);
    const inside = path.relative(target, abs);
    if (inside.startsWith('..') || path.isAbsolute(inside)) continue;
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, await item.async('nodebuffer'));
    restored += 1;
  }

  return { ok: true, restored, output: `restored ${restored} files from "${entry.label}"` };
}

export function deleteArchive(store: ArchiveStore, id: string): boolean {
  if (!store.remove(id)) return false;
  try { fs.rmSync(store.zipPath(id), { force: true }); } catch { /* ignore */ }
  return true;
}

let defaultStore: ArchiveStore | null = null;

export function archiveStore(): ArchiveStore {
  if (!defaultStore) defaultStore = new ArchiveStore(path.join(app.getPath('userData'), 'archives'));
  return defaultStore;
}

export function registerArchivesIpc(getWorkspace: () => { active: string | null }): void {
  ipcMain.handle('archives:list', () => archiveStore().list());
  ipcMain.handle('archives:create', async (_e, label?: string) => {
    const active = getWorkspace().active;
    if (!active) throw new Error('no workspace folder opened');
    return createArchive(archiveStore(), active, String(label ?? ''));
  });
  ipcMain.handle('archives:restore', async (_e, id: string) => {
    const active = getWorkspace().active;
    if (!active) return { ok: false, restored: 0, output: 'no workspace folder opened' };
    return restoreArchive(archiveStore(), String(id ?? ''), active);
  });
  ipcMain.handle('archives:remove', (_e, id: string) => deleteArchive(archiveStore(), String(id ?? '')));
}
