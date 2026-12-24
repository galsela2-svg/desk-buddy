/* Buddy cloud profile (Gal 2026-12-09): one buddy (Pikoro) lives on several screens.
   Each buddy has an id (buddyId1). Every screen of that buddy saves its settings + memory (no keys) to
   docs coll 'prof', id `${bid}_${uid}` (RLS: a device may only change its own rows), and loads the newest one.
   A new screen joins with a code "GROUP-123456" from an existing screen: joins the group, takes the buddy id
   and the latest profile. API keys and logins are NOT synced: each screen enters its own in settings. */
(function(){
'use strict';
const LS0=k=>{try{return localStorage.getItem(k)}catch(e){return null}};
const FRESH=!LS0('buddyCfg1')&&!LS0('buddyAskOld1'); /* first start of the app on this device (Gal 2026-12-24) */
const SYNC=['buddyCfg1','buddyMem1','buddyRadioFav1'];
const LS={get(k){try{return localStorage.getItem(k)}catch(e){return null}},set(k,v){try{v==null?localStorage.removeItem(k):localStorage.setItem(k,v)}catch(e){}}};
const rnd=n=>Array.from(crypto.getRandomValues(new Uint8Array(n)),b=>(b%36).toString(36)).join('');
let bid=LS.get('buddyId1');if(!bid){bid=rnd(10);LS.set('buddyId1',bid)}
const S=()=>window.BuddyServer;
const on=()=>{const s=S();return s&&s.state==='on'&&s.client&&s.group};
const snap=()=>{const o={};SYNC.forEach(k=>o[k]=LS.get(k));return o};
let lastSent=JSON.stringify(snap()),busyPush=false,status='';
const localAt=()=>+(LS.get('buddyProfAt1')||0);
const devKind=()=>/home=1/.test(location.search)?'home':(navigator.standalone||matchMedia('(display-mode: standalone)').matches)?'app':'web';
let joining=false;
async function push(force){if(!on()||busyPush||joining)return;const sn=snap(),j=JSON.stringify(sn);if(!force&&j===lastSent)return;busyPush=true;
  try{const s=S(),at=Date.now();const r=await s.client.from('docs').upsert({grp:s.group,coll:'prof',id:bid+'_'+s.uid,data:{bid,snap:sn,at,dev:s.uid,kind:devKind()},at,created_by:s.uid,updated_at:new Date().toISOString()});
    if(!r.error){lastSent=j;LS.set('buddyProfAt1',String(at));status='נשמר '+new Date(at).toLocaleTimeString('he-IL',{hour:'2-digit',minute:'2-digit'})}}catch(e){}busyPush=false}
async function pull(){if(!on())return false;const s=S();
  try{const r=await s.client.from('docs').select('id,data,at').eq('grp',s.group).eq('coll','prof').like('id',bid+'_%').order('at',{ascending:false}).limit(1);
    const row=r.data&&r.data[0];if(!row||!row.data||row.data.dev===s.uid||row.at<=localAt())return false;
    const sn=row.data.snap||{};let changed=false;for(const k of SYNC){if(sn[k]!=null&&sn[k]!==LS.get(k)){LS.set(k,sn[k]);changed=true}}
    LS.set('buddyProfAt1',String(row.at));lastSent=JSON.stringify(snap());if(changed){status='עודכן';return true}}catch(e){}return false}
const idle=()=>{const a=document.activeElement;return !(a&&/INPUT|TEXTAREA|SELECT/.test(a.tagName))&&!document.querySelector('dialog[open]')};
async function sync(){if(document.hidden)return;const ch=await pull();if(ch&&idle()){location.reload();return}await push();await vaultPush()}
/* ---------- vault (Gal 2026-12-13: the phone app is the only place for settings) ----------
   Connections + voice/AI keys (buddyConn1, buddyVoice1) go to this buddy's screens encrypted (AES-GCM, docs coll 'vault',
   id `${bid}_${uid}`). The key (buddyVaultK1) never reaches the server in clear: the pairing QR carries it in the link
   hash (&k=), and a typed code unwraps a copy that the 10-minute link doc holds, wrapped with a key derived from the code. */
const VAULT=['buddyConn1','buddyVoice1','buddySms1','buddyEink1']; /* buddySms1 = SMS code link (pwa/otp.js), buddyEink1 = e-ink calendar panels + render keys (pwa/einklink.js) */
const b64=u=>btoa(String.fromCharCode(...new Uint8Array(u))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const ub64=t=>Uint8Array.from(atob(t.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
function vkRaw(){let k=LS.get('buddyVaultK1');if(!k){k=b64(crypto.getRandomValues(new Uint8Array(32)));LS.set('buddyVaultK1',k)}return k}
async function enc(key,bytes){const iv=crypto.getRandomValues(new Uint8Array(12));return{iv:b64(iv),ct:b64(await crypto.subtle.encrypt({name:'AES-GCM',iv},key,bytes))}}
const aesKey=raw=>crypto.subtle.importKey('raw',ub64(raw),'AES-GCM',false,['encrypt','decrypt']);
async function codeKey(code,grp){const base=await crypto.subtle.importKey('raw',new TextEncoder().encode(code),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',salt:new TextEncoder().encode('buddy-vault:'+grp),iterations:150000,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
let vLast='';
async function vaultPush(force){if(!on()||!crypto.subtle||joining)return;const o={};VAULT.forEach(k=>o[k]=LS.get(k));const j=JSON.stringify(o);if(!force&&j===vLast)return;
  try{const s=S(),at=Date.now(),d=await enc(await aesKey(vkRaw()),new TextEncoder().encode(j));
    const r=await s.client.from('docs').upsert({grp:s.group,coll:'vault',id:bid+'_'+s.uid,data:{...d,at},at,created_by:s.uid,updated_at:new Date().toISOString()});if(!r.error)vLast=j}catch(e){}}
const FOREVER=4102444800000; /* year 2100: own fixed codes never expire (Gal 2026-12-20) */
const MK='buddyMyCode1',myCode=()=>{const v=String(LS.get(MK)||'').toUpperCase().replace(/[^A-Z0-9]/g,'');return /^[A-Z0-9]{4,12}$/.test(v)?v:''};
async function linkDoc(code,exp){const s=S();return s.client.from('docs').upsert({grp:s.group,coll:'link',id:code,data:{bid,exp,g:s.group,perm:exp>=FOREVER?1:0,kw:await enc(await codeKey(s.group+'-'+code,s.group),ub64(vkRaw()))},at:Date.now(),created_by:s.uid,updated_at:new Date().toISOString()})}
async function makeCode(mine,ttl){if(!on())throw new Error('off');const s=S(),my=String(mine||'').toUpperCase().replace(/[^A-Z0-9]/g,''),own=/^[A-Z0-9]{4,12}$/.test(my),code=own?my:String(Math.floor(100000+Math.random()*900000));await push(true);await vaultPush(true);
  const perm=own&&!(+ttl>0); /* Gal 2026-12-20: your own code works always, a new screen needs only it (no phone) */
  const r=await linkDoc(code,perm?FOREVER:Date.now()+(+ttl>0?+ttl:10*6e4));
  if(r.error)throw r.error;if(!perm&&!(+ttl>0))setTimeout(()=>{s.client.from('docs').delete().eq('grp',s.group).eq('coll','link').eq('id',code).then(()=>{},()=>{})},10*6e4);return s.group+'-'+code}
/* keep the fixed code's link doc right: after a group code change, a new buddy id or if it was removed */
async function ensureMine(force){const c=myCode();if(!c||!on())return'';const s=S();
  try{const r=await s.client.from('docs').select('data,created_by').eq('grp',s.group).eq('coll','link').eq('id',c).maybeSingle();const d=r.data&&r.data.data;
    if(r.data&&r.data.created_by!==s.uid)return'taken';
    if(force||!d||d.bid!==bid||d.g!==s.group||!(d.exp>=FOREVER)){await vaultPush(true);const w=await linkDoc(c,FOREVER);if(w.error)return'err'}return'ok'}catch(e){return'err'}}
/* set / change / clear your fixed code. Returns 'ok' | 'code' (bad format) | 'taken' (someone else in the group uses it) | 'off' | 'err' */
async function setMyCode(v){v=String(v||'').toUpperCase().replace(/[^A-Z0-9]/g,'');if(v&&!/^[A-Z0-9]{4,12}$/.test(v))return'code';if(!on())return'off';const s=S(),old=myCode();
  if(v){const r=await s.client.from('docs').select('created_by').eq('grp',s.group).eq('coll','link').eq('id',v).maybeSingle();if(r.data&&r.data.created_by!==s.uid)return'taken'}
  if(old&&old!==v)await s.client.from('docs').delete().eq('grp',s.group).eq('coll','link').eq('id',old).then(()=>{},()=>{});
  LS.set(MK,v||null);if(!v)return'ok';return await ensureMine(true)}
function splitCode(txt,last){const t=String(txt||'').toUpperCase().replace(/[\u200e\u200f]/g,'').split(/[^A-Z0-9]+/).filter(Boolean);
  if(t.length===2&&t.every(x=>/^[A-Z0-9]{4,12}$/.test(x)))return t;if(t.length===1&&last&&/^[A-Z0-9]{4,12}$/.test(t[0]))return[last,t[0]];return null}
async function useCode(txt,code2){const m=splitCode(code2?txt+'-'+code2:txt);if(!m)return'bad';
  const s=S();await s.ready;let g=m[0];if(s.group!==g){let ok=await s.join(g);if(!ok){try{const w=await s.client.functions.invoke('buddy',{body:{op:'where',g}});const nc=w.data&&w.data.code;if(nc&&nc!==g){g=nc;ok=await s.join(g)}}catch(e){}}if(!ok)return'group'}
  const r=await s.client.from('docs').select('data').eq('grp',g).eq('coll','link').eq('id',m[1]).maybeSingle();const d=r.data&&r.data.data;if(!d||d.exp<Date.now())return'code';
  if(d.kw&&crypto.subtle){try{const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:ub64(d.kw.iv)},await codeKey(g+'-'+m[1],g),ub64(d.kw.ct));LS.set('buddyVaultK1',b64(raw))}catch(e){}}joining=true;try{bid=d.bid;LS.set('buddyId1',bid);LS.set('buddyProfAt1','0');await pull();await vaultTake(g)}finally{joining=false}return'ok'}
/* a phone that joins an existing buddy takes its newest connections too (else it would have none, and the app is where they live) */
async function vaultTake(g){const k=LS.get('buddyVaultK1');if(!k||!crypto.subtle)return;const s=S();
  try{const r=await s.client.from('docs').select('data').eq('grp',g).eq('coll','vault').like('id',bid+'_%').order('at',{ascending:false}).limit(1);const row=r.data&&r.data[0];if(!row||!row.data)return;
    const o=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:ub64(row.data.iv)},await aesKey(k),ub64(row.data.ct))));
    for(const n of VAULT)if(o[n]!=null)LS.set(n,o[n]);const c={};VAULT.forEach(n=>c[n]=LS.get(n));vLast=JSON.stringify(c)}catch(e){}}
async function screens(){if(!on())return[];const s=S();const r=await s.client.from('docs').select('id,data,at').eq('grp',s.group).eq('coll','prof').like('id',bid+'_%').order('at',{ascending:false});return(r.data||[]).map(x=>({me:x.data.dev===s.uid,kind:x.data.kind,at:x.at}))}
function card(){const host=document.getElementById('s-friends');if(!host||document.getElementById('cloudCard'))return;
  const el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e};
  const nm=()=>{try{return JSON.parse(LS.get('buddyCfg1')||'{}').name||'פיקורו'}catch(e){return'פיקורו'}};
  const box=el('div','card');box.id='cloudCard';box.style.marginBottom='16px';const DEF='אותו באדי, אותו זיכרון והגדרות, בטלפון, במשרד ובבית.';
  const head=el('div','it');const lb=el('div','lb','המסכים של '+nm());const sm=el('small','',DEF);lb.append(sm);head.append(lb);
  const add=el('div','it');const al=el('div','lb','לחבר מסך נוסף');const as=el('small','','מקבלים קוד ומקלידים אותו במסך החדש (10 דקות). החיבורים והמפתחות עוברים אליו לבד, מוצפנים.');al.append(as);const ab=el('button','','קוד חיבור');ab.type='button';add.append(al,ab);
  const jn=el('div','it');jn.style.borderBottom='0';const jl=el('label','lb','המסך הזה שייך לבאדי קיים');jl.htmlFor='cloudCode';jl.append(el('small','','מקלידים את קוד החיבור מהמסך האחר'));
  const row=el('div');row.style.cssText='display:flex;gap:8px;align-items:center';const inp=el('input');inp.id='cloudCode';inp.placeholder='קבוצה-קוד';inp.autocomplete='off';inp.autocapitalize='characters';
  inp.style.cssText='width:170px;font:inherit;font-size:16px;padding:10px 12px;border-radius:12px;border:1px solid var(--line);background:var(--card2);color:var(--ink);direction:ltr;text-align:center';
  const jb=el('button','','חיבור');jb.type='button';const sb2=el('button','','סריקה');sb2.type='button';sb2.onclick=()=>scanJoin();row.append(inp,jb,sb2);jn.append(jl,row);const hm=el('div','it');const hl=el('div','lb','מצב בית');hl.append(el('small','','מסך גדול עם שעון, מזג אוויר, כפתורי הבית, יומן ורשימת קניות. פותחים בטאבלט ומוסיפים למסך הבית.'));const ha=el('a','btnlink','לפתוח');ha.href='home.html?home=1';hm.append(hl,ha);box.append(head,add,hm,jn);
  const g=document.getElementById('grpCard');host.insertBefore(box,g&&g.parentNode===host?g.nextSibling:host.firstChild);
  const toast=t=>{const s=document.getElementById('saved');if(s)s.textContent=t};
  async function draw(){const L=await screens();const K={app:'אפליקציה',web:'דפדפן',home:'מסך בית'};sm.textContent=L.length?('מסכים: '+L.map(x=>(K[x.kind]||x.kind)+(x.me?' (זה)':'')).join(' · ')+(status?' · '+status:'')):DEF}
  ab.onclick=async()=>{ab.disabled=true;try{const c=await makeCode();as.textContent='הקוד: '+c+' . מקלידים אותו במסך החדש, באותו מקום. עובד 10 דקות.'}catch(e){as.textContent='צריך חיבור לשרת כדי ליצור קוד'}ab.disabled=false};
  jb.onclick=async()=>{jb.disabled=true;const r=await useCode(inp.value);jb.disabled=false;
    if(r==='ok'){toast('מחובר! טוען...');setTimeout(()=>location.reload(),700)}else toast(r==='bad'?'מקלידים קוד קבוצה ואחריו קוד פיקורו, למשל GAL-2580':r==='group'?'לא מצאתי את הקבוצה':'הקוד לא נכון או שפג תוקפו')};
  draw();setInterval(()=>{if(!host.hidden)draw()},20000)}
