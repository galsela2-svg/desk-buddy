/* Desk buddy server link.
   Gives the app the same small database API it had inside Claude (window.claude.use('db') / ('user')),
   backed by Supabase: anonymous sign-in, one friends group per phone, live updates.
   Also adds a "my friends group" card (invite link, join with code) to the friends settings page. */
(function(){
'use strict';
const CFG=window.BUDDY_SERVER||{};
const GKEY='buddyGroup1';
const LS={get(k){try{return localStorage.getItem(k)}catch(e){return null}},set(k,v){try{localStorage.setItem(k,v)}catch(e){}}};
const myName=()=>{try{const c=JSON.parse(LS.get('buddyCfg1')||'{}');return (c.ownerName||'').trim()||(c.name?('הבעלים של '+c.name):'')}catch(e){return''}};
let sb=null,uid=null,grp=null,chan=null,state='starting',lastErr='';
const queries=new Set();
const listeners=new Set();
function emit(){listeners.forEach(f=>{try{f()}catch(e){}})}

const ready=(async()=>{
  if(!window.supabase||!CFG.url||!CFG.key){state='off';return false}
  sb=window.supabase.createClient(CFG.url,CFG.key,{auth:{persistSession:true,autoRefreshToken:true,storageKey:'buddy-auth'}});
  try{
    let {data:{session}}=await sb.auth.getSession();
    if(!session){const r=await sb.auth.signInAnonymously();if(r.error)throw r.error;session=r.data.session}
    uid=session.user.id;
    const u=new URL(location.href),join=(u.searchParams.get('join')||'').trim().toUpperCase();
    if(join){u.searchParams.delete('join');history.replaceState(history.state,'',u.pathname+u.search+u.hash);
      const r=await sb.rpc('join_group',{g:join,my_name:myName()});if(!r.error&&r.data){grp=join;LS.set(GKEY,grp);sessionStorage.setItem('buddyJustJoined','1')}}
    if(!grp)grp=LS.get(GKEY);
    if(grp){const r=await sb.from('group_members').select('user_id').eq('grp',grp).eq('user_id',uid).maybeSingle();if(r.error||!r.data)grp=null}
    if(!grp){const r=await sb.rpc('create_group',{my_name:myName()});if(r.error)throw r.error;grp=r.data;LS.set(GKEY,grp)}
    await sb.from('group_members').update({name:myName()}).eq('grp',grp).eq('user_id',uid);
    listen();state='on';emit();
    sb.rpc('cleanup_old').then(()=>{},()=>{});
    return true;
  }catch(e){lastErr=(e&&e.message)||String(e);state='error';console.warn('buddy server:',lastErr);emit();return false}
})();

function listen(){
  const timers={};
  const bump=c=>{clearTimeout(timers[c||'*']);timers[c||'*']=setTimeout(()=>queries.forEach(q=>{if(!c||q.c===c)q.run()}),150)};
  chan=sb.channel('grp-'+grp)
    .on('postgres_changes',{event:'*',schema:'public',table:'docs',filter:'grp=eq.'+grp},p=>bump((p.new&&p.new.coll)||(p.old&&p.old.coll)))
    .on('postgres_changes',{event:'*',schema:'public',table:'group_members',filter:'grp=eq.'+grp},()=>{emit();bump('members')})
    .subscribe();
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){bump();emit()}});
  addEventListener('online',()=>bump());
}

/* ---- push notifications ---- */
const standalone=()=>navigator.standalone===true||matchMedia('(display-mode: standalone)').matches;
const pushOk=()=>'serviceWorker'in navigator&&'PushManager'in window&&'Notification'in window;
function notify(o){if(!sb||!grp)return;sb.functions.invoke('notify',{body:{op:'send',grp,...o}}).then(()=>{},()=>{})}
const u8=b=>{const p='='.repeat((4-b.length%4)%4),r=atob((b+p).replace(/-/g,'+').replace(/_/g,'/'));return Uint8Array.from(r,c=>c.charCodeAt(0))};
async function savePush(sub){const j=sub.toJSON();await sb.from('push_subs').upsert({endpoint:j.endpoint,user_id:uid,grp,sub:j})}
async function enablePush(){await ready;if(!sb)throw new Error('no server');
  const perm=await Notification.requestPermission();if(perm!=='granted')return false;
  const r=await sb.functions.invoke('notify',{body:{op:'key'}});if(r.error||!r.data||!r.data.key)throw new Error('notify function missing');
  const reg=await navigator.serviceWorker.ready;let sub=await reg.pushManager.getSubscription();
  if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:u8(r.data.key)});
  await savePush(sub);return true}
