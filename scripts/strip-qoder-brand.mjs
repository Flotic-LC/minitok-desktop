import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..');
const EXT = new Set(['.js', '.mjs', '.cjs', '.css', '.html', '.json']);
const SKIP = /licenses?|license|third[-_ ]party|NOTICE/i;

const replacements = [
  [/QODERWORK/g, 'MINITOKWORK'],
  [/QODERCN/g, 'MINITOKCN'],
  [/QODERCLI/g, 'MINITOKCLI'],
  [/QODERBOT/g, 'MINITOKBOT'],
  [/QODER_/g, 'MINITOK_'],
  [/\bQODER\b/g, 'MINITOK'],
  [/Qoder/g, 'Minitok'],
  [/qoderwork/g, 'minitokwork'],
  [/qodercli/g, 'minitokcli'],
  [/qoderapp/g, 'minitokapp'],
  [/qoderbot/g, 'minitokbot'],
  [/qoder/g, 'minitok'],
  [/\bQoder\b/g, 'minitok'],
  [/-apple-system,?\s*/gi, ''],
  [/BlinkMacSystemFont,?\s*/gi, ''],
  [/"Apple Color Emoji",?\s*/gi, ''],
  [/'Apple Color Emoji',?\s*/gi, ''],
  [/Apple Color Emoji,?\s*/gi, ''],
  [/"SF Pro Text",?\s*/gi, 'system-ui'],
  [/'SF Pro Text',?\s*/gi, 'system-ui'],
  [/\bSF Pro Text\b/g, 'system-ui'],
  [/\bSF Pro\b/g, 'system-ui'],
  [/\bSF Mono\b/g, 'ui-monospace'],
  [/\bSFMono-Regular\b/g, 'ui-monospace'],
  [/\bMenlo\b/g, 'ui-monospace'],
];

let files = 0, hits = 0, skipped = 0;
function walk(dir) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      if (ent.name === 'node_modules' || ent.name === '.git') continue;
      walk(p);
      continue;
    }
    const ext = path.extname(ent.name).toLowerCase();
    if (!EXT.has(ext)) continue;
    if (SKIP.test(p)) { skipped++; continue; }
    let text;
    try { text = fs.readFileSync(p, 'utf8'); } catch { continue; }
    if (!/Qoder|qoder|QODER|-apple-system|BlinkMacSystemFont|Apple Color Emoji|SF Pro|SF Mono|SFMono-Regular|Menlo/.test(text)) continue;
    let after = text;
    for (const [re, to] of replacements) after = after.replace(re, to);
    if (after === text) continue;
    if (ext === '.js' || ext === '.mjs' || ext === '.cjs') {
      const check = p + '.strip-check' + ext;
      fs.writeFileSync(check, after);
      try {
        execFileSync(process.execPath, ['--check', check], { stdio: 'pipe' });
      } catch {
        skipped++;
        fs.rmSync(check, { force: true });
        continue;
      }
      fs.rmSync(check, { force: true });
    }
    fs.writeFileSync(p, after);
    files++;
    const m = text.match(/Qoder|qoder|QODER/g);
    hits += m ? m.length : 0;
  }
}
walk(path.join(ROOT, 'out'));
console.log(JSON.stringify({ filesRewritten: files, tokenHits: hits, skipped }, null, 2));
