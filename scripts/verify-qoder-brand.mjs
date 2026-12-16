import fs from 'node:fs';
import path from 'node:path';
const ROOT = path.resolve(import.meta.dirname, '..');
const patterns = {
  qoder: /Qoder|qoder|QODER/,
  appleSystem: /-apple-system|BlinkMacSystemFont/i,
  appleColor: /Apple Color Emoji/i,
  sfPro: /\bSF Pro\b/i,
  sfMono: /\bSF Mono\b|SFMono-Regular/i,
  menlo: /\bMenlo\b/,
};
const counts = Object.fromEntries(Object.keys(patterns).map(k => [k, 0]));
const samples = Object.fromEntries(Object.keys(patterns).map(k => [k, []]));
function walk(dir) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      if (ent.name === 'node_modules' || ent.name === '.git') continue;
      walk(p);
      continue;
    }
    if (!/\.(js|mjs|cjs|css|html|json)$/i.test(ent.name)) continue;
    if (/licenses?|license/i.test(p)) continue;
    let text;
    try { text = fs.readFileSync(p, 'utf8'); } catch { continue; }
    for (const [k, re] of Object.entries(patterns)) {
      const m = text.match(re);
      if (m) {
        counts[k] += m.length;
        if (samples[k].length < 3) samples[k].push(path.relative(ROOT, p));
      }
    }
  }
}
walk(path.join(ROOT, 'out'));
const verdict = Object.values(counts).every(c => c === 0) ? 'PASS' : 'FAIL';
console.log(JSON.stringify({ counts, samples, verdict }, null, 2));
