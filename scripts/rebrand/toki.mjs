import { T, VARIANTS, linGrad, esc } from './core.mjs';

// Toki mascot, drawn in a 140x140 design space.
export function toki(opts = {}) {
  const o = {
    variant: 'indigo', arms: 'down', wave: 0, eyes: 'normal', lookX: 0, lookY: 0,
    mouth: 'smile', mouthOpen: 0, bob: 0, tilt: 0, scale: 1, x: 0, y: 0,
    idp: 'tk', antennaPulse: 0, shadow: false, prop: null,
  };
  Object.assign(o, opts);
  const v = VARIANTS[o.variant] || VARIANTS.indigo;
  const p = o.idp;
  const defs = `<defs>${linGrad(p + 'b', 40, 34, 100, 118, [[0, v.body[0]], [0.5, v.body[1]], [1, v.body[2]]])}</defs>`;

  let shadow = '';
  if (o.shadow) shadow = `<ellipse cx="70" cy="129" rx="38" ry="7" fill="#17172B" opacity=".12"/>`;

  let arms = '';
  if (o.arms === 'down') {
    arms += `<rect x="12" y="72" width="22" height="13" rx="6.5" fill="url(#${p}b)" transform="rotate(-22 23 78)"/>`;
    arms += `<rect x="106" y="72" width="22" height="13" rx="6.5" fill="url(#${p}b)" transform="rotate(22 117 78)"/>`;
  } else if (o.arms === 'wave') {
    arms += `<rect x="12" y="72" width="22" height="13" rx="6.5" fill="url(#${p}b)" transform="rotate(-22 23 78)"/>`;
    arms += `<rect x="116" y="42" width="13" height="32" rx="6.5" fill="url(#${p}b)" transform="rotate(${30 + o.wave} 118 74)"/>`;
  } else if (o.arms === 'up') {
    arms += `<rect x="16" y="38" width="13" height="32" rx="6.5" fill="url(#${p}b)" transform="rotate(-32 22 68)"/>`;
    arms += `<rect x="111" y="38" width="13" height="32" rx="6.5" fill="url(#${p}b)" transform="rotate(32 118 68)"/>`;
  } else if (o.arms === 'left') {
    arms += `<rect x="12" y="72" width="22" height="13" rx="6.5" fill="url(#${p}b)" transform="rotate(-22 23 78)"/>`;
  } else if (o.arms === 'type') {
    const dy = o.wave || 0;
    arms += `<rect x="16" y="${80 + dy}" width="21" height="12" rx="6" fill="url(#${p}b)" transform="rotate(14 26 86)"/>`;
    arms += `<rect x="103" y="${80 - dy}" width="21" height="12" rx="6" fill="url(#${p}b)" transform="rotate(-14 114 86)"/>`;
  }

  let eyes = '';
  if (o.eyes === 'blink') {
    eyes = `<path d="M51 70c3 3 8 3 11 0" stroke="#fff" stroke-width="4" stroke-linecap="round" fill="none"/>` +
      `<path d="M78 70c3 3 8 3 11 0" stroke="#fff" stroke-width="4" stroke-linecap="round" fill="none"/>`;
  } else if (o.eyes === 'closed') {
    eyes = `<path d="M51 68c4-4 8-4 11 0" stroke="#fff" stroke-width="4" stroke-linecap="round" fill="none"/>` +
      `<path d="M78 68c4-4 8-4 11 0" stroke="#fff" stroke-width="4" stroke-linecap="round" fill="none"/>`;
  } else if (o.eyes === 'cross') {
    eyes = `<path d="M52 62l10 10M62 62l-10 10" stroke="#fff" stroke-width="3.6" stroke-linecap="round"/>` +
      `<path d="M78 62l10 10M88 62l-10 10" stroke="#fff" stroke-width="3.6" stroke-linecap="round"/>`;
  } else if (o.eyes === 'happy') {
    eyes = `<path d="M51 72c2-5 9-5 11 0" stroke="#fff" stroke-width="4" stroke-linecap="round" fill="none"/>` +
      `<path d="M78 72c2-5 9-5 11 0" stroke="#fff" stroke-width="4" stroke-linecap="round" fill="none"/>`;
  } else {
    const rx = 7.5, ry = 10.5, exL = 56.5 + o.lookX, exR = 83.5 + o.lookX, ey = 68.5 + o.lookY;
    const pr = o.eyes === 'wide' ? 3.6 : 4.4;
    eyes = `<rect x="49" y="58" width="15" height="21" rx="7.5" fill="#fff"/>` +
      `<rect x="76" y="58" width="15" height="21" rx="7.5" fill="#fff"/>` +
      `<circle cx="${exL}" cy="${ey}" r="${pr}" fill="#17172B"/><circle cx="${exR}" cy="${ey}" r="${pr}" fill="#17172B"/>` +
      `<circle cx="${exL - 1.4}" cy="${ey - 1.6}" r="1.4" fill="#fff" opacity=".9"/><circle cx="${exR - 1.4}" cy="${ey - 1.6}" r="1.4" fill="#fff" opacity=".9"/>`;
  }

  let mouth = '';
  if (o.mouth === 'open') {
    mouth = `<ellipse cx="70" cy="92" rx="6.6" ry="${3.2 + o.mouthOpen * 4.2}" fill="#fff"/><ellipse cx="70" cy="${93.2 + o.mouthOpen * 1.4}" rx="3.4" ry="${1.2 + o.mouthOpen * 2.2}" fill="#17172B" opacity=".55"/>`;
  } else if (o.mouth === 'flat') {
    mouth = `<path d="M64 91h12" stroke="#fff" stroke-width="4.4" stroke-linecap="round"/>`;
  } else if (o.mouth === 'o') {
    mouth = `<circle cx="70" cy="91" r="4.6" fill="#fff"/>`;
  } else {
    mouth = `<path d="M62 89c4 5 12 5 16 0" stroke="#fff" stroke-width="4.4" fill="none" stroke-linecap="round"/>`;
  }

  const ap = 1 + o.antennaPulse;
  const inner =
    `<rect x="45" y="110" width="21" height="15" rx="7.5" fill="${v.limb}"/>` +
    `<rect x="74" y="110" width="21" height="15" rx="7.5" fill="${v.limb}"/>` +
    arms +
    `<rect x="26" y="34" width="88" height="82" rx="34" fill="url(#${p}b)"/>` +
    `<path d="M41 45c9-6 49-6 58 0" stroke="#fff" stroke-opacity=".26" stroke-width="4" stroke-linecap="round" fill="none"/>` +
    `<ellipse cx="40" cy="88" rx="7" ry="5" fill="${v.cheek}" opacity=".45"/><ellipse cx="100" cy="88" rx="7" ry="5" fill="${v.cheek}" opacity=".45"/>` +
    eyes + mouth +
    `<path d="M70 34V19" stroke="${v.body[1]}" stroke-width="6" stroke-linecap="round"/>` +
    `<circle cx="70" cy="14" r="${11 * ap}" fill="${v.antenna}" opacity=".18"/>` +
    `<circle cx="70" cy="14" r="${7 * Math.min(ap, 1.25)}" fill="${v.antenna}"/>` +
    `<circle cx="67.8" cy="11.8" r="1.8" fill="#fff" opacity=".55"/>`;

  const propSvg = o.prop ? tokiProp(o.prop, p, v) : '';
  return `<g transform="translate(${o.x} ${o.y}) scale(${o.scale})">${defs}${shadow}<g transform="translate(0 ${o.bob}) rotate(${o.tilt} 70 104)">${inner}${propSvg}</g></g>`;
}

