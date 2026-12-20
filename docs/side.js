/* Side mode (Gal 2026-12-13, wide-screen thread): whenever the buddy's screen has spare width at the side
   (phone turned sideways, iPad/computer buddy screen, any wide window), the buddy hops over to the right
   and shows its info in a clear panel on its left: clock and date, weather, next meetings, what is playing, ynet.
   Only inside the embedded buddy (sim.html?embed=1). The sim exposes a small hook: window.__simSide. */
(function(){
'use strict';
if(!/[?&]embed=1/.test(location.search))return;
const ENTER=1.3,LEAVE=1.18,MINP=250; // aspect to enter / leave, smallest useful panel width (px)
const css=`
body.embed .buddy{will-change:transform}
body.embed.side{--bw:min(94vh,58vw)}
body.embed.side .stage{justify-content:flex-end;padding-right:max(2.5vw,env(safe-area-inset-right))}
body.embed.side .buddy{width:var(--bw)}
#sideP{position:fixed;z-index:3;top:0;bottom:0;left:0;right:calc(var(--bw,0px) + max(2.5vw,env(safe-area-inset-right)) + 3vw);
 display:flex;flex-direction:column;justify-content:center;gap:clamp(8px,2.4vh,18px);
 padding:max(12px,env(safe-area-inset-top)) 0 max(12px,env(safe-area-inset-bottom)) max(4vw,env(safe-area-inset-left));
 color:#f3eff7;font:400 clamp(14px,4vmin,22px)/1.35 Rubik,system-ui,-apple-system,sans-serif;direction:rtl;text-align:right;
 visibility:hidden;opacity:0;transform:translateX(-18px);transition:opacity .5s,transform .5s,visibility 0s .5s;overflow:hidden;pointer-events:none}
body.side.arrived #sideP{visibility:visible;opacity:1;transform:none;transition:opacity .7s,transform .7s;pointer-events:auto}
#sideP .clk .t{font:600 clamp(44px,17vmin,128px)/1 Rubik,system-ui,sans-serif;direction:ltr;text-align:right;font-variant-numeric:tabular-nums;letter-spacing:.01em}
#sideP .clk .d{color:#c9c1d4;margin-top:.3em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#sideP .clk .h{color:#ffd88a;font-size:.86em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#sideP .row{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,190px),1fr));gap:clamp(8px,2vh,14px)}
#sideP .cd{background:rgba(255,255,255,.055);border:1px solid rgba(255,255,255,.08);border-radius:18px;padding:.55em .8em;min-width:0}
#sideP .cd[hidden]{display:none}
#sideP .k{font-size:.72em;color:var(--acc,#9ff3e1);letter-spacing:.02em;margin-bottom:.15em}
#sideP .big{font-size:1.5em;font-weight:600;line-height:1.1;direction:ltr;text-align:right;display:flex;gap:.3em;justify-content:flex-end;align-items:center}
#sideP .s{color:#c9c1d4;font-size:.86em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#sideP .ev{display:flex;gap:.5em;white-space:nowrap;overflow:hidden}
#sideP .ev b{font-weight:600;direction:ltr;font-variant-numeric:tabular-nums;flex:none}
#sideP .ev span{overflow:hidden;text-overflow:ellipsis}
#sideP .ev .cdot{flex:none;width:.55em;height:.55em;border-radius:50%;align-self:center}/* calendar colour, Gal 2026-12-13 */
@media (min-height:431px){#sideP #spCal{grid-column:1/-1}}#sideP .sh{font-size:.72em;color:#c9c1d4;margin-top:.25em}#sideP .ev.now b{color:var(--acc,#9ff3e1)}
#sideP .ad{display:flex;flex-wrap:wrap;gap:.3em;margin:.15em 0 .25em}#sideP .ad span{font-size:.78em;background:rgba(255,216,138,.14);color:#ffd88a;border-radius:999px;padding:.1em .6em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
#sideP .tm{display:flex;gap:.45em;flex-wrap:wrap;color:#c9c1d4;font-size:.8em;margin-top:.1em}#sideP .tm .ev{font-size:1em}
/* Gal 2026-12-20: weather card compact and clear: big temp + icon, one short line, next days on one line */
#sideP .wxr{display:flex;align-items:center;gap:.5em;direction:rtl}#sideP .wxr .big{font-size:1.15em;flex:none}#sideP .wxr .s{flex:1;min-width:0;font-size:.8em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#sideP #spWx .k{display:none}
#sideP .days{display:flex;gap:.6em;margin-top:.3em;font-size:.76em;color:#c9c1d4;white-space:nowrap;overflow:hidden}#sideP .days div{flex:none}#sideP .days b{color:#f3eff7;font-weight:500}
#sideP #spTk{cursor:pointer}#sideP #spTk .k{display:flex;justify-content:space-between}#sideP .tk{display:flex;gap:.45em;align-items:baseline;white-space:nowrap;overflow:hidden;font-size:.92em}#sideP .tk i{flex:none;width:.6em;height:.6em;border:1.5px solid var(--acc,#9ff3e1);border-radius:3px;display:inline-block}#sideP .tk span{overflow:hidden;text-overflow:ellipsis}#sideP #spTk.open .tk{white-space:normal}
#sideP .nw{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
#sideP button.cd{all:unset;box-sizing:border-box;display:block;background:rgba(255,255,255,.055);border:1px solid rgba(255,255,255,.08);border-radius:18px;padding:.55em .8em;cursor:pointer;min-width:0}
#sideP button.cd:focus-visible{outline:2px solid var(--acc,#9ff3e1)}
@media (max-height:430px){#sideP .h{display:none}#sideP .nw{-webkit-line-clamp:1}#sideP:has(#spCal:not([hidden])) #spNews{display:none}}
@media (prefers-reduced-motion:reduce){#sideP{transition:none}}
`;
let H=null,on=false,busy=false,timers=[];
const el=(t,c,h)=>{const e=document.createElement(t);if(c)e.className=c;if(h!=null)e.textContent=h;return e};
function build(){
  const st=document.createElement('style');st.id='sideCss';st.textContent=css;document.head.append(st);
  const P=el('aside');P.id='sideP';P.setAttribute('aria-label','מידע של הבאדי');
  P.innerHTML='<div class="clk"><div class="t" id="spT"></div><div class="d" id="spD"></div><div class="h" id="spH"></div></div>'+
   '<div class="row"><div class="cd" id="spWx"><div class="k">מזג אוויר</div><div class="wxr"><div class="big" id="spWxT"></div><div class="s" id="spWxS"></div></div><div class="days" id="spWxD" hidden></div></div>'+
   '<div class="cd" id="spTk" hidden role="button" tabindex="0" aria-expanded="false"><div class="k"><span id="spTkH">המשימות שלך</span><span id="spTkM"></span></div><div id="spTkL"></div></div>'+
   '<div class="cd" id="spCal" hidden><div class="k">הלוז שלך</div><div id="spCalL"></div></div></div>'+
   '<div class="cd" id="spMus" hidden><div class="k" id="spMusK">מנגן עכשיו</div><div class="s" id="spMusT" style="color:#f3eff7"></div></div>'+
   '<button class="cd" id="spNews" type="button" hidden aria-label="לפתוח את החדשות על הבאדי"><div class="k">ynet</div><div class="nw" id="spNewsT"></div></button>';
  document.body.append(P);
  P.querySelector('#spNews').addEventListener('click',()=>{try{H.openNews()}catch(_){}});
  const tk=P.querySelector('#spTk');tk.addEventListener('click',tkToggle);tk.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();tkToggle()}});
}
const $=id=>document.getElementById(id);
const pad=n=>String(n).padStart(2,'0');
const hm=ms=>{const d=new Date(ms);return pad(d.getHours())+':'+pad(d.getMinutes())};
function clock(){
  const d=new Date();$('spT').textContent=H&&H.ILT?H.ILT():pad(d.getHours())+':'+pad(d.getMinutes());
  try{$('spD').textContent=d.toLocaleDateString('he-IL',{timeZone:'Asia/Jerusalem',weekday:'long',day:'numeric',month:'long'})}catch(_){}
  try{$('spH').textContent=new Intl.DateTimeFormat('he-IL-u-ca-hebrew',{timeZone:'Asia/Jerusalem',day:'numeric',month:'long'}).format(d)}catch(_){}
}
let calAt=0,calEv=null,calNone=false,newsAt=0;
function fill(){
  if(!H)return;clock();
  try{const c=H.col();if(/^#/.test(c))document.body.style.setProperty('--acc',c)}catch(_){}
  // weather (the sim fetches it for its own info screen)
  const D=H.wx();
  if(D){$('spWxT').textContent='';const ic=el('span',null,D.ic),t=el('span',null,D.T+'°');$('spWxT').append(t,ic);
    /* Gal 2026-12-20 (again): smaller still, one line for today */$('spWxS').textContent='\u2066'+D.mn+'°–'+D.mx+'°\u2069'+(D.rainAt?' · גשם ב-'+D.rainAt:D.pp>=30?' · גשם '+D.pp+'%':'')+' · '+D.sky;
    $('spWx').title=H.city()||'';
    /* Gal 2026-12-20: today in detail (above), the next days small */
    const DD=$('spWxD'),ds=Array.isArray(D.days)?D.days:[];DD.hidden=!ds.length;DD.textContent='';for(const x of ds){const c=el('div'),dt=new Date(x.d+'T12:00:00');let dn='';try{dn=dt.toLocaleDateString('he-IL',{weekday:'short'}).replace(/^יום\s*/,'')}catch(_){}c.append(el('b',null,dn),document.createTextNode(' '+(x.ic||'')+' \u2066'+x.mx+'°\u2069'));c.title=x.mx+'°/'+x.mn+'°'+(x.pp>=40?' · גשם '+x.pp+'%':'');DD.append(c)}}
  else{$('spWxT').textContent='--°';$('spWxS').textContent='בודק מזג אוויר...'}
  // calendar: the app's voice module reads Google Calendar (only when Gal connected it)
  const V=(()=>{try{return window.parent!==window&&window.parent.BuddyVoice}catch(_){return null}})();
  if(V&&(V.sched||V.cal)&&Date.now()-calAt>5*6e4){calAt=Date.now();Promise.resolve(V.sched?V.sched():V.cal()).then(L=>{calEv=Array.isArray(L)?L:null;calNone=!calEv;drawCal()},()=>{calNone=true;drawCal()})}
  drawCal();drawTasks(V);
  // music (radio / Spotify), sent to the sim by the host page
  const m=window.__L2&&window.__L2.mus;
  $('spMus').hidden=!m;if(m){$('spMusK').textContent=m.src==='radio'?'רדיו':'מנגן עכשיו';$('spMusT').textContent=m.title+(m.artist?' · '+m.artist:'')}
  // news: top ynet headline
  if(window.BuddyNews&&Date.now()-newsAt>10*6e4){newsAt=Date.now();window.BuddyNews.get().then(L=>{if(L&&L[0]){$('spNewsT').textContent=L[0].t;$('spNews').hidden=false}},()=>{})}
}
function drawCal(){
  const box=$('spCal');if(!calEv){box.hidden=!calNone;if(calNone){$('spCalL').textContent='';$('spCalL').append(el('div','s','היומן לא מחובר, או שלא הצלחתי לקרוא אותו'))}return}
  /* Gal 2026-12-20: all-day events too, and a cleaner layout: today in full (all-day chips, then what is still ahead), tomorrow short */
  const n=Date.now(),de=k=>{const d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()+k);return+d};
  const isAll=e=>!!e.all||((+e.e-+e.s)%864e5===0&&new Date(+e.s).getHours()===0&&new Date(+e.s).getMinutes()===0);
  const ev=calEv.filter(e=>e&&+e.s&&+e.e),T=ev.filter(e=>!isAll(e)&&e.e>n&&e.s<de(1)).sort((a,b)=>a.s-b.s),W=ev.filter(e=>!isAll(e)&&e.s>=de(1)&&e.s<de(2)).sort((a,b)=>a.s-b.s),
    AT=ev.filter(e=>isAll(e)&&e.s<de(1)&&e.e>de(0)),AW=ev.filter(e=>isAll(e)&&e.s<de(2)&&e.e>de(1));
  const L=$('spCalL');L.textContent='';box.hidden=false;
  const BV=(()=>{try{return window.parent!==window&&window.parent.BuddyVoice}catch(_){return null}})(),bd=k=>{try{return(BV&&BV.bdays&&BV.bdays(k))||[]}catch(_){return[]}};
  const chips=(A,k)=>{const b=bd(k);if(!A.length&&!b.length)return;const w=el('div','ad');for(const x of b)w.append(el('span',null,'🎈 '+(x.heb?'יום הולדת עברי ל':'יום הולדת ל')+x.n));for(const x of A){const c=el('span',null,x.t||'כל היום');const cc=/^#[0-9a-f]{6}$/i.test(String(x.c||''))?x.c:'';if(cc){c.style.background=cc+'33';c.style.color='#fff'}w.append(c)}L.append(w)};
  const row=e=>{const r=el('div','ev'+(e.s<=n?' now':''));const c=/^#[0-9a-f]{6}$/i.test(String(e.c||''))?e.c:'';if(c){const d=el('i','cdot');d.style.background=c;r.append(d)}r.append(el('b',null,e.s<=n?'עכשיו':hm(e.s)),el('span',null,e.t||'פגישה'));return r};
  const wide=innerHeight>430;
  L.append(el('div','sh','היום'));chips(AT,0);if(!T.length)L.append(el('div','s',AT.length?'אין עוד פגישות':'אין עוד פגישות היום'));
  const mx=wide?4:3;for(const e of T.slice(0,mx))L.append(row(e));if(T.length>mx)L.append(el('div','s','ועוד '+(T.length-mx)));
  const tm=el('div','tm');tm.append(el('span',null,'מחר:'));
  if(!W.length&&!AW.length&&!bd(1).length)tm.append(el('span',null,'פנוי'));
  for(const x of bd(1))tm.append(el('span',null,'🎈 '+x.n));for(const x of AW)tm.append(el('span',null,x.t||'כל היום'));
  for(const e of W.slice(0,2)){const s2=el('span','ev');s2.append(el('b',null,hm(e.s)),el('span',null,e.t||'פגישה'));tm.append(s2)}if(W.length>2)tm.append(el('span',null,'+'+(W.length-2)));
  L.append(tm);
}

/* Gal 2026-12-20: my open tasks, short; a tap opens the full list */
let tkOpen=false,tkT=0;
function drawTasks(V){const box=$('spTk');if(!box)return;let L=[];try{L=(V&&V.tasks&&V.tasks())||[]}catch(_){}box.hidden=!L.length;if(!L.length)return;
  $('spTkH').textContent='המשימות שלך · '+L.length;const mx=tkOpen?8:2;$('spTkM').textContent=L.length>2?(tkOpen?'פחות ▴':'עוד '+(L.length-2)+' ▾'):'';
  const T=$('spTkL');T.textContent='';for(const x of L.slice(0,mx)){const r=el('div','tk');r.append(el('i'),el('span',null,x.t));T.append(r)}if(tkOpen&&L.length>mx)T.append(el('div','s','ועוד '+(L.length-mx)));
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
