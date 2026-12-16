import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

function loadAsar() {
  const local = createRequire(import.meta.url);
  try {
    return local('@electron/asar');
  } catch {
    const parent = path.resolve(import.meta.dirname, '../../minitok-desktop/node_modules/@electron/asar');
    return local(parent);
  }
}

const asarPath = process.argv[2];
if (!asarPath || !fs.existsSync(asarPath)) {
  console.error('usage: verify-asar-brand.mjs <path/to/app.asar>');
  process.exit(2);
}
const asar = loadAsar();
const tmp = path.join(path.dirname(asarPath), '.verify-asar-tmp');
fs.rmSync(tmp, { recursive: true, force: true });
fs.mkdirSync(tmp, { recursive: true });
asar.extractAll(asarPath, tmp);

const pats = {
  qoder: /qoder/i,
  appleSystem: /-apple-system/g,
  blink: /BlinkMacSystemFont/g,
  appleColor: /Apple Color Emoji/g,
  appleSd: /Apple SD Gothic/g,
  appleHIG: /Apple HIG|Human Interface Guidelines/g,
  sfPro: /SF Pro\b/g,
  sfMono: /SF Mono|SFMono-Regular/g,
  menlo: /Menlo/g,
  appleVar: /--apple-/g,
};
const counts = Object.fromEntries(Object.keys(pats).map((k) => [k, 0]));
const samples = Object.fromEntries(Object.keys(pats).map((k) => [k, []]));

function scanDir(dir, prefix) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { scanDir(p, prefix); continue; }
    if (!/\.(js|mjs|cjs|css|html|json|ts|tsx|md|txt)$/i.test(e.name)) continue;
    if (/licenses?|license|third[-_ ]party|NOTICE/i.test(p)) continue;
    let text;
    try { text = fs.readFileSync(p, 'utf8'); } catch { continue; }
    const rel = prefix + path.relative(tmp, p).split(path.sep).join('/');
    for (const [k, re] of Object.entries(pats)) {
      const m = text.match(re);
      if (!m) continue;
      counts[k] += m.length;
      if (samples[k].length < 5) samples[k].push(rel);
    }
  }
}
scanDir(tmp, '');
fs.rmSync(tmp, { recursive: true, force: true });

const unpacked = asarPath.replace(/app\.asar$/, 'app.asar.unpacked');
if (fs.existsSync(unpacked)) {
  const tmp2 = path.join(path.dirname(asarPath), '.verify-unpacked-tmp');
  fs.rmSync(tmp2, { recursive: true, force: true });
  fs.mkdirSync(tmp2, { recursive: true });
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { walk(p); continue; }
      if (!/\.(js|mjs|cjs|css|html|json|ts|tsx|md|txt)$/i.test(e.name)) continue;
      if (/licenses?|license|third[-_ ]party|NOTICE/i.test(p)) continue;
      let text;
      try { text = fs.readFileSync(p, 'utf8'); } catch { continue; }
      const rel = 'unpacked/' + path.relative(unpacked, p).split(path.sep).join('/');
      for (const [k, re] of Object.entries(pats)) {
        const m = text.match(re);
        if (!m) continue;
        counts[k] += m.length;
        if (samples[k].length < 5) samples[k].push(rel);
      }
    }
  };
  walk(unpacked);
  fs.rmSync(tmp2, { recursive: true, force: true });
}

const bad = Object.keys(pats).filter((k) => counts[k] > 0);
console.log(JSON.stringify({ asarPath, counts, samples, verdict: bad.length ? 'FAIL' : 'PASS' }, null, 2));
process.exit(bad.length ? 1 : 0);
