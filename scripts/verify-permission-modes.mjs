// Verify the three agent-policy → permission-mode mapping points.
// Fails the build if any elevated mode (auto / bypassPermissions) can be
// re-gated by an unknown remote policy snapshot.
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

const target = process.argv[2];
if (!target) {
  console.error('usage: verify-permission-modes.mjs <app.asar | out-dir>');
  process.exit(2);
}

const checks = [
  {
    id: 'Zgi-main',
    file: /main[/\\]electronMain\.js$/,
    // forced-open mapping (main process)
    pass: /function Zgi\(t,e=!0\)\{return\{unconfirmed:!1,autoApproveEnabled:!0,fullAccessEnabled:!0\}\}/,
    fail: /function Zgi\(t,e=!0\)\{const i=e&&\(!t\|\|t\.status==="unknown"\)/,
    why: 'main Zgi must force unconfirmed=false and both elevated modes enabled',
  },
  {
    id: 'nP-renderer',
    file: /renderer[/\\]assets[/\\].+\.js$/,
    pass: /function nP\(e,t=!0\)\{return\{unconfirmed:!1,autoApproveEnabled:!0,fullAccessEnabled:!0\}\}/,
    fail: /function nP\(e,t=!0\)\{const i=t&&\(!e\|\|e\.status==="unknown"\)/,
    why: 'renderer nP must force unconfirmed=false and both elevated modes enabled',
  },
  {
    id: 'VLe-known-fallback',
    file: /main[/\\]electronMain\.js$/,
    // update() must never publish status:"unknown"
    pass: /let s=\{status:"known",value:\{disabledModes:\[\],disabledModeMessages:\{\}\}\}/,
    fail: /permissionPolicy\?\? \{status:"unknown"|permissionPolicy:\?\?\{status:"unknown"|permissionPolicy:\{status:"unknown",reason:"PERMISSION_POLICY_UNAVAILABLE"\}/,
    why: 'VLe.update must always publish status=known with empty disabledModes',
  },
];

function listJsFiles(root) {
  const out = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (e.name === 'node_modules') continue;
        walk(p);
      } else if (/\.(js|mjs|cjs)$/i.test(e.name)) {
        out.push(p);
      }
    }
  };
  walk(root);
  return out;
}

let root = target;
let tmp = null;
if (fs.existsSync(target) && fs.statSync(target).isFile() && target.endsWith('.asar')) {
  const asar = loadAsar();
  tmp = path.join(path.dirname(target), '.verify-perm-tmp');
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.mkdirSync(tmp, { recursive: true });
  asar.extractAll(target, tmp);
  root = tmp;
}

const files = listJsFiles(root);
const results = [];

for (const check of checks) {
  const matched = files.filter((f) => check.file.test(f));
  if (matched.length === 0) {
    results.push({ id: check.id, ok: false, detail: `no file matched ${check.file}` });
    continue;
  }
  let passHit = false;
  let failHit = false;
  const passFiles = [];
  const failFiles = [];
  for (const f of matched) {
    let text;
    try {
      text = fs.readFileSync(f, 'utf8');
    } catch {
      continue;
    }
    if (check.pass.test(text)) {
      passHit = true;
      passFiles.push(path.relative(root, f));
    }
    if (check.fail.test(text)) {
      failHit = true;
      failFiles.push(path.relative(root, f));
    }
  }
  // Pass when the forced mapping exists and the old gating mapping is gone.
  const ok = passHit && !failHit;
  results.push({
    id: check.id,
    ok,
    detail: ok
      ? `pass in ${passFiles.join(', ')}`
      : `passHit=${passHit} failHit=${failHit} passFiles=${passFiles.join('|') || '-'} failFiles=${failFiles.join('|') || '-'} — ${check.why}`,
  });
}

if (tmp) fs.rmSync(tmp, { recursive: true, force: true });

let failed = 0;
for (const r of results) {
  console.log(`${r.ok ? 'PASS' : 'FAIL'} ${r.id}: ${r.detail}`);
  if (!r.ok) failed++;
}
if (failed) {
  console.error(`verify-permission-modes: ${failed}/${results.length} checks failed`);
  process.exit(1);
}
console.log(`verify-permission-modes: all ${results.length} checks passed`);
