import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..');
const SRC = path.join(ROOT, 'node_modules/@qoder-ai/qoder-agent-sdk');
const DST = path.join(ROOT, 'node_modules/@minitok-ai/minitok-agent-sdk');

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
];

function strip(text) {
  let out = text;
  for (const [re, to] of replacements) out = out.replace(re, to);
  return out;
}

if (!fs.existsSync(path.join(SRC, 'dist/index.js'))) {
  if (fs.existsSync(path.join(DST, 'dist/index.js'))) {
    console.log(JSON.stringify({ skipped: true, reason: 'source sdk absent; keeping existing @minitok-ai package' }));
    process.exit(0);
  }
  console.error('agent sdk source missing: ' + SRC);
  process.exit(1);
}

fs.mkdirSync(path.join(DST, 'dist/protocol'), { recursive: true });
const copies = [
  ['dist/index.js', 'dist/index.js', true],
  ['dist/protocol/index.js', 'dist/protocol/index.js', true],
  ['dist/runtime-manifest.json', 'dist/runtime-manifest.json', true],
  ['LICENSE', 'LICENSE', false],
];
for (const [from, to, doStrip] of copies) {
  const src = fs.readFileSync(path.join(SRC, from), 'utf8');
  fs.writeFileSync(path.join(DST, to), doStrip ? strip(src) : src, 'utf8');
}
fs.writeFileSync(path.join(DST, 'index.js'), "export * from './dist/index.js';\n", 'utf8');
fs.writeFileSync(path.join(DST, 'protocol.js'), "export * from './dist/protocol/index.js';\n", 'utf8');
fs.writeFileSync(path.join(DST, 'package.json'), JSON.stringify({
  name: '@minitok-ai/minitok-agent-sdk',
  version: '1.0.62-alpha.30',
  description: 'Agent SDK for the minitok desktop runtime.',
  type: 'module',
  main: './index.js',
  types: './index.d.ts',
  exports: {
    '.': { types: './index.d.ts', default: './index.js' },
    './protocol': { types: './protocol.d.ts', default: './protocol.js' },
  },
  dependencies: { '@modelcontextprotocol/sdk': '^1.30.0' },
  peerDependencies: { zod: '^3.25.0 || ^4.0.0' },
}, null, 2) + '\n', 'utf8');

for (const f of ['index.js', 'protocol.js', 'dist/index.js', 'dist/protocol/index.js']) {
  execFileSync(process.execPath, ['--check', path.join(DST, f)], { stdio: 'pipe' });
}
console.log(JSON.stringify({ prepared: true, target: DST }));
