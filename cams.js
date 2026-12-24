/* Tuya cameras on Pikoro (Gal 2026-12-21: "connect my Tuya cameras so I can watch them from Pikoro, anywhere").
   The Supabase function "buddy" holds the Tuya keys and asks Tuya for a live HLS link (ops camlist / camstream).
   This file: the camera list (cached), a full-screen live viewer, the settings card (app only), the cameras in the
   buddy's smart-home ring (sim asks window.BuddyCams.items()) and the spoken/typed "תראה לי את המצלמה בסלון".
   Plays HLS natively on iPhone/iPad Safari, with hls.js elsewhere (loaded only when a camera opens). When Tuya's
   video server refuses the browser (CORS), it plays through the function's relay link instead. */
(function(){
'use strict';
const LS={get:k=>{try{return localStorage.getItem(k)}catch(e){return null}},set:(k,v)=>{try{localStorage.setItem(k,v)}catch(e){}}};
const KEY='buddyCams1';
const VER=(()=>{try{return new URL(document.currentScript.src).searchParams.get('v')||'dev'}catch(e){return'?'}})();
let CAMS=[];try{CAMS=JSON.parse(LS.get(KEY)||'[]')||[]}catch(e){CAMS=[]}
const el=(t,css,x)=>{const e=document.createElement(t);if(css)e.style.cssText=css;if(x!=null)e.textContent=x;return e};

/* ---------- server ---------- */
function ctx(){const S=window.BuddyScreen;if(S&&S.paired&&S.client)return{c:S.client,grp:S.paired.grp,ready:Promise.resolve()};
  const B=window.BuddyServer;if(B&&B.client)return{c:B.client,get grp(){return B.group},ready:B.ready};return null}
async function call(body){const x=ctx();if(!x)throw new Error('אין חיבור לשרת');await x.ready;
  const r=await x.c.functions.invoke('buddy',{body:{...body,grp:x.grp}});
  let d=r.data;if(!d&&r.error&&r.error.context&&r.error.context.json){try{d=await r.error.context.json()}catch(e){}}
  if(!d)throw new Error('השרת לא ענה');return d}
const ERR={notuya:'עוד לא הדבקנו את המפתחות של Tuya (בכרטיס המצלמות, "מפתחות של Tuya").',owner:'רק מי שחיבר את המצלמות יכול לצפות בהן.',signin:'אין חיבור לשרת.',nourl:'המצלמה לא החזירה וידאו.'};
function why(d){if(!d)return'משהו השתבש.';if(d.err==='tuya'){const m=String(d.msg||'');
  if(/permission|not subscribe|service/i.test(m)||d.code===1106||d.code===28841105)return'צריך להפעיל ב-Tuya את השירות IoT Video Live Stream. (Tuya: '+(d.code||'')+' '+m+')';
  if(/offline/i.test(m))return'המצלמה לא מחוברת לרשת כרגע.';return'Tuya ענו: '+(m||d.code||'שגיאה')}
  if(/^tuya/.test(String(d.err||''))){const m=String(d.err);if(/sign invalid|1004/.test(m))return'ה-Access ID או ה-Secret בשרת לא נכונים.';if(/data center|2406|2009/.test(m))return'מרכז הנתונים בשרת לא תואם לחשבון. בודקים את TUYA_HOST.';return m}
  return ERR[d.err]||String(d.err||'משהו השתבש.')}
async function refresh(claim){const d=await call({op:'camlist',claim:!!claim});if(!d.ok)throw new Error(why(d));
  CAMS=(d.cams||[]).map(c=>({id:c.id,name:c.name,online:c.online}));LS.set(KEY,JSON.stringify(CAMS));return{cams:CAMS,all:d.all||0}}

/* ---------- viewer ---------- */
let V=null;
function hlsLib(){if(window.Hls)return Promise.resolve(window.Hls);return new Promise((ok,no)=>{const s=document.createElement('script');s.src='vendor/hls.min.js?v=175f';s.onload=()=>ok(window.Hls);s.onerror=()=>no(new Error('hls'));document.head.append(s)})}
function build(){if(V)return V;
  const o=el('div','position:fixed;inset:0;z-index:2147483000;background:#09080d;display:flex;flex-direction:column;color:#fff;font-family:Rubik,system-ui,sans-serif;direction:rtl;touch-action:manipulation');
  o.setAttribute('role','dialog');o.setAttribute('aria-label','מצלמה');
  const top=el('div','display:flex;align-items:center;gap:10px;padding:calc(env(safe-area-inset-top,0px) + 10px) 14px 10px');
  const name=el('div','flex:1;font-size:19px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap');
  const live=el('span','font-size:12px;font-weight:700;letter-spacing:.5px;padding:3px 8px;border-radius:99px;background:#d33a4a;display:none','LIVE');
  const mute=el('button','width:44px;height:44px;border-radius:50%;border:0;background:#25222e;color:#fff;font-size:19px','🔇');mute.setAttribute('aria-label','קול');
  const x=el('button','width:44px;height:44px;border-radius:50%;border:0;background:#25222e;color:#fff;font-size:22px','✕');x.setAttribute('aria-label','סגירה');
  const ver=el('span','font-size:11px;color:#6d6880;direction:ltr','v'+VER);
  top.append(name,ver,live,mute,x);
  const stage=el('div','flex:1;position:relative;display:flex;align-items:center;justify-content:center;min-height:0');
  const vid=el('video','width:100%;height:100%;object-fit:contain;background:#000');vid.playsInline=true;vid.muted=true;vid.autoplay=true;vid.setAttribute('playsinline','');vid.setAttribute('webkit-playsinline','');
  const st=el('div','position:absolute;inset:auto 20px;text-align:center;font-size:17px;line-height:1.5;color:#cfd6e4;pointer-events:none');
  const again=el('button','position:absolute;bottom:24px;padding:12px 22px;border-radius:99px;border:0;background:#9ff3e1;color:#09080d;font-size:16px;font-weight:700;display:none','לנסות שוב');
  const dg=el('pre','position:absolute;top:10px;left:10px;right:10px;margin:0;padding:10px;border-radius:12px;background:rgba(20,18,28,.92);color:#cfd6e4;font:12px/1.45 ui-monospace,Menlo,monospace;direction:ltr;text-align:left;white-space:pre-wrap;word-break:break-all;display:none;max-height:45%;overflow:auto');
  const info=el('div','position:absolute;left:8px;right:8px;bottom:6px;font:11px/1.35 ui-monospace,Menlo,monospace;color:#b9b4c8;background:rgba(0,0,0,.55);padding:4px 6px;border-radius:8px;direction:ltr;text-align:left;word-break:break-all;display:none;pointer-events:none');
  stage.append(vid,st,again,dg,info);
  const bar=el('div','display:flex;gap:8px;overflow-x:auto;padding:10px 14px calc(env(safe-area-inset-bottom,0px) + 12px)');
  o.append(top,stage,bar);
  x.onclick=close;mute.onclick=()=>{vid.muted=!vid.muted;mute.textContent=vid.muted?'🔇':'🔊';if(!vid.muted)vid.play().catch(()=>{})};
  again.onclick=()=>V.id&&play(V.id);
  /* Gal 2026-12-24: LIVE showed over a black picture. LIVE only once a real frame has a size */
  const pic=()=>{if(okPic(vid)){st.textContent='';live.style.display='';again.style.display='none'}};['playing','resize','timeupdate','loadeddata'].forEach(k=>vid.addEventListener(k,pic));
  vid.addEventListener('waiting',()=>{if(V&&V.on)st.textContent='טוען...'});
  addEventListener('keydown',e=>{if(e.key==='Escape'&&V&&V.on)close()});
  document.addEventListener('visibilitychange',()=>{if(!V||!V.on)return;if(document.hidden)stop();else if(V.id)play(V.id)});
  V={o,name,live,vid,st,again,dg,info,bar,mute,hls:null,id:null,on:false,n:0};return V}
function chips(){const v=V;v.bar.textContent='';v.bar.style.display=CAMS.length>1?'flex':'none';
  for(const c of CAMS){const b=el('button','flex:none;padding:10px 16px;border-radius:99px;border:1px solid #3a3546;font-size:15px;color:#fff;background:'+(c.id===v.id?'#3b3550':'transparent'),c.name);b.onclick=()=>play(c.id);v.bar.append(b)}}
function stop(){const v=V;if(!v)return;if(v.hls){try{v.hls.destroy()}catch(e){}v.hls=null}try{v.vid.pause();v.vid.removeAttribute('src');v.vid.load()}catch(e){}v.live.style.display='none'}
function fail(t,diag){const v=V;if(diag)report('fail',diag,t);stop();v.st.textContent=t;v.again.style.display='';v.dg.textContent='';v.dg.style.display='none';
  if(diag&&diag.length){v.dg.textContent=diag.join('\n');v.dg.style.display=''}}
/* Gal 2026-12-24 ("looks exactly the same"): every try writes a one-line technical summary at the bottom
   of the video (version, codec, size, brightness, frames, player events), so one photo of the screen tells what happened */
/* a real picture = size known, time moving, no decoder error (Android Chrome reported 1920x1080 with 0 frames) */
const okPic=vid=>vid.videoWidth>0&&vid.currentTime>0.2&&!vid.error;
/* Gal 2026-12-24: Android Chrome now says it plays HLS itself, but its own player can't read the camera's H.265 stream
   (DEMUXER_ERROR_COULD_NOT_PARSE). So hls.js everywhere except Apple devices, whose own player reads H.265 fine */
const mse=()=>!!window.MediaSource;
const apple=/iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent)&&!/Chrome|CriOS|Android/.test(navigator.userAgent)||/iPhone|iPad|iPod/.test(navigator.userAgent);
const nativeHls=vid=>(apple||!mse())&&!!vid.canPlayType('application/vnd.apple.mpegurl');
/* Gal 2026-12-24: frames arrived but were all black. Ask the camera's own switches; privacy mode = black picture */
async function camState(id,n){const v=V;let d;try{d=await call({op:'camstatus',id})}catch(e){return}if(!v||n!==v.n)return;
  if(!d||!d.ok){v.stx='status: '+(d&&(d.msg||d.err)||'?');return}
  const st=d.st||{};const keys=['basic_private','basic_indicator','basic_flip','basic_osd','motion_switch','record_switch','sd_status','wireless_awake','basic_nightvision','ipc_work_mode','wireless_electricity'];
  v.stx='status: '+keys.filter(k=>k in st).map(k=>k.replace(/^basic_/,'')+'='+st[k]).join(' ')+' ('+Object.keys(st).length+')';
  if(st.basic_private===true){const b=el('button','position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);padding:14px 24px;border-radius:99px;border:0;background:#9ff3e1;color:#09080d;font-size:17px;font-weight:700','המצלמה במצב פרטיות. לכבות אותו?');
    v.st.textContent='';b.onclick=async()=>{b.disabled=true;b.textContent='מכבה...';try{const r=await call({op:'camprivacy',id});if(!r.ok)throw 0;b.remove();setTimeout(()=>{if(V&&V.on&&V.id===id)play(id)},3000)}catch(e){b.textContent='לא הצלחתי. אפשר לכבות באפליקציית Smart Life.'}};
    v.vid.parentNode.append(b);v.priv=b}}
function bright(vid){try{const c=document.createElement('canvas');c.width=32;c.height=18;const x=c.getContext('2d');x.drawImage(vid,0,0,32,18);const d=x.getImageData(0,0,32,18).data;let s=0;for(let i=0;i<d.length;i+=4)s+=d[i]+d[i+1]+d[i+2];return Math.round(s/(d.length/4)/3)}catch(e){return'n/a '+(e.name||'')}}
function report(kind,diag,msg){const v=V;if(!v)return;const vid=v.vid;let hs='?';try{hs=window.MediaSource&&MediaSource.isTypeSupported('video/mp4;codecs="hvc1.1.6.L93.B0"')?'yes':'no'}catch(e){}
  const r={kind,ver:VER,ua:navigator.userAgent.slice(0,160),ms:Date.now()-(v.t0||Date.now()),diag:(diag||[]).filter(x=>!/^src:/.test(x)).map(x=>String(x).replace(/https?:\/\/\S+/g,'<url>')).slice(0,20),
    msg:msg?String(msg).slice(0,120):'',codec:v.codec||'',acodec:v.acodec||'',lastErr:String(v.lastErr||'').slice(0,160),ev:v.ev||[],
    w:vid.videoWidth,h:vid.videoHeight,rs:vid.readyState,ns:vid.networkState,t:Math.round(vid.currentTime*10)/10,paused:vid.paused,err:vid.error?vid.error.code+' '+(vid.error.message||''):'',
    bright:vid.videoWidth?bright(vid):'',hevc:hs,
    q:(()=>{try{const q=vid.getVideoPlaybackQuality&&vid.getVideoPlaybackQuality();return q?q.totalVideoFrames+'/'+q.droppedVideoFrames:''}catch(e){return''}})()};
  try{v.info.textContent='v'+VER+' | '+kind+' '+r.ms+'ms | '+(r.codec||'?')+(r.acodec?'+'+r.acodec:'')+' | '+r.w+'x'+r.h+' | bright '+r.bright+' | frames '+r.q+' | t '+r.t+(r.paused?' paused':'')+' | rs'+r.rs+' | h265 '+r.hevc+(r.err?' | err '+r.err:'')+(r.lastErr?' | '+r.lastErr:'')+(v.stx?' | '+v.stx:'')+' | '+r.ev.slice(0,8).join(' ');v.info.style.display=''}catch(e){}
}
/* Gal 2026-12-24: "loads a long time and then doesn't work". After a failure, look at what Tuya actually sends, so a screenshot says why */
async function probe(relay,diag){const get=async u=>{const ac=new AbortController(),t=setTimeout(()=>ac.abort(),12000);try{const r=await fetch(u,{signal:ac.signal,cache:'no-store'});return r}finally{clearTimeout(t)}};
  try{let r=await get(relay),txt=await r.text();diag.push('list: '+r.status+' '+txt.length+'b');
    let segs=!/^\s*#EXTM3U/.test(txt)?[]:txt.split('\n').map(x=>x.trim()).filter(x=>x&&!x.startsWith('#'));
    const tags=(txt.match(/#EXT[-A-Z]+/g)||[]).slice(0,6).join(' ');if(tags)diag.push('tags: '+tags);
    if(segs[0]&&/\.m3u8|%2Em3u8|m3u8/i.test(decodeURIComponent(segs[0]))){r=await get(segs[0]);txt=await r.text();diag.push('sub: '+r.status+' '+txt.length+'b');segs=txt.split('\n').map(x=>x.trim()).filter(x=>x&&!x.startsWith('#'))}
    diag.push('segs: '+segs.length);
    if(segs[0]){const q=await get(segs[0]);const b=await q.arrayBuffer();const u8=new Uint8Array(b.slice(0,4));diag.push('seg1: '+q.status+' '+b.byteLength+'b '+(q.headers.get('content-type')||'')+' '+[...u8].map(x=>x.toString(16).padStart(2,'0')).join(''))}
    else if(txt.length<400)diag.push(txt.replace(/https?:\/\/[^\s"]+/g,'<url>').slice(0,300))}
  catch(e){diag.push('probe: '+(e.name==='AbortError'?'no answer in 12 s':e.message))}}
async function attach(url,tmo){tmo=tmo||25000;const v=V,vid=v.vid,n=v.n;
  if(nativeHls(vid)||(!window.Hls&&!mse())){return new Promise((ok,no)=>{const off=()=>{vid.removeEventListener('playing',y);vid.removeEventListener('error',z);clearTimeout(t)};
    const y=()=>{off();ok()},z=()=>{const er=vid.error;off();no(new Error('media '+(er?er.code+' '+(er.message||''):'')))},t=setTimeout(()=>{off();no(new Error('slow '+vid.readyState+'/'+vid.networkState))},tmo);
    vid.addEventListener('playing',y);vid.addEventListener('error',z);vid.src=url;vid.play().catch(()=>{})})}
  const Hls=await hlsLib();if(!Hls||!Hls.isSupported())throw new Error('nohls');if(n!==v.n)return;
  return new Promise((ok,no)=>{const h=new Hls({lowLatencyMode:true,liveSyncDurationCount:2,manifestLoadingMaxRetry:2,fragLoadingMaxRetry:3});v.hls=h;let done=0;
    const t=setTimeout(()=>{if(!done){done=1;no(new Error('slow'))}},tmo);
    ['MANIFEST_PARSED','LEVEL_LOADED','FRAG_LOADED','FRAG_PARSED','BUFFER_CREATED','FRAG_BUFFERED'].forEach(k=>h.on(Hls.Events[k],(e,dd)=>{if(v.ev.length<40)v.ev.push(k+(k==='MANIFEST_PARSED'&&dd&&dd.levels?':'+dd.levels.map(l=>(l.videoCodec||'?')+'/'+(l.audioCodec||'-')+'/'+(l.width||0)+'x'+(l.height||0)).join(','):''))}));
    h.on(Hls.Events.BUFFER_CODECS,(e,d)=>{v.codec=(d&&d.video&&d.video.codec)||'no video track';v.acodec=(d&&d.audio&&d.audio.codec)||''});
    h.on(Hls.Events.ERROR,(e,d)=>{if(d&&!d.fatal)v.lastErr=(d.details||'')+(d.error&&d.error.message?' '+d.error.message:'')});
    h.on(Hls.Events.FRAG_BUFFERED,()=>{if(!done){done=1;clearTimeout(t);ok()}});
    h.on(Hls.Events.ERROR,(e,d)=>{if(!d||!d.fatal)return;if(!done){done=1;clearTimeout(t);no(new Error('hls '+d.type+' '+(d.details||'')+(d.response&&d.response.code!=null?' '+d.response.code:'')))}else{v.lastErr='fatal '+(d.details||'')+(d.error&&d.error.message?' '+d.error.message:'');v.fatal=1}});
    h.loadSource(url);h.attachMedia(vid);vid.play().catch(()=>{})})}
async function play(id){const v=build(),c=CAMS.find(x=>x.id===id)||{id,name:'מצלמה'};v.id=id;v.on=true;const n=++v.n;
  if(!v.o.isConnected)document.body.append(v.o);
  v.name.textContent=c.name;chips();stop();v.again.style.display='none';v.dg.style.display='none';v.info.style.display='none';v.st.textContent='מתחבר ל'+c.name+'...';
  let d;try{d=await call({op:'camstream',id})}catch(e){if(n===v.n)fail(e.message||'אין חיבור לשרת');return}
  if(n!==v.n)return;if(!d.ok){fail(why(d));return}
  const diag=[];try{diag.push('src: '+new URL(d.url).host)}catch(e){}diag.push('player: '+(nativeHls(v.vid)?'native':'hls.js'));
  const L=[['ישיר',d.url,15000],['דרך השרת',d.relay,25000]].filter(x=>x[1]);
  v.codec='';v.acodec='';v.lastErr='';v.fatal=0;v.stx='';if(v.priv){v.priv.remove();v.priv=null}v.ev=[];v.t0=Date.now();
  for(const[nm,u,tm]of L){try{await attach(u,tm);if(n!==v.n){stop();return}
      /* connected: wait for a real picture (H.265 cameras can play sound with a black picture) */
      for(let i=0;i<16&&!okPic(v.vid)&&!v.fatal&&!v.vid.error;i++){await new Promise(z=>setTimeout(z,500));if(n!==v.n)return}
      if(okPic(v.vid)){diag.push(nm==='ישיר'?'direct: picture':'relay: picture');setTimeout(()=>{if(n===v.n){report('ok',diag);camState(id,n)}},5000);
        /* keep the technical line fresh for half a minute (brightness, frames, time) */
        let k=0;const iv=setInterval(()=>{if(n!==v.n||++k>10){clearInterval(iv);return}report('live',diag)},3000);return}
      diag.push(nm==='ישיר'?'direct: no picture':'relay: no picture');diag.push('video codec: '+(v.codec||'?')+(v.acodec?'  audio: '+v.acodec:''));if(v.lastErr)diag.push('hls: '+v.lastErr);
      try{diag.push('h265 support: '+(window.MediaSource&&MediaSource.isTypeSupported('video/mp4;codecs="hvc1.1.6.L93.B0"')?'yes':'no'))}catch(_){}
      stop();fail('יש חיבור למצלמה, אבל התמונה לא מגיעה. צלם לי את המסך הזה.',diag);return}catch(e){if(n!==v.n)return;diag.push((nm==='ישיר'?'direct':'relay')+': '+(e.message||e));stop();v.st.textContent=nm==='ישיר'?'מנסה דרך השרת...':'בודק מה קרה...'}}
  if(v.codec)diag.push('video codec: '+v.codec+(v.acodec?'  audio: '+v.acodec:''));if(v.lastErr)diag.push('hls: '+v.lastErr);
  const hevc=/hvc|hev|hevc/i.test(v.codec||'')||/hev|hvc|hevc/i.test(v.lastErr||'');let hs=true;try{hs=!!(window.MediaSource&&MediaSource.isTypeSupported('video/mp4;codecs="hvc1.1.6.L93.B0"'))}catch(_){}
  if(hevc&&!hs){fail('המצלמה שולחת וידאו בפורמט H.265, והדפדפן הזה לא יודע להציג אותו.',diag);return}
  if(d.relay)await probe(d.relay,diag);if(n!==v.n)return;
  fail(c.online===false?c.name+' לא מחוברת לרשת כרגע.':'לא הצלחתי לפתוח את הווידאו של '+c.name+'. צלם לי את המסך הזה.',diag)}
function close(){if(!V)return;V.on=false;V.n++;stop();V.o.remove();V.id=null}
function find(t){t=String(t||'');if(!t)return CAMS[0]||null;const byId=CAMS.find(c=>c.id===t);if(byId)return byId;
  const q=t.replace(/[^\u0590-\u05FFa-z0-9 ]/gi,' ').toLowerCase();
  let best=null,bs=0;for(const c of CAMS){const w=c.name.toLowerCase().split(/\s+/).filter(x=>x.length>1);let s=0;for(const x of w){const y=x.replace(/^ה/,'');if(q.includes(y))s+=y.length}if(s>bs){bs=s;best=c}}
  return best||null}
async function open(t){if(!CAMS.length){try{await refresh(false)}catch(e){}}
  const c=find(t)||CAMS[0];if(!c){build();if(!V.o.isConnected)document.body.append(V.o);V.on=true;V.name.textContent='מצלמות';V.bar.style.display='none';fail('עוד לא חיברנו מצלמות. מחברים באפליקציה: הגדרות, חיבורים, מצלמות.');V.again.style.display='none';return}
  play(c.id)}

/* ---------- voice / typed ---------- */
function handle(q){q=String(q||'');if(!/מצלמ/.test(q))return null;
  if(!/(?:ת?ראה|תראי|הראה|תפתח|תפתחי|פתח|תציג|תציגי|להציג|לראות|מה (?:רואים|קורה|יש)|תן לי|תני לי|^ה?מצלמ)/.test(q))return null;
  if(!ctx())return null;
  const c=find(q.replace(/מצלמ\S*/g,''));const any=c||CAMS[0];
  if(!any){open('');return{say:'עוד לא חיברנו מצלמות. מחברים בהגדרות, חיבורים, מצלמות.',mood:'sad'}}
  open(any.id);return{say:'פותח את המצלמה, '+any.name+'.',mood:'focus'}}

/* ---------- buddy's smart-home ring ---------- */
const items=()=>CAMS.map(c=>({k:'cam|'+c.id,dev:'cam',label:c.name.slice(0,14),cam:c.id}));

/* ---------- settings card (phone app) ---------- */
function card(){if(window.BuddyScreen||!window.BuddyServer||document.getElementById('bvCams'))return;
  let anchor=null;for(const it of document.querySelectorAll('.it')){const l=it.querySelector('.lb');if(l&&l.textContent.trim().startsWith('הבית דרך אלקסה')){anchor=it;break}}
  if(!anchor)return;
  const it=el('div');it.className='it col';it.id='bvCams';
  const lb=el('div');lb.className='lb';lb.textContent='מצלמות (Tuya)';const sm=el('small',null,'צופים במצלמות של הבית מכל מקום: מהאפליקציה, מהבאדי ("תראה לי את המצלמה בסלון") ומהתפריט של הבית החכם.');lb.append(sm);
  /* Gal 2026-12-22: the Tuya keys are pasted here (no Supabase secrets step); they go to the server only, never stay on the phone */
  const keys=el('details','margin-top:8px');const sum=el('summary','cursor:pointer;font-size:15px','מפתחות של Tuya');keys.append(sum);
  const inp=(ph,lab)=>{const i=el('input');i.type='text';i.className='bv-inp';i.placeholder=ph;i.setAttribute('aria-label',lab);i.autocomplete='off';i.spellcheck=false;i.style.marginTop='6px';return i};
  const kId=inp('Access ID / Client ID','Access ID של Tuya'),kSec=inp('Access Secret / Client Secret','Access Secret של Tuya');
  const dc=el('select','margin-top:6px;width:100%');dc.className='bv-inp';dc.setAttribute('aria-label','מרכז נתונים');
  for(const[v,t]of[['openapi.tuyaeu.com','Central Europe'],['openapi-weaz.tuyaeu.com','Western Europe'],['openapi.tuyaus.com','Western America'],['openapi-ueaz.tuyaus.com','Eastern America'],['openapi.tuyain.com','India']]){const o=el('option',null,t);o.value=v;dc.append(o)}
  const save=el('button','margin-top:8px;width:100%','שמירה וחיבור');save.type='button';
  keys.append(kId,kSec,dc,save);
  const btn=el('button','margin-top:8px;width:100%');btn.type='button';
  const res=el('div','margin-top:6px;font-size:14px;font-weight:600');
  const list=el('div','margin-top:8px;display:grid;gap:6px');
  it.append(lb,keys,btn,res,list);anchor.after(it);
  keys.open=!CAMS.length;
  save.onclick=async()=>{const id=kId.value.trim(),sec=kSec.value.trim();if(!id||!sec){res.textContent='צריך להדביק את שני המפתחות.';res.style.color='#d33a4a';return}
    save.disabled=true;res.textContent='שומר...';res.style.color='';
    try{const d=await call({op:'camkeys',id,secret:sec,host:dc.value});if(!d.ok)throw new Error(d.err==='keys'?'אחד המפתחות לא נראה נכון. מעתיקים שוב מ-Overview.':why(d));
      kId.value='';kSec.value='';save.disabled=false;keys.open=false;btn.click();return}
    catch(e){res.textContent=e.message||'משהו השתבש.';res.style.color='#d33a4a'}save.disabled=false};
  const draw=()=>{btn.textContent=CAMS.length?'רענון רשימת המצלמות':'חיבור המצלמות';list.textContent='';
    for(const c of CAMS){const b=el('button','width:100%;text-align:right',(c.online===false?'⚪ ':'🟢 ')+c.name);b.type='button';b.onclick=()=>play(c.id);list.append(b)}};
  btn.onclick=async()=>{btn.disabled=true;res.textContent='בודק...';res.style.color='';
    try{const r=await refresh(true);res.textContent=r.cams.length?('מצאתי '+r.cams.length+' מצלמות. נגיעה במצלמה פותחת אותה.'):(r.all?'יש '+r.all+' מכשירים בחשבון, אבל אף אחד מהם לא מצלמה.':'החשבון מחובר, אבל אין בו מכשירים. מקשרים את אפליקציית Smart Life בפרויקט של Tuya.');res.style.color=r.cams.length?'#2f9e63':''}
    catch(e){res.textContent=e.message||'משהו השתבש.';res.style.color='#d33a4a'}
    btn.disabled=false;draw()};
  draw()}
let tries=0;const iv=setInterval(()=>{card();if(++tries>120||document.getElementById('bvCams'))clearInterval(iv)},500);
document.addEventListener('click',()=>setTimeout(card,50),true);

/* refresh the list quietly once a day, so new cameras show up */
setTimeout(()=>{const t=+(LS.get(KEY+'at')||0);if(CAMS.length&&Date.now()-t>864e5){LS.set(KEY+'at',String(Date.now()));refresh(false).catch(()=>{})}},8000);

window.BuddyCams={open,close,handle,items,refresh,get list(){return CAMS}};
})();
