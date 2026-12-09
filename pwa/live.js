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
    if(now-v.at>90e3||v.at<t0-90e3)continue;
    const base={from:slotOf(v.from),name:nameOf(v.from)};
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
window.BuddyLive={post,names};
})();
