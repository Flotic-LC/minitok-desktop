// afterPack (linux only): host node_modules ships win32 node-pty binaries only.
// Inject the linux-x64 pty.node produced by scripts/build-node-pty-linux.sh so
// the packaged app can load node-pty at startup (electronMain imports it statically).
import fs from 'node:fs';
import path from 'node:path';

export default async function afterPack(context) {
  if (context.electronPlatformName !== 'linux') return;

  const src = path.resolve(import.meta.dirname, 'native/linux-x64/pty.node');
  if (!fs.existsSync(src)) {
    throw new Error(`[inject-linux] missing ${src}; run scripts/build-node-pty-linux.sh before building linux targets`);
  }

  const ptyDir = path.join(context.appOutDir, 'resources', 'app.asar.unpacked', 'node_modules', 'node-pty');
  const targets = [
    path.join(ptyDir, 'build', 'Release'),
    path.join(ptyDir, 'prebuilds', 'linux-x64'),
  ];
  for (const dir of targets) {
    fs.mkdirSync(dir, { recursive: true });
    fs.copyFileSync(src, path.join(dir, 'pty.node'));
  }
  console.log(`[inject-linux] pty.node injected into ${targets.length} locations under ${ptyDir}`);
}
