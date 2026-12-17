import { T, VARIANTS, VARIANT_NAMES, hashSeed, rng, linGrad, radGrad, star4, esc } from './core.mjs';
import { toki, placeToki, tokiProp } from './toki.mjs';

const SVG = (w, h, vb, defs, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${vb}" fill="none">${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>`;

function mPath(color, sw = 9) {
  return `<path d="M27 68V37c0-2.6 3.1-4 5-2.1L50 53l18-18.1c1.9-1.9 5-.5 5 2.1v31" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/><circle cx="76" cy="25" r="5.2" fill="${T.a400}"/>`;
}

export function figureSvg(w, h, name) {
  const seed = hashSeed(name);
  const rand = rng(seed);
  const team = name.includes('team');
  const idp = 'fg' + (seed % 4093);
  const defs = linGrad(idp + 'bg', 0, 0, w, h, [[0, '#EEF0FF'], [0.5, '#E0E7FF'], [1, '#C7D2FE']]) +
    radGrad(idp + 'gl', w * 0.5, h * 0.42, w * 0.55, [[0, '#fff', 0.9], [1, '#fff', 0]]);
  let b = `<rect width="${w}" height="${h}" rx="${Math.min(w, h) * 0.08}" fill="url(#${idp}bg)"/><rect width="${w}" height="${h}" rx="${Math.min(w, h) * 0.08}" fill="url(#${idp}gl)"/>`;
  if (!team) {
    const sc = w / 210;
    b += toki({ variant: 'indigo', arms: 'down', prop: 'notebook', idp: idp + 't', scale: sc, x: w / 2 - 70 * sc, y: h * 0.14 + w * 0.08, shadow: true, antennaPulse: 0.2 });
    const bx = w * 0.72, by = h * 0.26, br = w * 0.13;
    b += `<circle cx="${bx}" cy="${by}" r="${br}" fill="${T.a400}"/><path d="M${bx - br * 0.42} ${by}h${br * 0.84}M${bx} ${by - br * 0.42}v${br * 0.84}" stroke="#fff" stroke-width="${br * 0.26}" stroke-linecap="round"/>`;
    b += star4(w * 0.18, h * 0.2, w * 0.06, T.i500, 0.85) + star4(w * 0.84, h * 0.72, w * 0.045, T.a500, 0.8);
    b += `<circle cx="${w * 0.14}" cy="${h * 0.62}" r="${w * 0.035}" fill="${T.r500}" opacity=".7"/>`;
    return SVG(w, h, `0 0 ${w} ${h}`, defs, b);
  }
  // team: 5 agents connected
  const names = ['indigo', 'aqua', 'rose', 'violet', 'amber'];
  const pts = [[0.2, 0.36], [0.5, 0.22], [0.8, 0.36], [0.32, 0.7], [0.68, 0.7]];
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
    b += `<path d="M${pts[i][0] * w} ${pts[i][1] * h}L${pts[j][0] * w} ${pts[j][1] * h}" stroke="${T.i400}" stroke-opacity=".35" stroke-width="${w * 0.003}" stroke-dasharray="${w * 0.012} ${w * 0.01}"/>`;
  }
  pts.forEach(([px, py], i) => {
    const r = w * 0.09;
    const cx = px * w, cy = py * h;
    b += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${VARIANTS[names[i]].bg1}" stroke="${VARIANTS[names[i]].body[1]}" stroke-width="${w * 0.004}"/>`;
    const sc = r * 2 / 190;
    b += placeToki(cx + (70 * sc) - 70 * sc, cy, 1, {}).length ? '' : '';
    b += toki({ variant: names[i], idp: idp + 't' + i, scale: sc, x: cx - 70 * sc, y: cy - 70 * sc + r * 0.02, antennaPulse: 0.1, arms: i === 1 ? 'up' : 'down' });
  });
  for (let i = 0; i < 8; i++) b += star4(w * rand(), h * rand(), w * (0.008 + rand() * 0.01), i % 2 ? '#fff' : T.a400, 0.7);
  b += `<rect x="${w * 0.4}" y="${h * 0.9}" width="${w * 0.2}" height="${h * 0.04}" rx="${h * 0.02}" fill="#fff" opacity=".65"/>`;
  return SVG(w, h, `0 0 ${w} ${h}`, defs, b);
}

