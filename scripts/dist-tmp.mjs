import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';

const out = path.join(os.tmpdir(), 'opencode', 'minitok-release');
console.log(`[dist:tmp] output -> ${out}`);

const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const result = spawnSync(npx, ['electron-builder', `--config.directories.output=${out}`], {
  stdio: 'inherit',
  shell: true,
});
process.exit(result.status ?? 1);
