import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
const srcDir = path.join(root, 'src', 'preload');
const distDir = path.join(root, 'dist', 'preload');

if (!fs.existsSync(distDir)) {
  fs.mkdirSync(distDir, { recursive: true });
}

const cjsFiles = fs.readdirSync(srcDir).filter((f) => f.endsWith('.cjs'));
for (const file of cjsFiles) {
  const src = path.join(srcDir, file);
  const dest = path.join(distDir, file);
  fs.copyFileSync(src, dest);
  console.log(`[copy-preload] ${file} -> dist/preload/`);
}

if (cjsFiles.length === 0) {
  console.log('[copy-preload] No .cjs files found.');
}
