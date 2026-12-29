/* Buddy screen (Gal 2026-12-12): "the buddy itself" on any screen (iPad, old phone, computer, TV browser).
   buddy.html shows only the live buddy (sim.html?embed=1&ns=scr), full screen, kept awake.
   Pairing: the phone app shows a QR / code "GROUP-123456" (cloud.js 'link' doc). This screen joins the group as a
   quiet member (no 'members' doc, so friends never see it as a new friend), takes the buddy id and the owner's uid,
   and from then on it IS the owner's buddy: it loads the owner's settings (docs coll 'prof'), receives everything
   friends send to the owner (msgs + live), and what the buddy does here goes out as the owner (from: owner uid).
   It never writes settings back, so it can't spoil the phone's settings. Storage is namespaced 'scr:' (see buddy.html). */
(function(){
'use strict';
const $=id=>document.getElementById(id);
const CFG=window.BUDDY_SERVER||{};
const PK='buddyScreen1';
const LS={get(k){try{return localStorage.getItem(k)}catch(e){return null}},set(k,v){try{v==null?localStorage.removeItem(k):localStorage.setItem(k,v)}catch(e){}}};
let P=null;try{P=JSON.parse(LS.get(PK)||'null')}catch(e){}
let sb=null,uid=null,OWN=new Set(),OWNER=null,friends=[],LOOK={},REAL=false,st='';
const frame=()=>$('simFrame');

/* ---------- the buddy itself ---------- */
let loaded=false,q=[];
function post(o){q.push(o);flush()}
function flush(){const f=frame();if(!loaded||!f.contentWindow)return;for(const o of q.splice(0)){try{f.contentWindow.postMessage({buddy:'in',...o},location.origin)}catch(e){}}}
frame().addEventListener('load',()=>{if(frame().src==='about:blank')return;loaded=true;musKey='';setTimeout(()=>{names();flush();if(sb&&P&&OWNER)pullMusic().catch(()=>{})},800)});
function showBuddy(){const f=frame();if(f.src.indexOf('sim.html')<0)f.src='sim.html?embed=1&ns=scr'+(window.__simV?'&v='+window.__simV:'')}

/* ---------- server ---------- */
async function connect(){
  if(sb)return true;if(!window.supabase||!CFG.url||!CFG.key){st='אין חיבור לשרת';return false}
  sb=window.supabase.createClient(CFG.url,CFG.key,{auth:{persistSession:true,autoRefreshToken:true,storageKey:'buddy-screen-auth'}});
  let {data:{session}}=await sb.auth.getSession();
  if(!session){const r=await sb.auth.signInAnonymously();if(r.error){st='השרת לא זמין';sb=null;return false}session=r.data.session}
  uid=session.user.id;return true}
const nm=()=>{try{return JSON.parse(LS.get('buddyCfg1')||'{}').name||'פיקורו'}catch(e){return'פיקורו'}};
/* ---------- vault: the phone's connections + keys, encrypted (see cloud.js). The phone is the only place to set them. ---------- */
const b64=u=>btoa(String.fromCharCode(...new Uint8Array(u))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const ub64=t=>Uint8Array.from(atob(t.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
async function codeKey(code,grp){const base=await crypto.subtle.importKey('raw',new TextEncoder().encode(code),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',salt:new TextEncoder().encode('buddy-vault:'+grp),iterations:150000,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
async function vaultPull(){const k=LS.get('buddyVaultK1');if(!k||!P||!sb||!crypto.subtle)return false;
  try{const r=await sb.from('docs').select('id,data,at').eq('grp',P.grp).eq('coll','vault').like('id',P.bid+'_%').order('at',{ascending:false}).limit(1);
    const row=r.data&&r.data[0];if(!row||!row.data||row.at<=+(LS.get('buddyVaultAt1')||0))return false;
    const key=await crypto.subtle.importKey('raw',ub64(k),'AES-GCM',false,['decrypt']);
    const o=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:ub64(row.data.iv)},key,ub64(row.data.ct))));
    let ch=false;for(const n of['buddyConn1','buddyVoice1','buddySms1'])if(o[n]!=null&&o[n]!==LS.get(n)){LS.set(n,o[n]);ch=true}
    LS.set('buddyVaultAt1',String(row.at));return ch}catch(e){return false}}

async function pair(code,code2){
  /* Gal 2026-12-20: group code + own Pikoro code (both fixed, chosen in the app). Also "GROUP-CODE" in one field, or only the
     Pikoro code on a screen that was paired before (it remembers the group). */
  const t=String(code2?code+'-'+code2:code||'').toUpperCase().replace(/[\u200e\u200f]/g,'').split(/[^A-Z0-9]+/).filter(Boolean),ok=x=>/^[A-Z0-9]{4,12}$/.test(x);
  const m=t.length===2&&t.every(ok)?[0,t[0],t[1]]:t.length===1&&ok(t[0])&&LS.get('buddyLastGrp1')?[0,LS.get('buddyLastGrp1'),t[0]]:null;if(!m)return'bad';
  if(!await connect())return'net';
  let j=await sb.rpc('join_group',{g:m[1],my_name:'מסך באדי'});if(j.error)return'net';
  if(!j.data){/* the group code was changed: follow it */try{const w=await sb.functions.invoke('buddy',{body:{op:'where',g:m[1]}});const nc=w.data&&w.data.code;if(nc&&nc!==m[1]){m[1]=nc;j=await sb.rpc('join_group',{g:nc,my_name:'מסך באדי'})}}catch(e){}if(!j.data)return'group'}
  const r=await sb.from('docs').select('data,created_by').eq('grp',m[1]).eq('coll','link').eq('id',m[2]).maybeSingle();
  const d=r.data&&r.data.data;if(!d||!d.bid||d.exp<Date.now())return'code';
  P={grp:m[1],bid:d.bid,owner:r.data.created_by,at:Date.now()};LS.set('buddyLastGrp1',m[1]);if(d.kw&&!LS.get('buddyVaultK1')&&crypto.subtle){try{const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:ub64(d.kw.iv)},await codeKey(m[1]+'-'+m[2],m[1]),ub64(d.kw.ct));LS.set('buddyVaultK1',b64(raw))}catch(e){}}LS.set(PK,JSON.stringify(P));LS.set('buddyProfAt1','0');LS.set('buddyLiveSeen1',null);
  return'ok'}

/* the owner = the phone that made the code, plus any other screen of the same buddy that is a real member */
async function owners(){
  const [pr,mm]=await Promise.all([
    sb.from('docs').select('data,at').eq('grp',P.grp).eq('coll','prof').like('id',P.bid+'_%').order('at',{ascending:false}),
    sb.from('docs').select('id').eq('grp',P.grp).eq('coll','members')]);
  const mem=new Set((mm.data||[]).map(x=>x.id));const o=new Set([P.owner]);
  for(const x of(pr.data||[]))if(x.data&&x.data.dev&&mem.has(x.data.dev))o.add(x.data.dev);
  OWN=o;OWNER=P.owner;return pr.data||[]}

/* settings: newest profile of this buddy (written by the phone's cloud.js) */
async function pullProf(rows){
  const row=rows.find(x=>x.data&&x.data.dev!==uid);if(!row||row.at<=+(LS.get('buddyProfAt1')||0))return;
  const sn=row.data.snap||{};for(const k of['buddyCfg1','buddyMem1','buddyRadioFav1'])if(sn[k]!=null)LS.set(k,sn[k]);
  LS.set('buddyProfAt1',String(row.at));
  try{const c=JSON.parse(sn.buddyCfg1||'{}');document.title=c.name||'פיקורו'}catch(e){}
  if(loaded){/* sim listens for this */try{frame().contentWindow.dispatchEvent(new StorageEvent('storage',{key:'buddyCfg1'}))}catch(e){}}}

async function loadFriends(){
  const [mm,gm,lk]=await Promise.all([
    sb.from('docs').select('id,data,at').eq('grp',P.grp).eq('coll','members').order('at',{ascending:true}),
    sb.from('group_members').select('user_id,name').eq('grp',P.grp),
    sb.from('docs').select('id,data').eq('grp',P.grp).eq('coll','look')]);
  const nmOf={};for(const g of(gm.data||[]))nmOf[g.user_id]=g.name||'';
  for(const l of(lk.data||[]))if(l.data)LOOK[l.id]=l.data;
  const all=(mm.data||[]);REAL=all.length>1;
  friends=all.filter(x=>!OWN.has(x.id)).map(x=>({id:x.id,n:nmOf[x.id]||(x.data&&x.data.buddy)||'חבר/ה'}));
  names()}
function names(){post({k:'names',p:friends[0]&&friends[0].n,f:friends[1]&&friends[1].n,real:REAL})}
const slotOf=id=>friends.findIndex(p=>p.id===id)===1?'f':'p';
const uidOf=slot=>(slot==='f'?friends[1]:friends[0])||null;
const nameOf=id=>{const p=friends.find(x=>x.id===id);return(p&&p.n)||'חבר/ה'};
const lookOf=id=>{const L=LOOK[id]||{};return{c:L.ring||'',body:L.eye||'',shape:L.shape||''}};

/* ---------- in: what friends send to the owner ---------- */
const SEEN='buddyLiveSeen1';const first=!LS.get(SEEN);let seen;try{seen=new Set(JSON.parse(LS.get(SEEN)||'[]'))}catch(e){seen=new Set()}
const saveSeen=()=>LS.set(SEEN,JSON.stringify([...seen].slice(-500)));const t0=Date.now();
const forMe=v=>v&&Array.isArray(v.to)&&!OWN.has(v.from)&&v.from!==uid&&(v.to.includes('all')||v.to.some(t=>OWN.has(t)));
function onLive(rows){const now=Date.now();
  for(const x of rows){const id='L'+x.id,v=x.data;if(seen.has(id))continue;seen.add(id);if(!forMe(v))continue;
    if(v.k!=='graffiti'&&v.k!=='grafClean'&&(now-v.at>90e3||v.at<t0-90e3))continue;
    const base={from:slotOf(v.from),name:nameOf(v.from),...lookOf(v.from)};
    if(v.k==='graffiti'){if(now-v.at<24*3600e3&&typeof v.img==='string')post({...base,k:'graffiti',img:v.img});continue}
    if(v.k==='visit')post({...base,k:'visit'});
    else if(v.k==='invite')post({...base,k:'goVisit'});
    else if(['hug','pat','face'].includes(v.k))post({...base,k:v.k,face:v.face});
  }saveSeen()}
function onMsgs(rows){const now=Date.now();
  for(const x of rows){const id='M'+x.id,m=x.data;if(seen.has(id))continue;seen.add(id);if(!forMe(m))continue;
    if(now-m.at>(first?2*60e3:30*60e3))continue;
    const base={from:slotOf(m.from),name:nameOf(m.from),...lookOf(m.from)};
    switch(m.kind){
      case 'poop':case 'heart':case 'hug':case 'five':post({...base,k:m.kind});break;
      case 'img':if(typeof m.img==='string'&&/^data:image\//.test(m.img))post({...base,k:'msg',img:m.img});break;
      case 'food':post({...base,k:'msg',t:'אוכל ב-'+(m.time||'')+'?'+(m.text?' '+m.text:'')});break;
      case 'voice':break;
      default:if(m.text)post({...base,k:'msg',t:m.text});
    }
  }saveSeen()}
/* now playing on the owner's phone (live.js BuddyLiveMusic); kept until the song should end */
let musKey='',musT=0;
/* Spotify from anywhere (Gal 2026-12-14): the "buddy" function asks Spotify what the owner's account plays, on any device */
let spSrvOff=0;
/* Gal 2026-12-14: buttons were slow. Fast path: the screen gets the owner's short-lived Spotify token from the "buddy"
   function (op sptokfor) and talks to Spotify directly; the function's spnow/spctl stay as the fallback. */
const ST={tok:'',exp:0,no:0,pl:null,liked:{}};
async function stTok(){if(ST.tok&&Date.now()<ST.exp-30000)return ST.tok;if(Date.now()<ST.no)return'';try{const r=await sb.functions.invoke('buddy',{body:{op:'sptokfor',grp:P.grp,owner:OWNER}});
  if(r.data&&r.data.ok&&r.data.tok){ST.tok=r.data.tok;ST.exp=+r.data.exp||Date.now()+30*6e4;return ST.tok}}catch(_){}ST.no=Date.now()+5*6e4;return''}
async function stApi(path,method='GET',body){const t=await stTok();if(!t)throw new Error('notok');const go=pp=>fetch('https://api.spotify.com/v1/me'+pp,{method,headers:{Authorization:'Bearer '+t,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});let r=await go(path);
  /* Gal 2026-12-20: has Premium. A refused player command = no active device / restricted action: retry once on the device, never say "Premium only" */
  if((r.status===403||r.status===404)&&method!=='GET'&&path.startsWith('/player')){try{const dj=await (await fetch('https://api.spotify.com/v1/me/player/devices',{headers:{Authorization:'Bearer '+t}})).json();const dv=(dj.devices||[]).find(x=>x.is_active)||(dj.devices||[])[0];if(dv&&dv.id)r=await go(path+(path.includes('?')?'&':'?')+'device_id='+encodeURIComponent(dv.id))}catch(_){}}
  if(r.status===401){ST.tok='';throw new Error('notok')}if(r.status===403&&(path.includes('library')||path.includes('tracks')||path.includes('playlists')))throw new Error('scope');if(!r.ok&&r.status!==204&&r.status!==202)throw new Error('x');
  return r.status===200&&(r.headers.get('content-type')||'').includes('json')?r.json():null}
async function stLib(m,id){const u=encodeURIComponent('spotify:track:'+id);try{return await stApi((m==='GET'?'/library/contains':'/library')+'?uris='+u,m)}catch(e){if(e.message==='notok'||e.message==='scope')throw e;return await stApi((m==='GET'?'/tracks/contains':'/tracks')+'?ids='+id,m)}}
async function stLiked(id){if(id in ST.liked)return ST.liked[id];try{const a=await stLib('GET',id);ST.liked[id]=Array.isArray(a)&&a[0]?1:0}catch(e){ST.liked[id]=-1}return ST.liked[id]}
let stPaused=0;
function sprPost(d){const f=frame();if(loaded&&f&&f.contentWindow){try{f.contentWindow.postMessage(d,location.origin)}catch(e){}}}
async function spNowPoll(){if(document.hidden||!sb||!P||!OWNER)return;
  if(await stTok()){try{const j=await stApi('/player');const it=j&&j.item;if(it&&Date.now()-(ST.plAt||0)>10*6e4)stLists();
    if(!it||it.type&&it.type!=='track'){ST.pl=null;musShow({on:0});sprPost({buddy:'voice',k:'spr',off:1});return}
    const pl=!!j.is_playing,id=it.id||'',title=String(it.name||''),artist=(it.artists||[]).map(a=>a.name).join(', ');ST.pl=pl;
    if(pl)stPaused=0;else if(!stPaused)stPaused=Date.now();
    musShow(pl?{on:1,title,artist,bpm:0,until:Date.now()+Math.max(0,(+it.duration_ms||0)-(+j.progress_ms||0))+8000}:{on:0});
    if(!pl&&Date.now()-stPaused>15*6e4){sprPost({buddy:'voice',k:'spr',off:1});return}
    const prog=+j.progress_ms||0,dur=+it.duration_ms||0,ts=Date.now(),send=()=>sprPost({buddy:'voice',k:'spr',id,title,artist,album:'',playing:pl,liked:id in ST.liked?ST.liked[id]:-1,shuf:j.shuffle_state==null&&j.smart_shuffle==null?undefined:!!(j.shuffle_state||j.smart_shuffle),prog,dur,ts});send();if(!(id in ST.liked))stLiked(id).then(send);return}catch(e){if(e.message!=='notok')return}}
  if(Date.now()<spSrvOff)return;try{const r=await sb.functions.invoke('buddy',{body:{op:'spnow',grp:P.grp,owner:OWNER,liked:1}});
  if(r.error||!r.data||!r.data.ok){if(r.error)spSrvOff=Date.now()+3e5;return}const d=r.data;if(d.none)return;
  musShow(d.on?{on:1,title:d.title,artist:d.artist,bpm:0,until:Date.now()+Math.max(0,(d.dur||0)-(d.prog||0))+8000}:{on:0});
  /* the Spotify remote on this screen too (Gal 2026-12-14): same 'spr' state the phone app gives its buddy */
  sprPost(d.on&&d.id?{buddy:'voice',k:'spr',id:d.id,title:d.title,artist:d.artist,album:'',playing:true,liked:d.liked===1||d.liked===0?d.liked:-1,prog:+d.prog||0,dur:+d.dur||0,ts:Date.now()}:{buddy:'voice',k:'spr',off:1})}catch(e){}}
/* remote buttons on this screen: straight to Spotify when we have the token, else through the "buddy" function */
async function stAct(k,o){if(!(await stTok()))return false;
  if(k==='next')await stApi('/player/next','POST');else if(k==='prev')await stApi('/player/previous','POST');
  else if(k==='toggle'){let pl=ST.pl;if(pl==null){const j=await stApi('/player/currently-playing');pl=!!(j&&j.is_playing)}await stApi(pl?'/player/pause':'/player/play','PUT');ST.pl=!pl}
  else if(k==='like'){const j=await stApi('/player/currently-playing');const id=j&&j.item&&j.item.id;if(!id)return true;const was=await stLiked(id),v=was===1?0:1;await stLib(v?'PUT':'DELETE',id);ST.liked[id]=v}
  else if(k==='shuf')await stApi('/player/shuffle?state='+(o&&o.on!=null?!!o.on:true),'PUT');
  else if(k==='pl'&&o&&(o.uri==='liked'||/^spotify:/.test(String(o.uri||'')))){let u=String(o.uri);if(u==='liked'){if(!ST.uid){const me=await stApi('').catch(()=>null);ST.uid=(me&&me.id)||''}u='spotify:user:'+ST.uid+':collection'}await stApi('/player/play','PUT',{context_uri:u})}
  return true}
/* the owner's playlists as covers on the remote (Gal 2026-12-20) */
/* Gal 2026-12-21: Spotify may be signed in (with the playlist permission) on another app device of this buddy, e.g. the Android
   app next to this screen. When the owner's sign-in can't read playlists, ask those devices' sign-ins for the list */
const plMap=j=>((j&&j.items)||[]).filter(x=>x&&x.uri).map(x=>({n:x.name||'',uri:x.uri,img:(x.images&&x.images.length?(x.images[x.images.length>1?1:0]||x.images[0]).url:'')||''}));
async function stListsOther(){for(const u of OWN){if(u===OWNER||u===uid)continue;try{const r=await sb.functions.invoke('buddy',{body:{op:'sptokfor',grp:P.grp,owner:u}});const t=r.data&&r.data.ok&&r.data.tok;if(!t)continue;
  const q=await fetch('https://api.spotify.com/v1/me/playlists?limit=20',{headers:{Authorization:'Bearer '+t}});if(!q.ok)continue;const L=plMap(await q.json());if(L.length)return L}catch(_){}}return null}
async function stLists(){ST.plAt=Date.now();try{const L2=await (async()=>{try{const j=await stApi('/playlists?limit=20');const L=plMap(j);return L.length?L:null}catch(e){return null}})()||await stListsOther();if(L2){sprPost({buddy:'voice',k:'spl',L:L2});return}}catch(_){}try{const j=await stApi('/playlists?limit=20');const L=((j&&j.items)||[]).filter(x=>x&&x.uri).map(x=>({n:x.name||'',uri:x.uri,img:(x.images&&x.images.length?(x.images[x.images.length>1?1:0]||x.images[0]).url:'')||''}));sprPost({buddy:'voice',k:'spl',L,err:L.length?'':'none'})}catch(e){sprPost({buddy:'voice',k:'spl',L:[],err:/scope/.test(String(e&&e.message))?'scope':'x'})}}
addEventListener('message',async e=>{const f=frame();if(!f||e.source!==f.contentWindow)return;const d=e.data;if(!d||d.buddy!=='sp'||!sb||!P||!OWNER)return;if(d.k==='lists'){stLists();return}
  if(!['toggle','next','prev','like','shuf','pl'].includes(d.k))return;
  let done=false;try{done=await stAct(d.k,d)}catch(er){if(er.message!=='notok'){sprPost({buddy:'voice',k:'spr',err:er.message==='scope'?'scope':'x'});done=true}}
  if(!done&&(d.k==='shuf'||d.k==='pl'))return;
  if(!done){try{const r=await sb.functions.invoke('buddy',{body:{op:'spctl',grp:P.grp,owner:OWNER,k:d.k}});
    if(r.error||!r.data||!r.data.ok){const err=(r.data&&r.data.err)||'x';if(err!=='premium')sprPost({buddy:'voice',k:'spr',err:err==='scope'?'scope':'x'})}}catch(_){}}
  if(d.k!=='like'){setTimeout(spNowPoll,250);setTimeout(spNowPoll,900)}setTimeout(spNowPoll,2500)});
setInterval(spNowPoll,5000);setTimeout(spNowPoll,2500);
async function pullMusic(){const r=await sb.from('docs').select('data').eq('grp',P.grp).eq('coll','music').eq('id',OWNER).maybeSingle();const d=r.data&&r.data.data;musShow(d)}
function musShow(d){const on=!!(d&&d.on&&Date.now()<(+d.until||0));const k=on?d.title+'|'+d.artist:'';clearTimeout(musT);if(on)musT=setTimeout(()=>musShow(null),Math.min(36e5,(+d.until)-Date.now()));const f=frame();if(!loaded||!f||!f.contentWindow||k===musKey)return;musKey=k;
  try{f.contentWindow.postMessage(on?{buddy:'voice',k:'music',on:1,title:d.title,artist:d.artist,bpm:d.bpm||0}:{buddy:'voice',k:'music',on:0},location.origin)}catch(e){}}
async function fetchColl(c){const r=await sb.from('docs').select('id,data,at').eq('grp',P.grp).eq('coll',c).order('at',{ascending:false}).limit(30);return r.error?null:r.data}
async function refresh(c){try{
  if(!c||c==='live'){const r=await fetchColl('live');if(r)onLive(r)}
  if(!c||c==='msgs'){const r=await fetchColl('msgs');if(r)onMsgs(r)}
  if(!c||c==='members'||c==='look')await loadFriends();
  if(!c||c==='prof')pullProf(await owners());
  if(!c||c==='music')await pullMusic();
  if((!c||c==='otp')&&window.BuddyOtp&&window.BuddyOtp.on){const r=await sb.from('docs').select('id,data').eq('grp',P.grp).eq('coll','otp');for(const x of(r.data||[]))if(/_pk$/.test(x.id)&&OWN.has(x.id.slice(0,-3)))window.BuddyOtp.packs(x.data);else if(!/_pk$/.test(x.id)){const o=await window.BuddyOtp.open(x.data);if(o)post({k:'otp',code:o.code,src:o.from})}} /* SMS codes, pwa/otp.js */
  if(c==='brain'&&window.BuddyBrain)window.BuddyBrain.kick();
}catch(e){console.warn('screen',e)}}

/* ---------- out: what the buddy does here goes out as the owner ---------- */
addEventListener('message',async e=>{const f=frame();if(e.source!==f.contentWindow)return;const d=e.data;if(!d||d.buddy!=='out'||!sb||!P||!REAL)return;
  try{const at=Date.now(),id=at.toString(36)+Math.random().toString(36).slice(2,8);
    if(d.k==='heart'){await put('msgs',id,{from:OWNER,to:['all'],at,kind:'heart'});sb.functions.invoke('notify',{body:{op:'send',grp:P.grp,to:['all'],kind:'heart'}}).then(()=>{},()=>{});return}
    if(d.k==='state'){await put('state',OWNER,{mode:String(d.mode||'').slice(0,12),face:String(d.face||'').slice(0,12),at});return} /* watch mirror */
    const p=uidOf(d.to);if(!p)return;await put('live',id,{from:OWNER,to:[p.id],k:d.k,face:d.face||null,at});
  }catch(err){console.warn('screen out',err)}});
async function put(c,id,obj){const r=await sb.from('docs').upsert({grp:P.grp,coll:c,id,data:obj,at:obj.at,created_by:uid,updated_at:new Date().toISOString()});if(r.error)throw r.error}

/* ---------- live updates: realtime + a small check every 4 s (realtime can sleep on tablets) ---------- */
function listen(){
  const tm={};const bump=c=>{clearTimeout(tm[c||'*']);tm[c||'*']=setTimeout(()=>refresh(c),150)};
  sb.channel('scr-'+P.grp).on('postgres_changes',{event:'*',schema:'public',table:'docs',filter:'grp=eq.'+P.grp},p=>bump((p.new&&p.new.coll)||(p.old&&p.old.coll))).subscribe();
  let last='';setInterval(async()=>{if(document.hidden)return;try{
    const r=await sb.from('docs').select('coll,updated_at').eq('grp',P.grp).order('updated_at',{ascending:false}).limit(8);
    if(!r.error&&r.data&&r.data.length){const top=r.data[0].updated_at;if(last&&top!==last)new Set(r.data.filter(x=>x.updated_at>last).map(x=>x.coll)).forEach(bump);last=top}}catch(e){}},4000);
  setInterval(()=>bump('prof'),60e3);setInterval(names,30e3);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)bump()});addEventListener('online',()=>bump())}

