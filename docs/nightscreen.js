/* Daily screen-off hours (Gal 2026-12-22): from the hour picked in the app until the other one, Pikoro's screen is black and silent.
   A web page cannot cut the phone's power to the display. It covers everything in pure black (on OLED / AMOLED the pixels are really off)
   and the page keeps its wake lock, which is what lets it light up again by itself.
   Runs in index.html (only while Pikoro or the brain is full screen, never over the settings) and in buddy.html.
   End of day (Gal 2026-12-24): 'סוף יום' in the long-press menu makes this one screen black until the next 07:00, so nobody left in the
   office sees him. Kept in localStorage buddyEod1 (end time), which is never synced, so the other screens go on. A touch, an alarm or a
   reminder doesn't light it; only a finger held down for 5 seconds does.
   Settings: buddyCfg1 {scrSch, scrOffAt, scrOnAt}. While dark window.__scrOff is true: the sim and voice.js stay silent; 'scroff' fires on each change. */
(function(){
'use strict';
const HOLD=2*60e3;let awakeU=0,box=null,started=false;window.__scrOff=false;
const mins=s=>{const m=/^(\d\d?):(\d\d)$/.exec(s||'');return m?m[1]*60+ +m[2]:-1};
const cfg=()=>{try{return JSON.parse(localStorage.getItem('buddyCfg1')||'{}')||{}}catch(_){return{}}};
function inHours(){const c=cfg();if(!c.scrSch)return false;const a=mins(c.scrOffAt||'18:00'),b=mins(c.scrOnAt||'07:00');if(a<0||b<0||a===b)return false;
  const d=new Date(),m=d.getHours()*60+d.getMinutes();return a<b?m>=a&&m<b:m>=a||m<b}
/* the app: only its full-screen parts. A buddy screen: always, except while its pairing or menu sheet is open */
function covers(){const b=document.body;if(document.getElementById('t-home'))return b.classList.contains('bfs')||b.classList.contains('bbrain');
  return ![...document.querySelectorAll('.sheet')].some(s=>!s.hidden)}
const EK='buddyEod1',EHOLD=5000;let holdT=0;
function eodOn(){try{const u=+localStorage.getItem(EK)||0;if(!u)return false;if(Date.now()<u)return true;localStorage.removeItem(EK)}catch(_){}return false}
function eodStart(){const d=new Date();d.setHours(7,0,0,0);if(d<=new Date())d.setDate(d.getDate()+1);try{localStorage.setItem(EK,String(+d))}catch(_){return}
  try{window.BuddyRadio&&window.BuddyRadio.stop()}catch(_){}
  tick();const p=document.createElement('div');p.style.cssText='position:absolute;inset:0;display:grid;place-content:center;padding:24px;text-align:center;direction:rtl;color:#8f879c;font:400 18px/1.6 Rubik,system-ui,sans-serif;transition:opacity 1s';
  p.textContent='לילה טוב. אחזור ב-7 בבוקר. כדי להדליק קודם: להחזיק אצבע 5 שניות על המסך.';box.append(p);setTimeout(()=>{p.style.opacity='0'},4500);setTimeout(()=>p.remove(),5600)}
function eodEnd(){try{localStorage.removeItem(EK)}catch(_){}awakeU=Math.max(awakeU,Date.now()+HOLD);tick()}
function touched(){if(eodOn())return;awakeU=Math.max(awakeU,Date.now()+HOLD);tick()}
/* touches inside the buddy land in its frame, not here */
function watch(){for(const f of document.querySelectorAll('iframe'))try{const w=f.contentWindow;if(w&&w.document&&!w.__nightW){w.__nightW=1;w.addEventListener('pointerdown',touched,{capture:true,passive:true})}}catch(_){}}
function make(){box=document.createElement('div');box.id='nightBox';box.setAttribute('role','button');box.setAttribute('aria-label','המסך כבוי. נגיעה מדליקה אותו');
  box.style.cssText='position:fixed;inset:0;z-index:2147483647;background:#000;opacity:0;visibility:hidden;transition:opacity .9s ease,visibility 0s linear .9s;cursor:none;touch-action:none';
  /* the touch that lights the screen must not press what is under it: the cover stays until the finger is up */
  box.addEventListener('click',e=>{e.stopPropagation();touched()});
  box.addEventListener('pointerdown',()=>{clearTimeout(holdT);if(eodOn())holdT=setTimeout(eodEnd,EHOLD)});
  ['pointerup','pointercancel','pointerleave'].forEach(k=>box.addEventListener(k,()=>clearTimeout(holdT)));
  box.addEventListener('contextmenu',e=>e.preventDefault());document.documentElement.append(box)}
function tick(){const eod=eodOn();if(!eod&&!document.body)return;watch();const off=eod||inHours()&&covers()&&Date.now()>=awakeU;if(off===window.__scrOff)return;
  if(!box)make();window.__scrOff=off;box.style.transitionDelay=off?'0s,0s':'0s,.9s';box.style.transitionDuration=off?(started?'.9s,0s':'0s,0s'):'.9s,0s';box.style.opacity=off?'1':'0';box.style.visibility=off?'visible':'hidden';
  dispatchEvent(new Event('scroff'))}
window.BuddyNight={eodStart,eodEnd,get eod(){return eodOn()},wake(ms){awakeU=Math.max(awakeU,Date.now()+(ms||HOLD));tick()},get off(){return window.__scrOff}};
document.addEventListener('pointerdown',()=>{if(!window.__scrOff)touched()},true);
document.addEventListener('keydown',touched,true);
document.addEventListener('visibilitychange',tick);addEventListener('storage',tick);
addEventListener('message',e=>{if(e.origin!==location.origin||!e.data||e.data.buddy!=='eod')return;if([...document.querySelectorAll('iframe')].some(f=>f.contentWindow===e.source))eodStart()});
tick();/* a page that reloads by itself at night must not flash him */
const go=()=>{tick();started=true;setInterval(tick,5e3)};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',go);else go();
})();
