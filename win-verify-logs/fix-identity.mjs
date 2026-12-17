import fs from 'node:fs';
import path from 'node:path';

const assets = 'C:/Users/J1/Documents/Qoder/2026-12-14/807ff4e3/minitok-desktop-0.2.0/out/renderer/assets';

function patch(file, pairs, label) {
  const p = path.join(assets, file);
  if (!fs.existsSync(p)) { console.log('missing', file); return; }
  let src = fs.readFileSync(p, 'utf8');
  const before = src;
  const counts = {};
  for (const [from, to] of pairs) {
    const n = src.split(from).length - 1;
    if (n) { src = src.split(from).join(to); counts[from] = n; }
  }
  if (src === before) { console.log(label, 'no-op'); return; }
  fs.writeFileSync(p, src);
  console.log(label, JSON.stringify(counts));
}

patch('Y_RAtMJ4.js', [
  ['Q达鸭', 'Toki'],
  ['Q 達鴨', 'Toki'],
  ['Q達鴨', 'Toki'],
  ['settings.pet.qoduck', 'settings.pet.toki'],
  ['applicationIconQoduck', 'applicationIconToki'],
], 'i18n-display');

patch('BtyWvVtu.js', [
  ['settings.pet.qoduck', 'settings.pet.toki'],
  ['settings.applicationIconQoduck', 'settings.applicationIconToki'],
  ['applicationIconQoduck', 'applicationIconToki'],
  ['["minitok","qoduck"]', '["minitok","toki"]'],
  ['qoduck-phone-', 'toki-phone-'],
], 'main-identity');

patch('D5_vqDbo.js', [
  ['const t="qoduck"', 'const t="toki"'],
], 'pet-id');

patch('LiveVoiceOverlay-BaVnKw4v.css', [
  ['qoduck-voice', 'toki-voice'],
], 'voice-css');

patch('CQ4Moy7P.js', [
  ['qoduck-voice', 'toki-voice'],
], 'voice-js');

for (const f of fs.readdirSync(assets)) {
  if (!/\.(js|css)$/i.test(f)) continue;
  const p = path.join(assets, f);
  let t;
  try { t = fs.readFileSync(p, 'utf8'); } catch { continue; }
  if (!/Q达鸭|Q 達鴨|qoduck-voice|settings\.pet\.qoduck|applicationIconQoduck/.test(t)) continue;
  const b = t
    .split('Q达鸭').join('Toki')
    .split('Q 達鴨').join('Toki')
    .split('qoduck-voice').join('toki-voice')
    .split('settings.pet.qoduck').join('settings.pet.toki')
    .split('applicationIconQoduck').join('applicationIconToki');
  if (b !== t) { fs.writeFileSync(p, b); console.log('sweep', f); }
}

// rename phone asset if referenced
const phoneOld = path.join(assets, 'qoduck-phone-Dj6Val2n.svg');
if (fs.existsSync(phoneOld)) {
  const phoneNew = path.join(assets, 'toki-phone-Dj6Val2n.svg');
  if (!fs.existsSync(phoneNew)) fs.renameSync(phoneOld, phoneNew);
  console.log('renamed phone asset');
}

console.log('DONE identity');
