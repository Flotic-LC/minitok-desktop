import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/* Design-bend set 1+2+4+9 for baseline (5ea21285, pre-Apple):
   1) teal accent (#0a84ff/#007aff/#0059c7/#64d2ff → #0d9488/#0f766e)
   2) warm stone neutrals + warm page base
   4) crisp radius chain {4,6,10,14,18}px
   9) focus ring + halo signature (injected, baseline has no global rule)
   Value-level patch on out/ + resources/ + build/ + minitok-system/ (no src/).
   RUN ONCE per fresh tree — radius chain is idempotent (target values not in map).
   LEAVE: syntax/editor themes (D7oLnXFd, DnULxvSX), TextMate grammar lines,
   pet palettes, ANSI terminal slots, wordmark (paired replaceAll). */

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const failures = [];
let replaced = 0;

const LEAVE_FILES = new Set(['D7oLnXFd.js', 'DnULxvSX.js']);
const ROOTS = ['out', 'resources', 'build', 'minitok-system'].map((d) => path.join(ROOT, d)).filter((d) => fs.existsSync(d));

/* Extended radius map for baseline — target set {4,6,10,14,18}.
   Baseline values not in target set are mapped to nearest target.
   Target values (4,6,10,14,18) are NOT in map → idempotent. */
const RADIUS_MAP = { 1:4, 2:4, 3:4, 3.5:4, 5:6, 7:6, 8:6, 11:10, 12:10, 16:14, 20:18, 22:18, 24:18, 28:18 };
const TARGET_SET = new Set([4, 6, 10, 14, 18]);

/* Token def bends (only tokens present in baseline) */
const DEF_FIXES = [
  [/--q72b16e:\s*1rem/g, '--q72b16e:.875rem'],
  [/--q78c72c:\s*\.75rem/g, '--q78c72c:.625rem'],
  [/--radius-lg:\s*\.5rem/g, '--radius-lg:.375rem'],
  [/calc\(var\(--q72b16e\) - 12px\)/g, 'calc(var(--q72b16e) - 10px)'],
];
const REM_FIXES = [
  [/border-radius:\s*\.5rem/g, 'border-radius:.375rem'],
  [/border-radius:\s*\.75rem/g, 'border-radius:.625rem'],
  [/border-radius:\s*1rem/g, 'border-radius:.875rem'],
  [/border-(?:top|bottom)-(?:left|right)-radius:\s*\.5rem/g, (m) => m.replace('.5rem', '.375rem')],
  [/border-(?:top|bottom)-(?:left|right)-radius:\s*\.75rem/g, (m) => m.replace('.75rem', '.625rem')],
  [/border-(?:top|bottom)-(?:left|right)-radius:\s*1rem/g, (m) => m.replace('1rem', '.875rem')],
];

/* Focus ring + halo signature (item 9) — injected, baseline has no global rule */
const FOCUS_RULE = 'button:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible,[role=button]:focus-visible{outline:2px solid rgba(13,148,136,.5)!important;outline-offset:1px!important;box-shadow:0 0 0 4px rgba(13,148,136,.22)!important}';

/* Fix A: win32 dark page-base paint (baseline has 0 win32 dark selectors) */
const FIXA_RULE = 'html[data-theme$=-dark][data-platform=win32]:not([data-surface]),html[data-theme$=-dark][data-platform=win32]:not([data-surface]) body,html[data-theme$=-dark][data-platform=win32]:not([data-surface]) #root,html[data-theme$=-dark][data-platform=win32]:not([data-surface]) .loop-chrome-window{background:var(--q7862da)!important;background-color:var(--q5eeff6)!important}';

function applyPhase2(txt, re, to, label, log) {
  let n = 0;
  const out = txt.replace(re, (...args) => {
    const r = typeof to === 'function' ? to(...args) : to;
    if (r !== args[0]) { n++; replaced++; }
    return r;
  });
  if (n) log.push(`${label} ×${n}`);
  return out;
}

