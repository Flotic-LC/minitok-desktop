import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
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

const brandReplacements = [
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
const fontReplacements = [
  [/-apple-system,?\s*/gi, ''],
  [/BlinkMacSystemFont,?\s*/gi, ''],
  [/"Apple Color Emoji",?\s*/gi, ''],
  [/'Apple Color Emoji',?\s*/gi, ''],
  [/Apple Color Emoji,?\s*/gi, ''],
  [/"SF Pro Text",?\s*/gi, 'system-ui'],
  [/'SF Pro Text',?\s*/gi, 'system-ui'],
  [/\bSF Pro Text\b/g, 'system-ui'],
  [/\bSF Pro\b/g, 'system-ui'],
  [/\bSF Mono\b/g, 'ui-monospace'],
  [/\bSFMono-Regular\b/g, 'ui-monospace'],
  [/\bMenlo\b/g, 'ui-monospace'],
];
const SKIP = /licenses?|license|third[-_ ]party|NOTICE/i;

export default async function afterPack(context) {
  const asar = loadAsar();
  const resources = path.join(context.appOutDir, 'resources');
  const asarPath = path.join(resources, 'app.asar');
  if (!fs.existsSync(asarPath)) {
    console.log('[strip-asar-brand] app.asar missing, skip');
    return;
  }
  const list = asar.listPackage(asarPath);
  const tmp = path.join(resources, '.asar-strip-tmp');
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.mkdirSync(tmp, { recursive: true });
  asar.extractAll(asarPath, tmp);

  let touched = 0;
  let qoderAppHits = 0;
  let qoderDepHits = 0;
  let depSamples = [];
  let reverted = 0;
  for (const raw of list) {
    const rel = raw.replace(/\\/g, '/').replace(/^\//, '');
    if (!/\.(js|mjs|cjs|css|html|json|svg|vcxproj|props|targets|filters|yml|yaml|xml|md|txt)$/i.test(rel)) continue;
    if (SKIP.test(rel)) continue;
    const abs = path.join(tmp, rel);
    if (!fs.existsSync(abs)) continue;
    let text;
    try { text = fs.readFileSync(abs, 'utf8'); } catch { continue; }
    if (/Qoder|qoder|QODER/.test(text)) {
      if (rel.startsWith('node_modules/')) {
        qoderDepHits++;
        if (depSamples.length < 8) depSamples.push(rel);
      } else {
        qoderAppHits++;
      }
    }
    let after = text;
    for (const [re, to] of brandReplacements) after = after.replace(re, to);
    for (const [re, to] of fontReplacements) after = after.replace(re, to);
    if (after === text) continue;
    const isJs = /\.(js|mjs|cjs)$/i.test(rel);
    if (isJs) {
      const checkPath = abs + '.strip-check' + path.extname(rel);
      fs.writeFileSync(checkPath, after);
      try {
        execFileSync(process.execPath, ['--check', checkPath], { stdio: 'pipe' });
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

  if (touched > 0) {
    const staged = asarPath + '.stripped';
    fs.rmSync(staged, { force: true });
    await asar.createPackage(tmp, staged);
    try {
      fs.renameSync(asarPath, asarPath + '.old');
      fs.renameSync(staged, asarPath);
      fs.rmSync(asarPath + '.old', { force: true });
    } catch (renameErr) {
      // Windows lock: overwrite in place if rename swap fails
      try {
        await asar.createPackage(tmp, asarPath);
        fs.rmSync(staged, { force: true });
      } catch (overwriteErr) {
        console.error('[strip-asar-brand] replace failed:', overwriteErr.message || overwriteErr);
        throw overwriteErr;
      }
    }
  }
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(`[strip-asar-brand] files rewritten=${touched} appQoderHits=${qoderAppHits} depQoderHits=${qoderDepHits} reverted=${reverted}`);
  if (depSamples.length) console.log('[strip-asar-brand] dep samples: ' + depSamples.join(', '));
}
