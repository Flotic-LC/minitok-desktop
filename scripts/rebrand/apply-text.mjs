import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import os from 'node:os';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function rgbToHsl(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  let h;
  if (mx === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
  else if (mx === g) h = ((b - r) / d + 2) / 6;
  else h = ((r - g) / d + 4) / 6;
  return [h * 360, s, l];
}
function hslToRgb(h, s, l) {
  h = (((h % 360) + 360) % 360) / 360;
  if (s === 0) return [l * 255, l * 255, l * 255];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  const f = (t) => {
    t = (t + 1) % 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return [f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255];
}

export function shiftHex(hex, kind) {
  const m = /^#([0-9a-fA-F]{3,8})$/.exec(hex);
  if (!m) return hex;
  let h = m[1];
  if (h.length === 3 || h.length === 4) h = h.split('').map(c => c + c).join('');
  else if (h.length !== 6 && h.length !== 8) return hex;
  const alpha = h.length === 8 ? h.slice(6) : '';
  const r = parseInt(h.slice(0, 2), 16) / 255, g = parseInt(h.slice(2, 4), 16) / 255, b = parseInt(h.slice(4, 6), 16) / 255;
  let [H, S, L] = rgbToHsl(r, g, b);
  if (S < 0.02) return hex;
  const isGreen = H >= 65 && H < 200;
  const isWarm = H >= 25 && H < 65;
  const isOrangeRed = H >= 8 && H < 25;
  let outH = null;
  if (kind === 'semantic') { if (isGreen) outH = 176; }
  else if (kind === 'base' || kind === 'forest' || kind === 'other') { if (isGreen) outH = 250 + clamp((H - 130) * 0.08, -10, 10); }
  else if (kind === 'mint') { if (isGreen) outH = 206 + clamp((H - 130) * 0.08, -10, 10); }
  else if (kind === 'bee') { if (isGreen || isWarm) outH = 322 + clamp((H - 45) * 0.06, -6, 6); }
  else if (kind === 'parchment') { if (isGreen || isWarm || isOrangeRed) outH = 10 + clamp((H - 20) * 0.06, -4, 4); }
  if (outH === null) return hex;
  let S2 = S;
  if (S >= 0.25) S2 = Math.min(0.92, S * 1.05);
  else if (S < 0.12) S2 = Math.min(S * 1.15, 0.12);
  const [nr, ng, nb] = hslToRgb(outH, S2, L);
  const to2 = v => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0');
  return '#' + to2(nr) + to2(ng) + to2(nb) + alpha;
}

function classify(selector, bodyLen) {
  const themes = [...selector.matchAll(/data-theme=(?:"|')?([a-z-]+)/g)].map(m => m[1]);
  if (!themes.length) return 'other';
  const fam = new Set(themes.map(t => t.includes('bee') ? 'bee' : t.includes('parchment') ? 'parchment' : t.includes('mint') ? 'mint' : 'forest'));
  if (fam.size === 1) return [...fam][0];
  return bodyLen >= 800 ? 'base' : 'semantic';
}

export function transformCss(file, log = console.log) {
  let css = fs.readFileSync(file, 'utf8');
  const MARK = '/* minitok-brand-v1 */';
  if (css.includes(MARK)) { log('[css] already transformed, skip'); return; }
  const stats = {};
  let out = '', last = 0;
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  let changedHex = 0;
  while ((m = re.exec(css))) {
    const [full, selector, body] = m;
    const start = m.index;
    out += css.slice(last, start);
    last = start + full.length;
    let kind = classify(selector, body.length);
    if (kind === 'other' && !/[:#.\w\[\]-]/.test(selector)) kind = 'other';
    let nb = body.replace(/#[0-9a-fA-F]{3,8}\b/g, (hx) => {
      const r = shiftHex(hx, kind);
      if (r !== hx) { changedHex++; stats[kind] = (stats[kind] || 0) + 1; }
      return r;
    });
    out += selector + '{' + nb + '}';
  }
  out += css.slice(last);
  // neutral font swap (leave @font-face/bundled files untouched; only the family list usages)
  let fontCount = 0;
  out = out.replace(/(["']?)Instrument Sans\1/g, () => { fontCount++; return '"Segoe UI Variable Display"'; });
  out = out.replace(/,\s*"Segoe UI Variable Display",\s*"Segoe UI"/g, ', "Segoe UI Variable Display", "Segoe UI"');
  out += '\n' + MARK + '\n';
  fs.writeFileSync(file, out);
  log(`[css] hex changed=${changedHex}`, JSON.stringify(stats), `fontUsages=${fontCount}`);
}

export function checkJs(src, label) {
  const tmp = path.join(os.tmpdir(), `mtt-check-${process.pid}-${Math.random().toString(36).slice(2)}.mjs`);
  fs.writeFileSync(tmp, src);
  try {
    execFileSync(process.execPath, ['--check', tmp], { stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) {
    throw new Error(`[${label}] JS syntax check failed: ${String(e.stderr || e.message).slice(0, 600)}`);
  } finally {
    try { fs.unlinkSync(tmp); } catch {}
  }
}

const JS_COLORS = [
  [/%23316e50/gi, '%235B5BD6'],
  [/%23a8c9b9/gi, '%2322D3EE'],
  [/%23255a41/gi, '%234338CA'],
  [/#316e50/gi, '#5B5BD6'],
  [/#a8c9b9/gi, '#22D3EE'],
  [/#255a41/gi, '#4338CA'],
];

export function transformJsColors(file, log = console.log) {
  let src = fs.readFileSync(file, 'utf8');
  const counts = {};
  for (const [re, rep] of JS_COLORS) {
    src = src.replace(re, () => { counts[String(re)] = (counts[String(re)] || 0) + 1; return rep; });
  }
  let fontCount = 0;
  src = src.replace(/Instrument Sans/g, () => { fontCount++; return 'Segoe UI Variable Display'; });
  checkJs(src, path.basename(file));
  fs.writeFileSync(file, src);
  log(`[js-colors] ${path.basename(file)}`, JSON.stringify(counts), `fonts=${fontCount}`);
}

export function transformBundleExtras(root, log = console.log) {
  const assets = path.join(root, 'out', 'renderer', 'assets');
  const displayOnly = [
    ['AYrTu9b2.js', [[/"Qoduck"/g, '"Toki"']]],
    ['BtyWvVtu.js', [[/"Qoduck"/g, '"Toki"']]],
  ];
  for (const [name, reps] of displayOnly) {
    const file = path.join(assets, name);
    if (!fs.existsSync(file)) continue;
    let src = fs.readFileSync(file, 'utf8');
    const counts = {};
    for (const [re, val] of reps) {
      src = src.replace(re, () => { counts[String(re)] = (counts[String(re)] || 0) + 1; return val; });
    }
    if (Object.keys(counts).length) {
      checkJs(src, name);
      fs.writeFileSync(file, src);
    }
    log(`[extras] ${name}`, JSON.stringify(counts));
  }
  // Login video fallback: re-use branded poster instead of the original mascot film.
  const main = path.join(assets, 'BtyWvVtu.js');
  if (fs.existsSync(main)) {
    let src = fs.readFileSync(main, 'utf8');
    const from = 'new URL("Login_video_0810-DZgVZdsL.mp4",import.meta.url).href';
    const to = 'new URL("Login_poster_0810-Cp9ti7I7.webp",import.meta.url).href';
    let videoPatched = 0;
    if (src.includes(from)) {
      src = src.replace(from, to);
      videoPatched = 1;
      checkJs(src, 'BtyWvVtu.js');
      fs.writeFileSync(main, src);
    }
    log('[extras] login-video', videoPatched ? 'src->poster' : 'already');
  }
  for (const f of fs.readdirSync(assets)) {
    if (/^Login_video_/.test(f)) {
      fs.unlinkSync(path.join(assets, f));
      log('[extras] removed', f);
    }
  }
}

export function transformI18n(file, log = console.log) {
  let src = fs.readFileSync(file, 'utf8');
  const counts = {};
  const rep = (re, val) => {
    src = src.replace(re, () => { counts[String(re).slice(0, 42)] = (counts[String(re).slice(0, 42)] || 0) + 1; return val; });
  };
  rep(/\bqoduck:"[^"]*"/g, 'qoduck:"Toki"');
  rep(/\bapplicationIconQoduck:"[^"]*"/g, 'applicationIconQoduck:"Toki"');
  rep(/\bthemeForest:"(?:森林|Forest|ミント|フォレスト|[^"]*森林[^"]*)"/g, 'themeForest:"Indigo"');
  rep(/\bthemeForestLight:"[^"]*"/g, 'themeForestLight:"Indigo Light"');
  rep(/\bthemeForestDark:"[^"]*"/g, 'themeForestDark:"Indigo Dark"');
  rep(/\bthemeForestTooltip:"[^"]*"/g, 'themeForestTooltip:"Indigo: a calmer palette for deep focus. ✦"');
  rep(/\bthemeMint:"[^"]*"/g, 'themeMint:"Aqua"');
  rep(/\bthemeBee:"[^"]*"/g, 'themeBee:"Orchid"');
  rep(/\bthemeParchment:"[^"]*"/g, 'themeParchment:"Ember"');
  rep(/\bthemeMintTooltip:"[^"]*"/g, 'themeMintTooltip:"Aqua: cool, clear, and refreshing. ✦"');
  rep(/\bthemeBeeTooltip:"[^"]*"/g, 'themeBeeTooltip:"Orchid: bright and playful accents. ✦"');
  rep(/\bthemeParchmentTooltip:"[^"]*"/g, 'themeParchmentTooltip:"Ember: warm, paper-like tones. ✦"');
  src = src.replace(/([^A-Za-z0-9_])Qoduck/g, (m, a) => { counts['Qoduck-word'] = (counts['Qoduck-word'] || 0) + 1; return a + 'Toki'; });
  src = src.replace(/Q 达鸭|Q 達鴨/g, () => { counts['Q-duck-cn'] = (counts['Q-duck-cn'] || 0) + 1; return 'Toki'; });
  checkJs(src, path.basename(file));
  fs.writeFileSync(file, src);
  log(`[i18n] ${path.basename(file)}`, JSON.stringify(counts));
}
