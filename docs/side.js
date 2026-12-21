/* Side mode (Gal 2026-12-13, wide-screen thread): whenever the buddy's screen has spare width at the side
   (phone turned sideways, iPad/computer buddy screen, any wide window), the buddy hops over to the right
   and shows its info in a clear panel on its left: clock and date, weather, next meetings, what is playing, ynet.
   Only inside the embedded buddy (sim.html?embed=1). The sim exposes a small hook: window.__simSide. */
(function(){
'use strict';
if(!/[?&]embed=1/.test(location.search))return;
const ENTER=1.3,LEAVE=1.18,MINP=250; // aspect to enter / leave, smallest useful panel width (px)
/* Gal 2026-12-21: the info half redesigned, simple and calm: no boxes, clear hierarchy (time, then today, then tasks),
   generous spacing, and ynet headlines running along the bottom from left to right, one after another. */
const css=`
body.embed .buddy{will-change:transform}
body.embed.side{--bw:min(94vh,58vw)}
body.embed.side .stage{justify-content:flex-end;padding-right:max(2.5vw,env(safe-area-inset-right))}
body.embed.side .buddy{width:var(--bw)}
#sideP{container-type:inline-size;--acc:#9ff3e1;--ink:#f3eff7;--mute:#a59eb2;--line:rgba(255,255,255,.08);
 position:fixed;z-index:3;top:0;bottom:0;left:0;right:calc(var(--bw,0px) + max(2.5vw,env(safe-area-inset-right)) + 2vw);
 display:flex;flex-direction:column;justify-content:center;gap:clamp(10px,3.2vh,30px);
 padding:max(14px,env(safe-area-inset-top)) 0 calc(max(10px,env(safe-area-inset-bottom)) + 2.6em) max(4.5vw,env(safe-area-inset-left));
 color:var(--ink);font:400 clamp(13px,3.7vmin,20px)/1.35 Rubik,system-ui,-apple-system,sans-serif;direction:rtl;text-align:right;
 visibility:hidden;opacity:0;transform:translateX(-18px);transition:opacity .5s,transform .5s,visibility 0s .5s;overflow:hidden;pointer-events:none}
body.side.arrived #sideP{visibility:visible;opacity:1;transform:none;transition:opacity .7s,transform .7s;pointer-events:auto}
#sideP [hidden]{display:none!important}
#sideP .hd{display:flex;align-items:center;justify-content:space-between;gap:1em}
#sideP .t{font:600 clamp(36px,min(14vmin,21cqi),112px)/1 Rubik,system-ui,sans-serif;direction:ltr;font-variant-numeric:tabular-nums;letter-spacing:-.01em}
#sideP .d{color:var(--mute);font-size:.82em;margin-top:.35em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#sideP .mus{color:var(--acc);font-size:.78em;margin-top:.2em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#sideP .wx{flex:none;text-align:left;direction:rtl}
#sideP .wx .n{font-size:1.7em;font-weight:500;line-height:1;direction:ltr;display:flex;gap:.25em;align-items:center;justify-content:flex-end}
#sideP .wx .n i{font-style:normal;font-size:.8em}
#sideP .wx .r{color:var(--mute);font-size:.74em;margin-top:.3em;direction:ltr;text-align:left;white-space:nowrap}
#sideP .cols{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr);gap:clamp(14px,4vw,40px);min-height:0}
#sideP .cols.one{grid-template-columns:minmax(0,1fr)}
#sideP .sec{min-width:0;overflow:hidden}
#sideP .k{font-size:.68em;font-weight:600;color:var(--acc);letter-spacing:.04em;margin-bottom:.5em;display:flex;justify-content:space-between;gap:.5em}
#sideP .k small{color:var(--mute);font-weight:400;font-size:1em}
#sideP .ev{display:flex;gap:.7em;align-items:baseline;white-space:nowrap;padding:.22em 0}
#sideP .ev b{flex:none;font-weight:500;direction:ltr;font-variant-numeric:tabular-nums;color:var(--mute);min-width:2.9em;text-align:right}
#sideP .ev span{overflow:hidden;text-overflow:ellipsis}
#sideP .ev.now b{color:var(--acc)}
#sideP .ev i{flex:none;width:.45em;height:.45em;border-radius:50%;align-self:center;margin-inline-start:-.2em}
#sideP .ad{display:flex;flex-wrap:wrap;gap:.35em;margin-bottom:.35em}
#sideP .ad span{font-size:.74em;color:#ffd88a;border:1px solid rgba(255,216,138,.35);border-radius:999px;padding:.05em .65em;white-space:nowrap;max-width:100%;overflow:hidden;text-overflow:ellipsis}
#sideP .mu{color:var(--mute);font-size:.8em;padding:.22em 0}
#sideP .tom{color:var(--mute);font-size:.76em;margin-top:.45em;padding-top:.45em;border-top:1px solid var(--line);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#sideP #spTk{cursor:pointer;-webkit-tap-highlight-color:transparent}
#sideP .tk{display:flex;gap:.6em;align-items:baseline;padding:.22em 0;white-space:nowrap}
#sideP .tk i{flex:none;width:.7em;height:.7em;border:1.5px solid var(--acc);border-radius:50%;opacity:.8;align-self:center}
#sideP .tk span{overflow:hidden;text-overflow:ellipsis}
#sideP #spTk.open .tk{white-space:normal}
#sideP #spTk:focus-visible{outline:2px solid var(--acc);outline-offset:4px;border-radius:8px}
#spTick{position:absolute;left:calc(max(4.5vw,env(safe-area-inset-left)) + 4.6em);right:0;bottom:max(8px,env(safe-area-inset-bottom));height:2.2em;display:flex;align-items:center;gap:.7em;cursor:pointer;
 border-top:1px solid var(--line);padding:0 max(4.5vw,env(safe-area-inset-left)) 0 0;font-size:.8em}
#spTick .lb{flex:none;font-size:.78em;font-weight:600;color:#fff;background:#e3262d;border-radius:5px;padding:.05em .45em;direction:ltr}
#spTick .vp{flex:1;min-width:0;overflow:hidden;direction:ltr;-webkit-mask-image:linear-gradient(90deg,transparent,#000 8%,#000 92%,transparent);mask-image:linear-gradient(90deg,transparent,#000 8%,#000 92%,transparent)}
#spTick .tr{display:flex;width:max-content;direction:ltr;animation:spTick var(--dur,60s) linear infinite}
#spTick .tr span{direction:rtl;white-space:nowrap;color:#ddd6e6;padding:0 1.1em}
#spTick .tr span+span::before{content:'';display:inline-block}
#spTick .tr em{font-style:normal;color:var(--acc);opacity:.6}
#spBrain{position:absolute;left:max(4.5vw,env(safe-area-inset-left));bottom:max(8px,env(safe-area-inset-bottom));height:2.2em;display:flex;align-items:center;gap:.35em;color:var(--mute);font-size:.74em;text-decoration:none;z-index:2;background:#000;padding-inline-end:.6em}
#spBrain:hover,#spBrain:focus-visible{color:var(--acc)}#spBrain b{font-weight:500}

@keyframes spTick{from{transform:translateX(-50%)}to{transform:translateX(0)}}
@media (min-height:521px){#sideP .cols{grid-template-columns:minmax(0,1fr);gap:clamp(18px,3.5vh,34px)}}
@media (max-height:430px){#sideP .t{font-size:clamp(36px,min(15vmin,20cqi),64px)}#sideP{gap:clamp(8px,2.6vh,16px)}}
@media (prefers-reduced-motion:reduce){#sideP{transition:none}#spTick .tr{animation-duration:calc(var(--dur,60s)*3)}}
`;
let H=null,on=false,busy=false,timers=[];
const el=(t,c,h)=>{const e=document.createElement(t);if(c)e.className=c;if(h!=null)e.textContent=h;return e};
function build(){
  const st=document.createElement('style');st.id='sideCss';st.textContent=css;document.head.append(st);
  const P=el('aside');P.id='sideP';P.setAttribute('aria-label','מידע של הבאדי');
  P.innerHTML='<div class="hd"><div style="min-width:0"><div class="t" id="spT"></div><div class="d" id="spD"></div><div class="mus" id="spMus" hidden></div></div>'+
   '<div class="wx" id="spWx"><div class="n" id="spWxT"></div><div class="r" id="spWxS"></div></div></div>'+
   '<div class="cols" id="spCols"><div class="sec" id="spCal" hidden><div class="k"><span>היום</span><small id="spCalM"></small></div><div id="spCalL"></div></div>'+
   '<div class="sec" id="spTk" hidden role="button" tabindex="0" aria-expanded="false"><div class="k"><span id="spTkH">משימות</span><small id="spTkM"></small></div><div id="spTkL"></div></div></div>'+
   '<a id="spBrain" href="http://localhost:8790/" target="_top" title="המוח של פיקורו (עובד בטלפון השרת)"><span aria-hidden="true">◎</span><b>המוח</b></a>'+
   '<div id="spTick" hidden role="button" tabindex="0" aria-label="כותרות ynet, נגיעה פותחת על הבאדי"><span class="lb">ynet</span><div class="vp"><div class="tr" id="spTickT"></div></div></div>';
  document.body.append(P);
  const tick=P.querySelector('#spTick'),openN=()=>{try{H.openNews()}catch(_){}};tick.addEventListener('click',openN);tick.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();openN()}});
  const tk=P.querySelector('#spTk');tk.addEventListener('click',tkToggle);tk.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();tkToggle()}});
}
const $=id=>document.getElementById(id);
const pad=n=>String(n).padStart(2,'0');
const hm=ms=>{const d=new Date(ms);return pad(d.getHours())+':'+pad(d.getMinutes())};
function clock(){
  const d=new Date();$('spT').textContent=H&&H.ILT?H.ILT():pad(d.getHours())+':'+pad(d.getMinutes());
  let g='',h='';try{g=d.toLocaleDateString('he-IL',{timeZone:'Asia/Jerusalem',weekday:'long',day:'numeric',month:'long'})}catch(_){}
  try{h=new Intl.DateTimeFormat('he-IL-u-ca-hebrew',{timeZone:'Asia/Jerusalem',day:'numeric',month:'long'}).format(d)}catch(_){}
  $('spD').textContent=g+(h?' · '+h:'');
}
let calAt=0,calEv=null,calNone=false,newsAt=0,newsKey='';
function fill(){
  if(!H)return;clock();
  try{const c=H.col();if(/^#/.test(c))$('sideP').style.setProperty('--acc',c)}catch(_){}
  const D=H.wx();
  if(D){$('spWxT').textContent='';$('spWxT').append(el('span',null,D.T+'°'),el('i',null,D.ic||''));
    $('spWxS').textContent='\u2066'+D.mn+'°–'+D.mx+'°\u2069'+(D.rainAt?' · גשם '+D.rainAt:D.pp>=30?' · '+D.pp+'% גשם':'');$('spWx').title=(H.city()||'')+(D.sky?' · '+D.sky:'');$('spWx').hidden=false}
  else $('spWx').hidden=true;
  const V=(()=>{try{return window.parent!==window&&window.parent.BuddyVoice}catch(_){return null}})();
  if(V&&(V.sched||V.cal)&&Date.now()-calAt>5*6e4){calAt=Date.now();Promise.resolve(V.sched?V.sched():V.cal()).then(L=>{calEv=Array.isArray(L)?L:null;calNone=!calEv;drawCal()},()=>{calNone=true;drawCal()})}
  drawCal();drawTasks(V);
  $('spCols').classList.toggle('one',$('spCal').hidden||$('spTk').hidden);
  const m=window.__L2&&window.__L2.mus;
  $('spMus').hidden=!m;if(m)$('spMus').textContent=(m.src==='radio'?'רדיו · ':'♪ ')+m.title+(m.artist?' · '+m.artist:'');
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
  const box=$('spCal'),L=$('spCalL');
  if(!calEv){box.hidden=!calNone;if(calNone){L.textContent='';L.append(el('div','mu','היומן לא מחובר'));$('spCalM').textContent=''}return}
  const n=Date.now(),de=k=>{const d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()+k);return+d};
  const isAll=e=>!!e.all||((+e.e-+e.s)%864e5===0&&new Date(+e.s).getHours()===0&&new Date(+e.s).getMinutes()===0);
  const ev=calEv.filter(e=>e&&+e.s&&+e.e),T=ev.filter(e=>!isAll(e)&&e.e>n&&e.s<de(1)).sort((a,b)=>a.s-b.s),W=ev.filter(e=>!isAll(e)&&e.s>=de(1)&&e.s<de(2)).sort((a,b)=>a.s-b.s),
    AT=ev.filter(e=>isAll(e)&&e.s<de(1)&&e.e>de(0)),AW=ev.filter(e=>isAll(e)&&e.s<de(2)&&e.e>de(1));
  const BV=(()=>{try{return window.parent!==window&&window.parent.BuddyVoice}catch(_){return null}})(),bd=k=>{try{return(BV&&BV.bdays&&BV.bdays(k))||[]}catch(_){return[]}};
  L.textContent='';box.hidden=false;
  const chips=[...bd(0).map(x=>'🎈 '+x.n),...AT.map(x=>x.t||'כל היום')];if(chips.length){const w=el('div','ad');for(const c of chips)w.append(el('span',null,c));L.append(w)}
  const mx=innerHeight>520?5:3;
  if(!T.length)L.append(el('div','mu','אין עוד פגישות היום'));
  for(const e of T.slice(0,mx)){const r=el('div','ev'+(e.s<=n?' now':''));r.append(el('b',null,e.s<=n?'עכשיו':hm(e.s)),el('span',null,e.t||'פגישה'));const c=/^#[0-9a-f]{6}$/i.test(String(e.c||''))?e.c:'';if(c){const d=el('i');d.style.background=c;r.append(d)}L.append(r)}
  $('spCalM').textContent=T.length>mx?'ועוד '+(T.length-mx):'';
  const tm=[...bd(1).map(x=>'🎈 '+x.n),...AW.map(x=>x.t||'כל היום'),...W.slice(0,2).map(e=>'\u2066'+hm(e.s)+'\u2069 '+(e.t||'פגישה'))];
  L.append(el('div','tom','מחר: '+(tm.length?tm.join(' · ')+(W.length>2?' · +'+(W.length-2):''):'פנוי')));
}
let tkOpen=false,tkT=0;
function drawTasks(V){const box=$('spTk');if(!box)return;let L=[];try{L=(V&&V.tasks&&V.tasks())||[]}catch(_){}box.hidden=!L.length;if(!L.length)return;
  const base=innerHeight>520?4:2,mx=tkOpen?8:base;$('spTkH').textContent='משימות · '+L.length;$('spTkM').textContent=L.length>base?(tkOpen?'פחות':'הכל'):'';
  const T=$('spTkL');T.textContent='';for(const x of L.slice(0,mx)){const r=el('div','tk');r.append(el('i'),el('span',null,x.t));T.append(r)}if(tkOpen&&L.length>mx)T.append(el('div','mu','ועוד '+(L.length-mx)));
  box.classList.toggle('open',tkOpen);box.setAttribute('aria-expanded',String(tkOpen))}
function tkToggle(){tkOpen=!tkOpen;clearTimeout(tkT);if(tkOpen)tkT=setTimeout(()=>{tkOpen=false;fill()},25000);fill()}
function want(){const w=innerWidth,h=innerHeight||1,a=w/h,pw=w-Math.min(h*.94,w*.58);return on?(a>=LEAVE&&pw>=MINP*.9):(a>=ENTER&&pw>=MINP)}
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
  addEventListener('resize',()=>{clearTimeout(start.rz);start.rz=setTimeout(check,180)});
  addEventListener('orientationchange',()=>setTimeout(check,350));
  setInterval(tick,5000);setInterval(()=>{if(on)clock()},1000);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();
