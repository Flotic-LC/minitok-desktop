import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { T, hashSeed, linGrad, radGrad, star4, markTile, markShape } from './rebrand/core.mjs';
import { toki, placeToki } from './rebrand/toki.mjs';
import { stickerSvg, illustrationSvg, smallTileSvg } from './rebrand/stickers.mjs';
import { miniTokSvg } from './rebrand/agents.mjs';
import { transformCss, transformJsColors, transformI18n, transformBundleExtras, shiftHex, remapBrandPalette } from './rebrand/apply-text.mjs';
import { applyRasters } from './rebrand/raster.mjs';

const root = path.resolve(import.meta.dirname, '..');
const assets = path.join(root, 'out', 'renderer', 'assets');
const require = createRequire(path.join(root, 'scripts', 'x.mjs'));
const sharp = require('sharp');
const onlyArg = (process.argv.find(a => a.startsWith('--only=')) || '').slice(7);
const only = onlyArg ? new Set(onlyArg.split(',')) : null;
const want = (phase) => !only || only.has(phase);
const log = (...a) => console.log(...a);
const SVG = (w, h, defs, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" fill="none">${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>`;
const MARK = markShape('none', '#fff', 8.2);

function svgDims(text, name) {
  const vb = /viewBox="([\d.\-+\s]+)"/.exec(text);
  if (vb) { const n = vb[1].trim().split(/[\s,]+/).map(Number); if (n.length === 4 && n[2] > 0 && n[3] > 0) return [n[2], n[3]]; }
  const w = /width="([\d.]+)"/.exec(text), h = /height="([\d.]+)"/.exec(text);
  if (w && h) return [parseFloat(w[1]), parseFloat(h[1])];
  return [100, 100];
}

function lockupSvg(w, h, fs, align = 'left') {
  const ms = fs * 1.12, gap = fs * 0.24, tx = ms + gap;
  const defs = linGrad('lk1', 8, 4, 92, 96, [[0, T.b400], [0.52, T.p500], [1, T.m500]]) + linGrad('lk2', 0, 0, w, h, [[0, T.b400], [0.55, T.p500], [1, T.m500]]);
  const x0 = align === 'center' ? Math.max(0, (w - (tx + fs * 3.8)) / 2) : 0;
  const y = (h - ms) / 2;
  return SVG(w, h, defs,
    `<g transform="translate(${x0} ${y}) scale(${ms / 100})"><rect width="100" height="100" rx="26" fill="url(#lk1)"/>${MARK}</g>` +
    `<text x="${x0 + tx}" y="${h * 0.5 + fs * 0.35}" font-family="'Segoe UI', 'Helvetica Neue', Arial, sans-serif" font-size="${fs}" font-weight="700" letter-spacing="${(-fs * 0.025).toFixed(2)}" fill="url(#lk2)">minitok</text>`);
}

function sceneSvg(kind, w = 400) {
  const k = kind.toLowerCase();
  const idp = 'sc' + hashSeed(k).toString(36).slice(0, 5);
  const defs = radGrad(idp + 'bg', w * 0.5, w * 0.48, w * 0.5, [[0, T.i50], [0.72, T.i100], [1, T.i200]]);
  let b = `<circle cx="${w / 2}" cy="${w / 2}" r="${w * 0.48}" fill="url(#${idp}bg)"/>` +
    `<circle cx="${w / 2}" cy="${w / 2}" r="${w * 0.42}" stroke="${T.i400}" stroke-opacity=".4" stroke-width="4" fill="none" stroke-dasharray="10 14"/>`;
  const opts = { variant: 'indigo', idp, scale: w / 190, x: 0, y: 0, shadow: true, antennaPulse: 0.18 };
  Object.assign(opts, { x: w / 2 - 70 * opts.scale, y: w * 0.29 - 70 * opts.scale + w * 0.1 });
  if (k.includes('megaphone')) opts.prop = 'megaphone';
  else if (k.includes('painter')) opts.prop = 'brush';
  else if (k.includes('reading')) opts.prop = 'book';
  else if (k.includes('support')) opts.prop = 'headset';
  else if (k.includes('terminal')) opts.prop = 'terminal';
  else if (k.includes('meditat')) { opts.arms = 'up'; opts.eyes = 'closed'; opts.prop = null; opts.variant = 'violet'; }
  else if (k.includes('walk')) { opts.tilt = 6; opts.arms = 'up'; opts.prop = null; }
  else if (k.includes('deviceconnection')) { opts.prop = 'phone'; }
  b += toki(opts);
  if (k.includes('meditat')) {
    b += `<circle cx="${w / 2}" cy="${w * 0.56}" r="${w * 0.34}" stroke="${T.a400}" stroke-opacity=".5" stroke-width="5" fill="none"/><circle cx="${w / 2}" cy="${w * 0.56}" r="${w * 0.42}" stroke="${T.v500}" stroke-opacity=".3" stroke-width="4" fill="none" stroke-dasharray="4 12"/>`;
  }
  if (k.includes('walk')) {
    for (let i = 0; i < 3; i++) b += `<path d="M${w * 0.08} ${w * (0.42 + i * 0.09)}h${w * (0.12 - i * 0.02)}" stroke="${T.i500}" stroke-width="7" stroke-linecap="round" opacity="${0.65 - i * 0.15}"/>`;
  }
  if (k.includes('deviceconnection')) {
    b += `<rect x="${w * 0.12}" y="${w * 0.66}" width="${w * 0.28}" height="${w * 0.18}" rx="${w * 0.03}" fill="#fff" stroke="${T.i600}" stroke-width="5"/><rect x="${w * 0.66}" y="${w * 0.1}" width="${w * 0.14}" height="${w * 0.24}" rx="${w * 0.03}" fill="#fff" stroke="${T.i600}" stroke-width="5"/>`;
  }
  b += star4(w * 0.2, w * 0.22, w * 0.04, T.a400, 0.9) + star4(w * 0.82, w * 0.78, w * 0.035, T.i500, 0.85) + star4(w * 0.78, w * 0.2, w * 0.025, T.r500, 0.8);
  return SVG(w, w, defs, b);
}

function qoduckCoverSvg(size, variant = 'silver') {
  const v = variant === 'silver' ? { bg1: '#F8FAFC', bg2: '#E0E7FF', ring: T.i300 } : { bg1: '#EEF0FF', bg2: '#C7D2FE', ring: T.i400 };
  const idp = 'uc' + variant;
  const defs = radGrad(idp + 'bg', size * 0.5, size * 0.45, size * 0.6, [[0, v.bg1], [1, v.bg2]]);
  const sc = size / 190;
  const b = `<rect width="${size}" height="${size}" rx="${size * 0.16}" fill="url(#${idp}bg)"/>` +
    `<circle cx="${size * 0.5}" cy="${size * 0.5}" r="${size * 0.42}" stroke="${v.ring}" stroke-width="${size * 0.018}" fill="none"/>` +
    toki({ variant: variant === 'silver' ? 'silver' : 'indigo', idp, scale: sc, x: size / 2 - 70 * sc, y: size / 2 - 70 * sc + size * 0.02, antennaPulse: 0.15, shadow: false }) +
    star4(size * 0.2, size * 0.22, size * 0.05, T.a400, 0.9) + star4(size * 0.8, size * 0.76, size * 0.04, T.i500, 0.85);
  return SVG(size, size, defs, b);
}

function qoduckIconSvg(size, dark) {
  const idp = 'qi' + (dark ? 'd' : 'l');
  const defs = radGrad(idp + 'bg', size * 0.5, size * 0.42, size * 0.62, dark ? [[0, '#26265A'], [1, '#0F0F1E']] : [[0, '#FFFFFF'], [0.5, T.i50], [1, T.i200]]);
  const sc = size / 205;
  return SVG(size, size, defs,
    `<circle cx="${size / 2}" cy="${size / 2}" r="${size * 0.49}" fill="url(#${idp}bg)"/>` +
    `<circle cx="${size / 2}" cy="${size / 2}" r="${size * 0.46}" stroke="${dark ? '#3B3B7A' : T.i200}" stroke-width="${size * 0.015}" fill="none"/>` +
    placeToki(size, size, sc, { variant: 'indigo', idp, dy: size * 0.03, antennaPulse: 0.12 }));
}

function svgFor(base, vbW, vbH, orig) {
  const s = base;
  if (/^(vite|yarn|wecom)/.test(s)) return null;
  if (/^(01|02|03|04|05|08|10)-/.test(s)) return illustrationSvg(vbW, vbH, s);
  if (s.startsWith('activeDays100Sticker')) return stickerSvg(vbW, vbH, s, { label: '100 DAYS' });
  if (s.startsWith('activeDays30Sticker')) return stickerSvg(vbW, vbH, s, { label: '30 DAYS' });
  if (s.startsWith('activeDays7Sticker')) return stickerSvg(vbW, vbH, s, { label: '7 DAYS' });
  if (s.startsWith('minitokAnniversary365Sticker')) return stickerSvg(vbW, vbH, s, { label: '365 DAYS' });
  if (s.startsWith('minitokPioneerSticker')) return stickerSvg(vbW, vbH, s, { label: 'PIONEER' });
  if (s.startsWith('minitokLogo')) return markTile({ w: vbW, h: vbH, rx: 24, style: 'gradient' });
  if (s.startsWith('minitokIdeLogo') || s.startsWith('minitokCnIdeLogo')) return markTile({ w: vbW, h: vbH, rx: 24, style: 'gradient' });
  if (s.startsWith('minitokworkLogo') || s.startsWith('minitokworklogo') || s.startsWith('minitokworkCnLogo')) return markTile({ w: vbW, h: vbH, rx: 24, style: 'gradient' });
  if (s.startsWith('minitokDoorLogo')) return markTile({ w: vbW, h: vbH, rx: 28, style: 'gradient' });
  if (s.startsWith('minitok-loading-line')) return markTile({ w: vbW, h: vbH, rx: 0, style: 'mask' });
  if (s.startsWith('minitok-metal')) return lockupSvg(vbW, vbH, 12.5);
  if (s.startsWith('minitok-mobile-status-bar-native')) return lockupSvg(vbW, vbH, 11.5);
  if (s.startsWith('qbotDefaultAvatar')) return miniTokSvg(vbW, vbH, 'indigo', { round: true });
  if (s.startsWith('qoduck-phone')) { const sc = Math.min(vbW, vbH) / 190; return SVG(vbW, vbH, '', toki({ variant: 'indigo', prop: 'phone', idp: 'qp', scale: sc, x: vbW / 2 - 70 * sc, y: vbH / 2 - 70 * sc, shadow: true })); }
  if (s.startsWith('headOutline')) { const sc = vbH / 150; return SVG(vbW, vbH, '', toki({ variant: 'indigo', idp: 'ho', scale: sc, x: vbW / 2 - 70 * sc, y: vbH / 2 - 70 * sc })); }
  if (s.startsWith('firstProjectDuckPaw')) return SVG(vbW, vbH, linGrad('fp', 0, 0, vbW, vbH, [[0, T.i400], [1, T.i800]]), `<rect x="${vbW * 0.1}" y="${vbH * 0.1}" width="${vbW * 0.8}" height="${vbH * 0.8}" rx="${Math.min(vbW, vbH) * 0.38}" fill="url(#fp)"/>`);
  if (s.startsWith('firstProjectDuck')) { const sc = Math.min(vbW, vbH) / 150; return SVG(vbW, vbH, '', toki({ variant: 'indigo', idp: 'fpd', scale: sc, x: vbW / 2 - 70 * sc, y: vbH / 2 - 70 * sc })); }
  if (s.startsWith('cloudDuckPaws')) {
    const d = linGrad('cp', 0, 0, vbW, vbH, [[0, T.i400], [1, T.i800]]);
    return SVG(vbW, vbH, d, `<rect x="${vbW * 0.04}" y="${vbH * 0.2}" width="${vbW * 0.36}" height="${vbH * 0.64}" rx="${vbH * 0.32}" fill="url(#cp)"/><rect x="${vbW * 0.6}" y="${vbH * 0.2}" width="${vbW * 0.36}" height="${vbH * 0.64}" rx="${vbH * 0.32}" fill="url(#cp)"/>`);
  }
  if (s.startsWith('cloudDuck')) {
    const sc = Math.min(vbW, vbH) / 195;
    const defs = linGrad('cd', 0, 40, 140, 140, [[0, '#FFFFFF'], [0.5, T.i100], [1, T.i200]]);
    return SVG(vbW, vbH, defs, `<path d="M34 118c-11 0-20-8-20-18 0-9 6-15 15-17 2-11 12-19 24-19 7 0 13 2 17 6 4-7 12-11 21-11 14 0 25 10 27 23 10 1 18 9 18 19 0 10-9 17-19 17z" fill="url(#cd)" stroke="${T.i300}" stroke-width="3"/>` +
      placeToki(vbW, vbH, sc, { variant: 'indigo', idp: 'cdt', dy: -vbH * 0.02, arms: 'down', antennaPulse: 0.15 }) + star4(vbW * 0.18, vbH * 0.24, vbW * 0.045, T.a400, 0.9) + star4(vbW * 0.83, vbH * 0.36, vbW * 0.035, T.i500, 0.85));
  }
  if (s.startsWith('dockDuck')) { const sc = Math.min(vbW, vbH) / 158; return SVG(vbW, vbH, '', toki({ variant: 'indigo', idp: 'dd', scale: sc, x: vbW / 2 - 70 * sc, y: vbH / 2 - 70 * sc, arms: 'wave', wave: 8 })); }
  if (s.startsWith('duckTail')) return SVG(vbW, vbH, '', `<circle cx="${vbW / 2}" cy="${vbH / 2}" r="${vbW * 0.42}" fill="${T.a400}"/>`);
  if (s.startsWith('wingLeft')) return SVG(vbW, vbH, linGrad('wl', 0, 0, vbW, vbH, [[0, T.i400], [1, T.i800]]), `<rect x="${vbW * 0.08}" y="${vbH * 0.22}" width="${vbW * 0.84}" height="${vbH * 0.5}" rx="${vbH * 0.25}" fill="url(#wl)" transform="rotate(-14 ${vbW / 2} ${vbH / 2})"/>`);
  if (s.startsWith('wingRight')) return SVG(vbW, vbH, linGrad('wr', 0, 0, vbW, vbH, [[0, T.i400], [1, T.i800]]), `<rect x="${vbW * 0.12}" y="${vbH * 0.18}" width="${vbW * 0.76}" height="${vbH * 0.56}" rx="${vbH * 0.28}" fill="url(#wr)" transform="rotate(18 ${vbW / 2} ${vbH / 2})"/>`);
  if (s.startsWith('legLeft') || s.startsWith('legRight')) return SVG(vbW, vbH, '', `<rect x="${vbW * 0.1}" y="${vbH * 0.05}" width="${vbW * 0.8}" height="${vbH * 0.9}" rx="${vbW * 0.4}" fill="${T.i800}"/>`);
  if (s.startsWith('footLeft') || s.startsWith('footRight')) return SVG(vbW, vbH, linGrad('ft', 0, 0, vbW, vbH, [[0, T.i700], [1, T.i900]]), `<rect x="${vbW * 0.04}" y="${vbH * 0.18}" width="${vbW * 0.92}" height="${vbH * 0.68}" rx="${vbH * 0.34}" fill="url(#ft)"/>`);
  if (s.startsWith('bill')) { const d = linGrad('bl', 0, 0, vbW, vbH, [[0, '#FFFFFF'], [1, T.i100]]); return SVG(vbW, vbH, d, `<rect x="${vbW * 0.05}" y="${vbH * 0.18}" width="${vbW * 0.9}" height="${vbH * 0.62}" rx="${vbH * 0.31}" fill="url(#bl)"/><path d="M${vbW * 0.36} ${vbH * 0.5}c${vbW * 0.08} ${vbH * 0.14} ${vbW * 0.2} ${vbH * 0.14} ${vbW * 0.28} 0" stroke="${T.i900}" stroke-width="${vbH * 0.09}" stroke-linecap="round" fill="none"/>`); }
  if (s.startsWith('modeHand')) {
    const outline = s.startsWith('modeHandOutline');
    const d = linGrad('mh', 0, 0, vbW, vbH, [[0, T.i400], [1, T.i800]]);
    const shape = `M${vbW * 0.42} ${vbH * 0.12}c${vbW * 0.07} 0 ${vbW * 0.12} ${vbH * 0.05} ${vbW * 0.12} ${vbH * 0.13}v${vbH * 0.26}l${vbW * 0.06}-${vbH * 0.06}c${vbW * 0.05}-${vbH * 0.05} ${vbW * 0.13}-${vbH * 0.05} ${vbW * 0.18} 0 ${vbW * 0.045} ${vbH * 0.045} ${vbW * 0.045} ${vbH * 0.105} ${vbW * 0.015} ${vbH * 0.15}l-${vbW * 0.12} ${vbH * 0.2}c-${vbW * 0.04} ${vbH * 0.065} -${vbW * 0.1} ${vbH * 0.1} -${vbW * 0.18} ${vbH * 0.1}h-${vbW * 0.12}c-${vbW * 0.08} 0 -${vbW * 0.15}-${vbH * 0.045} -${vbW * 0.18}-${vbH * 0.115}l-${vbW * 0.12}-${vbH * 0.25}c-${vbW * 0.035}-${vbH * 0.07} 0-${vbH * 0.14} ${vbW * 0.065}-${vbH * 0.17} ${vbW * 0.045}-${vbH * 0.02} ${vbW * 0.095}-${vbH * 0.01} ${vbW * 0.125} ${vbH * 0.025}l${vbW * 0.01} ${vbH * 0.01}V${vbH * 0.25}c0-${vbH * 0.075} ${vbW * 0.055}-${vbH * 0.13} ${vbW * 0.12}-${vbH * 0.13}z`;
    return SVG(vbW, vbH, d, outline ? `<path d="${shape}" fill="none" stroke="${T.i600}" stroke-width="${vbW * 0.06}" stroke-linejoin="round"/><circle cx="${vbW * 0.62}" cy="${vbH * 0.44}" r="${vbW * 0.07}" fill="${T.a400}"/>` : `<path d="${shape}" fill="url(#mh)"/>`);
  }
  if (s.startsWith('userCardDuck')) return qoduckCoverSvg(vbW, 'indigo');
  if (s.startsWith('userCardSilverDuck')) return qoduckCoverSvg(vbW, 'silver');
  if (s.startsWith('userCardRing')) {
    const d = linGrad('ur', 0, 0, vbW, vbH, [[0, T.i500], [0.5, T.a400], [1, T.v500]]);
    return SVG(vbW, vbH, d, `<circle cx="${vbW / 2}" cy="${vbH / 2}" r="${vbW * 0.46}" stroke="url(#ur)" stroke-width="${vbW * 0.03}" fill="none"/><circle cx="${vbW / 2}" cy="${vbH / 2}" r="${vbW * 0.4}" stroke="${T.i300}" stroke-width="${vbW * 0.012}" fill="none" stroke-dasharray="6 12"/>` + star4(vbW * 0.8, vbH * 0.2, vbW * 0.05, T.a400, 0.95) + star4(vbW * 0.18, vbH * 0.78, vbW * 0.035, T.i500, 0.9));
  }
  if (s.startsWith('channel-hero-connector-heart')) return SVG(vbW, vbH, linGrad('hh', 0, 0, vbW, vbH, [[0, T.r500], [0.55, T.i500], [1, T.a500]]), `<path d="M${vbW * 0.5} ${vbH * 0.9}C${vbW * 0.12} ${vbH * 0.62} ${vbW * 0.04} ${vbH * 0.42} ${vbW * 0.16} ${vbH * 0.24} ${vbW * 0.28} ${vbH * 0.08} ${vbW * 0.44} ${vbH * 0.12} ${vbW * 0.5} ${vbH * 0.28} ${vbW * 0.56} ${vbH * 0.12} ${vbW * 0.72} ${vbH * 0.08} ${vbW * 0.84} ${vbH * 0.24} ${vbW * 0.96} ${vbH * 0.42} ${vbW * 0.88} ${vbH * 0.62} ${vbW * 0.5} ${vbH * 0.9}Z" fill="url(#hh)"/>`);
  if (s.startsWith('channel-hero-skill-leaf')) return SVG(vbW, vbH, linGrad('hl', 0, 0, vbW, vbH, [[0, T.a400], [0.5, T.i500], [1, T.i800]]), `<path d="M${vbW * 0.88} ${vbH * 0.1}C${vbW * 0.34} ${vbH * 0.12} ${vbW * 0.08} ${vbH * 0.42} ${vbW * 0.12} ${vbH * 0.84}C${vbW * 0.5} ${vbH * 0.86} ${vbW * 0.84} ${vbH * 0.58} ${vbW * 0.88} ${vbH * 0.1}Z" fill="url(#hl)"/><path d="M${vbW * 0.2} ${vbH * 0.78}C${vbW * 0.36} ${vbH * 0.54} ${vbW * 0.54} ${vbH * 0.36} ${vbW * 0.74} ${vbH * 0.22}" stroke="#fff" stroke-opacity=".7" stroke-width="${vbW * 0.055}" stroke-linecap="round" fill="none"/>`);
  if (s.startsWith('profileStickerSparseState')) return SVG(vbW, vbH, linGrad('ps', 0, 0, vbW, vbH, [[0, T.i100], [1, T.i200]]), `<rect x="${vbW * 0.08}" y="${vbH * 0.08}" width="${vbW * 0.84}" height="${vbH * 0.84}" rx="${vbW * 0.22}" fill="url(#ps)"/><g transform="translate(${vbW * 0.28} ${vbH * 0.26}) scale(${vbW * 0.44 / 100})">${MARK}</g>${star4(vbW * 0.24, vbH * 0.26, vbW * 0.07, T.a400, 0.9)}`);
  if (s.startsWith('quickNoteTitleQuick')) return SVG(vbW, vbH, '', `<text x="0" y="${vbH * 0.74}" font-family="'Segoe UI', Arial, sans-serif" font-size="${vbH * 0.72}" font-weight="700" fill="${T.i600}">Quick</text>`);
  if (s.startsWith('stickerShareHandBack')) return SVG(vbW, vbH, linGrad('sb', 0, 0, vbW, vbH, [[0, T.i400], [0.6, T.i600], [1, T.i800]]), `<rect x="${vbW * 0.06}" y="${vbH * 0.1}" width="${vbW * 0.88}" height="${vbH * 0.82}" rx="${vbW * 0.2}" fill="url(#sb)"/><circle cx="${vbW * 0.5}" cy="${vbH * 0.48}" r="${vbW * 0.26}" fill="#fff" fill-opacity=".14"/>`);
  if (s.startsWith('stickerShareHandFront')) { const sc = Math.min(vbW, vbH) / 185; return SVG(vbW, vbH, '', toki({ variant: 'indigo', idp: 'shf', scale: sc, x: vbW / 2 - 70 * sc, y: vbH / 2 - 70 * sc + vbH * 0.04, antennaPulse: 0.15 })); }
  if (s.startsWith('stickerShareSignature')) return SVG(vbW, vbH, linGrad('ss', 0, 0, vbW, vbH, [[0, T.i500], [1, T.i800]]), `<text x="0" y="${vbH * 0.76}" font-family="'Segoe UI', Arial, sans-serif" font-size="${vbH * 0.72}" font-weight="700" fill="url(#ss)">minitok</text>`);
  if (s.startsWith('userCardSignature')) return SVG(vbW, vbH, linGrad('us', 0, 0, vbW, vbH, [[0, T.i500], [1, T.a600]]), `<text x="0" y="${vbH * 0.74}" font-family="'Segoe UI', Arial, sans-serif" font-size="${vbH * 0.66}" font-weight="700" fill="url(#us)">minitok</text>`);
  if (s.startsWith('calendarSignatureExact')) return SVG(vbW, vbH, '', `<path d="M${vbW * 0.08} ${vbH * 0.55}C${vbW * 0.2} ${vbH * 0.2} ${vbW * 0.34} ${vbH * 0.2} ${vbW * 0.46} ${vbH * 0.55}S${vbW * 0.74} ${vbH * 0.9} ${vbW * 0.92} ${vbH * 0.45}" stroke="${T.i600}" stroke-width="${vbH * 0.14}" stroke-linecap="round" fill="none"/>`);
  if (s.startsWith('back')) return SVG(vbW, vbH, linGrad('bk', 0, 0, vbW, vbH, [[0, T.i400], [1, T.i800]]), `<rect x="${vbW * 0.14}" y="${vbH * 0.08}" width="${vbW * 0.72}" height="${vbH * 0.84}" rx="${vbW * 0.34}" fill="url(#bk)"/>`);
  if (s.startsWith('7f373')) return orig.replace(/#[0-9a-fA-F]{6}\b/g, (h) => { const r = shiftHex(h, 'other'); return r.length === 7 ? r : h; });
  return null;
}

function phaseSvgs() {
  let changed = 0, kept = [];
  for (const f of fs.readdirSync(assets).filter(f => f.endsWith('.svg'))) {
    const full = path.join(assets, f);
    const orig = fs.readFileSync(full, 'utf8');
    const [vw, vh] = svgDims(orig, f);
    const out = svgFor(f, vw, vh, orig);
    if (!out) { kept.push(f); continue; }
    fs.writeFileSync(full, out);
    changed++;
  }
  log(`[svg] rewritten=${changed} kept=${kept.join(',')}`);
}

async function renderSvg(svg, w, h, fmt = 'webp', q = 88) {
  let s = sharp(Buffer.from(svg), { density: 72 });
  s = s.resize(Math.round(w), Math.round(h), { fit: 'fill' });
  return fmt === 'png' ? s.png({ compressionLevel: 9 }).toBuffer() : s.webp({ quality: q }).toBuffer();
}

async function animatedWebp(svgs, w, h, delay, q = 82) {
  const bufs = [];
  for (const svg of svgs) bufs.push(await renderSvg(svg, w, h, 'webp', q));
  return sharp(bufs, { join: { animated: true } }).webp({ quality: q, delay: svgs.map(() => delay), loop: 0 }).toBuffer();
}

async function phaseIcons() {
  const iconBuf = await renderSvg(markTile({ w: 1024, h: 1024, rx: 200, style: 'gradient', pad: 24 }), 1024, 1024, 'png');
  fs.writeFileSync(path.join(root, 'build', 'icon.png'), iconBuf);
  // ICO container
  const sizes = [16, 24, 32, 48, 64, 128, 256];
  const pngs = [];
  for (const s of sizes) pngs.push(await renderSvg(markTile({ w: 1024, h: 1024, rx: 200, style: 'gradient', pad: 24 }), s, s, 'png'));
  const header = Buffer.alloc(6); header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(sizes.length, 4);
  let offset = 6 + sizes.length * 16;
  const entries = [];
  sizes.forEach((s, i) => {
    const e = Buffer.alloc(16);
    e.writeUInt8(s >= 256 ? 0 : s, 0); e.writeUInt8(s >= 256 ? 0 : s, 1); e.writeUInt8(0, 2); e.writeUInt8(0, 3);
    e.writeUInt16LE(1, 4); e.writeUInt16LE(32, 6); e.writeUInt32LE(pngs[i].length, 8); e.writeUInt32LE(offset, 12);
    offset += pngs[i].length; entries.push(e);
  });
  fs.writeFileSync(path.join(root, 'resources', 'app-icon.ico'), Buffer.concat([header, ...entries, ...pngs]));
  const icons = {
    'minitok-light.png': await renderSvg(markTile({ w: 192, h: 192, rx: 44, style: 'gradient', pad: 6 }), 192, 192, 'png'),
    'minitok-dark.png': await renderSvg(markTile({ w: 192, h: 192, rx: 44, style: 'dark', pad: 6 }), 192, 192, 'png'),
    'qoduck-light.png': await renderSvg(qoduckIconSvg(192, false), 192, 192, 'png'),
    'qoduck-dark.png': await renderSvg(qoduckIconSvg(192, true), 192, 192, 'png'),
  };
  const dirs = [path.join(root, 'resources', 'application-icons'), path.join(assets, '..', 'application-icons')];
  let written = 0;
  for (const dir of dirs) {
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir)) {
      const m = /^(minitok|qoduck)-(light|dark)(-windows)?\.png$/.exec(f);
      if (!m) continue;
      fs.writeFileSync(path.join(dir, f), icons[`${m[1]}-${m[2]}.png`]);
      written++;
    }
  }
  log(`[icons] build/icon.png + app-icon.ico + application-icons written=${written}`);
}

async function phaseText() {
  transformCss(path.join(assets, 'styles-DpMRqQsq.css'), log);
  transformJsColors(path.join(assets, 'BtyWvVtu.js'), log);
  transformI18n(path.join(assets, 'Y_RAtMJ4.js'), log);
  transformBundleExtras(root, log);
  // Second pass: 0.1.0 blue primary (#007aff/#0a84ff + glyph gradient)
  remapBrandPalette(path.join(assets, 'styles-DpMRqQsq.css'), log, 'css');
  for (const f of ['BtyWvVtu.js', 'CDIe3jFc.js', 'Y_RAtMJ4.js', 'AYrTu9b2.js']) {
    const p = path.join(assets, f);
    if (fs.existsSync(p)) remapBrandPalette(p, log, 'js');
  }
}

if (want('text')) await phaseText();
if (want('svg')) phaseSvgs();
if (want('rasters')) await applyRasters({ assets, sharp, log });
if (want('icons')) await phaseIcons();
log('DONE');
