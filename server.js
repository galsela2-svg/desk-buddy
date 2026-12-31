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
    if(grp){const chk=g=>sb.from('group_members').select('user_id').eq('grp',g).eq('user_id',uid).maybeSingle();const r=await chk(grp);
      if(r.error)grp=null;
      else if(!r.data){/* the group got a new code (Gal 2026-12-14, "buddy" function recode): follow it instead of making a new group */
        let nc=null;try{const w=await sb.functions.invoke('buddy',{body:{op:'where',g:grp}});nc=w.data&&w.data.code}catch(e){}
        if(nc&&(await chk(nc)).data){grp=nc;LS.set(GKEY,grp)}else grp=null}}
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
  /* Backup for live updates (Gal: friends' actions never arrived): every 4s while the app is open, a tiny check of what changed last.
     Live updates can silently stop on phones (sleep, network switch), so this makes sure nothing is missed. */
  let lastUp='',lastMem=-1;
  setInterval(async()=>{if(document.visibilityState!=='visible')return;try{
    const r=await sb.from('docs').select('coll,updated_at').eq('grp',grp).order('updated_at',{ascending:false}).limit(8);
    if(!r.error&&r.data&&r.data.length){const top=r.data[0].updated_at;if(lastUp&&top!==lastUp){const cs=new Set(r.data.filter(x=>x.updated_at>lastUp).map(x=>x.coll));cs.forEach(c=>bump(c))}lastUp=top}
    const m=await sb.from('group_members').select('user_id').eq('grp',grp);
    if(!m.error&&m.data){if(lastMem>=0&&m.data.length!==lastMem){emit();bump('members')}lastMem=m.data.length}
  }catch(e){}},4000);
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
  inviteLink:()=>location.origin+location.pathname+'?join='+grp,
  /* group name: each member writes its own 'meta' doc gname_<uid> (RLS lets you change only your own rows); newest wins */
  groupName:async g=>{await ready;if(!sb)return'';g=g||grp;const r=await sb.from('docs').select('data,at').eq('grp',g).eq('coll','meta').like('id','gname_%').order('at',{ascending:false}).limit(1);return(r.data&&r.data[0]&&r.data[0].data&&r.data[0].data.name)||''},
  setGroupName:async name=>{await ready;name=String(name||'').trim().slice(0,40);if(!sb||!grp||!name)return false;await put('meta','gname_'+uid,{name,at:Date.now()});return true},
  myGroups:async()=>{await ready;if(!sb)return[];const r=await sb.from('group_members').select('grp,joined_at').eq('user_id',uid).order('joined_at');const L=r.data||[];
    return Promise.all(L.map(async m=>({code:m.grp,name:await window.BuddyServer.groupName(m.grp),active:m.grp===grp})))},
  switchTo:g=>{LS.set(GKEY,g);location.reload()},
  newGroup:async name=>{await ready;if(!sb)return null;const r=await sb.rpc('create_group',{my_name:myName()});if(r.error)return null;const g=r.data;
    if(name){await sb.from('docs').upsert({grp:g,coll:'meta',id:'gname_'+uid,data:{name:String(name).slice(0,40),at:Date.now()},at:Date.now(),created_by:uid,updated_at:new Date().toISOString()})}return g},
  /* own group code (Gal 2026-12-14): 4-12 English letters or digits, through the "buddy" function */
  newGroupCode:async(code,name)=>{await ready;if(!sb)return{err:'srv'};const r=await sb.functions.invoke('buddy',{body:{op:'mkgroup',code,name:myName()}});const d=r.data||{};if(!d.ok)return{err:d.err||(r.error?'srv':'x')};
    if(name)await sb.from('docs').upsert({grp:d.code,coll:'meta',id:'gname_'+uid,data:{name:String(name).slice(0,40),at:Date.now()},at:Date.now(),created_by:uid,updated_at:new Date().toISOString()});return{code:d.code}},
  recode:async code=>{await ready;if(!sb||!grp)return{err:'srv'};const r=await sb.functions.invoke('buddy',{body:{op:'recode',from:grp,code}});const d=r.data||{};if(!d.ok)return{err:d.err||(r.error?'srv':'x')};return{code:d.code}},
  leave:async g=>{await ready;if(!sb)return false;const r=await sb.from('group_members').delete().eq('grp',g).eq('user_id',uid);return!r.error}};

