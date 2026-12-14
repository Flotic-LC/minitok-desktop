import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const roots = ['dist/renderer', 'dist/main'].filter((p) => fs.existsSync(p));
if (!roots.length) {
  console.log('[strip-brand] no dist roots, skip');
  process.exit(0);
}

const files = [];
function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.(css|js|mjs|html)$/.test(e.name)) files.push(p);
  }
}
roots.forEach(walk);

const brandRe =
  /-apple-system|BlinkMacSystemFont|Apple Color Emoji|Apple SD Gothic|SF Mono|SFMono-Regular|Menlo/i;
const fontOnly = [
  [/-apple-system,?\s*/g, ''],
  [/BlinkMacSystemFont,?\s*/g, ''],
  [/"Apple Color Emoji",?\s*/g, ''],
  [/'Apple Color Emoji',?\s*/g, ''],
  [/"Apple SD Gothic Neo",?\s*/g, ''],
  [/'Apple SD Gothic Neo',?\s*/g, ''],
  [/["']SF Mono["'],?\s*/g, ''],
  [/["']SFMono-Regular["'],?\s*/g, ''],
  [/\bSFMono-Regular,?\s*/g, ''],
  [/["']?Menlo["']?/g, 'ui-monospace'],
  [/ui-monospace(\s*,\s*ui-monospace)+/gi, 'ui-monospace'],
];
const cssExtra = [
  [",\s*,", ','],
  [/,\s*}/g, '}'],
];

let hits = 0;
let reverted = 0;
for (const file of files) {
  const before = fs.readFileSync(file, 'utf8');
  if (!brandRe.test(before)) continue;
  const isJs = /\.(js|mjs)$/i.test(file);
  let after = before;
  for (const [re, to] of fontOnly) after = after.replace(re, to);
  if (!isJs) {
    for (const [re, to] of cssExtra) after = after.replace(re, to);
  }
  if (after === before) continue;
  if (isJs) {
    const checkPath = file + '.strip-check' + path.extname(file);
    fs.writeFileSync(checkPath, after);
    try {
      execFileSync(process.execPath, ['--check', checkPath], {
        stdio: 'pipe',
      });
    } catch {
      reverted++;
      console.log('[strip-brand] REVERT parse fail', file);
      fs.rmSync(checkPath, { force: true });
      continue;
    }
    fs.rmSync(checkPath, { force: true });
  }
  fs.writeFileSync(file, after);
  const n = (
    before.match(
      /-apple-system|BlinkMacSystemFont|Apple Color Emoji|Apple SD Gothic|SF Mono|SFMono-Regular|Menlo/g
    ) || []
  ).length;
  hits += n;
  console.log(
    '[strip-brand]',
    path.relative(process.cwd(), file),
    'tokens~' + n
  );
}
console.log(
  '[strip-brand] done, approx tokens removed:',
  hits,
  'reverted:',
  reverted
);

let qoder = 0;
for (const file of files) {
  const t = fs.readFileSync(file, 'utf8');
  if (t.includes('Qoder') || t.includes('qoder-style')) {
    console.log('QODER HIT', file);
    qoder++;
  }
}
console.log(
  qoder === 0 ? '[strip-brand] Qoder: CLEAN' : '[strip-brand] Qoder FAIL'
);
