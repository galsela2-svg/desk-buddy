/* Big screens (Gal 2026-12-12): on an iPad or any wide screen the home page gets its own layout instead of a stretched phone.
   Landscape: the live buddy fills the left side; the right side has a big clock, the chat, actions and friends,
   like the living-room screen (home.html). Portrait: bigger buddy, bigger buttons, clock on top.
   Phones are untouched: every rule sits inside a min-width media query. (web-app thread, pwa/wide.js) */
(function(){
'use strict';
const css=`
/* Gal 2026-12-21: from the control app straight to Pikoro full screen (same look as the phone turned sideways) */
#live.sim{position:relative}
body.bfs{overflow:hidden}
body.bfs #live.sim{position:fixed;inset:0;z-index:900;width:auto;height:auto;max-width:none;aspect-ratio:auto;margin:0;border-radius:0;background:#000;box-shadow:none}
body.bfs #live.sim iframe{border-radius:0}
/* Gal 2026-12-21: the part switch is a normal small 3-way toggle: in the settings list, and under ⋮ in Pikoro / brain */
.bSeg{display:flex;gap:2px;padding:3px;border-radius:12px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.12);font:500 14px/1 Rubik,system-ui,sans-serif}
.bSeg button{flex:1;min-width:0;padding:9px 10px;border:0;border-radius:9px;background:transparent;color:var(--ink,#f4f1f8);font:inherit;cursor:pointer;white-space:nowrap}
.bSeg button[aria-checked=true]{background:rgba(255,255,255,.18);font-weight:600}
.bSeg button:disabled{opacity:.35;cursor:default}
.bSeg button:focus-visible{outline:2px solid #fff;outline-offset:1px}
#bSegSet{margin:4px 0 14px}
#bDots{position:fixed;z-index:961;top:max(10px,env(safe-area-inset-top));left:max(10px,env(safe-area-inset-left));width:36px;height:36px;border-radius:50%;border:0;background:rgba(20,18,26,.55);color:#f4f1f8;font:700 20px/1 system-ui;display:none;align-items:center;justify-content:center;cursor:pointer;opacity:.6}
body.bfs #bDots,body.bbrain #bDots{display:flex}
#bPop{position:fixed;z-index:962;top:calc(max(10px,env(safe-area-inset-top)) + 44px);left:max(10px,env(safe-area-inset-left));width:min(300px,calc(100vw - 20px));padding:8px;border-radius:14px;background:#1b1a22;border:1px solid rgba(255,255,255,.12);box-shadow:0 10px 30px rgba(0,0,0,.5);direction:rtl}
#bPop[hidden]{display:none}
body.bbrain{overflow:hidden}
#bBrain{position:fixed;inset:0;z-index:950;border:0;width:100%;height:100%;background:#0b0a10;display:none}
body.bbrain #bBrain{display:block}
#wideClock,#wideHome{display:none}
@media (min-width:700px){
 body:has(#t-home:not([hidden])) .wrap{max-width:none;width:100%;padding-left:max(28px,env(safe-area-inset-left));padding-right:max(28px,env(safe-area-inset-right))}
 #wideClock{display:block;text-align:center;flex:none}
 #wideClock .t{font:600 clamp(44px,7vmin,96px)/1 Rubik,system-ui,sans-serif;letter-spacing:.02em;direction:ltr;font-variant-numeric:tabular-nums}
 #wideClock .d{font-size:clamp(15px,2vmin,20px);color:var(--dim,#a9a1b5);margin-top:6px}
 #t-home .live{width:min(100cqh,100cqw,760px)}
 #t-home .ttl h1{font-size:30px}
 #t-home .grid4{gap:10px}
 #t-home .grid4 button{padding:12px 4px;gap:6px;border-radius:20px;font-size:14px}
 #t-home .grid4 button span{font-size:14px}
 #t-home .grid4 .ico{width:40px;height:40px}
 #t-home .fb{width:84px;font-size:14px}
 #t-home .fb .av{width:64px;height:64px}
 #t-home .bv-log{height:110px}
 #t-home .bv-live{font-size:15px}
 #wideHome{display:inline-flex}
}
@media (min-width:700px) and (orientation:portrait){
 body:has(#t-home:not([hidden])) .wrap{max-width:860px}
 #t-home:not([hidden]){gap:14px}
}
@media (min-width:900px) and (orientation:landscape){
 #t-home:not([hidden]){display:grid;grid-template-columns:minmax(0,1.3fr) minmax(360px,1fr);grid-template-rows:1fr auto auto auto auto auto 1fr;column-gap:4vw;row-gap:16px;align-items:stretch}
 #t-home>.stage2{grid-column:1;grid-row:1/-1;min-height:0}
 #t-home>.top{grid-column:2;grid-row:2;padding-top:0}
 #wideClock{grid-column:2;grid-row:3;text-align:start}
 #t-home>section.blk:has(.bv-card){grid-column:2;grid-row:4}
 #t-home>section.blk:has(#doRow){grid-column:2;grid-row:5}
 #t-home>section.blk:has(#homeFriends){grid-column:2;grid-row:6}
 #t-home>.big3{grid-column:2;grid-row:6}
 #t-home #doRow{grid-template-columns:repeat(3,1fr)!important}
 #t-home .friends{justify-content:flex-start;flex-wrap:wrap}
 #wideClock .t{font-size:clamp(64px,10vmin,120px)}
}
/* phone turned sideways (Gal 2026-12-13): the home tab becomes the buddy alone, full screen; with the spare width
   the buddy hops to the side and shows its info panel (shared/side.js inside the sim). Turn back = normal app. */
@media (orientation:landscape) and (max-height:560px){
 body:not(.bset):has(#t-home:not([hidden])){overflow:hidden}
 body:not(.bset):has(#t-home:not([hidden])) #t-home .stage2{container-type:normal}
 body:not(.bset):has(#t-home:not([hidden])) #live.sim{position:fixed;inset:0;z-index:900;width:auto;height:auto;max-width:none;aspect-ratio:auto;margin:0;border-radius:0;background:#000;box-shadow:none}
 body:not(.bset):has(#t-home:not([hidden])) #live.sim iframe{border-radius:0}
}
#wideHome{align-items:center;gap:6px;margin-top:10px;border:1px solid var(--line,rgba(255,255,255,.12));background:transparent;color:var(--ink,#f4f1f8);border-radius:16px;padding:8px 14px;font:inherit;font-size:14px;text-decoration:none}
`;
function gem(n){const H=['','ק','ר','ש','ת','תק','תר','תש','תת','תתק'],T=['','י','כ','ל','מ','נ','ס','ע','פ','צ'],U=['','א','ב','ג','ד','ה','ו','ז','ח','ט'];let r=H[Math.floor(n/100)]||'';n%=100;if(n===15)r+='טו';else if(n===16)r+='טז';else r+=T[Math.floor(n/10)]+U[n%10];return r.length>1?r.slice(0,-1)+'״'+r.slice(-1):r+'׳'}
/* Gal 2026-12-21: the Hebrew date in letters (י״א בטבת), not digits */
const hebDay=(d,o)=>{try{const ps=new Intl.DateTimeFormat('he-IL-u-ca-hebrew',{timeZone:'Asia/Jerusalem',day:'numeric',month:'long',...(o||{})}).formatToParts(d),g=t=>(ps.find(p=>p.type===t)||{}).value||'';return gem(+g('day'))+' '+g('month')}catch(_){return''}};
function start(){
  const home=document.getElementById('t-home');if(!home||document.getElementById('wideClock'))return;
  const st=document.createElement('style');st.id='wideCss';st.textContent=css;document.head.append(st);
  const box=document.createElement('div');box.id='wideClock';box.setAttribute('aria-live','off');
  const t=document.createElement('div');t.className='t';const d=document.createElement('div');d.className='d';
  const a=document.createElement('a');a.id='wideHome';a.href='home.html';a.textContent='מסך סלון (שעון ובית)';
  box.append(t,d,a);
  const top=home.querySelector(':scope>.top');if(top)top.after(box);else home.prepend(box);
  const tick=()=>{const n=new Date();let heb='';try{heb=hebDay(n)}catch(e){}t.textContent=String(n.getHours()).padStart(2,'0')+':'+String(n.getMinutes()).padStart(2,'0');
    d.textContent=new Intl.DateTimeFormat('he-IL',{weekday:'long',day:'numeric',month:'long'}).format(n)+(heb?' · '+heb:'')};
  tick();setInterval(tick,10e3);
  modes();
}
/* Gal 2026-12-21: ONE app with three parts, each reachable from the others, no new sign-in:
   פיקורו (full screen) · הגדרות (this app) · המוח (the brain dashboard, http://localhost:8790 on the server phone, shown inside the app).
   The last part is kept, so the server phone opens straight back into Pikoro. ?fs=1 = Pikoro, ?mode=brain / ?mode=set. */
function modes(){if(document.getElementById('bDots'))return;
  const BR='http://localhost:8790/',MK='buddyMode1',SEGS=[];let brainOk=false,fr=null,wl=null,cur='';
  const P=[['buddy','פיקורו'],['set','הגדרות'],['brain','המוח']];
  function seg(id){const g=document.createElement('div');g.className='bSeg';g.id=id;g.setAttribute('role','radiogroup');g.setAttribute('aria-label','חלקי פיקורו');
    for(const[k,l]of P){const b=document.createElement('button');b.type='button';b.dataset.m=k;b.textContent=l;b.setAttribute('role','radio');b.onclick=e=>{e.stopPropagation();pop.hidden=true;go(k)};g.append(b)}SEGS.push(g);paint();return g}
  function paint(){for(const g of SEGS)for(const b of g.children){b.setAttribute('aria-checked',String(b.dataset.m===cur));if(b.dataset.m==='brain'){b.disabled=!brainOk;b.title=brainOk?'':'המוח נפתח רק בטלפון השרת'}}}
  const wake=async on=>{try{if(on&&!wl&&'wakeLock'in navigator){wl=await navigator.wakeLock.request('screen');wl.addEventListener('release',()=>{wl=null})}if(!on&&wl){wl.release();wl=null}}catch(_){}};
  function go(k,keep){if(k==='brain'&&!brainOk)k='set';const was=cur;cur=k;const bd=document.body;bd.classList.toggle('bfs',k==='buddy');bd.classList.toggle('bbrain',k==='brain');bd.classList.toggle('bset',k==='set');
    try{const th=document.getElementById('t-home');if(k==='buddy'&&th&&th.hidden&&typeof window.show==='function')window.show('home');if(k==='set'&&was&&was!=='set'&&typeof window.show==='function')window.show('me')}catch(_){}
    if(k==='brain'){if(!fr){fr=document.createElement('iframe');fr.id='bBrain';fr.title='המוח של פיקורו';fr.src=BR+'?embed=1';document.body.append(fr)}else try{fr.contentWindow.postMessage({buddy:'refresh'},'*')}catch(_){}}
    paint();wake(k!=='set');
    try{if(k==='buddy'&&document.documentElement.requestFullscreen&&!document.fullscreenElement&&!keep)document.documentElement.requestFullscreen().catch(()=>{});if(k!=='buddy'&&document.fullscreenElement)document.exitFullscreen().catch(()=>{})}catch(_){}
    try{localStorage.setItem(MK,k)}catch(_){}}
  /* ⋮ in Pikoro full screen and in the brain */
  const dots=document.createElement('button');dots.type='button';dots.id='bDots';dots.textContent='⋮';dots.setAttribute('aria-label','מעבר בין החלקים');dots.setAttribute('aria-expanded','false');
  const pop=document.createElement('div');pop.id='bPop';pop.hidden=true;pop.append(seg('bSegPop'));
  dots.onclick=e=>{e.stopPropagation();pop.hidden=!pop.hidden;dots.setAttribute('aria-expanded',String(!pop.hidden))};
  document.addEventListener('click',e=>{if(!pop.hidden&&!pop.contains(e.target))pop.hidden=true});
  document.body.append(dots,pop);
  /* in the settings list, on top */
  const putSet=()=>{const r=document.getElementById('meRoot');if(!r)return false;if(!document.getElementById('bSegSet')){const g=seg('bSegSet');const gl=r.querySelector('ul.glist');gl?gl.before(g):r.prepend(g)}return true};
  if(!putSet()){let n=0;const t=setInterval(()=>{if(putSet()||++n>40)clearInterval(t)},500)}
  addEventListener('message',e=>{const d=e.data;if(d&&d.buddy==='mode'&&P.some(x=>x[0]===d.m)&&/^http:\/\/(localhost|127\.0\.0\.1):8790$/.test(e.origin))go(d.m)});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(!pop.hidden)pop.hidden=true;else if(cur!=='set')go('set')}});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&cur!=='set')wake(true)});
  const q=location.search,want=/[?&]fs=1/.test(q)?'buddy':(q.match(/[?&]mode=(buddy|set|brain)/)||[])[1]||(()=>{try{return localStorage.getItem(MK)}catch(_){return''}})()||'set';
  /* the brain answers only on the server phone itself */
  const probe=()=>new Promise(r=>{const c=new AbortController();setTimeout(()=>c.abort(),2500);fetch(BR+'state',{mode:'no-cors',cache:'no-store',signal:c.signal}).then(()=>r(true),()=>r(false))});
  cur=want==='brain'?'set':want;go(cur,true);probe().then(ok=>{brainOk=ok;paint();if(ok&&want==='brain')go('brain')})}

if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();