window.BuddyCloud={vaultKey:()=>vkRaw(),vault:vaultPush,get id(){return bid},push,pull,makeCode,useCode,splitCode,ensureMine,setMyCode,get myCode(){return myCode()},screens,get status(){return status}};
/* Gal 2026-12-21: on the Android that is a Pikoro screen, "שליטה בפיקורו" (buddy.html ⋮) must open HIS buddy, not a new one,
   with no new sign-in. The screen (buddy.html, keys stored with the 'scr:' prefix) already holds the group, the buddy id, the settings
   and the decrypted connections, so a fresh app here takes them over and becomes one more device of the same buddy (settings sync both ways via 'prof'). */
async function adopt(s){let P=null;try{P=JSON.parse(localStorage.getItem('scr:buddyScreen1')||'null')}catch(e){}
  if(!P||!P.grp||!P.bid||LS.get('buddyAdopt1')===P.bid)return false;
  const from=/[?&]from=screen/.test(location.search),fresh=!LS.get('buddyCfg1')||!s.group;
  if(!(fresh||(from&&s.group===P.grp)))return false;
  for(const k of[...SYNC,...VAULT,'buddyVaultK1']){const v=localStorage.getItem('scr:'+k);if(v!=null)LS.set(k,v)}
  LS.set('buddyTour1','1');bid=P.bid;LS.set('buddyId1',bid);LS.set('buddyProfAt1','0');
  if(s.group!==P.grp){const ok=await s.join(P.grp);if(!ok)return false}
  LS.set('buddyAdopt1',P.bid);location.replace(location.pathname+(/[?&]fs=1/.test(location.search)?'?fs=1':''));return true}
