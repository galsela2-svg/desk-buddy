/* Side mode (Gal 2026-12-13, wide-screen thread): whenever the buddy's screen has spare width at the side
   (phone turned sideways, iPad/computer buddy screen, any wide window), the buddy hops over to the right
   and shows its info in a clear panel on its left: clock and date, weather, next meetings, what is playing, ynet.
   Only inside the embedded buddy (sim.html?embed=1). The sim exposes a small hook: window.__simSide. */
(function(){
'use strict';
if(!/[?&]embed=1/.test(location.search))return;
const ENTER=1.3,LEAVE=1.18,MINP=250; // aspect to enter / leave, smallest useful panel width (px)
/* Gal 2026-12-21 (second round): "split it better, use cards, it is too crowded and small".
   Big clock + weather on top; below, one big card at a time (tabs: today's schedule / tasks) on short screens,
   both cards stacked on tall screens; tasks can be ticked off right here; ynet ticker along the bottom. */
const css=`
body.embed .buddy{will-change:transform}
body.embed.side{--bw:min(94vh,56vw)}
body.embed.side .stage{justify-content:flex-end;padding-right:max(2vw,env(safe-area-inset-right))}
body.embed.side .buddy{width:var(--bw)}
#sideP{container-type:inline-size;--acc:#9ff3e1;--ink:#f5f2f8;--mute:#aaa3b6;--card:rgba(255,255,255,.115);--line:rgba(255,255,255,.14);
 position:fixed;z-index:3;top:0;bottom:0;left:0;right:calc(var(--bw,0px) + max(2vw,env(safe-area-inset-right)) + 2.5vw);
 display:flex;flex-direction:column;justify-content:center;gap:clamp(10px,2.8vh,22px);
 padding:max(12px,env(safe-area-inset-top)) 0 calc(max(8px,env(safe-area-inset-bottom)) + 44px) max(4vw,env(safe-area-inset-left));
 color:var(--ink);font:400 clamp(15px,4.3vmin,22px)/1.35 Rubik,system-ui,-apple-system,sans-serif;direction:rtl;text-align:right;
 visibility:hidden;opacity:0;transform:translateX(-18px);transition:opacity .5s,transform .5s,visibility 0s .5s;overflow:hidden;pointer-events:none}
body.side.arrived #sideP{visibility:visible;opacity:1;transform:none;transition:opacity .7s,transform .7s;pointer-events:auto}
#sideP [hidden]{display:none!important}
#sideP button{all:unset;box-sizing:border-box;cursor:pointer;-webkit-tap-highlight-color:transparent}
#sideP button:focus-visible{outline:2px solid var(--acc);outline-offset:2px}
#sideP .hd{display:flex;align-items:center;justify-content:space-between;gap:12px}
#sideP .t{font:600 clamp(40px,min(16vmin,18cqi),120px)/1 Rubik,system-ui,sans-serif;direction:ltr;font-variant-numeric:tabular-nums;letter-spacing:-.01em}
#sideP .d{color:var(--mute);font-size:.8em;margin-top:.3em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#sideP .wx{flex:none;background:var(--card);border:1px solid var(--line);border-radius:18px;padding:.45em .8em;text-align:center;min-width:4.6em}
#sideP .wx .n{font-size:1.45em;font-weight:500;line-height:1.1;direction:ltr;white-space:nowrap}
#sideP .wx .r{color:var(--mute);font-size:.72em;direction:ltr;white-space:nowrap}
#sideP .tabs{display:flex;gap:8px}
#sideP .tabs button{flex:1;text-align:center;padding:.45em .6em;border-radius:999px;background:var(--card);color:var(--mute);font-size:.86em;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#sideP .tabs button[aria-selected="true"]{background:color-mix(in srgb,var(--acc) 22%,transparent);color:var(--ink)}
#sideP .wx{cursor:pointer;-webkit-tap-highlight-color:transparent}#sideP .wx:active{transform:scale(.97)}#sideP .wx .n .ic{margin-inline-end:.18em}#sideP.wk .cards{display:none}#sideP:not(.wk) #spWk{display:none}#sideP #spWk{flex:0 1 auto;max-height:none;cursor:pointer}#sideP .wd{display:grid;grid-template-columns:3.2em 1.6em 1fr auto;align-items:center;gap:.5em;min-height:1.8em;border-bottom:1px solid var(--line);white-space:nowrap}#sideP .wd:last-child{border-bottom:0}#sideP .wd .dn{color:var(--mute)}#sideP .wd .tt{direction:ltr;text-align:end;font-variant-numeric:tabular-nums}#sideP .wd .pp{color:#8fc8ff;font-size:.8em;direction:ltr}
#sideP .cards{display:flex;flex-direction:column;gap:10px;min-height:0;flex:0 1 auto;overflow:hidden}
#sideP .cd{background:var(--card);border:1px solid var(--line);border-radius:20px;padding:.55em .9em;min-height:0;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:none;max-height:32vh}
#sideP #spCal{flex:0 1 auto}#sideP #spTk{flex:0 8 auto;min-height:3.2em}
#sideP.short{gap:8px}#sideP.short .t{font-size:clamp(36px,min(13vmin,16cqi),64px)}#sideP.short .cd{max-height:none;padding:.35em .85em}#sideP.short .cd .k{margin:.1em 0 .15em}#sideP.short .ev{min-height:1.85em}#sideP.short .tk{min-height:1.95em}#sideP.short .tom{display:none}
#sideP .cd::-webkit-scrollbar{display:none}
#sideP .cd .k{display:none;font-size:.7em;font-weight:600;color:var(--acc);margin:.15em 0 .35em}
#sideP.tall .cd .k{display:block}#sideP.tall .tabs{display:none}
#sideP .ev{display:flex;gap:.8em;align-items:center;min-height:2.1em;border-bottom:1px solid var(--line);white-space:nowrap}
#sideP .ev:last-child{border-bottom:0}
#sideP .ev b{flex:none;font-weight:500;direction:ltr;font-variant-numeric:tabular-nums;color:var(--mute);min-width:3em;text-align:right}
#sideP .ev span{overflow:hidden;text-overflow:ellipsis;flex:1}
#sideP .ev.now b{color:var(--acc)}
#sideP .tomk{margin-top:.7em}#sideP .ev.tm{opacity:.85}
/* Gal 2026-12-21: 15 min before a meeting its row shows the minutes left and blinks red until "ראיתי" */
#sideP .ev em{flex:none;font-style:normal;font-size:.8em;color:#ff8a80;direction:rtl}
#sideP .ev .seen{flex:none;font:inherit;font-size:.78em;color:#fff;background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.3);border-radius:999px;padding:.25em .9em;min-height:2em;cursor:pointer}
#sideP .ev.al{border-radius:10px;padding-inline:.4em;animation:spAl 1.1s ease-in-out infinite}
@keyframes spAl{0%,100%{background:rgba(255,60,60,.08)}50%{background:rgba(255,60,60,.42)}}
@media (prefers-reduced-motion:reduce){#sideP .ev.al{animation:none;background:rgba(255,60,60,.3)}}
/* Gal 2026-12-21: the calendar colour is a vertical bar on the right of the row, not a dot on the left */#sideP .ev i{flex:none;width:4px;height:1.35em;border-radius:2px;margin-inline-end:-.25em}#sideP .ev.nc{padding-inline-start:calc(4px + .55em)}
#sideP .ad{display:flex;flex-wrap:wrap;gap:.35em;padding:.3em 0}
#sideP .ad span{font-size:.76em;color:#ffd88a;background:rgba(255,216,138,.12);border-radius:999px;padding:.12em .7em;white-space:nowrap;max-width:100%;overflow:hidden;text-overflow:ellipsis}
#sideP .mu{color:var(--mute);font-size:.86em;padding:.5em 0}
#sideP .tom{color:var(--mute);font-size:.78em;padding:.45em 0 .15em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#sideP .tk{display:flex;gap:.75em;align-items:center;width:100%;min-height:2.3em;border-bottom:1px solid var(--line)}
#sideP .tk:last-child{border-bottom:0}
#sideP .tk i{flex:none;width:1.15em;height:1.15em;border:2px solid var(--acc);border-radius:50%;display:grid;place-items:center;transition:background .2s}
#sideP .tk i::after{content:'';width:.32em;height:.58em;border:solid #0b0a10;border-width:0 .15em .15em 0;transform:rotate(45deg) translate(-.04em,-.06em);opacity:0}
#sideP .tk span{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;transition:color .2s}
#sideP .tk.done i{background:var(--acc)}#sideP .tk.done i::after{opacity:1}
#sideP .tk.done span{color:var(--mute);text-decoration:line-through}
#sideP .tk.done{animation:spGone .5s ease .55s forwards}
@keyframes spGone{to{opacity:0;transform:translateX(-12px)}}
#spTick{position:absolute;left:max(4vw,env(safe-area-inset-left));right:0;bottom:max(8px,env(safe-area-inset-bottom));height:36px;display:flex;align-items:center;gap:.6em;cursor:pointer;
 background:var(--card);border-radius:999px;padding:0 .7em;font-size:.8em}
#spTick .lb{flex:none;font-size:.78em;font-weight:700;color:#fff;background:#e3262d;border-radius:6px;padding:.05em .45em;direction:ltr}
#spTick .vp{flex:1;min-width:0;overflow:hidden;direction:ltr;-webkit-mask-image:linear-gradient(90deg,transparent,#000 8%,#000 92%,transparent);mask-image:linear-gradient(90deg,transparent,#000 8%,#000 92%,transparent)}
#spTick .tr{display:flex;width:max-content;animation:spTick var(--dur,60s) linear infinite}
#spTick .tr span{direction:rtl;white-space:nowrap;color:#e2dce9;padding:0 1.1em}
#spTick .tr em{font-style:normal;color:var(--acc);opacity:.6}
@keyframes spTick{from{transform:translateX(-50%)}to{transform:translateX(0)}}
@media (prefers-reduced-motion:reduce){#sideP{transition:none}#spTick .tr{animation-duration:calc(var(--dur,60s)*3)}}
`;
let H=null,on=false,busy=false,timers=[];
const el=(t,c,h)=>{const e=document.createElement(t);if(c)e.className=c;if(h!=null)e.textContent=h;return e};
const TABK='buddySideTab1';let tab='cal';try{tab=localStorage.getItem(TABK)==='tk'?'tk':'cal'}catch(_){}
function build(){
  const st=document.createElement('style');st.id='sideCss';st.textContent=css;document.head.append(st);
  const P=el('aside');P.id='sideP';P.setAttribute('aria-label','מידע של הבאדי');
  P.innerHTML='<div class="hd"><div style="min-width:0"><div class="t" id="spT"></div><div class="d" id="spD"></div></div>'+
   '<div class="wx" id="spWx" hidden><div class="n" id="spWxT"></div><div class="r" id="spWxS"></div></div></div>'+
   '<div class="tabs" role="tablist" id="spTabs"><button type="button" role="tab" id="tbCal" aria-controls="spCal"></button><button type="button" role="tab" id="tbTk" aria-controls="spTk"></button></div>'+
   '<div class="cards"><div class="cd" id="spCal" role="tabpanel"><div class="k" id="spCalK">היום</div><div id="spCalL"></div></div>'+
   '<div class="cd" id="spTk" role="tabpanel"><div class="k" id="spTkK">משימות</div><div id="spTkL"></div></div></div>'+
   '<div class="cd" id="spWk" role="button" tabindex="0" aria-label="תחזית לשבוע, נגיעה סוגרת"><div class="k">תחזית לשבוע</div><div id="spWkL"></div></div>'+
   '<div id="spTick" hidden role="button" tabindex="0" aria-label="כותרות ynet, נגיעה פותחת על הבאדי"><span class="lb">ynet</span><div class="vp"><div class="tr" id="spTickT"></div></div></div>';
  document.body.append(P);
  const tick=P.querySelector('#spTick'),openN=()=>{try{H.openNews()}catch(_){}};tick.addEventListener('click',openN);{const W=P.querySelector('#spWx'),WK=P.querySelector('#spWk');let wkT=0;
 /* Gal 2026-12-21: tap the weather = a week ahead (closes on tap or after 25 s, the schedule comes back) */
 const wk=on=>{clearTimeout(wkT);P.classList.toggle('wk',on);if(on){fillWk();wkT=setTimeout(()=>wk(false),25000)}};
 W.setAttribute('role','button');W.tabIndex=0;W.setAttribute('aria-label','מזג אוויר, נגיעה פותחת תחזית לשבוע');
 W.addEventListener('click',()=>wk(!P.classList.contains('wk')));WK.addEventListener('click',()=>wk(false));
 [W,WK].forEach(b=>b.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();b.click()}}))}tick.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();openN()}});
  P.querySelector('#tbCal').onclick=()=>setTab('cal');P.querySelector('#tbTk').onclick=()=>setTab('tk');
  P.querySelector('#spCalL').addEventListener('click',e=>{if(!e.target.closest('[data-seen]'))return;try{H&&H.malSeen&&H.malSeen()}catch(_){}calKey='';drawCal()});$('spTkL').addEventListener('click',e=>{const b=e.target.closest('.tk');if(!b||b.classList.contains('done'))return;b.classList.add('done');b.setAttribute('aria-pressed','true');
    const V=pv();setTimeout(()=>{try{V&&V.doneTask&&V.doneTask(b.dataset.t)}catch(_){}tkKey='';drawTasks(V)},1100)});
}
function setTab(t){tab=t;try{localStorage.setItem(TABK,t)}catch(_){}layout()}
const $=id=>document.getElementById(id);
const pv=()=>{try{return window.parent!==window&&window.parent.BuddyVoice}catch(_){return null}};
function gem(n){const H=['','ק','ר','ש','ת','תק','תר','תש','תת','תתק'],T=['','י','כ','ל','מ','נ','ס','ע','פ','צ'],U=['','א','ב','ג','ד','ה','ו','ז','ח','ט'];let r=H[Math.floor(n/100)]||'';n%=100;if(n===15)r+='טו';else if(n===16)r+='טז';else r+=T[Math.floor(n/10)]+U[n%10];return r.length>1?r.slice(0,-1)+'״'+r.slice(-1):r+'׳'}
/* Gal 2026-12-21: the Hebrew date in letters (י״א בטבת), not digits */
const hebDay=(d,o)=>{try{const ps=new Intl.DateTimeFormat('he-IL-u-ca-hebrew',{timeZone:'Asia/Jerusalem',day:'numeric',month:'long',...(o||{})}).formatToParts(d),g=t=>(ps.find(p=>p.type===t)||{}).value||'';return gem(+g('day'))+' '+g('month')}catch(_){return''}};
const pad=n=>String(n).padStart(2,'0');
const hm=ms=>{const d=new Date(ms);return pad(d.getHours())+':'+pad(d.getMinutes())};
function clock(){
  const d=new Date();$('spT').textContent=H&&H.ILT?H.ILT():pad(d.getHours())+':'+pad(d.getMinutes());
  let g='',h='';try{g=d.toLocaleDateString('he-IL',{timeZone:'Asia/Jerusalem',weekday:'long',day:'numeric',month:'long'})}catch(_){}
  h=hebDay(d);
  $('spD').textContent=g+(h?' · '+h:'');
}
/* short screens: one card at a time with tabs; tall screens: both cards */
/* Gal 2026-12-21: the schedule must always be on screen, never behind a tab: both cards, stacked, the schedule gets more room */
function layout(){const P=$('sideP');if(!P)return;P.classList.add('tall');$('spTabs').hidden=true;$('spCal').hidden=false;$('spTk').hidden=!nTk;P.classList.toggle('short',innerHeight<560)}
let calAt=0,calEv=null,calNone=false,newsAt=0,newsKey='',calKey='',tkKey='',nTk=0,nCal=0;
function fillWk(){const D=H&&H.wx(),L=(D&&D.days)||[],DN=['ראשון','שני','שלישי','רביעי','חמישי','שישי','שבת'],o=$('spWkL');o.textContent='';
 if(!L.length){const n=el('div');n.className='ev';n.textContent='התחזית עוד לא הגיעה';o.append(n);return}
 L.forEach((x,i)=>{const r=el('div');r.className='wd';const dt=new Date(x.d+'T12:00:00'),c=[[i===0?'מחר':DN[dt.getDay()],'dn'],[x.ic||'','ic'],[x.pp>=30?x.pp+'%☂':'','pp'],['\u2066'+x.mn+'°–'+x.mx+'°\u2069','tt']];
  c.forEach(([t,k])=>{const s=el('span');s.className=k;s.textContent=t;r.append(s)});o.append(r)})}
