import fs from 'node:fs';
import path from 'node:path';
import { T, hashSeed, linGrad, radGrad, star4, markTile, markShape } from './core.mjs';
import { toki, placeToki } from './toki.mjs';
import { stickerSvg, illustrationSvg, smallTileSvg, posterSvg, bannerSvg, wallpaperSvg } from './stickers.mjs';
import { figureSvg, updateCardSvg, deviceSvg, uiCardSvg, watercolorSvg } from './scenes.mjs';
import { avatarSvg, avatarAtlasSvg, voiceFrameSvg, petFrameSvg, discussionFrameSvg, miniTokSvg } from './agents.mjs';

const SVG = (w, h, defs, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" fill="none">${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>`;
const MARK = markShape('none', '#fff', 9) + `<circle cx="76" cy="25" r="5.2" fill="${T.a400}"/>`;

function stemOf(file) {
  return file.replace(/\.(webp|png)$/i, '').replace(/^(.*)-[A-Za-z0-9_-]{8,}$/, '$1');
}

function sceneSvg(kind, w = 400) {
  const k = kind.toLowerCase();
  const idp = 'sc' + hashSeed(k).toString(36).slice(0, 5);
  const defs = radGrad(idp + 'bg', w * 0.5, w * 0.48, w * 0.5, [[0, T.i50], [0.72, T.i100], [1, T.i200]]);
  let b = `<circle cx="${w / 2}" cy="${w / 2}" r="${w * 0.48}" fill="url(#${idp}bg)"/>` +
    `<circle cx="${w / 2}" cy="${w / 2}" r="${w * 0.42}" stroke="${T.i400}" stroke-opacity=".4" stroke-width="4" fill="none" stroke-dasharray="10 14"/>`;
  const sc = w / 190;
  const opts = { variant: 'indigo', idp, scale: sc, x: w / 2 - 70 * sc, y: w * 0.29 - 70 * sc + w * 0.1, shadow: true, antennaPulse: 0.18 };
  if (k.includes('megaphone')) opts.prop = 'megaphone';
  else if (k.includes('painter')) opts.prop = 'brush';
  else if (k.includes('reading')) opts.prop = 'book';
  else if (k.includes('support')) opts.prop = 'headset';
  else if (k.includes('terminal')) opts.prop = 'terminal';
  else if (k.includes('meditat')) { opts.arms = 'up'; opts.eyes = 'closed'; opts.variant = 'violet'; }
  else if (k.includes('walk')) { opts.tilt = 6; opts.arms = 'up'; }
  else if (k.includes('deviceconnection')) opts.prop = 'phone';
  b += toki(opts);
  if (k.includes('meditat')) b += `<circle cx="${w / 2}" cy="${w * 0.56}" r="${w * 0.34}" stroke="${T.a400}" stroke-opacity=".5" stroke-width="5" fill="none"/><circle cx="${w / 2}" cy="${w * 0.56}" r="${w * 0.42}" stroke="${T.v500}" stroke-opacity=".3" stroke-width="4" fill="none" stroke-dasharray="4 12"/>`;
  if (k.includes('walk')) for (let i = 0; i < 3; i++) b += `<path d="M${w * 0.08} ${w * (0.42 + i * 0.09)}h${w * (0.12 - i * 0.02)}" stroke="${T.i500}" stroke-width="7" stroke-linecap="round" opacity="${0.65 - i * 0.15}"/>`;
  if (k.includes('deviceconnection')) b += `<rect x="${w * 0.12}" y="${w * 0.66}" width="${w * 0.28}" height="${w * 0.18}" rx="${w * 0.03}" fill="#fff" stroke="${T.i600}" stroke-width="5"/><rect x="${w * 0.66}" y="${w * 0.1}" width="${w * 0.14}" height="${w * 0.24}" rx="${w * 0.03}" fill="#fff" stroke="${T.i600}" stroke-width="5"/>`;
  b += star4(w * 0.2, w * 0.22, w * 0.04, T.a400, 0.9) + star4(w * 0.82, w * 0.78, w * 0.035, T.i500, 0.85) + star4(w * 0.78, w * 0.2, w * 0.025, T.r500, 0.8);
  return SVG(w, w, defs, b);
}

function bowlSvg(w, front) {
  const idp = front ? 'bf' : 'bb';
  if (front) {
    const defs = linGrad('bfg', 0, 120, 0, 288, [[0, '#FFFFFF', 0.05], [0.5, T.i100, 0.35], [1, T.i300, 0.55]]);
    return SVG(w, w, defs, `<path d="M36 138h216c0 62-44 106-108 106S36 200 36 138z" fill="url(#bfg)"/><path d="M50 150c22 44 62 70 94 70s72-26 94-70" stroke="#fff" stroke-opacity=".55" stroke-width="5" fill="none" stroke-linecap="round"/>`);
  }
  const sc = w / 165;
  const defs = radGrad(idp + 'bg', w / 2, w * 0.42, w * 0.56, [[0, '#FFFFFF'], [0.5, T.i50], [1, T.i200]]);
  return SVG(w, w, defs, `<circle cx="${w / 2}" cy="${w / 2}" r="${w * 0.48}" fill="url(#${idp}bg)"/>` +
    toki({ variant: 'sky', idp, scale: sc, x: w / 2 - 70 * sc, y: w * 0.18, arms: 'down', antennaPulse: 0.14 }) +
    `<path d="M40 142h${w - 80}c0 64-42 106-${(w - 80) / 2} 106S40 206 40 142z" fill="${T.i100}"/><path d="M40 142h${w - 80}" stroke="${T.i400}" stroke-width="6" stroke-linecap="round"/>`);
}

export async function applyRasters({ assets, sharp, log }) {
  const files = fs.readdirSync(assets).filter(f => /\.(webp|png)$/i.test(f));
  const render = async (svg, w, h, fmt = 'webp', q = 86) => {
    const s = sharp(Buffer.from(svg), { density: 72 }).resize(Math.round(w), Math.round(h), { fit: 'fill' });
    return fmt === 'png' ? s.png({ compressionLevel: 9 }).toBuffer() : s.webp({ quality: q }).toBuffer();
  };
  const anim = async (svgs, w, h, delay, q = 80) => {
    const bufs = [];
    for (const svg of svgs) bufs.push(await render(svg, w, h, 'webp', q));
    return sharp(bufs, { join: { animated: true } }).webp({ quality: q, delay: svgs.map(() => delay), loop: 0 }).toBuffer();
  };
  const write = (name, buf) => fs.writeFileSync(path.join(assets, name), buf);
  const meanRgb = async (buf) => {
    try { const st = await sharp(buf, { page: 0 }).stats(); return st.channels.slice(0, 3).map(c => c.mean); } catch { return [128, 128, 128]; }
  };
  const voiceCache = new Map();
  let done = 0, bytes = 0;
  const skipped = new Set();
  const outCounts = {};

  for (const f of files) {
    if (/^Login_video_/.test(f)) { skipped.add('Login_video'); continue; }
    const full = path.join(assets, f);
    const stem = stemOf(f);
    let meta;
    let srcBuf;
    try {
      srcBuf = fs.readFileSync(full);
      meta = await sharp(srcBuf, { animated: true }).metadata();
    } catch { skipped.add(stem); continue; }
    const W = meta.width, H = meta.height, pages = meta.pages || 1;
    const fh = pages > 1 ? Math.round(H / pages) : H;
    const isPng = /\.png$/i.test(f);
    let buf = null;
    let tag = null;

    if (stem.startsWith('Login_poster')) {
      tag = 'poster'; buf = await render(posterSvg(W, fh), W, fh, 'webp', 90);
    } else if (/^voice_/.test(stem)) {
      const m = /^voice_([a-z]+)_(\d+)$/i.exec(stem);
      const group = m ? m[1] : 'idle', idx = m ? parseInt(m[2], 10) : 0;
      if (!voiceCache.has(group)) {
        const arr = [];
        for (let k = 0; k < 12; k++) arr.push(await render(voiceFrameSvg(group, k / 12, 208), 208, 208, 'webp', 84));
        voiceCache.set(group, arr);
      }
      buf = voiceCache.get(group)[idx % 12]; tag = 'voice';
    } else if (/^avatar(\d\d)/.test(stem)) {
      const i = parseInt(/^avatar(\d\d)/.exec(stem)[1], 10) - 1;
      if (stem.includes('HoverAtlas')) { buf = await render(avatarAtlasSvg(i, W, fh), W, fh, 'webp', 84); tag = 'avatar-atlas'; }
      else if (/Poster/.test(stem)) { buf = await render(avatarSvg(i, 'poster', W, fh), W, fh); tag = 'avatar-poster'; }
      else if (/Idle$/.test(stem)) {
        if (pages > 1) { const n = 8, svgs = []; for (let k = 0; k < n; k++) svgs.push(avatarSvg(i, 'idle', 144, 144, { frame: k, frames: n })); buf = await anim(svgs, 144, 144, 110, 82); }
        else buf = await render(avatarSvg(i, 'idle', W, fh), W, fh);
        tag = 'avatar-idle';
      } else if (/Working$/.test(stem)) {
        if (pages > 1) { const n = 10, svgs = []; for (let k = 0; k < n; k++) svgs.push(avatarSvg(i, 'working', 144, 144, { frame: k, frames: n })); buf = await anim(svgs, 144, 144, 100, 82); }
        else buf = await render(avatarSvg(i, 'working', W, fh), W, fh);
        tag = 'avatar-working';
      } else { buf = await render(avatarSvg(i, 'base', W, fh), W, fh); tag = 'avatar'; }
    } else if (/^(idle-eye|idleEye|idle|failed|jumping|review|running|waiting|waving|look)(-|$)|^look\d+$/.test(stem)) {
      const still = stem.endsWith('-still');
      const pose = still ? stem.slice(0, -6) : stem;
      const m = await meanRgb(srcBuf);
      const variant = (m[0] - m[2] > 20) ? 'indigo' : 'rose';
      if (still || pages <= 1) {
        const fr = pose.startsWith('jumping') ? 2 : 0, tot = pose.startsWith('jumping') ? 8 : 1;
        buf = await render(petFrameSvg(pose, fr, tot, variant, W, fh), W, fh, 'webp', 86); tag = 'pet-still';
      } else {
        const n = pose.startsWith('jumping') ? 8 : 6, svgs = [];
        for (let k = 0; k < n; k++) svgs.push(petFrameSvg(pose, k, n, variant, 256, 277));
        buf = await anim(svgs, W, fh, 120, 80); tag = 'pet-anim';
      }
    } else if (stem.startsWith('discussion-')) {
      const walking = stem.includes('walking');
      if (stem.endsWith('-still') || pages <= 1) { buf = await render(discussionFrameSvg(0, 1, walking, W, fh), W, fh); tag = 'discussion-still'; }
      else { const n = 8, svgs = []; for (let k = 0; k < n; k++) svgs.push(discussionFrameSvg(k, n, walking, 240, 240)); buf = await anim(svgs, W, fh, 120, 82); tag = 'discussion-anim'; }
    } else if (/^(duckMegaphone|duckPainter|duckReading|duckSupport|duckTerminal|meditatingDuck|duckWalkStill|deviceConnectionDuckStill)/.test(stem)) {
      buf = await render(sceneSvg(stem, W), W, fh, 'webp', 86); tag = 'scene';
    } else if (stem === 'duckHead') {
      const sc = Math.min(W, fh) / 128;
      buf = await render(SVG(W, fh, '', toki({ variant: 'indigo', idp: 'dh', scale: sc, x: W / 2 - 70 * sc, y: fh / 2 - 70 * sc, antennaPulse: 0.12 })), W, fh, 'png'); tag = 'mascot';
    } else if (stem === 'Qoduck04') {
      const sc = Math.min(W, fh) / 162;
      buf = await render(SVG(W, fh, '', toki({ variant: 'indigo', idp: 'q04', scale: sc, x: W / 2 - 70 * sc, y: fh / 2 - 70 * sc, shadow: true, antennaPulse: 0.14 })), W, fh); tag = 'mascot';
    } else if (stem.startsWith('qbotCreditsGo')) {
      buf = await render(miniTokSvg(W, fh, 'coral', { prop: 'coin', dy: fh * 0.02, shadow: false }), W, fh); tag = 'mascot';
    } else if (stem === 'userCardStandardStamp') {
      buf = await render(stickerSvg(W, fh, stem, { label: 'MINITOK' }), W, fh); tag = 'sticker';
    } else if (/Sticker$/.test(stem)) {
      buf = await render(stickerSvg(W, fh, stem), W, fh); tag = 'sticker';
    } else if (stem === 'userCardStandardLogo') {
      buf = await render(markTile({ w: W, h: fh, rx: W * 0.2, style: 'gradient', pad: W * 0.04 }), W, fh); tag = 'logo';
    } else if (stem === 'userCardSilverSurface') {
      buf = await render(markTile({ w: W, h: fh, rx: Math.min(W, fh) * 0.18, style: 'light', pad: Math.min(W, fh) * 0.03 }), W, fh); tag = 'logo';
    } else if (stem.startsWith('releaseIntroDockAvatar')) {
      buf = await render(miniTokSvg(W, fh, 'indigo', { round: true, shadow: false }), W, fh); tag = 'mascot';
    } else if (stem.startsWith('planAgentAvatar')) {
      buf = await render(miniTokSvg(W, fh, 'violet', { round: true, shadow: false }), W, fh, 'png'); tag = 'mascot';
    } else if (stem.startsWith('qbotDialogAvatarBowlFront')) {
      buf = await render(bowlSvg(W, true), W, fh); tag = 'bowl';
    } else if (stem.startsWith('qbotDialogAvatarBowl')) {
      buf = await render(bowlSvg(W, false), W, fh); tag = 'bowl';
    } else if (stem.startsWith('qbotDesktopWallpaper')) {
      buf = await render(wallpaperSvg(W, fh, stem), W, fh); tag = 'wallpaper';
    } else if (stem.startsWith('onboardingWallpaper')) {
      const w2 = Math.round(W / 2), h2 = Math.round(H / 2);
      buf = await render(wallpaperSvg(w2, h2, stem), w2, h2, 'webp', 84); tag = 'wallpaper';
    } else if (stem.startsWith('appshot-keyboard-background')) {
      buf = await render(wallpaperSvg(W, fh, stem), W, fh); tag = 'wallpaper';
    } else if (stem.startsWith('recommended-usage-')) {
      buf = await render(bannerSvg(W, fh, stem), W, fh); tag = 'banner';
    } else if (stem.startsWith('project-Cover-')) {
      buf = await render(smallTileSvg(W, stem), W, fh); tag = 'cover';
    } else if (stem.startsWith('agent-creation-figure') || stem.startsWith('agent-team-creation-figure')) {
      buf = await render(figureSvg(W, fh, stem), W, fh); tag = 'figure';
    } else if (stem.startsWith('update-notification-card-default')) {
      buf = await render(updateCardSvg(W, fh), W, fh); tag = 'uicard';
    } else if (stem.startsWith('quickNoteAddButton')) {
      const k = stem.endsWith('Mint') ? 'addButtonMint' : stem.endsWith('Parchment') ? 'addButtonParchment' : 'addButton';
      buf = await render(uiCardSvg(k, W, fh), W, fh); tag = 'uicard';
    } else if (stem.startsWith('quickNoteEmptyState')) {
      buf = await render(uiCardSvg('noteEmpty', W, fh), W, fh); tag = 'uicard';
    } else if (stem.startsWith('quickNoteOnboardingFirstNote')) {
      buf = await render(uiCardSvg('noteOnboarding', W, fh), W, fh); tag = 'uicard';
    } else if (stem.startsWith('thinking-dot-matrix')) {
      buf = await render(uiCardSvg('dotmatrix', W, fh), W, fh); tag = 'uicard';
    } else if (stem.startsWith('watercolorRoot') || stem.startsWith('watercolorGround')) {
      buf = await render(watercolorSvg(W, fh, stem.includes('Ground') ? 'ground' : 'root'), W, fh); tag = 'watercolor';
    } else if (/^(windowsLaptop|windowsDesktop|iMac|macBook|macMini|linuxLaptop|server|unknownDevice)$/.test(stem)) {
      buf = await render(deviceSvg(stem, W, fh), W, fh); tag = 'device';
    } else if (/^(beeDoodle|beeDoodleStill|parchmentDoodle|forest1024Still)/.test(stem)) {
      buf = await render(illustrationSvg(W, fh, stem), W, fh); tag = 'doodle';
    } else if (stem.startsWith('minitok-mobile-download-visual-square-figma')) {
      buf = await render(smallTileSvg(W, stem), W, fh); tag = 'cover';
    } else {
      skipped.add(stem); continue;
    }
    write(f, buf);
    done++; bytes += buf.length;
    outCounts[tag] = (outCounts[tag] || 0) + 1;
  }
  log(`[raster] rewritten=${done} bytes=${bytes}`, JSON.stringify(outCounts));
  log(`[raster] skipped=${[...skipped].join(',')}`);
}
