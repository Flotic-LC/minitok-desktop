export const T = {
  i600: '#5B5BD6', i500: '#6366F1', i700: '#4F46E5', i800: '#4338CA', i900: '#3730A3',
  i400: '#818CF8', i300: '#A5B4FC', i200: '#C7D2FE', i100: '#E0E7FF', i50: '#EEF0FF',
  a500: '#06B6D4', a400: '#22D3EE', a600: '#0891B2', a100: '#CFFAFE',
  v600: '#7C3AED', v500: '#8B5CF6', v400: '#A78BFA', v100: '#EDE9FE',
  r500: '#FB7185', r600: '#E11D48', r400: '#FDA4AF', r100: '#FFE4E6',
  amber: '#FBBF24', amberD: '#F59E0B', ink: '#17172B', slate: '#6B6B85',
  midnight: '#0F0F1E', deep: '#15152B', white: '#FFFFFF', mist: '#F6F6FB',
};

export const VARIANTS = {
  indigo: { body: ['#818CF8', '#5B5BD6', '#4338CA'], limb: '#4338CA', limb2: '#6366F1', belly: '#EEF0FF', antenna: '#22D3EE', cheek: '#22D3EE', bg1: '#EEF0FF', bg2: '#E0E7FF' },
  aqua: { body: ['#67E8F9', '#22D3EE', '#0891B2'], limb: '#0E7490', limb2: '#0891B2', belly: '#ECFEFF', antenna: '#818CF8', cheek: '#818CF8', bg1: '#ECFEFF', bg2: '#CFFAFE' },
  rose: { body: ['#FDA4AF', '#FB7185', '#E11D48'], limb: '#BE123C', limb2: '#E11D48', belly: '#FFF1F2', antenna: '#FDE047', cheek: '#FDE047', bg1: '#FFF1F2', bg2: '#FFE4E6' },
  silver: { body: ['#E0E7FF', '#C7D2FE', '#A5B4FC'], limb: '#6366F1', limb2: '#818CF8', belly: '#F8FAFC', antenna: '#22D3EE', cheek: '#A5B4FC', bg1: '#F8FAFC', bg2: '#EEF0FF' },
  violet: { body: ['#C4B5FD', '#8B5CF6', '#6D28D9'], limb: '#5B21B6', limb2: '#7C3AED', belly: '#F5F3FF', antenna: '#22D3EE', cheek: '#22D3EE', bg1: '#F5F3FF', bg2: '#EDE9FE' },
  sky: { body: ['#93C5FD', '#60A5FA', '#2563EB'], limb: '#1D4ED8', limb2: '#3B82F6', belly: '#EFF6FF', antenna: '#FDE047', cheek: '#FDE047', bg1: '#EFF6FF', bg2: '#DBEAFE' },
  fuchsia: { body: ['#F0ABFC', '#D946EF', '#A21CAF'], limb: '#86198F', limb2: '#C026D3', belly: '#FDF4FF', antenna: '#22D3EE', cheek: '#22D3EE', bg1: '#FDF4FF', bg2: '#FAE8FF' },
  amber: { body: ['#FCD34D', '#F59E0B', '#B45309'], limb: '#92400E', limb2: '#D97706', belly: '#FFFBEB', antenna: '#FB7185', cheek: '#FB7185', bg1: '#FFFBEB', bg2: '#FEF3C7' },
  coral: { body: ['#FDBA74', '#FB923C', '#EA580C'], limb: '#9A3412', limb2: '#F97316', belly: '#FFF7ED', antenna: '#22D3EE', cheek: '#22D3EE', bg1: '#FFF7ED', bg2: '#FFEDD5' },
  plum: { body: ['#E9D5FF', '#A855F7', '#7E22CE'], limb: '#6B21A8', limb2: '#9333EA', belly: '#FAF5FF', antenna: '#22D3EE', cheek: '#22D3EE', bg1: '#FAF5FF', bg2: '#F3E8FF' },
  slate: { body: ['#94A3B8', '#64748B', '#334155'], limb: '#1E293B', limb2: '#475569', belly: '#F1F5F9', antenna: '#22D3EE', cheek: '#38BDF8', bg1: '#F1F5F9', bg2: '#E2E8F0' },
};
export const VARIANT_NAMES = Object.keys(VARIANTS);

export function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function linGrad(id, x1, y1, x2, y2, stops) {
  return `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" gradientUnits="userSpaceOnUse">${stops
    .map(([o, c, op]) => `<stop offset="${o}" stop-color="${c}"${op != null ? ` stop-opacity="${op}"` : ''}/>`).join('')}</linearGradient>`;
}
export function radGrad(id, cx, cy, r, stops) {
  return `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}" gradientUnits="userSpaceOnUse">${stops
    .map(([o, c, op]) => `<stop offset="${o}" stop-color="${c}"${op != null ? ` stop-opacity="${op}"` : ''}/>`).join('')}</radialGradient>`;
}