async function start(){
  if(!P){showPair();showBuddy();return}
  showBuddy();
  if(!await connect()){setTimeout(start,15e3);return}
  const ok=await sb.from('group_members').select('user_id').eq('grp',P.grp).eq('user_id',uid).maybeSingle();
  if(ok.error){setTimeout(start,15e3);return}
  if(!ok.data){/* the group got a new code (Gal 2026-12-14): follow it */try{const w=await sb.functions.invoke('buddy',{body:{op:'where',g:P.grp}});const nc=w.data&&w.data.code;if(nc){P.grp=nc;LS.set(PK,JSON.stringify(P));LS.set('buddyLastGrp1',nc);location.reload();return}}catch(e){}
    P=null;LS.set(PK,null);showPair('המסך נותק מהבאדי. צריך קוד חדש מהטלפון.');return}
  if(await vaultPull()){location.reload();return}setInterval(async()=>{if(!document.hidden&&await vaultPull())location.reload()},120e3);
  const rows=await owners();await pullProf(rows);await loadFriends();await refresh('live');await refresh('msgs');listen();
  if(window.BuddyBrain)window.BuddyBrain.attach({app:false,frame,owner:()=>OWNER,me:()=>uid,
    list:async own=>{const r=await sb.from('docs').select('id,data,at').eq('grp',P.grp).eq('coll','brain').like('id',own+'_%');return r.data||[]},
    put:(id,obj)=>put('brainin',id,{...obj,at:obj.at}),set:(c,id,obj)=>put(c,id,obj),
    get:async(c,id)=>{const r=await sb.from('docs').select('data').eq('grp',P.grp).eq('coll',c).eq('id',id).maybeSingle();return r.data&&r.data.data}});
  st='הבאדי של '+(nameOf(OWNER)!=='חבר/ה'?nameOf(OWNER):'הבעלים')}

