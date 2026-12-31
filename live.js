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
/* looks (Gal): each buddy's real colours, so friends see my ring colour, my body colour and my eyes */
const LOOK={};window.__looks=LOOK;
function myLook(){let c={};try{c=JSON.parse(localStorage.getItem('buddyCfg1')||'{}')||{}}catch(e){}
  const hx=v=>/^#[0-9a-f]{6}$/i.test(v||'')?v:'';return{eye:hx(c.eye)||'#7fe3ff',ring:hx(c.msgRing)||hx(c.eye)||'#ffd34d',st:String(c.eyeStyle||'soft').slice(0,20),shape:String(c.blobShape||'classic').slice(0,20)}}
let lastLook='';
/* Gal 2026-12-14: now playing on the phone's Spotify -> docs 'music/<me>' so the buddy screens show it too (screen.js) */
window.BuddyLiveMusic=m=>{if(!DB||!ME||!REAL)return;const t=s=>String(s||'').slice(0,60);DB.doc('music/'+ME).set({on:m&&m.on?1:0,title:t(m&&m.title),artist:t(m&&m.artist),bpm:+(m&&m.bpm)||0,until:+(m&&m.until)||0,at:Date.now()}).catch(()=>{})};
function pubLook(){if(!DB||!ME)return;const L=myLook(),k=JSON.stringify(L);if(k===lastLook)return;lastLook=k;DB.doc('look/'+ME).set({...L,at:Date.now()}).catch(()=>{lastLook=''})}
function lookOf(uid){const L=LOOK[uid]||{};return{c:L.ring||'',body:L.eye||'',shape:L.shape||''}}

const toast=t=>{const s=document.getElementById('saved');if(s)s.textContent=t};
function names(){const P=people();post({k:'names',p:P[0]&&P[0].n,f:P[1]&&P[1].n,real:REAL})}

/* ---- out: buddy screen -> group ---- */
addEventListener('message',async e=>{const f=frame();if(!f||e.source!==f.contentWindow)return;const d=e.data;if(!d||d.buddy!=='out'||!DB||!REAL)return;
  try{
    if(d.k==='heart'){App().send(['all'],'heart');return}
    if(d.k==='state'){await DB.doc('state/'+ME).set({mode:String(d.mode||'').slice(0,12),face:String(d.face||'').slice(0,12),at:Date.now()});return} /* watch mirror */
    const p=uidOf(d.to);if(!p)return;
    await DB.collection('live').add({from:ME,to:[p.id],k:d.k,face:d.face||null,at:Date.now()});
  }catch(err){console.warn('live out',err)}});

/* ---- in: group -> buddy screen ---- */
function onLive(docs){const now=Date.now();
  for(const x of docs){const id='L'+x.id,v=x.data();if(seen.has(id))continue;seen.add(id);
    if(!v||v.from===ME||!Array.isArray(v.to)||!(v.to.includes(ME)||v.to.includes('all')))continue;
    if(v.k!=='graffiti'&&v.k!=='grafClean'&&(now-v.at>90e3||v.at<t0-90e3))continue;
    const base={from:slotOf(v.from),name:nameOf(v.from),...lookOf(v.from)};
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
    const base={from:slotOf(m.from),name:nameOf(m.from),...lookOf(m.from)};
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
  DB.collection('msgs').orderBy('at','desc').limit(30).onSnapshot(s=>{onMsgs(s.docs);MSGS=s.docs.map(d=>({id:d.id,...d.data()})).filter(m=>m&&Array.isArray(m.to));foodCheck()},()=>{});
  /* SMS codes (pwa/otp.js): only my own code, decrypted with my own key */
  DB.collection('otp').onSnapshot(s=>{for(const d of s.docs)if(d.id===ME+'_pk'&&window.BuddyOtp)window.BuddyOtp.packs(d.data());else if(!/_pk$/.test(d.id)&&window.BuddyOtp)window.BuddyOtp.open(d.data()).then(o=>{if(o)post({k:'otp',code:o.code,src:o.from})},()=>{})},()=>{});
  DB.collection('acts').orderBy('at','desc').limit(300).onSnapshot(s=>{ACTS=s.docs.map(d=>d.data()).filter(Boolean);foodCheck()},()=>{});
  setInterval(foodCheck,30e3);
  setInterval(names,30e3);
  DB.collection('look').onSnapshot(s=>{for(const d of s.docs){const v=d.data();if(v)LOOK[d.id]=v}try{App().renderFriends()}catch(e){}},()=>{});
  /* one Pikoro on every screen: the brain on Gal's server (pwa/brain.js) */
  if(window.BuddyBrain)window.BuddyBrain.attach({app:true,frame:()=>document.getElementById('simFrame'),owner:()=>ME,me:()=>ME,
    list:async own=>{const s=await DB.collection('brain').get();return s.docs.filter(d=>d.id.startsWith(own+'_')).map(d=>{const v=d.data()||{};return{id:d.id,data:v,at:+v.at||0}})},
    put:(id,obj)=>DB.doc('brainin/'+id).set(obj),set:(c,id,obj)=>DB.doc(c+'/'+id).set(obj),get:async(c,id)=>{const d=await DB.doc(c+'/'+id).get();return d.exists?d.data():null}});
  pubLook();setInterval(pubLook,5e3);addEventListener('storage',e=>{if(e.key==='buddyCfg1')pubLook()});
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

/* ---- food invites (Gal): pick a time in 5-minute steps; friend answers yes / no / another time; inviter can accept the other time ---- */
const pad=n=>String(n).padStart(2,'0'),toHM=m=>pad(Math.floor(m/60)%24)+':'+pad(m%60),toMin=t=>+t.slice(0,2)*60+ +t.slice(3);
const nowMin=()=>{const d=new Date();return d.getHours()*60+d.getMinutes()};
function stepper(init,onChange){const w=document.createElement('div');w.style.cssText='display:flex;align-items:center;justify-content:center;gap:12px;margin:8px 0';let v=init;
  const b=t=>{const x=document.createElement('button');x.type='button';x.textContent=t;x.style.cssText='min-width:52px;min-height:48px;border-radius:24px;font-size:20px;font-weight:700';return x};
  const minus=b('−5'),plus=b('+5'),lab=document.createElement('b');lab.style.cssText='font-size:30px;min-width:96px;text-align:center;direction:ltr;font-variant-numeric:tabular-nums';
  const set=n=>{v=((n%1440)+1440)%1440;lab.textContent=toHM(v);onChange&&onChange(toHM(v))};
  let hold=null;const rep=(d)=>{set(v+d);hold=setTimeout(()=>{hold=setInterval(()=>set(v+d),110)},400)},stop=()=>{clearTimeout(hold);clearInterval(hold)};
  for(const[x,d]of[[minus,-5],[plus,5]]){x.addEventListener('pointerdown',e=>{e.preventDefault();rep(d)});['pointerup','pointerleave','pointercancel'].forEach(t=>x.addEventListener(t,stop))}
  w.append(plus,lab,minus);set(v);return{el:w,get:()=>toHM(v)}}
const defTime=()=>{const n=nowMin()+15;return Math.ceil(n/5)*5};
// 1) sender: a 5-minute time stepper in the "אוכל?" sheet (sets the app's time by clicking a hidden time chip)
function enhanceFoodSheet(){const B=document.getElementById('shBody');const chips=B&&B.querySelector('.chips [data-time]');if(!chips||B.querySelector('#foodStep'))return;
  const row=chips.parentNode;const hid=document.createElement('div');hid.hidden=true;const hb=document.createElement('button');hb.type='button';hid.append(hb);
  const st=stepper(defTime(),t=>{hb.dataset.time=t;hb.click();row.querySelectorAll('button').forEach(x=>x.classList.toggle('on',x.dataset.time===t))});st.el.id='foodStep';
  row.addEventListener('click',e=>{const c=e.target.closest('[data-time]');if(!c||c===hb)return;const t=c.dataset.time==='עכשיו'?toHM(Math.ceil(nowMin()/5)*5):c.dataset.time;setTimeout(()=>{hb.dataset.time=t;hb.click();st.el.querySelector('b').textContent=t},0)});
  row.after(st.el,hid);hb.dataset.time=st.get();hb.click()}
document.addEventListener('DOMContentLoaded',()=>{const body=document.getElementById('shBody');if(body)new MutationObserver(enhanceFoodSheet).observe(body,{childList:true,subtree:true})});
// 2+3) answer cards
let MSGS=[],ACTS=[];const answered=new Set();
const card=document.createElement('div');card.id='foodAsk';card.setAttribute('role','dialog');
card.style.cssText='position:fixed;left:12px;right:12px;bottom:calc(16px + env(safe-area-inset-bottom));z-index:60;max-width:460px;margin:0 auto;background:#1c1a22;color:#f4f1f8;border:1px solid #3a3644;border-radius:22px;padding:16px;box-shadow:0 12px 40px rgba(0,0,0,.5);direction:rtl;display:none';
document.addEventListener('DOMContentLoaded',()=>document.body.append(card));
const btn=(t,hot)=>{const b=document.createElement('button');b.type='button';b.textContent=t;b.style.cssText='flex:1;min-height:48px;border-radius:24px;font:inherit;font-size:16px;'+(hot?'border:0;background:#3dd68c;color:#10231a;font-weight:700':'border:1px solid #3a3644;background:#26232e;color:#f4f1f8');return b};
async function setAct(mid,v,time){const at=Date.now();try{await DB.doc(`acts/${mid}_${ME}_food`).set(time?{mid,uid:ME,k:'food',v,time,at}:{mid,uid:ME,k:'food',v,at})}catch(e){toast('לא הצלחתי לשלוח')}}
function showCard(key,build){if(card.style.display==='block'&&card.dataset.key===key)return;card.dataset.key=key;card.textContent='';build(card);card.style.display='block'}
function hideCard(){card.style.display='none';card.textContent='';card.dataset.key=''}
function foodCheck(){if(!REAL||!ME){hideCard();return}const now=Date.now(),today=new Date().toDateString();
  const mine=a=>a.uid===ME&&a.k==='food';
  for(const m of MSGS){if(m.kind!=='food'||new Date(m.at).toDateString()!==today||!/^\d\d:\d\d$/.test(m.time||''))continue;
    if(nowMin()>toMin(m.time)+60)continue;const A=ACTS.filter(a=>a.mid===m.id&&a.k==='food');const myA=A.find(mine);
    // friend invited me and I haven't answered
    if(m.from!==ME&&(m.to.includes(ME)||m.to.includes('all'))&&!myA&&!answered.has(m.id)){
      const who=nameOf(m.from);showCard('in'+m.id,c=>{const h=document.createElement('div');h.style.cssText='font-size:18px;font-weight:600;margin-bottom:4px';h.textContent=`🍽️ ${who} מזמין/ה אותך לאכול ב-${m.time}`;c.append(h);
        if(m.text){const t=document.createElement('div');t.style.cssText='color:#a9a1b5;margin-bottom:8px';t.textContent=m.text;c.append(t)}
        const r=document.createElement('div');r.style.cssText='display:flex;gap:8px;margin-top:10px';const y=btn('כן, בא/ה!',true),n=btn('לא הפעם'),o=btn('שעה אחרת');r.append(y,n,o);c.append(r);
        y.onclick=()=>{answered.add(m.id);setAct(m.id,'yes');hideCard();toast('אמרת כן! 🍽️')};
        n.onclick=()=>{answered.add(m.id);setAct(m.id,'no');hideCard();toast('התשובה נשלחה')};
        o.onclick=()=>{r.remove();const s=stepper(Math.max(toMin(m.time)+15,defTime()));c.append(s.el);const r2=document.createElement('div');r2.style.cssText='display:flex;gap:8px';const go=btn('להציע את השעה',true),bk=btn('ביטול');r2.append(go,bk);c.append(r2);
          bk.onclick=()=>{answered.add(m.id);hideCard();setTimeout(()=>{answered.delete(m.id);foodCheck()},400)};
          go.onclick=()=>{answered.add(m.id);setAct(m.id,'other',s.get());hideCard();toast('הצעת '+s.get())}}});return}
    // I invited; a friend suggested another time and I haven't agreed to it
    if(m.from===ME){const o=A.filter(a=>a.uid!==ME&&a.v==='other'&&a.time&&a.at>(myA?myA.at:0)).sort((a,b)=>b.at-a.at)[0];
      if(o&&!answered.has(m.id+o.at)){const who=nameOf(o.uid);showCard('ct'+m.id+o.at,c=>{const h=document.createElement('div');h.style.cssText='font-size:18px;font-weight:600';h.textContent=`🍽️ ${who} מציע/ה ${o.time} במקום ${m.time}`;c.append(h);
        const r=document.createElement('div');r.style.cssText='display:flex;gap:8px;margin-top:12px';const y=btn('מתאים לי',true),n=btn('לא מתאים');r.append(y,n);c.append(r);
        y.onclick=()=>{answered.add(m.id+o.at);setAct(m.id,'yes',o.time);hideCard();toast('קבעתם: אוכל ב-'+o.time+' 🍽️')};
        n.onclick=()=>{answered.add(m.id+o.at);setAct(m.id,'no');hideCard();toast('התשובה נשלחה')}});return}}
    // I suggested another time and the inviter accepted it: I'm in
    if(myA&&myA.v==='other'&&myA.time){const inv=A.find(a=>a.uid===m.from&&a.v==='yes'&&a.time===myA.time);if(inv&&!answered.has('c'+m.id)){answered.add('c'+m.id);setAct(m.id,'yes',myA.time);toast(nameOf(m.from)+' אישר/ה: אוכלים ב-'+myA.time+' 🍽️')}}
  }
  hideCard()}
window.BuddyFood={check:foodCheck};
window.BuddyLive={post,names,openDraw};
})();