/* Gal 2026-12-24: a fresh app on a new phone made a NEW Pikoro. First start now asks "already have a Pikoro?" and takes the
   group code + Pikoro code (the fixed codes from Settings > מסכים > להפוך מסך לבאדי), so this phone becomes one more device of that buddy. */
/* Gal 2026-12-24 ("do it for me"): join by scanning. On the device where Pikoro already works: Settings > מסכים > להפוך מסך לבאדי shows a QR.
   Here (inside the installed app, so the pairing lands in it and not in Safari) the camera reads it: the code + the vault key from the QR. */
function loadQR(){return window.jsQR?Promise.resolve():new Promise((ok,no)=>{const sc=document.createElement('script');sc.src='vendor/jsqr.js';sc.onload=ok;sc.onerror=no;document.head.append(sc)})}
async function scanJoin(done){const d=document.createElement('div');d.setAttribute('role','dialog');d.setAttribute('aria-modal','true');d.setAttribute('aria-label','סריקת קוד');
  d.style.cssText='position:fixed;inset:0;z-index:2147483646;background:#000;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;direction:rtl;color:#fff;padding:16px';
  d.innerHTML='<video playsinline muted style="width:min(92vw,420px);aspect-ratio:1;object-fit:cover;border-radius:24px;background:#111"></video><div role="status" aria-live="polite" style="font-size:16px;text-align:center;max-width:360px">מכוונים לריבוע שבמכשיר השני (הגדרות, מסכים, להפוך מסך לבאדי)</div><button type="button" style="font:inherit;font-size:16px;padding:12px 26px;border-radius:16px;border:1px solid rgba(255,255,255,.3);background:transparent;color:#fff;min-height:48px">ביטול</button>';
  document.body.append(d);const v=d.querySelector('video'),m=d.querySelector('[role=status]');let st=null,live=true;
  const stop=()=>{live=false;try{st&&st.getTracks().forEach(t=>t.stop())}catch(e){}d.remove()};d.querySelector('button').onclick=stop;
  try{await loadQR();st=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'},audio:false});v.srcObject=st;await v.play()}catch(e){m.textContent='אין גישה למצלמה. מאשרים מצלמה לאפליקציה ומנסים שוב, או מקלידים את הקודים.';return}
  const cv=document.createElement('canvas'),cx=cv.getContext('2d',{willReadFrequently:true});
  const tick=async()=>{if(!live)return;if(v.videoWidth){const w=480,h=Math.round(v.videoHeight*w/v.videoWidth);cv.width=w;cv.height=h;cx.drawImage(v,0,0,w,h);
      const q=window.jsQR(cx.getImageData(0,0,w,h).data,w,h,{inversionAttempts:'dontInvert'});const t=q&&q.data||'',pm=t.match(/[#&]pair=([^&]+)/);
      if(pm){live=false;m.textContent='מתחבר...';const k=t.match(/[#&]k=([A-Za-z0-9_-]{20,})/);if(k)LS.set('buddyVaultK1',k[1]);
        const r=await useCode(decodeURIComponent(pm[1]));if(r==='ok'){m.textContent='מחובר! טוען את פיקורו שלך...';LS.set('buddyTour1','1');done&&done();setTimeout(()=>location.replace(location.pathname),800);return}
        m.textContent=r==='group'?'לא מצאתי את הקבוצה. פותחים שוב את הריבוע במכשיר השני.':'הקוד לא עבד (אולי פג). פותחים שוב את הריבוע במכשיר השני.';setTimeout(()=>{live=true;tick()},2500);return}}
    requestAnimationFrame(tick)};tick()}
function askOld(){if(!FRESH||document.getElementById('oldSheet'))return;LS.set('buddyAskOld1','1');
  const d=document.createElement('div');d.id='oldSheet';d.setAttribute('role','dialog');d.setAttribute('aria-modal','true');d.setAttribute('aria-labelledby','oldT');
  d.style.cssText='position:fixed;inset:0;z-index:2147483600;background:rgba(8,7,12,.96);display:flex;align-items:center;justify-content:center;padding:16px;direction:rtl';
  const inp='width:100%;box-sizing:border-box;margin:4px 0 10px;font:600 22px ui-monospace,Menlo,monospace;direction:ltr;text-align:center;letter-spacing:.1em;padding:12px;border-radius:14px;border:1px solid rgba(255,255,255,.16);background:#1e1b25;color:#fff;text-transform:uppercase';
  d.innerHTML='<form style="width:min(400px,100%);background:#16141c;border:1px solid rgba(255,255,255,.1);border-radius:26px;padding:22px;color:#f4f1f8"><h2 id="oldT" style="margin:0 0 6px;font-size:22px;text-align:center">כבר יש לך פיקורו?</h2>'+
   '<p style="margin:0 0 12px;color:#c9c1d4;font-size:15px;text-align:center">מקלידים את קוד הקבוצה ואת קוד הפיקורו, והטלפון הזה יהיה עוד מסך של אותו פיקורו, עם כל ההגדרות והחיבורים.</p>'+
   '<label for="oldG" style="font-size:14px">קוד הקבוצה</label><input id="oldG" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="12" style="'+inp+'">'+
   '<label for="oldC" style="font-size:14px">קוד הפיקורו</label><input id="oldC" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="12" style="'+inp+'">'+
   '<div id="oldM" role="status" aria-live="polite" style="min-height:20px;font-size:14px;color:#ffd34d;text-align:center;margin-bottom:8px"></div>'+
   '<button type="submit" style="width:100%;font:inherit;font-size:17px;font-weight:600;padding:12px;border-radius:16px;border:0;background:#9ff3e1;color:#07070b;min-height:48px">חיבור לפיקורו שלי</button>'+
   '<button type="button" id="oldScan" style="width:100%;margin-top:10px;font:inherit;font-size:17px;font-weight:600;padding:12px;border-radius:16px;border:0;background:#a98bff;color:#07070b;min-height:48px">סריקת הריבוע מהמכשיר השני</button>'+
   '<button type="button" id="oldNo" style="width:100%;margin-top:10px;font:inherit;font-size:15px;padding:12px;border-radius:16px;border:1px solid rgba(255,255,255,.16);background:transparent;color:#f4f1f8;min-height:48px">לא, זה פיקורו חדש</button></form>';
  document.body.append(d);const $=x=>d.querySelector(x);
  $('#oldNo').onclick=()=>d.remove();$('#oldScan').onclick=()=>scanJoin(()=>d.remove());
  $('form').onsubmit=async e=>{e.preventDefault();const b=$('button[type=submit]');b.disabled=true;$('#oldM').textContent='מתחבר...';
    const r=await useCode($('#oldG').value,$('#oldC').value);b.disabled=false;
    if(r==='ok'){LS.set('buddyTour1','1');$('#oldM').textContent='מחובר! טוען את פיקורו שלך...';setTimeout(()=>location.replace(location.pathname),800);return}
    $('#oldM').textContent=r==='bad'?'צריך את שני הקודים, כל אחד 4 עד 12 אותיות באנגלית או ספרות':r==='group'?'לא מצאתי קבוצה עם הקוד הזה':'קוד הפיקורו לא נכון. בודקים במכשיר שבו פיקורו כבר עובד: הגדרות, מסכים, להפוך מסך לבאדי.'}}
const go=()=>{card();const s=S();if(!s)return;s.ready.then(async()=>{try{if(await adopt(s))return}catch(e){}askOld();sync();setTimeout(()=>ensureMine(),4000);setInterval(sync,15000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()})})};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',go);else go();
})();