/* ---------- pairing screen ---------- */
function showPair(msg){$('pairSheet').hidden=false;$('pairMsg').textContent=msg||'';const lg=LS.get('buddyLastGrp1');if(lg&&!$('pairGrp').value)$('pairGrp').value=lg;
  setTimeout(()=>{if(!matchMedia('(pointer:coarse)').matches)($('pairGrp').value?$('pairIn'):$('pairGrp')).focus()},300)}
async function tryPair(code,code2){$('pairMsg').textContent='מתחבר...';const r=await pair(code,code2);
  const T={ok:'מחובר! עוד רגע הוא יתעורר.',bad:'צריך את שני הקודים: קוד הקבוצה וקוד הפיקורו (4 עד 12 אותיות באנגלית או ספרות)',group:'לא מצאתי קבוצה עם הקוד הזה',code:'קוד הפיקורו לא נכון (או שזה קוד זמני שפג). בודקים בטלפון: הגדרות, להפוך מסך לבאדי.',net:'אין חיבור לשרת כרגע. בודקים את האינטרנט ומנסים שוב.'};
  $('pairMsg').textContent=T[r]||'';if(r==='ok')setTimeout(()=>location.replace(location.pathname),900)}
async function tryPairKeep(code){$('pairMsg').textContent='מתחבר...';const r=await pair(code);if(r==='ok'){$('pairSheet').hidden=true;location.reload()}else showPair('הקישור לא עבד (אולי עברו 24 שעות). אפשר ליצור חדש באפליקציה.')}
$('pairForm').addEventListener('submit',e=>{e.preventDefault();const g=$('pairGrp').value.trim(),c=$('pairIn').value.trim();tryPair(g&&c?g:(c||g),g&&c?c:'')});
$('pairGrp').addEventListener('keydown',e=>{if(e.key==='Enter'&&!$('pairIn').value){e.preventDefault();$('pairIn').focus()}});
{const vk=location.hash.match(/[#&]k=([A-Za-z0-9_-]{20,})/);if(vk)LS.set('buddyVaultK1',vk[1]);}
/* Gal 2026-12-20: ?home=1 = the home-screen shortcut made in the app. In the browser: pair, keep the address (with the code) and show how to add it.
   As the home-screen icon: pair only the first time, after that the code in the address is ignored. */
const HOME=/[?&]home=1/.test(location.search),SOLO=matchMedia('(display-mode: standalone)').matches||matchMedia('(display-mode: fullscreen)').matches||navigator.standalone===true,IOS=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
if(HOME&&!SOLO&&IOS){const ml=document.querySelector('link[rel=manifest]');if(ml)ml.remove()}/* so the icon keeps this address */
let bip=null;addEventListener('beforeinstallprompt',e=>{e.preventDefault();bip=e;const b=document.getElementById('hInst');if(b)b.hidden=false});
function homeHelp(){const s=document.createElement('div');s.className='sheet';s.setAttribute('role','dialog');s.innerHTML='<div class="card"><h1>עוד צעד אחד</h1><p id="hTx"></p><div class="menu"><button class="b" type="button" id="hInst" hidden>התקנה למסך הבית</button><button class="g" type="button" id="hOk">אחר כך</button></div></div>';document.body.append(s);
  s.querySelector('#hTx').textContent=IOS?'לוחצים על כפתור השיתוף של Safari (ריבוע עם חץ למעלה), ואז "הוספה למסך הבית" ו"הוסף". מהאייקון '+nm()+' ייפתח ישר במסך מלא.':'לוחצים "התקנה למסך הבית" (או בתפריט ⋮ של כרום: "הוספה למסך הבית"). מהאייקון '+nm()+' ייפתח ישר במסך מלא.';
  if(bip)s.querySelector('#hInst').hidden=false;s.querySelector('#hInst').onclick=async()=>{if(!bip)return;bip.prompt();try{const r=await bip.userChoice;if(r&&r.outcome==='accepted'){s.querySelector('#hTx').textContent='נוסף למסך הבית ✓';setTimeout(()=>s.remove(),1500)}}catch(_){}bip=null};
  s.querySelector('#hOk').onclick=()=>s.remove()}
{const h=location.hash.match(/pair=([^&]+)/);if(h){const c=decodeURIComponent(h[1]);
  if(HOME&&!SOLO){(async()=>{if(!P){await tryPairKeep(c)}homeHelp()})()}
  else if(HOME&&SOLO&&P){history.replaceState(null,'',location.pathname+location.search)}
  else{history.replaceState(null,'',location.pathname);if(!P||c)tryPair(c).then(()=>{})}}}

/* ---------- keep the screen on ---------- */
let wl=null;async function wake(){try{if('wakeLock'in navigator&&!document.hidden&&!wl){wl=await navigator.wakeLock.request('screen');wl.addEventListener('release',()=>{wl=null})}}catch(e){}}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)wake()});wake();setInterval(wake,60e3);
['pointerdown','keydown'].forEach(ev=>addEventListener(ev,wake,{passive:true}));

