import { T, VARIANTS, VARIANT_NAMES, hashSeed, linGrad, radGrad, star4 } from './core.mjs';
import { toki, tokiProp } from './toki.mjs';

const SVG = (w, h, vb, defs, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${vb}" fill="none">${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>`;
const AVATAR_VARIANTS = ['indigo', 'aqua', 'rose', 'violet', 'sky', 'fuchsia', 'amber', 'coral', 'plum', 'slate'];

// 144x144 bot avatar cell content.
export function avatarCell(i, opts = {}) {
  const { frame = 0, frames = 1, mode = 'base', idp = 'av' + i } = opts;
  const vname = AVATAR_VARIANTS[i % AVATAR_VARIANTS.length];
  const v = VARIANTS[vname];
  const t = frames > 1 ? frame / frames : 0;
  const p = `${idp}x${mode}`;
  const defs = linGrad(p + 'h', 40, 26, 104, 92, [[0, v.body[0]], [0.55, v.body[1]], [1, v.body[2]]]) + linGrad(p + 'b', 34, 90, 110, 140, [[0, v.body[2]], [1, v.limb]]);
  let bob = 0, tilt = 0, eyeX = 0, eyeY = 0, blink = false, armL = 0, armR = 0;
  let leftEyeH = 12, rightEyeH = 12;
  if (mode === 'idle') { bob = Math.sin(t * Math.PI * 2) * 2; blink = frame === (frames >= 8 ? 6 : frames - 2) || frame === (frames >= 8 ? 7 : frames - 1); }
  if (mode === 'hover') {
    const up = Math.max(0, Math.sin(t * Math.PI)); // raise then lower
    armR = -up * 70; armL = -Math.max(0, Math.sin((t - 0.15) * Math.PI)) * 40;
    bob = -up * 3; tilt = Math.sin(t * Math.PI * 2) * 2; blink = frame === 48;
  }
  if (mode === 'working') {
    bob = Math.sin(t * Math.PI * 4) * 1.6; armL = Math.sin(t * Math.PI * 8) * 8; armR = -Math.sin(t * Math.PI * 8) * 8;
    eyeY = 2; blink = frame === 8;
  }
  if (mode === 'poster') { eyeX = 1; eyeY = 0.5; }
  if (blink) { leftEyeH = 2; rightEyeH = 2; }
  const eyeColor = '#9be6ff';
  const head =
    `<rect x="40" y="27" width="64" height="62" rx="24" fill="url(#${p}h)"/>` +
    `<path d="M50 38c7-5 37-5 44 0" stroke="#fff" stroke-opacity=".28" stroke-width="3.4" stroke-linecap="round" fill="none"/>` +
    `<rect x="46" y="42" width="52" height="30" rx="14" fill="#141428"/>` +
    `<rect x="54" y="${57 - leftEyeH / 2 + eyeY}" width="10" height="${leftEyeH}" rx="${Math.min(5, leftEyeH / 2)}" fill="${v.antenna}"/>` +
    `<rect x="80" y="${57 - rightEyeH / 2 + eyeY}" width="10" height="${rightEyeH}" rx="${Math.min(5, rightEyeH / 2)}" fill="${v.antenna}"/>` +
    (blink ? '' : `<circle cx="${59 + eyeX}" cy="${57 + eyeY}" r="2" fill="#fff" opacity=".8"/><circle cx="${85 + eyeX}" cy="${57 + eyeY}" r="2" fill="#fff" opacity=".8"/>`) +
    `<path d="M70 27V14" stroke="${v.body[1]}" stroke-width="5" stroke-linecap="round"/><circle cx="70" cy="10" r="5.4" fill="${v.antenna}"/><circle cx="70" cy="10" r="8.5" fill="${v.antenna}" opacity=".2"/>` +
    `<circle cx="38" cy="58" r="6" fill="${v.limb2}"/><circle cx="106" cy="58" r="6" fill="${v.limb2}"/>`;
  let extra = '';
  if (i % 3 === 0) extra = `<path d="M30 58c0-26 80-26 80 0" stroke="${v.limb}" stroke-width="4" stroke-linecap="round" fill="none"/>`;
  else if (i % 3 === 1) extra = `<path d="M56 28c4-10 10-14 14-8M84 28c-4-10-10-14-14-8" stroke="${v.limb2}" stroke-width="4" stroke-linecap="round" fill="none"/>`;
  else extra = `<path d="M38 46l-8-8M102 46l8-8" stroke="${v.limb2}" stroke-width="4" stroke-linecap="round"/>`;
  const bodyShape =
    `<rect x="36" y="90" width="72" height="50" rx="22" fill="url(#${p}b)"/>` +
    `<rect x="60" y="104" width="24" height="24" rx="7" fill="#fff" opacity=".92"/>` +
    `<path d="M65.5 121v-7c0-.6.8-1 1.2-.5l3.3 3.4 3.3-3.4c.4-.5 1.2-.1 1.2.5v7" stroke="${v.body[2]}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>` +
    `<rect x="${14}" y="${104}" width="24" height="12" rx="6" fill="${v.limb2}" transform="rotate(${18 + armL} 38 104)"/>` +
    `<rect x="${106}" y="${104}" width="24" height="12" rx="6" fill="${v.limb2}" transform="rotate(${-18 + armR} 106 104)"/>`;
  let workBars = '';
  if (mode === 'working') {
    for (let k = 0; k < 3; k++) {
      const hgt = 10 + 8 * Math.abs(Math.sin((t + k * 0.3) * Math.PI * 4));
      workBars += `<rect x="${44 + k * 20}" y="${137 - hgt}" width="12" height="${hgt}" rx="4" fill="${v.antenna}" opacity=".85"/>`;
    }
  }
  return `<g transform="translate(0 ${bob}) rotate(${tilt} 72 104)">${bodyShape}${head}${extra}</g>${workBars}`;
}

export function avatarSvg(i, mode, w, h, opts = {}) {
  const frames = opts.frames || 1, frame = opts.frame || 0;
  const s = Math.min(w, h) / 144;
  const content = `<g transform="translate(${(w - 144 * s) / 2} ${(h - 144 * s) / 2 + (h - 144 * s) * 0.02}) scale(${s})">${avatarCell(i, { frame, frames, mode, idp: 'av' + i + '_' + mode + '_' + frame })}</g>`;
  // defs inside cell are self-contained in <g>; SVG wrapper keeps empty defs
  return SVG(w, h, `0 0 ${w} ${h}`, '', content);
}

export function avatarAtlasSvg(i, w = 1152, h = 1008) {
  const cw = w / 8, ch = h / 7, s = cw / 144;
  let cells = '';
  for (let fr = 0; fr < 56; fr++) {
    const x = (fr % 8) * cw, y = Math.floor(fr / 8) * ch;
    const f = Math.min(fr, 52);
    cells += `<g transform="translate(${x} ${y}) scale(${s})">${avatarCell(i, { frame: f, frames: 53, mode: 'hover', idp: 'at' + i + '_' + f })}</g>`;
  }
  return SVG(w, h, `0 0 ${w} ${h}`, '', cells);
}

export function voiceFrameSvg(group, t, w = 208) {
  const g = String(group);
  const vname = g.includes('idle') ? 'indigo' : g.includes('listen') ? 'aqua' : g.includes('think') ? 'violet' : g.includes('speak') || g.includes('speking') ? 'rose' : 'sky';
  const v = VARIANTS[vname];
  const idp = 'vc' + hashSeed(g + t.toFixed(3)).toString(36).slice(0, 5);
  const defs = radGrad(idp + 'bg', w * 0.5, w * 0.5, w * 0.5, [[0, v.bg1], [0.75, v.bg2], [1, v.bg1]]);
  let b = `<circle cx="${w / 2}" cy="${w / 2}" r="${w * 0.48}" fill="url(#${idp}bg)"/><circle cx="${w / 2}" cy="${w / 2}" r="${w * 0.44}" stroke="${v.body[0]}" stroke-opacity=".35" stroke-width="3" fill="none"/>`;
  const sc = w / 178;
  const wave = Math.sin(t * Math.PI * 2);
  const opts = { variant: vname, idp, scale: sc, x: w / 2 - 70 * sc, y: w / 2 - 70 * sc + w * 0.02, antennaPulse: 0.1 + 0.12 * Math.abs(wave) };
  if (g.includes('listen')) {
    Object.assign(opts, { prop: 'headset', arms: 'down' });
    b += `<path d="M${w * 0.13} ${w * 0.42}c-${w * 0.05} ${w * 0.08} -${w * 0.05} ${w * 0.16} 0 ${w * 0.24}" stroke="${v.antenna}" stroke-width="5" stroke-linecap="round" opacity="${(0.4 + 0.5 * Math.abs(wave)).toFixed(2)}" fill="none"/>`;
    b += `<path d="M${w * 0.87} ${w * 0.42}c${w * 0.05} ${w * 0.08} ${w * 0.05} ${w * 0.16} 0 ${w * 0.24}" stroke="${v.antenna}" stroke-width="5" stroke-linecap="round" opacity="${(0.4 + 0.5 * Math.abs(Math.cos(t * Math.PI * 2))).toFixed(2)}" fill="none"/>`;
  } else if (g.includes('speak') || g.includes('speking')) {
    const open = Math.abs(Math.sin(t * Math.PI * 4));
    Object.assign(opts, { mouth: 'open', mouthOpen: 0.25 + 0.75 * open, arms: 'up' });
    for (let k = 0; k < 3; k++) {
      const hh = w * (0.05 + 0.06 * ((Math.sin(t * Math.PI * 2 + k) + 1) / 2));
      b += `<rect x="${w * (0.08 - k * 0.0)}" y="${w * 0.5 - hh / 2}" width="${w * 0.03}" height="${hh}" rx="${w * 0.015}" fill="${v.body[1]}" opacity=".7"/>`;
      b += `<rect x="${w * 0.89}" y="${w * 0.5 - (w * 0.11 - hh) / 2}" width="${w * 0.03}" height="${w * 0.11 - hh}" rx="${w * 0.015}" fill="${v.body[1]}" opacity=".7"/>`;
    }
  } else if (g.includes('think')) {
    Object.assign(opts, { eyes: 'normal', lookX: 2.5, lookY: -2.5, mouth: 'flat', arms: 'down' });
    for (let k = 0; k < 3; k++) {
      const op = 0.3 + 0.7 * Math.abs(Math.sin((t + k * 0.33) * Math.PI));
      b += `<circle cx="${w * (0.62 + k * 0.09)}" cy="${w * 0.16}" r="${w * 0.022}" fill="${v.body[2]}" opacity="${op.toFixed(2)}"/>`;
    }
  } else {
    Object.assign(opts, { eyes: 'normal', mouth: 'smile', arms: 'down' });
  }
  b += toki(opts);
  return SVG(w, w, `0 0 ${w} ${w}`, defs, b);
}

export function petFrameSvg(pose, frame, frames, variant, w = 256, h = 277) {
  const v = VARIANTS[variant] || VARIANTS.indigo;
  const idp = 'pt' + hashSeed(pose + frame).toString(36).slice(0, 6);
  const t = frames > 1 ? frame / frames : 0;
  const defs = radGrad(idp + 'bg', w * 0.5, h * 0.52, w * 0.46, [[0, v.bg1, 0.9], [1, v.bg1, 0]]) + linGrad(idp + 'gr', 0, h * 0.86, 0, h * 0.97, [[0, '#17172B', 0.16], [1, '#17172B', 0]]);
  let b = `<ellipse cx="${w * 0.5}" cy="${h * 0.885}" rx="${w * 0.3}" ry="${h * 0.045}" fill="url(#${idp}gr)"/>`;
  const sc = w / 150;
  const o = { variant, idp, scale: sc, x: w / 2 - 70 * sc, y: h * 0.5 - 70 * sc + h * 0.03, shadow: false };
  let extras = '';
  if (pose.startsWith('look')) {
    const m = /look-(\d+)-([\d.]+)/.exec(pose);
    let deg = 0;
    if (m) deg = parseFloat(m[1]) === 0 ? parseFloat(m[2]) : parseFloat(m[2]);
    else { const k = /look(\d+)/.exec(pose); if (k) deg = parseInt(k[1], 10) * 22.5; }
    const rad = deg * Math.PI / 180;
    o.eyes = 'normal'; o.lookX = Math.cos(rad) * 3.4; o.lookY = Math.sin(rad) * 3.4; o.tilt = Math.cos(rad) * 4;
    o.bob = Math.sin(t * Math.PI * 2) * 1.5;
  } else if (pose.startsWith('running')) {
    o.arms = 'down'; o.tilt = pose.includes('left') ? -7 : 7; o.bob = Math.sin(t * Math.PI * 2) * 4; o.lookX = pose.includes('left') ? -2.5 : 2.5;
    const dir = pose.includes('left') ? -1 : 1;
    for (let k = 0; k < 3; k++) extras += `<path d="M${w * (dir < 0 ? 0.8 : 0.2)} ${h * (0.5 + k * 0.07)}h${dir * w * (0.14 - k * 0.015)}" stroke="${v.body[1]}" stroke-width="6" stroke-linecap="round" opacity="${0.6 - k * 0.15}"/>`;
  } else if (pose.startsWith('jumping')) {
    const j = Math.abs(Math.sin(t * Math.PI));
    o.arms = 'up'; o.y -= h * 0.1 * j; o.bob = 0; o.shadow = false; o.eyes = 'happy';
    b += `<ellipse cx="${w * 0.5}" cy="${h * 0.885}" rx="${w * (0.3 - 0.08 * j)}" ry="${h * (0.045 - 0.012 * j)}" fill="#17172B" opacity=".1"/>`;
  } else if (pose.startsWith('waving')) {
    o.arms = 'wave'; o.wave = Math.sin(t * Math.PI * 4) * 18; o.bob = Math.sin(t * Math.PI * 2) * 1.5;
  } else if (pose.startsWith('waiting')) {
    o.tilt = Math.sin(t * Math.PI * 2) * 5; o.bob = Math.sin(t * Math.PI * 4) * 1.5; o.eyes = 'blink';
    for (let k = 0; k < 3; k++) { const op = 0.3 + 0.7 * Math.abs(Math.sin((t + k * 0.3) * Math.PI)); extras += `<circle cx="${w * (0.68 + k * 0.08)}" cy="${h * 0.3}" r="6" fill="${v.body[2]}" opacity="${op.toFixed(2)}"/>`; }
  } else if (pose.startsWith('review')) {
    o.arms = 'down'; o.prop = 'magnifier'; o.lookY = 1; o.bob = Math.sin(t * Math.PI * 2) * 1.2;
  } else if (pose.startsWith('failed')) {
    o.eyes = 'cross'; o.mouth = 'flat'; o.tilt = 8; o.bob = 3; o.arms = 'down';
    extras += `<path d="M${w * 0.68} ${h * 0.36}c8 14 6 22 0 26c-6-4-8-12 0-26z" fill="${T.a400}" opacity=".9"/>`;
  } else if (pose.startsWith('idle')) {
    const isEye = /eye/i.test(pose);
    o.eyes = isEye ? 'wide' : 'normal'; o.lookX = isEye ? Math.sin(t * Math.PI * 2) * 2.5 : 0;
    o.bob = Math.sin(t * Math.PI * 2) * 2; o.arms = 'down';
  } else {
    o.bob = Math.sin(t * Math.PI * 2) * 2; o.arms = 'down';
  }
  b += toki(o) + extras;
  return SVG(w, h, `0 0 ${w} ${h}`, defs, b);
}

export function discussionFrameSvg(frame, frames, walking, w = 240, h = 240) {
  const v = VARIANTS.indigo;
  const t = frames > 1 ? frame / frames : 0;
  const idp = 'ds' + frame;
  const defs = radGrad(idp + 'bg', w * 0.5, h * 0.5, w * 0.5, [[0, v.bg1], [0.7, v.bg2], [1, v.bg1]]);
  let b = `<circle cx="${w / 2}" cy="${h / 2}" r="${w * 0.48}" fill="url(#${idp}bg)"/>`;
  const sc = w / 175;
  if (walking) {
    b += toki({ variant: 'indigo', idp, scale: sc, x: w / 2 - 70 * sc, y: h / 2 - 70 * sc + Math.sin(t * Math.PI * 4) * 3, arms: 'down', tilt: Math.sin(t * Math.PI * 2) * 5, bob: 0, lookX: 2 });
    for (let k = 0; k < 3; k++) b += `<circle cx="${w * 0.12}" cy="${h * (0.5 + (k - 1) * 0.08)}" r="${4 + k}" fill="${v.body[1]}" opacity="${(0.15 + 0.35 * Math.abs(Math.sin((t + k * 0.25) * Math.PI * 2))).toFixed(2)}"/>`;
  } else {
    b += toki({ variant: 'indigo', idp, scale: sc, x: w / 2 - 70 * sc, y: h / 2 - 70 * sc + w * 0.04, arms: 'down', prop: 'notebook', bob: Math.sin(t * Math.PI * 2) * 1.5, antennaPulse: 0.12 });
    const bx = w * 0.55, by = h * 0.14;
    b += `<rect x="${bx}" y="${by}" width="${w * 0.34}" height="${h * 0.16}" rx="${h * 0.08}" fill="#fff" stroke="${v.body[1]}" stroke-opacity=".4" stroke-width="3"/><path d="M${bx + w * 0.06} ${by + h * 0.16}l${w * 0.03} ${h * 0.06} ${w * 0.05}-${h * 0.06}z" fill="#fff" stroke="${v.body[1]}" stroke-opacity=".4" stroke-width="3"/>`;
    for (let k = 0; k < 3; k++) b += `<circle cx="${bx + w * (0.09 + k * 0.085)}" cy="${by + h * 0.08}" r="${w * 0.022}" fill="${v.body[2]}" opacity="${(0.3 + 0.7 * Math.abs(Math.sin((t + k * 0.3) * Math.PI))).toFixed(2)}"/>`;
  }
  return SVG(w, h, `0 0 ${w} ${h}`, defs, b);
}

export function miniTokSvg(w, h, variant = 'indigo', opts = {}) {
  const idp = 'mn' + hashSeed(variant + w + h + (opts.prop || '')).toString(36).slice(0, 5);
  const v = VARIANTS[variant];
  const defs = radGrad(idp + 'bg', w * 0.5, h * 0.5, Math.max(w, h) * 0.55, [[0, v.bg1], [1, v.bg2]]);
  let b = '';
  if (opts.round) b += `<circle cx="${w / 2}" cy="${h / 2}" r="${Math.min(w, h) * 0.48}" fill="url(#${idp}bg)"/>`;
  else b += `<rect width="${w}" height="${h}" rx="${opts.rx != null ? opts.rx : Math.min(w, h) * 0.2}" fill="url(#${idp}bg)"/>`;
  const sc = Math.min(w, h) / 172;
  b += toki({ variant, idp, scale: sc, x: w / 2 - 70 * sc, y: h / 2 - 70 * sc + (opts.dy || 0), arms: opts.arms || 'down', prop: opts.prop || null, antennaPulse: 0.12, shadow: opts.shadow !== false });
  return SVG(w, h, `0 0 ${w} ${h}`, defs, b);
}
