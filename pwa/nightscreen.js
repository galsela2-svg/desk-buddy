/* Daily screen-off hours (Gal 2026-12-22): from the hour picked in the app until the other one, Pikoro's screen is black and silent.
   A web page cannot cut the phone's power to the display. It covers everything in pure black (on OLED / AMOLED the pixels are really off)
   and the page keeps its wake lock, which is what lets it light up again by itself.
   Runs in index.html (only while Pikoro or the brain is full screen, never over the settings) and in buddy.html.
   Settings: buddyCfg1 {scrSch, scrOffAt, scrOnAt}. While dark window.__scrOff is true: the sim and voice.js stay silent; 'scroff' fires on each change. */
(function(){
'use strict';
const HOLD=2*60e3;let awakeU=0,box=null;window.__scrOff=false;
const mins=s=>{const m=/^(\d\d?):(\d\d)$/.exec(s||'');return m?m[1]*60+ +m[2]:-1};
const cfg=()=>{try{return JSON.parse(localStorage.getItem('buddyCfg1')||'{}')||{}}catch(_){return{}}};
function inHours(){const c=cfg();if(!c.scrSch)return false;const a=mins(c.scrOffAt||'18:00'),b=mins(c.scrOnAt||'07:00');if(a<0||b<0||a===b)return false;
  const d=new Date(),m=d.getHours()*60+d.getMinutes();return a<b?m>=a&&m<b:m>=a||m<b}
/* the app: only its full-screen parts. A buddy screen: always, except while its pairing or menu sheet is open */
function covers(){const b=document.body;if(document.getElementById('t-home'))return b.classList.contains('bfs')||b.classList.contains('bbrain');
  return ![...document.querySelectorAll('.sheet')].some(s=>!s.hidden)}
function touched(){awakeU=Math.max(awakeU,Date.now()+HOLD);tick()}
/* touches inside the buddy land in its frame, not here */
function watch(){for(const f of document.querySelectorAll('iframe'))try{const w=f.contentWindow;if(w&&w.document&&!w.__nightW){w.__nightW=1;w.addEventListener('pointerdown',touched,{capture:true,passive:true})}}catch(_){}}
function make(){box=document.createElement('div');box.id='nightBox';box.setAttribute('role','button');box.setAttribute('aria-label','המסך כבוי. נגיעה מדליקה אותו');
  box.style.cssText='position:fixed;inset:0;z-index:2147483647;background:#000;opacity:0;visibility:hidden;transition:opacity .9s ease,visibility 0s linear .9s;cursor:none;touch-action:none';
  /* the touch that lights the screen must not press what is under it: the cover stays until the finger is up */
  box.addEventListener('click',e=>{e.stopPropagation();touched()});document.body.append(box)}
function tick(){if(!document.body)return;watch();const off=inHours()&&covers()&&Date.now()>=awakeU;if(off===window.__scrOff)return;
  if(!box)make();window.__scrOff=off;box.style.transitionDelay=off?'0s,0s':'0s,.9s';box.style.transitionDuration=off?'.9s,0s':'.9s,0s';box.style.opacity=off?'1':'0';box.style.visibility=off?'visible':'hidden';
  dispatchEvent(new Event('scroff'))}
window.BuddyNight={wake(ms){awakeU=Math.max(awakeU,Date.now()+(ms||HOLD));tick()},get off(){return window.__scrOff}};
document.addEventListener('pointerdown',()=>{if(!window.__scrOff)touched()},true);
document.addEventListener('keydown',touched,true);
document.addEventListener('visibilitychange',tick);addEventListener('storage',tick);
const go=()=>{tick();setInterval(tick,5e3)};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',go);else go();
})();