/* Per-file accent/neutral maps */
const COLOR_MAPS = {
  'styles-DpMRqQsq.css': [
    ['#0a84ff', '#0d9488'], ['#007aff', '#0f766e'], ['#0059c7', '#0f766e'],
    ['#64d2ff', '#0d9488'], ['#e8f1ff', '#e2f4f1'], ['#f5f5f7', '#f4f1ec'],
    ['#1d1d1f', '#201c18'], ['#6e6e73', '#6b625a'], ['#aeaeb2', '#b5aea3'],
  ],
  'dataDirectoryProgress-CkzzBunz.css': [
    ['#0a84ff', '#0d9488'], ['#007aff', '#0f766e'], ['#0059c7', '#0f766e'],
    ['#e8f1ff', '#e2f4f1'], ['#f5f5f7', '#f4f1ec'],
  ],
  'StatusIslandSurface-CryPDldf.css': [['#0a84ff', '#0d9488']],
  'onboardingImportDetectionService-YzcmV9ZH.css': [['#1c1c1e', '#1c1a17'], ['#2c2c2e', '#262320']],
  'DV50teGR.js': [
    ['#0a84ff', '#0d9488'], ['#5ac8fa', '#0d9488'], ['#1c1c1e', '#1c1a17'], ['#2c2c2e', '#262320'],
    ['#3a3a3c', '#33302c'], ['#f5f5f7', '#f7f4ef'], ['#636366', '#6b645c'], ['#8e8e93', '#96908a'],
  ],
  'presentation-render.worker-BMzy6MuF.js': [['#8e8e93', '#96908a']],
  'presentation-render.worker-CrC8SYzJ.js': [['#8e8e93', '#96908a']],
};

