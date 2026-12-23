// electron-builder afterPack hook: fail the pack if agent-policy permission
// mappings can re-gate auto / bypassPermissions.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const script = path.join(path.dirname(fileURLToPath(import.meta.url)), 'verify-permission-modes.mjs');

export default async function verifyPermissionModesHook(context) {
  const appOutDir = context.appOutDir;
  const resources = path.join(appOutDir, 'resources');
  const asarPath = path.join(resources, 'app.asar');
  const outDir = path.join(resources, 'app', 'out');

  let target = null;
  if (fs.existsSync(asarPath)) target = asarPath;
  else if (fs.existsSync(outDir)) target = outDir;
  else if (fs.existsSync(path.join(resources, 'app.asar'))) target = path.join(resources, 'app.asar');

  if (!target) {
    // unpacked layout without resources/app yet — scan appOutDir/out if present
    const fallback = path.join(appOutDir, 'out');
    if (fs.existsSync(fallback)) target = fallback;
  }

  if (!target) {
    console.warn('[verify-permission-modes] skip: no app.asar or out/ under', resources);
    return;
  }

  console.log('[verify-permission-modes] checking', target);
  const res = spawnSync(process.execPath, [script, target], { encoding: 'utf8' });
  if (res.stdout) process.stdout.write(res.stdout);
  if (res.stderr) process.stderr.write(res.stderr);
  if (res.status !== 0) {
    throw new Error(`verify-permission-modes failed (exit ${res.status})`);
  }
}
