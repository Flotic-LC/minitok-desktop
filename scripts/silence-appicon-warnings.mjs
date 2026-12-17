// Fork patch: this hybrid package ships no resources/product.json and no
// resources/launcher/*.exe (the vendor launcher binary carries third-party
// brand strings), so the ApplicationIcon shortcut-projection paths can never
// succeed and only emit warnings on every window show. Neutralize the two
// warn sites; shortcut icon refresh is handled by the packaged exe icon.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const target = new URL('../out/main/electronMain.js', import.meta.url);
const file = target.pathname.replace(/^\/([A-Za-z]:)/, '$1');
let text = fs.readFileSync(file, 'utf8');

const patches = [
  ['p=()=>console.warn("[ApplicationIcon] Windows shortcut projection failed")', 'p=()=>{}'],
  ['o||console.warn("[ApplicationIcon] Public shortcut update declined or failed")', 'o||void 0'],
  ['console.warn("[ApplicationIcon] Windows tray projection failed")', 'void 0'],
];

let applied = 0;
for (const [from, to] of patches) {
  const hits = text.split(from).length - 1;
  if (hits === 1) {
    text = text.replace(from, to);
    applied++;
  } else if (hits === 0) {
    console.log(`[silence-appicon] already applied: ${from.slice(0, 60)}...`);
  } else {
    console.error(`[silence-appicon] expected exactly 1 hit, got ${hits}: ${from.slice(0, 60)}...`);
    process.exitCode = 1;
  }
}

if (applied > 0) {
  fs.writeFileSync(file, text);
  execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
  console.log(`[silence-appicon] applied=${applied} node-check=PASS`);
} else if (!process.exitCode) {
  console.log('[silence-appicon] nothing to do');
}
