export const T = {
  // 0.1.0 primary system: Apple-blue → violet → magenta glyph gradient
  b600: '#0059C7', b500: '#007AFF', b400: '#0A84FF', b300: '#5AC8FA', b100: '#E5F1FF',
  p600: '#5E5CE6', p500: '#6E5CE6', p400: '#7D7AFF', p300: '#A5A0FF', p100: '#ECEBFF',
  m500: '#BF5AF2', m400: '#DA8FFF', m300: '#EDC2FF', m100: '#F8E8FF',
  // legacy indigo aliases kept for mascot variant tables
  i600: '#5E5CE6', i500: '#6E5CE6', i700: '#5856D6', i800: '#3634A3', i900: '#2A2878',
  i400: '#7D7AFF', i300: '#A5A0FF', i200: '#D6D5FF', i100: '#ECEBFF', i50: '#F5F4FF',
  a500: '#0A84FF', a400: '#5AC8FA', a600: '#007AFF', a100: '#E5F1FF',
  v600: '#6E5CE6', v500: '#7D7AFF', v400: '#A5A0FF', v100: '#ECEBFF',
  r500: '#FF6482', r600: '#FF375F', r400: '#FF8A9E', r100: '#FFE5EA',
  amber: '#FFD60A', amberD: '#FF9F0A', ink: '#141418', slate: '#6E6E73',
  midnight: '#000000', deep: '#141418', white: '#FFFFFF', mist: '#F5F5F7',
};

export const VARIANTS = {
  indigo: { body: ['#7D7AFF', '#6E5CE6', '#3634A3'], limb: '#3634A3', limb2: '#6E5CE6', belly: '#ECEBFF', antenna: '#5AC8FA', cheek: '#5AC8FA', bg1: '#ECEBFF', bg2: '#D6D5FF' },
  aqua: { body: ['#5AC8FA', '#0A84FF', '#0059C7'], limb: '#0047AB', limb2: '#007AFF', belly: '#E5F1FF', antenna: '#7D7AFF', cheek: '#7D7AFF', bg1: '#E5F1FF', bg2: '#CCE7FF' },
  rose: { body: ['#FF8A9E', '#FF6482', '#FF2D55'], limb: '#C70039', limb2: '#FF375F', belly: '#FFE5EA', antenna: '#FFD60A', cheek: '#FFD60A', bg1: '#FFE5EA', bg2: '#FFD9E0' },
  silver: { body: ['#ECEBFF', '#D6D5FF', '#A5A0FF'], limb: '#6E5CE6', limb2: '#7D7AFF', belly: '#F5F5F7', antenna: '#5AC8FA', cheek: '#A5A0FF', bg1: '#F5F5F7', bg2: '#F5F4FF' },
  violet: { body: ['#A5A0FF', '#7D7AFF', '#5E5CE6'], limb: '#3634A3', limb2: '#5E5CE6', belly: '#F5F4FF', antenna: '#5AC8FA', cheek: '#5AC8FA', bg1: '#F5F4FF', bg2: '#ECEBFF' },
  sky: { body: ['#5AC8FA', '#0A84FF', '#0059C7'], limb: '#003DA5', limb2: '#007AFF', belly: '#E5F1FF', antenna: '#FFD60A', cheek: '#FFD60A', bg1: '#E5F1FF', bg2: '#CCE7FF' },
  fuchsia: { body: ['#EDC2FF', '#DA8FFF', '#BF5AF2'], limb: '#8944AB', limb2: '#BF5AF2', belly: '#F8E8FF', antenna: '#5AC8FA', cheek: '#5AC8FA', bg1: '#F8E8FF', bg2: '#F0DFFF' },
  amber: { body: ['#FFD60A', '#FF9F0A', '#C2410C'], limb: '#9A3412', limb2: '#FF9F0A', belly: '#FFF8E1', antenna: '#FF6482', cheek: '#FF6482', bg1: '#FFF8E1', bg2: '#FFECB3' },
  coral: { body: ['#FFB38A', '#FF9500', '#FF375F'], limb: '#C70039', limb2: '#FF9500', belly: '#FFF1E5', antenna: '#5AC8FA', cheek: '#5AC8FA', bg1: '#FFF1E5', bg2: '#FFE0C2' },
  plum: { body: ['#EDC2FF', '#BF5AF2', '#7C1D9C'], limb: '#5B21B6', limb2: '#9333EA', belly: '#F8E8FF', antenna: '#5AC8FA', cheek: '#5AC8FA', bg1: '#F8E8FF', bg2: '#EAD4FF' },
  slate: { body: ['#94A3B8', '#64748B', '#334155'], limb: '#1E293B', limb2: '#475569', belly: '#F1F5F9', antenna: '#5AC8FA', cheek: '#38BDF8', bg1: '#F1F5F9', bg2: '#E2E8F0' },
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

// 0.1.0 </> glyph: left chevron / slash / right chevron, 100-unit design space
export function markShape(fill = 'none', stroke = '#fff', sw = 8.2) {
  return `<g fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">` +
    `<polyline points="37.1,33.2 20.5,50 37.1,66.8"/>` +
    `<line x1="55.7" y1="27.3" x2="44.3" y2="72.7"/>` +
    `<polyline points="62.9,33.2 79.5,50 62.9,66.8"/>` +
    `</g>`;
}

export function markTile({ w = 100, h = w, rx = 22, style = 'gradient', pad = 0, idp = 'mt' }) {
  const iw = 100 - pad * 2;
  const tile = (fill, stroke = '') => `<rect x="${pad}" y="${pad}" width="${iw}" height="${iw}" rx="${rx}" fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width="1.5"` : ''}/>`;
  let body;
  if (style === 'gradient') {
    // 0.1.0 primary: dark squircle + blue→violet→magenta glyph
    body = `${tile(`url(#${idp}bg)`)}${tile(`url(#${idp}sh)`)}${markShape('none', `url(#${idp}m)`, 8.2)}`;
  } else if (style === 'dark') {
    body = `${tile(T.deep)}${tile(`url(#${idp}sh)`)}${markShape('none', `url(#${idp}m)`, 8.2)}`;
  } else if (style === 'light') {
    body = `${tile('#FFFFFF', 'rgba(0,0,0,.06)')}${markShape('none', `url(#${idp}m)`, 8.2)}`;
  } else if (style === 'white') {
    body = `${tile('#FFFFFF', 'rgba(0,0,0,.08)')}${markShape('none', `url(#${idp}m)`, 8.2)}`;
  } else if (style === 'mono') {
    body = markShape('none', T.b500, 8.2);
  } else if (style === 'mask') {
    body = markShape('none', '#000', 8.2);
  } else if (style === 'whiteMono') {
    body = markShape('none', '#fff', 8.2);
  } else {
    throw new Error('markTile style ' + style);
  }
  const defs = `<defs>` +
    radGrad(`${idp}bg`, 50, 42, 70, [[0, '#141418'], [1, '#000000']]) +
    linGrad(`${idp}sh`, 0, 0, 0, 50, [[0, '#FFFFFF', 0.08], [0.5, '#FFFFFF', 0]]) +
    linGrad(`${idp}m`, 20, 20, 82, 82, [[0, T.b400], [0.55, T.p500], [1, T.m500]]) +
    linGrad(`${idp}g`, 8, 4, 92, 96, [[0, T.b400], [0.55, T.p500], [1, T.m500]]) +
    `</defs>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 100 100" fill="none">${defs}${body}</svg>`;
}