export function updateCardSvg(w, h) {
  const idp = 'uc';
  const defs = linGrad(idp + 'h', 0, 0, w, h * 0.5, [[0, '#4338CA'], [0.6, '#5B5BD6'], [1, '#22B8CF']]) +
    linGrad(idp + 's', 0, 0, w, 0, [[0, '#FFFFFF'], [1, '#EEF0FF']]);
  let b = `<rect width="${w}" height="${h}" rx="${w * 0.05}" fill="url(#${idp}s)"/>`;
  b += `<path d="M0 ${w * 0.05}Q0 0 ${w * 0.05} 0H${w - w * 0.05}Q${w} 0 ${w} ${w * 0.05}V${h * 0.34}H0Z" fill="url(#${idp}h)"/>`;
  const ts = w * 0.14;
  b += `<rect x="${w * 0.08}" y="${h * 0.06}" width="${ts}" height="${ts}" rx="${ts * 0.26}" fill="#fff" fill-opacity=".2" stroke="#fff" stroke-opacity=".4" stroke-width="2"/><g transform="translate(${w * 0.08 + ts * 0.16} ${h * 0.06 + ts * 0.16}) scale(${ts * 0.68 / 100})">${mPath('#fff')}</g>`;
  b += `<rect x="${w * 0.26}" y="${h * 0.08}" width="${w * 0.36}" height="${h * 0.018}" rx="${h * 0.009}" fill="#fff" opacity=".85"/><rect x="${w * 0.26}" y="${h * 0.115}" width="${w * 0.22}" height="${h * 0.012}" rx="${h * 0.006}" fill="#fff" opacity=".5"/>`;
  for (let i = 0; i < 4; i++) b += `<rect x="${w * 0.08}" y="${h * (0.41 + i * 0.07)}" width="${w * (0.62 - i * 0.07)}" height="${h * 0.024}" rx="${h * 0.012}" fill="${T.i100}"/>`;
  b += `<rect x="${w * 0.08}" y="${h * 0.76}" width="${w * 0.3}" height="${h * 0.07}" rx="${h * 0.035}" fill="${T.i600}"/>`;
  const sc = w * 0.0028;
  b += toki({ variant: 'indigo', arms: 'wave', wave: 6, idp: idp + 't', scale: w * 0.42 / 140, x: w * 0.58, y: h * 0.6, antennaPulse: 0.2, shadow: true });
  return SVG(w, h, `0 0 ${w} ${h}`, defs, b);
}