function fill(){
  if(!H)return;clock();
  try{const c=H.col();if(/^#/.test(c))$('sideP').style.setProperty('--acc',c)}catch(_){}
  const D=H.wx();
  if(D){$('spWxT').innerHTML='<span class="ic">'+(D.ic||'')+'</span>'+D.T+'°';$('spWxS').textContent='\u2066'+D.mn+'°–'+D.mx+'°\u2069'+(D.pp>=30?' · '+D.pp+'%☂':'');$('spWx').title=(H.city()||'')+(D.sky?' · '+D.sky:'')+(D.rainAt?' · גשם ב-'+D.rainAt:'');$('spWx').hidden=false}
  else $('spWx').hidden=true;
  const V=pv();
  if(V&&(V.sched||V.cal)&&Date.now()-calAt>30000){calAt=Date.now();/* Gal 2026-12-21: a new meeting showed on Pikoro but not here; ask every 30 s (the app keeps the list fresh, so this is cheap) */Promise.resolve(V.sched?V.sched():V.cal()).then(L=>{calEv=Array.isArray(L)?L:null;calNone=!calEv;drawCal()},()=>{calNone=true;drawCal()})}
  drawCal();drawTasks(V);layout();
  if(window.BuddyNews&&Date.now()-newsAt>10*6e4){newsAt=Date.now();window.BuddyNews.get().then(drawTick,()=>{})}
}
function drawTick(L){
  L=(L||[]).filter(x=>x&&x.t).slice(0,12);const k=L.map(x=>x.t).join('|');if(!L.length||k===newsKey)return;newsKey=k;
  const T=$('spTickT');T.textContent='';
  // moves left to right: the first headline sits on the right, so it is read first; two copies make the loop seamless
  const R=L.slice().reverse(),add=()=>{for(const x of R){const s=el('span');s.append(el('em',null,'● '),document.createTextNode(x.t));T.append(s)}};
  $('spTick').hidden=false;requestAnimationFrame(()=>{const vw=T.parentNode.getBoundingClientRect().width||600;let i=0;do{add();i++}while(T.scrollWidth<vw&&i<8);const n=T.children.length;for(let j=0;j<n;j++)T.append(T.children[j].cloneNode(true));
    T.style.setProperty('--dur',Math.round(T.scrollWidth/2/38)+'s')});
}
function drawCal(){
  const L=$('spCalL');
  if(!calEv){if(calNone&&calKey!=='none'){calKey='none';L.textContent='';L.append(el('div','mu','היומן לא מחובר'));$('tbCal').textContent='היום'}return}
  const n=Date.now(),de=k=>{const d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()+k);return+d};
  const isAll=e=>!!e.all||((+e.e-+e.s)%864e5===0&&new Date(+e.s).getHours()===0&&new Date(+e.s).getMinutes()===0);
  const ev=calEv.filter(e=>e&&+e.s&&+e.e),T=ev.filter(e=>!isAll(e)&&e.e>n&&e.s<de(1)).sort((a,b)=>a.s-b.s),W=ev.filter(e=>!isAll(e)&&e.s>=de(1)&&e.s<de(2)).sort((a,b)=>a.s-b.s),
    AT=ev.filter(e=>isAll(e)&&e.s<de(1)&&e.e>de(0)),AW=ev.filter(e=>isAll(e)&&e.s<de(2)&&e.e>de(1));
  const BV=pv(),bd=k=>{try{return(BV&&BV.bdays&&BV.bdays(k))||[]}catch(_){return[]}};
  /* packages that wait for pickup (pwa/packs.js) */const PK=(()=>{try{return((BV&&BV.packs&&BV.packs())||[]).filter(p=>p.st==='wait').slice(0,2).map(p=>'📦 '+(p.place||p.shop||'חבילה לאיסוף')+(p.shelf?' · '+p.shelf:''))}catch(_){return[]}})();
  let AL=null;try{AL=H&&H.mal&&H.mal()}catch(_){}const soon=T.find(e=>e.s>n&&e.s-n<=15*6e4),mins=soon?Math.max(1,Math.ceil((soon.s-n)/6e4)):0;
  const key=JSON.stringify([AL&&[AL.s,AL.t],soon&&[soon.s,mins],T.map(e=>[e.s,e.t,e.s<=n]),W.map(e=>[e.s,e.t]),AT.map(e=>e.t),AW.map(e=>e.t),bd(0),bd(1),PK]);if(key===calKey)return;calKey=key;
  L.textContent='';nCal=T.length;$('tbCal').textContent='היום'+(T.length?' · '+T.length:'');
  const chips=[...PK,...bd(0).map(x=>'🎈 '+x.n),...AT.map(x=>x.t||'כל היום')];if(chips.length){const w=el('div','ad');for(const c of chips)w.append(el('span',null,c));L.append(w)}
  if(!T.length)L.append(el('div','mu','אין עוד פגישות היום'));
  for(const e of T){const r=el('div','ev'+(e.s<=n?' now':''));r.append(el('b',null,e.s<=n?'עכשיו':hm(e.s)),el('span',null,e.t||'פגישה'));if(e===soon)r.append(el('em',null,'בעוד '+mins+' דק׳'));if(AL&&AL.s===+e.s&&AL.t===String(e.t||'פגישה').slice(0,70)){r.classList.add('al');const sb=el('button','seen','ראיתי');sb.type='button';sb.dataset.seen='1';r.append(sb)}const c=/^#[0-9a-f]{6}$/i.test(String(e.c||''))?e.c:'';if(c){const d=el('i');d.style.background=c;r.prepend(d)}else r.classList.add('nc');L.append(r)}
  /* Gal 2026-12-23: tomorrow's schedule shows too, as rows under its own header (today stays first; the card scrolls) */
  L.append(el('div','k tomk','מחר'));const tch=[...bd(1).map(x=>'🎈 '+x.n),...AW.map(x=>x.t||'כל היום')];if(tch.length){const w=el('div','ad');for(const c of tch)w.append(el('span',null,c));L.append(w)}
  if(!W.length)L.append(el('div','mu','אין פגישות מחר'));
  for(const e of W){const r=el('div','ev tm');r.append(el('b',null,hm(e.s)),el('span',null,e.t||'פגישה'));const c=/^#[0-9a-f]{6}$/i.test(String(e.c||''))?e.c:'';if(c){const d=el('i');d.style.background=c;r.prepend(d)}else r.classList.add('nc');L.append(r)}
}
function drawTasks(V){let L=[];try{L=(V&&V.tasks&&V.tasks())||[]}catch(_){}nTk=L.length;$('tbTk').textContent='משימות'+(L.length?' · '+L.length:'');
  const key=L.map(x=>x.t).join('|');if(key===tkKey)return;tkKey=key;
  const T=$('spTkL');T.textContent='';for(const x of L){const b=el('button','tk');b.type='button';b.dataset.t=x.t;b.setAttribute('aria-pressed','false');b.setAttribute('aria-label','לסמן כבוצע: '+x.t);b.append(el('i'),el('span',null,x.t));T.append(b)}}
function want(){const w=innerWidth,h=innerHeight||1,a=w/h,pw=w-Math.min(h*.94,w*.56);return on?(a>=LEAVE&&pw>=MINP*.9):(a>=ENTER&&pw>=MINP)}
// the walk: FLIP from the old spot, a few little hops on the way, eyes looking where it goes
function walk(toSide){
  const B=document.querySelector('.buddy');if(!B){document.body.classList.toggle('side',toSide);return}
  timers.forEach(clearTimeout);timers=[];busy=true;
  const a=B.getBoundingClientRect();
  if(!toSide)document.body.classList.remove('arrived');
  document.body.classList.toggle('side',toSide);
  const b=B.getBoundingClientRect();
  const dx=(a.left+a.width/2)-(b.left+b.width/2),dy=(a.top+a.height/2)-(b.top+b.height/2),s=a.width/(b.width||1);
  const reduce=matchMedia('(prefers-reduced-motion:reduce)').matches;
  const dir=dx<0?-1:1; // -1: moving right
  const look=()=>{try{H.lookAt(233-dir*170,240)}catch(_){}};look();
  const done=()=>{busy=false;if(toSide){document.body.classList.add('arrived');try{H.lookAt(60,250);H.hop(8)}catch(_){};fill()}};
  if(reduce||Math.abs(dx)<4){done();return}
  const K=[],N=4;for(let i=0;i<=N*2;i++){const f=i/(N*2),k=1-f,hopY=i%2?-Math.min(26,b.height*.06):0;
    K.push({transform:`translate(${dx*k}px,${dy*k+hopY}px) scale(${1+(s-1)*k},${(1+(s-1)*k)*(i%2?1.02:.97)})`,offset:f})}
  K[K.length-1].transform='none';
  const an=B.animate(K,{duration:1400,easing:'linear'});
  for(let t=250;t<1400;t+=300)timers.push(setTimeout(look,t));
  an.onfinish=done;an.oncancel=()=>{busy=false};
}
function check(){if(!H)return;const w=want();if(w!==on){on=w;walk(on)}}
let glance=0;
function tick(){if(on&&!busy){fill();
  // now and then the buddy glances over at its panel, like checking the time
  if(Date.now()>glance){glance=Date.now()+25e3+Math.random()*35e3;try{if(H.idle())H.lookAt(40,200+Math.random()*80)}catch(_){}}}}
function start(){
  H=window.__simSide;if(!H){setTimeout(start,300);return}
  build();clock();check();
  addEventListener('resize',()=>{clearTimeout(start.rz);start.rz=setTimeout(()=>{check();layout()},180)});
  addEventListener('orientationchange',()=>setTimeout(check,350));
  setInterval(tick,5000);setInterval(()=>{if(on)clock()},1000);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();
