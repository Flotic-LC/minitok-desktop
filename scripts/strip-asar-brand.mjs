import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import asar from '@electron/asar';

/**
 * afterPack: strip cosmetic third-party brand font tokens from app.asar.
 * Only rewrites files that contain brand tokens; validates JS with node --check.
 * Keeps functional UA tokens (AppleWebKit) and license files untouched.
 */
export default async function afterPack(context) {
  const resources = path.join(context.appOutDir, 'resources');
  const asarPath = path.join(resources, 'app.asar');
  if (!fs.existsSync(asarPath)) {
    console.log('[strip-asar-brand] app.asar missing, skip');
    return;
  }

  const list = asar.listPackage(asarPath);
  const brandRe =
    /-apple-system|BlinkMacSystemFont|Apple Color Emoji|Apple SD Gothic|SF Mono|SFMono-Regular|Menlo/i;
  const fontOnly = [
    [/-apple-system,?\s*/g, ''],
    [/BlinkMacSystemFont,?\s*/g, ''],
    [/"Apple Color Emoji",?\s*/g, ''],
    [/'Apple Color Emoji',?\s*/g, ''],
    [/"Apple SD Gothic Neo",?\s*/g, ''],
    [/'Apple SD Gothic Neo',?\s*/g, ''],
    [/["']SF Mono["'],?\s*/g, ''],
    [/["']SFMono-Regular["'],?\s*/g, ''],
    [/\bSFMono-Regular,?\s*/g, ''],
    [/["']?Menlo["']?/g, 'ui-monospace'],
    [/ui-monospace(\s*,\s*ui-monospace)+/gi, 'ui-monospace'],
  ];
  const cssExtra = [
    [",\s*,", ','],
    [/,\s*}/g, '}'],
  ];

  const tmp = path.join(context.appOutDir, 'resources', '.asar-strip-tmp');
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.mkdirSync(tmp, { recursive: true });
  asar.extractAll(asarPath, tmp);

  let touched = 0;
  let qoder = 0;
  let reverted = 0;
  for (const raw of list) {
    const rel = raw.replace(/\\/g, '/').replace(/^\//, '');
    if (!/\.(js|mjs|cjs|css|html)$/.test(rel)) continue;
    if (/licenses?|license/i.test(rel)) continue;
    const abs = path.join(tmp, rel);
    if (!fs.existsSync(abs)) continue;
    let text;
    try {
      text = fs.readFileSync(abs, 'utf8');
    } catch {
      continue;
    }
    if (text.includes('Qoder') || text.includes('qoder-style')) qoder++;
    if (!brandRe.test(text)) continue;
    const isJs = /\.(js|mjs|cjs)$/i.test(rel);
    let after = text;
    for (const [re, to] of fontOnly) after = after.replace(re, to);
    if (!isJs) {
      for (const [re, to] of cssExtra) after = after.replace(re, to);
    }
    if (after === text) continue;
    if (isJs) {
      const checkPath = abs + '.strip-check' + path.extname(rel);
      fs.writeFileSync(checkPath, after);
      try {
        execFileSync(process.execPath, ['--check', checkPath], {
          stdio: 'pipe',
        });
      } catch {
        reverted++;
        fs.rmSync(checkPath, { force: true });
        continue;
      }
      fs.rmSync(checkPath, { force: true });
    }
    fs.writeFileSync(abs, after);
    touched++;
  }

  if (touched || qoder) {
    fs.rmSync(asarPath, { force: true });
    await asar.createPackage(tmp, asarPath);
    fs.rmSync(tmp, { recursive: true, force: true });
  } else {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  console.log(
    `[strip-asar-brand] files rewritten=${touched} qoderHits=${qoder} reverted=${reverted}`
  );
}
