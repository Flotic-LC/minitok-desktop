import fs from 'node:fs';
import path from 'node:path';

const root = 'C:/Users/J1/Documents/Qoder/2026-12-14/807ff4e3/minitok-desktop-0.2.0';
const log = [];

function replaceAll(t, pairs) {
  let n = 0;
  for (const [a, b] of pairs) {
    if (!a) continue;
    const parts = t.split(a);
    if (parts.length > 1) {
      t = parts.join(b);
      n += parts.length - 1;
    }
  }
  return { t, n };
}

// electronMain: display strings + internal pet/icon ids with legacy alias
const emPath = path.join(root, 'out/main/electronMain.js');
let em = fs.readFileSync(emPath, 'utf8');
const emPairs = [
  // pet id constant + mappers (legacy qduck/qoduck still accepted on read)
  ['const SQ="qoduck"', 'const SQ="toki"'],
  ['if(t==="minitok"||t==="qoduck")return t;if(t==="qduck")return"qoduck"',
   'if(t==="minitok"||t==="toki"||t==="qoduck")return"toki";if(t==="qduck"||t==="qoduck")return"toki"'],
  ['if(t===\"minitok\"||t===\"qoduck\")return t;if(t===\"qduck\")return\"qoduck\"',
   'if(t===\"minitok\"||t===\"toki\"||t===\"qoduck\")return\"toki\";if(t===\"qduck\"||t===\"qoduck\")return\"toki\"'],
  // icon id enums
  ['lN(["minitok","qoduck"])', 'lN(["minitok","toki"])'],
  ['["minitok","qoduck"]', '["minitok","toki"]'],
  // i18n keys (main bundle uses these key names)
  ['settings.pet.qoduck', 'settings.pet.toki'],
  ['applicationIconQoduck', 'applicationIconToki'],
  // pet catalog display
  ['displayName:"Qoduck"', 'displayName:"Toki"'],
  // user-visible Chinese/English/Korean/Traditional labels
  ['qoduck:"Q 达鸭"', 'toki:"Toki"'],
  ['qoduck:"Q 達鴨"', 'toki:"Toki"'],
  ['qoduck:"Qoduck"', 'toki:"Toki"'],
  ['chineseName:"Q 达鸭"', 'chineseName:"Toki"'],
  ['chineseName:"Q 達鴨"', 'chineseName:"Toki"'],
  ['chineseName:"Qoduck"', 'chineseName:"Toki"'],
  ['applicationIconToki:"Qoduck"', 'applicationIconToki:"Toki"'],
  ['currentDescription:"当前环境仅支持内置的 Q 达鸭。"', 'currentDescription:"当前环境仅支持内置的 Toki。"'],
  ['currentDescription:"目前環境僅支援內置的 Q 達鴨。"', 'currentDescription:"目前環境僅支援內建的 Toki。"'],
  ['currentDescription:"Only the built-in Qoduck is available in this environment."',
   'currentDescription:"Only the built-in Toki is available in this environment."'],
  ['currentDescription:"이 환경에서는 내장 Qoduck만 사용할 수 있습니다."',
   'currentDescription:"이 환경에서는 내장 Toki만 사용할 수 있습니다."'],
  ['profileStickerDesktopPetFirstUse:"Hello, Qoduck"', 'profileStickerDesktopPetFirstUse:"Hello, Toki"'],
  // duck avatar labels in main i18n
  ['duckReading:"阅读鸭"', 'tokiRead:"Toki 读"'],
  ['duckMegaphone:"喊话鸭"', 'tokiAnnounce:"Toki 喊话"'],
  ['duckSupport:"客服鸭"', 'tokiSupport:"Toki 支持"'],
  ['duckTerminal:"终端鸭"', 'tokiTerminal:"Toki 终端"'],
  ['duckPainter:"绘画鸭"', 'tokiPaint:"Toki 绘画"'],
  ['duckReading:"Reading duck"', 'tokiRead:"Reading Toki"'],
  ['duckMegaphone:"Megaphone duck"', 'tokiAnnounce:"Megaphone Toki"'],
  ['duckSupport:"Support duck"', 'tokiSupport:"Support Toki"'],
  ['duckTerminal:"Terminal duck"', 'tokiTerminal:"Terminal Toki"'],
  ['duckPainter:"Painter duck"', 'tokiPaint:"Painter Toki"'],
  ['duckReading:"閱讀鴨"', 'tokiRead:"Toki 讀"'],
  ['duckMegaphone:"喊話鴨"', 'tokiAnnounce:"Toki 喊話"'],
  ['duckSupport:"客服鴨"', 'tokiSupport:"Toki 支援"'],
  ['duckTerminal:"終端鴨"', 'tokiTerminal:"Toki 終端"'],
  ['duckPainter:"繪畫鴨"', 'tokiPaint:"Toki 繪畫"'],
  ['duckReading:"책 읽는 오리"', 'tokiRead:"읽는 Toki"'],
  ['duckMegaphone:"확성기 오리"', 'tokiAnnounce:"확성기 Toki"'],
  ['duckSupport:"지원 오리"', 'tokiSupport:"지원 Toki"'],
  ['duckTerminal:"터미널 오리"', 'tokiTerminal:"터미널 Toki"'],
  ['duckPainter:"화가 오리"', 'tokiPaint:"화가 Toki"'],
  // Forest theme display labels still saying Forest in main
  ['themeForest:"Forest"', 'themeForest:"Indigo"'],
  ['themeForestTooltip:"Why Forest? It\'s for rest! 🌲🌲🌲"', 'themeForestTooltip:"Indigo: a calmer palette for deep focus. ✦"'],
  ['themeForestTooltip:"왜 Forest일까요? 쉬어 가는 숲이니까요! 🌲🌲🌲"',
   'themeForestTooltip:"Indigo: 집중하기 차분한 팔레트입니다. ✦"'],
  ['themeForestLight:"Forest Light"', 'themeForestLight:"Indigo Light"'],
  ['themeForestDark:"Forest Dark"', 'themeForestDark:"Indigo Dark"'],
  // forest doodle apple copy in main if present
  ['forestDoodleTitle:"A spark under the apple tree"', 'forestDoodleTitle:"A spark of inspiration"'],
  ['forestDoodleTitle:"苹果树下的灵感"', 'forestDoodleTitle:"灵感的火花"'],
  ['forestDoodleTitle:"蘋果樹下的靈感"', 'forestDoodleTitle:"靈感的火花"'],
];

