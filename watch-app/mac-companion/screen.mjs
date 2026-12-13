// The real Pikoro on the Mac: buddy.html (paired once as Gal's buddy screen) open in a hidden Chrome, driven over
// the DevTools protocol. A small local web service lets companion.py ask what Pikoro does and make it do things:
//   GET /state          {paired, mode, face, say:{id,text}}
//   GET /quick          the ready messages, as text
//   GET /line?t=TEXT    TEXT drawn as a 1-bit picture of 304 x 28, base64 (the watch has no Hebrew font)
//   GET /act?w=WHAT     focus | five | snap | lunch HHMM | send I  (as if tapped on the buddy screen)
//   GET /pair?code=C    pairs this screen (the code from the buddy app: settings, "turn a screen into the buddy")
// Only on 127.0.0.1. Run: node screen.mjs   (Chrome must be running with --remote-debugging-port=9333)
import http from 'node:http';

const CDP = 'http://127.0.0.1:9333';
let ws = null, nid = 0;
const wait = new Map();

async function connect() {
  const list = await (await fetch(CDP + '/json/list')).json();
  const page = list.find((t) => t.type === 'page' && t.url.includes('desk-buddy'));
  if (!page) throw new Error('no buddy page');
  ws = new WebSocket(page.webSocketDebuggerUrl);
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (wait.has(m.id)) { wait.get(m.id)(m); wait.delete(m.id); } };
  ws.onclose = () => { ws = null; };
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
}
async function ev(js) {
  if (!ws) await connect();
  const i = ++nid;
  const r = await new Promise((res) => { wait.set(i, res); ws.send(JSON.stringify({ id: i, method: 'Runtime.evaluate', params: { expression: js, awaitPromise: true, returnByValue: true } })); });
  if (r.result && r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || 'js error');
  return r.result && r.result.result ? r.result.result.value : undefined;
}
// code that runs inside the buddy's own frame (sim.html), where its top-level names live
const inSim = (code) => `(()=>{const f=document.getElementById('simFrame');const w=f&&f.contentWindow;if(!w||!w.eval||String(f.src).indexOf('sim.html')<0)return null;return w.eval(${JSON.stringify(code)})})()`;

// sim.html keeps its state in block scope; its function declarations (tap, menuAct, openPicker) are global.
// What it does reaches us the way it reaches the app: {buddy:'out', k:'state', mode, face} posted to this page.
const HOOK = `(()=>{if(!window.__pk){window.__pk={st:null,n:0};addEventListener('message',e=>{const d=e.data;if(d&&d.buddy==='out'){window.__pk.n++;if(d.k==='state')window.__pk.st={mode:d.mode,face:d.face,at:Date.now()}}})}const f=document.getElementById('simFrame');return {sim:!!(f&&String(f.src).indexOf('sim.html')>=0&&f.contentWindow.menuAct),st:window.__pk.st,n:window.__pk.n,text:document.body.innerText.slice(0,80)}})()`;
const CENTRE = `(()=>{const c=document.querySelector('canvas');return c?c.width/2:233})()`;
const ring = (n, i, r = 150) => { const a = -Math.PI / 2 + i * 2 * Math.PI / n; return [Math.cos(a) * r, Math.sin(a) * r]; };
const QUICK = `(()=>{try{const c=JSON.parse(localStorage.getItem('buddyCfg1')||'{}');if(c.quick&&c.quick.length)return c.quick.map(x=>Array.isArray(x)?x.join(' '):((x.e||'')+' '+(x.t||x.l||x.text||'')).trim())}catch(e){}return null})()`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function tapAt(dx, dy) {
  const M = await ev(inSim(CENTRE));
  await ev(inSim(`tap(${M + dx},${M + dy})`));
}
// as if tapped on the buddy screen: the same menu, the same picker, the same rings
const ACT = {
  focus: async () => ev(inSim(`menuAct('focus')`)),
  five: async () => ev(inSim(`menuAct('five')`)),
  snap: async () => ev(inSim(`menuAct('snap')`)),
  lunch: async (a) => { const t = +a; const m = Math.floor(t / 100) * 60 + (t % 100); await ev(inSim(`openPicker(${m})`)); await sleep(300); await tapAt(0, 60); },
  // ready message i, to everyone (the last of the "to whom" ring)
  send: async (a) => {
    const q = (await ev(inSim(QUICK))) || [];
    const n = Math.max(q.length, 1);
    await ev(inSim(`menuAct('send')`)); await sleep(300);
    await tapAt(...ring(n, +a)); await sleep(300);
    await tapAt(...ring(3, 2));
  },
};

async function line(text) {
  return ev(`(()=>{const W=304,H=28,c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d');
    g.fillStyle='#000';g.fillRect(0,0,W,H);g.fillStyle='#fff';g.textAlign='center';g.textBaseline='middle';g.direction='rtl';
    let t=${JSON.stringify(text)},s=22;for(;s>14;s--){g.font='500 '+s+'px Rubik, system-ui, sans-serif';if(g.measureText(t).width<=W-4)break}
    while(g.measureText(t).width>W-4&&t.length>2)t=t.slice(0,-2)+'…';
    g.fillText(t,W/2,H/2+1);const d=g.getImageData(0,0,W,H).data,b=new Uint8Array(W*H/8);
    for(let i=0;i<W*H;i++){const l=d[i*4]*.3+d[i*4+1]*.59+d[i*4+2]*.11;if(l>110)b[i>>3]|=0x80>>(i&7)}
    return btoa(String.fromCharCode(...b))})()`);
}

const json = (res, o, code = 200) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };

http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  try {
    if (u.pathname === '/state') {
      const s = await ev(HOOK);
      return json(res, { paired: s.sim, mode: s.st ? s.st.mode : null, face: s.st ? s.st.face : null, outs: s.n, text: s.text });
    }
    if (u.pathname === '/quick') return json(res, (await ev(inSim(QUICK))) || []);
    if (u.pathname === '/line') return json(res, { bits: await line(u.searchParams.get('t') || '') });
    if (u.pathname === '/act') {
      const [w, a] = (u.searchParams.get('w') || '').split(' ');
      if (!ACT[w]) return json(res, { ok: false, err: 'unknown' }, 400);
      return json(res, { ok: true, r: await ACT[w](a) });
    }
    if (u.pathname === '/pair') {
      const code = (u.searchParams.get('code') || '').replace(/[^A-Za-z0-9-]/g, '');
      await ev(`location.href='https://galsela2-svg.github.io/desk-buddy/buddy.html#pair=${code}'`);
      ws = null;
      return json(res, { ok: true });
    }
    if (u.pathname === '/text') return json(res, { text: await ev('document.body.innerText.slice(0,400)') });
    json(res, { err: 'not found' }, 404);
  } catch (e) {
    ws = null;
    json(res, { err: String(e).slice(0, 200) }, 500);
  }
}).listen(9334, '127.0.0.1', () => console.log('pikoro screen on 127.0.0.1:9334'));
