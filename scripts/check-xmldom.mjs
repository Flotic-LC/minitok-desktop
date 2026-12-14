import fs from 'node:fs';
import asar from '@electron/asar';

const rel = 'node_modules\\@xmldom\\xmldom\\lib\\sax.js';
const orig = fs.readFileSync('node_modules/@xmldom/xmldom/lib/sax.js', 'utf8');
const installed = asar.extractFile(
  'C:/Users/J1/AppData/Local/Programs/minitok-desktop/resources/app.asar',
  rel
).toString('utf8');
console.log('orig', orig.length, 'installed', installed.length, 'equal', orig === installed);
if (orig !== installed) {
  const n = Math.min(orig.length, installed.length);
  let i = 0;
  while (i < n && orig[i] === installed[i]) i++;
  console.log('first diff at', i);
  console.log('orig around', JSON.stringify(orig.slice(Math.max(0, i - 80), i + 120)));
  console.log('inst around', JSON.stringify(installed.slice(Math.max(0, i - 80), i + 120)));
}
try {
  const relAsar = asar.extractFile('release/win-unpacked/resources/app.asar', rel).toString('utf8');
  console.log('release equal orig', relAsar === orig, 'len', relAsar.length);
} catch (e) {
  console.log('release err', e.message);
}
try {
  new Function(installed);
  console.log('installed parse: OK');
} catch (e) {
  console.log('installed parse: FAIL', e.message);
}