export function wordmark({ w, h, size, weight = 700, fill = null, idp = 'wg', x = null, y = null, text = 'minitok', mark = false }) {
  const fs = size;
  const baseline = y != null ? y : h * 0.74;
  const tx = x != null ? x : (mark ? fs * 1.18 : 0);
  const gid = `${idp}wm`;
  const useGrad = !fill;
  const f = useGrad ? `url(#${gid})` : fill;
  const defs = useGrad ? `<defs>${linGrad(gid, 0, 0, w, h, [[0, T.b400], [0.55, T.p500], [1, T.m500]])}</defs>` : '';
  let mk = '';
  if (mark) {
    const s = fs * 0.92;
    mk = `<g transform="translate(0 ${(h - s) / 2}) scale(${s / 100})"><rect x="0" y="0" width="100" height="100" rx="26" fill="url(#${idp}mk)"/>${markShape('none', '#fff', 8.2)}</g>`;
    defs += linGrad(`${idp}mk`, 8, 4, 92, 96, [[0, T.b400], [0.52, T.p500], [1, T.m500]]);
  }
  const dy = mark ? 0 : 0;
  return `<text x="${tx}" y="${baseline + dy}" font-family="'Segoe UI', 'Helvetica Neue', Arial, 'DejaVu Sans', sans-serif" font-size="${fs}" font-weight="${weight}" letter-spacing="${(-fs * 0.025).toFixed(2)}" fill="${f}">${esc(text)}</text>`;
}