/* ---------- corner buttons appear for a few seconds when the screen is touched ---------- */
let awT=0;function awake(){document.body.classList.add('awake');clearTimeout(awT);awT=setTimeout(()=>document.body.classList.remove('awake'),5000)}
addEventListener('message',e=>{if(e.source===frame().contentWindow)awake()});
frame().addEventListener('load',()=>{try{const w=frame().contentWindow;w.addEventListener('pointerdown',()=>{awake();wake()},{passive:true})}catch(e){}});
$('menuBtn').onclick=()=>{$('menuSt').textContent=P?(st||'מתחבר...')+(friends.length?' · '+friends.length+' חברים בקבוצה':'')+(window.BuddyBrain&&window.BuddyBrain.alive?' · המוח בשרת מחובר':''):'עוד לא מחובר';$('mTip').hidden=true;$('mUnpair').hidden=!P;$('menuSheet').hidden=false};
$('mClose').onclick=()=>{$('menuSheet').hidden=true};
/* Gal 2026-12-20: the brain's dashboard (on the server phone) opens this screen with ?from=brain; from then on the menu offers the way back. */
/* Gal 2026-12-21: from the brain's "פיקורו במסך מלא" (fs=1): a clear button turns on full screen (browsers need a tap; taps inside the buddy frame don't reach this page) */
try{const d=document.documentElement,f=d.requestFullscreen||d.webkitRequestFullscreen;if(/[?&]fs=1/.test(location.search)&&f&&!document.fullscreenElement){const b=document.createElement('button');b.type='button';b.textContent='מסך מלא';b.setAttribute('aria-label','פיקורו במסך מלא');
 b.style.cssText='position:fixed;z-index:50;top:max(14px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);padding:12px 22px;border-radius:999px;border:0;background:#9ff3e1;color:#0b0a10;font:700 17px Rubik,system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.5)';
 b.onclick=()=>{try{const r=f.call(d,{navigationUI:'hide'});if(r&&r.catch)r.catch(()=>{})}catch(e){}b.remove()};document.body.append(b);setTimeout(()=>b.remove(),20000)}}catch(e){}