function ciCount(txt, hex, to) {
  const re = new RegExp(hex.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
  let n = 0;
  const out = txt.replace(re, () => { n++; replaced++; return to; });
  return { txt: out, n };
}

function reCount(txt, re, to) {
  let n = 0;
  const out = txt.replace(re, (...args) => {
    n++; replaced++;
    if (typeof to === 'function') return to(...args);
    return to.replace(/\$(\$|&|\d)/g, (m, k) => {
      if (k === '$') return '$';
      if (k === '&') return String(args[0]);
      const g = args[Number(k)];
      return g === undefined ? m : String(g);
    });
  });
  return { txt: out, n };
}

function processFile(rel) {
  const abs = path.join(ROOT, rel);
  if (!fs.existsSync(abs)) { failures.push(`missing: ${rel}`); return; }
  const base = path.basename(rel);
  if (LEAVE_FILES.has(base)) return;
  let txt = fs.readFileSync(abs, 'utf8');
  const orig = txt;
  const log = [];
  const isSidepanel = /sidepanel/i.test(rel);

  /* 1) per-file color map */
  for (const [from, to] of COLOR_MAPS[base] || []) {
    const { txt: t, n } = ciCount(txt, from, to);
    txt = t;
    if (n) log.push(`${from}→${to} ×${n}`);
  }

  /* 2) specials — Bty uppercase + gradient lowercase */
  if (base === 'BtyWvVtu.js') {
    let { txt: t, n } = reCount(txt, /#0A84FF/g, '#0D9488');
    txt = t; if (n) log.push(`#0A84FF→#0D9488 ×${n}`);
    ({ txt: t, n } = reCount(txt, /#5AC8FA/g, '#0FB3A8'));
    txt = t; if (n) log.push(`#5AC8FA→#0FB3A8 ×${n}`);
    const eol = txt.includes('\r\n') ? '\r\n' : '\n';
    let g = 0;
    txt = txt.split(/\r?\n/).map((line) => {
      if (/linearGradient|stop-color|stopColor/i.test(line)) {
        const before = line;
        line = line.replace(/#0a84ff/g, () => { g++; replaced++; return '#0d9488'; })
          .replace(/#5ac8fa/g, () => { g++; replaced++; return '#0fb3a8'; });
        if (line !== before) return line;
      }
      return line;
    }).join(eol);
    if (g) log.push(`gradient-line lowercase retint ×${g}`);
  }

  /* 3) styles-specific: focus injection, page base, Fix A */
  if (base === 'styles-DpMRqQsq.css') {
    /* inject focus rule before /* minitok-brand-v1 *\/ */
    const anchor = '/* minitok-brand-v1 */';
    const ai = txt.indexOf(anchor);
    if (ai < 0) failures.push('styles: brand anchor not found');
    else {
      txt = txt.slice(0, ai) + FOCUS_RULE + '\n' + txt.slice(ai);
      replaced++;
      log.push('focus ring+halo injected ×1');
    }
    /* light page base → warm paper */
    const bg1 = reCount(txt, /--q5eeff6:#fff\b/g, '--q5eeff6:#fbfaf7');
    txt = bg1.txt;
    const bg2 = reCount(txt, /--q5eeff6:#f9fafb/g, '--q5eeff6:#f9f7f4');
    txt = bg2.txt;
    if (bg1.n + bg2.n) log.push(`page base→warm ×${bg1.n + bg2.n}`);
    /* Fix A: win32 dark paint */
    if (txt.includes(FIXA_RULE)) log.push('dark win32 paint rule (present)');
    else {
      const linuxAnchor = '}html[data-theme$=-dark][data-platform=linux]:not([data-surface])';
      const lai = txt.indexOf(linuxAnchor);
      if (lai < 0) failures.push('styles: fix-A linux anchor not found');
      else {
        txt = txt.slice(0, lai + 1) + FIXA_RULE + txt.slice(lai + 1);
        replaced++;
        log.push('dark win32 paint rule ×1');
      }
    }
  }

  /* 4) radius chain (single-pass, idempotent) */
  const r = reCount(txt, /border-radius:\s*(\d+(?:\.\d+)?)px/g, (m, v) => {
    const t = RADIUS_MAP[Number(v)];
    if (t === undefined) { replaced--; return m; }
    return `border-radius:${t}px`;
  });
  txt = r.txt;
  if (r.n) log.push(`radius chain ×${r.n}`);

  /* 5) rgba blue glows → teal */
  const a = reCount(txt, /rgba\(\s*0,\s*122,\s*255/g, 'rgba(13,148,136');
  txt = a.txt;
  const b = reCount(txt, /rgba\(\s*10,\s*132,\s*255/g, 'rgba(13,148,136');
  txt = b.txt;
  if (a.n + b.n) log.push(`rgba→teal ×${a.n + b.n}`);

  /* 6) ghost borders → hairline */
  if (/border:\s*1px solid transparent/.test(txt)) {
    const to = isSidepanel ? 'border: 1px solid var(--border)' : 'border:1px solid color-mix(in srgb,currentColor 22%,transparent)';
    const g2 = reCount(txt, /border:\s*1px solid transparent/g, to);
    txt = g2.txt;
    if (g2.n) log.push(`ghost border→${isSidepanel ? 'var(--border)' : 'hairline'} ×${g2.n}`);
  }

  /* 7) phase-2 radius forms */
  for (const [re, to] of DEF_FIXES) txt = applyPhase2(txt, re, to, 'def-fix', log);
  for (const [re, to] of REM_FIXES) txt = applyPhase2(txt, re, to, 'rem-fix', log);
  /* tw token defs in px — target-set guard */
  txt = applyPhase2(txt, /--radius(?:-xs|-sm|-md|-lg|-xl|-2xl|-3xl)?:\s*(\d+(?:\.\d+)?)px/g, (m, num) => {
    const px = Number(num);
    if (TARGET_SET.has(px)) return m;
    const to = RADIUS_MAP[px];
    if (to === undefined) return m;
    return m.replace(num + 'px', to + 'px');
  }, 'tw-token', log);
  /* corner-specific px */
  txt = applyPhase2(txt, /border-(?:top|bottom)-(?:left|right)-radius:\s*(\d+(?:\.\d+)?)px/g, (m, v) => {
    const to = RADIUS_MAP[Number(v)];
    if (to === undefined) return m;
    return m.replace(v + 'px', to + 'px');
  }, 'corner-px', log);
  /* multi-value shorthands */
  txt = applyPhase2(txt, /border-radius:\s*([^;}{]+)/g, (decl, val) => {
    if (!/\d/.test(val) || /var\(|calc\(|unset|inherit|initial|\$/.test(val)) return decl;
    let n = 0;
    let nv = val.replace(/(\d+(?:\.\d+)?)px/g, (mm, num) => {
      const px = Number(num);
      if (TARGET_SET.has(px)) return mm;
      const to = RADIUS_MAP[px];
      if (to === undefined) return mm;
      n++;
      return to + 'px';
    });
    if (!val.includes('px') && val.includes('rem')) {
      const REM = { '.5rem': '.375rem', '.75rem': '.625rem', '1rem': '.875rem' };
      const PXS = { '.5rem': 8, '.75rem': 12, '1rem': 16 };
      nv = val.replace(/\.5rem|\.75rem|1rem\b/g, (mm) => {
        if (TARGET_SET.has(PXS[mm])) return mm;
        n++;
        return REM[mm];
      });
    }
    if (!n) return decl;
    return 'border-radius:' + nv;
  }, 'multi-radius', log);

  if (txt !== orig) {
    fs.writeFileSync(abs, txt);
    console.log(`== ${rel}`);
    log.forEach((l) => console.log('   ' + l));
  }
}

function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name === 'node_modules' || e.name === 'scripts') continue;
      walk(p);
      continue;
    }
    if (!/\.(css|js|html)$/.test(e.name)) continue;
    if (LEAVE_FILES.has(e.name)) continue;
    processFile(path.relative(ROOT, p).split(path.sep).join('/'));
  }
}
ROOTS.forEach(walk);

/* ── post-scan ── */
console.log('\n== residual scan (allowed exceptions only) ==');
const coolRe = /#0a84ff|#007aff|#0059c7|#e8f1ff|#5856d6|#64d2ff|#5ac8fa|#409cff|#70d7ff|#1c1c1e|#2c2c2e|#3a3a3c|#f5f5f7|#e5e5ea|#d1d1d6|#98989d|#636366|#6e6e73|#1d1d1f|#aeaeb2|#8e8e93|#ebebf5|#545458|#0a6cff|rgba\(\s*0,\s*122,\s*255|rgba\(\s*10,\s*132,\s*255|border:\s*1px solid transparent|border-radius:\s*(?:12|16|8)px|border-(?:top|bottom)-(?:left|right)-radius:\s*(?:12|16|8|20|24)px|border-radius:\s*(?:\.5|\.75|1)rem|border-radius:[^;}{]{0,60}\s(?:12|16|8|20|24)px|--q72b16e:\s*1rem|--q78c72c:\s*\.75rem|--radius-lg:\s*\.5rem/gi;
const allowRe = /"(?:scope|foreground|background)":|(?:^|[,{\s])(?:beam|cool|glow1|glow2):|(?:bright)?(?:blue|cyan|magenta):\s*['"]#(?:007aff|0a84ff|5ac8fa|409cff|64d2ff|70d7ff)|fill="#e5e5ea"\/>|pug__st/i;
let residuals = 0;
function scan(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name === 'node_modules' || e.name === 'scripts') continue;
      scan(p);
      continue;
    }
    if (!/\.(css|js|html)$/.test(e.name)) continue;
    if (LEAVE_FILES.has(e.name)) continue;
    const lines = fs.readFileSync(p, 'utf8').split(/\r?\n/);
    lines.forEach((l, i) => {
      const m = l.match(coolRe);
      if (!m) return;
      if (allowRe.test(l)) return;
      residuals++;
      console.log(`  ${path.relative(ROOT, p).split(path.sep).join('/')}:${i + 1}: ${m.slice(0, 6).join(',')} | ${l.trim().slice(0, 100)}`);
    });
  }
}
ROOTS.forEach(scan);
console.log(residuals === 0 ? '  SCAN_CLEAN' : `  ${residuals} residuals`);

/* ── sanity: new values present ── */
const styles = fs.readFileSync(path.join(ROOT, 'out/renderer/assets/styles-DpMRqQsq.css'), 'utf8');
console.log('\n== sanity ==');
for (const probe of ['#0d9488', '#0f766e', 'rgba(13,148,136,.5)', 'box-shadow:0 0 0 4px rgba(13,148,136,.22)', 'border-radius:14px', '--q72b16e:.875rem', 'html[data-theme$=-dark][data-platform=win32]', 'button:focus-visible']) {
  console.log(`  ${styles.includes(probe) ? 'OK ' : 'MISS'} styles: ${probe}`);
}
const r12 = (styles.match(/border-radius:\s*12px/g) || []).length;
const r16 = (styles.match(/border-radius:\s*16px/g) || []).length;
console.log(`  styles border-radius 12px=${r12} 16px=${r16} (expect 0,0)`);

console.log(`\ntotal replacements: ${replaced}`);
if (failures.length) {
  console.log('\n== FAILURES ==');
  failures.forEach((f) => console.log('  ' + f));
  process.exit(1);
}
console.log(residuals === 0 ? '\nDESIGN_BEND_OK' : '\nDESIGN_BEND_DONE_WITH_RESIDUALS');
