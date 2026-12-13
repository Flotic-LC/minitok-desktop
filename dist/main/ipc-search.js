import { ipcMain } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
const SKIP_DIRS = new Set([
    'node_modules', '.git', 'dist', 'target', '.next', '__pycache__', '.venv', 'venv',
    'release2', 'release3', 'release4', 'release5', 'release6', 'release7', 'release8',
]);
const MAX_DEPTH = 12;
const MAX_SCANNED_FILES = 3000;
const MAX_FILE_BYTES = 512 * 1024;
const MAX_MATCHES_PER_FILE = 5;
const MAX_CONTEXT_LINES = 3;
const TIME_BUDGET_MS = 10_000;
function MinMaxInt(value, min, max) {
    return Math.max(min, Math.min(max, Math.floor(value)));
}
export async function searchWorkspace(root, query, limit = 100, opts = {}) {
    const started = Date.now();
    const trimmed = query.trim();
    const files = [];
    let scanned = 0;
    let truncated = false;
    if (!trimmed)
        return { root, query, files, truncated, scanned, elapsedMs: 0 };
    let matcher;
    if (opts.regex) {
        let re;
        try {
            re = new RegExp(trimmed, opts.caseSensitive ? '' : 'i');
        }
        catch {
            throw new Error('invalid regular expression');
        }
        matcher = (text) => re.test(text);
    }
    else if (opts.caseSensitive) {
        matcher = (text) => text.includes(trimmed);
    }
    else {
        const needle = trimmed.toLowerCase();
        matcher = (text) => text.toLowerCase().includes(needle);
    }
    const deadline = started + TIME_BUDGET_MS;
    async function walk(dir, depth) {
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
            if (Date.now() > deadline) {
                truncated = true;
                return;
            }
            if (entry.name.startsWith('.') || SKIP_DIRS.has(entry.name))
                continue;
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) {
                if (depth < MAX_DEPTH)
                    await walk(full, depth + 1);
                continue;
            }
            if (!entry.isFile())
                continue;
            scanned++;
            if (scanned > MAX_SCANNED_FILES) {
                truncated = true;
                return;
            }
            let size = 0;
            try {
                size = (await fs.promises.stat(full)).size;
            }
            catch {
                continue;
            }
            if (size > MAX_FILE_BYTES)
                continue;
            const nameHit = matcher(entry.name);
            let content = '';
            try {
                content = await fs.promises.readFile(full, 'utf-8');
            }
            catch {
                continue;
            }
            if (content.includes('\u0000'))
                continue;
            const matches = [];
            const contextLines = Math.min(opts.contextLines ?? 1, MAX_CONTEXT_LINES);
            if (nameHit && !matcher(content)) {
                matches.push({ line: 0, text: entry.name, contextBefore: [], contextAfter: [] });
            }
            else {
                const lines = content.split('\n');
                for (let i = 0; i < lines.length && matches.length < MAX_MATCHES_PER_FILE; i++) {
                    if (matcher(lines[i])) {
                        const before = [];
                        const after = [];
                        for (let j = Math.max(0, i - contextLines); j < i; j++) {
                            before.push(lines[j].trim().slice(0, 200));
                        }
                        for (let j = i + 1; j <= Math.min(lines.length - 1, i + contextLines); j++) {
                            after.push(lines[j].trim().slice(0, 200));
                        }
                        matches.push({ line: i + 1, text: lines[i].trim().slice(0, 200), contextBefore: before, contextAfter: after });
                    }
                }
            }
            if (matches.length === 0)
                continue;
            files.push({ path: full, name: entry.name, matches });
            if (files.length >= limit) {
                truncated = true;
                return;
            }
        }
    }
    try {
        const stat = await fs.promises.stat(root);
        if (stat.isDirectory())
            await walk(root, 0);
    }
    catch { /* unreadable root -> empty result */ }
    return { root, query, files, truncated, scanned, elapsedMs: Date.now() - started };
}
const MAX_LISTED_FILES = 5000;
export async function listWorkspaceFiles(root, limit = MAX_LISTED_FILES) {
    const files = [];
    async function walk(dir, depth) {
        if (files.length >= limit)
            return;
        let entries;
        try {
            entries = await fs.promises.readdir(dir, { withFileTypes: true });
        }
        catch {
            return;
        }
        for (const entry of entries) {
            if (files.length >= limit)
                return;
            if (entry.name.startsWith('.') || SKIP_DIRS.has(entry.name))
                continue;
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) {
                if (depth < MAX_DEPTH)
                    await walk(full, depth + 1);
                continue;
            }
            if (entry.isFile())
                files.push(full);
        }
    }
    try {
        await walk(root, 0);
    }
    catch { /* ignore */ }
    return files;
}
export function registerSearchIpc(getWorkspace) {
    ipcMain.handle('search:query', async (_e, payload) => {
        const ws = getWorkspace();
        const opts = {
            caseSensitive: payload.caseSensitive === true,
            regex: payload.regex === true,
            contextLines: typeof payload.contextLines === 'number' ? MinMaxInt(payload.contextLines, 0, 3) : 1,
        };
        const limit = payload.limit ?? 100;
        let roots;
        if (payload.scope === 'all' && ws.roots.length > 0) {
            roots = ws.roots;
        }
        else {
            const r = payload.root || ws.active;
            if (!r)
                throw new Error('no workspace folder opened');
            roots = [r];
        }
        const perRootLimit = Math.max(10, Math.ceil(limit / roots.length));
        const results = await Promise.all(roots.map(r => searchWorkspace(r, payload.query ?? '', perRootLimit, opts)));
        const files = results.flatMap(r => r.files).slice(0, limit);
        const scanned = results.reduce((a, r) => a + r.scanned, 0);
        const elapsedMs = Math.max(...results.map(r => r.elapsedMs), 0);
        const truncated = results.some(r => r.truncated) || files.length >= limit;
        return {
            root: roots[0] ?? '',
            roots,
            query: payload.query ?? '',
            files,
            truncated,
            scanned,
            elapsedMs,
        };
    });
    ipcMain.handle('files:list', async () => {
        const ws = getWorkspace();
        const roots = ws.roots.length > 0 ? ws.roots : (ws.active ? [ws.active] : []);
        if (roots.length === 0)
            return { root: null, roots: [], files: [] };
        const fileSets = await Promise.all(roots.map(r => listWorkspaceFiles(r)));
        const allFiles = Array.from(new Set(fileSets.flat()));
        return { root: ws.active, roots, files: allFiles };
    });
}
//# sourceMappingURL=ipc-search.js.map