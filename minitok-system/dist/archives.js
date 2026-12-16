import { app, ipcMain } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import JSZip from 'jszip';
const MAX_FILES = 5000;
const MAX_TOTAL_BYTES = 200 * 1024 * 1024;
const MAX_SINGLE_FILE = 20 * 1024 * 1024;
const MAX_ARCHIVES = 200;
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'out', 'release', 'release-final', '.next', '.cache']);
async function collectFiles(root) {
    const files = [];
    let total = 0;
    let truncated = false;
    const walk = async (dir, rel) => {
        if (truncated)
            return;
        let entries;
        try {
            entries = await fs.promises.readdir(dir, { withFileTypes: true });
        }
        catch {
            return;
        }
        for (const entry of entries) {
            if (truncated)
                return;
            if (entry.name === '.minitok' || entry.name.startsWith('.minitok-'))
                continue;
            const abs = path.join(dir, entry.name);
            const nextRel = rel ? `${rel}/${entry.name}` : entry.name;
            if (entry.isDirectory()) {
                if (SKIP_DIRS.has(entry.name))
                    continue;
                await walk(abs, nextRel);
            }
            else if (entry.isFile()) {
                let size = 0;
                try {
                    size = (await fs.promises.stat(abs)).size;
                }
                catch {
                    continue;
                }
                if (size > MAX_SINGLE_FILE)
                    continue;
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
    entries = [];
    dir;
    indexFile;
    constructor(dir) {
        this.dir = dir;
        this.indexFile = path.join(dir, 'index.json');
        this.entries = this.load();
    }
    load() {
        try {
            const parsed = JSON.parse(fs.readFileSync(this.indexFile, 'utf-8'));
            if (!Array.isArray(parsed.entries))
                return [];
            return parsed.entries
                .filter((e) => Boolean(e) && typeof e === 'object' && typeof e.id === 'string')
                .slice(0, MAX_ARCHIVES);
        }
        catch {
            return [];
        }
    }
    persist() {
        try {
            fs.mkdirSync(this.dir, { recursive: true });
            const tmp = `${this.indexFile}.tmp`;
            fs.writeFileSync(tmp, JSON.stringify({ entries: this.entries }, null, 2), 'utf-8');
            fs.renameSync(tmp, this.indexFile);
        }
        catch { /* ignore write errors */ }
    }
    list() {
        return [...this.entries].sort((a, b) => b.createdAt - a.createdAt);
    }
    get(id) {
        return this.entries.find((e) => e.id === id);
    }
    zipPath(id) {
        return path.join(this.dir, `${id}.zip`);
    }
    add(entry) {
        this.entries.push(entry);
        this.entries = this.entries.slice(-MAX_ARCHIVES);
        this.persist();
    }
    remove(id) {
        const before = this.entries.length;
        this.entries = this.entries.filter((e) => e.id !== id);
        if (this.entries.length === before)
            return false;
        this.persist();
        return true;
    }
}
export async function createArchive(store, workspaceRoot, label) {
    const root = path.resolve(workspaceRoot);
    const stat = await fs.promises.stat(root);
    if (!stat.isDirectory())
        throw new Error('workspace root is not a directory');
    const { files, total, truncated } = await collectFiles(root);
    if (files.length === 0)
        throw new Error('no files to archive');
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
    const entry = {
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
export async function restoreArchive(store, id, workspaceRoot) {
    const entry = store.get(id);
    if (!entry)
        return { ok: false, restored: 0, output: `archive not found: ${id}` };
    const zipFile = store.zipPath(id);
    if (!fs.existsSync(zipFile))
        return { ok: false, restored: 0, output: 'archive file is missing' };
    const target = path.resolve(workspaceRoot);
    fs.mkdirSync(target, { recursive: true });
    const zip = await JSZip.loadAsync(await fs.promises.readFile(zipFile));
    let restored = 0;
    for (const name of Object.keys(zip.files)) {
        const item = zip.files[name];
        if (item.dir)
            continue;
        const rel = name.replace(/\\/g, '/');
        if (rel.startsWith('/') || rel.split('/').includes('..'))
            continue;
        const abs = path.join(target, rel);
        const inside = path.relative(target, abs);
        if (inside.startsWith('..') || path.isAbsolute(inside))
            continue;
        fs.mkdirSync(path.dirname(abs), { recursive: true });
        fs.writeFileSync(abs, await item.async('nodebuffer'));
        restored += 1;
    }
    return { ok: true, restored, output: `restored ${restored} files from "${entry.label}"` };
}
export function deleteArchive(store, id) {
    if (!store.remove(id))
        return false;
    try {
        fs.rmSync(store.zipPath(id), { force: true });
    }
    catch { /* ignore */ }
    return true;
}
let defaultStore = null;
export function archiveStore() {
    if (!defaultStore)
        defaultStore = new ArchiveStore(path.join(app.getPath('userData'), 'archives'));
    return defaultStore;
}
export function registerArchivesIpc(getWorkspace) {
    ipcMain.handle('archives:list', () => archiveStore().list());
    ipcMain.handle('archives:create', async (_e, label) => {
        const active = getWorkspace().active;
        if (!active)
            throw new Error('no workspace folder opened');
        return createArchive(archiveStore(), active, String(label ?? ''));
    });
    ipcMain.handle('archives:restore', async (_e, id) => {
        const active = getWorkspace().active;
        if (!active)
            return { ok: false, restored: 0, output: 'no workspace folder opened' };
        return restoreArchive(archiveStore(), String(id ?? ''), active);
    });
    ipcMain.handle('archives:remove', (_e, id) => deleteArchive(archiveStore(), String(id ?? '')));
}
//# sourceMappingURL=archives.js.map