ready.then(async ok=>{if(!ok||!pushOk()||Notification.permission!=='granted')return;try{const reg=await navigator.serviceWorker.ready;const sub=await reg.pushManager.getSubscription();if(sub)await savePush(sub)}catch(e){}});

/* ---- Firestore-like API used by the app ---- */
const snap=rows=>{const docs=rows.map(r=>({id:r.id,data:()=>r.data}));return{docs,size:docs.length,empty:!docs.length,forEach:f=>docs.forEach(f)}};
const rid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
async function put(c,id,obj){const at=typeof obj.at==='number'?Math.round(obj.at):Date.now();
  const r=await sb.from('docs').upsert({grp,coll:c,id,data:obj,at,created_by:uid,updated_at:new Date().toISOString()});if(r.error)throw r.error}
class Query{
  constructor(c,o={}){this.c=c;this.o=o}
  orderBy(f,dir){return new Query(this.c,{...this.o,ob:f,desc:dir==='desc'})}
  limit(n){return new Query(this.c,{...this.o,lim:n})}
  where(f,op,v){return new Query(this.c,{...this.o,w:[...(this.o.w||[]),[f,op,v]]})}
  async get(){let q=sb.from('docs').select('id,data,at').eq('grp',grp).eq('coll',this.c);
    for(const[f,op,v]of(this.o.w||[])){const col=f==='at'?'at':'data->>'+f;const m={'==':'eq','!=':'neq','<':'lt','<=':'lte','>':'gt','>=':'gte'}[op];if(m)q=q[m](col,v)}
    q=this.o.ob?(this.o.ob==='at'?q.order('at',{ascending:!this.o.desc}):q.order('data->>'+this.o.ob,{ascending:!this.o.desc})):q.order('at',{ascending:true});
    q=q.limit(this.o.lim||1000);const r=await q;if(r.error)throw r.error;return snap(r.data)}
  onSnapshot(cb,err){const self={c:this.c,dead:false,busy:false,again:false,run:async()=>{if(self.dead)return;if(self.busy){self.again=true;return}self.busy=true;
      try{const s=await this.get();if(!self.dead)cb(s)}catch(e){err&&err(e)}self.busy=false;if(self.again){self.again=false;self.run()}}};
    queries.add(self);self.run();return()=>{self.dead=true;queries.delete(self)}}
  async add(obj){const id=rid();await put(this.c,id,obj);
    if(this.c==='msgs')notify({to:obj.to,kind:obj.kind,text:obj.text});else if(this.c==='rounds')notify({to:['all'],kind:'round'});
    return{id}}
  doc(id){return new Doc(this.c,id)}
}
class Doc{
  constructor(c,id){this.c=c;this.id=id}
  async set(obj){await put(this.c,this.id,obj)}
  async update(obj){const r=await sb.from('docs').select('data').eq('grp',grp).eq('coll',this.c).eq('id',this.id).maybeSingle();await put(this.c,this.id,{...((r.data&&r.data.data)||{}),...obj})}
  async delete(){const r=await sb.from('docs').delete().eq('grp',grp).eq('coll',this.c).eq('id',this.id);if(r.error)throw r.error}
  async get(){const r=await sb.from('docs').select('data').eq('grp',grp).eq('coll',this.c).eq('id',this.id).maybeSingle();return{id:this.id,exists:!!r.data,data:()=>r.data&&r.data.data}}
}
const DB={collection:c=>new Query(c),doc:p=>{const i=p.indexOf('/');return new Doc(p.slice(0,i),p.slice(i+1))}};
const USER={id:async()=>uid,
  profiles:async ids=>{const r=await sb.from('group_members').select('user_id,name').eq('grp',grp);const o={};for(const m of(r.data||[]))if(!ids||ids.includes(m.user_id))o[m.user_id]={name:m.name||''};return o}};

window.claude=window.claude||{};
window.claude.use=async what=>{const ok=await ready;if(!ok)return null;return what==='db'?DB:what==='user'?USER:null};
window.BuddyServer={ready,get group(){return grp},get uid(){return uid},get client(){return sb},get state(){return state},on:f=>listeners.add(f),
  members:async()=>{if(!sb||!grp)return[];const r=await sb.from('group_members').select('user_id,name,joined_at').eq('grp',grp).order('joined_at');return r.data||[]},
  join:async code=>{await ready;code=String(code||'').trim().toUpperCase().replace(/[^A-Z0-9]/g,'');if(!code||!sb)return false;const r=await sb.rpc('join_group',{g:code,my_name:myName()});if(r.error||!r.data)return false;LS.set(GKEY,code);return true},
  inviteLink:()=>location.origin+location.pathname+'?join='+grp};

