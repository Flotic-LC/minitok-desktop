import { T, VARIANTS, VARIANT_NAMES, hashSeed, rng, linGrad, radGrad, star4, esc as esce } from './core.mjs';
import { toki, placeToki, tokiSvg } from './toki.mjs';

const SVG = (w, h, vb, defs, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${vb}" fill="none">${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>`;

export function stickerSvg(w, h, name, opts = {}) {
  const seed = hashSeed(name);
  const rand = rng(seed);
  const vname = VARIANT_NAMES[seed % VARIANT_NAMES.length];
  const v = VARIANTS[vname];
  const idp = 'st' + (seed % 9973) + 'x';
  const rx = opts.rx != null ? opts.rx : Math.min(w, h) * 0.16;
  const defs =
    linGrad(idp + 'g', 0, 0, w, h, [[0, v.body[0]], [0.55, v.body[1]], [1, v.body[2]]]) +
    radGrad(idp + 'r', w * 0.5, h * 0.5, w * 0.45, [[0, '#fff', 0.35], [1, '#fff', 0]]) +
    `<clipPath id="${idp}c"><rect x="0" y="0" width="${w}" height="${h}" rx="${rx}"/></clipPath>`;
  let b = `<g clip-path="url(#${idp}c)"><rect x="0" y="0" width="${w}" height="${h}" rx="${rx}" fill="url(#${idp}g)"/>`;
  b += `<circle cx="${w * 0.5}" cy="${h * 0.5}" r="${w * 0.55}" fill="url(#${idp}r)"/>`;
  for (let i = 0; i < 6; i++) {
    b += `<circle cx="${(rand() * w).toFixed(1)}" cy="${(rand() * h).toFixed(1)}" r="${(w * (0.01 + rand() * 0.025)).toFixed(1)}" fill="#fff" opacity="${(0.08 + rand() * 0.1).toFixed(2)}"/>`;
  }
  const r = Math.min(w, h);
  // center white disc with M mark
  const cx = w / 2, cy = h * 0.45, discR = r * 0.26;
  b += `<circle cx="${cx}" cy="${cy}" r="${discR}" fill="#fff" opacity=".95"/>`;
  const ms = discR * 2 / 100;
  b += `<g transform="translate(${cx - discR * 0.86} ${cy - discR * 0.86}) scale(${ms})">${markM(v.body[2])}</g>`;
  // Toki peeking from bottom
  const ts = r / 190;
  b += `<g clip-path="url(#${idp}c)">${placeToki(w, h, ts, { x: 0, y: 0, variant: vname, idp: idp + 't', dy: h * 0.27, arms: 'up', antennaPulse: 0.15 })}</g>`;
  // sparkles
  for (let i = 0; i < 5; i++) {
    const sx = (0.12 + rand() * 0.76) * w, sy = (0.1 + rand() * 0.55) * h;
    if (Math.hypot(sx - cx, sy - cy) < discR * 1.1) continue;
    b += star4(sx, sy, r * (0.02 + rand() * 0.025), '#fff', 0.85);
  }
  // top-left star badge
  const bx = w * 0.17, by = h * 0.17, br = r * 0.085;
  b += `<circle cx="${bx}" cy="${by}" r="${br}" fill="#fff"/>` + star4(bx, by, br * 0.62, v.body[2]);
  b += `</g>`;
  b += `<rect x="1.5" y="1.5" width="${w - 3}" height="${h - 3}" rx="${rx - 1}" stroke="#fff" stroke-opacity=".55" stroke-width="3"/>`;
  if (opts.label) {
    b += `<g transform="translate(${w / 2} ${h * 0.985})"><rect x="${-w * 0.3}" y="${-r * 0.06}" width="${w * 0.6}" height="${r * 0.12}" rx="${r * 0.06}" fill="#17172B" opacity=".78"/>` +
      `<text x="0" y="${r * 0.022}" text-anchor="middle" font-family="'Segoe UI', Arial, sans-serif" font-size="${r * 0.058}" font-weight="700" fill="#fff" letter-spacing="1.2">${esce(opts.label)}</text></g>`;
  }
  return SVG(w, h, `0 0 ${w} ${h}`, defs, b);
}

function markM(color) {
  return `<path d="M27 68V37c0-2.6 3.1-4 5-2.1L50 53l18-18.1c1.9-1.9 5-.5 5 2.1v31" fill="none" stroke="${color}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/><circle cx="76" cy="25" r="5.2" fill="${T.a500}"/>`;
}

export function illustrationSvg(w, h, name) {
  const seed = hashSeed(name);
  const rand = rng(seed);
  const vname = VARIANT_NAMES[(seed >>> 3) % VARIANT_NAMES.length];
  const v = VARIANTS[vname];
  const idp = 'il' + (seed % 7919);
  const defs = linGrad(idp + 'bg', 0, 0, w, h, [[0, v.bg1], [0.55, v.bg2], [1, v.body[0]]]) +
    radGrad(idp + 'gl', w * 0.5, h * 0.44, w * 0.42, [[0, '#fff', 0.85], [1, '#fff', 0]]) +
    linGrad(idp + 'sh', 0, 0, w, h, [[0, v.body[0]], [1, v.body[2]]]);
  let b = `<rect x="0" y="0" width="${w}" height="${h}" rx="${w * 0.09}" fill="url(#${idp}bg)"/>`;
  b += `<circle cx="${w / 2}" cy="${h * 0.46}" r="${w * 0.36}" fill="url(#${idp}gl)"/>`;
  // abstract rings / shapes behind
  b += `<circle cx="${w * 0.5}" cy="${h * 0.46}" r="${w * 0.3}" stroke="url(#${idp}sh)" stroke-opacity=".35" stroke-width="${w * 0.014}" fill="none"/>`;
  b += `<circle cx="${w * 0.5}" cy="${h * 0.46}" r="${w * 0.37}" stroke="url(#${idp}sh)" stroke-opacity=".18" stroke-width="${w * 0.01}" fill="none" stroke-dasharray="${w * 0.02} ${w * 0.035}"/>`;
  for (let i = 0; i < 4; i++) {
    b += star4(w * (0.12 + rand() * 0.76), h * (0.1 + rand() * 0.3), w * (0.018 + rand() * 0.02), i % 2 ? v.body[1] : T.a400, 0.75);
  }
  const poses = [
    { arms: 'wave', prop: 'flag' }, { arms: 'up', prop: null }, { arms: 'down', prop: 'magnifier' },
    { arms: 'down', prop: 'notebook' }, { arms: 'wave', prop: null }, { arms: 'type', prop: null },
  ];
  const pose = poses[seed % poses.length];
  const scale = w / 200;
  b += toki({ ...pose, variant: vname, idp: idp + 't', scale, x: w / 2 - 70 * scale, y: h * 0.47 - 70 * scale + h * 0.08, shadow: true, antennaPulse: 0.15 });
  b += `<rect x="${w * 0.07}" y="${h * 0.86}" width="${w * 0.14}" height="${h * 0.045}" rx="${h * 0.0225}" fill="${v.body[2]}" opacity=".8"/>`;
  b += `<rect x="${w * 0.23}" y="${h * 0.86}" width="${w * 0.09}" height="${h * 0.045}" rx="${h * 0.0225}" fill="${v.body[1]}" opacity=".5"/>`;
  return SVG(w, h, `0 0 ${w} ${h}`, defs, b);
}

export function posterSvg(w, h) {
  const idp = 'po';
  const defs =
    linGrad(idp + 'bg', 0, 0, w, h, [[0, '#1E1B4B'], [0.45, '#3730A3'], [0.8, '#5B5BD6'], [1, '#22B8CF']]) +
    radGrad(idp + 'b1', w * 0.78, h * 0.16, w * 0.62, [[0, '#A5B4FC', 0.55], [1, '#A5B4FC', 0]]) +
    radGrad(idp + 'b2', w * 0.1, h * 0.82, w * 0.7, [[0, '#22D3EE', 0.45], [1, '#22D3EE', 0]]) +
    radGrad(idp + 'b3', w * 0.2, h * 0.25, w * 0.45, [[0, '#C084FC', 0.35], [1, '#C084FC', 0]]) +
    linGrad(idp + 'm', 0, 0, 100, 100, [[0, '#FFFFFF'], [1, '#E0E7FF']]);
  let b = `<rect width="${w}" height="${h}" fill="url(#${idp}bg)"/>`;
  b += `<rect width="${w}" height="${h}" fill="url(#${idp}b1)"/><rect width="${w}" height="${h}" fill="url(#${idp}b2)"/><rect width="${w}" height="${h}" fill="url(#${idp}b3)"/>`;
  // dot grid
  for (let yy = 0; yy < 9; yy++) for (let xx = 0; xx < 7; xx++) {
    b += `<circle cx="${w * 0.08 + xx * w * 0.14}" cy="${h * 0.06 + yy * h * 0.055}" r="1.8" fill="#fff" opacity=".14"/>`;
  }
  // big translucent rings
  b += `<circle cx="${w * 0.86}" cy="${h * 0.32}" r="${w * 0.34}" stroke="#fff" stroke-opacity=".14" stroke-width="2" fill="none"/>`;
  b += `<circle cx="${w * 0.1}" cy="${h * 0.64}" r="${w * 0.26}" stroke="#fff" stroke-opacity=".12" stroke-width="2" fill="none" stroke-dasharray="4 9"/>`;
  // mark tile
  const ts = w * 0.34, tx = (w - ts) / 2, ty = h * 0.17;
  b += `<rect x="${tx}" y="${ty}" width="${ts}" height="${ts}" rx="${ts * 0.26}" fill="#fff" fill-opacity=".12" stroke="#fff" stroke-opacity=".35" stroke-width="2"/>`;
  b += `<g transform="translate(${tx + ts * 0.16} ${ty + ts * 0.16}) scale(${ts * 0.68 / 100})">${markM('#fff')}</g>`;
  // wordmark
  b += `<text x="${w / 2}" y="${h * 0.7}" text-anchor="middle" font-family="'Segoe UI', 'Helvetica Neue', Arial, sans-serif" font-size="${w * 0.17}" font-weight="700" letter-spacing="${-w * 0.006}" fill="#fff">minitok</text>`;
  b += `<text x="${w / 2}" y="${h * 0.755}" text-anchor="middle" font-family="'Segoe UI', Arial, sans-serif" font-size="${w * 0.036}" font-weight="600" letter-spacing="${w * 0.012}" fill="#C7D2FE">YOUR AI WORKSPACE</text>`;
  // Toki
  const sc = w / 210;
  b += toki({ variant: 'indigo', idp: idp + 't', scale: sc, x: w / 2 - 70 * sc, y: h * 0.79 - 70 * sc, arms: 'wave', wave: 8, shadow: false, antennaPulse: 0.2 });
  // sparkles
  b += star4(w * 0.22, h * 0.2, w * 0.035, '#fff', 0.9) + star4(w * 0.8, h * 0.6, w * 0.026, '#67E8F9', 0.9) + star4(w * 0.16, h * 0.5, w * 0.018, '#FDE68A', 0.9);
  return SVG(w, h, `0 0 ${w} ${h}`, defs, b);
}

export function bannerSvg(w, h, name) {
  const seed = hashSeed(name);
  const vname = VARIANT_NAMES[(seed >>> 2) % VARIANT_NAMES.length];
  const v = VARIANTS[vname];
  const idp = 'bn' + (seed % 6151);
  const defs = linGrad(idp + 'g', 0, 0, w, h, [[0, v.bg1], [0.5, v.body[0]], [1, v.body[2]]]) +
    radGrad(idp + 'r', w * 0.85, h * 0.2, w * 0.4, [[0, '#fff', 0.35], [1, '#fff', 0]]);
  let b = `<rect width="${w}" height="${h}" rx="${h * 0.08}" fill="url(#${idp}g)"/>`;
  b += `<rect width="${w}" height="${h}" rx="${h * 0.08}" fill="url(#${idp}r)"/>`;
  b += `<circle cx="${w * 0.82}" cy="${h * 0.5}" r="${h * 0.36}" fill="#fff" opacity=".16"/>`;
  b += `<circle cx="${w * 0.82}" cy="${h * 0.5}" r="${h * 0.26}" fill="#fff" opacity=".28"/>`;
  const ms = h * 0.3 / 100;
  b += `<g transform="translate(${w * 0.82 - h * 0.15} ${h * 0.5 - h * 0.15}) scale(${ms})">${markM('#fff')}</g>`;
  b += `<text x="${w * 0.07}" y="${h * 0.52}" font-family="'Segoe UI', Arial, sans-serif" font-size="${h * 0.22}" font-weight="700" fill="#fff" letter-spacing="${-h * 0.006}">minitok</text>`;
  b += `<text x="${w * 0.07}" y="${h * 0.74}" font-family="'Segoe UI', Arial, sans-serif" font-size="${h * 0.085}" font-weight="600" fill="#fff" opacity=".85">${esce(name.split('-').slice(-2).join(' '))}</text>`;
  b += `<rect x="${w * 0.07}" y="${h * 0.2}" width="${h * 0.22}" height="${h * 0.045}" rx="${h * 0.022}" fill="#fff" opacity=".55"/>`;
  for (let i = 0; i < 4; i++) b += star4(w * (0.55 + i * 0.06), h * (0.16 + (i % 2) * 0.68), h * 0.035, '#fff', 0.8);
  return SVG(w, h, `0 0 ${w} ${h}`, defs, b);
}

export function smallTileSvg(size, name) {
  const seed = hashSeed(name);
  const vname = VARIANT_NAMES[seed % VARIANT_NAMES.length];
  const v = VARIANTS[vname];
  const idp = 'tl' + (seed % 5003);
  const defs = linGrad(idp + 'g', 0, 0, size, size, [[0, v.body[0]], [1, v.body[2]]]);
  const body = `<rect width="${size}" height="${size}" rx="${size * 0.24}" fill="url(#${idp}g)"/><g transform="translate(${size * 0.18} ${size * 0.18}) scale(${size * 0.64 / 100})">${markM('#fff')}</g>`;
  return SVG(size, size, `0 0 ${size} ${size}`, defs, body);
}

export function wallpaperSvg(w, h, name) {
  const seed = hashSeed(name);
  const rand = rng(seed);
  const idp = 'wp' + (seed % 4999);
  const defs = linGrad(idp + 'bg', 0, 0, w, h, [[0, '#12102B'], [0.5, '#1E1B4B'], [1, '#312E81']]) +
    radGrad(idp + 'a', w * 0.75, h * 0.2, w * 0.5, [[0, '#5B5BD6', 0.7], [1, '#5B5BD6', 0]]) +
    radGrad(idp + 'b', w * 0.15, h * 0.85, w * 0.55, [[0, '#22D3EE', 0.4], [1, '#22D3EE', 0]]) +
    radGrad(idp + 'c', w * 0.45, h * 0.55, w * 0.4, [[0, '#C084FC', 0.32], [1, '#C084FC', 0]]);
  let b = `<rect width="${w}" height="${h}" fill="url(#${idp}bg)"/><rect width="${w}" height="${h}" fill="url(#${idp}a)"/><rect width="${w}" height="${h}" fill="url(#${idp}b)"/><rect width="${w}" height="${h}" fill="url(#${idp}c)"/>`;
  for (let i = 0; i < 5; i++) {
    const y0 = h * rand(), amp = h * (0.04 + rand() * 0.08);
    b += `<path d="M0 ${y0.toFixed(0)}C${w * 0.25} ${(y0 - amp).toFixed(0)} ${w * 0.4} ${(y0 + amp).toFixed(0)} ${w * 0.62} ${y0.toFixed(0)}S${w * 0.9} ${(y0 - amp * 0.6).toFixed(0)} ${w} ${y0.toFixed(0)}" stroke="#fff" stroke-opacity=".07" stroke-width="${(h * 0.004 + i).toFixed(1)}" fill="none"/>`;
  }
  for (let i = 0; i < 14; i++) b += star4(w * rand(), h * rand(), h * (0.008 + rand() * 0.014), i % 3 === 0 ? '#67E8F9' : '#fff', 0.35 + rand() * 0.4);
  for (let i = 0; i < 5; i++) {
    const s = h * (0.1 + rand() * 0.12), x = w * (0.08 + rand() * 0.8), y = h * (0.08 + rand() * 0.7);
    b += `<rect x="${x.toFixed(0)}" y="${y.toFixed(0)}" width="${s.toFixed(0)}" height="${s.toFixed(0)}" rx="${(s * 0.26).toFixed(0)}" fill="#fff" fill-opacity=".07" stroke="#fff" stroke-opacity=".14" stroke-width="2"/>`;
    b += `<path d="M${(x + s * 0.27).toFixed(0)} ${(y + s * 0.68).toFixed(0)}V${(y + s * 0.37).toFixed(0)}c0-${(s * 0.026).toFixed(1)} ${(s * 0.031).toFixed(1)}-${(s * 0.04).toFixed(1)} ${(s * 0.05).toFixed(1)}-${(s * 0.021).toFixed(1)}L${(x + s * 0.5).toFixed(0)} ${(y + s * 0.53).toFixed(0)}l${(s * 0.18).toFixed(0)}-${(s * 0.181).toFixed(0)}c${(s * 0.019).toFixed(1)}-${(s * 0.019).toFixed(1)} ${(s * 0.05).toFixed(1)}-${(s * 0.005).toFixed(1)} ${(s * 0.05).toFixed(1)} ${(s * 0.021).toFixed(1)}V${(y + s * 0.68).toFixed(0)}" stroke="#fff" stroke-opacity=".35" stroke-width="${(s * 0.09).toFixed(1)}" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`;
  }
  return SVG(w, h, `0 0 ${w} ${h}`, defs, b);
}