/* ---- "my friends group" card ---- */
function card(){
  const root=document.getElementById('meRoot'),fr=document.getElementById('s-friends');if((!root&&!fr)||document.getElementById('grpCard'))return;
  const el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e};
  const box=el('div','card');box.id='grpCard';box.style.marginBottom='16px';
  const head=el('div','it');const lb=el('div','lb','הקבוצה שלי');const sm=el('small');lb.append(sm);head.append(lb);
  lb.style.fontSize='20px';
  const cd=el('div','it');const cdl=el('div','lb','קוד הקבוצה');cdl.append(el('small','','מי שמקליד את הקוד הזה נכנס לקבוצה'));
  const cdr=el('div');cdr.style.cssText='display:flex;gap:8px;align-items:center';const cdv=el('b','','…');cdv.style.cssText='direction:ltr;font-size:22px;letter-spacing:.12em;font-family:ui-monospace,Menlo,monospace;user-select:all;-webkit-user-select:all';
  const cdb=el('button','','העתקה');cdb.type='button';const cdc=el('button','','שינוי');cdc.type='button';cdr.append(cdv,cdb,cdc);
  /* Gal 2026-12-14: pick the group's code yourself */
  const ERR={code:'הקוד צריך להיות 4 עד 12 אותיות באנגלית או ספרות.',taken:'הקוד הזה כבר תפוס. נסו קוד אחר.',group:'אפשר לשנות רק קבוצה שאתה בה.',srv:'השרת עוד לא מוכן לזה (צריך להעלות את הפונקציה buddy).'};
  const askCode=(q,def)=>{const v=prompt(q,def||'');return v===null?null:v.trim().toUpperCase().replace(/[^A-Z0-9]/g,'')};
  cdc.onclick=async()=>{await ready;if(!grp)return;const c=askCode('הקוד החדש של הקבוצה (4 עד 12 אותיות באנגלית או ספרות). כל החברים והמסכים עוברים אליו לבד.',grp);if(c===null||c===grp)return;
    if(!/^[A-Z0-9]{4,12}$/.test(c)){toast(ERR.code);return}cdc.disabled=true;const r=await window.BuddyServer.recode(c);cdc.disabled=false;
    if(r.code){LS.set(GKEY,r.code);toast('הקוד שונה ל-'+r.code);setTimeout(()=>location.reload(),900)}else toast(ERR[r.err]||('לא הצלחתי ('+r.err+')'))};cd.append(cdl,cdr);
  cdb.onclick=async()=>{await ready;if(!grp)return;try{await navigator.clipboard.writeText(grp);toast('הקוד הועתק')}catch(e){prompt('הקוד:',grp)}};
  const list=el('div','it');list.style.flexWrap='wrap';list.style.gap='8px';
  const inv=el('div','it');const il=el('div','lb','להזמין חבר');il.append(el('small','','שולחים לו קישור. הוא פותח אותו ב-Safari ושומר את האפליקציה במסך הבית.'));
  const ib=el('button','btn-hot','הזמנה');ib.type='button';inv.append(il,ib);
  const jn=el('div','it');const jl=el('label','lb','הצטרפות לקבוצה עם קוד');jl.htmlFor='grpCode';jl.append(el('small','','מקלידים קוד של קבוצה ונכנסים, בלי הזמנה'));
  const row=el('div');row.style.cssText='display:flex;gap:8px;align-items:center';
  const inp=el('input');inp.id='grpCode';inp.placeholder='קוד';inp.autocapitalize='characters';inp.autocomplete='off';inp.maxLength=12;
  inp.style.cssText='width:120px;font:inherit;font-size:16px;padding:10px 12px;border-radius:12px;border:1px solid var(--line);background:var(--card2);color:var(--ink);direction:ltr;text-align:center;letter-spacing:.1em';
  const jb=el('button','','הצטרפות');jb.type='button';row.append(inp,jb);jn.append(jl,row);
  const nt=el('div','it');const nl=el('div','lb','התראות לטלפון');const ns=el('small');nl.append(ns);const nb=el('button','','להפעיל');nb.type='button';nt.append(nl,nb);
  const nmRow=el('div','it');const nml=el('label','lb','שם הקבוצה');nml.htmlFor='grpName';const nmr=el('div');nmr.style.cssText='display:flex;gap:8px;align-items:center';
  const nmi=el('input');nmi.id='grpName';nmi.placeholder='למשל: המשרד';nmi.maxLength=40;nmi.autocomplete='off';nmi.style.cssText='width:150px;font:inherit;font-size:16px;padding:10px 12px;border-radius:12px;border:1px solid var(--line);background:var(--card2);color:var(--ink)';
  const nmb=el('button','','שמירה');nmb.type='button';nmr.append(nmi,nmb);nmRow.append(nml,nmr);
  const gr=el('div','it');gr.style.cssText='flex-direction:column;align-items:stretch;gap:8px';const grl=el('div','lb','הקבוצות שלי');grl.append(el('small','','נוגעים בקבוצה כדי לעבור אליה'));
  const glist=el('div');glist.style.cssText='display:flex;flex-wrap:wrap;gap:8px';gr.append(grl,glist);
  gr.style.borderBottom='0';box.append(head,cd,nmRow,jn,list,inv,nt,gr);
  nmb.onclick=async()=>{nmb.disabled=true;const ok=await window.BuddyServer.setGroupName(nmi.value);nmb.disabled=false;toast(ok?'השם נשמר':'צריך לכתוב שם');if(ok){lb.firstChild.textContent=nmi.value.trim();drawGroups()}};
  async function drawGroups(){if(state!=='on')return;const G=await window.BuddyServer.myGroups();glist.textContent='';
    G.forEach((g,i)=>{const b=el('button','',g.name||('קבוצה '+(i+1)));b.type='button';b.style.cssText='border-radius:14px;padding:8px 14px;font-size:14px;border:1px solid '+(g.active?'var(--hot,#a98bff)':'var(--line)')+';background:'+(g.active?'var(--card2)':'transparent')+';color:var(--ink)';
      if(g.active)b.append(el('span','',' ✓'));else b.onclick=()=>window.BuddyServer.switchTo(g.code);glist.append(b)});
    const nb2=el('button','','+ קבוצה חדשה');nb2.type='button';nb2.style.cssText='border-radius:14px;padding:8px 14px;font-size:14px;border:1px dashed var(--line);background:transparent;color:var(--ink)';
    nb2.onclick=async()=>{const n=prompt('איך לקרוא לקבוצה החדשה?','');if(n===null)return;const c=askCode('קוד לקבוצה (4 עד 12 אותיות באנגלית או ספרות). משאירים ריק לקוד אקראי.','');if(c===null)return;if(c&&!/^[A-Z0-9]{4,12}$/.test(c)){toast(ERR.code);return}nb2.disabled=true;let g=null;if(c){const r=await window.BuddyServer.newGroupCode(c,n.trim());if(!r.code){nb2.disabled=false;toast(ERR[r.err]||('לא הצלחתי ('+r.err+')'));return}g=r.code}else g=await window.BuddyServer.newGroup(n.trim());if(g)window.BuddyServer.switchTo(g);else{nb2.disabled=false;toast('לא הצלחתי ליצור קבוצה')}};glist.append(nb2);
    if(G.length>1){const lv=el('button','','יציאה מהקבוצה הזו');lv.type='button';lv.style.cssText='border-radius:14px;padding:8px 14px;font-size:14px;border:0;background:transparent;color:#ff6b6b';
      lv.onclick=async()=>{if(!confirm('לצאת מהקבוצה הזו? אפשר לחזור רק עם קוד הזמנה.'))return;const other=G.find(g=>!g.active);if(await window.BuddyServer.leave(grp))window.BuddyServer.switchTo(other.code)};glist.append(lv)}}
  function drawPush(){nb.hidden=true;
    if(!pushOk()){ns.textContent=standalone()?'הטלפון הזה לא תומך בהתראות':'קודם שומרים את האפליקציה במסך הבית (שיתוף, הוסף למסך הבית) ופותחים משם';return}
    if(Notification.permission==='granted'){ns.textContent='פועלות ✓ כשחבר שולח לך משהו, תקבל/י התראה';return}
    if(Notification.permission==='denied'){ns.textContent='חסומות. אפשר להפעיל בהגדרות האייפון, תחת התראות';return}
    ns.textContent='כשחבר שולח לך משהו, הטלפון יודיע לך';nb.hidden=false}
  nb.onclick=async()=>{nb.disabled=true;try{const ok=await enablePush();toast(ok?'ההתראות פועלות!':'לא אושרו התראות')}catch(e){toast('השרת עוד לא מוכן להתראות')}nb.disabled=false;drawPush()};
  drawPush();
  /* Gal: settings main page shows one short row 'הקבוצה שלי' (name + code); tapping it opens the group page */
  const sub=document.getElementById('meSub'),gl=root&&root.querySelector('.glist');let rowSm=null;
  if(sub&&gl){const sec=el('section','page');sec.id='s-group';sec.dataset.title='הקבוצה שלי';sec.hidden=true;sec.append(box);box.style.marginBottom='0';sub.append(sec);
    const li=el('li'),bt=el('button');bt.type='button';bt.dataset.page='s-group';const gi=el('span','gi','👥');const tx=el('span');const tb=el('b','','הקבוצה שלי');rowSm=el('small','','קוד, שם והצטרפות עם קוד');tx.append(tb,rowSm);bt.append(gi,tx,el('span','chev','‹'));li.append(bt);gl.insertBefore(li,gl.firstChild);
    window.BuddyServer.rowTitle=tb}
  else (fr||root).insertBefore(box,(fr||root).firstChild);
  const toast=t=>{const s=document.getElementById('saved');if(s)s.textContent=t};
  async function draw(){
    if(state==='off'){sm.textContent='אין חיבור לשרת בגרסה הזו';return}
    if(state==='error'){sm.textContent='השרת עוד לא מוכן ('+lastErr.slice(0,80)+')';return}
    if(state!=='on'){sm.textContent='מתחבר...';return}
    const gn=await window.BuddyServer.groupName();lb.firstChild.textContent=gn||'הקבוצה שלי';if(document.activeElement!==nmi)nmi.value=gn;drawGroups();
    const ms=await window.BuddyServer.members();cdv.textContent=grp;if(rowSm)rowSm.textContent=(gn?gn+' · ':'')+'קוד '+grp;sm.textContent=ms.length===1?'רק את/ה כרגע':ms.length+' חברים בקבוצה';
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