try{if(/[?&]from=brain/.test(location.search))localStorage.setItem('fromBrain1','1');const lh=/^(localhost|127\.0\.0\.1)$/.test(location.hostname);if(localStorage.getItem('fromBrain1')||lh)$('mBrain').hidden=false}catch(e){}
$('mFull').onclick=()=>{const d=document.documentElement,f=d.requestFullscreen||d.webkitRequestFullscreen;if(f){try{f.call(d)}catch(e){}$('menuSheet').hidden=true}else{$('mTip').hidden=false;$('mTip').textContent='באייפד: שיתוף ← הוסף למסך הבית. פותחים מהאייקון והוא במסך מלא.'}};
$('mInstall').onclick=()=>{$('mTip').hidden=false;$('mTip').textContent='אייפד/אייפון: ב-Safari, כפתור השיתוף ← "הוסף למסך הבית". אנדרואיד/מחשב: תפריט הדפדפן ← "התקנה". כדי שהמסך לא ייכבה: הגדרות ← תצוגה ובהירות ← נעילה אוטומטית ← אף פעם.'};
$('mUnpair').onclick=async()=>{if(!confirm('לנתק את המסך הזה מהבאדי?'))return;try{if(sb&&P)await sb.from('group_members').delete().eq('grp',P.grp).eq('user_id',uid)}catch(e){}LS.set(PK,null);LS.set('buddyCfg1',null);LS.set('buddyMem1',null);location.reload()};

/* ---------- voice (where the browser can listen): the mic button talks to the buddy ---------- */
const canHear=!!(window.SpeechRecognition||window.webkitSpeechRecognition);
if(canHear){const b=$('micBtn');b.hidden=false;b.onclick=()=>{awake();try{window.BuddyVoice&&window.BuddyVoice.listen()}catch(e){}}}

window.BuddyScreen={get paired(){return P},get client(){return sb},get owner(){return OWNER},get friends(){return friends},pair:tryPair};
/* Gal 2026-12-21: on the server phone (the brain answers on localhost) there is only ONE app: this screen hands over to it
   (index.html takes this screen's buddy, see cloud.js adopt) and opens it in Pikoro full screen */
if(P&&!/[?&]stay=1/.test(location.search)){const c=new AbortController();setTimeout(()=>c.abort(),2500);
  fetch('http://localhost:8790/state',{mode:'no-cors',cache:'no-store',signal:c.signal}).then(()=>location.replace('index.html?from=screen&fs=1'),()=>{})}
start();
})();
