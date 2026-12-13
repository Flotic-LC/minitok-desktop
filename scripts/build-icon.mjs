import sharp from 'sharp';
import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');

// Minitok brand colors
const BLUE = '#0a84ff';
const PURPLE = '#bf5af2';

// SVG with </> as geometric shapes on a black squircle background
// The squircle uses a superellipse approximation via a rounded rect with large radius
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <defs>
    <linearGradient id="glyphGrad" x1="200" y1="200" x2="824" y2="824" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="${BLUE}"/>
      <stop offset="55%" stop-color="#6e5ce6"/>
      <stop offset="100%" stop-color="${PURPLE}"/>
    </linearGradient>
    <radialGradient id="bgGrad" cx="50%" cy="42%" r="70%">
      <stop offset="0%" stop-color="#141418"/>
      <stop offset="100%" stop-color="#000000"/>
    </radialGradient>
    <linearGradient id="sheen" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.08"/>
      <stop offset="50%" stop-color="#ffffff" stop-opacity="0"/>
    </linearGradient>
  </defs>

  <!-- Squircle background (Apple-style rounded square) -->
  <rect x="0" y="0" width="1024" height="1024" rx="224" ry="224" fill="url(#bgGrad)"/>
  <!-- Top sheen for depth -->
  <rect x="0" y="0" width="1024" height="512" rx="224" ry="224" fill="url(#sheen)"/>

  <!-- </> glyphs as geometric shapes -->
  <g fill="none" stroke="url(#glyphGrad)" stroke-width="84" stroke-linecap="round" stroke-linejoin="round">
    <!-- < left chevron -->
    <polyline points="380,340 210,512 380,684"/>
    <!-- / diagonal slash -->
    <line x1="570" y1="280" x2="454" y2="744"/>
    <!-- > right chevron -->
    <polyline points="644,340 814,512 644,684"/>
  </g>
</svg>`;

const sizes = [
  { name: 'icon.png', size: 1024 },
  { name: 'icon-512.png', size: 512 },
  { name: 'icon-256.png', size: 256 },
  { name: 'icon-128.png', size: 128 },
  { name: 'icon-64.png', size: 64 },
  { name: 'icon-32.png', size: 32 },
];

async function main() {
  const outDir = resolve(root, 'build');
  if (!existsSync(outDir)) mkdirSync(outDir, { recursive: true });

  // Write SVG source for reference
  writeFileSync(resolve(outDir, 'icon.svg'), svg);

  for (const { name, size } of sizes) {
    await sharp(Buffer.from(svg))
      .resize(size, size)
      .png()
      .toFile(resolve(outDir, name));
    console.log(`  wrote ${name} (${size}x${size})`);
  }

  // Also write the main icon.ico-compatible 256 PNG to resources/ for in-app use
  const resDir = resolve(root, 'resources');
  if (!existsSync(resDir)) mkdirSync(resDir, { recursive: true });
  await sharp(Buffer.from(svg))
    .resize(512, 512)
    .png()
    .toFile(resolve(resDir, 'icon.png'));
  console.log(`  wrote resources/icon.png (512x512 for in-app)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