export function placeToki(w, h, scale, opts = {}) {
  return toki({ ...opts, scale, x: w / 2 - 70 * scale + (opts.dx || 0), y: h / 2 - 70 * scale + (opts.dy || 0) });
}

export function tokiProp(prop, p, v) {
  if (prop === 'megaphone') {
    return `<g transform="rotate(-14 132 66)"><rect x="112" y="58" width="14" height="16" rx="5" fill="${v.limb2}"/><path d="M124 50l28-12v50l-28-12z" fill="${v.body[1]}"/><ellipse cx="152" cy="69" rx="6" ry="19" fill="${v.belly}"/><path d="M164 52c5 8 5 26 0 34M172 45c8 12 8 36 0 48" stroke="${v.antenna}" stroke-width="4" stroke-linecap="round" fill="none"/></g>`;
  }
  if (prop === 'book') {
    return `<g transform="translate(0 24)"><path d="M26 84l40-8v32l-40 8z" fill="${v.belly}" stroke="${v.limb2}" stroke-width="3" stroke-linejoin="round"/><path d="M110 84l-40-8v32l40 8z" fill="#fff" stroke="${v.limb2}" stroke-width="3" stroke-linejoin="round"/><path d="M70 76v32" stroke="${v.limb2}" stroke-width="3"/><path d="M36 92l22-4M36 100l22-4M80 88l22 4M80 96l22 4" stroke="${v.limb2}" stroke-width="2.4" stroke-linecap="round" opacity=".55"/></g>`;
  }
  if (prop === 'terminal') {
    return `<g transform="translate(0 14)"><rect x="20" y="82" width="100" height="28" rx="6" fill="${T.ink}"/><circle cx="29" cy="90" r="2.4" fill="${T.r400}"/><circle cx="36" cy="90" r="2.4" fill="${T.amber}"/><circle cx="43" cy="90" r="2.4" fill="${T.a400}"/><path d="M32 98l6 4-6 4M44 106h14" stroke="${T.a400}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/></g>`;
  }
  if (prop === 'brush') {
    return `<g transform="rotate(24 118 80)"><rect x="114" y="44" width="7" height="36" rx="3" fill="${v.limb2}"/><path d="M113 80h9l-2 14c-1 4-4 4-5 0z" fill="${v.antenna}"/></g>`;
  }
  if (prop === 'headset') {
    return `<path d="M30 66c0-30 80-30 80 0" stroke="${v.limb}" stroke-width="6" stroke-linecap="round" fill="none"/><rect x="20" y="62" width="14" height="24" rx="6" fill="${v.limb}"/><rect x="106" y="62" width="14" height="24" rx="6" fill="${v.limb}"/><path d="M112 86c0 12-12 16-24 16" stroke="${v.limb}" stroke-width="4" stroke-linecap="round" fill="none"/><rect x="80" y="97" width="12" height="8" rx="4" fill="${v.antenna}"/>`;
  }
  if (prop === 'phone') {
    return `<g transform="rotate(10 122 74)"><rect x="110" y="42" width="26" height="42" rx="6" fill="${T.ink}"/><rect x="113" y="46" width="20" height="31" rx="3" fill="${T.i500}"/><path d="M118 62l5 4 5-4" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" fill="none"/></g>`;
  }
  if (prop === 'magnifier') {
    return `<g transform="translate(0 -6)"><circle cx="126" cy="68" r="17" fill="#fff" fill-opacity=".25" stroke="${v.antenna}" stroke-width="5"/><path d="M139 81l12 12" stroke="${v.antenna}" stroke-width="6" stroke-linecap="round"/></g>`;
  }
  if (prop === 'flag') {
    return `<g transform="translate(0 0)"><path d="M128 20v56" stroke="${v.limb}" stroke-width="5" stroke-linecap="round"/><path d="M131 22l24 9-24 11z" fill="${v.antenna}"/></g>`;
  }
  if (prop === 'coin') {
    return `<g transform="translate(0 -4)"><circle cx="132" cy="74" r="17" fill="${T.amber}" stroke="#D97706" stroke-width="3"/><path d="M124 80V68l8 7 8-7v12" stroke="#fff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/></g>`;
  }
  if (prop === 'notebook') {
    return `<g transform="translate(0 16)"><rect x="18" y="80" width="104" height="34" rx="8" fill="#fff" stroke="${v.limb2}" stroke-width="3"/><path d="M30 90h60M30 98h44M30 106h52" stroke="${v.limb2}" stroke-width="2.8" stroke-linecap="round" opacity=".5"/><rect x="94" y="94" width="20" height="8" rx="4" fill="${v.antenna}"/></g>`;
  }
  return '';
}

export function tokiSvg(w, h, opts = {}) {
  const vb = opts.vb || `0 0 ${w} ${h}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${vb}" fill="none">${opts.defs || ''}${opts.content || ''}</svg>`;
}

export function tokiFaceSvg(w, h, variant = 'indigo', idp = 'f') {
  return tokiSvg(w, h, { content: placeToki(w, h, Math.min(w, h) / 168, { variant, idp }) });
}
