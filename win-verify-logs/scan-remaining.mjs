import fs from 'node:fs';
import path from 'node:path';

const root = 'C:/Users/J1/Documents/Qoder/2026-12-14/807ff4e3/minitok-desktop-0.2.0';
const renderer = path.join(root, 'out/renderer');
const assets = path.join(renderer, 'assets');

const pats = [
  ['qoduck', /Q达鸭|qoduck|Qoduck|applicationIconQoduck/gi],
  ['voice', /qoduck-voice|toki-voice/gi],
  ['forestTheme', /themeForest|Forest/g],
  ['amber', /\bamber\b|\bcoral\b/gi],
  ['oldGreen', /#316E50|#A8C9B9|#255A41/gi],
  ['duckName', /duckHead|duckMegaphone|duckPainter|duckReading|duckSupport|duckTail|duckTerminal|firstProjectDuck|meditatingDuck|cloudDuck|userCardDuck|userCardSilverDuck|duckWalk|PioneerForest|forest1024|Qoduck04/g],
];

const identityHits = [];
const walk = (d) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const fp = path.join(d, e.name);
    if (e.isDirectory()) { walk(fp); continue; }
    if (!/\.(js|css|html|svg|json)$/i.test(e.name)) continue;
    let t;
    try { t = fs.readFileSync(fp, 'utf8'); } catch { continue; }
    for (const [name, p] of pats) {
      p.lastIndex = 0;
      const m = t.match(p);
      if (m) {
        const samples = [...new Set(m)].slice(0, 8);
        identityHits.push({ file: fp.slice(root.length + 1).replace(/\\/g, '/'), name, count: m.length, samples });
      }
    }
  }
};
walk(renderer);

const duckFiles = fs.readdirSync(assets).filter((n) =>
  /duck|Qoduck|PioneerForest|forest1024|apricot|amber|coral/i.test(n) && /\.(webp|png|svg)$/i.test(n)
);

console.log('=== identityHits ===');
console.log(JSON.stringify(identityHits, null, 2));
console.log('=== duck/forest/yellow asset files ===');
console.log(duckFiles.join('\n'));
console.log('counts', { identity: identityHits.length, assets: duckFiles.length });
