import { WebSocket } from 'ws';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const list = await (await fetch('http://127.0.0.1:9561/json/list')).json();
const page = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl && t.url && t.url.includes('workbench'))
  || list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl && t.title);
if (!page) { console.log('NO_PAGE'); process.exit(1); }

const ws = new WebSocket(page.webSocketDebuggerUrl);
let id = 0;
const pending = new Map();
ws.on('message', (data) => {
  const m = JSON.parse(String(data));
  if (m.id && pending.has(m.id)) {
    const { res, rej } = pending.get(m.id);
    pending.delete(m.id);
    if (m.error) rej(new Error(JSON.stringify(m.error)));
    else res(m.result);
  }
});
await new Promise((res, rej) => {
  ws.on('open', res);
  ws.on('error', () => rej(new Error('ws error')));
});

function send(method, params = {}) {
  const mid = ++id;
  return new Promise((res, rej) => {
    pending.set(mid, { res, rej });
    ws.send(JSON.stringify({ id: mid, method, params }));
    setTimeout(() => {
      if (pending.has(mid)) {
        pending.delete(mid);
        rej(new Error('timeout ' + method));
      }
    }, 12000);
  });
}

await send('Runtime.enable');
await sleep(1500);

async function ev(expr) {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
  if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 200));
  return r?.result?.value;
}

const expr = `(function(){
  var css='';
  try {
    for (var i=0;i<document.styleSheets.length;i++) {
      var ss=document.styleSheets[i];
      try { for (var j=0;j<ss.cssRules.length;j++) css+=ss.cssRules[j].cssText+'\\n'; } catch(e){}
    }
  } catch(e){}
  var btn=document.querySelector('button,[role=button],a[href]');
  var bs=btn?getComputedStyle(btn):null;
  var body=getComputedStyle(document.body);
  return JSON.stringify({
    bodyFont: body.fontFamily,
    btnColor: bs?bs.color:null,
    btnBg: bs?bs.backgroundColor:null,
    hasInstrument: /Instrument Sans/.test(css+body.fontFamily),
    hasSegoeVar: /Segoe UI Variable/i.test(body.fontFamily),
    blueHex: (css.match(/#007aff|#0a84ff/gi)||[]).slice(0,8),
    primaryVar: (css.match(/--qff8c7a\\s*:\\s*[^;]+/)||[''])[0].slice(0,60),
    accentBg: (css.match(/background-color:\\s*#007aff|background-color:\\s*#0a84ff/gi)||[]).slice(0,6),
    qoderInCss: /qoder|Qoduck/i.test(css),
    tokiInCss: /toki-voice|minitok-brand/.test(css),
    hasChevronSvg: !!document.querySelector('svg polyline')
  });
})()`;

const info = await ev(expr);
console.log(info);

const pass = info
  && !JSON.parse(info).hasInstrument
  && !JSON.parse(info).qoderInCss
  && (JSON.parse(info).blueHex.length > 0 || JSON.parse(info).primaryVar.includes('007aff'));
console.log(pass ? 'RUNTIME_ACCENT_PASS' : 'RUNTIME_ACCENT_FAIL');
ws.close();
process.exit(pass ? 0 : 1);
