/* Big screens (Gal 2026-12-12): on an iPad or any wide screen the home page gets its own layout instead of a stretched phone.
   Landscape: the live buddy fills the left side; the right side has a big clock, the chat, actions and friends,
   like the living-room screen (home.html). Portrait: bigger buddy, bigger buttons, clock on top.
   Phones are untouched: every rule sits inside a min-width media query. (web-app thread, pwa/wide.js) */
(function(){
'use strict';
const css=`
/* Gal 2026-12-21: from the control app straight to Pikoro full screen (same look as the phone turned sideways) */
#live.sim{position:relative}
#bFull{position:absolute;top:8px;inset-inline-start:8px;z-index:5;width:38px;height:38px;border-radius:50%;border:1px solid rgba(255,255,255,.18);background:rgba(20,18,26,.6);color:#f4f1f8;font:600 18px/1 system-ui;display:flex;align-items:center;justify-content:center;cursor:pointer;-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}
#live:not(.sim) #bFull{display:none}
body.bfs{overflow:hidden}
body.bfs #live.sim{position:fixed;inset:0;z-index:900;width:auto;height:auto;max-width:none;aspect-ratio:auto;margin:0;border-radius:0;background:#000;box-shadow:none}
body.bfs #live.sim iframe{border-radius:0}
body.bfs #bFull{position:fixed;top:max(12px,env(safe-area-inset-top));inset-inline-start:max(12px,env(safe-area-inset-left));z-index:901;opacity:.55}
@media (orientation:landscape) and (max-height:560px){body:not(.bfs) #bFull{display:none}}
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
 body:has(#t-home:not([hidden])){overflow:hidden}
 body:has(#t-home:not([hidden])) #t-home .stage2{container-type:normal}
 body:has(#t-home:not([hidden])) #live.sim{position:fixed;inset:0;z-index:900;width:auto;height:auto;max-width:none;aspect-ratio:auto;margin:0;border-radius:0;background:#000;box-shadow:none}
 body:has(#t-home:not([hidden])) #live.sim iframe{border-radius:0}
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
  const live=document.getElementById('live');
  if(live&&!document.getElementById('bFull')){const b=document.createElement('button');b.type='button';b.id='bFull';
   const set=on=>{document.body.classList.toggle('bfs',on);b.textContent=on?'✕':'⛶';b.setAttribute('aria-label',on?'יציאה ממסך מלא':'פיקורו במסך מלא');b.title=b.getAttribute('aria-label');
    try{if(on&&document.documentElement.requestFullscreen&&!document.fullscreenElement)document.documentElement.requestFullscreen().catch(()=>{});if(!on&&document.fullscreenElement)document.exitFullscreen().catch(()=>{})}catch(_){}};
   b.addEventListener('click',e=>{e.stopPropagation();set(!document.body.classList.contains('bfs'))});
   document.addEventListener('keydown',e=>{if(e.key==='Escape'&&document.body.classList.contains('bfs'))set(false)});
   document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement&&document.body.classList.contains('bfs'))set(false)});
   /* buddy.html ⋮ "שליטה בפיקורו" can come back with ?fs=1 */
   live.append(b);set(/[?&]fs=1/.test(location.search))}
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();