const emRes = replaceAll(em, emPairs);
em = emRes.t;
// generic remaining display-safe renames (not Vite paths)
em = em.replace(/Q达鸭/g, 'Toki').replace(/Q 達鴨/g, 'Toki');
em = em.replace(/"Qoduck"/g, '"Toki"').replace(/:'Qoduck'/g, ":'Toki'");
em = em.replace(/Hello, Qoduck/g, 'Hello, Toki');
em = em.replace(/built-in Qoduck/g, 'built-in Toki');
em = em.replace(/internal Qoduck/g, 'internal Toki');
// remaining duck labels generic
em = em.replace(/duckReading:"([^"]+)"/g, (m, v) => 'tokiRead:"' + v.replace(/鸭|오리|duck/gi, 'Toki') + '"');
em = em.replace(/duckMegaphone:"([^"]+)"/g, (m, v) => 'tokiAnnounce:"' + v.replace(/鸭|오리|duck/gi, 'Toki') + '"');
em = em.replace(/duckSupport:"([^"]+)"/g, (m, v) => 'tokiSupport:"' + v.replace(/鸭|오리|duck/gi, 'Toki') + '"');
em = em.replace(/duckTerminal:"([^"]+)"/g, (m, v) => 'tokiTerminal:"' + v.replace(/鸭|오리|duck/gi, 'Toki') + '"');
em = em.replace(/duckPainter:"([^"]+)"/g, (m, v) => 'tokiPaint:"' + v.replace(/鸭|오리|duck/gi, 'Toki') + '"');
// pet key lists
em = em.replace(/"settings\.pet\.qoduck"/g, '"settings.pet.toki"');
em = em.replace(/"applicationIconQoduck"/g, '"applicationIconToki"');
fs.writeFileSync(emPath, em);
log.push('electronMain pairs=' + emRes.n);

// bundle.json model labels
const bp = path.join(root, 'out/minitok-text/global-prod/bundle.json');
if (fs.existsSync(bp)) {
  let b = fs.readFileSync(bp, 'utf8');
  const before = b;
  b = b.replace(/QoDuck/g, 'Toki').replace(/Qoduck/g, 'Toki').replace(/Q达鸭/g, 'Toki');
  if (b !== before) {
    fs.writeFileSync(bp, b);
    log.push('bundle.json updated');
  }
}

