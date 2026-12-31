/* One Pikoro, every screen a projection of it (brain thread, Gal 2026-12-14).
   The brain (brain/pikoro_brain.py, on Gal's server) writes docs coll 'brain' id '<owner>_<brain uid>':
     {v:1, at, mode:'awake'|'sleep'|'focus', end, acts:[{n,at,do,what,seed,dev,lead,...}]}
   This file, on the phone app (live.js gives it the db) and on buddy screens (screen.js), reads that doc every few
   seconds and passes it to the buddy (sim.html) as {buddy:'in',k:'brain'}. What the owner does on this screen
   (sim posts {buddy:'out',k:'brain',ev}) goes back to the brain in this device's own doc coll 'brainin'
   id '<owner>_<my uid>' = {owner, dev, at, ev:[last 12 events]}. No fresh brain doc (90 s) = the buddy lives alone again. */
(function(){
'use strict';
let H=null,timer=0,seenN=0,last=null,evN=0,EV=[],lastTap=0,busy=false;
const isApp=()=>!!(H&&H.app);
/* how this device shows on the server's screen */
const label=()=>{const u=navigator.userAgent;const t=/iPad|Macintosh.*Mobile/.test(u)||(/Macintosh/.test(u)&&navigator.maxTouchPoints>1)?'אייפד':/iPhone/.test(u)?'אייפון':/Android/.test(u)?'אנדרואיד':/Mac/.test(u)?'מק':/Windows/.test(u)?'מחשב':'דפדפן';return(isApp()?'אפליקציה':'מסך באדי')+' · '+t};
const frame=()=>{const f=H&&H.frame();return f&&f.contentWindow?f:null};
function post(o){const f=frame();if(!f)return;try{f.contentWindow.postMessage({buddy:'in',k:'brain',...o},location.origin)}catch(e){}}
async function poll(){if(!H||busy)return;const own=H.owner(),me=H.me();if(!own||!me)return;busy=true;
  try{const rows=await H.list(own);let best=null;for(const r of rows||[])if(r&&r.data&&(!best||r.at>best.at))best=r;
    const d=best&&best.data,fresh=!!(d&&Date.now()-(+d.at||0)<90e3);
    window.BuddyBrain.alive=fresh;window.BuddyBrain.at=d?+d.at:0;
    if(!fresh){if(last!==false){last=false;post({on:false})}return}
    last=true;
    const acts=(d.acts||[]).filter(a=>a&&+a.n>seenN&&Date.now()-(+a.at||0)<25e3&&a.dev!==me).map(a=>({...a,lead:a.lead?a.lead===me:isApp()}));
    for(const a of d.acts||[])if(a&&+a.n>seenN)seenN=+a.n;
    post({on:true,mode:d.mode||'awake',end:+d.end||0});
    /* habits, scenes and the plan carry 'go' (a few seconds ahead), so every screen starts them at the same moment */
    for(const a of acts){const w=(+a.go||0)-Date.now();if(w>0&&w<1e4)setTimeout(()=>post({on:true,acts:[a]}),w);else post({on:true,acts:[a]})}
  }catch(e){}finally{busy=false}}
async function send(ev,o){if(!H)return;const own=H.owner(),me=H.me();if(!own||!me)return;
  const now=Date.now();if(ev==='tap'){if(now-lastTap<2500)return;lastTap=now}
  EV.push({n:++evN+now,k:ev,at:now,...(o||{})});EV=EV.slice(-12);
  try{await H.put(own+'_'+me,{owner:own,dev:me,label:label(),at:now,ev:EV})}catch(e){}
  setTimeout(poll,1500)}
addEventListener('message',e=>{const f=frame();if(!f||e.source!==f.contentWindow)return;const d=e.data;if(!d||d.buddy!=='out'||d.k!=='brain')return;
  const o={};if(d.what)o.what=String(d.what).slice(0,12);if(d.end)o.end=+d.end||0;send(String(d.ev||'').slice(0,12),o)});
window.BuddyBrain={alive:false,at:0,
  /* host = {app:bool, frame:()=>iframe, owner:()=>uid, me:()=>uid, list:async owner=>[{id,data,at}], put:async (id,obj)=>{}} */
  attach(host){H=host;setTimeout(()=>send('hello'),3000);clearInterval(timer);timer=setInterval(()=>{if(!document.hidden)poll()},2500);setTimeout(poll,800)},
  kick:()=>setTimeout(poll,200),
  /* a question or request: the brain thinks (Gemini + all connections), this screen says the answer and does its part */
  async ask(q){if(!H||!window.BuddyBrain.alive||!H.get||!H.set)return null;const own=H.owner(),me=H.me();if(!own||!me)return null;
    const id=Date.now().toString(36)+Math.random().toString(36).slice(2,7);q=String(q).slice(0,600);
    /* signed with the vault key (only this buddy's own phone and paired screens hold it), so a friend in the group can't use the brain's connections */
    const vk=localStorage.getItem('buddyVaultK1');if(!vk||!crypto.subtle)return null;
    let sig='';try{const k=await crypto.subtle.importKey('raw',Uint8Array.from(atob(vk.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0)),{name:'HMAC',hash:'SHA-256'},false,['sign']);
      sig=btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign('HMAC',k,new TextEncoder().encode(id+'|'+q))))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')}catch(e){return null}
    await H.set('brainask',own+'_'+me,{owner:own,dev:me,label:label(),id,q,sig,at:Date.now()});
    const t0=Date.now();while(Date.now()-t0<20e3){await new Promise(z=>setTimeout(z,700));
      let d=null;try{d=await H.get('brainans','ans_'+own+'_'+me)}catch(e){}
      if(d&&d.id===id){if(d.none)return null;
        for(const x of(d.dev||[]).slice(0,6)){try{if(x&&window.__buddyRunTool)await window.__buddyRunTool(String(x.name),x.args||{})}catch(e){}}
        return d.say?{say:String(d.say),mood:d.mood||undefined,found:d.found&&d.found.text?{text:String(d.found.text).slice(0,900),links:(d.found.links||[]).slice(0,5)}:undefined}:null}}
    return null}};
document.addEventListener('visibilitychange',()=>{if(!document.hidden)setTimeout(poll,300)});
})();