/* ---- "my friends group" card ---- */
function card(){
  const host=document.getElementById('s-friends');if(!host||document.getElementById('grpCard'))return;
  const el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e};
  const box=el('div','card');box.id='grpCard';box.style.marginBottom='16px';
  const head=el('div','it');const lb=el('div','lb','הקבוצה שלי');const sm=el('small');lb.append(sm);head.append(lb);
  const list=el('div','it');list.style.flexWrap='wrap';list.style.gap='8px';
  const inv=el('div','it');const il=el('div','lb','להזמין חבר');il.append(el('small','','שולחים לו קישור. הוא פותח אותו ב-Safari ושומר את האפליקציה במסך הבית.'));
  const ib=el('button','btn-hot','הזמנה');ib.type='button';inv.append(il,ib);
  const jn=el('div','it');const jl=el('label','lb','הצטרפות לקבוצה של חבר');jl.htmlFor='grpCode';jl.append(el('small','','מקלידים את הקוד שהחבר שלח'));
  const row=el('div');row.style.cssText='display:flex;gap:8px;align-items:center';
  const inp=el('input');inp.id='grpCode';inp.placeholder='קוד';inp.autocapitalize='characters';inp.autocomplete='off';inp.maxLength=12;
  inp.style.cssText='width:120px;font:inherit;font-size:16px;padding:10px 12px;border-radius:12px;border:1px solid var(--line);background:var(--card2);color:var(--ink);direction:ltr;text-align:center;letter-spacing:.1em';
  const jb=el('button','','הצטרפות');jb.type='button';row.append(inp,jb);jn.append(jl,row);
  const nt=el('div','it');const nl=el('div','lb','התראות לטלפון');const ns=el('small');nl.append(ns);const nb=el('button','','להפעיל');nb.type='button';nt.append(nl,nb);
  jn.style.borderBottom='0';box.append(head,list,inv,nt,jn);
  function drawPush(){nb.hidden=true;
    if(!pushOk()){ns.textContent=standalone()?'הטלפון הזה לא תומך בהתראות':'קודם שומרים את האפליקציה במסך הבית (שיתוף, הוסף למסך הבית) ופותחים משם';return}
    if(Notification.permission==='granted'){ns.textContent='פועלות ✓ כשחבר שולח לך משהו, תקבל/י התראה';return}
    if(Notification.permission==='denied'){ns.textContent='חסומות. אפשר להפעיל בהגדרות האייפון, תחת התראות';return}
    ns.textContent='כשחבר שולח לך משהו, הטלפון יודיע לך';nb.hidden=false}
  nb.onclick=async()=>{nb.disabled=true;try{const ok=await enablePush();toast(ok?'ההתראות פועלות!':'לא אושרו התראות')}catch(e){toast('השרת עוד לא מוכן להתראות')}nb.disabled=false;drawPush()};
  drawPush();
  host.insertBefore(box,host.firstChild);
  const toast=t=>{const s=document.getElementById('saved');if(s)s.textContent=t};
  async function draw(){
    if(state==='off'){sm.textContent='אין חיבור לשרת בגרסה הזו';return}
    if(state==='error'){sm.textContent='השרת עוד לא מוכן ('+lastErr.slice(0,80)+')';return}
    if(state!=='on'){sm.textContent='מתחבר...';return}
    const ms=await window.BuddyServer.members();sm.textContent='קוד הקבוצה: '+grp+' · '+ms.length+(ms.length===1?' חבר':' חברים');
    list.textContent='';for(const m of ms){const p=el('span','',(m.user_id===uid?'את/ה':(m.name||'חבר/ה')));p.style.cssText='background:var(--card2);border-radius:14px;padding:6px 12px;font-size:14px';list.append(p)}
    list.hidden=!ms.length}
  ib.onclick=async()=>{await ready;if(!grp)return;const url=window.BuddyServer.inviteLink();const text='בוא להצטרף לבאדים שלנו! קוד: '+grp;
    try{if(navigator.share){await navigator.share({title:'הבאדי שלי',text,url});return}}catch(e){if(e&&e.name==='AbortError')return}
    try{await navigator.clipboard.writeText(text+'\n'+url);toast('הקישור הועתק')}catch(e){prompt('הקישור:',url)}};
  jb.onclick=async()=>{jb.disabled=true;const ok=await window.BuddyServer.join(inp.value);jb.disabled=false;
    if(ok){toast('הצטרפת לקבוצה!');setTimeout(()=>location.reload(),600)}else toast('לא מצאתי קבוצה עם הקוד הזה')};
  window.BuddyServer.on(draw);draw();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',card);else card();
})();
