/* Desk buddy live room (web-app thread).
   Every buddy is a live room: what my buddy does to a friend's buddy reaches the friend's phone right away.
   - Out: the buddy screen (sim.html) posts {buddy:'out',k,to:'p'|'f'} for visits, invites, hugs, pats, faces, hearts.
     We write them to the group's 'live' collection (Supabase, through window.claude.use('db')).
   - In: new 'live' events and new 'msgs' for me are passed to the buddy screen as {buddy:'in',...}, so a visit
     shows the friend's buddy arriving, a poop lands on the screen, a message pops up, and so on.
   Slots: the first friend in the app's people() list is 'p', the second is 'f' (same as the app). */
(function(){
'use strict';
const SEEN='buddyLiveSeen1';
const first=!localStorage.getItem(SEEN);
let seen;try{seen=new Set(JSON.parse(localStorage.getItem(SEEN)||'[]'))}catch(e){seen=new Set()}
const save=()=>{try{localStorage.setItem(SEEN,JSON.stringify([...seen].slice(-500)))}catch(e){}};
const t0=Date.now();
const App=()=>window.BuddyApp;
const frame=()=>{const f=document.getElementById('simFrame');return f&&!f.hidden&&f.contentWindow?f:null};
let q=[],loaded=false;
function post(o){q.push(o);flush()}
function flush(){const f=frame();if(!f||!loaded)return;const Q=q.splice(0);for(const o of Q){try{f.contentWindow.postMessage({buddy:'in',...o},location.origin)}catch(e){}}}
function people(){try{return App().people()||[]}catch(e){return[]}}
function slotOf(uid){const i=people().findIndex(p=>p.id===uid);return i===1?'f':'p'}
function uidOf(slot){const P=people();return(slot==='f'?P[1]:P[0])||null}
function nameOf(uid){const p=people().find(x=>x.id===uid);return(p&&p.n)||'חבר/ה'}
let DB=null,ME=null,REAL=false;

const toast=t=>{const s=document.getElementById('saved');if(s)s.textContent=t};
function names(){const P=people();post({k:'names',p:P[0]&&P[0].n,f:P[1]&&P[1].n,real:REAL})}

/* ---- out: buddy screen -> group ---- */
addEventListener('message',async e=>{const f=frame();if(!f||e.source!==f.contentWindow)return;const d=e.data;if(!d||d.buddy!=='out'||!DB||!REAL)return;
  try{
    if(d.k==='heart'){App().send(['all'],'heart');return}
    const p=uidOf(d.to);if(!p)return;
    await DB.collection('live').add({from:ME,to:[p.id],k:d.k,face:d.face||null,at:Date.now()});
  }catch(err){console.warn('live out',err)}});

/* ---- in: group -> buddy screen ---- */
function onLive(docs){const now=Date.now();
  for(const x of docs){const id='L'+x.id,v=x.data();if(seen.has(id))continue;seen.add(id);
    if(!v||v.from===ME||!Array.isArray(v.to)||!(v.to.includes(ME)||v.to.includes('all')))continue;
    if(v.k!=='graffiti'&&v.k!=='grafClean'&&(now-v.at>90e3||v.at<t0-90e3))continue;
    const base={from:slotOf(v.from),name:nameOf(v.from)};
    if(v.k==='graffiti'){if(now-v.at<24*3600e3&&typeof v.img==='string')post({...base,k:'graffiti',img:v.img});continue}
    if(v.k==='grafClean'){if(now-v.at<3600e3)toast(base.name+' ניקה/תה את הגרפיטי שלך 🧽');continue}
    if(v.k==='visit')post({...base,k:'visit'});          // their buddy comes to my screen
    else if(v.k==='invite')post({...base,k:'goVisit'});  // they called mine over: mine goes to them
    else if(['hug','pat','face'].includes(v.k))post({...base,k:v.k,face:v.face});
  }
  save()}
const FOODTXT=m=>'🍽️ אוכל ב-'+(m.time||'')+'?'+(m.text?' '+m.text:'');
function onMsgs(docs){const now=Date.now();
  for(const x of docs){const id='M'+x.id,m=x.data();if(seen.has(id))continue;seen.add(id);
    if(!m||m.from===ME||!Array.isArray(m.to)||!(m.to.includes(ME)||m.to.includes('all')))continue;
    const age=now-m.at;if(age>(first?2*60e3:30*60e3))continue;
    const base={from:slotOf(m.from),name:nameOf(m.from)};
    switch(m.kind){
      case 'poop':post({...base,k:'poop'});break;
      case 'heart':post({...base,k:'heart'});break;
      case 'hug':post({...base,k:'hug'});break;
      case 'five':post({...base,k:'five'});break;
      case 'img':if(typeof m.img==='string'&&/^data:image\//.test(m.img))post({...base,k:'msg',img:m.img});break;
      case 'food':post({...base,k:'msg',t:FOODTXT(m)});break;
      case 'text':case 'quick':post({...base,k:'msg',t:m.text||''});break;
      case 'voice':break; // voice.js plays these
      default:if(m.text)post({...base,k:'msg',t:m.text});
    }
  }
  save()}

async function start(){
  const f=document.getElementById('simFrame');
  if(f){f.addEventListener('load',()=>{loaded=true;setTimeout(()=>{names();flush()},800)});if(f.contentDocument&&f.contentDocument.readyState==='complete'&&f.src)loaded=true}
  try{DB=await window.claude.use('db');const U=await window.claude.use('user');ME=U&&await U.id()}catch(e){}
  if(!DB||!ME)return;
  DB.collection('members').onSnapshot(s=>{const was=REAL;REAL=s.size>1;if(REAL!==was)names()},()=>{});
  DB.collection('live').orderBy('at','desc').limit(30).onSnapshot(s=>onLive(s.docs),()=>{});
  DB.collection('msgs').orderBy('at','desc').limit(30).onSnapshot(s=>onMsgs(s.docs),()=>{});
  setInterval(names,30e3);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();

/* ---- graffiti: draw on a friend's buddy screen (Gal) ---- */
const COLS=['#ff4f8b','#ffd34d','#79c8ff','#b6f27a','#c7a6ff','#ffffff'];
function openDraw(friend){
  const ov=document.createElement('div');ov.setAttribute('role','dialog');ov.setAttribute('aria-label','ציור גרפיטי');
  ov.style.cssText='position:fixed;inset:0;z-index:100;background:rgba(10,9,14,.96);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:max(16px,env(safe-area-inset-top)) 16px max(16px,env(safe-area-inset-bottom));color:#f4f1f8;font-family:inherit;direction:rtl';
  const h=document.createElement('div');h.style.cssText='font-size:20px;font-weight:600;text-align:center';h.textContent='גרפיטי על המסך של '+friend.n;
  const sub=document.createElement('div');sub.style.cssText='font-size:14px;color:#a9a1b5;text-align:center;margin-top:-8px';sub.textContent='מה שתצייר/י יופיע ברקע אצלו/ה, עד שישפשף/תשפשף';
  const size=Math.min(window.innerWidth-40,window.innerHeight-300,380);
  const cv=document.createElement('canvas');cv.width=cv.height=466;cv.style.cssText=`width:${size}px;height:${size}px;border-radius:50%;background:#000;touch-action:none;box-shadow:0 0 0 6px #2a2733`;
  const cx=cv.getContext('2d');cx.lineCap='round';cx.lineJoin='round';let col=COLS[0],w=14,drawing=false,last=null,dirty=false;
  const pos=e=>{const r=cv.getBoundingClientRect();return[(e.clientX-r.left)/r.width*466,(e.clientY-r.top)/r.height*466]};
  cv.addEventListener('pointerdown',e=>{drawing=true;cv.setPointerCapture(e.pointerId);last=pos(e);cx.fillStyle=col;cx.beginPath();cx.arc(last[0],last[1],w/2,0,7);cx.fill();dirty=true});
  cv.addEventListener('pointermove',e=>{if(!drawing)return;const p=pos(e);cx.strokeStyle=col;cx.lineWidth=w;cx.beginPath();cx.moveTo(last[0],last[1]);cx.lineTo(p[0],p[1]);cx.stroke();last=p});
  const up=()=>{drawing=false};cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);
  const row=document.createElement('div');row.style.cssText='display:flex;gap:10px;align-items:center;flex-wrap:wrap;justify-content:center';
  const sw=[];for(const c of COLS){const b=document.createElement('button');b.type='button';b.setAttribute('aria-label','צבע');b.style.cssText=`width:40px;height:40px;min-height:0;padding:0;border-radius:50%;background:${c};border:3px solid ${c===col?'#fff':'transparent'}`;b.onclick=()=>{col=c;sw.forEach(x=>x.style.borderColor='transparent');b.style.borderColor='#fff'};sw.push(b);row.append(b)}
  const thick=document.createElement('button');thick.type='button';thick.textContent='עבה';thick.onclick=()=>{w=w===14?30:14;thick.textContent=w===14?'עבה':'דק'};
  const btn=(t,css)=>{const b=document.createElement('button');b.type='button';b.textContent=t;b.style.cssText='min-height:48px;padding:8px 20px;border-radius:24px;font:inherit;font-size:16px;'+(css||'border:1px solid #3a3644;background:#1c1a22;color:#f4f1f8');return b};
  thick.style.cssText='min-height:40px;padding:4px 14px;border-radius:20px;border:1px solid #3a3644;background:#1c1a22;color:#f4f1f8;font:inherit';row.append(thick);
  const acts=document.createElement('div');acts.style.cssText='display:flex;gap:10px';
  const cancel=btn('ביטול'),clear=btn('מחיקה'),send=btn('שליחה','border:0;background:#ff4f8b;color:#fff;font-weight:700');
  cancel.onclick=()=>ov.remove();clear.onclick=()=>{cx.clearRect(0,0,466,466);dirty=false};
  send.onclick=async()=>{if(!dirty){toast('קודם מציירים משהו');return}send.disabled=true;
    try{await DB.collection('live').add({from:ME,to:[friend.id],k:'graffiti',img:cv.toDataURL('image/png'),at:Date.now()});toast('הגרפיטי נשלח ל'+friend.n+' 🎨');ov.remove()}
    catch(e){send.disabled=false;toast('לא הצלחתי לשלוח')}};
  acts.append(cancel,clear,send);ov.append(h,sub,cv,row,acts);document.body.append(ov)}
// a "גרפיטי" button next to hug / pat / come-over in the send sheet, when one friend is picked
function addGrafBtn(){const bx=document.querySelector('#shBody .bact');if(!bx||bx.querySelector('[data-graf]')||!REAL)return;
  const ref=bx.querySelector('[data-bto]');const slot=ref?ref.dataset.bto:'p';const fr=uidOf(slot);if(!fr)return;
  const b=document.createElement('button');b.type='button';b.dataset.graf='1';b.append(Object.assign(document.createElement('span'),{textContent:'🎨'}),'גרפיטי');
  b.addEventListener('click',e=>{e.stopPropagation();const sh=document.getElementById('sheet');try{sh.close('sent')}catch(_){}openDraw(fr)});bx.append(b)}
document.addEventListener('DOMContentLoaded',()=>{const body=document.getElementById('shBody');if(body)new MutationObserver(addGrafBtn).observe(body,{childList:true,subtree:true})});
window.BuddyLive={post,names,openDraw};
})();
