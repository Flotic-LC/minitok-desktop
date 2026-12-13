import { app, ipcMain, shell } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { pluginSkillDirs } from './plugins.js';
const MAX_SKILL_BYTES = 200 * 1024;
const MAX_REF_BYTES = 512 * 1024;
const MAX_SKILLS = 200;
const MAX_REFERENCES = 100;
export function userSkillsDir() {
    return path.join(app.getPath('userData'), 'skills');
}
export function workspaceSkillsDir(root) {
    return path.join(root, '.minitok', 'skills');
}
export function skillDirs(roots) {
    return [...roots.map(workspaceSkillsDir), userSkillsDir()];
}
function parseFrontmatter(raw) {
    if (!raw.startsWith('---'))
        return { body: raw };
    const end = raw.indexOf('\n---', 3);
    if (end === -1)
        return { body: raw };
    const fm = raw.slice(3, end);
    const body = raw.slice(end + 4).replace(/^\r?\n/, '');
    const lines = fm.split(/\r?\n/);
    const meta = {};
    for (let i = 0; i < lines.length; i++) {
        const m = /^([A-Za-z0-9_-]+)\s*:\s*(.*)$/.exec(lines[i]);
        if (!m)
            continue;
        const key = m[1].toLowerCase();
        let value = m[2].trim();
        if (value === '>' || value === '>-' || value === '|' || value === '|-') {
            const parts = [];
            while (i + 1 < lines.length && /^\s+/.test(lines[i + 1])) {
                i++;
                parts.push(lines[i].trim());
            }
            value = parts.join(value.startsWith('>') ? ' ' : '\n');
        }
        meta[key] = value.replace(/^["']|["']$/g, '').trim();
    }
    return { name: meta.name, description: meta.description, body };
}
export function discoverSkills(dirs) {
    const out = [];
    const seen = new Set();
    const userDir = userSkillsDir();
    for (const dir of dirs) {
        let entries;
        try {
            entries = fs.readdirSync(dir, { withFileTypes: true });
        }
        catch {
            continue;
        }
        for (const entry of entries) {
            if (entry.name.startsWith('.'))
                continue;
            const full = path.join(dir, entry.name);
            let skillFile = null;
            if (entry.isDirectory()) {
                const candidate = path.join(full, 'SKILL.md');
                if (fs.existsSync(candidate))
                    skillFile = candidate;
            }
            else if (entry.isFile() && entry.name.toLowerCase().endsWith('.md')) {
                skillFile = full;
            }
            if (!skillFile)
                continue;
            const id = entry.isDirectory() ? entry.name : entry.name.replace(/\.md$/i, '');
            if (seen.has(id))
                continue;
            let raw = '';
            try {
                if (fs.statSync(skillFile).size > MAX_SKILL_BYTES)
                    continue;
                raw = fs.readFileSync(skillFile, 'utf-8');
            }
            catch {
                continue;
            }
            const meta = parseFrontmatter(raw);
            out.push({
                id,
                name: meta.name || id,
                description: meta.description || '',
                path: skillFile,
                dir: entry.isDirectory() ? full : path.dirname(full),
                scope: path.resolve(dir) === path.resolve(userDir) ? 'user' : 'workspace',
            });
            seen.add(id);
            if (out.length >= MAX_SKILLS)
                return out;
        }
    }
    return out;
}
function listReferences(skillDir) {
    const refs = [];
    const base = path.join(skillDir, 'references');
    const walk = (dir, depth) => {
        if (depth > 3 || refs.length >= MAX_REFERENCES)
            return;
        let entries;
        try {
            entries = fs.readdirSync(dir, { withFileTypes: true });
        }
        catch {
            return;
        }
        for (const entry of entries) {
            if (entry.name.startsWith('.'))
                continue;
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) {
                walk(full, depth + 1);
            }
            else if (entry.isFile()) {
                try {
                    refs.push({
                        path: path.relative(skillDir, full).split(path.sep).join('/'),
                        size: fs.statSync(full).size,
                    });
                }
                catch { /* ignore */ }
            }
        }
    };
    walk(base, 0);
    return refs.sort((a, b) => a.path.localeCompare(b.path));
}
export function readSkillDetail(skill) {
    const raw = fs.readFileSync(skill.path, 'utf-8');
    const meta = parseFrontmatter(raw);
    return {
        ...skill,
        name: meta.name || skill.name,
        description: meta.description || skill.description,
        content: meta.body,
        references: listReferences(skill.dir),
    };
}
export function readSkillReference(skill, relPath) {
    try {
        const target = path.resolve(skill.dir, relPath);
        const rel = path.relative(skill.dir, target);
        if (rel.startsWith('..') || path.isAbsolute(rel)) {
            return { ok: false, content: 'Error: path is outside the skill directory' };
        }
        const stat = fs.statSync(target);
        if (!stat.isFile())
            return { ok: false, content: 'Error: not a file' };
        if (stat.size > MAX_REF_BYTES) {
            return { ok: false, content: `Error: reference is ${Math.round(stat.size / 1024)} KB, over ${MAX_REF_BYTES / 1024} KB limit` };
        }
        const content = fs.readFileSync(target, 'utf-8');
        if (content.includes('\u0000'))
            return { ok: false, content: 'Error: binary file' };
        return { ok: true, content };
    }
    catch (err) {
        return { ok: false, content: `Error: ${err instanceof Error ? err.message : String(err)}` };
    }
}
export function findSkill(roots, idOrName) {
    const needle = idOrName.trim().toLowerCase();
    return discoverSkills([...skillDirs(roots), ...pluginSkillDirs(roots)]).find((s) => s.id.toLowerCase() === needle || s.name.toLowerCase() === needle);
}
export function registerSkillsIpc(getWorkspace) {
    ipcMain.handle('skills:list', () => discoverSkills([...skillDirs(getWorkspace().roots), ...pluginSkillDirs(getWorkspace().roots)]));
    ipcMain.handle('skills:get', (_e, id) => {
        const skill = findSkill(getWorkspace().roots, String(id ?? ''));
        if (!skill)
            throw new Error(`skill not found: ${id}`);
        return readSkillDetail(skill);
    });
    ipcMain.handle('skills:openFolder', async () => {
        const dir = userSkillsDir();
        fs.mkdirSync(dir, { recursive: true });
        await shell.openPath(dir);
        return { ok: true, dir };
    });
}
//# sourceMappingURL=skills.js.map