// Also sweep other minitok-text bundles
const textRoot = path.join(root, 'out/minitok-text');
function walkText(d) {
  if (!fs.existsSync(d)) return;
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const fp = path.join(d, e.name);
    if (e.isDirectory()) { walkText(fp); continue; }
    if (!/\.(json|js)$/i.test(e.name)) continue;
    let t;
    try { t = fs.readFileSync(fp, 'utf8'); } catch { continue; }
    const before = t;
    t = t
      .replace(/QoDuck/g, 'Toki')
      .replace(/Qoduck/g, 'Toki')
      .replace(/Q达鸭/g, 'Toki')
      .replace(/Q 達鴨/g, 'Toki')
      .replace(/Reading duck/g, 'Reading Toki')
      .replace(/Megaphone duck/g, 'Megaphone Toki')
      .replace(/Support duck/g, 'Support Toki')
      .replace(/Terminal duck/g, 'Terminal Toki')
      .replace(/Painter duck/g, 'Painter Toki')
      .replace(/책 읽는 오리/g, '읽는 Toki')
      .replace(/확성기 오리/g, '확성기 Toki')
      .replace(/지원 오리/g, '지원 Toki')
      .replace(/터미널 오리/g, '터미널 Toki')
      .replace(/화가 오리/g, '화가 Toki')
      .replace(/阅读鸭/g, 'Toki 读')
      .replace(/喊话鸭/g, 'Toki 喊话')
      .replace(/客服鸭/g, 'Toki 支持')
      .replace(/终端鸭/g, 'Toki 终端')
      .replace(/绘画鸭/g, 'Toki 绘画')
      .replace(/閱讀鴨/g, 'Toki 讀')
      .replace(/喊話鴨/g, 'Toki 喊話')
      .replace(/客服鴨/g, 'Toki 支援')
      .replace(/終端鴨/g, 'Toki 終端')
      .replace(/繪畫鴨/g, 'Toki 繪畫')
      .replace(/themeForest:"Forest"/g, 'themeForest:"Indigo"')
      .replace(/Why Forest\? It's for rest! 🌲🌲🌲/g, 'Indigo: a calmer palette for deep focus. ✦')
      .replace(/forestDoodleTitle:"A spark under the apple tree"/g, 'forestDoodleTitle:"A spark of inspiration"')
      .replace(/forestDoodleTitle:"苹果树下的灵感"/g, 'forestDoodleTitle:"灵感的火花"');
    if (t !== before) {
      fs.writeFileSync(fp, t);
      log.push('text ' + path.relative(root, fp));
    }
  }
}
walkText(textRoot);

// Sweep out/main and out/renderer again for display leftovers (keep Qoduck_voice)
const sweepRoots = [path.join(root, 'out/main'), path.join(root, 'out/renderer')];
const verify = { qoduckDisplay: 0, duckLabel: 0, green: 0, instrument: 0, forestApple: 0, offenders: [] };
function sweep(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const fp = path.join(d, e.name);
    if (e.isDirectory()) { sweep(fp); continue; }
    if (!/\.(js|css|html|svg|json)$/i.test(e.name)) continue;
    let t;
    try { t = fs.readFileSync(fp, 'utf8'); } catch { continue; }
    const s = t.replace(/Qoduck_voice/g, '');
    if (/qoduck|Qoduck|Q达鸭|QoDuck/i.test(s)) {
      verify.qoduckDisplay++;
      verify.offenders.push('q:' + path.relative(root, fp));
      // show a sample
      const m = s.match(/qoduck|Qoduck|Q达鸭|QoDuck/i);
      if (m) {
        const i = s.search(/qoduck|Qoduck|Q达鸭|QoDuck/i);
        verify.offenders.push('  ' + s.slice(Math.max(0, i - 40), i + 50));
      }
    }
    if (/阅读鸭|Reading duck|지원 오리|책 읽는 오리|繪畫鴨|Painter duck|확성기 오리|Hello, Qoduck/.test(t)) {
      verify.duckLabel++;
      verify.offenders.push('d:' + path.relative(root, fp));
    }
    if (/#316e50|#a8c9b9|#316E50|#A8C9B9/.test(t)) {
      verify.green++;
      verify.offenders.push('g:' + path.relative(root, fp));
    }
    if (/Instrument Sans/.test(t)) {
      verify.instrument++;
      verify.offenders.push('i:' + path.relative(root, fp));
    }
    if (/Newton thinking about gravity|苹果树下的灵感|Eve picked an apple/.test(t)) {
      verify.forestApple++;
      verify.offenders.push('f:' + path.relative(root, fp));
    }
  }
}
for (const r of sweepRoots) if (fs.existsSync(r)) sweep(r);

// also minitok-text
function sweepText(d) {
  if (!fs.existsSync(d)) return;
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const fp = path.join(d, e.name);
    if (e.isDirectory()) { sweepText(fp); continue; }
    if (!/\.(js|css|html|svg|json)$/i.test(e.name)) continue;
    let t;
    try { t = fs.readFileSync(fp, 'utf8'); } catch { continue; }
    const s = t.replace(/Qoduck_voice/g, '');
    if (/qoduck|Qoduck|Q达鸭|QoDuck/i.test(s)) {
      verify.qoduckDisplay++;
      verify.offenders.push('q:' + path.relative(root, fp));
    }
    if (/阅读鸭|Reading duck|지원 오리|책 읽는 오리/.test(t)) {
      verify.duckLabel++;
      verify.offenders.push('d:' + path.relative(root, fp));
    }
  }
}
sweepText(textRoot);

console.log(log.join('\n'));
console.log(JSON.stringify({ ...verify, offenders: verify.offenders.slice(0, 40) }, null, 2));
const pass = verify.qoduckDisplay === 0 && verify.duckLabel === 0 && verify.green === 0 && verify.instrument === 0 && verify.forestApple === 0;
console.log(pass ? 'MAIN_FIX_PASS' : 'MAIN_FIX_FAIL');