export function star4(x, y, r, fill, opacity = 1) {
  const q = r * 0.28;
  return `<path d="M${x} ${y - r}Q${x + q} ${y - q} ${x + r} ${y}Q${x + q} ${y + q} ${x} ${y + r}Q${x - q} ${y + q} ${x - r} ${y}Q${x - q} ${y - q} ${x} ${y - r}Z" fill="${fill}" opacity="${opacity}"/>`;
}
export function sparkDots(x, y, r, fill, opacity = 1) {
  return `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" opacity="${opacity}"/>`;
}

const M_PATH = 'M27 68V37c0-2.6 3.1-4 5-2.1L50 53l18-18.1c1.9-1.9 5-.5 5 2.1v31';

export function markShape(fill = 'none', stroke = '#fff', sw = 9) {
  return `<path d="${M_PATH}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>`;
}

export function markTile({ w = 100, h = w, rx = 24, style = 'gradient', pad = 0, idp = 'mt' }) {
  const iw = 100 - pad * 2;
  const tile = (fill, stroke = '') => `<rect x="${pad}" y="${pad}" width="${iw}" height="${iw}" rx="${rx}" fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width="1.5"` : ''}/>`;
  let body;
  if (style === 'gradient') {
    body = `${tile(`url(#${idp}g)`)}${markShape('none', `url(#${idp}m)`, 9)}<circle cx="76" cy="25" r="5.2" fill="${T.a400}"/>`;
  } else if (style === 'dark') {
    body = `${tile(T.deep, '#2E2E55')}${markShape('none', `url(#${idp}m)`, 9)}<circle cx="76" cy="25" r="5.2" fill="${T.a400}"/>`;
  } else if (style === 'light') {
    body = `${tile(T.i50, T.i100)}${markShape('none', T.i600, 9)}<circle cx="76" cy="25" r="5.2" fill="${T.a500}"/>`;
  } else if (style === 'white') {
    body = `${tile('#FFFFFF', 'rgba(23,23,43,.08)')}${markShape('none', T.i600, 9)}<circle cx="76" cy="25" r="5.2" fill="${T.a500}"/>`;
  } else if (style === 'mono') {
    body = markShape('none', T.i600, 9) + `<circle cx="76" cy="25" r="5.2" fill="${T.a500}"/>`;
  } else if (style === 'mask') {
    body = markShape('none', '#000', 9);
  } else if (style === 'whiteMono') {
    body = markShape('none', '#fff', 9) + `<circle cx="76" cy="25" r="5.2" fill="${T.a400}"/>`;
  } else {
    throw new Error('markTile style ' + style);
  }
  const defs = `<defs>${linGrad(`${idp}g`, 8, 4, 92, 96, [[0, T.i500], [0.52, T.i600], [1, T.i800]])}${linGrad(`${idp}m`, 0, 0, 100, 100, [[0, '#FFFFFF'], [1, '#E0E7FF']])}</defs>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 100 100" fill="none">${defs}${body}</svg>`;
}

export function wordmark({ w, h, size, weight = 700, fill = null, idp = 'wg', x = null, y = null, text = 'minitok', mark = false }) {
  const fs = size;
  const baseline = y != null ? y : h * 0.74;
  const tx = x != null ? x : (mark ? fs * 1.18 : 0);
  const gid = `${idp}wm`;
  const useGrad = !fill;
  const f = useGrad ? `url(#${gid})` : fill;
  const defs = useGrad ? `<defs>${linGrad(gid, 0, 0, w, h, [[0, T.i500], [0.55, T.i600], [1, '#22B8CF']])}</defs>` : '';
  let mk = '';
  if (mark) {
    const s = fs * 0.92;
    mk = `<g transform="translate(0 ${(h - s) / 2}) scale(${s / 100})"><rect x="0" y="0" width="100" height="100" rx="26" fill="url(#${idp}mk)"/>${markShape('none', '#fff', 9)}<circle cx="76" cy="25" r="5.2" fill="${T.a400}"/></g>`;
    defs += linGrad(`${idp}mk`, 8, 4, 92, 96, [[0, T.i500], [0.52, T.i600], [1, T.i800]]);
  }
  const dy = mark ? 0 : 0;
  return `<text x="${tx}" y="${baseline + dy}" font-family="'Segoe UI', 'Helvetica Neue', Arial, 'DejaVu Sans', sans-serif" font-size="${fs}" font-weight="${weight}" letter-spacing="${(-fs * 0.025).toFixed(2)}" fill="${f}">${esc(text)}</text>`;
}
