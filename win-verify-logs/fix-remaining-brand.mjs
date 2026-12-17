import fs from 'node:fs';
import path from 'node:path';
import { markShape, T, VARIANTS, linGrad } from '../scripts/rebrand/core.mjs';
import { toki } from '../scripts/rebrand/toki.mjs';

const root = 'C:/Users/J1/Documents/Qoder/2026-12-14/807ff4e3/minitok-desktop-0.2.0';
const assets = path.join(root, 'out/renderer/assets');
const log = [];

function radGradLocal(id, cx, cy, r) {
  return `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#141418"/><stop offset="1" stop-color="#000000"/></radialGradient>`;
}
function markSvgInner(idp) {
  return `<defs>${linGrad(idp + 'm', 20, 20, 82, 82, [[0, T.b400], [0.5, T.p500], [1, T.m500]])}${radGradLocal(idp + 'bg', 50, 42, 70)}</defs>` +
    `<rect width="100" height="100" rx="22" fill="url(#${idp}bg)"/>` +
    markShape('none', `url(#${idp}m)`, 8.2);
}
function markSvg(w, h, idp = 'tm') {
  const pad = Math.min(w, h) * 0.12;
  const s = Math.min(w, h) - pad * 2;
  const sc = s / 100;
  const x = (w - s) / 2, y = (h - s) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" fill="none">` +
    `<defs>${linGrad(idp + 'm', 20, 20, 82, 82, [[0, T.b400], [0.5, T.p500], [1, T.m500]])}${radGradLocal(idp + 'bg', 50, 42, 70)}</defs>` +
    `<rect x="${x}" y="${y}" width="${s}" height="${s}" rx="${s * 0.22}" fill="url(#${idp}bg)"/>` +
    `<rect x="${x}" y="${y}" width="${s}" height="${s * 0.5}" rx="${s * 0.22}" fill="#fff" opacity=".08"/>` +
    `<g transform="translate(${x} ${y}) scale(${sc})">${markShape('none', `url(#${idp}m)`, 8.2)}</g>` +
    `</svg>`;
}
function write(f, t) { fs.writeFileSync(path.join(assets, f), t); log.push('wrote ' + f); }

const userCardDuck = `<svg xmlns="http://www.w3.org/2000/svg" width="140" height="140" viewBox="0 0 140 140" fill="none">` +
  `<defs><radialGradient id="ucindigobg" cx="70" cy="63" r="84" gradientUnits="userSpaceOnUse">` +
  `<stop offset="0" stop-color="#E5F1FF"/><stop offset="1" stop-color="#C7D2FE"/></radialGradient>` +
  linGrad('ucm', 40, 40, 100, 100, [[0, T.b400], [0.5, T.p500], [1, T.m500]]) + `</defs>` +
  `<rect width="140" height="140" rx="22.4" fill="url(#ucindigobg)"/>` +
  `<rect x="28" y="28" width="84" height="84" rx="20" fill="#141418"/>` +
  `<rect x="28" y="28" width="84" height="42" rx="20" fill="#fff" opacity=".08"/>` +
  `<g transform="translate(28 28) scale(0.84)">${markShape('none', 'url(#ucm)', 8.2)}</g>` +
  `</svg>`;
write('userCardDuck-uMy8SLof.svg', userCardDuck);
write('userCardSilverDuck-DKRV4Rpl.svg',
  userCardDuck.replace(/ucindigobg/g, 'ucsbg').replace(/#E5F1FF/g, '#F5F5F7').replace(/#C7D2FE/g, '#D6D5FF'));

write('firstProjectDuck-myECEJtf.svg', markSvg(41, 40, 'fpd'));
write('firstProjectDuckPaw-DUcbHUch.svg',
  `<svg xmlns="http://www.w3.org/2000/svg" width="41" height="40" viewBox="0 0 41 40" fill="none">` +
  `<circle cx="20.5" cy="20" r="8" fill="${T.b500}" opacity=".25"/><circle cx="20.5" cy="20" r="4" fill="${T.b500}"/></svg>`);
write('cloudDuck-HunegRZq.svg',
  `<svg xmlns="http://www.w3.org/2000/svg" width="140" height="140" viewBox="0 0 140 140" fill="none">` +
  `<path d="M34 118c-11 0-20-8-20-18 0-9 6-15 15-17 2-11 12-19 24-19 10 0 19 6 23 15 2-1 5-2 8-2 11 0 20 9 20 20s-9 21-20 21H34z" fill="#ECEBFF"/>` +
  `<g transform="translate(35 28) scale(0.7)">${markSvgInner('cd')}</g></svg>`);
write('cloudDuckPaws-DRmD3Hz-.svg',
  `<svg xmlns="http://www.w3.org/2000/svg" width="140" height="140" viewBox="0 0 140 140" fill="none">` +
  `<ellipse cx="48" cy="108" rx="14" ry="8" fill="${T.p500}" opacity=".35"/><ellipse cx="92" cy="108" rx="14" ry="8" fill="${T.b500}" opacity=".35"/></svg>`);
write('dockDuck-DLOg1Wf5.svg', markSvg(91, 88, 'dd'));
write('dockDuckPaw-BpgarggT.svg',
  `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 40 40" fill="none"><circle cx="20" cy="20" r="10" fill="${T.b400}" opacity=".3"/><circle cx="20" cy="20" r="5" fill="${T.b400}"/></svg>`);
write('duckTail-PVbo5ZHg.svg',
  `<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80" viewBox="0 0 80 80" fill="none">` +
  `<path d="M20 50c8-18 28-28 44-22-6 14-22 28-44 22z" fill="${T.p500}" opacity=".85"/></svg>`);

let sharp = null;
try { sharp = (await import('sharp')).default; } catch { log.push('sharp unavailable'); }

function sceneSvg(variant, opts) {
  const v = VARIANTS[variant] || VARIANTS.indigo;
  const body = toki({ variant, ...opts });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 140 140" fill="none">` +
    `<rect width="140" height="140" rx="28" fill="${v.bg1}"/>` +
    `<rect x="8" y="8" width="124" height="124" rx="22" fill="${v.bg2}" opacity=".45"/>` +
    body + `</svg>`;
}
async function writeWebp(name, svg, size = 256) {
  if (!sharp) return;
  const buf = await sharp(Buffer.from(svg), { density: 150 }).resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).webp({ quality: 88 }).toBuffer();
  fs.writeFileSync(path.join(assets, name), buf);
  log.push('webp ' + name + ' ' + buf.length);
}
async function writePng(name, svg, size = 256) {
  if (!sharp) return;
  const buf = await sharp(Buffer.from(svg), { density: 150 }).resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  fs.writeFileSync(path.join(assets, name), buf);
  log.push('png ' + name + ' ' + buf.length);
}

const avatarScenes = [
  ['duckReading-DvaKonHI.webp', 'indigo', { arms: 'type', eyes: 'normal' }],
  ['duckMegaphone-ByzBnHNl.webp', 'aqua', { arms: 'up', mouthOpen: 0.4 }],
  ['duckSupport-pHMAeSIr.webp', 'violet', { arms: 'wave' }],
  ['duckTerminal-Bh6cW-ea.webp', 'sky', { arms: 'type', mouth: 'flat' }],
  ['duckPainter-gAidpYgI.webp', 'rose', { arms: 'left' }],
  ['duckWalkStill-CqiPY3N4.webp', 'indigo', { arms: 'down', bob: 2 }],
  ['meditatingDuck-DFA0v6NU.webp', 'silver', { arms: 'down', eyes: 'closed', mouth: 'smile' }],
  ['deviceConnectionDuckStill-SerfCo8q.webp', 'aqua', { arms: 'up' }],
  ['forest1024Still-D-vuJyRL.webp', 'indigo', { arms: 'wave' }],
  ['minitokPioneerForestSticker-DhUrsTz3.webp', 'violet', { arms: 'up', wave: 10 }],
  ['Qoduck04-C0t6fpyv.webp', 'indigo', { arms: 'down' }],
];
for (const [name, variant, opts] of avatarScenes) await writeWebp(name, sceneSvg(variant, opts));
await writePng('duckHead-DcY52GqW.png', sceneSvg('indigo', { arms: 'down', scale: 1.1, y: 4 }), 128);

try {
  const blue = fs.readFileSync(path.join(assets, 'recommended-usage-project-blue-Dos_JRsA.webp'));
  fs.writeFileSync(path.join(assets, 'recommended-usage-project-apricot-CmLxb84T.webp'), blue);
  log.push('apricot→blue');
} catch (e) { log.push('apricot skip ' + e.message); }

const jsTargets = ['BtyWvVtu.js', 'Y_RAtMJ4.js', 'CQ4Moy7P.js', 'DV50teGR.js', 'C-XemTjc.js', 'D-g0L3BM.js'];
for (const f of jsTargets) {
  const fp = path.join(assets, f);
  if (!fs.existsSync(fp)) continue;
  let t = fs.readFileSync(fp, 'utf8');
  const before = t;
  t = t
    .replace(/duckReading:"阅读鸭"/g, 'tokiRead:"Toki 读"')
    .replace(/duckMegaphone:"喊话鸭"/g, 'tokiAnnounce:"Toki 喊话"')
    .replace(/duckSupport:"客服鸭"/g, 'tokiSupport:"Toki 支持"')
    .replace(/duckTerminal:"终端鸭"/g, 'tokiTerminal:"Toki 终端"')
    .replace(/duckPainter:"绘画鸭"/g, 'tokiPaint:"Toki 绘画"')
    .replace(/duckReading:"Reading duck"/g, 'tokiRead:"Reading Toki"')
    .replace(/duckMegaphone:"Megaphone duck"/g, 'tokiAnnounce:"Megaphone Toki"')
    .replace(/duckSupport:"Support duck"/g, 'tokiSupport:"Support Toki"')
    .replace(/duckTerminal:"Terminal duck"/g, 'tokiTerminal:"Terminal Toki"')
    .replace(/duckPainter:"Painter duck"/g, 'tokiPaint:"Painter Toki"')
    .replace(/duckReading:"閱讀鴨"/g, 'tokiRead:"Toki 讀"')
    .replace(/duckMegaphone:"喊話鴨"/g, 'tokiAnnounce:"Toki 喊話"')
    .replace(/duckSupport:"客服鴨"/g, 'tokiSupport:"Toki 支援"')
    .replace(/duckTerminal:"終端鴨"/g, 'tokiTerminal:"Toki 終端"')
    .replace(/duckPainter:"繪畫鴨"/g, 'tokiPaint:"Toki 繪畫"')
    .replace(/duckReading:"책 읽는 오리"/g, 'tokiRead:"읽는 Toki"')
    .replace(/duckMegaphone:"확성기 오리"/g, 'tokiAnnounce:"확성기 Toki"')
    .replace(/duckSupport:"지원 오리"/g, 'tokiSupport:"지원 Toki"')
    .replace(/duckTerminal:"터미널 오리"/g, 'tokiTerminal:"터미널 Toki"')
    .replace(/duckPainter:"화가 오리"/g, 'tokiPaint:"화가 Toki"')
    .replace(/forestDoodleTitle:"苹果树下的灵感"/g, 'forestDoodleTitle:"灵感的火花"')
    .replace(/forestDoodleTitle:"A spark under the apple tree"/g, 'forestDoodleTitle:"A spark of inspiration"')
    .replace(/forestDoodleTitle:"蘋果樹下的靈感"/g, 'forestDoodleTitle:"靈感的火花"')
    .replace(/forestDoodleDescription:"In 1666, a falling apple set Newton thinking about gravity\.[^"]*"/g,
      'forestDoodleDescription:"A quiet palette for deep focus. What will you build today?"')
    .replace(/forestDoodleDescription:"1666 年，牛顿从一颗苹果想到万有引力。[^"]*"/g,
      'forestDoodleDescription:"沉静配色，专注创造。今天你想做什么？"')
    .replace(/forestDoodleDescription:"1666 年，一顆落下的蘋果讓牛頓想到萬有引力。[^"]*"/g,
      'forestDoodleDescription:"沉靜配色，專注創造。今天你想做什麼？"')
    .replace(/forestDoodleEveDescription:"Long ago, Eve picked an apple and a story began with curiosity\.[^"]*"/g,
      'forestDoodleEveDescription:"Every idea begins with curiosity. What will you bring to life today?"')
    .replace(/forestDoodleEveDescription:"很久以前，夏娃摘下一颗苹果，故事从好奇开始。[^"]*"/g,
      'forestDoodleEveDescription:"每个想法都始于好奇。今天你想把什么变成现实？"')
    .replace(/forestDoodleEveDescription:"很久以前，夏娃摘下一顆蘋果，[^"]*"/g,
      'forestDoodleEveDescription:"每個想法都始於好奇。今天你想把什麼變成現實？"')
    .replace(/minitok-user-card__duck--forest/g, 'minitok-user-card__mark--indigo')
    .replace(/minitok-user-card__silver-underprint-duck/g, 'minitok-user-card__silver-underprint-mark')
    .replace(/MinitokQoduckFill/g, 'MinitokTokiFill')
    .replace(/MinitokQqFill/g, 'MinitokMarkFill')
    .replace(/MinitokQqLine/g, 'MinitokMarkLine')
    .replace(/profileAvatarImages:\{duckReading:/g, 'profileAvatarImages:{tokiRead:')
    .replace(/duckReading:"/g, 'tokiRead:"')
    .replace(/duckMegaphone:"/g, 'tokiAnnounce:"')
    .replace(/duckSupport:"/g, 'tokiSupport:"')
    .replace(/duckTerminal:"/g, 'tokiTerminal:"')
    .replace(/duckPainter:"/g, 'tokiPaint:"')
    .replace(/"duckMegaphone","duckPainter","duckReading","duckSupport","duckTerminal"/g,
      '"tokiAnnounce","tokiPaint","tokiRead","tokiSupport","tokiTerminal"')
    .replace(/\{id:"duckReading"/g, '{id:"tokiRead"')
    .replace(/\{id:"duckMegaphone"/g, '{id:"tokiAnnounce"')
    .replace(/\{id:"duckSupport"/g, '{id:"tokiSupport"')
    .replace(/\{id:"duckTerminal"/g, '{id:"tokiTerminal"')
    .replace(/\{id:"duckPainter"/g, '{id:"tokiPaint"')
    .replace(/settings\.pet\.qoduck/g, 'settings.pet.toki')
    .replace(/"qoduck"/g, '"toki"')
    .replace(/qoduck:"/g, 'toki:"');
  if (t !== before) {
    fs.writeFileSync(fp, t);
    log.push('js ' + f + ' delta=' + (t.length - before.length));
  }
}

const greenCss = path.join(assets, 'dataDirectoryProgress-CkzzBunz.css');
if (fs.existsSync(greenCss)) {
  let t = fs.readFileSync(greenCss, 'utf8');
  const map = {
    '#a8c9b9': '#D6D5FF',
    '#316e50': '#007AFF',
    '#1c4432': '#0059C7',
    '#e2eee8': '#E5F1FF',
    '#358e62': '#0A84FF',
  };
  for (const [a, b] of Object.entries(map)) {
    t = t.split(a).join(b).split(a.toUpperCase()).join(b);
  }
  fs.writeFileSync(greenCss, t);
  log.push('greenCss remapped');
}

const verify = { duckLabel: 0, green: 0, qoduckDisplay: 0, qoduckVoicePaths: 0, instrument: 0, forestApple: 0 };
for (const f of fs.readdirSync(assets)) {
  if (!/\.(js|css|svg|html)$/i.test(f)) continue;
  const t = fs.readFileSync(path.join(assets, f), 'utf8');
  if (/阅读鸭|Reading duck|지원 오리|책 읽는 오리|繪畫鴨|Painter duck|확성기 오리/.test(t)) verify.duckLabel++;
  if (/#316e50|#a8c9b9|#316E50|#A8C9B9/.test(t)) verify.green++;
  if (/Instrument Sans/.test(t)) verify.instrument++;
  if (/Qoduck_voice/.test(t)) verify.qoduckVoicePaths++;
  if (/Newton thinking about gravity|苹果树下的灵感|Eve picked an apple/.test(t)) verify.forestApple++;
  const stripped = t.replace(/Qoduck_voice/g, '');
  if (/qoduck|Qoduck|Q达鸭/.test(stripped)) verify.qoduckDisplay++;
}
console.log(log.join('\n'));
console.log('VERIFY', JSON.stringify(verify));
console.log(verify.duckLabel === 0 && verify.green === 0 && verify.instrument === 0 && verify.forestApple === 0 && verify.qoduckDisplay === 0
  ? 'FIX_PASS' : 'FIX_FAIL');