export function deviceSvg(kind, w, h) {
  const idp = 'dv';
  const defs = linGrad(idp + 'a', 0, 0, w, h, [[0, '#818CF8'], [1, '#4338CA']]) + linGrad(idp + 'b', 0, 0, w, h, [[0, '#EEF0FF'], [1, '#C7D2FE']]);
  const scr = (x, y, ww, hh, rx) => `<rect x="${x}" y="${y}" width="${ww}" height="${hh}" rx="${rx}" fill="url(#${idp}b)" stroke="${T.i600}" stroke-width="${Math.max(2, w * 0.012)}"/><g transform="translate(${x + ww / 2 - hh * 0.24} ${y + hh / 2 - hh * 0.24}) scale(${hh * 0.48 / 100})">${mPath(T.i600)}</g>`;
  let b = '';
  const sw = Math.max(3, w * 0.016);
  if (kind.includes('laptop')) {
    b += scr(w * 0.14, h * 0.16, w * 0.72, h * 0.52, w * 0.035);
    b += `<rect x="${w * 0.06}" y="${h * 0.7}" width="${w * 0.88}" height="${h * 0.1}" rx="${h * 0.04}" fill="url(#${idp}a)"/><rect x="${w * 0.42}" y="${h * 0.7}" width="${w * 0.16}" height="${h * 0.025}" rx="${h * 0.012}" fill="${T.i200}"/>`;
  } else if (kind.includes('desktop')) {
    b += scr(w * 0.12, h * 0.08, w * 0.76, h * 0.58, w * 0.03);
    b += `<rect x="${w * 0.44}" y="${h * 0.66}" width="${w * 0.12}" height="${h * 0.14}" fill="url(#${idp}a)"/><rect x="${w * 0.26}" y="${h * 0.8}" width="${w * 0.48}" height="${h * 0.07}" rx="${h * 0.03}" fill="url(#${idp}a)"/>`;
  } else if (kind.includes('server')) {
    for (let i = 0; i < 3; i++) {
      b += `<rect x="${w * 0.16}" y="${h * (0.12 + i * 0.27)}" width="${w * 0.68}" height="${h * 0.2}" rx="${w * 0.03}" fill="url(#${idp}a)"/><circle cx="${w * 0.26}" cy="${h * (0.22 + i * 0.27)}" r="${w * 0.022}" fill="${T.a400}"/><rect x="${w * 0.34}" y="${h * (0.2 + i * 0.27)}" width="${w * 0.36}" height="${h * 0.035}" rx="${h * 0.017}" fill="#fff" opacity=".35"/>`;
    }
  } else if (kind.includes('mini')) {
    b += `<rect x="${w * 0.16}" y="${h * 0.3}" width="${w * 0.68}" height="${h * 0.38}" rx="${w * 0.06}" fill="url(#${idp}a)"/><circle cx="${w * 0.5}" cy="${h * 0.49}" r="${h * 0.09}" fill="#fff" opacity=".18"/><g transform="translate(${w * 0.5 - h * 0.055} ${h * 0.49 - h * 0.055}) scale(${h * 0.11 / 100})">${mPath('#fff')}</g>`;
  } else if (kind.includes('macBook')) {
    b += scr(w * 0.14, h * 0.14, w * 0.72, h * 0.54, w * 0.035);
    b += `<rect x="${w * 0.06}" y="${h * 0.7}" width="${w * 0.88}" height="${h * 0.09}" rx="${h * 0.035}" fill="url(#${idp}a)"/>`;
  } else {
    b += `<rect x="${w * 0.2}" y="${h * 0.1}" width="${w * 0.6}" height="${h * 0.8}" rx="${w * 0.08}" fill="url(#${idp}a)"/>` + scr(w * 0.25, h * 0.17, w * 0.5, h * 0.62, w * 0.035);
  }
  if (kind.includes('unknown')) b = `<rect x="${w * 0.2}" y="${h * 0.15}" width="${w * 0.6}" height="${h * 0.7}" rx="${w * 0.09}" fill="url(#${idp}a)" opacity=".7"/><circle cx="${w * 0.5}" cy="${h * 0.45}" r="${w * 0.12}" fill="#fff" opacity=".3"/><rect x="${w * 0.5 - sw}" y="${h * 0.38}" width="${sw * 2}" height="${h * 0.14}" rx="${sw}" fill="#fff" opacity=".85"/><circle cx="${w * 0.5}" cy="${h * 0.64}" r="${sw}" fill="#fff" opacity=".85"/>`;
  return SVG(w, h, `0 0 ${w} ${h}`, defs, b);
}

