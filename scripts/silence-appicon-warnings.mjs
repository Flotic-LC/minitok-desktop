// Fork patch: this hybrid package ships no resources/product.json and no
// resources/launcher/*.exe (the vendor launcher binary carries third-party
// brand strings), so the ApplicationIcon shortcut-projection paths can never
// succeed and only emit warnings on every window show. Neutralize the warn
// sites; shortcut icon refresh is handled by the packaged exe icon.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const patches = [
  ['p=()=>console.warn("[ApplicationIcon] Windows shortcut projection failed")', 'p=()=>{}'],
  ['o||console.warn("[ApplicationIcon] Public shortcut update declined or failed")', 'o||void 0'],
  ['console.warn("[ApplicationIcon] Windows tray projection failed")', 'void 0'],
];

export default async function silenceAppiconWarnings(context) {
  const candidates = [];
  if (context && context.appOutDir) {
    candidates.push(path.join(context.appOutDir, 'out', 'main', 'electronMain.js'));
  }
  const here = path.dirname(fileURLToPath(import.meta.url));
  candidates.push(path.resolve(here, '../out/main/electronMain.js'));

  let appliedTotal = 0;
  let checked = 0;
  for (const file of candidates) {
    if (!fs.existsSync(file)) continue;
    checked++;
    let text = fs.readFileSync(file, 'utf8');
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
      console.log(`[silence-appicon] applied=${applied} file=${file} node-check=PASS`);
      appliedTotal += applied;
    } else if (!process.exitCode) {
      console.log(`[silence-appicon] nothing to do file=${file}`);
    }
  }
  if (checked === 0) {
    console.log('[silence-appicon] no electronMain.js found to patch');
  }
}

// Allow standalone CLI: node scripts/silence-appicon-warnings.mjs
const invokedDirectly =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  await silenceAppiconWarnings(undefined);
}