export function uiCardSvg(kind, w, h) {
  const idp = 'ui' + hashSeed(kind).toString(36);
  const defs = linGrad(idp + 'g', 0, 0, w, h, [[0, T.i500], [1, T.i800]]);
  let b = '';
  if (kind === 'dotmatrix') {
    for (let yy = 0; yy < 5; yy++) for (let xx = 0; xx < 5; xx++) {
      const on = (xx + yy) % 3 === 0;
      b += `<rect x="${xx * w / 5 + w * 0.02}" y="${yy * h / 5 + h * 0.02}" width="${w * 0.16}" height="${h * 0.16}" rx="${w * 0.05}" fill="${on ? T.a400 : T.i600}" opacity="${on ? 0.95 : 0.25 + 0.1 * ((xx * 3 + yy) % 5)}"/>`;
    }
    return SVG(w, h, `0 0 ${w} ${h}`, defs, b);
  }
  if (kind === 'addButton' || kind === 'addButtonMint' || kind === 'addButtonParchment') {
    const c = kind.endsWith('Mint') ? 'aqua' : kind.endsWith('Parchment') ? 'coral' : 'indigo';
    const v = VARIANTS[c];
    const d = linGrad(idp + 'b', 0, 0, w, h, [[0, v.body[0]], [1, v.body[2]]]);
    b += `<rect x="${w * 0.08}" y="${h * 0.08}" width="${w * 0.84}" height="${h * 0.84}" rx="${w * 0.26}" fill="url(#${idp}b)"/><path d="M${w * 0.5} ${h * 0.32}v${h * 0.36}M${w * 0.32} ${h * 0.5}h${w * 0.36}" stroke="#fff" stroke-width="${w * 0.11}" stroke-linecap="round"/>`;
    return SVG(w, h, `0 0 ${w} ${h}`, d, b);
  }
  if (kind === 'noteOnboarding') {
    b += `<rect width="${w}" height="${h}" rx="${w * 0.05}" fill="${T.i50}"/>`;
    b += `<rect x="${w * 0.1}" y="${h * 0.08}" width="${w * 0.8}" height="${h * 0.84}" rx="${w * 0.05}" fill="#fff" stroke="${T.i100}"/>`;
    b += `<rect x="${w * 0.18}" y="${h * 0.16}" width="${w * 0.4}" height="${h * 0.04}" rx="${h * 0.02}" fill="${T.i600}"/>`;
    for (let i = 0; i < 3; i++) b += `<rect x="${w * 0.18}" y="${h * (0.28 + i * 0.1)}" width="${w * (0.62 - i * 0.1)}" height="${h * 0.035}" rx="${h * 0.018}" fill="${T.i100}"/>`;
    b += toki({ variant: 'indigo', idp: idp + 't', scale: w * 0.34 / 140, x: w * 0.56, y: h * 0.56, arms: 'wave', wave: 6, antennaPulse: 0.15 });
    return SVG(w, h, `0 0 ${w} ${h}`, defs, b);
  }
  // empty note state
  b += `<rect width="${w}" height="${h}" rx="${w * 0.06}" fill="${T.i50}"/>`;
  const sc = w * 0.6 / 140;
  b += toki({ variant: 'violet', idp: idp + 't', scale: sc, x: w * 0.5 - 70 * sc, y: h * 0.28 - 70 * sc + h * 0.05, arms: 'down', prop: 'notebook', shadow: true, antennaPulse: 0.15 });
  b += `<rect x="${w * 0.26}" y="${h * 0.8}" width="${w * 0.48}" height="${h * 0.035}" rx="${h * 0.018}" fill="${T.i200}"/><rect x="${w * 0.34}" y="${h * 0.87}" width="${w * 0.32}" height="${h * 0.03}" rx="${h * 0.015}" fill="${T.i100}"/>`;
  return SVG(w, h, `0 0 ${w} ${h}`, defs, b);
}

export function watercolorSvg(w, h, kind) {
  const idp = 'wc' + kind.length;
  const defs = radGrad(idp + 'a', w * 0.35, h * 0.4, w * 0.5, [[0, kind === 'ground' ? '#A5B4FC' : '#818CF8', 0.85], [0.6, '#C4B5FD', 0.4], [1, '#C4B5FD', 0]]) +
    radGrad(idp + 'b', w * 0.68, h * 0.62, w * 0.42, [[0, '#22D3EE', 0.6], [1, '#22D3EE', 0]]) +
    radGrad(idp + 'c', w * 0.55, h * 0.25, w * 0.32, [[0, '#FB7185', 0.4], [1, '#FB7185', 0]]);
  return SVG(w, h, `0 0 ${w} ${h}`, defs, `<rect width="${w}" height="${h}" fill="url(#${idp}a)"/><rect width="${w}" height="${h}" fill="url(#${idp}b)"/><rect width="${w}" height="${h}" fill="url(#${idp}c)"/>`);
}
