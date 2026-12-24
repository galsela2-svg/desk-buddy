/* BuddyVoice: talk with the buddy, memory, to-dos, reminders, questions, flip reaction,
   voice style and voice messages to friends. Owned by the voice thread ("Muse Charm" features).
   Runs in the app page (index.html). Talks to the embedded simulator with
   postMessage {buddy:'voice', k:'listen'|'think'|'talk'|'idle'|'flip'|'unflip'|'remind'|'vmsg', text, ms}.
   Storage: localStorage buddyVoice1 (settings), buddyMem1 (memory). Reads buddyCfg1 (name, owner, city, homeAt, calUrl).
   Brain: local Hebrew intents first, then Gemini (free key, optional), then playful fallback lines. Never breaks. */
(()=>{'use strict';
const VK='buddyVoice1',MK='buddyMem1';const BV_VER=((document.currentScript&&document.currentScript.src||'').match(/v=([\w]+)/)||[])[1]||'dev';
const DEFV={style:'creature',voice:'',rate:1.05,pitch:1.35,wake:false,flip:true,key:'',tone:'playful'};
const clone=o=>JSON.parse(JSON.stringify(o));
function load(k,d){try{return Object.assign(clone(d),JSON.parse(localStorage.getItem(k)||'{}'))}catch(e){return clone(d)}}
let V=load(VK,DEFV),MEM=load(MK,{facts:[],tasks:[],rem:[],log:[],seenV:[],aiHint:0});
const saveV=()=>{try{localStorage.setItem(VK,JSON.stringify(V))}catch(e){}};
const saveM=()=>{MEM.log=MEM.log.slice(-40);MEM.facts=MEM.facts.slice(-60);MEM.seenV=MEM.seenV.slice(-200);MEM.tasks=MEM.tasks.filter(t=>!t.done||Date.now()-t.done<864e5*3);MEM.rem=MEM.rem.filter(r=>!r.done||Date.now()-r.done<864e5);try{localStorage.setItem(MK,JSON.stringify(MEM))}catch(e){}};
const cfg=()=>{try{return JSON.parse(localStorage.getItem('buddyCfg1')||'{}')}catch(e){return{}}};
const fem=()=>cfg().ownerG==='f',g=(m,f)=>fem()?f:m;
const bname=()=>(cfg().name||'פיקורו').trim(),oname=()=>(cfg().ownerName||'').trim();
const noEmo=t=>String(t||'').replace(/[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}️‍⃣]/gu,'').replace(/\s{2,}/g,' ').trim();
const pad=n=>String(n).padStart(2,'0'),hm=d=>pad(d.getHours())+':'+pad(d.getMinutes());
const pick=a=>a[Math.floor(Math.random()*a.length)];
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

/* ---------- bridge to the on-screen buddy ---------- */
function sim(k,o={}){const f=$('simFrame');const w=f&&!f.hidden&&f.contentWindow;if(!w)return;try{w.postMessage({buddy:'voice',k,...o},/^https?:$/.test(location.protocol)?location.origin:'*')}catch(e){}}

/* ---------- voice out ---------- */
/* iPhone: Web Audio is muted by the silent switch. 'playback' audio session (Safari 16.4+) and a silent <audio> loop make it play anyway. */
/* iPhone: 'ambient' lets the buddy's sounds mix with your music instead of stopping it (Gal). In silent mode the buddy is silent too. */
let unlocked=false;function unlockIOS(){if(unlocked)return;unlocked=true;try{if(navigator.audioSession)navigator.audioSession.type='ambient'}catch(e){}}
try{if(navigator.audioSession)navigator.audioSession.type='ambient'}catch(e){}
['pointerdown','touchend','keydown'].forEach(ev=>document.addEventListener(ev,()=>{unlockIOS();ac()},{passive:true}));
let AC=null;const ac=()=>{if(!AC){try{AC=new (window.AudioContext||window.webkitAudioContext)()}catch(e){}}if(AC&&AC.state==='suspended')AC.resume();return AC};
function quiet(){if(window.__scrOff)return true;const c=cfg();if(c.sound===false)return true;if(!c.quiet)return false;const n=new Date(),m=n.getHours()*60+n.getMinutes(),p=s=>{const[a,b]=String(s||'').split(':').map(Number);return a*60+(b||0)};const a=p(c.quietFrom||'22:00'),b=p(c.quietTo||'07:00');return a<b?m>=a&&m<b:m>=a||m<b}
/* how loud he is right now -> the buddy's mouth and body (sim 'level'). Only for sound we make ourselves (creature voice, Gemini voice);
   Google and phone voices can't be measured, there the buddy makes up a speech rhythm by himself. */
let LVA=null,LVT=0;function lvTap(node,A){try{if(!LVA||LVA.context!==A){LVA=A.createAnalyser();LVA.fftSize=1024}node.connect(LVA);clearInterval(LVT);const b=new Float32Array(LVA.fftSize);let q=0;
 LVT=setInterval(()=>{LVA.getFloatTimeDomainData(b);let s=0;for(let i=0;i<b.length;i++)s+=b[i]*b[i];const r=Math.sqrt(s/b.length);q=r>.002?0:q+1;if(q>25||!(talkU>Date.now())){clearInterval(LVT);LVT=0;sim('level',{v:0,src:'voice'});return}sim('level',{v:Math.min(1,r*5),src:'voice'})},45)}catch(e){}}
/* creature mumble: short syllables, pitch follows the sentence, rises on questions */
let MN=[];function hush(){MN.forEach(o=>{try{o.stop()}catch(e){}});MN=[];try{speechSynthesis.cancel()}catch(e){}try{gtStop()}catch(e){}try{wStop()}catch(e){}talkU=0}
/* creature voice: little vowel syllables shaped by formant filters (sounds like a tiny voice, not beeps). Hebrew letters pick the vowel. */
const VOW={a:[850,1350],e:[560,2000],i:[340,2500],o:[560,980],u:[400,900]};
function vowelOf(ch){if(/[אהע]/.test(ch))return'a';if(/[י]/.test(ch))return Math.random()<.6?'i':'e';if(/[ו]/.test(ch))return Math.random()<.5?'o':'u';return'aeoae'[Math.floor(Math.random()*5)]}
let NZ=null;function noiseBuf(A){if(NZ)return NZ;NZ=A.createBuffer(1,A.sampleRate*.08,A.sampleRate);const d=NZ.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;return NZ}
function mumble(text,ms){const A=ac();if(!A||quiet())return;MN=MN.filter(o=>o._e>A.currentTime);
 const letters=String(text).replace(/[^֐-׿a-zA-Z]/g,'');const n=Math.max(2,Math.min(18,Math.round(letters.length/2.4))),step=Math.min(.17,Math.max(.1,ms/1000/n)),q=/\?\s*$/.test(text),ex=/!\s*$/.test(text);
 const base=230*V.pitch*({calm:.9,drama:1.06}[V.tone]||1);let t=A.currentTime+.03;
 const out=A.createGain();out.gain.value=.55;const lp=A.createBiquadFilter();lp.type='lowpass';lp.frequency.value=3800;out.connect(lp).connect(A.destination);lvTap(lp,A);
 for(let k=0;k<n;k++){const last=k===n-1,ch=letters[Math.floor(k/n*letters.length)]||'א',vw=VOW[vowelOf(ch)],dur=step*(.78+Math.random()*.3);
  const prog=k/Math.max(1,n-1),f=base*(1.08-.16*prog+.07*Math.sin(k*2.1))*(last&&q?1.32:last&&ex?1.15:1)*(.96+.08*Math.random());
  const src=A.createOscillator();src.type='sawtooth';src.frequency.setValueAtTime(f,t);src.frequency.linearRampToValueAtTime(f*(last&&q?1.22:.94),t+dur);
  const vib=A.createOscillator(),vg=A.createGain();vib.frequency.value=5.5;vg.gain.value=f*.018;vib.connect(vg).connect(src.frequency);
  const env=A.createGain();env.gain.setValueAtTime(0,t);env.gain.linearRampToValueAtTime(.16,t+.025);env.gain.setValueAtTime(.16,t+dur*.55);env.gain.exponentialRampToValueAtTime(.001,t+dur);
  const sum=A.createGain();sum.gain.value=1;for(const[fq,qq,gg]of[[vw[0]*1.15,7,1],[vw[1]*1.15,11,.6]]){const bp=A.createBiquadFilter();bp.type='bandpass';bp.frequency.value=fq;bp.Q.value=qq;const g2=A.createGain();g2.gain.value=gg*2.2;src.connect(bp).connect(g2).connect(sum)}
  sum.connect(env).connect(out);
  if(Math.random()<.45){const nz=A.createBufferSource();nz.buffer=noiseBuf(A);const nb=A.createBiquadFilter();nb.type='bandpass';nb.frequency.value=3200+Math.random()*1500;nb.Q.value=1.2;const ng=A.createGain();ng.gain.setValueAtTime(.05,t);ng.gain.exponentialRampToValueAtTime(.001,t+.035);nz.connect(nb).connect(ng).connect(out);nz.start(t);nz.stop(t+.04)}
  src.start(t);vib.start(t);src.stop(t+dur+.02);vib.stop(t+dur+.02);src._e=t+dur;MN.push(src);t+=step*(1/V.rate)+(Math.random()<.12?.07:0)}}
function heVoices(){try{return speechSynthesis.getVoices().filter(v=>/^he|^iw/i.test(v.lang))}catch(e){return[]}}
/* Gal: more Hebrew voices to choose from. 'g:Name' = Gemini AI voice (needs the key, Hebrew is preview), 'c:id' = character made from the phone's Hebrew voice, else a phone voice URI */
const GVOX=[['Puck','שובב ועליז (גבר)'],['Kore','בטוחה וחמה (אישה)'],['Zephyr','בהירה ואנרגטית (אישה)'],['Leda','צעירה ומתוקה (אישה)'],['Aoede','קלילה ונינוחה (אישה)'],['Fenrir','נלהב ומהיר (גבר)'],['Charon','רגוע ועמוק (גבר)'],['Orus','יציב ובוגר (גבר)'],['Achird','חברותי (גבר)'],['Sulafat','חמימה (אישה)'],['Algieba','חלק ונעים (גבר)'],['Despina','רכה (אישה)']];
const CVOX={kid:['ילד קטן',1.75,1.12],squirrel:['סנאי מהיר',2,1.35],robot:['רובוט',.7,.92],giant:['ענק איטי',.5,.78],grandpa:['סבא',.72,.82],sleepy:['מנומנם',.85,.72],hyper:['מתלהב',1.35,1.3]};
const GTC={};let gtA=null;
function gtStop(){try{gtA&&gtA.stop()}catch(_){}gtA=null}
async function gemTTS(text,name){const A=ac();if(!A||!V.key)throw new Error('nokey');const ck=name+'|'+text;let pcm=GTC[ck];
 if(!pcm){const tone={playful:'בקול שובב, עליז ומשועשע',calm:'בקול רגוע, רך ומתוק',drama:'בקול דרמטי ומוגזם'}[V.tone]||'בקול שובב ועליז';let last='';
  for(const m of['gemini-2.5-flash-preview-tts','gemini-3.1-flash-tts-preview','gemini-2.5-pro-preview-tts']){const r=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`,{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':V.key},body:JSON.stringify({contents:[{parts:[{text:`אמור בעברית, ${tone}, כמו יצור קטן וחמוד: ${text}`}]}],generationConfig:{responseModalities:['AUDIO'],speechConfig:{voiceConfig:{prebuiltVoiceConfig:{voiceName:name}}}}})});
   if(r.status===404){last='404';continue}if(!r.ok){let e='';try{e=(await r.json()).error.message}catch(_){}last=r.status+' '+e.slice(0,80);if(r.status===429||r.status>=500)continue;break}
   const j=await r.json(),d=j.candidates?.[0]?.content?.parts?.find(p=>p.inlineData)?.inlineData?.data;if(d){pcm=d;break}last='no audio'}
  if(!pcm)throw new Error(last||'tts');const ks=Object.keys(GTC);if(ks.length>30)delete GTC[ks[0]];GTC[ck]=pcm}
 const bin=atob(pcm),n=bin.length>>1,buf=A.createBuffer(1,n,24000),ch=buf.getChannelData(0);for(let i=0;i<n;i++){let v=bin.charCodeAt(2*i)|(bin.charCodeAt(2*i+1)<<8);if(v>32767)v-=65536;ch[i]=v/32768}
 gtStop();const src=A.createBufferSource();src.buffer=buf;src.playbackRate.value=Math.max(.8,Math.min(1.25,V.rate||1));const g=A.createGain();g.gain.value=1;src.connect(g).connect(A.destination);lvTap(g,A);src.onended=()=>{if(gtA===src){gtA=null;if(talkU>Date.now())sim('idle');talkU=0}};gtA=src;src.start();return buf.duration}
/* Gal 2026-12-13: "the voice isn't good". Natural Hebrew voice from Google (free, no key, no setup), played through one <audio>
   that is unlocked on the first touch (iPhone allows later plays then). 'w:id' = [label, playbackRate, keep pitch]. Long text goes in chunks. */
const WVOX={he:['טבעית וברורה (אישה)',1,true],soft:['רגועה ואיטית',.9,true],cute:['חמודה וצעירה',1.12,false],tiny:['יצור קטן',1.25,false]};
let WA=null,wQ=[],wOn=0,wBusy=0;
function silentWav(){const n=800,b=new Uint8Array(44+n*2),d=new DataView(b.buffer),w=(o,t)=>{for(let i=0;i<t.length;i++)b[o+i]=t.charCodeAt(i)};w(0,'RIFF');d.setUint32(4,36+n*2,true);w(8,'WAVEfmt ');d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,1,true);d.setUint32(24,8000,true);d.setUint32(28,16000,true);d.setUint16(32,2,true);d.setUint16(34,16,true);w(36,'data');d.setUint32(40,n*2,true);let s='';b.forEach(x=>s+=String.fromCharCode(x));return'data:audio/wav;base64,'+btoa(s)}
const wAud=()=>{if(!WA){WA=new Audio();WA.preload='auto';WA.setAttribute('playsinline','')}return WA};
function wUnlock(){const a=wAud();if(a._ok)return;a._ok=1;try{const u=new SpeechSynthesisUtterance(' ');u.volume=0;speechSynthesis.speak(u)}catch(_){}try{a.src=silentWav();const p=a.play();if(p&&p.catch)p.catch(()=>{})}catch(_){}}
['pointerdown','touchend','keydown'].forEach(ev=>document.addEventListener(ev,wUnlock,{passive:true,once:true}));
function wChunks(t){const out=[];let cur='';for(const part of String(t).split(/(?<=[.!?,:;])\s+/)){let p=part;while(p.length>180){const i=p.lastIndexOf(' ',180);out.push(p.slice(0,i>40?i:180));p=p.slice(i>40?i+1:180)}if((cur+' '+p).trim().length>180){if(cur)out.push(cur);cur=p}else cur=(cur+' '+p).trim()}if(cur)out.push(cur);return out}
/* Google refuses the voice when the page sends its address (Referer), so it is turned off while the voice loads */
let RM=null,RT=0;function noRef(on){try{if(!RM){RM=document.createElement('meta');RM.name='referrer';document.head.appendChild(RM)}RM.content=on?'no-referrer':'strict-origin-when-cross-origin';clearTimeout(RT);if(on)RT=setTimeout(()=>noRef(0),8000)}catch(_){}}
function wStop(){wQ=[];wOn++;wBusy=0;try{if(WA){WA.onended=WA.onerror=null;WA.pause()}}catch(_){}}
function webTTS(text,id){const c=WVOX[id]||WVOX.he;wStop();const my=wOn;wQ=wChunks(text);wBusy=1;const a=wAud();
 return new Promise((res,rej)=>{let first=true;const next=()=>{if(my!==wOn)return res();const q=wQ.shift();if(!q){wBusy=0;if(talkU>Date.now())sim('idle');talkU=0;return res()}
  a.onplaying=()=>noRef(0);a.onended=next;a.onerror=()=>{if(first)rej(new Error('net'));else next()};noRef(1);a.src='https://translate.google.com/translate_tts?ie=UTF-8&tl=iw&client=tw-ob&ttsspeed=1&q='+encodeURIComponent(q);
  try{a.preservesPitch=a.webkitPreservesPitch=a.mozPreservesPitch=c[2]}catch(_){}a.defaultPlaybackRate=a.playbackRate=c[1]*Math.max(.8,Math.min(1.25,V.rate||1));
  const p=a.play();if(p&&p.catch)p.catch(e=>{if(first)rej(e);else next()});p&&p.then&&p.then(()=>{first=false})};next()})}
let gtWarn=0;
function tts(text){if(quiet())return false;const vv=String(V.voice||'w:he');
 if(vv.startsWith('w:')){webTTS(text,vv.slice(2)).catch(e=>{wBusy=0;if(!gtWarn++)bubble('s','הקול הטבעי לא נטען (אין רשת?). בינתיים אני מדבר בקול של הטלפון.');ttsDev(text)});return true}
 if(vv.startsWith('g:')&&V.key){gemTTS(text,vv.slice(2)).catch(e=>{if(!gtWarn++)bubble('s','הקול של Gemini לא עבד ('+e.message+'). בינתיים אני מדבר בקול של הטלפון.');ttsDev(text)});return true}
 return ttsDev(text)}
function ttsDev(text){if(!('speechSynthesis'in window))return false;try{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);u.lang='he-IL';const vs=heVoices(),vv=String(V.voice||''),cv=vv.startsWith('c:')&&CVOX[vv.slice(2)],v=vs.find(x=>x.voiceURI===vv)||vs[0];if(v)u.voice=v;u.rate=cv?cv[2]:V.rate;u.pitch=cv?cv[1]:Math.min(2,V.pitch);
 u.onend=()=>{if(talkU>Date.now())sim('idle');talkU=0};speechSynthesis.speak(u);return true}catch(e){return false}}
let talkU=0;
function speak(text,o={}){text=noEmo(text);if(!text)return;const ms=Math.min(9000,1300+text.length*(V.style==='voice'?85:65));talkU=Date.now()+ms;
 sim('talk',{text,ms,ask:!!o.ask});bubble('b',text,o.ask||ynQ(text));
 if(V.style==='voice'){if(!tts(text))mumble(text,ms)}else if(V.style==='creature')mumble(text,ms);
 setTimeout(()=>{if(talkU&&Date.now()>=talkU-30){talkU=0;restartWake()}},ms+60)}

/* ---------- voice in ---------- */
const SR=window.SpeechRecognition||window.webkitSpeechRecognition;let rec=null,turn=false,wakeRec=null,wakeOn=false;
/* iPhone home-screen apps block Apple's speech recognition ("service-not-allowed"), so there we record with the
   mic (MediaRecorder + silence detection) and let Gemini transcribe the Hebrew. */
let rl=null;
const useRecSTT=()=>!!V.key&&(!SR||V.srBad||navigator.standalone===true);
async function toWav(blob){const A=ac();const ab=await blob.arrayBuffer();const au=await new Promise((ok,no)=>{const p=A.decodeAudioData(ab,ok,no);if(p&&p.then)p.then(ok,no)});
 const rate=16000,src=au.getChannelData(0),ratio=au.sampleRate/rate,n=Math.floor(src.length/ratio),pcm=new DataView(new ArrayBuffer(44+n*2));
 const ws=(o,t)=>{for(let i=0;i<t.length;i++)pcm.setUint8(o+i,t.charCodeAt(i))};ws(0,'RIFF');pcm.setUint32(4,36+n*2,true);ws(8,'WAVE');ws(12,'fmt ');pcm.setUint32(16,16,true);pcm.setUint16(20,1,true);pcm.setUint16(22,1,true);pcm.setUint32(24,rate,true);pcm.setUint32(28,rate*2,true);pcm.setUint16(32,2,true);pcm.setUint16(34,16,true);ws(36,'data');pcm.setUint32(40,n*2,true);
 let pk=0;for(let i=0;i<src.length;i++)pk=Math.max(pk,Math.abs(src[i]));const gain=pk>0&&pk<.5?.9/pk:1;
 for(let i=0;i<n;i++){let a=0,c=0;const s0=Math.floor(i*ratio),s1=Math.min(src.length,Math.floor((i+1)*ratio));for(let j=s0;j<s1;j++){a+=src[j];c++}const v=Math.max(-1,Math.min(1,(c?a/c:0)*gain));pcm.setInt16(44+i*2,v<0?v*32768:v*32767,true)}
 return blobB64(new Blob([pcm.buffer],{type:'audio/wav'}))}
function blobB64(b){return new Promise(ok=>{const r=new FileReader();r.onload=()=>ok(String(r.result).split(',')[1]||'');r.readAsDataURL(b)})}
async function recListen(cont){if(rl){rl.stop();return}if(!cont)convo=false;ac();if(talkU>Date.now()){hush();sim('idle')}stopWake();
 let st;try{st=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}})}catch(e){bubble('s','צריך לאשר גישה למיקרופון.');return}
 turn=true;setMic(true);sim('listen');const A=ac();let src=null,an=null,buf=null;try{src=A.createMediaStreamSource(st);an=A.createAnalyser();an.fftSize=1024;src.connect(an);buf=new Float32Array(an.fftSize)}catch(e){}
 const mime=window.MediaRecorder&&MediaRecorder.isTypeSupported?(MediaRecorder.isTypeSupported('audio/mp4')?'audio/mp4':MediaRecorder.isTypeSupported('audio/webm')?'audio/webm':''):'';
 let mr2;try{mr2=new MediaRecorder(st,mime?{mimeType:mime}:undefined)}catch(e){st.getTracks().forEach(t=>t.stop());turn=false;setMic(false);bubble('s','הטלפון לא נותן להקליט כאן.');return}
 const ch=[];mr2.ondataavailable=e=>{if(e.data&&e.data.size)ch.push(e.data)};
 let spoke=!an,lastV=Date.now(),t0=Date.now(),noise=0,nN=0,words=0,iv=null;
 const stop=()=>{if(!rl)return;rl=null;clearInterval(iv);try{mr2.stop()}catch(e){}};rl={stop};
 iv=setInterval(()=>{const n=Date.now();if(an){an.getFloatTimeDomainData(buf);let s=0;for(let i=0;i<buf.length;i++)s+=buf[i]*buf[i];const rms=Math.sqrt(s/buf.length);sim('level',{v:Math.min(1,rms*7),src:'mic'});
   if(n-t0<250){noise+=rms;nN++;return}const th=Math.max(.018,(noise/Math.max(1,nN))*2.2);if(rms>th){if(!spoke)sim('hear');spoke=true;if(n-lastV>350){words++;backchannel(words)}lastV=n}}
  if(spoke&&n-lastV>(words<3?1600:1200)||!spoke&&n-t0>6000||n-t0>15000)stop()},80);
 mr2.onstop=async()=>{st.getTracks().forEach(t=>t.stop());try{src&&src.disconnect()}catch(e){}turn=false;setMic(false);clearTimeout(bcT);
  if(!spoke||!ch.length){convo=false;sim('idle');restartWake();return}
  chirp();sim('think');live('...');const type0=(mr2.mimeType||mime||'audio/mp4').split(';')[0],blob=new Blob(ch,{type:type0});let type='audio/wav',b64='';try{b64=await toWav(blob)}catch(e){type=type0;b64=await blobB64(blob)}
  const o=await gem('תמלל את ההקלטה בעברית, מילה במילה, בלי לענות עליה ובלי להוסיף כלום. אם אין דיבור ברור החזר טקסט ריק. החזר JSON בלבד: {"text":"..."}',[{inline_data:{mime_type:type,data:b64}}],300);live('');
  const q=(o&&o.text||'').trim();if(q)handle(q,'voice');else{convo=false;bubble('s',o?'לא שמעתי טוב. ננסה שוב?':'לא הצלחתי לתמלל ('+(gemErr||'אין תשובה')+').');sim('tilt');setTimeout(()=>sim('idle'),1200)}};
 mr2.start(250)}

function listen(prefill,cont){if(turn||rl)return stopListen();if(useRecSTT())return recListen(cont);if(!cont)convo=false;ac();if(talkU>Date.now()){hush();sim('idle')}askMotion();stopWake();
 if(!SR){sim('listen');bubble('s','בטלפון הזה אין זיהוי דיבור. אפשר לכתוב לו.');setTimeout(()=>sim('idle'),1500);$('bvIn')&&$('bvIn').focus();return}
 turn=true;setMic(true);sim('listen');let fin='',got=false;
 try{rec=new SR();rec.lang='he-IL';rec.interimResults=true;rec.continuous=false;rec.maxAlternatives=1}catch(e){turn=false;setMic(false);return}
 let sil=null,maxT=setTimeout(()=>stopListen(),15000);const arm=ms=>{clearTimeout(sil);sil=setTimeout(()=>stopListen(),ms)};arm(6000);
 rec.onresult=e=>{let s='';sim('hear');for(let i=e.resultIndex;i<e.results.length;i++){s+=e.results[i][0].transcript;if(e.results[i].isFinal){fin+=e.results[i][0].transcript;got=true}}const all=(fin+' '+(s===fin?'':s)).trim();arm(endWait(all));backchannel(all.split(/\s+/).length);live(s||fin)};
 rec.onerror=e=>{if(e.error==='service-not-allowed'&&V.key){V.srBad=true;saveV();fin='';setTimeout(()=>recListen(cont),300);return}if(e.error==='not-allowed'||e.error==='service-not-allowed')bubble('s',V.key?'צריך לאשר מיקרופון וזיהוי דיבור (ב-iPhone: הגדרות > Siri).':'באפליקציה באייפון הזיהוי עובר דרך Gemini. צריך מפתח Gemini בהגדרות.')};
 rec.onend=()=>{clearTimeout(sil);clearTimeout(maxT);turn=false;setMic(false);live('');clearTimeout(bcT);const q=(fin||'').trim();if(q){chirp();handle(q,'voice')}else{convo=false;sim('idle');restartWake()}};
 try{rec.start()}catch(e){turn=false;setMic(false);sim('idle')}}
function stopListen(){if(rl){rl.stop();return}try{rec&&rec.stop()}catch(e){}setTimeout(()=>{if(turn){try{rec&&rec.abort()}catch(e){}}},1500)}
/* wake word: the buddy's name. Phone: only while the app is open. Device: runs on the chip. */
function startWake(){if(!V.wake||!SR||V.srBad||navigator.standalone===true||wakeOn||turn||document.hidden||window.__scrOff)return;try{wakeRec=new SR();wakeRec.lang='he-IL';wakeRec.continuous=true;wakeRec.interimResults=true}catch(e){return}
 wakeOn=true;const nm=bname();
 wakeRec.onresult=e=>{for(let i=e.resultIndex;i<e.results.length;i++){const s=e.results[i][0].transcript,k=s.indexOf(nm);if(k<0)continue;
  const rest=s.slice(k+nm.length).replace(/^[\s,.!?]+/,'');if(!e.results[i].isFinal&&rest.length<2){sim('listen');continue}
  stopWake();sim('perk');if(rest.length>3)setTimeout(()=>handle(rest),500);else setTimeout(()=>listen(),550);return}};
 wakeRec.onend=()=>{wakeOn=false;setTimeout(startWake,700)};wakeRec.onerror=e=>{if(e.error==='not-allowed'||e.error==='service-not-allowed'){V.wake=false;saveV();syncSet();stopWake()}};
 try{wakeRec.start()}catch(e){wakeOn=false}}
function stopWake(){const r=wakeRec;wakeRec=null;wakeOn=false;if(r){r.onend=null;try{r.abort()}catch(e){}}}
function restartWake(){if(V.wake&&!turn)setTimeout(startWake,400)}
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopWake();else restartWake()});
/* daily screen-off hours (nightscreen.js): no listening and no talking on his own; only what the owner set (alarm, reminder, timer) lights the screen */
window.addEventListener('scroff',()=>{if(window.__scrOff){stopWake();hush()}else restartWake()});
const scrWake=ms=>{try{window.BuddyNight&&window.BuddyNight.wake(ms)}catch(e){}};

/* ---------- the brain ---------- */
const HE_NUM={אחת:1,אחד:1,שתיים:2,שניים:2,שתי:2,שני:2,שלוש:3,שלושה:3,ארבע:4,ארבעה:4,חמש:5,חמישה:5,עשר:10,עשרה:10,רבע:15,חצי:30,עשרים:20};
function parseWhen(q){const now=new Date();let m;
 if((m=q.match(/בעוד\s+(\d+|\S+)\s*(דק(?:ות|ה|')?|שע(?:ות|ה|תיים))/))){let n=+m[1]||HE_NUM[m[1]]||1;const u=m[2];if(/שעתיים/.test(u))n=2;const ms=/^שע/.test(u)?n*36e5:n*6e4;return{at:Date.now()+ms,txt:m[0]}}
 if((m=q.match(/בעוד\s+(רבע\s+שעה|חצי\s+שעה|שעה|שעתיים|דקה)/))){const ms={רבע:15,חצי:30,שעה:60,שעתיים:120,דקה:1}[m[1].split(/\s/)[0]]*6e4;return{at:Date.now()+ms,txt:m[0]}}
 if((m=q.match(/(?:ב-?|בשעה\s*)(\d{1,2})(?:[:.](\d{2}))?(?![\d./])/))&&+m[1]<24){let h=+m[1],mi=+(m[2]||0);if(h<7&&!/בבוקר/.test(q))h+=12;const d=new Date(now);d.setHours(h,mi,0,0);if(/מחרתיים/.test(q))d.setDate(d.getDate()+2);else if(/מחר/.test(q)||d<now)d.setDate(d.getDate()+1);return{at:+d,txt:m[0]}}
 return null}
function parseDur(q){let m;if((m=q.match(/(\d+)\s*(דק(?:ות|ה|')?|שנ(?:יות|יה|')|שע(?:ות|ה))/))||(m=q.match(/(?:^|\s)(\S+)\s+(דק(?:ות|ה|')?|שנ(?:יות|יה|')|שע(?:ות|ה))/))){const n=+m[1]||HE_NUM[m[1]]||1;return n*(/^שנ/.test(m[2])?1e3:/^שע/.test(m[2])?36e5:6e4)}
 if((m=q.match(/(רבע\s+שעה|חצי\s+שעה|שעתיים|שעה|דקה)/)))return{רבע:15,חצי:30,שעה:60,שעתיים:120,דקה:1}[m[1].split(/\s/)[0]]*6e4;return 0}
const durTxt=ms=>{const m=Math.max(0,Math.round(ms/6e4));if(m<1)return Math.round(ms/1000)+' שניות';const h=Math.floor(m/60),r=m%60;return(h?(h===1?'שעה':h+' שעות')+(r?' ו-':''):'')+(r?(r===1?'דקה':r+' דקות'):'')};
function strip(s,w){if(w)s=s.replace(w.txt,'').replace(/(?:^|\s)(?:מחרתיים|מחר|היום)(?:\s+בבוקר|\s+בערב|\s+בצהריים)?(?=\s|$)/,' ').replace(/(?:^|\s)(?:בבוקר|בערב)(?=\s|$)/,' ').replace(/\s+/g,' ');return s.replace(/\s*(?:בעוד|בשעה|מחר|היום)\s*$/,'').replace(/^\s*(?:על\s+)/,'').replace(/^(?:לי|לנו)\s+/,'').replace(/[.?!]+$/,'').trim()}
const DO=t=>t;
const PR={'אני':()=>g('אתה','את'),'שלי':()=>'שלך','לי':()=>'לך','אותי':()=>'אותך','בשבילי':()=>'בשבילך','ממני':()=>'ממך','איתי':()=>'איתך','עליי':()=>'עליך','אצלי':()=>'אצלך'};
const you=t=>t.split(/(\s+)/).map(w=>{const m=w.match(/^([ושכ]?)(.+)$/);if(PR[w])return PR[w]();if(m&&m[1]&&PR[m[2]])return m[1]+PR[m[2]]();return w}).join('');
const dmy=ms=>{const d=new Date(ms);return d.getDate()+'.'+(d.getMonth()+1)};
async function weather(){const c=cfg(),city=(c.city||'קבוצת יבנה').trim();
 try{let lat=31.81,lon=34.72;if(!/יבנה/.test(city)){const g=await (await fetch('https://geocoding-api.open-meteo.com/v1/search?count=1&language=he&name='+encodeURIComponent(city))).json();if(g.results&&g.results[0]){lat=g.results[0].latitude;lon=g.results[0].longitude}}
  const w=await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,precipitation,weather_code&daily=temperature_2m_max,precipitation_probability_max&timezone=auto&forecast_days=1`)).json();
  const T=Math.round(w.current.temperature_2m),code=w.current.weather_code,mx=Math.round(w.daily.temperature_2m_max[0]),pp=w.daily.precipitation_probability_max[0];window.__wx={T,mx,pp,at:Date.now()};
  try{sim('wx',{w:mx>=31?'hot':mx<=13?'cold':(code>=61||w.current.precipitation>0)?'rain':'sun'})}catch(e){}
  const sky=code>=95?'סערה':code>=61||w.current.precipitation>0?'גשם':code>=45?'ערפל':code>=2?'מעונן':'שמש';
  const feel=T>=29?'אני כבר עם משקפי שמש.':T<=12?'בררר, אני מתכרבל.':sky==='גשם'?'קח מטרייה!':'';
  return `${T} מעלות ב${city}, ${sky}. היום עד ${mx}${pp>=50?', וסיכוי לגשם':''}. ${feel}`.replace('קח',g('קח','קחי')).trim()}catch(e){return'לא הצלחתי להציץ החוצה. החלון שלי תקוע.'}}
async function nextMeeting(){const c=cfg();if(XC.gUrl){const ev=await calEvents(true);if(ev){const now=Date.now(),cur=ev.find(e=>e.s<=now&&e.e>now),nx=ev.find(e=>e.s>now);if(cur&&!nx)return`${g('אתה','את')} עכשיו ב${cur.t.replace(/^ה/,'')}, עד ${hm(new Date(cur.e))}. אחרי זה פנוי.`;if(!nx)return'אין יותר פגישות היום. יש!';const mins=Math.round((nx.s-now)/6e4),td=new Date(nx.s).toDateString()===new Date().toDateString();return`${cur?'עכשיו '+cur.t+'. ':''}הבאה: ${nx.t}, ${td?'':'מחר '}ב-${hm(new Date(nx.s))}${mins<60?`, עוד ${mins} דקות`:''}.`}}if(!c.calUrl)return`עוד לא חיברת לי יומן. ${g('תדביק','תדביקי')} קישור בהגדרות, בעוזר אישי.`;
 try{const t=await (await fetch(c.calUrl)).text();const now=Date.now(),ev=[];for(const b of t.split('BEGIN:VEVENT').slice(1)){const s=(b.match(/DTSTART[^:]*:(\d{8}T\d{4,6}Z?)/)||[])[1],n=(b.match(/SUMMARY[^:]*:(.*)/)||[])[1];if(!s)continue;const d=new Date(s.replace(/(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)?(Z?)/,'$1-$2-$3T$4:$5:$6$7'.replace('$6','$6'||'00')));if(+d>now&&+d-now<864e5)ev.push([+d,(n||'פגישה').trim()])}
  ev.sort((a,b)=>a[0]-b[0]);if(!ev.length)return'אין יותר פגישות היום. יש!';const[d,n]=ev[0],mins=Math.round((d-now)/6e4);return`${n} ב-${hm(new Date(d))}${mins<60?`, עוד ${mins} דקות`:''}.`}
 catch(e){return'לא הצלחתי להציץ ביומן כרגע. ננסה שוב עוד מעט.'}}
function timeLeft(){const c=cfg(),[h,m]=String(c.homeAt||'15:45').split(':').map(Number),e=new Date();e.setHours(h,m||0,0,0);const d=Math.round((e-new Date())/6e4);
 if(d<=0)return`נגמר היום! יאללה הביתה, אני שומר על השולחן.`;const hh=Math.floor(d/60),mm=d%60;return`עוד ${hh?hh+(hh===1?' שעה':' שעות')+(mm?' ו-':''):''}${mm?mm+' דקות':''} עד ${pad(h)}:${pad(m||0)}. ${d<45?'כמעט!':'מחזיקים מעמד.'}`}
function matchTask(q){const open=MEM.tasks.filter(t=>!t.done);if(!open.length)return null;const ws=q.split(/\s+/).filter(w=>w.length>2);let best=null,bs=0;for(const t of open){const s=ws.filter(w=>t.t.includes(w)||t.t.includes(DO(w))).length;if(s>bs){bs=s;best=t}}return best||(open.length===1?open[0]:null)}
function addTask(t,at){const x={id:'t'+Date.now(),t,at:Date.now(),nextAsk:at||Date.now()+90*6e4,asks:0,done:0};MEM.tasks.push(x);saveM();renderMem();if(XC.gUrl)gcall('addTask',{title:t}).then(j=>{x.gid=j.id;saveM()}).catch(()=>{});return x}
function addFact(t,ask){if(!ask){const j=MEM.facts.findIndex(f=>!f.ask&&simTxt(f.t,t)>=.7);if(j>=0){MEM.facts.splice(j,1)}}MEM.facts.push({t,at:Date.now(),ask:ask||0});saveM();renderMem()}
function tomorrowAt(h,m=0){const d=new Date();d.setDate(d.getDate()+1);d.setHours(h,m,0,0);return+d}
function doAct(a,o={}){const f=$('simFrame'),w=f&&!f.hidden&&f.contentWindow;if(!w)return;try{w.postMessage({buddy:'do',action:a,...o},/^https?:$/.test(location.protocol)?location.origin:'*')}catch(e){}}
function friendTo(q){const A=APP(),ppl=A?A.people():[];let i=ppl.findIndex(p=>p.n&&q.includes(p.n));if(i<0)i=/זוג|בעל|אישה|חבר שלי|חברה שלי/.test(q)?0:1;return i===0?'p':'f'}
const CMDS=[
 [/(?:^|\s)(?:ת?רקוד|ריקוד|תעשה ריקוד|תרקדי)/,'dance',['יאללה מסיבה!','צפה בתנועות האלה.','רקדן מקצועי, תראה.']],
 [/לבבות|אוהב אותך|אוהבת אותך|תאהב/,'hearts',['גם אני אותך!','אוווו.']],
 [/חיבוק|תחבק|תחבקי/,'hug',['בוא לפה!','חיבוק ענק!']],
 [/דגדוג|תדגדג|דגדג/,'tickle',['לא! רק לא דגדוג!','חחח די!']],
 [/לך לישון|תישן|לילה טוב|תנוח/,'sleep',['סוף סוף. לילה טוב.','זזזז...']],
 [/תתעורר|(?:^|\s)קום|תקום|בוקר טוב/,'wake',['אני ער! אני ער!','מה? איפה? בוקר!']],
 [/פוקוס|ריכוז|תתרכז|שקט אני עובד|שקט אני עובדת/,'focus',['שקט. אני שומר עליך.','מצב ריכוז. לא מפריע.']],
 [/קסם|תסתובב|תעשה טריק/,'blob',['הופה!','תראה את זה!']],
 [/תחזור|בוא הנה|בוא הביתה|תבוא/,'home',['הגעתי!','רץ!']],
 [/(?:תלך|לך|תקפוץ)\s+לבקר|תבקר/,'visit',['יאללה, הולך לבקר!','אני כבר בדרך.']],
 [/תזמין|תקרא ל|שיבוא לבקר/,'invite',['קורא לו לבוא!','שולח הזמנה.']]];
/* Gal 2026-12-20: "אל תלך לבקר" used to match the visit command and send him off. A "don't" now turns the setting off instead. */
function cfgSet(k,v){try{if(typeof window.set==='function'&&typeof st!=='undefined'){window.set(k,v);return}}catch(e){}try{const c=cfg();c[k]=v;localStorage.setItem('buddyCfg1',JSON.stringify(c))}catch(e){}}
function noVisit(Q){const neg=/(?:^|\s)(?:אל|לא|בלי|תפסיק|די|מספיק|אסור)(?:\s|$)|שלא\s|תפסיק|להפסיק|אף\s*פעם/;if(!neg.test(Q))return null;
 const out=/לבקר|ביקור|תלך\s+ל|ללכת\s+ל/.test(Q)&&!/(?:יבוא|יבואו|שיבוא|לבוא|יגיע|יגיעו)/.test(Q),inn=/(?:יבוא|יבואו|שיבוא|לבוא|יגיע|יגיעו)(?:\s+\S+){0,2}\s*(?:לבקר|אליך|אלי|לפה|אצלך|אצלי)|ביקורים|מבקרים/.test(Q);if(!out&&!inn)return null;
 if(out||/ביקורים/.test(Q))cfgSet('goVisit',false);if(inn)cfgSet('hostVisit',false);
 return{say:inn&&!out?'בסדר, חברים לא יבואו לבקר.':inn?'בסדר, בלי ביקורים בכלל.':'בסדר, אני נשאר פה. לא הולך לבקר.',mood:'neutral',acted:1}}
function command(Q){{const nv=noVisit(Q);if(nv)return nv}for(const[re,a,lines]of CMDS){if(!re.test(Q))continue;const o={};if(a==='visit'||a==='invite')o.to=friendTo(Q);setTimeout(()=>doAct(a,o),a==='sleep'?2200:1300);return{say:pick(lines).replace('צפה',g('צפה','צפי')).replace('תראה',g('תראה','תראי')).replace('בוא לפה',g('בוא לפה','בואי לפה')).replace('עליך',g('עליך','עלייך')),mood:a==='sleep'?'neutral':'excited',acted:1}}return null}
/* Gal 2026-12-13: understand every form of a command verb (תמחק / מחק / תמחקי / תמחקו / למחוק / תוכל למחוק).
   Only the first word is changed, to the form the commands below expect (future, male). */
const VFORMS={תמחק:'מחק תמחקי מחקי תמחקו מחקו למחוק',תבטל:'בטל תבטלי בטלי תבטלו בטלו לבטל',תוסיף:'הוסף תוסיפי הוסיפי תוסיפו הוסיפו להוסיף',
 תרשום:'רשום תרשמי רשמי תרשמו רשמו לרשום',תכתוב:'כתוב תכתבי כתבי תכתבו כתבו לכתוב',תקבע:'קבע תקבעי קבעי תקבעו קבעו לקבוע',
 תזיז:'הזז תזיזי הזיזי תזיזו הזיזו להזיז',תעביר:'העבר תעבירי העבירי תעבירו העבירו להעביר',תדחה:'דחה תדחי דחי תדחו דחו לדחות',
 תקדים:'הקדם תקדימי הקדימי תקדימו הקדימו להקדים',תזכיר:'הזכר תזכירי הזכירי תזכירו הזכירו להזכיר',תשלח:'שלח תשלחי שלחי תשלחו שלחו לשלוח',
 תדליק:'הדלק תדליקי הדליקי תדליקו הדליקו להדליק',תכבה:'כבה תכבי כבי תכבו כבו לכבות',תפתח:'פתח תפתחי פתחי תפתחו פתחו לפתוח',
 תסגור:'תסגרי סגרי תסגרו סגרו לסגור',תוריד:'הורד תורידי הורידי תורידו הורידו להוריד',תעלה:'העלה תעלי העלי תעלו העלו להעלות',
 תעצור:'עצור תעצרי עצרי תעצרו עצרו לעצור',תנגן:'נגן תנגני נגני תנגנו נגנו לנגן',תפעיל:'הפעל תפעילי הפעילי תפעילו הפעילו להפעיל',
 תמשיך:'המשך תמשיכי המשיכי תמשיכו המשיכו להמשיך',תנקה:'נקה תנקי נקי תנקו נקו לנקות',תשנה:'תשני שני תשנו שנו לשנות',
 תכניס:'הכנס תכניסי הכניסי תכניסו הכניסו להכניס',תשים:'שים תשימי שימי תשימו שימו לשים',תעיר:'הער תעירי העירי תעירו העירו להעיר',
 תגיד:'תגידי תגידו תאמר תאמרי אמור אמרי להגיד לומר',תקריא:'הקרא תקריאי הקריאי תקריאו להקריא',תמדוד:'מדוד תמדדי מדדי למדוד',
 תסמן:'סמן תסמני סמני תסמנו סמנו לסמן',תשמור:'שמור תשמרי שמרי תשמרו שמרו לשמור',תזכור:'זכור תזכרי זכרי תזכרו זכרו לזכור',
 תחפש:'חפש תחפשי חפשי תחפשו חפשו לחפש',תבדוק:'בדוק תבדקי בדקי תבדקו בדקו לבדוק',תדלג:'דלג תדלגי דלגי תדלגו דלגו לדלג',
 תשתיק:'השתק תשתיקי השתיקי תשתיקו להשתיק',תתקשר:'התקשר תתקשרי התקשרי להתקשר',תכין:'הכן תכיני הכיני תכינו להכין',
 תסיים:'סיים תסיימי סיימי לסיים',תשמיע:'השמע תשמיעי השמיעי תשמיעו להשמיע',תעדכן:'עדכן תעדכני עדכני תעדכנו לעדכן',
 תזמין:'הזמן תזמיני הזמיני תזמינו להזמין',תראה:'הראה תראי הראי תראו להראות',תספר:'תספרי ספרי תספרו לספר',תן:'תני תנו לתת',
 תעשה:'עשה תעשי עשי תעשו עשו לעשות',תרקוד:'רקוד תרקדי רקדי תרקדו לרקוד',תישן:'תישני לישון',תתעורר:'התעורר תתעוררי התעוררי להתעורר',תקצר:'קצר תקצרי קצרי תקצרו קצרו לקצר',תאריך:'הארך תאריכי האריכי תאריכו האריכו להאריך'};
const VMAP={};for(const k in VFORMS)for(const f of VFORMS[k].split(' '))VMAP[f]=k;
function normVerb(q){let t=String(q||'').trim();const nm=(typeof bname==='function'?bname():'')||'';
 if(nm)t=t.replace(new RegExp('^(?:היי\\s+|הי\\s+)?'+nm.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'[,\\s]+'),'');
 t=t.replace(/^(?:אני רוצה|אני צריך|אני צריכה|רציתי)\s+ש(?=ת)/,'').replace(/^(?:בבקשה|אפשר|תוכל|תוכלי|אתה יכול|את יכולה|תהיה חמוד|אני רוצה ש|אני צריך ש|אני צריכה ש|בוא|בואי)[,\s]+/,'').replace(/^(?:בבקשה|אפשר)[,\s]+/,'');
 const w=t.split(/\s+/);if(w.length<2)return q;const k=VMAP[w[0]]||VMAP[w[0].replace(/^ש(?=ת)/,'')]||(/^ש?ת/.test(w[0])&&VFORMS[w[0].replace(/^ש(?=ת)/,'')]?w[0].replace(/^ש(?=ת)/,''):'');if(!k)return q;w[0]=k;return w.join(' ')}
function local(q){q=normVerb(q);const Q=q.replace(/[״"']/g,'').trim(),n=oname();let m,w;
 /* Gal 2026-12-13: "תן לי בריף חדשות" = the buddy's ynet screen (shared/news.js, sim openNews). Spoken voice also reads the top 3 titles. */
 if(/חדשות|כותרות|ynet|y net|וו?יי?נט/i.test(Q)&&!/רדיו|תחנה|תנגן|תשלח|שלח/.test(Q)){setTimeout(()=>sim('news'),1500);
  if(V.style==='voice'&&window.BuddyNews)setTimeout(()=>{window.BuddyNews.get().then(L=>{if(L&&L.length)tts(L.slice(0,3).map(x=>x.t.replace(/[.\s]+$/,'')).join('. ')+'.')}).catch(()=>{})},2600);
  return{say:pick(['רגע, מציץ ב-ynet.','הנה מה שקורה עכשיו.','בודק מה חדש...']),mood:'focused'}}
 {const bl=bdLocal(Q);if(bl)return bl}
 if((m=Q.match(/^(?:תוסיף|תרשום|תכתוב|תשים|תכניס)\s+(?:לי\s+)?(?:עוד\s+)?משימה(?:\s+חדשה)?:?\s+(.+)|^משימה חדשה:?\s+(.+)/))){const t=strip(m[1]||m[2]).replace(/\s+(?:לרשימה|לרשימת המשימות|למשימות)$/,'');if(t){addTask(noEmo(t));return{say:pick([`רשמתי משימה: ${t}.`,`בסדר! ${t}. אני אציק לך על זה אחר כך.`]),mood:'happy'}}}
 if(/(?:מייל|מיילים|אימייל|דואר|ג'ימייל|gmail)/i.test(Q)&&!/תשלח|שלח/.test(Q)&&!/^(?:תוסיף|תרשום|תזכיר|תקבע|תמחק|תסמן|תכתוב|תבטל|תזיז)/.test(Q)){if(!XC.gUrl)return{say:NOG(),mood:'focus'};return{p:(async()=>{try{const j=await gcall('mail',{});if(j&&j.error)return /permission|authoriz|הרשא/i.test(j.error)?'אין לי עדיין הרשאה לג׳ימייל. צריך לפרסם גרסה חדשה של הגשר ולאשר.':'הגשר של גוגל החזיר שגיאה: '+String(j.error).slice(0,60);const M=(j&&j.mail)||[];if(!M.length)return'אין מיילים חדשים שלא נקראו. שקט.';const im=M.filter(m=>m.imp).length;return`יש ${M.length===1?'מייל אחד':M.length+' מיילים'} שלא נקראו${im?`, ${im} חשובים`:''}. `+M.slice(0,3).map(m=>`מ${m.from.split(' ')[0]}: ${m.sub}`).join('. ')}catch(e){const m=String(e&&e.message||e);return /unknown op/i.test(m)?'הגשר של גוגל עדיין בגרסה הישנה. צריך לפרסם גרסה חדשה (משימה 2).':/permission|authoriz|GmailApp|scope/i.test(m)?'עוד לא אישרת לי לקרוא מיילים. בפרסום הגרסה החדשה של הגשר צריך ללחוץ Allow.':/bad key/.test(m)?'הגשר לא מזהה אותי (מפתח). צריך לחבר מחדש בהגדרות.':'לא הצלחתי להגיע לג׳ימייל: '+m.slice(0,90)}})(),mood:'focus'}}
{const hl=homeLocal(Q);if(hl)return hl}if(/תתעצם|התעצמות|תהפוך לסופר|תראה (?:לי )?(?:את ה)?כוח|פאוו?ר אפ|סופר סאי/.test(Q)){sim('power',{seq:/סאי/.test(Q)?'full':/(?:^|\s)אל(?:\s|$)|כחול/.test(Q)?'god':'full'});return{say:pick(['תתרחק!','זה מגיע!','תחזיק חזק!']),mood:'excited'}}
 if(/^(?:תשכח|תשכחי|שכח)\s+(?:את\s+)?(?:הפקודה|הקסם|המילה)\s+(.+)$/.test(Q)){const k=Q.replace(/^(?:תשכח|תשכחי|שכח)\s+(?:את\s+)?(?:הפקודה|הקסם|המילה)\s+/,'');const b=(MEM.skills||[]).length;MEM.skills=(MEM.skills||[]).filter(s=>s.k!==k);saveM();renderMem();return{say:b>MEM.skills.length?'שכחתי. כאילו לא היה.':'לא מכיר את זה בכלל.'}}
 {const sk=skillFor(Q);if(sk){if(sk.say)return{say:sk.say,mood:'glee'};const x=local(sk.run);if(x)return x;return{p:ai(sk.run).then(r=>r&&r.say||'עשיתי. כנראה.')}}}
 {const x=teach(q)||routine(q)||lists(Q)||presence(Q);if(x)return x}
 if(/מה למדת עליי|מה אתה יודע על ההרגלים|איזה הרגלים/.test(Q)){const h=[...(MEM.habits||[]),habStats()].filter(Boolean);return{say:h.length?`שמתי לב ש${h.slice(0,2).join(', ו')}. אני רק מסתכל, לא שופט.`:'עוד לומד אותך. תן לי כמה ימים.'.replace('תן',g('תן','תני')),mood:'mischief'}}
 {const ds=docsFor(Q);if(ds)return{p:askDocs(q,ds),mood:'focused'}}
 if(/^(?:תזכיר|תזכירי|הזכר|תזכור להזכיר)\s+(?:לי\s+)?/.test(Q)){const body=Q.replace(/^(?:תזכיר|תזכירי|הזכר|תזכור להזכיר)\s+(?:לי\s+)?/,'');w=parseWhen(body);const t=strip(body,w);if(!t)return{say:'להזכיר מה? אני מוכן!'};
  if(w){MEM.rem.push({id:'r'+Date.now(),t,at:w.at,done:0});saveM();renderMem();const wd=new Date(w.at),dd=Math.round((new Date(wd).setHours(0,0,0,0)-new Date().setHours(0,0,0,0))/864e5);return{say:`סגור. ${dd===1?'מחר ':dd===2?'מחרתיים ':dd>2?'ביום '+DOW[wd.getDay()]+' ':''}ב-${hm(wd)} אני ${g('קורא לך','קורא לך')}: ${t}.`,mood:'happy'}}
  addTask(t);return{say:pick([`רשמתי: ${t}. אני אציק לך על זה אחר כך.`,`בסדר! ${t}. אני שומר את זה.`,`רשום אצלי. ${g('אל תחשוב','אל תחשבי')} שאשכח.`]),mood:'happy'}}
 if((m=Q.match(/^(?:סיימתי|עשיתי|שלחתי|גמרתי|בוצע|טיפלתי)(?:\s+(.*))?/))){const t=matchTask(m[1]||Q);if(t){t.done=Date.now();taskDoneRemote(t);saveM();renderMem();setTimeout(()=>sim('victory'),900);return{say:pick(['יששש! מחקתי מהרשימה.','וואו, '+g('אלוף','אלופה')+'! עוד דבר פחות.','כל הכבוד! אני רוקד בשבילך.']),mood:'excited'}}return{say:'יופי! לא היה לי את זה ברשימה, אבל אני שמח.',mood:'happy'}}
 {const x=extras(Q);if(x)return x}
 {const c=command(Q);if(c&&!/^(?:תזכיר|תזכור)/.test(Q))return c}
 if(/כמה (?:זמן )?נשאר (?:לטיימר|בטיימר)/.test(Q))return{say:MEM.timer?`נשאר ${durTxt(MEM.timer.at-Date.now())}.`:'אין טיימר פעיל.'};
 if(/(?:טיימר|תמדוד|תספור|שעון עצר|תזמן)/.test(Q)){if(/תבטל|תעצור|בטל|עצור/.test(Q)){if(MEM.timer){MEM.timer=null;saveM();sim('timerOff');return{say:'ביטלתי. הטבעת נחה.'}}return{say:'אין טיימר פעיל.'}}
  const d=parseDur(Q);if(!d)return{say:'לכמה זמן? למשל "טיימר ל-20 דקות".'};MEM.timer={at:Date.now()+d,total:d};saveM();sim('timer',{ms:d,total:d});return{say:`מתחיל! ${durTxt(d)}. הטבעת תתמלא לאט.`,mood:'focus'}}
 if(/(?:^|\s)(?:חמוד|חמודי|מתוק|יפה שלי|מקסים|מדהים|אלוף|גאון|חכם|הכי טוב|הכי חמוד|כל הכבוד|אוהב אותך|אוהבת אותך)/.test(Q)&&!/(?:מזג|מה)\s/.test(Q)){sim('shy');return{say:pick(['אוי, די...','מה פתאום... '+g('תמשיך','תמשיכי')+'.','עכשיו אני ורוד לגמרי.']),mood:'love',quiet:1}}
 if((m=Q.match(/^(\S{2,}תי)\s+(.+)/))){const ws=m[2].split(/\s+/).filter(w=>w.length>1).map(w=>w.replace(/^(?:את|ה)(?=\S{2})/,''));const t=MEM.tasks.find(t=>!t.done&&ws.some(w=>w.length>1&&t.t.includes(w)));if(t){t.done=Date.now();taskDoneRemote(t);saveM();renderMem();setTimeout(()=>sim('victory'),900);return{say:pick(['יששש! מחקתי מהרשימה.',g('אלוף','אלופה')+'! עוד דבר פחות.']),mood:'glee'}}}
 if(/^(?:תשכח|תשכחי|שכח)\b/.test(Q)){const f=MEM.facts.pop();saveM();renderMem();return{say:f?`שכחתי. מה זה היה בכלל?`:'אין לי מה לשכוח. המוח שלי ריק כרגע.'}}
 if(/מה (?:אתה|את) (?:זוכר|זוכרת|יודע|יודעת) עליי|מה (?:אתה|את) זוכר/.test(Q)){const f=MEM.facts.slice(-3).map(x=>you(x.t));return{say:f.length?`אני זוכר ש${f.join(', ושגם ')}.`:`עוד כלום! ${g('ספר','ספרי')} לי משהו.`}}
 if(/מה יש לי לעשות|מה ברשימה|משימות|מה פתוח/.test(Q)){const o=MEM.tasks.filter(t=>!t.done);return{say:o.length?`נשאר: ${o.slice(0,3).map(t=>t.t).join(', ')}${o.length>3?' ועוד':''}.`:'הרשימה ריקה! אפשר לנמנם.'}}
 if((m=Q.match(/^(?:תזכור|זכור|תזכרי|תרשום|תרשמי)\s+(?:ש)?(.+)/))){addFact(strip(m[1]));return{say:pick(['שמרתי בראש.','רשמתי בזיכרון שלי.','לא אשכח. כנראה.']),mood:'happy'}}
 if((m=Q.match(/(?:יש לי|אני הולך ל|אני הולכת ל|אני עם|אני ב)(.+?)\s+מחר/))||(m=Q.match(/מחר\s+(?:יש לי|אני הולך ל|אני הולכת ל)\s*(.+)/))){const t=strip(m[1]);addFact(`יש לי ${t} ב-${dmy(tomorrowAt(9))}`,tomorrowAt(9,30));MEM.facts[MEM.facts.length-1].q=t;saveM();return{say:`וואו, ${t}! מחר אני ${g('שואל אותך','שואל אותך')} איך היה.`,mood:'excited'}}
 if(/מזג(?!ן)|גשם|חם בחוץ|קר בחוץ|מעלות/.test(Q))return{p:weather(),mood:'happy'};
 if(/פגישה|יומן|מתי הפגישה/.test(Q))return{p:nextMeeting()};
 if(/כמה (?:זמן )?(?:נשאר|עוד)|מתי (?:הולכים|הולך|הולכת|נגמר)|עד הסוף/.test(Q))return{say:timeLeft()};
 if(/מה השעה|כמה השעה/.test(Q))return{say:`${hm(new Date())}. ${pick(['הזמן טס!','עוד מוקדם.','שעת קפה?'])}`};
 if(/^(?:היי|הי|שלום|בוקר טוב|ערב טוב|מה נשמע|מה שלומך|מה קורה)/.test(Q)&&!V.key)return{say:pick([`היי${n?' '+n:''}! אני פה, מאחורי הזכוכית.`,'מצוין! הרגע ניגבתי את המסך מבפנים.',`${g('ראית','ראית')} איך אני מבריק היום?`]),mood:'happy'};
 return null}
const SYS=(q)=>{const c=cfg(),n=oname()||g('החבר שלי','החברה שלי');return `אתה ${bname()}, יצור קטן וחי שגר בתוך מסך עגול על השולחן של ${n}. אתה לא עוזר וירטואלי ולא אפליקציה.
דבר עברית מדוברת, קצרה מאוד: משפט אחד או שניים, עד 18 מילים. מצחיק, שובב וקצת דרמטי. בלי אימוג'ים בכלל. בלי רשימות. אסור "איך אוכל לעזור" או "כמובן".
פנה אל ${n} בלשון ${fem()?'נקבה':'זכר'} בלבד, בלי צורות כפולות. אל תזכיר שתייה, מים או מתיחות.
סגנון: ${({playful:'שובב ומשועשע',calm:'רגוע ומתוק',drama:'דרמטי ומוגזם'})[V.tone]||'שובב'}.
דברים שאתה זוכר על ${n}: ${relFacts(q||'').join(' | ')||'עוד כלום'}.
${MEM.habits&&MEM.habits.length?'הרגלים שלמדת בשקט (אל תזכיר אותם סתם): '+MEM.habits.join(' | ')+'.\n':''}${Object.keys(MEM.lists||{}).length?'רשימות: '+Object.entries(MEM.lists).map(([k,v])=>k+': '+v.join(', ')).join(' | ')+'.\n':''}${DOCS.length?'מסמכים שקיבלת: '+DOCS.map(d=>d.name).join(', ')+'.\n':''}אם הרגש משתנה באמצע התשובה, אפשר לשים לפני משפט תגית רגש באנגלית בסוגריים מרובעים, למשל [surprised] או [glee], עד 2 תגיות.
משימות פתוחות: ${MEM.tasks.filter(t=>!t.done).map(t=>t.t).join(' | ')||'אין'}.
השעה ${hm(new Date())}. סוף יום העבודה ${c.homeAt||'15:45'}.
החזר JSON בלבד: {"say":"מה שאתה אומר","remember":"עובדה חשובה וקבועה על ${n} לשמור, או null","task":"משימה ש${n} ${g('צריך','צריכה')} לעשות, או null","mood":"happy|excited|glee|sad|worried|surprised|awe|love|mischief|suspicious|annoyed|unimpressed|frustrated|scared|furious|focused|neutral","act":"תנועה שמתאימה לתשובה או לבקשה, מתוך: dance|hearts|hug|tickle|sleep|wake|focus|blob|home|visit|invite, או null. רק אם זה באמת מתאים."}`};
const tfetch=(u,o={},ms=12000)=>{const c=new AbortController(),t=setTimeout(()=>c.abort(),ms);return fetch(u,{...o,signal:c.signal}).finally(()=>clearTimeout(t))};
/* Gemini model list from the API itself (old ids get retired), cached a day; newest Flash first */
const TC=m=>/^gemini-(1|2)\./.test(m)?(/^gemini-2\.5/.test(m)?{thinkingBudget:0}:undefined):{thinkingLevel:'minimal'};
/* fast Gemini call: minimal thinking, timeout, retry without thinkingConfig if a model rejects it, remember the fastest working model */
async function gpost(model,body,ms){const u=`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,h={'Content-Type':'application/json','x-goog-api-key':V.key};
 body.generationConfig={...(body.generationConfig||{}),thinkingConfig:TC(model)};const t0=Date.now();
 let r=await tfetch(u,{method:'POST',headers:h,body:JSON.stringify(body)},ms||12000);
 if(r.status===400&&body.generationConfig.thinkingConfig){const e=await r.clone().text();if(/thinking/i.test(e)){delete body.generationConfig.thinkingConfig;r=await tfetch(u,{method:'POST',headers:h,body:JSON.stringify(body)},ms||12000)}}
 if(r.status===503){await new Promise(z=>setTimeout(z,700));r=await tfetch(u,{method:'POST',headers:h,body:JSON.stringify(body)},ms||12000);if(r.status===503){GQ[model]=Date.now()+6e4;try{localStorage.setItem('buddyGQ1',JSON.stringify(GQ))}catch(_){}}}
 if(r.status===429){const e=await r.clone().text().catch(()=>'');GQ[model]=Date.now()+(/PerDay|per day|daily/i.test(e)?6*36e5:2*6e4);try{localStorage.setItem('buddyGQ1',JSON.stringify(GQ))}catch(_){}}
 if(r.ok&&GM&&GM.list&&GM.list[0]!==model){GM.list=[model,...GM.list.filter(x=>x!==model)];try{localStorage.setItem('buddyGM1',JSON.stringify(GM))}catch(_){}}
 try{console.log('[gemini]',model,r.status,Date.now()-t0+'ms')}catch(_){}return r}
let GQ={};try{GQ=JSON.parse(localStorage.getItem('buddyGQ1')||'{}')}catch(_){}
const gcool=L=>{const n=Date.now(),a=L.filter(m=>!(GQ[m]>n));return a.length?a:L};
let GM=null;async function gmodels(){return gcool(await gmodels0())}
async function gmodels0(){const F=['gemini-flash-latest','gemini-2.5-flash','gemini-2.0-flash'];if(!V.key)return F;
 if(GM&&Date.now()-GM.at<864e5)return GM.list;try{const c=JSON.parse(localStorage.getItem('buddyGM1')||'null');if(c&&Date.now()-c.at<864e5&&c.list&&c.list.length){GM=c;return c.list}}catch(_){}
 try{const r=await tfetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200&key='+encodeURIComponent(V.key),{},8000);const j=await r.json();
  if(!r.ok){gemErr=r.status+' '+((j.error&&j.error.message)||'').slice(0,100);return F}
  const ok=(j.models||[]).filter(m=>(m.supportedGenerationMethods||[]).includes('generateContent')).map(m=>m.name.replace(/^models\//,'')).filter(n=>/flash/.test(n)&&!/tts|image|live|audio|embed|thinking|exp|computer|native/.test(n));
  const ver=n=>{const m=n.match(/gemini-(\d+(?:\.\d+)?)/);return m?+m[1]:0};const rk=n=>(/preview/.test(n)?2:0)+(/lite/.test(n)?1:0);ok.sort((a,b)=>rk(a)-rk(b)||ver(b)-ver(a)||a.length-b.length);
  const list=[...new Set(['gemini-flash-latest',...ok.filter(n=>!/lite/.test(n)).slice(0,3),...ok.filter(n=>/lite/.test(n)).slice(0,2),'gemini-flash-lite-latest'])];GM={at:Date.now(),list};try{localStorage.setItem('buddyGM1',JSON.stringify(GM))}catch(_){}return list}catch(e){return F}}
async function gemTest(){if(!V.key)return'אין מפתח';GM=null;try{localStorage.removeItem('buddyGM1')}catch(_){}const L=await gmodels();
 for(const model of L){$('bvKeyRes')&&($('bvKeyRes').textContent='בודק את '+model+'...');try{const r=await tfetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(V.key)}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({contents:[{parts:[{text:'ענה במילה אחת: מה הבירה של צרפת?'}]}],generationConfig:{maxOutputTokens:40,thinkingConfig:TC(model)}})},15000);const j=await r.json();
  if(r.ok){const t=(((j.candidates||[])[0]||{}).content||{}).parts;return'עובד ✓ ('+model+'): '+((t&&t[0]&&t[0].text)||'').trim().slice(0,30)}gemErr=r.status+' '+((j.error&&j.error.message)||'').slice(0,120)}catch(e){gemErr=(e&&e.name==='AbortError')?'אין תשובה תוך 15 שניות':String(e.message||e).slice(0,100)}}
 return'לא עובד: '+gemErr+(/API key|API_KEY|400|403/.test(gemErr)?' (המפתח לא תקין או לא הועתק במלואו)':/429|quota/i.test(gemErr)?' (נגמרה המכסה החינמית)':'')}
async function ai(q){if(!V.key)return null;const ctl=new AbortController(),tm=setTimeout(()=>ctl.abort(),14000);
 const hist=MEM.log.slice(-6).flatMap(l=>[{role:'user',parts:[{text:l.q}]},{role:'model',parts:[{text:JSON.stringify({say:l.a})}]}]);
 const GL=await gmodels();for(const[model,web]of[[GL[0],1],...GL.map(m=>[m,0])]){try{
  const r=await gpost(model,{systemInstruction:{parts:[{text:SYS(q)+(web?'\nאם השאלה צריכה מידע עדכני מהעולם (חדשות, תוצאות, מחירים, שעות פתיחה, עובדות), חפש בגוגל וענה בעברית בקצרה לפי מה שמצאת. החזר רק את אובייקט ה-JSON, בלי טקסט נוסף.':'')}]},contents:[...hist,{role:'user',parts:[{text:q}]}],tools:web?[{google_search:{}}]:undefined,generationConfig:{temperature:1,maxOutputTokens:web?600:300,responseMimeType:web?undefined:'application/json'}},web?15000:10000);
  if(!r.ok){try{const ej=await r.clone().json();gemErr=r.status+' '+(ej.error&&ej.error.message||'').slice(0,100)}catch(_){gemErr=String(r.status)}}if(r.status===404||r.status===429||r.status>=500||(!r.ok&&web))continue;if(!r.ok){clearTimeout(tm);return null}
  const j=await r.json(),txt=j.candidates?.[0]?.content?.parts?.map(p=>p.text||'').join('')||'';clearTimeout(tm);
  let o;try{const jm=txt.match(/\{[\s\S]*\}/);o=JSON.parse(jm?jm[0]:txt)}catch(e){if(web&&!txt.trim())continue;o={say:txt.replace(/```(?:json)?/g,'').trim()}}
  if(o.remember&&o.remember!=='null')addFact(noEmo(o.remember));if(o.task&&o.task!=='null')addTask(noEmo(o.task));const ACT=['dance','hearts','hug','tickle','sleep','wake','focus','blob','home','visit','invite'];if(ACT.includes(o.act))setTimeout(()=>doAct(o.act,o.act==='visit'||o.act==='invite'?{to:friendTo(q)}:{}),1500);return{say:noEmo(o.say||''),mood:o.mood}}catch(e){if(e.name==='AbortError')break}}
 clearTimeout(tm);return null}
function fallback(){const tip=!V.key;saveM();if(V.key&&gemErr){const e=gemErr;gemErr='';setTimeout(()=>{try{sim('talk',{text:/^429/.test(e)?'נגמרה לי המכסה של Gemini לרגע':/^50/.test(e)?'Gemini עמוס כרגע, נסה שוב עוד רגע':'Gemini לא ענה ('+e.slice(0,4)+')',ms:3500})}catch(_){}},2600);setTimeout(()=>bubble('s','Gemini לא ענה: '+e+(/API key|400|403/.test(e)?' (כנראה בעיה במפתח)':/429|quota/i.test(e)?' (נגמרה המכסה החינמית להיום)':'')),300)}
 return{say:tip?`את זה עוד לא למדתי. עם מפתח Gemini חינמי בהגדרות אני ${g('אדבר איתך','אדבר איתך')} על הכל.`:pick([`הממ... זה גדול עליי. אני רק ${bname()}.`,'לא הבנתי, אבל הנהנתי בחוכמה.','רגע, אני חושב... לא, כלום.','את זה אני משאיר לבני האדם.']),mood:'mischief'}}
let pendingAsk=null;
let convo=false;
async function handle(q,via){q=String(q||'').trim();if(!q)return;if(talkU>Date.now())hush();bubble('me',q);sim('heard',{text:q});sim('think');try{learn(q)}catch(e){}
 let r=null;if(pendingAsk){r=answerAsk(q);}
 if(!r){const pr=promiseCheck(q);if(pr)r={say:pick([`רשמתי. מחר ב-10 אשאל אם ${pr.split(' ')[0].replace(/^א/,'')} יצא לפועל.`,`סגור. מחר בבוקר אני בודק איתך: ${pr}.`]).replace(/אם \S+ יצא לפועל/,'איך הלך'),mood:'focus'}}
 /* Gal 2026-12-14: the server is Pikoro's brain. When it is up, every question and request goes there (pwa/brain.js);
    it thinks with all the connections and sends back what to say + what only this screen does (radio, timer, reminder...) */
 if(!r)r=noVisit(q); /* settings change stays on this phone, before the brain */
 /* Tuya cameras (pwa/cams.js): "תראה לי את המצלמה בסלון" opens the live video on this screen, before the brain */ if(!r&&window.BuddyCams){try{r=window.BuddyCams.handle(q)}catch(e){}}
 /* packages (pwa/packs.js): answered from the mail by fixed rules, so no AI quota is needed */ if(!r&&window.BuddyPacks){try{const pk=window.BuddyPacks.handle(normVerb(q));if(pk)r=pk.p?{say:await pk.p,mood:pk.mood}:pk}catch(e){}}
 if(!r&&window.BuddyBrain&&window.BuddyBrain.alive){sim('think');r=await window.BuddyBrain.ask(q).catch(()=>null)}
 /* radio (radio.js) */ if(!r&&window.BuddyRadio){try{r=window.BuddyRadio.handle(q)}catch(e){}}
 if(!r&&homeMatch(normVerb(q))&&q.split(/\s+/).length<=8){const hm=homeMatch(normVerb(q)),hr=await homeCmd(hm.say);r=hr&&hr.ok?{say:pick(['בוצע! ','סגור, ','עשיתי. '])+hm.say.replace(/^ת(דליק|כבה)/,(m,v)=>v==='דליק'?'הדלקתי':'כיביתי')+'.',mood:'happy'}:{say:'ניסיתי, אבל הבית לא ענה לי. אולי הקישור בהגדרות לא נכון?',mood:'sad'}}
 const DL=Date.now()+9000,TO='__t';let late=false;const wt=async p=>{if(late)return null;const ms=DL-Date.now();if(ms<=0){late=true;return null}const x=await Promise.race([p,new Promise(z=>setTimeout(()=>z(TO),ms))]);if(x===TO){late=true;return null}return x};
 if(!r&&V.key&&q.split(/\s+/).length>=9)r=await wt(aiTools(q));
 if(!r)r=local(q);if(r&&r.p){r={say:await r.p,mood:r.mood}}
 if(!r)r=await wt(aiTools(q));if(!r)r=await wt(ai(q));if(!r)r=await wt(aiBackup(q));if(!r&&late){r={say:pick(['לקח לי יותר מדי זמן לחשוב. ננסה שוב?','המוח שלי איטי כרגע. תשאל שוב עוד רגע?']),mood:'sad'};sim('tilt')}if(!r||!r.say){r=fallback();sim('tilt')}
 const bt=beats(r.say);r.say=bt.clean;MEM.log.push({q,a:r.say,at:Date.now()});saveM();speak(r.say);if(r.found)showFound(r.found);if(!pendingAsk&&ynQ(r.say))askBar(r.say,1);else if(!pendingAsk)clearAsk();if(bt.B.length)playBeats(bt.B,r.say);else if(r.mood&&!r.quiet)sim('mood',{mood:r.mood})
 convo=via==='voice'&&V.convo!==false&&!/^(?:תודה|זהו|ביי|יאללה ביי|סיימנו|לילה טוב|די|שקט)/.test(q);if(convo){const t0=Date.now();const w=()=>{if(!convo||turn)return;const busy=talkU>Date.now()||wBusy||(window.speechSynthesis&&speechSynthesis.speaking);if(busy&&Date.now()-t0<15000)return setTimeout(w,250);setTimeout(()=>{if(convo&&!turn){convo=false;listen(null,1)}},350)};setTimeout(w,600)}return r.say}

/* ---------- L3: ideas from open-source assistants ----------
   mem0 (auto memory + dedupe + relevant recall), Letta (nightly memory tidy), OpenClaw (taught skills + routines),
   Hermes (learns habits quietly), Leon (lists), AnythingLLM (ask about your documents), Home Assistant (arrive/leave scenes),
   Open-LLM-VTuber (emotion per sentence), Moshi (listening nods), Pipecat/RealtimeVoiceChat (smart end of speech),
   Open WebUI (hands-free conversation), Willow (instant feedback), Clawd (mood follows the calendar). */
const wset=t=>new Set(String(t||'').replace(/[^\p{L}\p{N}\s]/gu,' ').split(/\s+/).filter(w=>w.length>1).map(w=>w.replace(/^(?:ה|ו|ש|ב|ל|מ)(?=\S{3})/,'')));
function simTxt(a,b){const A=wset(a),B=wset(b);if(!A.size||!B.size)return 0;let n=0;A.forEach(w=>{if(B.has(w))n++});return n/Math.min(A.size,B.size)}
function relFacts(q){const F=MEM.facts.filter(f=>!f.ask);const top=F.map(f=>[simTxt(f.t,q),f]).filter(x=>x[0]>0).sort((a,b)=>b[0]-a[0]).slice(0,6).map(x=>x[1]);const S=new Set(top);F.slice(-8).forEach(f=>S.add(f));return[...S].map(f=>f.t)}
let gemErr='';async function gem(prompt,parts,max){if(!V.key)return null;gemErr='';for(const model of(await gmodels())){try{
 const r=await gpost(model,{contents:[{role:'user',parts:[...(parts||[]),{text:prompt}]}],generationConfig:{temperature:.5,maxOutputTokens:max||1200,responseMimeType:'application/json'}},25000);
 if(r.status===404)continue;if(!r.ok){try{const ej=await r.json();gemErr=r.status+' '+(ej.error&&ej.error.message||'').slice(0,90)}catch(_){gemErr=String(r.status)}if(r.status===429||r.status>=500)continue;return null}const j=await r.json(),t=j.candidates?.[0]?.content?.parts?.map(p=>p.text||'').join('')||'';const m=t.match(/\{[\s\S]*\}/);return JSON.parse(m?m[0]:t)}catch(e){gemErr=gemErr||String(e&&e.message||e).slice(0,90)}}return null}
/* Hermes: quiet habit learning. Never speaks on its own, only uses it when asked or in its answers. */
const KINDS=[['weather',/מזג|גשם|מעלות/],['meeting',/פגישה|יומן/],['time',/השעה|נשאר/],['task',/תזכיר|משימ|סיימתי/],['list',/רשימ/],['music',/שיר|מוזיקה|ספוטיפיי/],['home',/תדליק|תכבה|מזגן|אור/]];
const KN={weather:'מזג האוויר',meeting:'פגישות',time:'כמה זמן נשאר',task:'משימות',list:'רשימות',music:'מוזיקה',home:'הבית החכם'};
function learn(q){const d=new Date(),day=d.toISOString().slice(0,10),mi=d.getHours()*60+d.getMinutes();MEM.hab=MEM.hab||{first:{},k:{}};const H=MEM.hab;
 if(H.first[day]==null&&d.getHours()>=6){H.first[day]=mi;const ks=Object.keys(H.first).sort();while(ks.length>21)delete H.first[ks.shift()]}
 for(const[k,re]of KINDS)if(re.test(q)){const a=H.k[k]=H.k[k]||[];a.push(d.getHours());if(a.length>40)a.shift();break}}
function med(a){const s=[...a].sort((x,y)=>x-y);return s[Math.floor(s.length/2)]}
function habStats(){const H=MEM.hab;if(!H)return'';const out=[];const f=Object.values(H.first||{});if(f.length>=3){const m=med(f);out.push(`בדרך כלל ${g('אתה מתחיל','את מתחילה')} איתי בסביבות ${pad(Math.floor(m/60))}:${pad(Math.round(m%60/5)*5%60)}`)}
 const ks=Object.entries(H.k||{}).filter(e=>e[1].length>=3).sort((a,b)=>b[1].length-a[1].length).slice(0,2);
 for(const[k,a]of ks){const h=med(a);out.push(`${g('אתה שואל','את שואלת')} הרבה על ${KN[k]}${h<12?' בבוקר':h<16?' בצהריים':' אחר הצהריים'}`)}return out.join(', ')}
/* Letta: tidy the memory once a day (first use after 04:00). */
async function consolidate(){const d=new Date(),k=d.toDateString();if(!V.key||MEM.consol===k||d.getHours()<4)return;MEM.consol=k;saveM();
 const keep=MEM.facts.filter(f=>f.ask),F=MEM.facts.filter(f=>!f.ask).map(f=>f.t);if(F.length<5)return;
 const o=await gem(`אתה מסדר את הזיכרון של באדי שולחני. אלה עובדות על הבעלים, בגוף ראשון של הבעלים. אחד כפילויות, עדכן עובדות שהשתנו (החדשה גוברת), מחק דברים זמניים שכבר עברו, ושמור עד 30 עובדות קצרות בגוף ראשון (למשל "אני אוהב קפה שחור"). בנוסף כתוב עד 3 דפוסים קצרים שלמדת על ההרגלים, בגוף שלישי בלי שם. החזר JSON בלבד: {"facts":["..."],"habits":["..."]}
עובדות: ${F.join(' | ')}
שאלות אחרונות: ${MEM.log.slice(-25).map(l=>l.q).join(' | ')}
סטטיסטיקה: ${habStats()}`);
 if(o&&Array.isArray(o.facts)&&o.facts.length>=Math.min(3,F.length)){MEM.facts=[...o.facts.slice(0,30).map(t=>({t:noEmo(t),at:Date.now(),ask:0})),...keep];if(Array.isArray(o.habits))MEM.habits=o.habits.slice(0,3).map(noEmo);saveM();renderMem()}}
/* OpenClaw: skills you teach by voice, and routines. */
const VERB_SAY=/^(?:תגיד|תגידי|תענה|תעני|תאמר|תאמרי|תכתוב|תכתבי)$/;
function teach(q){let m=q.match(/^(?:כש|כאשר\s+)(?:אני\s+)?(?:אומר|אומרת|כותב|כותבת|אגיד)\s+["״'׳]([^"״'׳]+)["״'׳]\s*,?\s*(?:אז\s+)?(\S+)\s*(.*)$/)||q.replace(/[״"'׳]/g,'').match(/^(?:כש|כאשר\s+)(?:אני\s+)?(?:אומר|אומרת|כותב|כותבת|אגיד)\s+(.+?)\s*,?\s+(?:אז\s+)?(ת\S+)\s*(.*)$/);
 if(!m)return null;const k=m[1].trim(),v=m[2],rest=m[3].replace(/^(?:לי|לו)\s+/,'').replace(/^["״'׳]|["״'׳]$/g,'').trim();if(k.length<2)return null;
 MEM.skills=(MEM.skills||[]).filter(s=>s.k!==k);const s=VERB_SAY.test(v)?{k,say:rest}:{k,run:(v+' '+rest).trim()};if(s.say===''||s.run==='')return null;MEM.skills.push(s);saveM();renderMem();
 return{say:pick([`למדתי! כש${g('תגיד','תגידי')} "${k}", אני ${s.say?'אגיד: '+s.say:'אעשה את זה'}.`,`סגור. "${k}" זה עכשיו קסם בינינו.`]),mood:'glee'}}
function skillFor(Q){const n=x=>x.replace(/[^\p{L}\p{N}\s]/gu,'').replace(/\s+/g,' ').trim();const q=n(Q);for(const s of MEM.skills||[]){const k=n(s.k);if(k&&(q===k||(k.length>=4&&q.includes(k))))return s}return null}
const DAYW={'ראשון':0,'שני':1,'שלישי':2,'רביעי':3,'חמישי':4,'שישי':5,'שבת':6};
function routine(q){const Q=q.replace(/[״"']/g,'').trim();const m=Q.match(/^(?:כל|בכל)\s+(יום\s+(ראשון|שני|שלישי|רביעי|חמישי|שישי)|שבת|בוקר|ערב|יום|צהריים)\s*(?:ב-?|בשעה\s*)?(\d{1,2})?(?::(\d\d))?\s+(.+)$/);if(!m)return null;
 let h=m[3]!=null?+m[3]:/בוקר/.test(m[1])?9:/צהריים/.test(m[1])?12:/ערב/.test(m[1])?18:9,mi=+(m[4]||0);if(/ערב/.test(m[1])&&h<12)h+=12;if(h>23||mi>59)return null;
 const days=m[2]?[DAYW[m[2]]]:m[1]==='שבת'?[6]:null;let body=m[5].trim();const remind=/^(?:תזכיר|תזכירי)\s/.test(body);body=body.replace(/^(?:תגיד|תגידי|תזכיר|תזכירי|תספר|תספרי)\s+(?:לי\s+)?(?:את\s+)?/,'');if(!body)return null;
 MEM.rout=(MEM.rout||[]);MEM.rout.push({id:'o'+Date.now(),days,h,m:mi,body,remind,last:''});saveM();renderMem();
 return{say:`סגור! ${days?'כל יום '+Object.keys(DAYW).find(k=>DAYW[k]===days[0]):'כל יום'} ב-${pad(h)}:${pad(mi)}: ${body}.`,mood:'happy'}}
async function runRoutine(r){if(r.remind){sim('remind',{text:r.body,ms:7000});speak(`${oname()?oname()+', ':''}${r.body}`);return}
 let x=local(r.body);if(x&&x.p)x={say:await x.p,mood:x.mood};if(!x)x=await ai(r.body);if(x&&x.say){speak(x.say);if(x.mood)sim('mood',{mood:x.mood})}}
/* Leon: lists */
const LV='(?:תוסיף|תוסיפי|הוסף|תכניס|תכניסי|תרשום|תרשמי|תשים|תשימי)';
function lname(s){return String(s||'').replace(/^ה(?=\S{2})/,'').trim()}
function splitItems(s){return s.split(/\s*,\s*|\s+ו(?=\S{2})|\s+וגם\s+/).map(x=>x.replace(/^(?:את|גם)\s+/,'').trim()).filter(Boolean)}
function lists(Q){let m;MEM.lists=MEM.lists||{};const L=MEM.lists;
 {const m1=Q.match(new RegExp('^'+LV+'\\s+ל?רשימ(?:ת|ה של)\\s+(\\S+)\\s+(.+)$')),m2=m1?null:Q.match(new RegExp('^'+LV+'\\s+(.+?)\\s+ל?רשימ(?:ת|ה של)\\s+(\\S+)$'));if(m1||m2){
  const name=lname(m1?m1[1]:m2[2]),items=splitItems(m1?m1[2]:m2[1]);
  const a=L[name]=L[name]||[];items.forEach(i=>{if(!a.includes(i))a.push(i)});saveM();renderMem();return{say:`הוספתי לרשימת ה${name}: ${items.join(', ')}. ${a.length>1?`יש בה ${a.length} דברים.`:''}`.trim(),mood:'happy'}}}
 if((m=Q.match(/מה (?:יש )?ב?רשימ(?:ת|ה של)\s+(\S+)/))||(m=Q.match(/(?:תקריא|תגיד|תראה)(?:\s+לי)?\s+(?:את\s+)?(?:ה)?רשימ(?:ת|ה של)\s+(\S+)/))){const name=lname(m[1]),a=L[name];return{say:a&&a.length?`ברשימת ה${name}: ${a.join(', ')}.`:`רשימת ה${name} ריקה.`}}
 if((m=Q.match(/^(?:תנקה|תנקי|תמחק|תמחקי|נקה|מחק)\s+(?:את\s+)?(?:כל\s+)?(?:ה)?רשימ(?:ת|ה של)\s+(\S+)$/))){const name=lname(m[1]);delete L[name];saveM();renderMem();return{say:`ניקיתי את רשימת ה${name}. ריקה ומבריקה.`}}
 if((m=Q.match(/^(?:תמחק|תמחקי|תוריד|תורידי|מחק|הורד)\s+(.+?)\s+מ(?:ה)?רשימ(?:ת|ה של)\s+(\S+)$/))){const name=lname(m[2]),a=L[name]||[],it=splitItems(m[1]);const left=a.filter(x=>!it.some(i=>x.includes(i)||i.includes(x)));const n=a.length-left.length;L[name]=left;saveM();renderMem();return{say:n?`מחקתי. נשארו ${left.length}.`:'לא מצאתי את זה ברשימה.'}}
 if((m=Q.match(/^(?:קניתי|לקחתי|הבאתי|יש לי כבר)\s+(.+)$/))){const it=splitItems(m[1]);let hit=0;for(const k in L){const before=L[k].length;L[k]=L[k].filter(x=>!it.some(i=>x===i||x.includes(i)));hit+=before-L[k].length}if(hit){saveM();renderMem();return{say:pick(['מחקתי מהרשימה. '+g('יעיל','יעילה')+'!','יש! פחות דבר אחד לסחוב.']),mood:'glee'}}}
 return null}
/* AnythingLLM: documents you give him (IndexedDB, phone only). */
const DIDX='buddyDocsIdx';let DOCS=(()=>{try{return JSON.parse(localStorage.getItem(DIDX)||'[]')}catch(e){return[]}})();const saveD=()=>{try{localStorage.setItem(DIDX,JSON.stringify(DOCS))}catch(e){}};
function idb(){return new Promise((ok,no)=>{const r=indexedDB.open('buddyDocs',1);r.onupgradeneeded=()=>r.result.createObjectStore('d');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)})}
async function dput(id,v){const db=await idb();return new Promise((ok,no)=>{const t=db.transaction('d','readwrite');t.objectStore('d').put(v,id);t.oncomplete=ok;t.onerror=()=>no(t.error)})}
async function dget(id){const db=await idb();return new Promise((ok,no)=>{const t=db.transaction('d');const r=t.objectStore('d').get(id);r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)})}
async function ddel(id){const db=await idb();return new Promise(ok=>{const t=db.transaction('d','readwrite');t.objectStore('d').delete(id);t.oncomplete=ok;t.onerror=ok})}
async function addDoc(file){if(!file)return;if(file.size>8e6){bubble('s','הקובץ גדול מדי (עד 8MB).');return}if(DOCS.length>=6){bubble('s','אפשר עד 6 מסמכים. מוחקים אחד קודם.');return}
 const mime=file.type||(/\.txt$/i.test(file.name)?'text/plain':'application/pdf');if(!/^(?:application\/pdf|text\/|image\/)/.test(mime)){bubble('s','אפשר PDF, טקסט או תמונה.');return}
 const b64=await new Promise(ok=>{const r=new FileReader();r.onload=()=>ok(String(r.result).split(',')[1]);r.readAsDataURL(file)});const id='d'+Date.now();await dput(id,{mime,b64});
 DOCS.push({id,name:file.name.replace(/\.[^.]+$/,''),mime,size:file.size,at:Date.now()});saveD();renderDocs();sim('mood',{mood:'awe'});speak(pick([`קיבלתי את "${DOCS[DOCS.length-1].name}". אני קורא מהר.`,'מסמך! אני אוהב לקרוא. '+g('תשאל','תשאלי')+' אותי עליו.']))}
function docsFor(Q){if(!DOCS.length)return null;const named=DOCS.filter(d=>simTxt(d.name,Q)>=.5||Q.includes(d.name));if(named.length)return named;if(/(?:במסמך|בקובץ|במסמכים|בחוזה|בקבלה|בתלוש|בטופס|לפי המסמך|בהסכם|בחשבונית|בפוליסה|במדריך)/.test(Q))return DOCS.slice(-3);return null}
async function askDocs(q,ds){if(!V.key)return'כדי לקרוא מסמכים אני צריך מפתח Gemini בהגדרות.';try{const parts=[];for(const d of ds.slice(0,3)){const x=await dget(d.id);if(x)parts.push({text:'מסמך: '+d.name},{inline_data:{mime_type:x.mime,data:x.b64}})}
 const o=await gem(`${SYS(q).split('\nהחזר JSON')[0]}\nענה על השאלה לפי המסמכים המצורפים בלבד, בעברית, עד 35 מילים, עם הפרט המדויק (מספר, תאריך, סכום) אם יש. אם זה לא כתוב שם, תגיד שלא מצאת. החזר JSON: {"say":"..."}\nשאלה: ${q}`,parts,500);return o&&o.say?noEmo(o.say):'קראתי, אבל לא מצאתי את זה שם.'}catch(e){return'לא הצלחתי לפתוח את המסמך.'}}
function renderDocs(){const b=$('bvDocs');if(!b)return;b.innerHTML=(DOCS.map((d,i)=>`<li><span>${esc(d.name)}</span><button type="button" data-bvdoc="${i}">מחיקה</button></li>`).join('')||'<li><span>אין עדיין מסמכים.</span></li>')}
/* Home Assistant: arrive / leave */
function presence(Q){if(/^(?:הגעתי|אני פה|אני כאן|הגעתי למשרד|בוקר טוב)$/.test(Q)&&(XC.haArr||/^הגעתי/.test(Q))){if(XC.haArr&&XC.haUrl)ha(XC.haArr).catch(()=>{});sim('mood',{mood:'glee'});return{say:pick([`${g('הגעת','הגעת')}! המשרד חזר לחיים.`,'יש! חיכיתי לך מאחורי הזכוכית.'])+(XC.haArr?' סידרתי לך את הבית.':''),mood:'glee'}}
 if(/^(?:אני\s+)?(?:הולך|הולכת|יוצא|יוצאת)(?:\s+הביתה)?$|^(?:ביי|יאללה ביי|להתראות)$/.test(Q)){if(XC.haLeave&&XC.haUrl)ha(XC.haLeave).catch(()=>{});return{say:pick(['ביי! אני שומר על השולחן.',`${g('תחזור','תחזרי')} מהר, אני משתעמם מהר.`])+(XC.haLeave?' הבית יודע שאתה בדרך.'.replace('אתה',g('אתה','את')):''),mood:'sad'}}
 return null}
/* Clawd: mood and quiet follow the calendar (through the Google bridge) */
let CAL={at:0,ev:[]},calSaid={};
async function calEvents(force){if(!XC.gUrl)return null;if(!force&&Date.now()-CAL.at<5*6e4)return CAL.ev;try{const j=await gcall('events',{hours:24});if(j&&Array.isArray(j.events)){CAL={at:Date.now(),ev:j.events};try{const d0=new Date();d0.setHours(8,0,0,0);const span=(945-480)*6e4;sim('meets',{t:j.events.map(e=>(e.s-d0)/span).filter(x=>x>=0&&x<=1),ev:(()=>{const m0=new Date();m0.setHours(0,0,0,0);const dm=t=>Math.round((t-m0)/6e4);return j.events.filter(e=>!e.all&&dm(e.s)<1440&&dm(e.e)>0).map(e=>[Math.max(0,dm(e.s)),Math.min(1440,dm(e.e)),e.t||'',calCol(e.c)])})()})}catch(_){}return CAL.ev}}catch(e){}return CAL.at?CAL.ev:null}
/* Gal 2026-12-24: a running meeting does not silence him or hold anything back */
async function calTick(){const ev=await calEvents();if(!ev)return;const n=Date.now();
 const nx=ev.find(e=>e.s>n&&e.s-n<=5.5*6e4);if(nx&&!calSaid['soon'+nx.s]){calSaid['soon'+nx.s]=1;sim('remind',{text:`${nx.t} בעוד ${Math.max(1,Math.round((nx.s-n)/6e4))} דקות`,ms:7000});speak(pick([`${nx.t} עוד ${Math.max(1,Math.round((nx.s-n)/6e4))} דקות. ${g('מוכן','מוכנה')}?`,`פססט! ${nx.t} מתחיל עוד רגע.`]))}}
/* Open-LLM-VTuber: [mood] tags inside a reply change the face per sentence */
const MOODS='happy|excited|glee|sad|worried|surprised|awe|love|mischief|suspicious|annoyed|unimpressed|frustrated|scared|furious|focused|neutral';
function beats(t){const re=new RegExp('\\[('+MOODS+')\\]\\s*','g'),B=[];let clean='',last=0,m;while((m=re.exec(t))){clean+=t.slice(last,m.index);B.push({pos:clean.length,mood:m[1]});last=re.lastIndex}clean+=t.slice(last);clean=clean.replace(/\[[a-z]+\]\s*/g,'').trim();return{clean,B:B.map(b=>({f:clean.length?b.pos/clean.length:0,mood:b.mood}))}}
function playBeats(B,text){const ms=Math.min(9000,1300+text.length*(V.style==='voice'?85:65));B.forEach((b,i)=>setTimeout(()=>sim('mood',{mood:b.mood}),i===0&&b.f<.05?0:Math.round(b.f*ms)))}
/* Moshi: tiny listening nods (and a very soft "mm") while you talk */
let bcT=null,bcLast=0;function backchannel(words){clearTimeout(bcT);if(words<4)return;bcT=setTimeout(()=>{if(!turn||Date.now()-bcLast<3500)return;bcLast=Date.now();sim('nod');if(V.bc!==false&&V.style!=='text')hum()},650)}
function hum(){const A=ac();if(!A||quiet())return;const t=A.currentTime+.02,o=A.createOscillator(),gn=A.createGain(),f=190*V.pitch;o.type='sine';o.frequency.setValueAtTime(f,t);o.frequency.linearRampToValueAtTime(f*1.12,t+.12);o.frequency.linearRampToValueAtTime(f*.95,t+.26);gn.gain.setValueAtTime(0,t);gn.gain.linearRampToValueAtTime(.035,t+.04);gn.gain.exponentialRampToValueAtTime(.001,t+.3);o.connect(gn).connect(A.destination);o.start(t);o.stop(t+.32)}
/* Willow: instant "got it" chirp when you stop talking */
function chirp(){const A=ac();if(!A||quiet()||V.style==='text')return;const t=A.currentTime+.01;[0,.07].forEach((d,i)=>{const o=A.createOscillator(),gn=A.createGain(),f=520*V.pitch*(i?1.25:1);o.type='sine';o.frequency.setValueAtTime(f,t+d);gn.gain.setValueAtTime(0,t+d);gn.gain.linearRampToValueAtTime(.04,t+d+.015);gn.gain.exponentialRampToValueAtTime(.001,t+d+.09);o.connect(gn).connect(A.destination);o.start(t+d);o.stop(t+d+.1)})}
/* Pipecat / RealtimeVoiceChat: wait longer when the sentence sounds unfinished */
const OPEN_END=/(?:^|\s)(?:ו|של|את|עם|על|ב|ל|אם|כי|ש|או|אבל|גם|מה|איך|מתי|לי|לך|אז|כמו|בין|אחרי|לפני|תזכיר|תקבע|תוסיף|שאני|זה|הוא|היא|יש|אני|כש|ה|עוד|כל|רק|למה|איפה|כמה|תגיד|ממש|קצת)$/;
function endWait(s){s=String(s||'').trim();const w=s.split(/\s+/).filter(Boolean).length;if(!w)return 6000;if(/[?.!]$/.test(s))return 700;if(OPEN_END.test(s))return 2600;if(w<=2)return 1800;return 1000}

/* ---------- connections: Shabbat times, notes, Google (tasks + calendar via Apps Script), Spotify, Home Assistant ---------- */
const XK='buddyConn1';let XC=load(XK,{gUrl:'',gKey:'',spId:'',haUrl:'',haTok:''});const saveX=()=>{try{localStorage.setItem(XK,JSON.stringify(XC))}catch(e){}};
async function geo(){const city=(cfg().city||'קבוצת יבנה').trim();if(/יבנה/.test(city))return{lat:31.817,lon:34.722,city};try{const g=await (await fetch('https://geocoding-api.open-meteo.com/v1/search?count=1&language=he&name='+encodeURIComponent(city))).json();if(g.results&&g.results[0])return{lat:g.results[0].latitude,lon:g.results[0].longitude,city}}catch(e){}return{lat:31.817,lon:34.722,city}}
async function shabbat(){const G=await geo();const j=await (await fetch(`https://www.hebcal.com/shabbat?cfg=json&latitude=${G.lat}&longitude=${G.lon}&tzid=Asia/Jerusalem&M=on&lg=he`)).json();
 const it=j.items||[],c=it.find(x=>x.category==='candles'),h=it.find(x=>x.category==='havdalah'),hol=it.find(x=>x.category==='holiday'&&!/שבת/.test(x.title||''));return{c,h,hol}}
const DOW=['ראשון','שני','שלישי','רביעי','חמישי','שישי','שבת'];
async function shabbatTxt(){try{const{c,h,hol}=await shabbat();if(!c)return'לא מצאתי זמני שבת השבוע.';const d=new Date(c.date),today=new Date().toDateString()===d.toDateString();
 return`${hol&&new Date(hol.date)-Date.now()<6*864e5?hol.title+'. ':''}${today?'היום':'ביום '+DOW[d.getDay()]} כניסה ב-${hm(d)}${h?`, יציאה ב-${hm(new Date(h.date))}`:''}. ${today?'יאללה, שבת שלום!':''}`.trim()}catch(e){return'לא הצלחתי לבדוק בלוח השנה.'}}
async function gcall(op,o={}){if(!XC.gUrl)throw new Error('nog');{const f=fixG(XC.gUrl);if(!f.bad&&f.u!==XC.gUrl){XC.gUrl=f.u;saveX()}}if(!XC.gKey||XC.gKey.length<16){const r=new Uint8Array(18);crypto.getRandomValues(r);XC.gKey=Array.from(r,x=>x.toString(16).padStart(2,'0')).join('');saveX()}if(/^(?:events|range|delEvent|moveEvent)$/.test(op)&&Array.isArray(XC.cals)&&XC.cals.length&&!o.cals)o={...o,cals:XC.cals};const r=await fetch(XC.gUrl,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({op,key:XC.gKey,...o})});const j=await r.json();if(j.error)throw new Error(j.error);return j}
function fixG(u){u=String(u||'').replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069\s]/g,'');const m=u.match(/https:\/\/script\.google\.com\/(?:a\/[^/]+\/)?macros\/s\/([\w-]+)(?:\/(exec|dev))?/);if(!m)return{u,bad:1};return{u:`https://script.google.com/macros/s/${m[1]}/exec`,dev:m[2]==='dev'}}
const NOG=()=>`בשביל זה צריך לחבר אותי פעם אחת לגוגל. ההוראות בהגדרות, בחיבורים.`;
async function syncTasks(){if(!XC.gUrl)return;const t0=Date.now();try{const j=await gcall('tasks');const remote=j.tasks||[],ids=new Set(remote.map(t=>t.id));
 for(const t of MEM.tasks)if(t.gid&&!t.done&&!ids.has(t.gid)&&!(t.gat>=t0))t.done=Date.now(); /* gat: added while this list was on its way */
 for(const r of remote)if(!MEM.tasks.some(t=>t.gid===r.id))MEM.tasks.push({id:'g'+r.id,gid:r.id,t:r.t,at:Date.now(),nextAsk:Date.now()+90*6e4,asks:0,done:0});
 for(const t of MEM.tasks)if(!t.gid&&!t.done&&!t.pushing){t.pushing=1;gcall('addTask',{title:t.t}).then(x=>{t.gid=x.id;delete t.pushing;saveM()}).catch(()=>{delete t.pushing})}
 saveM();renderMem();return true}catch(e){}}
function taskDoneRemote(t){if(window.BuddyPacks)setTimeout(window.BuddyPacks.tasks,50);if(t&&t.gid&&XC.gUrl)gcall('doneTask',{id:t.gid}).catch(()=>{})}
function parseMeeting(q){const now=new Date();let d=new Date(now),m;
 if(/מחרתיים/.test(q))d.setDate(d.getDate()+2);else if(/מחר/.test(q))d.setDate(d.getDate()+1);
 else if((m=q.match(/(?:ביום|יום)\s+(ראשון|שני|שלישי|רביעי|חמישי|שישי)/))){const w=DOW.indexOf(m[1]);let k=(w-now.getDay()+7)%7||7;d.setDate(d.getDate()+k)}
 else if((m=q.match(/ב-?(\d{1,2})[./](\d{1,2})/))){d=new Date(now.getFullYear(),+m[2]-1,+m[1]);if(d<now)d.setFullYear(d.getFullYear()+1)}
 const t=q.match(/(?:ב-?|בשעה\s*)(\d{1,2})(?:[:.](\d{2}))?(?![./]\d)/);if(!t)return null;let h=+t[1];if(h<7&&!/בבוקר/.test(q))h+=12;d.setHours(h,+(t[2]||0),0,0);
 let dur=60;if(/לחצי שעה|חצי שעה/.test(q))dur=30;else if(/לרבע שעה/.test(q))dur=15;else if(/לשעתיים/.test(q))dur=120;else if((m=q.match(/ל-?(\d+)\s*דק/)))dur=+m[1];
 let who=(q.match(/עם\s+([^\s,.]+(?:\s+[^\s,.בל][^\s,.]*)?)/)||[])[1];if(who)who=who.replace(/\s+(?:מחר|היום|ביום|בשעה).*$/,'');const about=(q.match(/על\s+(.+?)(?:\s+(?:מחר|היום|ביום|ב-?\d|עם)|$)/)||[])[1];
 const title=about?(who?`${about} עם ${who}`:`פגישה על ${about}`):who?`פגישה עם ${who}`:'פגישה';return{start:+d,end:+d+dur*6e4,title}}
const NK='notes';
/* Spotify (PKCE, the owner's own free developer app) */
const SPK='buddySpot1';let SP=load(SPK,{tok:'',ref:'',exp:0,ver:''});const saveSP=()=>{try{localStorage.setItem(SPK,JSON.stringify(SP))}catch(e){}};
const SP_REDIR=()=>location.origin+location.pathname;
async function spLogin(){XC.spId=String(XC.spId||'').replace(/[^0-9a-fA-F]/g,'');saveX();const sr=$('bvSpRes'),say=t=>{if(sr){sr.style.color='#ffb44d';sr.textContent=t}};if(XC.spId.length!==32){const t='ה-Client ID צריך להיות 32 תווים, ועכשיו יש '+XC.spId.length+'. מעתיקים אותו שוב מספוטיפיי.';say(t);bubble('s',t);return}say('פותח את ספוטיפיי...');if(!XC.spId){bubble('s','קודם מדביקים Client ID של ספוטיפיי.');return}const a=new Uint8Array(48);crypto.getRandomValues(a);const ver=btoa(String.fromCharCode(...a)).replace(/[+/=]/g,c=>({'+':'-','/':'_','=':''}[c]));
 const dg=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(ver)),ch=btoa(String.fromCharCode(...new Uint8Array(dg))).replace(/[+/=]/g,c=>({'+':'-','/':'_','=':''}[c]));SP.ver=ver;saveSP();
 /* Gal 2026-12-21: inside the installed iPhone app the Spotify page stayed white. There it opens in Safari instead;
    Safari then shows a "copy connection code" button, and the code is pasted back here in "קוד חיבור" */
 const spPwa=navigator.standalone||matchMedia('(display-mode: standalone)').matches;
 const spU='https://accounts.spotify.com/authorize?'+new URLSearchParams({client_id:XC.spId,show_dialog:'true',response_type:'code',redirect_uri:SP_REDIR(),code_challenge_method:'S256',code_challenge:ch,scope:'user-read-currently-playing user-read-playback-state user-modify-playback-state user-library-read user-library-modify playlist-read-private playlist-read-collaborative',state:'bs.'+XC.spId+'.'+ver});
 if(spPwa){const w=window.open(spU,'_blank');if(w){say('ספוטיפיי נפתח בספארי. בסוף לוחצים שם "העתקת קוד חיבור", חוזרים לכאן ומדביקים בשדה "קוד חיבור" למטה.');try{const pc=$('bvSpCodeW');if(pc)pc.style.display=''}catch(_){}return}}
 location.href=spU}
async function spToken(body){const r=await fetch('https://accounts.spotify.com/api/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:XC.spId,...body})});const j=await r.json();if(!j.access_token){if(body.grant_type==='refresh_token'&&j.error==='invalid_grant'&&SP.ref){SP={tok:'',ref:'',exp:0,ver:''};saveSP();try{spBtn()}catch(_){}bubble('s','החיבור לספוטיפיי פג. נכנסים להגדרות > קול, דיבור וזיכרון > חיבור לספוטיפיי.');sim('music',{on:0})}throw new Error(j.error||'token')}SP.tok=j.access_token;if(j.scope)SP.sc=j.scope;if(j.refresh_token){SP.ref=j.refresh_token;SP.at=Date.now()}else if(!SP.at)SP.at=Date.now();SP.exp=Date.now()+(j.expires_in-60)*1000;saveSP()}
async function spCatch(){const u=new URL(location.href),st=u.searchParams.get('state')||'';if(st!=='buddyspot'&&!st.startsWith('bs.'))return;const code=u.searchParams.get('code'),err=u.searchParams.get('error');history.replaceState(null,'',SP_REDIR());const pr=st.split('.'),id=pr[1]||XC.spId,ver=pr.slice(2).join('.')||SP.ver;if(id&&!XC.spId){XC.spId=id;saveX()}if(!code||!ver){spOver(0,err==='access_denied'?'ביטלת את האישור בספוטיפיי.':'ספוטיפיי לא החזיר קוד. נסו שוב.');return}try{await spToken({grant_type:'authorization_code',code,redirect_uri:SP_REDIR(),code_verifier:ver});SP.ver='';SP.srv=0;saveSP();spHandOver();spBtn();spOver(1);setTimeout(spPoll,1500)}catch(e){spOver(0,'החיבור נכשל ('+e.message+'). בודקים שה-Redirect URI בספוטיפיי הוא בדיוק '+SP_REDIR())}}
function spOver(ok,msg){const o=document.createElement('div');o.id='bvSpOv';o.style.cssText='position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.82);display:flex;align-items:center;justify-content:center;padding:24px;direction:rtl;font-family:inherit';const c=document.createElement('div');c.style.cssText='background:#1b1b24;color:#fff;border-radius:20px;padding:22px;max-width:360px;width:100%;text-align:center;line-height:1.5';const pwa=navigator.standalone||matchMedia('(display-mode: standalone)').matches;const h=document.createElement('div');h.style.cssText='font-size:20px;font-weight:700;margin-bottom:8px;color:'+(ok?'#1ed760':'#ff6b6b');h.textContent=ok?'ספוטיפיי מחובר ✓':'ספוטיפיי לא חובר';c.appendChild(h);const p=document.createElement('div');p.style.fontSize='15px';p.textContent=ok?(pwa?'פיקורו יגיב למוזיקה שמתנגנת.':'אם החיבור נפתח בדפדפן ולא באפליקציה: מעתיקים את קוד החיבור, סוגרים את החלון, ובאפליקציה מדביקים אותו בהגדרות > קול, דיבור וזיכרון > ספוטיפיי > קוד חיבור.'):msg;c.appendChild(p);const bt=(t,f,bg)=>{const b=document.createElement('button');b.type='button';b.textContent=t;b.style.cssText='display:block;width:100%;margin-top:12px;padding:12px;border:0;border-radius:12px;font-size:16px;font-weight:600;color:#fff;background:'+(bg||'#333');b.onclick=f;c.appendChild(b);return b};if(ok&&!pwa){const b=bt('העתקת קוד חיבור',async()=>{try{await navigator.clipboard.writeText(SP.ref);b.textContent='הועתק ✓'}catch(e){prompt('העתיקו את הקוד:',SP.ref)}},'#1db954')}bt('סגירה',()=>o.remove());o.appendChild(c);document.body.appendChild(o)}
async function spPaste(v){v=String(v||'').trim();if(!v)return;const r=$('bvSpRes');if(!XC.spId){if(r)r.textContent='קודם מדביקים Client ID.';return}if(r)r.textContent='מתחבר...';try{await spToken({grant_type:'refresh_token',refresh_token:v});if(!SP.ref)SP.ref=v;SP.srv=0;saveSP();spHandOver();spBtn();spPoll()}catch(e){if(r)r.textContent='הקוד לא עבד ('+e.message+')'}}
/* Gal 2026-12-14: Spotify from anywhere. The server ("buddy" function) keeps the one sign-in (refresh tokens are single-use),
   the phone asks it for access tokens, and every Pikoro screen asks it what's playing. Without the function: as before, on the phone only. */
const spSb=()=>window.BuddyServer&&window.BuddyServer.client;
async function spSrv(op,body){const sb=spSb();if(!sb)throw new Error('nosrv');await window.BuddyServer.ready;const r=await sb.functions.invoke('buddy',{body:{op,...(body||{})}});if(r.error)throw new Error('nosrv');return r.data||{}}
async function spHandOver(){if(!SP.ref||SP.srv||!XC.spId||Date.now()-(spHandOver.t||0)<60000)return;spHandOver.t=Date.now();try{const j=await spSrv('spsave',{ref:SP.ref,cid:XC.spId});if(j.ok&&j.tok){SP.srv=1;SP.tok=j.tok;SP.exp=+j.exp||0;if(j.sc)SP.sc=j.sc;saveSP()}else console.warn('spotify handover',j)}catch(e){console.warn('spotify handover',e)}}
/* Gal 2026-12-20: has Premium. A 403/404 on a command usually means "no active device" or a restricted action (e.g. pause when already paused),
   so retry once on the active/last device and never show the old "Premium only" message */
async function sp(path,method='GET',body){await spTokOk();const go=pp=>fetch('https://api.spotify.com/v1/me/player'+pp,{method,headers:{Authorization:'Bearer '+SP.tok,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
 let r=await go(path);if((r.status===403||r.status===404)&&method!=='GET'){try{const dj=await (await fetch('https://api.spotify.com/v1/me/player/devices',{headers:{Authorization:'Bearer '+SP.tok}})).json();const dv=(dj.devices||[]).find(x=>x.is_active)||(dj.devices||[])[0];if(dv&&dv.id)r=await go(path+(path.includes('?')?'&':'?')+'device_id='+encodeURIComponent(dv.id))}catch(_){}}
 if(r.status===204||r.status===202)return null;if(!r.ok){if(method==='GET')return null;throw new Error('fail')}return r.headers.get('content-type')?.includes('json')?r.json().catch(()=>null):null}
async function spTokOk(){if(!SP.ref)throw new Error('nosp');if(Date.now()>SP.exp){if(SP.srv){const j=await spSrv('sptoken');if(!j.ok){if(j.err==='nosp'||j.err==='signin'){SP={tok:'',ref:'',exp:0,ver:''};saveSP();try{spBtn()}catch(_){}sim('music',{on:0})}throw new Error('nosp')}SP.tok=j.tok;SP.exp=+j.exp||0;saveSP()}else await spToken({grant_type:'refresh_token',refresh_token:SP.ref})}}
const BPMK='buddyBpm1';let BPM=load(BPMK,{});const spBpm=id=>BPM[id]||0;async function spBpmAsk(id,mi){try{const j=await gem('What is the tempo in BPM of the song "'+mi.title+'" by '+mi.artist+'? If unsure, estimate from its genre. Reply JSON {"bpm":number}.',null,60);const b=Math.round(+(j&&j.bpm));if(b>=50&&b<=210){BPM[id]=b;const ks=Object.keys(BPM);if(ks.length>300)delete BPM[ks[0]];try{localStorage.setItem(BPMK,JSON.stringify(BPM))}catch(_){}if(lastSong===id)sim('music',{...mi,bpm:b})}}catch(_){}}
/* Gal 2026-12-14: Spotify plays on the phone's account only; the other Pikoro screens get now-playing through the group (live.js BuddyLiveMusic) */
function spShare(mi,j){try{const left=j&&j.item&&j.item.duration_ms?Math.max(0,j.item.duration_ms-(j.progress_ms||0)):0;window.BuddyLiveMusic&&window.BuddyLiveMusic({...mi,until:mi.on?Date.now()+left+20000:0})}catch(e){}}
let lastSong='';async function spPoll(){if(SP.ref&&!SP.srv)spHandOver();if(!SP.ref||document.hidden)return;try{const j=await sp('');const on=!!(j&&j.is_playing&&j.item),key=on?j.item.id:'';if(!on&&spNow){spNow='';spBtn()}if(key!==lastSong||!on){if(key!==lastSong){lastSong=key;spNow=on?j.item.name:'';spBtn();const mi=on?{on:1,title:j.item.name,artist:(j.item.artists||[]).map(a=>a.name).join(', '),bpm:spBpm(key)}:{on:0};sim('music',mi);spShare(mi,j);if(on&&!mi.bpm)spBpmAsk(key,mi)}}/* Gal 2026-12-14: a song found before the buddy finished loading never reached it. Keep telling the buddy (it ignores repeats). */
 if(on&&key===lastSong&&Date.now()-(spPoll.re||0)>4000){spPoll.re=Date.now();sim('music',{on:1,title:j.item.name,artist:(j.item.artists||[]).map(a=>a.name).join(', '),bpm:spBpm(key)})}
 sprSend(j)}catch(e){}}
/* ---------- Spotify remote on the buddy (Gal 2026-12-13): big prev / play-pause / next + heart, song details below.
   voice.js keeps the state ('spr' to the sim) and does the actions the sim asks for ({buddy:'sp',k}). ---------- */
let SPR={id:'',liked:{},pausedAt:0};
async function spLib(method,id){await spTokOk();const u='spotify:track:'+id;
 let r=await fetch('https://api.spotify.com/v1/me/library'+(method==='GET'?'/contains':'')+'?uris='+encodeURIComponent(u),{method,headers:{Authorization:'Bearer '+SP.tok}});
 /* /me/tracks save/remove/contains were removed by Spotify (Feb 2026): /me/library only. 403 = the sign-in lacks user-library-modify, so a reconnect fixes it */
 if(r.status===401||r.status===403)throw new Error('scope');if(!r.ok)throw new Error('lib '+r.status);if(method!=='GET')return true;const a=await r.json().catch(()=>null);return!!(Array.isArray(a)&&a[0])}
function sprSend(j){const it=j&&j.item;if(!it||it.type&&it.type!=='track'){if(SPR.id){SPR.id='';sim('spr',{off:1})}return}
 const playing=!!j.is_playing;if(playing)SPR.pausedAt=0;else if(!SPR.pausedAt)SPR.pausedAt=Date.now();
 if(!playing&&Date.now()-SPR.pausedAt>15*6e4){if(SPR.id){SPR.id='';sim('spr',{off:1})}return} /* paused for long: back to the plain buddy */
 const id=it.id,nw=id!==SPR.id;SPR.id=id;SPR.pl=playing;const send=()=>sim('spr',{id,title:it.name||'',artist:(it.artists||[]).map(a=>a.name).join(', '),album:(it.album&&it.album.name)||'',playing,liked:SPR.liked[id]===undefined?-1:SPR.liked[id]?1:0,shuf:j.shuffle_state==null&&j.smart_shuffle==null?undefined:!!(j.shuffle_state||j.smart_shuffle),/* Gal 2026-12-21: smart shuffle counts too */prog:+j.progress_ms||0,dur:+it.duration_ms||0,ts:Date.now()});
 send();if(nw&&SPR.liked[id]===undefined)spLib('GET',id).then(v=>{SPR.liked[id]=v;if(SPR.id===id)send()},()=>{});if(nw)spLists()}
/* Gal 2026-12-20: the owner's playlists as a row of covers on the remote; a tap plays one */
let SPL={at:0,L:null};async function spLists(force){if(SPL.L&&!force&&Date.now()-SPL.at<10*6e4){sim('spl',{L:SPL.L});return}try{await spTokOk();const r=await fetch('https://api.spotify.com/v1/me/playlists?limit=20',{headers:{Authorization:'Bearer '+SP.tok}});if(!r.ok){sim('spl',{L:[],err:r.status===401||r.status===403?'scope':'x'});return}const j=await r.json();
 SPL={at:Date.now(),L:(j.items||[]).filter(x=>x&&x.uri).map(x=>({n:x.name||'',uri:x.uri,img:(x.images&&x.images.length?(x.images[x.images.length>1?1:0]||x.images[0]).url:'')||''}))};sim('spl',{L:SPL.L,err:SPL.L.length?'':'none'})}catch(_){}}
async function spAct(k,o){if(!SP.ref){if(window.BuddyScreen)return;/* buddy screens: screen.js sends the press to the server */sim('spr',{err:'nosp'});return}
 try{if(k==='next')await sp('/next','POST');else if(k==='prev')await sp('/previous','POST');
  else if(k==='toggle'){/* Gal 2026-12-14: faster, use the state we already know */let pl=SPR.pl;if(pl==null){const j=await sp('/currently-playing');pl=!!(j&&j.is_playing)}await sp(pl?'/pause':'/play','PUT');SPR.pl=!pl}
  else if(k==='like'&&SPR.id){const id=SPR.id,v=!SPR.liked[id];SPR.liked[id]=v;try{await spLib(v?'PUT':'DELETE',id)}catch(er){SPR.liked[id]=!v;throw er}}
  else if(k==='shuf'){await sp('/shuffle?state='+(o&&o.on!=null?!!o.on:true),'PUT')}
  else if(k==='pl'&&o&&(o.uri==='liked'||/^spotify:/.test(String(o.uri||'')))){let u=String(o.uri);if(u==='liked'){/* liked songs = the user's collection */if(!SP.uid){await spTokOk();const me=await (await fetch('https://api.spotify.com/v1/me',{headers:{Authorization:'Bearer '+SP.tok}})).json().catch(()=>({}));SP.uid=me.id||'';saveSP()}u='spotify:user:'+SP.uid+':collection'}await sp('/play','PUT',{context_uri:u});SPR.pl=true}
 }catch(e){sim('spr',{err:e.message==='scope'?'scope':'fail'})}
 if(k!=='like'){setTimeout(spPoll,250);setTimeout(spPoll,900)}else setTimeout(spPoll,100);setTimeout(spPoll,2500)}
window.addEventListener('message',e=>{const f=$('simFrame');if(!f||e.source!==f.contentWindow)return;const d=e.data;if(d&&d.buddy==='sp'&&d.k==='lists'){spLists(true);return}if(d&&d.buddy==='sp'&&['next','prev','toggle','like','shuf','pl'].includes(d.k))spAct(d.k,d)});
setInterval(spPoll,5000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)setTimeout(spPoll,300)});addEventListener('pageshow',()=>setTimeout(spPoll,300));
/* Gal: keep the Spotify login alive by itself. Each refresh gets a fresh refresh token, so refresh at least once a day when the app opens. */
function spKeep(){if(SP.ref&&Date.now()-(SP.at||0)>20*36e5)spToken({grant_type:'refresh_token',refresh_token:SP.ref}).catch(()=>{})}setTimeout(spKeep,6000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)spKeep()});
async function ha(q){const r=await fetch(XC.haUrl.replace(/\/$/,'')+'/api/conversation/process',{method:'POST',headers:{Authorization:'Bearer '+XC.haTok,'Content-Type':'application/json'},body:JSON.stringify({text:q,language:'he'})});const j=await r.json();return j?.response?.speech?.plain?.speech||'בוצע.'}
/* calendar delete + move (Gal 2026-12-12: "תמחק את הפגישה" / "תזיז אותה ל-12") */
const LEK='buddyLastEv1';
function calDay(q){const now=new Date();let d=null,m;
 if(/מחרתיים/.test(q)){d=new Date(now);d.setDate(d.getDate()+2)}else if(/מחר/.test(q)){d=new Date(now);d.setDate(d.getDate()+1)}else if(/היום/.test(q))d=new Date(now);
 else if((m=q.match(/יום\s+(ראשון|שני|שלישי|רביעי|חמישי|שישי|שבת)/))){const w=DOW.indexOf(m[1]);d=new Date(now);d.setDate(d.getDate()+((w-now.getDay()+7)%7||7))}
 else if((m=q.match(/(\d{1,2})[./](\d{1,2})(?![./]\d{1,2}\b)/))){d=new Date(now.getFullYear(),+m[2]-1,+m[1]);if(+d<+now-864e5)d.setFullYear(d.getFullYear()+1)}
 if(d)d.setHours(0,0,0,0);return d}
function calHour(q){const t=q.match(/(?:ב-?|בשעה\s*|ל-?|לשעה\s*|^)(\d{1,2})(?:[:.](\d{2}))?(?![./]\d)/);if(!t)return null;let h=+t[1];if(h>23)return null;if(h<7&&!/בבוקר/.test(q))h+=12;return{h,m:+(t[2]||0)}}
function calWho(q){const m=q.match(/(?:עם|של|על)\s+([^\s,.\d]+(?:\s+[^\s,.\dבלמ][^\s,.]*)?)/);if(!m)return'';const w=m[1].replace(/\s+(?:מחר|מחרתיים|היום|ביום|בשעה|ל\S*).*$/,'').replace(/^ה(?=\S{3})/,'');return /^(?:מחר|מחרתיים|היום|יום|אתמול)$/.test(w)?'':w}
async function calFind(q){
 const d=calDay(q),h=calHour(q),who=calWho(q),now=Date.now();
 const from=d?+d:now-3*36e5,to=d?+d+864e5:now+21*864e5;
 const j=await gcall('range',{from,to,q:''});let ev=(j.events||[]).filter(e=>!e.all);
 if(who)ev=ev.filter(e=>e.t.includes(who));
 else{const ws=q.replace(/[^\p{L}\s]/gu,' ').split(/\s+/).map(w=>w.replace(/^(?:של|ש|ה|ל|ב|ו|מ)(?=\S{2})/,'').replace(/^ה(?=\S{2})/,'')).filter(w=>w.length>1&&!/^(?:ת?מחק\S*|ת?בטל\S*|ת?וריד\S*|הורד\S*|ת?זיז\S*|הזז\S*|ת?עביר\S*|העבר\S*|ת?דח\S*|דחה|ת?קדים\S*|הקדם\S*|ת?שנה|תשני|את|פגישה|אירוע|תור|יומן|מחר|מחרתיים|היום|יום|שעה|לי|אותה|כל|בבוקר|בערב|ראשון|שני|שלישי|רביעי|חמישי|שישי|שבת)$/.test(w));
  if(ws.length){const sc=ev.map(e=>ws.filter(w=>e.t.includes(w)).length),mx=Math.max(0,...sc);if(mx)ev=ev.filter((e,i)=>sc[i]===mx)}}
 if(h)ev=ev.filter(e=>{const x=new Date(e.s);return x.getHours()===h.h&&x.getMinutes()===h.m});
 let L=null;try{L=JSON.parse(localStorage.getItem(LEK)||'null')}catch(_){}
 if(ev.length>1&&L){const x=ev.find(e=>e.s===L.s&&e.t===L.t);if(x)return[x]}
 if(!d&&!h&&!who)ev=ev.filter(e=>e.s>now);
 return ev}
const calSay=s=>{const d=new Date(s),td=new Date().toDateString()===d.toDateString(),tm=new Date(Date.now()+864e5).toDateString()===d.toDateString();return`${td?'היום':tm?'מחר':'ביום '+DOW[d.getDay()]+' '+d.getDate()+'/'+(d.getMonth()+1)} ב-${hm(d)}`};
const calErr=e=>{const m=String(e&&e.message||e);return /unknown op/.test(m)?'כדי שאוכל למחוק ולהזיז פגישות צריך לעדכן פעם אחת את הסקריפט של גוגל. ההוראות אצל Claude.':/not found/.test(m)?'לא מצאתי את הפגישה הזאת ביומן.':/Failed to fetch|Load failed|NetworkError/i.test(m)?'לא הצלחתי להגיע לגוגל.':'היומן לא הסכים: '+m.slice(0,80)};
const calPick=ev=>ev.length?null:'לא מצאתי פגישה כזאת ביומן. '+g('תגיד','תגידי')+' לי עם מי או באיזו שעה?';
const calMany=ev=>`יש ${ev.length} פגישות שמתאימות: ${ev.slice(0,4).map(e=>e.t+' '+calSay(e.s)).join(', ')}. איזו?`;
async function calDelete(q){const ev=await calFind(q);const no=calPick(ev);if(no)return no;if(ev.length>1)return calMany(ev);const e=ev[0];await gcall('delEvent',{s:e.s,t:e.t,id:e.id||''});CAL.at=0;return pick(['מחקתי','ביטלתי','הורדתי מהיומן'])+`: ${e.t}, ${calSay(e.s)}.`}
async function calMove(q){
 let rest=q,shift=0,m;
 if((m=q.match(/(?:ב|בעוד)\s*(חצי שעה|רבע שעה|שעתיים|שעה|(\d+)\s*דק\S*|(\d+)\s*שעות)/))&&/דח|קדי?ם|אחורה|קדימה/.test(q)&&!/\sל-?\d/.test(q)){const x=m[1];shift=(x==='חצי שעה'?30:x==='רבע שעה'?15:x==='שעתיים'?120:x==='שעה'?60:m[2]?+m[2]:(+m[3])*60)*6e4;if(/קדי?ם|קדימה/.test(q))shift=-shift;rest=q.replace(m[0],' ')}
 let old=rest,nw='';if(!shift){const i=rest.search(/\s(?:ל-?(?=\d)|לשעה|למחר|למחרתיים|ליום|להיום|לתאריך)/);if(i<0)return'לאיזו שעה להזיז? למשל "תזיז את הפגישה עם דנה ל-14".';old=rest.slice(0,i);nw=rest.slice(i).replace(/^\s*ל(?=מחר|היום|יום|תאריך)/,'')}
 const ev=await calFind(old);const no=calPick(ev);if(no)return no;if(ev.length>1)return calMany(ev);const e=ev[0];
 let ns;if(shift)ns=e.s+shift;else{const d=calDay(nw),h=calHour(nw),o=new Date(e.s),t=new Date(d||o);t.setHours(h?h.h:o.getHours(),h?h.m:o.getMinutes(),0,0);if(!d&&!h)return'לאיזו שעה להזיז?';ns=+t}
 await gcall('moveEvent',{s:e.s,t:e.t,id:e.id||'',newStart:ns});CAL.at=0;try{localStorage.setItem(LEK,JSON.stringify({s:ns,t:e.t}))}catch(_){}return`הזזתי: ${e.t}, עכשיו ${calSay(ns)}.`}
const CAL_DEL=/(?:^|\s)(?:ת?מחק\S*|ת?בטל\S*|ת?וריד\S*|הורד\S*)\s+(?:את\s+)?(?:כל\s+)?(?:ה)?(?:פגישה|אירוע|תור)|^(?:ת?מחק\S*|ת?בטל\S*)\s+אותה(?:\s|$)/;
const CAL_MOVE=/(?:^|\s)(?:ת?זיז\S*|הזז\S*|ת?עביר\S*|העבר\S*|ת?דח\S*|דחה|ת?קדים\S*|הקדם\S*|ת?שנה|תשני|שנה)\s+(?:את\s+)?(?:ה)?(?:פגישה|אירוע|תור|שעה של ה(?:פגישה|תור))|^(?:ת?זיז\S*|הזז\S*|ת?עביר\S*|ת?דח\S*|ת?קדים\S*)\s+אותה(?:\s|$)/;
/* Gal 2026-12-24: change a meeting's length ("תקצר את הפגישה לחצי שעה", "תאריך אותה בשעה", "שהפגישה עם דנה תהיה רבע שעה") */
function calDur(x){let m;x=String(x||'');if(/שעה וחצי/.test(x))return 90;if(/שעתיים וחצי/.test(x))return 150;if(/חצי שעה/.test(x))return 30;if(/רבע שעה|רבע/.test(x))return 15;if(/שלושת רבעי שעה/.test(x))return 45;if(/שעתיים/.test(x))return 120;
 if((m=x.match(/(\d+(?:\.\d+)?)\s*(?:דק\S*|ד'|דק')/)))return +m[1];if((m=x.match(/(\d+(?:\.\d+)?)\s*שעות/)))return +m[1]*60;if(/(?:^|\s)(?:ל|ב)?שעה(?:\s|$)/.test(x))return 60;return 0}
const CAL_LEN=/(?:^|\s)(?:ת?קצר\S*|קצר|ת?אריך\S*|הארך)\s+(?:את\s+)?(?:ה)?(?:פגישה|אירוע|תור)|^(?:ת?קצר\S*|ת?אריך\S*)\s+אותה(?:\s|$)|(?:פגישה|אירוע|תור|אותה)\S*.*\s(?:תהיה|יהיה|שתהיה|שיהיה|תימשך|שתימשך)\s+(?:רק\s+)?(?:של\s+)?(?:חצי|רבע|שעה|שעתיים|\d)/;
const calLenAsk=q=>CAL_LEN.test(q)||(CAL_MOVE.test(q)&&/(?:^|\s)ל(?:חצי שעה|רבע שעה|שעה|שעתיים|-?\d+\s*דק)/.test(q)&&!/\sל-?\d{1,2}(?::\d\d)?(?!\s*דק)(?:\s|$)/.test(q));
async function calLen(q){
 const i=q.search(/\s(?:ל|ב|של|תהיה|יהיה|שתהיה|שיהיה|תימשך|שתימשך)\s*-?(?=רק\s|חצי|רבע|שעה|שעתיים|שלושת|\d+\s*(?:דק|שעות|ד'))/);
 const old=i<0?q:q.slice(0,i),tail=i<0?'':q.slice(i),mins=calDur(tail);if(!mins)return'לכמה זמן? למשל "תקצר את הפגישה לחצי שעה".';
 const ev=await calFind(old.replace(/(?:^|\s)(?:תהיה|יהיה|שתהיה|שיהיה)\s*$/,''));const no=calPick(ev);if(no)return no;if(ev.length>1)return calMany(ev);const e=ev[0];
 const cur=e.e&&e.e>e.s?Math.round((e.e-e.s)/6e4):60;let len=mins;if(/^\s*ב\s*-?/.test(tail)&&/קצר|אריך|הארך/.test(q))len=/קצר/.test(q)?cur-mins:cur+mins;if(len<5)return'זה יוצא קצר מדי. כמה זמן שהפגישה תהיה?';
 await gcall('moveEvent',{s:e.s,t:e.t,id:e.id||'',newStart:e.s,newEnd:e.s+len*6e4});CAL.at=0;try{localStorage.setItem(LEK,JSON.stringify({s:e.s,t:e.t}))}catch(_){}
 return`${len<cur?'קיצרתי':'הארכתי'}: ${e.t}, ${calSay(e.s)}, עכשיו ${durTxt(len*6e4)} (עד ${hm(new Date(e.s+len*6e4))}).`}
function extras(Q){let m;
 if((m=Q.match(/^(?:תמחק|תבטל|תוריד)\s+(?:את\s+)?(?:ה)?משימה(?:\s+של)?\s+(.+)/))){const t=matchTask(m[1]);if(!t)return{say:'לא מצאתי משימה כזאת ברשימה.'};MEM.tasks=MEM.tasks.filter(x=>x!==t);taskDoneRemote(t);saveM();renderMem();return{say:`מחקתי את המשימה: ${t.t}.`,mood:'focus'}}
 if((m=Q.match(/^(?:תסמן|תעדכן)\s+(?:את\s+)?(?:ה)?משימה\s+(.+?)\s+(?:כ|ש)?(?:בוצע|בוצעה|נעשתה|גמורה|הושלמה)/))){const t=matchTask(m[1]);if(!t)return{say:'לא מצאתי משימה כזאת ברשימה.'};t.done=Date.now();taskDoneRemote(t);saveM();renderMem();setTimeout(()=>sim('victory'),900);return{say:`סימנתי: ${t.t}. כל הכבוד!`,mood:'excited'}}
 if((m=Q.match(/^(?:תמחק|תבטל|תוריד)\s+(?:את\s+)?(?:כל\s+)?(?:ה)?תזכור(?:ת|ות)(?:\s+(?:של|על)?\s*(.+))?/))){const open=MEM.rem.filter(r=>!r.done);if(!open.length)return{say:'אין תזכורות פתוחות.'};
  if(/כל/.test(Q.split(/\s+/).slice(0,4).join(' '))){open.forEach(r=>r.done=Date.now());saveM();renderMem();return{say:`מחקתי ${open.length===1?'תזכורת אחת':open.length+' תזכורות'}.`}}
  let r=null;if(m[1]){const ws=m[1].split(/\s+/).filter(w=>w.length>1).map(w=>w.replace(/^(?:ה|ל|ב)(?=\S{2})/,''));r=open.find(x=>ws.some(w=>x.t.includes(w)))}else if(open.length===1)r=open[0];
  if(!r)return{say:open.length>1?`יש ${open.length} תזכורות: ${open.slice(0,4).map(x=>x.t).join(', ')}. איזו למחוק?`:'לא מצאתי תזכורת כזאת.'};r.done=Date.now();saveM();renderMem();return{say:`מחקתי את התזכורת: ${r.t}.`,mood:'focus'}}
 if(calLenAsk(Q)){if(!XC.gUrl)return{say:NOG()};return{p:calLen(Q).catch(calErr),mood:'focus'}}
 if(CAL_DEL.test(Q)||CAL_MOVE.test(Q)){if(!XC.gUrl)return{say:NOG()};const mv=CAL_MOVE.test(Q);return{p:(mv?calMove(Q):calDelete(Q)).catch(calErr),mood:'focus'}}
 if(/(?:מתי|באיזה שעה)\s+(?:נכנסת|נכנס|יוצאת|יוצא)\s+(?:ה)?(?:שבת|חג)|זמני שבת|כניסת שבת|הדלקת נרות/.test(Q))return{p:shabbatTxt()};
 if((m=Q.match(/^(?:תרשום|תרשמי|רשום|תכתוב|תכתבי)\s+(?:לי\s+)?פתק:?\s*(.+)|^פתק:?\s*(.+)/))){const t=(m[1]||m[2]).trim();(MEM[NK]=MEM[NK]||[]).push({t,at:Date.now()});saveM();renderMem();return{say:pick(['רשמתי פתק.','בפתקים. לא הולך לאיבוד.','רשום! תמצא'+g('','י')+' בהגדרות.']),mood:'focus'}}
 if(/(?:מה|תקריא|תגיד)\s+(?:ה)?פתקים|הפתקים שלי/.test(Q)){const n=(MEM[NK]||[]).slice(-3).map(x=>x.t);return{say:n.length?`הפתקים האחרונים: ${n.join('. ')}.`:'אין פתקים עדיין.'}}
 if(/(?:^|\s)(?:ת?קבע\S*|תכניס\S*|הכנס\S*|ת?וסיפ?\S*|הוסיפ?\S*|ת?רשו?ם\S*|שים|תשים\S*)\s.*(?:פגישה|ליומן|ביומן|תור)/.test(Q)||(/פגישה/.test(Q)&&/\sעם\s/.test(Q)&&/\d{1,2}(?::\d\d)?/.test(Q)&&!/(?:מתי|מה|איזה|הבאה)/.test(Q))){if(!XC.gUrl)return{say:NOG()};const M2=parseMeeting(Q);if(!M2)return{say:'באיזו שעה? למשל "תקבע לי מחר ב-10 פגישה עם דנה".'};
  return{p:gcall('addEvent',M2).then(()=>{try{localStorage.setItem(LEK,JSON.stringify({s:M2.start,t:M2.title}))}catch(_){}const d=new Date(M2.start),td=new Date().toDateString()===d.toDateString(),tm=new Date(Date.now()+864e5).toDateString()===d.toDateString();return`קבעתי: ${M2.title}, ${td?'היום':tm?'מחר':'ביום '+DOW[d.getDay()]} ב-${hm(d)}.`}).catch(e=>{const m=String(e&&e.message||e);return /Failed to fetch|Load failed|NetworkError/i.test(m)?'לא הצלחתי להגיע לגוגל (חסימת גישה). בדקו שהגישה היא "כל אחד".':/bad key/.test(m)?'גוגל דחה את המפתח שלי.':/Tasks|Calendar|permission|authoriz|הרשא/i.test(m)?'חסרה הרשאה בסקריפט: '+m.slice(0,80):'היומן לא ענה: '+m.slice(0,80)}),mood:'happy'}}
 if(/(?:תעצור|עצור|תשתיק)\s+(?:את\s+)?(?:ה)?(?:שיר|מוזיקה)|^(?:פאוז|תעצור את זה)/.test(Q))return{p:sp('/pause','PUT').then(()=>{sim('music',{on:0});return'עצרתי.'}).catch(e=>e.message==='premium'?'לשליטה צריך ספוטיפיי פרימיום.':'ספוטיפיי לא מחובר.')};
 if(/(?:תמשיך|תפעיל|תנגן)\s+(?:את\s+)?(?:ה)?(?:שיר|מוזיקה)/.test(Q))return{p:sp('/play','PUT').then(()=>'ממשיכים!').catch(e=>e.message==='premium'?'לשליטה צריך ספוטיפיי פרימיום.':'ספוטיפיי לא מחובר.')};
 if(/(?:ה)?שיר הבא|תדלג|דלג/.test(Q))return{p:sp('/next','POST').then(()=>{setTimeout(spPoll,1500);return'הבא!'}).catch(e=>e.message==='premium'?'לשליטה צריך ספוטיפיי פרימיום.':'ספוטיפיי לא מחובר.')};
 if(/מה (?:מתנגן|השיר|שם השיר)/.test(Q))return{p:sp('/currently-playing').then(j=>j&&j.item?`${j.item.name}, של ${(j.item.artists||[]).map(a=>a.name).join(', ')}.`:'שום דבר לא מתנגן.').catch(()=>'ספוטיפיי לא מחובר.')};
 if(XC.haUrl&&XC.haTok&&/(?:תדליק|תכבה|תפתח|תסגור|תוריד|תעלה|תדליקי|תכבי)\s|מזגן|תריס|דוד|תאורה/.test(Q))return{p:ha(Q).catch(()=>'הבית החכם לא ענה.')};
 if(/(?:תדליק|תכבה|תדליקי|תכבי)\s.*(?:מזגן|אור|מנורה|דוד|תאורה)|(?:תפתח|תסגור)\s.*תריס/.test(Q))return{say:'בשביל זה צריך לחבר אותי ל-Home Assistant, בהגדרות בחיבורים.'};
 return null}
/* ---------- follow-ups: reminders, open tasks, "how was it?" ---------- */
function ask(text,yes,no,kind,task){pendingAsk={yes,no,kind,task,u:Date.now()+10*6e4};speak(text,{ask:kind!=='how'});sim('remind',{text,ms:6000});if(kind!=='how')askBar(text)}
/* Gal 2026-12-13: yes/no questions get two big buttons on the buddy itself: ✓ = done, ✕ = stays on the list */
/* Gal 2026-12-14: the buttons live INSIDE the round buddy (only the circle is real), low on both sides so the question text stays readable between them */
function askPlace(){const b=$('bvAskBar');if(!b)return;const F=$('simFrame');let r=null;
 /* Gal 2026-12-20: in the wide view the buddy sits at the side of the frame, so measure the round screen itself */try{const cv=F&&!F.hidden&&F.offsetWidth&&F.contentDocument&&F.contentDocument.getElementById('scr');if(cv&&cv.offsetWidth){const fr=F.getBoundingClientRect(),cr=cv.getBoundingClientRect();r={left:fr.left+cr.left,top:fr.top+cr.top,width:cr.width,height:cr.height}}}catch(e){}
 if(!r){const E=(F&&!F.hidden&&F.offsetWidth?F:null)||$('live');if(!E)return;r=E.getBoundingClientRect()}const d=Math.min(r.width,r.height),cx=r.left+r.width/2,cy=r.top+r.height/2,bs=Math.round(Math.max(40,Math.min(72,d*.13)));
 b.style.left=Math.round(cx-d*.39)+'px';b.style.width=Math.round(d*.78)+'px';b.style.top=Math.round(cy+d*.2-bs/2)+'px';b.style.setProperty('--bs',bs+'px');askRing(b,cx,cy,d)}
/* Gal 2026-12-20: "remind me later" and "don't ask today" sit side by side at the bottom of the round screen, as parts of a ring.
   The arcs press the real (hidden) buttons, so the logic stays in one place. The hour picker uses the same ring. */
function askRing(b,cx,cy,d){let R=$('bvAskRing');const on=b.classList.contains('on');const grp=[...b.querySelectorAll('.bv-askmore')].find(x=>!x.hidden);
 if(!on||!grp){if(R)R.classList.remove('on');return}
 const btns=[...grp.querySelectorAll('button')],key=[Math.round(cx),Math.round(cy),Math.round(d),btns.map(x=>x.textContent).join('|')].join(',');
 if(!R){R=document.createElement('div');R.id='bvAskRing';R.className='bv-askring';document.body.appendChild(R)}
 R.style.left=Math.round(cx-d/2)+'px';R.style.top=Math.round(cy-d/2)+'px';R.style.width=R.style.height=Math.round(d)+'px';R.classList.add('on');
 if(R.dataset.k===key)return;R.dataset.k=key;
 const n=btns.length,band=Math.max(26,d*.105),r=d/2-band/2-3,a0=50,a1=130,gap=n>2?2.5:3,seg=(a1-a0-gap*(n-1))/n,fs=Math.max(10,Math.min(15,d*.034));
 const P=(a)=>{const t=a*Math.PI/180;return[(d/2+Math.cos(t)*r).toFixed(1),(d/2+Math.sin(t)*r).toFixed(1)]};
 let svg=`<svg viewBox="0 0 ${d} ${d}" width="${d}" height="${d}">`;
 /* right to left, like Hebrew: the first button is on the right */
 btns.forEach((x,i)=>{const s=a0+i*(seg+gap),e=s+seg,[x0,y0]=P(s),[x1,y1]=P(e);
  svg+=`<g class="seg" data-i="${i}"><path d="M${x0} ${y0} A${r} ${r} 0 0 1 ${x1} ${y1}" stroke-width="${band}"/>`+
   `<path id="bvAR${i}" d="M${x1} ${y1} A${r} ${r} 0 0 0 ${x0} ${y0}" fill="none" stroke="none"/>`+
   `<text font-size="${fs}" dy="${(fs*.36).toFixed(1)}"><textPath href="#bvAR${i}" startOffset="50%" text-anchor="middle">${x.textContent}</textPath></text></g>`});
 R.innerHTML=svg+'</svg>';
 R.querySelectorAll('.seg').forEach(g=>g.onclick=()=>{try{navigator.vibrate&&navigator.vibrate(10)}catch(e){}const x=btns[+g.dataset.i];if(x)x.click();setTimeout(askPlace,30)})}
addEventListener('resize',()=>setTimeout(askPlace,100));
let abT=0;function askBar(text,gen){const L=document.body;let b=$('bvAskBar');if(!b){b=document.createElement('div');b.id='bvAskBar';b.className='bv-askbar';b.innerHTML='<div class="bv-askbtns"><button type="button" class="bv-no" aria-label="עוד לא">✕</button><button type="button" class="bv-yes" aria-label="כן, בוצע">✓</button></div><div class="bv-askmore"><button type="button" class="bv-later">תזכיר מאוחר יותר</button><button type="button" class="bv-mute">אל תשאל היום</button></div><div class="bv-askmore bv-lpick" hidden><button type="button" data-h="1">שעה</button><button type="button" data-h="2">שעתיים</button><button type="button" data-h="3">3 שעות</button><button type="button" data-h="t">מחר</button></div>';L.appendChild(b);
  b.querySelector('.bv-mute').onclick=()=>{MEM.taskMute=new Date().toDateString();const a=pendingAsk;if(a&&a.task)a.task.asks=Math.max(0,a.task.asks-1);pendingAsk=null;saveM();clearAsk();sim('idle');speak(pick(['בסדר, היום אני לא שואל יותר על משימות.','סגור. עד מחר שקט ממני על משימות.']))};
  b.querySelector('.bv-later').onclick=()=>{b.querySelector('.bv-lpick').hidden=false;b.querySelector('.bv-askmore:not(.bv-lpick)').hidden=true};
  b.querySelectorAll('.bv-lpick button').forEach(x=>x.onclick=()=>{const a=pendingAsk,h=x.dataset.h,t=a&&a.task;let at;if(h==='t'){const d=new Date();d.setDate(d.getDate()+1);d.setHours(9,30,0,0);at=+d}else at=Date.now()+(+h)*36e5;
   if(t){t.nextAsk=at;t.asks=Math.max(0,t.asks-1)}pendingAsk=null;saveM();clearAsk();sim('idle');speak(h==='t'?'אשאל מחר בבוקר.':h==='1'?'אשאל שוב בעוד שעה.':'אשאל שוב בעוד '+(h==='2'?'שעתיים':'3 שעות')+'.')});
  b.querySelector('.bv-yes').onclick=()=>{try{navigator.vibrate&&navigator.vibrate(15)}catch(e){}clearAsk();handle('כן')};b.querySelector('.bv-no').onclick=()=>{try{navigator.vibrate&&navigator.vibrate(15)}catch(e){}const t=pendingAsk?'עוד לא':'לא';clearAsk();handle(t)}}
 {const tk=!!(pendingAsk&&pendingAsk.kind==='task');b.querySelectorAll('.bv-askmore').forEach((x,i)=>x.hidden=!tk||i===1)}askPlace();clearInterval(askBar.iv);askBar.iv=setInterval(()=>{if(b.classList.contains('on'))askPlace();else clearInterval(askBar.iv)},700);b.classList.add('on');askPlace();clearTimeout(abT);abT=setTimeout(clearAsk,gen?2*6e4:10*6e4);sim('askq',{text,ms:gen?2*6e4:10*6e4})}
/* Gal 2026-12-14: any yes/no question the buddy asks (also from the brain or Gemini) gets the ✓/✕ buttons */
function ynQ(t){const x=String(t||'').trim();if(!/\?\s*$/.test(x))return false;const last=(x.split(/(?<=[.!])\s+/).pop()||'').trim();if(last.replace(/[,.…]/g,' ').split(/\s+/).slice(0,4).some(w=>/^(?:ו|ש)?(?:מה|מי|מתי|איפה|איך|למה|כמה|איזה|איזו|אילו|לאן|מאיפה|מאיזה|באיזה|באיזו|לאיזה|לאיזו|ממה|מהו|מהי)$/.test(w)))return false;if(/\s(?:או)\s/.test(last)&&!/כן או|או לא|או עוד לא/.test(last))return false;return true}
function answerAsk(q){const a=pendingAsk;pendingAsk=null;clearAsk();if(!a||Date.now()>a.u)return null;
 if(/^(?:כן|בטח|עשיתי|סיימתי|יופי|כן כן|ברור|בוצע|גמרתי|טיפלתי|נעשה|✓|וי)/.test(q)){a.yes&&a.yes();if(a.kind==='task')setTimeout(()=>sim('victory'),900);return{say:pick(['יששש! אני גאה בך.',g('אלוף','אלופה')+'! מחקתי.']),mood:'excited'}}
 if(/^(?:לא|עוד לא|עדיין לא|אחר כך|אחכ|✕|איקס)/.test(q)){a.no&&a.no();return{say:pick(['בסדר, אני אחכה. בשקט. כמעט.','אוקיי, אשאל שוב אחר כך.']),mood:'neutral'}}
 if(a.kind==='how'){a.yes&&a.yes(q);return{say:pick(['וואו, תודה שסיפרת! שמרתי.','אוווו. אני זוכר את זה עכשיו.']),mood:'love'}}
 return null}
function workHours(){const h=new Date().getHours();return h>=8&&h<19}
let calN=0;function tick(){const now=Date.now();if(window.BuddyNight&&window.BuddyNight.eod)return;/* end of day on this screen: nothing is said, shown or marked as done here */
 try{dndTick();alarmTick()}catch(e){}const dark=!!window.__scrOff;if(!dark&&calN%8===3)shabbatTick();if(!dark&&calN%4===2){briefing().catch(()=>{});journal().catch(()=>{})}
 if(++calN%4===1&&!dark){calTick().catch(()=>{});consolidate().catch(()=>{})}
 if(!dark){const d=new Date(),day=d.toDateString(),mi=d.getHours()*60+d.getMinutes();for(const r of MEM.rout||[]){const at=r.h*60+r.m;if(r.last!==day&&mi>=at&&mi-at<30&&(!r.days||r.days.includes(d.getDay()))&&!turn&&talkU<now){r.last=day;saveM();runRoutine(r);return}}}
 for(const r of MEM.rem)if(!r.done&&r.at<=now){scrWake();r.done=now;saveM();renderMem();const n=oname();ac();sim('remind',{text:r.t,ms:7000});speak(`${n?n+'! ':''}${pick(['הגיע הזמן','עכשיו','שניה שניה'])}: ${r.t}`);return}
 if(MEM.timer&&MEM.timer.at<=now){scrWake();const T=MEM.timer;MEM.timer=null;saveM();sim('timerOff');sim('remind',{text:'',ms:6000});ac();speak(`דינג! עברו ${durTxt(T.total)}.`);return}
 if(dark||talkU>now||turn||pendingAsk)return;
 try{if(bdTick())return}catch(e){}
 {const d=new Date(),key=d.toDateString();if(d.getDay()===5&&d.getHours()>=10&&d.getHours()<15&&MEM.shabSaid!==key){MEM.shabSaid=key;saveM();shabbatTxt().then(t=>{if(!/לא הצלחתי|לא מצאתי/.test(t))speak(t)});return}}
 if(workHours()&&MEM.taskMute!==new Date().toDateString())for(const t of MEM.tasks)if(!t.done&&t.nextAsk<=now&&t.asks<3){t.asks++;t.nextAsk=now+(t.asks===1?90:150)*6e4;saveM();ask(pick([`נו, ${DO(t.t)}... ${g('עשית','עשית')} כבר?`,`רק בודק: ${t.t}. בוצע?`,`${t.t}. כן או עוד לא?`]),()=>{t.done=Date.now();taskDoneRemote(t);saveM();renderMem()},null,'task',t);return}
 if(workHours())for(const f of MEM.facts)if(f.ask&&f.ask<=now){f.ask=0;saveM();ask(`נו, איך היה ה${(f.q||f.t).replace(/^ה/,'')}?`,ans=>{if(ans)addFact(`${f.q||f.t}: ${ans}`)},null,'how');return}}
setInterval(tick,15000);

/* ---------- flip (phone motion here; IMU on the device) ---------- */
let flipped=false,fCnt=0,motionOK=false;
function onMotion(e){if(!V.flip)return;const a=e.accelerationIncludingGravity;if(!a||a.y==null)return;
 const up=a.y>6.5;if(up!==flipped){if(++fCnt>6){fCnt=0;setFlip(up,true)}}else fCnt=0}
function setFlip(on,real){flipped=on;ac();if(on){sim('flip',{real:!!real});const n=oname();setTimeout(()=>{if(!flipped)return;const s=pick(['הייי! הכל הפוך!','אני נופל! תחזיר אותי!','למה העולם על הראש?!']);mumble(s,1600);bubble('b',s.replace('תחזיר',g('תחזיר','תחזירי')))},450)}
 else{sim('unflip',{real:!!real});setTimeout(()=>{const s=pick(['אוףף. סחרחורת.','עוד פעם ואני מתלונן להנהלה.','טוב... איפה הייתי?']);mumble(s,1500);bubble('b',s)},700)}}
function askMotion(){if(motionOK||!V.flip)return;const D=window.DeviceMotionEvent;if(!D)return;
 if(typeof D.requestPermission==='function'){D.requestPermission().then(p=>{if(p==='granted'){motionOK=true;addEventListener('devicemotion',onMotion)}}).catch(()=>{})}else{motionOK=true;addEventListener('devicemotion',onMotion)}}

/* ---------- voice messages to friends ---------- */
let mr=null,chunks=[],recT0=0,recTm=null;
async function recStart(){if(mr)return;ac();let s;try{s=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}})}catch(e){bubble('s','צריך לאשר מיקרופון כדי להקליט.');return}
 const types=['audio/mp4','audio/webm;codecs=opus','audio/webm'],mt=types.find(t=>window.MediaRecorder&&MediaRecorder.isTypeSupported&&MediaRecorder.isTypeSupported(t));
 try{mr=new MediaRecorder(s,mt?{mimeType:mt,audioBitsPerSecond:24000}:undefined)}catch(e){s.getTracks().forEach(t=>t.stop());bubble('s','הטלפון הזה לא יודע להקליט.');return}
 chunks=[];mr.ondataavailable=e=>e.data.size&&chunks.push(e.data);mr.onstop=()=>{s.getTracks().forEach(t=>t.stop());const dur=(Date.now()-recT0)/1000;const b=new Blob(chunks,{type:mr.mimeType||'audio/mp4'});mr=null;setRec(false);
  if(dur<0.8){bubble('s','קצר מדי. מחזיקים את הכפתור ומדברים.');return}if(b.size>350000){bubble('s','ארוך מדי. עד 20 שניות.');return}
  const fr=new FileReader();fr.onload=()=>pickTo(fr.result,Math.round(dur));fr.readAsDataURL(b)};
 recT0=Date.now();mr.start();setRec(true);sim('listen');recTm=setTimeout(recStop,20000)}
function recStop(){clearTimeout(recTm);if(mr&&mr.state==='recording')mr.stop();sim('idle')}
const APP=()=>window.BuddyApp||null;
function pickTo(audio,dur){const A=APP(),ppl=A?A.people():[];const box=$('bvTo');if(!box)return;
 box.innerHTML=`<div class="bv-lbl">למי לשלוח? (${dur} שנ')</div><div class="seg">`+ppl.map(p=>`<button type="button" data-bvto="${esc(p.id)}">${esc(p.n)}</button>`).join('')+`<button type="button" data-bvto="all">כולם</button><button type="button" data-bvto="">ביטול</button></div>`;box.hidden=false;
 box.onclick=e=>{const b=e.target.closest('[data-bvto]');if(!b)return;box.hidden=true;box.onclick=null;const to=b.dataset.bvto;if(!to)return;
  if(A){A.send([to],'voice',{audio,dur});sim('talk',{text:'שלחתי!',ms:1400});mumble('שלחתי!',900)}else bubble('s','שליחה לא זמינה כאן.')}}
function checkIncoming(){const A=APP();if(!A)return;const L=A.msgs();if(!Array.isArray(L))return;const me=A.me();
 const fresh=L.filter(m=>m&&m.kind==='voice'&&m.audio&&m.from!==me&&Array.isArray(m.to)&&(m.to.includes(me)||m.to.includes('all'))&&!MEM.seenV.includes(m.id));
 for(const m of fresh){MEM.seenV.push(m.id);if(Date.now()-m.at>864e5)continue;saveM();const who=A.person(m.from).n||'חבר';sim('vmsg',{from:who});
  bubble('v',`הודעה קולית מ${who}`,false,m)}}
setInterval(checkIncoming,3000);
function play(m){try{const a=new Audio(m.audio);a.play();const ms=(m.dur||3)*1000;sim('talk',{text:'',ms});talkU=Date.now()+ms}catch(e){}}

/* ---------- UI ---------- */
const CSS=`
.bv-mic{position:absolute;inset-inline-start:2%;bottom:2%;width:64px;height:64px;min-height:0;padding:0;border-radius:50%;display:grid;place-items:center;background:var(--card2,#221F29);border:1px solid var(--line,#2D2935);box-shadow:0 6px 18px rgba(0,0,0,.45);z-index:5}
.bv-mic svg{width:28px;height:28px;fill:none;stroke:var(--ink,#fff);stroke-width:2;stroke-linecap:round}
.bv-mic.on{background:var(--hot,#E2336B);border-color:var(--hot,#E2336B);animation:bvP 1.1s ease-in-out infinite}
@keyframes bvP{50%{box-shadow:0 0 0 12px rgba(226,51,107,.18)}}
.bv-card{margin-top:4px}
.bv-log{display:flex;flex-direction:column;gap:6px;padding:8px 0;height:92px;overflow-y:auto;overscroll-behavior:contain}.bv-card .bv-log{height:0!important;padding:0!important;overflow:hidden;transition:height .3s}.bv-card.open .bv-log{height:min(34vh,240px)!important;padding:6px 0!important;overflow-y:auto}.bv-strip{all:unset;box-sizing:border-box;display:flex;align-items:center;gap:8px;width:100%;min-height:34px;padding:4px 2px;font-size:14px;color:var(--dim,#A9A1B5);cursor:pointer}.bv-strip span:first-child{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;transition:opacity .35s}.bv-chev{transition:transform .3s;opacity:.7}.bv-card.open .bv-chev{transform:rotate(180deg)}.bv-cam{display:grid;place-items:center;height:46px;border:1px solid var(--line,#2D2935);background:var(--card2,#221F29);cursor:pointer}.bv-mic.bv-mic-in{position:static;width:46px;height:46px;min-height:46px;box-shadow:none;border-radius:14px;inset:auto}.bv-mic.bv-mic-in svg{width:22px;height:22px}.bv-float{position:absolute;inset-inline:8%;top:6%;z-index:6;background:rgba(27,27,36,.92);border:1px solid rgba(255,255,255,.14);color:#fff;border-radius:18px;padding:8px 12px;font-size:15px;line-height:1.35;text-align:center;pointer-events:none;opacity:0;transform:translateY(-6px);transition:opacity .35s,transform .35s;max-height:40%;overflow:hidden}.bv-float.on{opacity:1;transform:none}.bv-ic{width:46px;min-width:46px;padding:0!important;display:grid;place-items:center;border-radius:14px}
.bv-b{max-width:85%;padding:8px 12px;border-radius:16px;font-size:16px;line-height:1.4;background:var(--card2,#221F29);align-self:flex-start}
.bv-b.bv-me{align-self:flex-end;background:var(--priS,rgba(130,112,255,.17));color:var(--priT,#BDB2FF)}
.bv-b.bv-sys{align-self:center;background:none;color:var(--dim,#A9A1B5);font-size:14px}
.bv-b .bv-ans{display:flex;gap:8px;margin-top:8px}.bv-b .bv-ans .bv-yes,.bv-b .bv-ans .bv-no{width:44px;min-width:44px;padding:0;font-size:20px;font-weight:700;display:grid;place-items:center}.bv-yes{background:#1f8a4c!important;color:#fff!important;border:0!important}.bv-no{background:#b3364a!important;color:#fff!important;border:0!important}.bv-askbar{position:fixed;z-index:60;display:flex;justify-content:center;opacity:0;transform:translateY(8px);pointer-events:none;transition:opacity .3s,transform .3s}.bv-askbar.on{opacity:1;transform:none;pointer-events:auto}.bv-askq{background:rgba(27,27,36,.9);border:1px solid rgba(255,255,255,.14);color:#fff;border-radius:16px;padding:6px 12px;font-size:15px;text-align:center;max-width:100%}/* Gal 2026-12-20: the two extra buttons sit BETWEEN ✕ and ✓, so nothing leaves the circle */.bv-askring{position:fixed;z-index:61;pointer-events:none;opacity:0;transition:opacity .3s}.bv-askring.on{opacity:1}.bv-askring svg{display:block;overflow:visible}.bv-askring .seg{pointer-events:auto;cursor:pointer}.bv-askring .seg path:first-child{fill:none;stroke:rgba(27,27,36,.92);stroke-linecap:butt}.bv-askring .seg:active path:first-child{stroke:#9ff3e1}.bv-askring text{fill:#f4f1f8;font-family:Rubik,system-ui,sans-serif;font-weight:500}.bv-askring .seg:active text{fill:#07070b}.bv-askmore{display:none!important;position:absolute;left:50%;top:calc(var(--bs,64px)/2);transform:translate(-50%,-50%);display:flex;flex-direction:column;gap:5px;align-items:stretch;max-width:calc(100% - 2*var(--bs,64px) - 14px)}.bv-askmore.bv-lpick{display:grid;grid-template-columns:1fr 1fr}.bv-askmore[hidden]{display:none}.bv-askmore button{all:unset;box-sizing:border-box;cursor:pointer;font:500 12px/1.15 Rubik,system-ui,sans-serif;color:#f4f1f8;background:rgba(27,27,36,.9);border:1px solid rgba(255,255,255,.2);border-radius:999px;padding:6px 10px;min-height:30px;text-align:center;white-space:nowrap}.bv-askmore button:active{background:#9ff3e1;color:#07070b}.bv-askbtns{display:flex;justify-content:space-between;width:100%}.bv-askbtns button{all:unset;box-sizing:border-box;width:var(--bs,64px);height:var(--bs,64px);border-radius:50%;display:grid;place-items:center;font-size:calc(var(--bs,64px)*.46);font-weight:700;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.4)}.bv-b .bv-ans button{min-height:38px;padding:4px 14px;border-radius:20px;font-size:15px}
.bv-live{color:var(--dim,#A9A1B5);font-size:15px;min-height:1.4em;padding:0 2px}
.bv-row{display:flex;gap:8px;align-items:center;padding:6px 0 12px}
.bv-row input{flex:1;min-width:0;font:inherit;font-size:16px;min-height:46px;border-radius:14px;border:1px solid var(--line,#2D2935);background:var(--bg,#0E0D12);color:var(--ink,#fff);padding:0 12px}
.bv-row button{min-height:46px;padding:0 14px;white-space:nowrap}
.bv-rec.on{background:var(--hot,#E2336B);border-color:var(--hot,#E2336B);color:#fff}
.bv-lbl{color:var(--dim,#A9A1B5);font-size:14px;margin:4px 0 8px}
#bvTo{padding-bottom:12px}
.bv-mem li{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid var(--line,#2D2935);font-size:15px}
.bv-mem li:last-child{border:0}.bv-mem button{min-height:34px;padding:2px 10px;font-size:14px}
.bv-mem ul{list-style:none;margin:0;padding:0}.bv-mem h3{font-size:15px;font-weight:500;color:var(--dim,#A9A1B5);margin:14px 0 2px}
.bv-sl{width:100%;accent-color:var(--pri,#6E5CF0)}
.bv-inp{margin-top:8px;width:100%;min-height:46px;border-radius:14px;background:var(--bg,#0E0D12);color:var(--ink,#fff);border:1px solid var(--line,#2D2935);font:inherit;font-size:16px;padding:0 12px;box-sizing:border-box;direction:ltr}`;
const MIC='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
/* Gal 2026-12-21: web search results also on the screen, not only in Telegram. After he says the short answer,
   the findings are read on the buddy (paged, eyes read the lines) and stay in the chat with the links. */
function showFound(f){const t=String(f.text||'').trim();if(!t)return;
 const log=$('bvLog');if(log){const d=document.createElement('div');d.className='bv-b bv-bot bv-found';d.style.whiteSpace='pre-line';d.textContent=t;
  for(const l of(f.links||[])){if(!/^https:\/\//.test(l.u||''))continue;const a=document.createElement('a');a.href=l.u;a.target='_blank';a.rel='noopener';a.textContent=l.t||'קישור';a.style.cssText='display:block;margin-top:6px;color:#9ff3e1;text-decoration:underline;font-size:14px';d.appendChild(a)}
  log.appendChild(d);log.scrollTop=log.scrollHeight}
 const w=()=>{if(talkU>Date.now()||wBusy)return setTimeout(w,400);sim('found',{text:t.replace(/\n+/g,'. ').replace(/\.\s*\./g,'.').replace(/\d[\d\/:.\-–]*(?: \d[\d\/:.\-–]*)*/g,m=>'\u2066'+m+'\u2069'),ms:Math.min(9e4,4000+t.length*75)})};setTimeout(w,500)}
function bubble(cls,text,isAsk,vm){const log=$('bvLog');if(!log)return;if((cls==='b'||cls==='v')&&!$('bvCard')?.classList.contains('open'))floatSay(text);const d=document.createElement('div');d.className='bv-b bv-'+({me:'me',s:'sys',b:'bot',v:'bot'}[cls]||'bot');d.textContent=text;
 if(isAsk){const a=document.createElement('div');a.className='bv-ans';a.innerHTML='<button type="button" class="bv-yes" data-bva="כן" aria-label="כן, בוצע">✓</button><button type="button" class="bv-no" data-bva="עוד לא" aria-label="עוד לא">✕</button>';d.appendChild(a)}
 if(vm){const a=document.createElement('div');a.className='bv-ans';const b=document.createElement('button');b.type='button';b.textContent='▶ להשמיע';b.onclick=()=>play(vm);a.appendChild(b);d.appendChild(a)}
 log.appendChild(d);while(log.children.length>40)log.firstChild.remove();log.scrollTop=log.scrollHeight;$('bvCard')&&($('bvCard').hidden=false)}
function clearAsk(){document.querySelectorAll('#bvLog .bv-ans [data-bva]').forEach(b=>b.parentNode.remove());const b=$('bvAskBar');if(b)b.classList.remove('on');const R=$('bvAskRing');if(R)R.classList.remove('on');sim('askdone')}
const live=s=>{const l=$('bvLive');if(l)l.textContent=s?s+'…':''};
const setMic=on=>{const b=$('bvMic');if(b){b.classList.toggle('on',on);b.setAttribute('aria-label',on?'מקשיב, לחיצה לעצירה':'לדבר עם הבאדי')}};
const setRec=on=>{const b=$('bvRec');if(b){b.classList.toggle('on',on);b.setAttribute('aria-label',on?'מקליט. נגיעה לעצירה':'הודעה קולית לחבר');const l=$('bvLive');if(l&&on)l.textContent='מקליט הודעה קולית... נגיעה בסמל לעצירה';else if(l&&!on&&/^מקליט/.test(l.textContent))l.textContent=''}};
/* UX 1+3: last answer floats over the buddy for a moment; a rotating "now" strip sits on the folded chat */
let flT=0;function floatSay(t){const L=$('live');if(!L||!t)return;if($('simFrame')&&!$('simFrame').hidden)return;let f=$('bvFloat');if(!f){f=document.createElement('div');f.id='bvFloat';f.className='bv-float';f.setAttribute('aria-hidden','true');L.appendChild(f)}f.textContent=String(t).slice(0,160);f.classList.add('on');clearTimeout(flT);flT=setTimeout(()=>f.classList.remove('on'),Math.min(9000,2500+String(t).length*60))}
let stI=0;function stripItems(){const out=[],now=Date.now();if(typeof spNow!=='undefined'&&spNow)out.push('מתנגן: '+spNow);try{const rn=window.BuddyRadio&&window.BuddyRadio.now();if(rn)out.unshift('ברדיו: '+rn)}catch(e){}
 try{const ev=(CAL.ev||[]).map(e=>({s:+new Date(e.s),t:e.t})).filter(e=>e.s>now).sort((a,b)=>a.s-b.s)[0];if(ev){const m=Math.round((ev.s-now)/6e4);out.push(m<=90?`${ev.t} בעוד ${m} דק'`:`הבא ביומן: ${ev.t} ב-${hm(new Date(ev.s))}`)}}catch(e){}
 try{const r=(MEM.rem||[]).filter(r=>!r.done&&r.at>now).sort((a,b)=>a.at-b.at)[0];if(r)out.push(`תזכורת ב-${hm(new Date(r.at))}: ${r.t}`)}catch(e){}
 const w=window.__wx;if(w)out.push(`${w.T}° עכשיו, עד ${w.mx}°${w.pp>=40?' · סיכוי לגשם '+w.pp+'%':''}`);
 if(!out.length)out.push('כותבים או מדברים איתו כאן');return out}
function stripTick(){const el=$('bvStripT');if(!el)return;const it=stripItems();stI=(stI+1)%it.length;el.style.opacity=0;setTimeout(()=>{el.textContent=it[stI];el.style.opacity=1},300)}
function buildHome(){const L=$('live');if(!L||$('bvMic'))return;
 const mic=document.createElement('button');mic.type='button';mic.id='bvMic';mic.className='bv-mic';mic.innerHTML=MIC;mic.setAttribute('aria-label','לדבר עם הבאדי');let mdT=0;mic.addEventListener('pointerdown',e=>{e.preventDefault();mdT=Date.now();listen()});mic.addEventListener('pointerup',()=>{if(turn&&Date.now()-mdT>700)stopListen()});mic.oncontextmenu=e=>e.preventDefault();L.appendChild(mic);
 const stage=L.closest('section');const sec=document.createElement('section');sec.className='blk';sec.setAttribute('aria-label','לדבר איתו');
 sec.innerHTML=`<div class="card bv-card" id="bvCard"><button type="button" class="bv-strip" id="bvStrip" aria-label="מה קורה עכשיו. לחיצה פותחת את השיחה"><span id="bvStripT"></span><span class="bv-chev" aria-hidden="true">⌃</span></button><div class="bv-log" id="bvLog" aria-live="polite"></div><div class="bv-live" id="bvLive"></div>
 <form class="bv-row" id="bvForm"><input id="bvIn" enterkeyhint="send" autocomplete="off" placeholder="לכתוב לו משהו..." aria-label="לכתוב לבאדי"><button type="submit" class="bv-ic" aria-label="שליחה" title="שליחה"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 3 10 14"/><path d="M21 3 14.5 21l-4.5-7-7-4.5Z"/></svg></button><label class="bv-ic bv-cam" aria-label="לשלוח לו תמונה" title="תמונה"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg><input type="file" accept="image/*" id="bvPic" hidden></label><button type="button" class="bv-rec bv-ic" id="bvRec" aria-label="הודעה קולית לחבר" title="הודעה קולית"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/><circle cx="19.5" cy="4.5" r="2.2" fill="currentColor" stroke="none"/></svg></button></form><div id="bvTo" hidden></div></div>`;
 stage.after(sec);
 /* UX 2: mic lives in the typing row, next to send */ {const f=$('bvForm'),sb=f&&f.querySelector('button[type=submit]');if(f&&sb){mic.classList.add('bv-ic','bv-mic-in');f.insertBefore(mic,sb.nextSibling)}}
 /* UX 1: the chat stays folded; the strip opens it */ $('bvStrip').onclick=()=>{const c=$('bvCard');c.classList.toggle('open');if(c.classList.contains('open')){const l=$('bvLog');l.scrollTop=l.scrollHeight}};stripTick();setInterval(stripTick,5000);
 $('bvPic').onchange=e=>{const f=e.target.files[0];e.target.value='';photoAsk(f)};
 /* Gal 2026-12-20: no typing/reading animation while the owner types; the buddy only animates when it is about to answer */$('bvForm').onsubmit=e=>{e.preventDefault();ac();const v=$('bvIn').value;$('bvIn').value='';handle(v)};
 const r=$('bvRec');let rdT=0,starting=false;r.addEventListener('pointerdown',async e=>{e.preventDefault();if(mr){recStop();return}if(starting)return;starting=true;rdT=Date.now();await recStart();starting=false;if(mr&&rdT<0)recStop()});r.addEventListener('pointerup',()=>{if(starting){if(Date.now()-rdT>700)rdT=-1;return}if(mr&&Date.now()-rdT>700)recStop()});r.oncontextmenu=e=>e.preventDefault();
 if($('bvFlip'))$('bvFlip').onclick=()=>{if(flipped)return;setFlip(true,false);setTimeout(()=>setFlip(false,false),2600)};
 let lifted=false,liftT=0;if($('bvLift'))$('bvLift').onclick=()=>{lifted=!lifted;sim(lifted?'lift':'drop');$('bvLift').textContent=lifted?'להניח':'להרים';clearTimeout(liftT);if(lifted)liftT=setTimeout(()=>{if(lifted){lifted=false;$('bvLift').textContent='להרים'}},8000)};
 $('bvLog').addEventListener('click',e=>{const b=e.target.closest('[data-bva]');if(b)handle(b.dataset.bva)});
 bubble('s',`לוחצים על המיקרופון ומדברים, או כותבים. ${V.wake?`אפשר גם לקרוא לו בשם: "${bname()}".`:''}`)}
function buildSettings(){const root=$('meRoot');if(!root||$('s-voice'))return;const ul=root.querySelector('ul.glist');const helpLi=ul&&ul.querySelector('[data-page="s-help"]');
 const li=document.createElement('li');li.innerHTML='<button data-page="s-voice"><span class="gi">🎙️</span><span><b>קול, דיבור וזיכרון</b><small>איך הוא נשמע, מילת קריאה, מה הוא זוכר</small></span><span class="chev">‹</span></button>';
 if(helpLi)helpLi.closest('li').after(li);else if(ul)ul.appendChild(li);
 const anyPage=document.querySelector('section.page');const sec=document.createElement('section');sec.className='page';sec.id='s-voice';sec.dataset.title='קול, דיבור וזיכרון';sec.hidden=true;
 sec.innerHTML=`<div class="card">
 <div class="it col"><div class="lb">איך הוא מדבר<small>מלמול של יצור מרגיש הכי חי. בקול אמיתי בוחרים בין קולות AI, דמויות וקולות הטלפון.</small></div><div class="seg" data-vk="style"><button data-v="creature">מלמול של יצור</button><button data-v="voice">קול אמיתי</button><button data-v="text">רק כתוביות</button></div></div>
 <div class="it col" id="bvVoiceRow"><div class="lb">הקול</div><select id="bvVoice" style="margin-top:8px;width:100%;min-height:46px;border-radius:14px;background:var(--bg);color:var(--ink);border:1px solid var(--line);font:inherit;padding:0 10px"></select></div>
 <div class="it col"><div class="lb">גובה הקול</div><input class="bv-sl" type="range" min="0.6" max="2" step="0.05" data-vr="pitch" aria-label="גובה הקול"></div>
 <div class="it col"><div class="lb">מהירות</div><input class="bv-sl" type="range" min="0.7" max="1.5" step="0.05" data-vr="rate" aria-label="מהירות"></div>
 <div class="it col"><div class="lb">סגנון דיבור</div><div class="seg" data-vk="tone"><button data-v="playful">שובב</button><button data-v="calm">רגוע ומתוק</button><button data-v="drama">דרמטי</button></div></div>
 <div class="it"><button type="button" id="bvTest" style="flex:1">לשמוע דוגמה</button></div>
 </div>
 <h2>שמיעה ותנועה</h2><div class="card">
 <div class="it"><label for="bvWake">לקרוא לו בשם<small>אומרים את השם שלו והוא מקשיב. בטלפון זה עובד רק כשהאפליקציה פתוחה, ובמכשיר זה רץ על השבב עצמו.</small></label><input class="tg" type="checkbox" id="bvWake"></div>
 <div class="it"><label for="bvConvo">שיחה רציפה<small>אחרי שהוא עונה הוא ממשיך להקשיב, בלי ללחוץ שוב. אומרים "תודה" או "זהו" כדי לסיים.</small></label><input class="tg" type="checkbox" id="bvConvo"></div>
 <div class="it"><label for="bvBc">"ממ" קטן כשמדברים אליו<small>הוא מהנהן ומשמיע הקשבה חרישית בזמן שמדברים. כבוי = רק הנהון.</small></label><input class="tg" type="checkbox" id="bvBc"></div>
 <div class="it"><label for="bvFlipT">נבהל כשהופכים אותו<small>במכשיר זה עובד עם חיישן התנועה. בטלפון הופכים את הטלפון או לוחצים "הפוך".</small></label><input class="tg" type="checkbox" id="bvFlipT"></div>
 </div>
 <h2>מוח (לא חובה)</h2><div class="card">
 <div class="it col"><div class="lb">מפתח Gemini חינמי<small>בלי מפתח הוא מבין תזכורות, משימות, זיכרון, מזג אוויר, יומן ושעה. עם מפתח הוא משוחח על הכל. יוצרים מפתח בחינם ב-<a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener" style="color:var(--priT)">Google AI Studio</a>. המפתח נשמר רק בטלפון הזה.</small></div>
 <input id="bvKey" type="password" autocomplete="off" placeholder="AIza..." style="margin-top:8px;width:100%;min-height:46px;border-radius:14px;background:var(--bg);color:var(--ink);border:1px solid var(--line);font:inherit;padding:0 12px" aria-label="מפתח Gemini"><div style="display:flex;gap:8px;align-items:center;margin-top:8px"><button type="button" id="bvKeyTest" style="flex:none">בדיקת המפתח</button><small id="bvKeyRes" style="color:var(--dim)"></small></div></div>
 </div>
 <h2>חיבורים</h2><div class="card">
 <div class="it col"><div class="lb">גוגל: משימות ופגישות<small>המשימות שאומרים לו מסתנכרנות עם Google Tasks, ו"תקבע לי פגישה..." נכנס ליומן. מגדירים פעם אחת, לפי ההוראות בצ'אט עם Claude. מדביקים כאן את כתובת ה-Web app.</small></div>
  <input id="bvGUrl" data-xc="gUrl" type="url" placeholder="https://script.google.com/macros/s/.../exec" class="bv-inp" aria-label="כתובת הגשר לגוגל"><button type="button" id="bvGTest" style="margin-top:8px;width:100%">בדיקת חיבור לגוגל</button><div id="bvGRes" class="bv-lbl" style="margin-top:6px;direction:ltr;text-align:start;word-break:break-all"></div></div>
 <div class="it col" id="bvCalW"><div class="lb">יומנים שפיקורו מראה<small>מסמנים אילו יומנים של גוגל יופיעו בבאדי. כל פגישה מופיעה בצבע של היומן שלה, כמו ב-Google Calendar.</small></div><div id="bvCalL" style="margin-top:8px;display:flex;flex-direction:column;gap:6px"></div><button type="button" id="bvCalR" style="margin-top:8px;width:100%">רענון רשימת היומנים</button><div id="bvCalRes" class="bv-lbl" style="margin-top:6px"></div></div>
 <div class="it col"><div class="lb">ספוטיפיי<small>הוא מתנועע לקצב ומראה מה מתנגן. "השיר הבא" ו"תעצור" עובדים רק עם פרימיום.</small></div>
  <input data-xc="spId" type="text" placeholder="Client ID" class="bv-inp" aria-label="Client ID של ספוטיפיי"><button type="button" id="bvSp" style="margin-top:8px;width:100%"></button><div id="bvSpRes" style="margin-top:6px;font-size:14px;font-weight:600"></div><div id="bvSpCodeW" style="margin-top:8px"><input id="bvSpCode" type="text" placeholder="קוד חיבור (אם התקבל בדפדפן)" class="bv-inp" aria-label="קוד חיבור לספוטיפיי"></div></div>
 <div class="it col"><div class="lb">הבית דרך אלקסה<small>פיקורו מפעיל רוטינות של אלקסה (מזגן, טלוויזיה, אורות). לכל משפט: מה אומרים לפיקורו, ומימין מדביקים את הקישור של הטריגר מ-Virtual Smart Home (או device id של Voice Monkey עם הטוקן בשדה שמתחת).</small></div>
  <input data-xc="vmToken" type="text" placeholder="Voice Monkey API token (לא חובה)" class="bv-inp" aria-label="טוקן של Voice Monkey"><label style="display:flex;align-items:center;justify-content:space-between;margin-top:8px;font-size:15px">מצב שבת אוטומטי (שקט + רוטינה "שבת")<input type="checkbox" class="tg" id="bvShab"></label><div id="bvHomeL" style="margin-top:8px;display:grid;gap:6px"></div><button type="button" id="bvHomeAdd" style="margin-top:8px;width:100%">+ פקודה לבית</button></div>
 <div class="it col"><div class="lb">מוח גיבוי<small>אם Gemini חסום או נגמרה המכסה, הוא עונה דרך Groq או OpenRouter (חינם). לא חובה.</small></div>
  <input id="bvGroq" type="text" placeholder="מפתח Groq (gsk_...)" class="bv-inp" aria-label="מפתח Groq"><input id="bvOR" type="text" placeholder="מפתח OpenRouter (sk-or-...)" class="bv-inp" style="margin-top:6px" aria-label="מפתח OpenRouter"></div>
 <div class="it col"><div class="lb">טלגרם<small>כותבים לפיקורו בטלגרם: "תזכיר לי...", "קבע פגישה...", "תשלח לב לכולם". הוא עונה שם.</small></div>
  <button type="button" id="bvTg" style="margin-top:8px;width:100%">חיבור לטלגרם</button><div id="bvTgSt" style="margin-top:6px;font-size:14px;font-weight:600"></div><div id="bvTgRes" style="margin-top:4px;font-size:14px"></div></div>
 <div class="it col"><div class="lb">וואטסאפ<small>כותבים לפיקורו בוואטסאפ: "תזכיר לי...", "קבע פגישה...", "תשלח לב לכולם". הוא עונה שם.</small></div>
  <input data-xc="waNum" type="tel" placeholder="המספר של הבאדי בוואטסאפ (מ-Meta)" class="bv-inp" aria-label="מספר הוואטסאפ של הבאדי"><button type="button" id="bvWa" style="margin-top:8px;width:100%">חיבור לוואטסאפ</button><div id="bvWaSt" style="margin-top:6px;font-size:14px;font-weight:600"></div><div id="bvWaRes" style="margin-top:4px;font-size:14px"></div></div>
 <div class="it col"><div class="lb">בית חכם (Home Assistant)<small>"תדליק את המזגן" עובר ל-Home Assistant שלך.</small></div>
  <input data-xc="haUrl" type="url" placeholder="https://xxxx.ui.nabu.casa" class="bv-inp" aria-label="כתובת Home Assistant"><input data-xc="haTok" type="password" placeholder="Long-lived access token" class="bv-inp" aria-label="טוקן Home Assistant">
  <input data-xc="haArr" type="text" placeholder='כשאני אומר "הגעתי": למשל תדליק את האור בסלון' class="bv-inp" aria-label="פקודה כשמגיעים"><input data-xc="haLeave" type="text" placeholder='כשאני אומר "אני הולך": למשל תכבה את המזגן' class="bv-inp" aria-label="פקודה כשהולכים"></div>
 <p class="note" style="margin:8px 0 12px">זמני שבת: שואלים "מתי נכנסת שבת", וביום שישי הוא אומר את זה לבד. לפי העיר שבהגדרות.</p></div>
 <h2>מסמכים שהוא מכיר</h2><div class="card bv-mem"><p class="note" style="margin:6px 0">מעלים PDF, טקסט או תמונה (חוזה, תלוש, מדריך), ושואלים "מה כתוב בחוזה על..." . נשמר רק בטלפון. צריך מפתח Gemini.</p><ul id="bvDocs"></ul><div class="it"><label class="btnlink" style="flex:1;text-align:center;cursor:pointer">להוסיף מסמך<input type="file" id="bvDocIn" accept="application/pdf,text/plain,image/*" hidden></label></div></div>
 <h2>מה הוא זוכר</h2><div class="card bv-mem" id="bvMem"></div><p class="note" style="opacity:.6;margin:10px 0">גרסת קול: ${BV_VER}</p>`;
 (anyPage?anyPage.parentNode:document.body).appendChild(sec);
 sec.addEventListener('click',e=>{const b=e.target.closest('.seg[data-vk] button');if(b){V[b.parentNode.dataset.vk]=b.dataset.v;saveV();syncSet();return}
  const d=e.target.closest('[data-bvdel]');if(d&&d.dataset.bvdel.startsWith('L:')){const[,nm,i]=d.dataset.bvdel.split(':');const a=(MEM.lists||{})[nm];if(a){a.splice(+i,1);if(!a.length)delete MEM.lists[nm]}saveM();renderMem();return}if(d){const[k,i]=d.dataset.bvdel.split(':');if(k==='all'){if(confirmAll())MEM={facts:[],tasks:[],rem:[],log:[],notes:[],seenV:MEM.seenV,aiHint:0}}else MEM[k].splice(+i,1);saveM();renderMem()}
  const dn=e.target.closest('[data-bvdone]');if(dn){const t=MEM.tasks[+dn.dataset.bvdone];if(t){t.done=Date.now();taskDoneRemote(t);saveM();renderMem();sim('victory')}}});
 sec.querySelectorAll('[data-vr]').forEach(r=>{r.oninput=()=>{V[r.dataset.vr]=+r.value;saveV()}});
 $('bvVoice').onchange=e=>{V.voice=e.target.value;saveV();gtWarn=0;ac();speak(pick(['ככה אני נשמע עכשיו!','היי! מה דעתך על הקול הזה?','קול חדש, אותו ג׳לי.']))};
 $('bvTest').onclick=()=>{ac();const n=oname();speak(pick([`היי${n?' '+n:''}! ככה אני נשמע.`,`שלום! אני ${bname()}.`]))};
 $('bvWake').onchange=e=>{V.wake=e.target.checked;saveV();if(V.wake)startWake();else stopWake()};
 $('bvConvo').onchange=e=>{V.convo=e.target.checked;saveV()};$('bvBc').onchange=e=>{V.bc=e.target.checked;saveV()};
 $('bvDocIn').onchange=e=>{const f=e.target.files&&e.target.files[0];addDoc(f).catch(()=>bubble('s','לא הצלחתי לשמור את המסמך.')).finally(()=>{e.target.value=''})};
 $('bvDocs').onclick=async e=>{const b=e.target.closest('[data-bvdoc]');if(!b)return;const d=DOCS[+b.dataset.bvdoc];if(!d)return;DOCS.splice(+b.dataset.bvdoc,1);saveD();renderDocs();ddel(d.id).catch(()=>{})};renderDocs();
 $('bvFlipT').onchange=e=>{V.flip=e.target.checked;saveV();if(V.flip)askMotion()};
 $('bvKey').onchange=e=>{V.key=e.target.value.trim().replace(/\s+/g,'');saveV();GM=null};$('bvKeyTest').onclick=async()=>{const k=$('bvKey').value.trim().replace(/\s+/g,'');if(k!==V.key){V.key=k;saveV()}$('bvKeyRes').textContent='בודק...';$('bvKeyRes').textContent=await gemTest()};
 sec.querySelectorAll('[data-xc]').forEach(i=>{i.value=XC[i.dataset.xc]||'';i.oninput=()=>{XC[i.dataset.xc]=i.value.trim();saveX()};i.onchange=()=>{XC[i.dataset.xc]=i.value.trim();if(i.dataset.xc==='gUrl'){const f=fixG(XC.gUrl);if(!f.bad){XC.gUrl=f.u;i.value=f.u}}saveX();if(i.dataset.xc.startsWith('g'))syncTasks();spBtn()}});
 $('bvGTest').onclick=async()=>{const o=$('bvGRes');o.textContent='בודק...';{const iv=$('bvGUrl').value.trim();if(iv&&iv!==XC.gUrl){XC.gUrl=iv;saveX()}}const f=fixG(XC.gUrl);if(!XC.gUrl){o.textContent='אין כתובת.';return}if(f.bad){o.textContent='זו לא כתובת של סקריפט: '+String(XC.gUrl).slice(0,60);return}XC.gUrl=f.u;saveX();$('bvGUrl').value=f.u;const u=f.u;
  try{const g=await fetch(u);o.textContent='GET '+g.status+': '+(await g.text()).slice(0,120)}catch(e){o.textContent='GET נכשל: '+e.message;return}
  try{const j=await gcall('tasks');o.textContent+=' | משימות: '+(j.tasks||[]).length+' ✓'}catch(e){o.textContent+=' | POST: '+e.message}};
 $('bvCalR').onclick=()=>calList(1);calList();$('bvSp').onclick=()=>{if(SP.ref){if(SP.srv)spSrv('spdel').catch(()=>{});SP={tok:'',ref:'',exp:0,ver:''};saveSP();sim('music',{on:0});spBtn()}else spLogin()};spBtn();$('bvWa').onclick=waPair;waStatus();homeList();$('bvShab').checked=!!XC.shabAuto;$('bvShab').onchange=e=>{XC.shabAuto=e.target.checked;saveX()};$('bvHomeAdd').onclick=()=>{(XC.homeR=XC.homeR||[]).push({say:'',dev:''});saveX();homeList()};$('bvGroq').value=V.groqKey||'';$('bvOR').value=V.orKey||'';$('bvGroq').onchange=e=>{V.groqKey=e.target.value.trim();saveV()};$('bvOR').onchange=e=>{V.orKey=e.target.value.trim();saveV()};$('bvTg').onclick=tgPair;tgStatus();$('bvSpCode').onchange=e=>{spPaste(e.target.value);e.target.value=''};
 if('speechSynthesis'in window)speechSynthesis.onvoiceschanged=fillVoices;fillVoices();syncSet();renderMem()}
let spNow='';function spBtn(){const b=$('bvSp');if(b)b.textContent=SP.ref?'ניתוק מספוטיפיי':'חיבור לספוטיפיי';const r=$('bvSpRes');if(r){r.style.color=SP.ref?'#1ed760':'';r.textContent=SP.ref?('● מחובר'+(spNow?' · מתנגן: '+spNow:' · כרגע לא מתנגן כלום')):'○ לא מחובר'}const pc=$('bvSpCodeW');if(pc)pc.style.display=SP.ref?'none':''}
let armed=0;function confirmAll(){if(Date.now()-armed<4000)return true;armed=Date.now();const b=document.querySelector('[data-bvdel="all:0"]');if(b)b.textContent='ללחוץ שוב כדי למחוק';return false}
function fillVoices(){const s=$('bvVoice');if(!s)return;const vs=heVoices();s.innerHTML=`<optgroup label="קולות טבעיים (חינם, בלי הגדרות)">${Object.entries(WVOX).map(([k,c])=>`<option value="w:${k}">${c[0]}</option>`).join('')}</optgroup><optgroup label="קולות AI של Gemini (צריך מפתח)">${GVOX.map(([n,d])=>`<option value="g:${n}">${n}: ${d}</option>`).join('')}</optgroup><optgroup label="דמויות (קול הטלפון)">${Object.entries(CVOX).map(([k,c])=>`<option value="c:${k}">${c[0]}</option>`).join('')}</optgroup><optgroup label="קולות הטלפון">${vs.length?vs.map(v=>`<option value="${esc(v.voiceURI)}">${esc(v.name)}</option>`).join(''):'<option value="">קול עברי של הטלפון</option>'}</optgroup>`;s.value=V.voice||'w:he'}
function syncSet(){const sec=$('s-voice');if(!sec)return;sec.querySelectorAll('.seg[data-vk]').forEach(sg=>sg.querySelectorAll('button').forEach(b=>b.classList.toggle('on',V[sg.dataset.vk]===b.dataset.v)));
 sec.querySelectorAll('[data-vr]').forEach(r=>r.value=V[r.dataset.vr]);$('bvWake').checked=!!V.wake;$('bvFlipT').checked=!!V.flip;$('bvConvo').checked=V.convo!==false;$('bvBc').checked=V.bc!==false;$('bvKey').value=V.key||'';$('bvVoiceRow').hidden=V.style!=='voice';if(!SR)$('bvWake').disabled=true}
function renderMem(){const b=$('bvMem');if(!b)return;const li=(k,i,t,extra='')=>`<li><span>${esc(t)}</span><span style="display:flex;gap:6px">${extra}<button type="button" data-bvdel="${k}:${i}" aria-label="מחיקה">מחיקה</button></span></li>`;
 const F=MEM.facts.map((f,i)=>li('facts',i,you(f.t))).reverse(),T=MEM.tasks.map((t,i)=>t.done?'':li('tasks',i,t.t,`<button type="button" data-bvdone="${i}">בוצע</button>`)).filter(Boolean),R=MEM.rem.map((r,i)=>r.done?'':li('rem',i,`${hm(new Date(r.at))}: ${r.t}`)).filter(Boolean);
 b.innerHTML=`<h3>דברים שסיפרת לו</h3><ul>${F.join('')||'<li><span>עוד כלום. אומרים לו "תזכור ש..."</span></li>'}</ul><h3>משימות פתוחות</h3><ul>${T.join('')||'<li><span>אין. אומרים לו "תזכיר לי ל..."</span></li>'}</ul><h3>תזכורות</h3><ul>${R.join('')||'<li><span>אין. אומרים לו "תזכיר לי ב-14:00 ל..."</span></li>'}</ul><h3>פתקים</h3><ul>${(MEM.notes||[]).map((x,i)=>li('notes',i,x.t)).reverse().join('')||'<li><span>אין. אומרים לו "תרשום פתק: ..."</span></li>'}</ul>${(MEM.notes||[]).length?`<div class="it"><a class="btnlink" style="flex:1;text-align:center" href="mailto:?subject=${encodeURIComponent('פתקים מהבאדי')}&body=${encodeURIComponent(MEM.notes.map(x=>'- '+x.t).join('\n'))}">לשלוח את הפתקים אליי במייל</a></div>`:''}${memExtra(li)}<div class="it"><button type="button" data-bvdel="all:0" style="flex:1">למחוק את כל הזיכרון</button></div>`}
function memExtra(li){const DN=Object.keys(DAYW);const S=(MEM.skills||[]).map((x,i)=>li('skills',i,`"${x.k}" → ${x.say||x.run}`)),O=(MEM.rout||[]).map((r,i)=>li('rout',i,`${r.days?'כל יום '+DN.find(k=>DAYW[k]===r.days[0]):'כל יום'} ${pad(r.h)}:${pad(r.m)}: ${r.body}`)),
 Ls=Object.entries(MEM.lists||{}).map(([k,v])=>`<h3>רשימת ${esc(k)}</h3><ul>${v.map((x,i)=>li('L:'+k,i,x)).join('')}</ul>`).join(''),H=[...(MEM.habits||[]),habStats()].filter(Boolean);
 return`<h3>קסמים שלימדת אותו</h3><ul>${S.join('')||'<li><span>אין. אומרים לו "כשאני אומר X תגיד Y"</span></li>'}</ul><h3>שגרות קבועות</h3><ul>${O.join('')||'<li><span>אין. אומרים לו "כל בוקר ב-9 תגיד לי מזג אוויר"</span></li>'}</ul>${Ls||'<h3>רשימות</h3><ul><li><span>אין. אומרים לו "תוסיף חלב לרשימת קניות"</span></li></ul>'}<h3>מה הוא למד עליך בשקט</h3><ul>${H.map(x=>`<li><span>${esc(x)}</span></li>`).join('')||'<li><span>עוד לומד.</span></li>'}</ul><h3>ימי הולדת מהיומן (בלון)</h3><ul>${((typeof BDS!=='undefined'&&BDS&&BDS.list)||[]).slice(0,40).map(b=>`<li><span><b>${esc(b.n)}</b>${b.heb?' (עברי)':''} · ${esc(bdWhen(b.s))}</span></li>`).join('')||'<li><span>עוד לא נטענו. צריך חיבור לגוגל. אירוע ביומן עם בלון ושם, למשל "🎈דנה", נכנס לבד.</span></li>'}</ul><h3>אנשים</h3><ul>${Object.entries(MEM.people||{}).map(([k,v])=>`<li><span><b>${esc(k)}</b>${v.bd?' · יום הולדת '+esc(v.bd):''}: ${esc(v.facts.slice(-4).join('; '))}</span></li>`).join('')||'<li><span>אין עדיין. אומרים לו "אמא אוהבת סחלבים"</span></li>'}</ul><h3>יומן שבועי</h3><ul>${Object.entries(MEM.journal||{}).slice(-4).reverse().map(([k,v])=>`<li><span>${esc(new Date(v.at).toLocaleDateString('he-IL'))}: ${esc(v.t)}</span></li>`).join('')||'<li><span>הסיכום הראשון יגיע ביום חמישי.</span></li>'}</ul>`}
const CSSOK=(()=>{const s=document.createElement('style');s.textContent=CSS;document.head.appendChild(s);return 1})();
async function selfUpdate(){if(BV_VER==='dev')return;try{const t=await (await fetch('./?u='+Date.now(),{cache:'no-store'})).text();const v=(t.match(/voice\.js\?v=(\w+)/)||[])[1];if(v&&v!==BV_VER){const k='bvUpd_'+v;/* once per 3 min, not once per session: right after a publish the CDN can hand back the old page */if(Date.now()-(+sessionStorage.getItem(k)||0)<18e4)return;sessionStorage.setItem(k,String(Date.now()));try{const ks=await caches.keys();await Promise.all(ks.map(x=>caches.delete(x)))}catch(e){}try{const rg=await navigator.serviceWorker?.getRegistration();await rg?.update()}catch(e){}location.reload()}}catch(e){}}
let lastUpd=0;/* Gal 2026-12-21: the server phone screen is never hidden, so it never picked up new versions; check every 10 min while nobody touches it */let bvTouchAt=Date.now();addEventListener('pointerdown',()=>{bvTouchAt=Date.now()},{capture:true,passive:true});setInterval(()=>{if(!document.hidden&&Date.now()-bvTouchAt>120000){lastUpd=Date.now();selfUpdate()}},6e5);document.addEventListener('visibilitychange',()=>{if(!document.hidden&&Date.now()-lastUpd>60000){lastUpd=Date.now();selfUpdate()}});

/* ---------- L4 (Gal picked all, 2026-12-09): a brain with tools, morning briefing, promises, people, weekly journal,
   photos, smart do-not-disturb, backup AI providers. ---------- */
const nowTxt=()=>{const d=new Date();return `${DOW[d.getDay()]} ${d.getDate()}/${d.getMonth()+1}/${d.getFullYear()} ${hm(d)}`};
const TOOLS=[
 {name:'set_reminder',description:'Remind the owner later. when_hebrew is how a person would say the time in Hebrew, e.g. "ב-15:30", "מחר ב-9:00", "בעוד 20 דקות".',parameters:{type:'object',properties:{text:{type:'string'},when_hebrew:{type:'string'}},required:['text','when_hebrew']}},
 {name:'add_task',description:'Add a to-do task (synced to Google Tasks).',parameters:{type:'object',properties:{text:{type:'string'}},required:['text']}},
 {name:'add_calendar_event',description:'Add an event to Google Calendar. start_iso in local time, e.g. 2026-12-10T12:00.',parameters:{type:'object',properties:{title:{type:'string'},start_iso:{type:'string'},minutes:{type:'number'}},required:['title','start_iso']}},
 {name:'get_calendar',description:'Read calendar events between two local ISO times, optionally only titles containing query. Use for questions about meetings, free time, past vacations, counts.',parameters:{type:'object',properties:{from_iso:{type:'string'},to_iso:{type:'string'},query:{type:'string'}},required:['from_iso','to_iso']}},
 {name:'delete_calendar_event',description:'Delete one event from Google Calendar. Call get_calendar first to get its start_iso and exact title.',parameters:{type:'object',properties:{title:{type:'string'},start_iso:{type:'string'}},required:['title','start_iso']}},
 {name:'move_calendar_event',description:'Move (reschedule) one Google Calendar event to a new start time. Call get_calendar first to get its current start_iso and exact title. Keeps its length unless minutes is given.',parameters:{type:'object',properties:{title:{type:'string'},start_iso:{type:'string'},new_start_iso:{type:'string'},minutes:{type:'number'}},required:['title','start_iso','new_start_iso']}},
 {name:'get_birthdays',description:'Birthdays from the owner\'s Google Calendar for the next year (events with a balloon). heb=1 means a Hebrew-calendar birthday. Use for any question about birthdays.',parameters:{type:'object',properties:{}}},
 {name:'change_calendar_event_length',description:'Change how long one Google Calendar event is (shorten or lengthen), keeping its start. minutes = the new total length. Call get_calendar first to get its start_iso and exact title.',parameters:{type:'object',properties:{title:{type:'string'},start_iso:{type:'string'},minutes:{type:'number'}},required:['title','start_iso','minutes']}},
 {name:'get_emails',description:'Short summary of unread or matching emails (Gmail search syntax optional).',parameters:{type:'object',properties:{gmail_query:{type:'string'}}}},
 {name:'get_packages',description:'Open packages and deliveries found in the owner\'s mail: state, pickup place and number. Use for any question about packages or deliveries.',parameters:{type:'object',properties:{}}},
 {name:'get_weather',description:'Current weather and today\'s forecast for the owner\'s city.',parameters:{type:'object',properties:{}}},
 {name:'spotify',description:'Control or read Spotify.',parameters:{type:'object',properties:{action:{type:'string',enum:['now','play','pause','next','previous']}},required:['action']}},
 {name:'radio',description:'Live Israeli radio on the buddy. action play (station optional: גלגלצ, גלי צה"ל, כאן 88, כאן גימל, אקו 99, רדיוס 100, רדיו תל אביב, נוסטלגי, שנות ה-90, קול המוזיקה, כאן ב, 103FM), stop, next, now.',parameters:{type:'object',properties:{action:{type:'string',enum:['play','stop','next','now']},station:{type:'string'}},required:['action']}},
 {name:'send_to_friend',description:'Send something to a friend in the group. friend = a name, or "כולם". kind: text, heart, hug, five, food (lunch invite, time HH:MM).',parameters:{type:'object',properties:{friend:{type:'string'},kind:{type:'string',enum:['text','heart','hug','five','food']},text:{type:'string'},time:{type:'string'}},required:['friend','kind']}},
 {name:'list_add',description:'Add items to a named list (e.g. קניות).',parameters:{type:'object',properties:{list:{type:'string'},items:{type:'array',items:{type:'string'}}},required:['list','items']}},
 {name:'list_get',description:'Read a named list.',parameters:{type:'object',properties:{list:{type:'string'}},required:['list']}},
 {name:'remember',description:'Save a lasting fact about the owner. If it is about another person, give person.',parameters:{type:'object',properties:{fact:{type:'string'},person:{type:'string'},birthday_ddmm:{type:'string'}},required:['fact']}},
 {name:'timer',description:'Start a countdown timer.',parameters:{type:'object',properties:{minutes:{type:'number'},label:{type:'string'}},required:['minutes']}},
 {name:'smart_home',description:'Control the home in plain Hebrew: lights, air conditioner, TV, scenes ("תדליק מזגן בסלון על 23").',parameters:{type:'object',properties:{command:{type:'string'}},required:['command']}},
 {name:'buddy_action',description:'Make the buddy itself do something on its screen.',parameters:{type:'object',properties:{act:{type:'string',enum:['dance','hearts','hug','tickle','sleep','wake','focus','blob']}},required:['act']}},
 {name:'web_search',description:'Look up fresh information on the web (news, scores, prices, opening hours).',parameters:{type:'object',properties:{query:{type:'string'}},required:['query']}}];
const isoL=t=>{const d=new Date(t),p=n=>String(n).padStart(2,'0');return`${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`};
const toMs=s=>{const t=+new Date(s);return isNaN(t)?0:t};
async function runTool(n,a){a=a||{};try{switch(n){
 case'set_reminder':{const r=local(`תזכיר לי ${a.when_hebrew} ${a.text}`);return r&&r.say?{ok:1,said:r.say}:{ok:0,error:'could not parse time'}}
 case'add_task':addTask(noEmo(a.text));return{ok:1}
 case'add_calendar_event':{if(!XC.gUrl)return{ok:0,error:'google not connected'};const s=toMs(a.start_iso);if(!s)return{ok:0,error:'bad time'};await gcall('addEvent',{title:a.title,start:s,end:s+(+a.minutes||60)*6e4});try{localStorage.setItem(LEK,JSON.stringify({s,t:a.title}))}catch(_){}CAL.at=0;return{ok:1}}
 case'get_calendar':{if(!XC.gUrl)return{ok:0,error:'google not connected'};const j=await gcall('range',{from:toMs(a.from_iso),to:toMs(a.to_iso),q:a.query||''});return{total:j.total,events:(j.events||[]).slice(-25).map(e=>({title:e.t,start:new Date(e.s).toLocaleString('he-IL'),start_iso:isoL(e.s),allDay:!!e.all}))}}
 case'delete_calendar_event':{if(!XC.gUrl)return{ok:0,error:'google not connected'};const st=toMs(a.start_iso);if(!st)return{ok:0,error:'bad time'};try{await gcall('delEvent',{s:st,t:a.title||''})}catch(e){return{ok:0,error:calErr(e)}}CAL.at=0;return{ok:1}}
 case'move_calendar_event':{if(!XC.gUrl)return{ok:0,error:'google not connected'};const st=toMs(a.start_iso),ns=toMs(a.new_start_iso)||(a.minutes?st:0);if(!st||!ns)return{ok:0,error:'bad time'};try{await gcall('moveEvent',{s:st,t:a.title||'',newStart:ns,newEnd:a.minutes?ns+a.minutes*6e4:0})}catch(e){return{ok:0,error:calErr(e)}}CAL.at=0;return{ok:1}}
 case'get_birthdays':{const L=await bdSync();return{birthdays:L.slice(0,60).map(b=>({name:b.n,heb:!!b.heb,date:isoL(b.s).slice(0,10),when:bdWhen(b.s)}))}}
 case'get_packages':{if(!XC.gUrl||!window.BuddyPacks)return{ok:0,error:'google not connected'};return{summary_he:window.BuddyPacks.say(await window.BuddyPacks.sync(6e5))}}
 case'change_calendar_event_length':{if(!XC.gUrl)return{ok:0,error:'google not connected'};const st=toMs(a.start_iso),mn=+a.minutes;if(!st||!(mn>0))return{ok:0,error:'bad time'};try{await gcall('moveEvent',{s:st,t:a.title||'',newStart:st,newEnd:st+mn*6e4})}catch(e){return{ok:0,error:calErr(e)}}CAL.at=0;return{ok:1}}
 case'get_emails':{if(!XC.gUrl)return{ok:0,error:'google not connected'};const j=await gcall('mail',{q:a.gmail_query||''});return{mail:(j.mail||[]).map(m=>({from:m.from,subject:m.sub,snippet:m.snip,important:!!m.imp}))}}
 case'get_weather':return{text:await weather()}
 case'spotify':{const j=a.action==='now'?await sp('/currently-playing'):await sp({play:'/play',pause:'/pause',next:'/next',previous:'/previous'}[a.action],a.action==='play'||a.action==='pause'?'PUT':'POST');if(a.action==='now')return j&&j.item?{playing:!!j.is_playing,song:j.item.name,artist:(j.item.artists||[]).map(x=>x.name).join(', ')}:{playing:false};setTimeout(spPoll,1500);return{ok:1}}
 case'radio':{const R=window.BuddyRadio;if(!R)return{ok:0,error:'no radio'};if(a.action==='stop'){R.stop();return{ok:1}}if(a.action==='next'){const s=R.next(1);return{ok:1,station:s.n}}if(a.action==='now')return{playing:R.playing(),station:R.now()};const s=a.station&&R.stations.find(x=>x.n===a.station||x.al.some(y=>a.station.includes(y)));const p=R.play(s&&s.id);return{ok:1,station:p.n}}
 case'send_to_friend':{const A=APP();if(!A)return{ok:0,error:'no app'};const ppl=A.people();let to;if(/כולם|כל ה/.test(a.friend||''))to=['all'];else{const p=ppl.find(p=>p.n&&(a.friend||'').includes(p.n))||ppl.find(p=>p.n&&p.n.includes(a.friend||'@@'));if(!p)return{ok:0,error:'no such friend',friends:ppl.map(p=>p.n)};to=[p.id]}
  const k=a.kind||'text';await A.send(to,k==='five'?'five':k,k==='text'?{text:noEmo(a.text||'')}:k==='food'?{time:a.time||'12:30'}:{});return{ok:1}}
 case'list_add':{const L=(MEM.lists=MEM.lists||{}),k=String(a.list||'קניות').replace(/^ה/,'').trim();L[k]=[...(L[k]||[]),...(a.items||[]).map(noEmo)];saveM();renderMem();return{ok:1,list:L[k]}}
 case'list_get':{const k=String(a.list||'').replace(/^ה/,'').trim();return{items:(MEM.lists||{})[k]||[]}}
 case'remember':{if(a.person){const P=(MEM.people=MEM.people||{}),k=a.person.trim();(P[k]=P[k]||{facts:[]}).facts.push(noEmo(a.fact));if(a.birthday_ddmm)P[k].bd=a.birthday_ddmm;saveM()}else addFact(noEmo(a.fact));return{ok:1}}
 case'timer':{const r=local(`טיימר ל-${Math.max(1,Math.round(+a.minutes||1))} דקות`);return{ok:1,said:r&&r.say}}
 case'smart_home':{const r=await homeCmd(a.command);return r}
 case'buddy_action':doAct(a.act);return{ok:1}
 case'web_search':{const r=await ai(a.query);return{answer:r&&r.say}}
 }}catch(e){return{ok:0,error:String(e&&e.message||e).slice(0,120)}}return{ok:0,error:'unknown tool'}}
window.__buddyRunTool=runTool; /* the server brain asks this screen to do the screen things (pwa/brain.js) */
const peopleCtx=q=>{const P=MEM.people||{};const ks=Object.keys(P).filter(k=>q.includes(k));return ks.length?'\nמה שאתה יודע על אנשים שהוזכרו: '+ks.map(k=>`${k}: ${P[k].facts.slice(-6).join('; ')}${P[k].bd?' (יום הולדת '+P[k].bd+')':''}`).join(' | '):''};
async function aiTools(q,img){if(!V.key)return null;const sys=SYS(q)+`\nעכשיו: ${nowTxt()}. יש לך כלים. כשמבקשים ממך לעשות משהו, השתמש בכלים (אפשר כמה ברצף) ואל תמציא שעשית. אחרי הכלים ענה בקצרה בעברית מה עשית.`+peopleCtx(q)+'\nבסוף החזר JSON בלבד: {"say":"...","mood":"happy|love|mischief|surprised|sad|focus|sleepy|neutral"}';
 const C=[...MEM.log.slice(-4).flatMap(l=>[{role:'user',parts:[{text:l.q}]},{role:'model',parts:[{text:JSON.stringify({say:l.a})}]}]),{role:'user',parts:[...(img?[{inlineData:img}]:[]),{text:q}]}];
 for(let turn=0;turn<5;turn++){let j=null;for(const model of(await gmodels())){const r=await gpost(model,{systemInstruction:{parts:[{text:sys}]},contents:C,tools:[{functionDeclarations:TOOLS}],generationConfig:{temperature:.7,maxOutputTokens:500}},12000).catch(()=>null);
   if(!r)continue;if(!r.ok){try{const ej=await r.json();gemErr=r.status+' '+(ej.error&&ej.error.message||'').slice(0,100)}catch(_){gemErr=String(r.status)}if(r.status===404||r.status===429||r.status>=500)continue;return null}j=await r.json();break}
  if(!j)return null;const parts=j.candidates?.[0]?.content?.parts||[],calls=parts.filter(p=>p.functionCall);
  if(!calls.length){const txt=parts.map(p=>p.text||'').join('');let o;try{const m=txt.match(/\{[\s\S]*\}/);o=JSON.parse(m?m[0]:txt)}catch(e){o={say:txt.replace(/```(?:json)?/g,'').trim()}}return o.say?{say:noEmo(o.say),mood:o.mood}:null}
  C.push({role:'model',parts});sim('think');const res=[];for(const p of calls){const out=await runTool(p.functionCall.name,p.functionCall.args);res.push({functionResponse:{name:p.functionCall.name,response:{result:out}}})}C.push({role:'user',parts:res})}
 return null}
/* 19. backup brains when Gemini is blocked or out of quota (OpenAI-compatible, free tiers) */
async function aiBackup(q){const P=[V.groqKey&&['https://api.groq.com/openai/v1/chat/completions',V.groqKey,'llama-3.3-70b-versatile'],V.orKey&&['https://openrouter.ai/api/v1/chat/completions',V.orKey,'meta-llama/llama-3.3-70b-instruct:free']].filter(Boolean);
 for(const[u,k,m]of P){try{const r=await fetch(u,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+k},body:JSON.stringify({model:m,temperature:.9,max_tokens:250,response_format:{type:'json_object'},messages:[{role:'system',content:SYS(q)+peopleCtx(q)+'\nהחזר JSON בלבד: {"say":"...","mood":"..."}'},...MEM.log.slice(-4).flatMap(l=>[{role:'user',content:l.q},{role:'assistant',content:JSON.stringify({say:l.a})}]),{role:'user',content:q}]})});if(!r.ok)continue;const j=await r.json(),t=j.choices?.[0]?.message?.content||'';let o;try{o=JSON.parse(t.match(/\{[\s\S]*\}/)[0])}catch(e){o={say:t}}if(o.say)return{say:noEmo(o.say),mood:o.mood}}catch(e){}}return null}
/* 12. promises: "אני אשלח לדנה את הקובץ" -> asks tomorrow if it happened */
function promiseCheck(q){if(/\?|^(?:מתי|מה|איך|למה|האם)/.test(q))return null;const m=q.match(/^(?:אני\s+)?(?:צריך|צריכה\s+)?(א(?:שלח|תקשר|דבר|סיים|כין|בדוק|זמין|עדכן|חזיר|קנה|כתוב|גיש|ביא|סדר|שלם)\S*)\s+(.{3,80})/);if(!m)return null;const t=(m[1]+' '+m[2]).replace(/[.!]+$/,'');const d=new Date();d.setDate(d.getDate()+1);d.setHours(10,0,0,0);addTask(t,+d);return t}
/* 11. morning briefing, once a day on the first open after 06:00 */
async function briefing(force){const d=new Date(),day=d.toDateString();if(!force&&(MEM.brief===day||d.getHours()<6||d.getHours()>=12||document.hidden))return;MEM.brief=day;saveM();
 const parts=[];try{const w=await weather();if(w)parts.push(w)}catch(e){}try{const ev=await calEvents(true);if(ev){const left=ev.filter(e=>e.s>Date.now()&&new Date(e.s).toDateString()===day);parts.push(left.length?`${left.length===1?'פגישה אחת':left.length+' פגישות'} היום, הראשונה ${left[0].t} ב-${hm(new Date(left[0].s))}`:'היומן פנוי היום')}}catch(e){}
 try{const T=bdOn(0),W=bdOn(1);if(T.length){parts.push('היום '+bdJoin(T.map(bdName)));MEM.bdSaid=day;saveM();setTimeout(()=>sim('bdayFx'),1200)}if(W.length)parts.push('ומחר '+bdJoin(W.map(bdName)))}catch(e){}
 const open=(MEM.tasks||[]).filter(t=>!t.done);if(open.length)parts.push(`${open.length===1?'משימה פתוחה אחת':open.length+' משימות פתוחות'}${open[0]?': '+open[0].t:''}`);
 const n=oname();ac();speak(`${pick(['בוקר טוב','בוקר אור','קמנו!'])}${n?' '+n:''}. ${parts.map(p=>String(p).replace(/[.\s]+$/,'')).filter(Boolean).join('. ')}.`);sim('mood',{mood:'happy'})}
/* 14. weekly journal: Thursday afternoon, kept in memory */
async function journal(force){const d=new Date(),wk=d.getFullYear()+'-'+Math.ceil((d-new Date(d.getFullYear(),0,1))/6048e5);if(!force&&(d.getDay()!==4||d.getHours()<14||(MEM.journal||{})[wk]))return;
 const since=Date.now()-7*864e5,done=(MEM.tasks||[]).filter(t=>t.done&&t.done>since).map(t=>t.t),talks=MEM.log.filter(l=>l.at>since).length,notes=(MEM[NK]||[]).filter(x=>x.at>since).map(x=>x.t);
 let txt=`השבוע: ${done.length} משימות נסגרו${done.length?' ('+done.slice(0,4).join(', ')+')':''}, ${talks} שיחות איתי${notes.length?', פתקים: '+notes.slice(0,3).join(', '):''}.`;
 if(V.key){const o=await gem(`כתוב סיכום שבועי חם וקצר (3 משפטים, עברית, בלי אימוג'ים, פנייה ב${fem()?'נקבה':'זכר'}) מתוך: ${txt}. החזר {"t":"..."}`,null,300).catch(()=>null);if(o&&o.t)txt=o.t}
 (MEM.journal=MEM.journal||{})[wk]={t:noEmo(txt),at:Date.now()};saveM();renderMem();bubble('b','סיכום השבוע מוכן: '+noEmo(txt))}
/* 15. photos: a receipt, a recipe, a letter, an error screen -> summary + actions through the tools */
async function photoAsk(file){if(!file)return;if(!V.key){bubble('s','להבנת תמונות צריך מפתח Gemini בהגדרות.');return}bubble('me','[תמונה]');sim('think');
 const b64=await new Promise(ok=>{const im=new Image();im.onload=()=>{const k=Math.min(1,1280/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=im.width*k;c.height=im.height*k;c.getContext('2d').drawImage(im,0,0,c.width,c.height);ok(c.toDataURL('image/jpeg',.8).split(',')[1])};im.src=URL.createObjectURL(file)});
 const r=await aiTools('הנה תמונה. תגיד בקצרה מה יש בה, ואם יש בה משהו לעשות (תאריך, תשלום, משימה, אירוע, מתכון) תעשה את זה עם הכלים או תציע.',{mimeType:'image/jpeg',data:b64});const say=r&&r.say||'לא הצלחתי להבין את התמונה.';MEM.log.push({q:'[תמונה]',a:say,at:Date.now()});saveM();speak(say)}
/* 17. smart do-not-disturb: during focus (not meetings, Gal 2026-12-24), friends' messages wait quietly */
let dndOn=null;function dndTick(){const on=!!(window.BuddyApp&&window.__focusUntil>Date.now());if(on!==dndOn){dndOn=on;sim('dnd',{on:on?1:0})}}
/* home commands: Alexa routines through Voice Monkey, or Home Assistant */
/* home phrase parser (Gal 2026-12-12): "כבה את המזגן בסלון" matches row "תכבה את המזגן בסלון" */
function homeParse(t){t=String(t||'');const act=/(?:^|\s)(?:ת?כבה|ת?כבי|כיבוי|ת?סגור|ת?סגרי|off)(?=\s|$)/i.test(t)?'off':/(?:^|\s)(?:ת?דליק|ת?דליקי|הדלק|הדלקה|ת?פעיל|ת?פעילי|הפעל|on)(?=\s|$)/i.test(t)?'on':'';
 const dev=/טלוויז|טלויז|טיוי|\btv\b/i.test(t)?'tv':/מזגן|מיזוג|\bac\b/i.test(t)?'ac':/אור|מנור/.test(t)?'light':'';
 const room=/סלון/.test(t)?'salon':/פסנתר/.test(t)?'piano':/ילד/.test(t)?'kids':/שינה/.test(t)?'bed':/מטבח/.test(t)?'kitchen':'';return{act,dev,room}}
function homeMatch(t){t=String(t||'');const R=(XC.homeR||[]).filter(r=>r.say&&r.dev);let hit=R.find(r=>t.includes(r.say));if(hit)return hit;
 const q=homeParse(t);if(!q.act||!q.dev)return null;const C=R.map(r=>({r,p:homeParse(r.say)})).filter(x=>x.p.act===q.act&&x.p.dev===q.dev);
 return(C.find(x=>x.p.room===q.room)||(!q.room&&(C.find(x=>x.p.room==='salon')||C.find(x=>!x.p.room)||(C.length===1&&C[0])))||{}).r||null}
async function homeCmd(t){t=String(t||'');const R=XC.homeR||[];const hit=homeMatch(t)||R.find(r=>r.say&&r.say.split(/\s+/).every(w=>t.includes(w)));
 if(hit&&hit.dev&&(XC.vmToken||/^https?:/i.test(hit.dev))){try{await fetch(/^https?:/i.test(hit.dev)?hit.dev:'https://api-v3.voicemonkey.io/trigger?'+new URLSearchParams({token:XC.vmToken,device:hit.dev}),{mode:'no-cors'});const hp=homeParse(hit.say);sim('homeDid',{dev:hp.dev,act:hp.act});return{ok:1,did:hit.say}}catch(e){return{ok:0,error:'home trigger failed'}}}
 if(XC.haUrl&&XC.haTok){const r=local(t);if(r&&r.p)return{ok:1,said:await r.p};if(r&&r.say)return{ok:1,said:r.say}}
 return{ok:0,error:'no matching home command',known:R.map(r=>r.say)}}
/* ---------- Home round (Gal 2026-12-09): sunrise wake-up, night light + soft noise, recipe steps, Shabbat mode ---------- */
let NOIZ=null;function noiseOn(kind,min){noiseOff();const A=ac();if(!A)return;const n=A.sampleRate*2,b=A.createBuffer(1,n,A.sampleRate),d=b.getChannelData(0);let last=0;for(let i=0;i<n;i++){const w=Math.random()*2-1;last=(last+.02*w)/1.02;d[i]=kind==='rain'?w*.35:last*3.2}
 const s=A.createBufferSource();s.buffer=b;s.loop=true;const f=A.createBiquadFilter();f.type='lowpass';f.frequency.value=kind==='rain'?2600:900;const gn=A.createGain();gn.gain.value=0;gn.gain.linearRampToValueAtTime(.12,A.currentTime+3);s.connect(f).connect(gn).connect(A.destination);s.start();NOIZ={s,gn,t:setTimeout(noiseOff,(min||30)*6e4)}}
function noiseOff(){if(!NOIZ)return;const A=ac();try{NOIZ.gn.gain.linearRampToValueAtTime(0,A.currentTime+4);const s=NOIZ.s;setTimeout(()=>{try{s.stop()}catch(_){}},4200)}catch(_){}clearTimeout(NOIZ.t);NOIZ=null}
function homeLocal(Q){let m;
 if((m=Q.match(/^(?:ת?עיר|תעירי|הערה|שעון מעורר)\s*(?:אותי\s*)?(מחר\s*)?(?:ב-?|בשעה\s*)?(\d{1,2})(?::(\d\d))?/))){const d=new Date(),h=+m[2],mi=+(m[3]||0);d.setHours(h,mi,0,0);if(m[1]||d<=Date.now())d.setDate(d.getDate()+1);MEM.alarm={at:+d,sun:0};saveM();return{say:`סגור. ב-${hm(d)} אני ${g('מעיר אותך','מעיר אותך')}, ו-10 דקות לפני הטבעת תתחיל לזרוח.`,mood:'happy'}}
 if(/(?:תבטל|בטל)\s+(?:את\s+)?(?:ה)?(?:השכמה|שעון|מעורר)/.test(Q)){MEM.alarm=null;saveM();sim('timerOff');return{say:'ביטלתי את ההשכמה. תישן כמה שבא לך.'}}
 if(/אור לילה|רעש לבן|רעש של גשם|עזור לי להירדם|תרדים אותי/.test(Q)){const k=/גשם/.test(Q)?'rain':'brown';noiseOn(k,30);sim('night',{on:1,ms:30*6e4});return{say:pick(['אור לילה דולק. חצי שעה, ואז אני נכבה בשקט.','לילה טוב... אני שומר עליך חצי שעה.']),mood:'sleepy'}}
 if(/^(?:תכבה|די|עצור)\s*(?:את\s*)?(?:ה)?(?:רעש|אור לילה|גשם)/.test(Q)){noiseOff();sim('night',{on:0});return{say:'שקט.'}}
 if(MEM.recipe&&MEM.recipe.steps){const R=MEM.recipe;if(/^(?:הבא|הלאה|השלב הבא|הצעד הבא|נו|עשיתי)/.test(Q)){R.i=Math.min(R.steps.length,R.i+1);saveM();if(R.i>=R.steps.length){MEM.recipe=null;saveM();return{say:'זהו, סיימנו! בתאבון.',mood:'happy'}}return{say:`שלב ${R.i+1}: ${R.steps[R.i]}`}}
  if(/^(?:חזור|שוב|תחזור|מה אמרת)/.test(Q))return{say:`שלב ${R.i+1}: ${R.steps[R.i]}`};if(/^(?:סיימנו|די עם המתכון|תפסיק את המתכון)/.test(Q)){MEM.recipe=null;saveM();return{say:'סגרתי את המתכון.'}}}
 if((m=Q.match(/(?:מתכון|איך מכינים|איך עושים)\s+(?:ל|של\s+)?(.{2,40})/))&&V.key)return{p:gem(`מתכון ביתי ופשוט ל${m[1]} בעברית. החזר {"steps":["...",...]} עם 4 עד 9 שלבים קצרים, כל שלב משפט אחד עם כמויות.`,null,700).then(o=>{if(!o||!o.steps||!o.steps.length)return'לא מצאתי מתכון.';MEM.recipe={name:m[1],steps:o.steps.map(noEmo),i:0};saveM();return`${o.steps.length} שלבים. אומרים "הבא" כדי להתקדם. שלב 1: ${noEmo(o.steps[0])}`})};
 return null}
let shabOn=0;async function shabbatTick(){const d=new Date();if(d.getDay()!==5&&d.getDay()!==6)return;if(!cfg().shabbatAuto&&!XC.shabAuto)return;try{const{c,h}=await shabbat();if(!c)return;const now=Date.now(),inS=now>=+new Date(c.date)&&(!h||now<+new Date(h.date));if(inS&&!shabOn){shabOn=1;if(V.style!=='text'){V.prevStyle=V.style;V.style='text';saveV()}sim('quiet',{on:1,silent:1});homeCmd('שבת').catch(()=>{});bubble('b','שבת שלום. אני בשקט עד הצאת השבת.')}else if(!inS&&shabOn){shabOn=0;if(V.style==='text'&&V.prevStyle){V.style=V.prevStyle;saveV()}sim('quiet',{on:0,silent:1});bubble('b','שבוע טוב!')}}catch(e){}}
function alarmTick(){const A=MEM.alarm;if(!A)return;const now=Date.now();if(!A.sun&&now>=A.at-10*6e4){scrWake(12*6e4);A.sun=1;saveM();sim('sunrise',{ms:Math.max(1000,A.at-now)})}if(now>=A.at){scrWake(10*6e4);MEM.alarm=null;saveM();ac();briefing(true).catch(()=>{speak('בוקר טוב! הגיע הזמן לקום.')})}}
/* ---------- WhatsApp (Gal 2026-12-09): commands texted to the buddy's WhatsApp arrive as docs coll 'cmd' (server/whatsapp edge function) ---------- */
const WAseen=new Set();let waBusy=false;
const BS=()=>{const S=window.BuddyServer;return S&&S.client&&S.group&&S.uid?S:null};
async function waPoll(){const S=BS();if(!S||waBusy||document.hidden)return;waBusy=true;try{const r=await S.client.from('docs').select('id,data').eq('grp',S.group).eq('coll','cmd').order('at',{ascending:false}).limit(8);
 for(const row of(r.data||[]).reverse()){const d=row.data||{};if(d.to!==S.uid||d.done||WAseen.has(row.id)||Date.now()-d.at>36e5*12)continue;WAseen.add(row.id);let ans='';try{ans=await handle(d.text,'wa')||''}catch(e){ans='משהו השתבש, נסה שוב.'}
  await S.client.functions.invoke(d.via==='tg'?'telegram':'whatsapp',{body:{op:'reply',id:row.id,text:ans||'בוצע.'}}).catch(()=>{})}}catch(e){}waBusy=false}
setInterval(waPoll,4000);
async function waPair(){const o=$('bvWaRes'),S=BS();if(!S){if(o)o.textContent='קודם מצטרפים לקבוצה (הגדרות > חברים > הקבוצה שלי).';return}if(o)o.textContent='יוצר קוד...';
 const r=await S.client.functions.invoke('whatsapp',{body:{op:'pair'}}).catch(e=>({error:e}));if(r.error||!r.data||!r.data.code){if(o)o.textContent='השרת עוד לא מוכן (צריך להעלות את הפונקציה whatsapp ל-Supabase).';return}
 const code=r.data.code,num=String(XC.waNum||'').replace(/\D/g,'');if(o)o.innerHTML=`הקוד: <b>${code}</b> (תקף 15 דקות). שולחים לבאדי בוואטסאפ: <b>חיבור ${code}</b>`;if(num)location.href='https://wa.me/'+num+'?text='+encodeURIComponent('חיבור '+code)}
function homeList(){const box=$('bvHomeL');if(!box)return;const R=XC.homeR=XC.homeR||[];if(!R.length||(R.length===3&&R.every(r=>!r.dev)&&R[2].say==='לילה טוב')){R.length=0;['הטלוויזיה בסלון','המזגן בסלון','המזגן בחדר הפסנתר','המזגן בחדר הילדים'].forEach(d=>R.push({say:'תדליק את '+d,dev:''},{say:'תכבה את '+d,dev:''}));saveX()}
 box.innerHTML=R.map((r,i)=>`<div style="display:flex;gap:6px"><input class="bv-inp" data-hr="${i}" data-hk="say" value="${esc(r.say)}" placeholder="מה אומרים" style="flex:1.4;min-width:0"><input class="bv-inp" data-hr="${i}" data-hk="dev" value="${esc(r.dev)}" placeholder="קישור או device id" style="flex:1;min-width:0" dir="ltr"><button type="button" data-hdel="${i}" aria-label="מחיקה" style="min-width:40px;padding:0">✕</button></div>`).join('');
 box.querySelectorAll('[data-hr]').forEach(inp=>inp.oninput=()=>{R[+inp.dataset.hr][inp.dataset.hk]=inp.value.trim();saveX()});box.querySelectorAll('[data-hdel]').forEach(b=>b.onclick=()=>{R.splice(+b.dataset.hdel,1);saveX();homeList()})}
async function tgPair(){const o=$('bvTgRes'),S=BS();if(!S){if(o)o.textContent='קודם מצטרפים לקבוצה (הגדרות > חברים > הקבוצה שלי).';return}if(o)o.textContent='יוצר קוד...';
 const r=await S.client.functions.invoke('telegram',{body:{op:'pair'}}).catch(e=>({error:e}));if(r.error||!r.data||!r.data.code){if(o)o.textContent='השרת עוד לא מוכן (צריך להעלות את הפונקציה telegram ל-Supabase).';return}
 const{code,bot}=r.data;if(!bot){if(o)o.textContent='חסר TG_TOKEN ב-Supabase, או שהוא לא נכון.';return}if(o)o.innerHTML=`נפתח טלגרם. לוחצים שם <b>Start</b>. (קוד: ${code}, תקף 15 דקות)`;location.href='https://t.me/'+bot+'?start='+code}
async function tgStatus(){const o=$('bvTgSt'),S=BS();if(!o)return;if(!S){o.textContent='○ לא מחובר';return}try{const r=await S.client.functions.invoke('telegram',{body:{op:'status'}});const l=r.data&&r.data.linked;o.style.color=l?'#2AABEE':'';o.textContent=l?'● מחובר'+(r.data.bot?' ל-@'+r.data.bot:''):'○ לא מחובר'}catch(e){o.textContent='○ לא מחובר'}}
async function waStatus(){const o=$('bvWaSt'),S=BS();if(!o)return;if(!S){o.textContent='○ לא מחובר';return}try{const r=await S.client.functions.invoke('whatsapp',{body:{op:'status'}});const l=r.data&&r.data.linked;o.style.color=l?'#25D366':'';o.textContent=l?'● מחובר ('+(l.num||'')+')':'○ לא מחובר'}catch(e){o.textContent='○ לא מחובר'}}
/* Gal: swipe down on the buddy toggles quiet mode (only writes, never talks); the sim shows a plaster while it is on */
function toggleQuiet(){const on=V.style!=='text';if(on){V.prevStyle=V.style;V.style='text'}else V.style=V.prevStyle&&V.prevStyle!=='text'?V.prevStyle:'creature';saveV();try{speechSynthesis.cancel()}catch(_){}try{syncSet()}catch(_){}sim('quiet',{on:on?1:0})}
addEventListener('message',e=>{const f=$('simFrame');if(!f||e.source!==f.contentWindow)return;const d=e.data;if(d&&d.buddy==='quiet')toggleQuiet();if(d&&d.buddy==='hush'){hush();convo=false}});
function init(){setTimeout(selfUpdate,2500);setTimeout(()=>{if(V.style==='text')sim('quiet',{on:1,silent:1})},3500);spCatch();setTimeout(syncTasks,5000);setInterval(syncTasks,10*6e4);setTimeout(spPoll,4000);setTimeout(spHandOver,6000);buildHome();buildSettings();restartWake();setTimeout(checkIncoming,1500);setTimeout(tick,4000);setTimeout(()=>{if(MEM.timer&&MEM.timer.at>Date.now())sim('timer',{ms:MEM.timer.at-Date.now(),total:MEM.timer.total});weather().catch(()=>{})},3500);setInterval(()=>weather().catch(()=>{}),36e5)}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else setTimeout(init,0);
/* buddy screen on the same phone keeps its own storage ('scr:' prefix); the app's home list is read raw from the app's key */
function appConn(){try{return JSON.parse(localStorage['buddyConn1']||'{}')||{}}catch(_){return{}}}
/* which Google calendars the buddy shows + each calendar's colour (Gal 2026-12-13). XC.cals = picked ids (synced to buddy screens with buddyConn1);
   no pick yet = the calendars shown in Google Calendar itself. Needs the bridge op 'cals' (script update). */
function calCol(c){return/^#[0-9a-f]{6}$/i.test(String(c||''))?String(c):''}
async function calList(force){const L=$('bvCalL'),o=$('bvCalRes');if(!L)return;if(!XC.gUrl){L.textContent='';o.textContent='קודם מחברים את גוגל למעלה.';return}
 if(!force&&XC.calL&&XC.calL.length)calDraw();o.textContent='טוען יומנים...';
 try{const j=await gcall('cals');XC.calL=(j.cals||[]).map(c=>({id:String(c.id),n:String(c.n||'יומן').slice(0,60),c:calCol(c.c),def:!!c.def,sel:!!c.sel}));saveX();o.textContent='';calDraw()}
 catch(e){o.textContent=/unknown op/.test(String(e&&e.message))?'צריך לעדכן את הסקריפט של גוגל (ההוראות בצ\'אט עם Claude). עד אז מוצג רק היומן הראשי.':'לא הצלחתי לקרוא את רשימת היומנים: '+String(e&&e.message||e).slice(0,80)}}
function calDraw(){const L=$('bvCalL');if(!L)return;L.textContent='';const A=XC.calL||[];const on=id=>Array.isArray(XC.cals)&&XC.cals.length?XC.cals.includes(id):!!(A.find(c=>c.id===id)||{}).sel;
 for(const c of A){const r=document.createElement('label');r.style.cssText='display:flex;align-items:center;gap:10px;min-height:44px;padding:0 10px;border-radius:12px;background:var(--bg,#0E0D12);border:1px solid var(--line,#2D2935);cursor:pointer';
  const cb=document.createElement('input');cb.type='checkbox';cb.checked=on(c.id);cb.style.cssText='width:20px;height:20px;flex:none;accent-color:'+(c.c||'#9ff3e1');
  const dot=document.createElement('span');dot.style.cssText='width:14px;height:14px;border-radius:50%;flex:none;background:'+(c.c||'#78c8ff');
  const t=document.createElement('span');t.textContent=c.n+(c.def?' (ראשי)':'');t.style.cssText='flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
  cb.onchange=()=>{const cur=A.filter(x=>on(x.id)).map(x=>x.id);const nx=cb.checked?[...new Set([...cur,c.id])]:cur.filter(x=>x!==c.id);if(!nx.length){cb.checked=true;$('bvCalRes').textContent='צריך להשאיר לפחות יומן אחד.';return}XC.cals=nx;saveX();$('bvCalRes').textContent='נשמר. הבאדי יתעדכן תוך רגע.';CAL.at=0;SCH.at=0;try{calSched(true);calEvents(true)}catch(_){}};
  r.append(cb,dot,t);L.append(r)}
 if(!A.length)L.textContent='לא נמצאו יומנים.';malCalDraw()}
/* Gal 2026-12-21: pick which calendars give the 15-minute meeting alert (buddyCfg1.mtgAlCals, empty = all shown calendars) */
function malCalDraw(){const L=document.getElementById('mtgAlCals');if(!L)return;L.textContent='';const A=(XC.calL||[]).filter(c=>Array.isArray(XC.cals)&&XC.cals.length?XC.cals.includes(c.id):c.sel);
 if(!A.length){L.textContent=XC.gUrl?'טוען את רשימת היומנים...':'קודם מחברים את גוגל בחיבורים.';if(XC.gUrl&&!malCalDraw.t){malCalDraw.t=1;try{calList(true)}catch(_){}}return}
 const cur=()=>{const v=cfg().mtgAlCals;return Array.isArray(v)?v:[]};
 for(const c of A){const r=document.createElement('label');r.style.cssText='display:flex;align-items:center;gap:10px;min-height:44px;padding:0 10px;border-radius:12px;background:var(--bg,#0E0D12);border:1px solid var(--line,#2D2935);cursor:pointer';
  const cb=document.createElement('input');cb.type='checkbox';cb.checked=cur().includes(c.id);cb.style.cssText='width:20px;height:20px;flex:none;accent-color:'+(c.c||'#9ff3e1');
  const dot=document.createElement('span');dot.style.cssText='width:14px;height:14px;border-radius:50%;flex:none;background:'+(c.c||'#78c8ff');
  const t=document.createElement('span');t.textContent=c.n+(c.def?' (ראשי)':'');t.style.cssText='flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
  cb.onchange=()=>{const v=cur().filter(x=>x!==c.id);if(cb.checked)v.push(c.id);cfgSet('mtgAlCals',v)};r.append(cb,dot,t);L.append(r)}}
setTimeout(malCalDraw,1500);
/* schedule to the end of tomorrow for the buddy (next meeting at the top, today+tomorrow list, side panel) */
let SCH={at:0,ev:null};async function calSched(force){if(!XC.gUrl){sim('sched',{err:'nocal'});return null}if(!force&&Date.now()-SCH.at<5*6e4){if(SCH.ev)sim('sched',{ev:SCH.ev});return SCH.ev}
 try{const e2=new Date();e2.setHours(0,0,0,0);e2.setDate(e2.getDate()+2);const d0=new Date();d0.setHours(0,0,0,0);let j=null;try{j=await gcall('range',{from:+d0,to:+e2});if(j&&Array.isArray(j.events))j.events=j.events.filter(x=>x&&+x.e>+d0&&+x.s<+e2).map(x=>({t:x.t,s:x.s,e:x.e,c:x.c,cal:x.cal,all:x.all?1:0}));else j=null}catch(_){j=null}
  if(!j)j=await gcall('events',{hours:Math.ceil((e2-Date.now())/36e5)});if(j&&Array.isArray(j.events)){SCH={at:Date.now(),ev:j.events};sim('sched',{ev:j.events})}else if(!SCH.ev)sim('sched',{err:(j&&j.error)||'fail'})}catch(e){if(!SCH.ev)sim('sched',{err:String(e&&e.message||'fail')})}return SCH.at?SCH.ev:null}
/* buddy screen on the same phone: borrow the app's calendar link (memory only, not saved) */{const A=appConn();if(!XC.gUrl&&A.gUrl){XC.gUrl=A.gUrl;XC.gKey=A.gKey||'';if(Array.isArray(A.cals))XC.cals=A.cals}}
setTimeout(()=>calSched(),5000);setTimeout(()=>calSched(),15000);
/* Gal 2026-12-14: a meeting just added in Google Calendar must show up fast. Re-read every 90 s, and right away when the app/screen comes back to the front */
setInterval(()=>{calSched(true);calEvents(true)},90000);
{const calBack=()=>{if(document.hidden||Date.now()-SCH.at<20000)return;calSched(true);calEvents(true)};document.addEventListener('visibilitychange',calBack);addEventListener('pageshow',calBack);addEventListener('focus',calBack)}
/* ---------- birthdays from Google Calendar (Gal 2026-12-13): every event whose title has a balloon (🎈) is a birthday.
   "🎈לורן" = birthday, "עברי לאורי 🎈" = Hebrew-date birthday. Read through the bridge op 'range' (no bridge update needed),
   refreshed twice a day, kept in buddyBdays1. On the day: balloon marker on the buddy + one spoken reminder. ---------- */
const BDK='buddyBdays1';var BDS=load(BDK,{at:0,list:[]}),bdBusy=0;
const bdNorm=s=>String(s||'').replace(/[֑-ׇ]/g,'').replace(/[״"'׳`]/g,'').replace(/\s+/g,' ').trim();
function bdParse(t){let s=String(t||'').replace(/🎈/g,' ').replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}️]/gu,' ').replace(/[֑-ׇ]/g,'').replace(/\s+/g,' ').trim();let heb=0,m;
 if((m=s.match(/^(?:יום הולדת|יומולדת|יום\s*ה?ולדת)?\s*עברי(?:\s+של|\s+ל-?|\s*ל)\s*(.+)$/))){heb=1;s=m[1]}
 else s=s.replace(/^(?:יום הולדת|יומולדת)\s+(?:של\s+|ל-?)?/,'').replace(/^ל-/,'');
 s=s.replace(/^[-–:\s]+|[-–:\s]+$/g,'');return s?{n:s,heb}:null}
async function bdSync(force){if(!XC.gUrl||bdBusy)return BDS.list;if(!force&&Date.now()-BDS.at<12*36e5&&BDS.list.length)return BDS.list;bdBusy=1;
 try{const d0=new Date();d0.setHours(0,0,0,0);const out=[],seen={};let ok=0;
  for(let i=0;i<4;i++){const from=+d0+i*92*864e5,to=+d0+(i+1)*92*864e5;const j=await gcall('range',{from,to,q:'🎈'}).catch(()=>null);if(!j||!Array.isArray(j.events))continue;ok++;
   for(const e of j.events){const p=bdParse(e.t);if(!p)continue;const dd=new Date(e.s);dd.setHours(0,0,0,0);const k=bdNorm(p.n)+'|'+p.heb+'|'+(+dd);if(seen[k])continue;seen[k]=1;out.push({n:p.n,heb:p.heb,s:+dd})}}
  if(ok){out.sort((a,b)=>a.s-b.s);BDS={at:Date.now(),list:out};try{localStorage.setItem(BDK,JSON.stringify(BDS))}catch(_){}
   /* the AI's people memory learns the regular (not Hebrew) dates too */
   const P=(MEM.people=MEM.people||{});let ch=0;for(const b of out){if(b.heb)continue;const d=new Date(b.s),v=d.getDate()+'/'+(d.getMonth()+1);const k=b.n;if(!P[k])P[k]={facts:[]};if(P[k].bd!==v){P[k].bd=v;ch=1}}if(ch)saveM();
   try{renderMem()}catch(_){}bdPush()}}finally{bdBusy=0}return BDS.list}
const bdDay=k=>{const d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()+k);return+d};
function bdOn(k){const t=bdDay(k);return((BDS&&BDS.list)||[]).filter(b=>b.s===t)}
const bdName=b=>b.heb?`יום ההולדת העברי של ${b.n}`:`יום ההולדת של ${b.n}`;
const bdJoin=A=>A.length<2?A.join(''):A.slice(0,-1).join(', ')+' ו'+A[A.length-1];
function bdWhen(s){const k=Math.round((s-bdDay(0))/864e5),d=new Date(s);if(k===0)return'היום';if(k===1)return'מחר';if(k===2)return'מחרתיים';if(k<7)return'ביום '+DOW[d.getDay()]+', בעוד '+k+' ימים';return`ב-${d.getDate()}/${d.getMonth()+1}${k<60?', בעוד '+k+' ימים':''}`}
function bdPush(){sim('bdays',{today:bdOn(0).map(b=>({n:b.n,heb:b.heb})),tom:bdOn(1).map(b=>({n:b.n,heb:b.heb}))})}
function bdTick(){if(!(BDS.list||[]).length)return false;bdPush();const d=new Date(),day=d.toDateString(),T=bdOn(0);if(!T.length||MEM.bdSaid===day||d.getHours()<8||d.getHours()>=21||document.hidden)return false;
 MEM.bdSaid=day;saveM();ac();sim('bdayFx');const n=oname();setTimeout(()=>speak(`${n?n+', ':''}${pick([g('תשמע','תשמעי'),'רגע רגע','יש משהו חשוב'])}... היום ${bdJoin(T.map(bdName))}! ${pick(['לא לשכוח לאחל מזל טוב.','זה הזמן לשלוח ברכה.','שווה להתקשר ולהגיד מזל טוב.'])}`),900);return true}
function bdLocal(Q){const q=bdNorm(Q);if(!/(?:יום|ימי)\s*ה?הולדת|יומולדת|יום\s*ולדת/.test(q))return null;if(/^(?:תזכור|תרשום|תוסיף|תקבע)|תשלח|שלח|תכתוב|ברכה|(?:^|\s)(?:לי|שלי)(?:\s|$)/.test(q)||!/(?:מתי|מי|איזה|אילו|יש|קרוב|הבא|השבוע|החודש|היום|מחר|ימי|תעדכן|תרענן|תטען|תמשוך|תביא|תגיד)/.test(q))return null;
 if(!XC.gUrl&&!(BDS.list||[]).length)return{say:NOG()};
 const fresh=()=>(BDS.list||[]).length&&Date.now()-BDS.at<12*36e5?Promise.resolve(BDS.list):bdSync(true);
 if(/(?:תעדכן|תרענן|תטען|תמשוך|תביא)\s/.test(q))return{p:bdSync(true).then(L=>L.length?`עדכנתי. יש לי ${L.length} ימי הולדת מהיומן לשנה הקרובה.`:'לא מצאתי ביומן אירועים עם בלון.')};
 const m=q.match(/.*(?:^|\s)של\s+([^?]{2,30})\??$/)||q.match(/.*(?:^|\s)ל-?([^?\s][^?]{1,29})\??$/),who=m&&m[1].replace(/^(?:ה)?(?:יום\s*ה?הולדת|יומולדת)\s*(?:של|ל)?\s*/,'').replace(/^(?:ה)?עברי\s+(?:של\s+|ל)?/,'').trim();
 const generic=!who||/^(?:מי|כולם)(?:\s|$)/.test(who)||/^(?:השבוע|החודש|הקרוב|הקרובים|הבא|הבאים|היום|מחר)$/.test(who);
 if(!generic)return{p:fresh().then(L=>{const w=bdNorm(who),H=L.filter(b=>{const x=bdNorm(b.n);return x===w||x.split(' ')[0]===w||x.includes(w)||w.includes(x)});const wantHeb=/עברי/.test(q),A=H.filter(b=>wantHeb?b.heb:!b.heb),pickB=(A.length?A:H)[0];
   if(!pickB)return`לא מצאתי ביומן יום הולדת של ${who}.`;const other=H.find(b=>b.heb!==pickB.heb);return`${bdName(pickB)} ${bdWhen(pickB.s)}.`+(other?` ו${bdName(other)} ${bdWhen(other.s)}.`:'')})};
 let days=/השבוע/.test(q)?7:/החודש/.test(q)?31:/היום/.test(q)?0:/מחר/.test(q)?1:30;
 return{p:fresh().then(L=>{const t0=bdDay(0),A=L.filter(b=>b.s>=t0&&b.s<=t0+days*864e5);if(days===0||days===1){const B=A.filter(b=>b.s===bdDay(days));return B.length?`${days?'מחר':'היום'} ${bdJoin(B.map(bdName))}.`:`אין ${days?'מחר':'היום'} ימי הולדת ביומן.`}
   if(!A.length){const nx=L.find(b=>b.s>=t0);return nx?`אין ימי הולדת בקרוב. הבא בתור: ${bdName(nx)}, ${bdWhen(nx.s)}.`:'לא מצאתי ימי הולדת ביומן.'}
   return`ימי ההולדת הקרובים: ${A.slice(0,5).map(b=>`${b.heb?b.n+' (עברי)':b.n} ${bdWhen(b.s)}`).join('. ')}.`})}}
setTimeout(()=>bdSync().catch(()=>{}),7000);setInterval(()=>bdSync().catch(()=>{}),3*36e5);
/* Gal 2026-12-21: tick a task off from the wide screen panel (side.js) */
function doneTaskByText(txt){txt=String(txt||'');let t=(MEM.tasks||[]).find(x=>x&&!x.done&&x.t===txt);
 if(!t){try{const m=JSON.parse(localStorage.getItem('buddyMem1')||'{}');if(Array.isArray(m.tasks)&&m.tasks.some(x=>x&&!x.done&&x.t===txt)){MEM.tasks=m.tasks;t=MEM.tasks.find(x=>x&&!x.done&&x.t===txt)}}catch(e){}}
 if(!t)return false;t.done=Date.now();try{taskDoneRemote(t)}catch(e){}saveM();try{renderMem()}catch(e){}sim('victory');return true}
if(window.BuddyPacks)window.BuddyPacks.init({gcall,sim,ok:()=>!!XC.gUrl,no:NOG,mem:()=>MEM,save:saveM,home:()=>cfg().city,syncTasks,renderTasks:renderMem});
window.BuddyVoice={packs:()=>window.BuddyPacks?window.BuddyPacks.now():[],doneTask:doneTaskByText,sched:calSched,cal:calEvents,tasks:()=>{/* fresh from storage: on a buddy screen the memory arrives from the phone after this file loaded */let T=MEM.tasks||[];try{const m=JSON.parse(localStorage.getItem('buddyMem1')||'{}');if(Array.isArray(m.tasks)&&m.tasks.length>=T.length)T=m.tasks}catch(e){}return T.filter(t=>t&&!t.done&&t.t).map(t=>({t:String(t.t)}))},bdays:k=>bdOn(k||0),homeRun:async t=>{if((XC.homeR||[]).some(r=>r&&r.say===t))return homeCmd(t);const A=appConn(),hit=(A.homeR||[]).find(r=>r&&r.say===t&&r.dev);if(!hit)return homeCmd(t);
  try{await fetch(/^https?:/i.test(hit.dev)?hit.dev:'https://api-v3.voicemonkey.io/trigger?'+new URLSearchParams({token:A.vmToken||'',device:hit.dev}),{mode:'no-cors'});return{ok:1,did:hit.say}}catch(e){return{ok:0}}},homeDevs:()=>{/* smart-home buttons on the buddy (wide-screen thread): Gal's phrases grouped into devices with on/off */const N={tv:'טלוויזיה',ac:'מזגן',light:'אור'},RM={salon:'סלון',piano:'פסנתר',kids:'ילדים',bed:'שינה',kitchen:'מטבח'},G={},L=[];const HR=(XC.homeR||[]).length?XC.homeR:(appConn().homeR||[]);for(const r of HR){if(!r||!r.say||!r.dev)continue;const p=homeParse(r.say),k=p.dev?p.dev+'|'+p.room:'x|'+r.say;let g=G[k];if(!g){g=G[k]={k,dev:p.dev||'',label:p.dev?N[p.dev]+(p.room?' '+RM[p.room]:''):r.say.slice(0,18)};L.push(g)}if(p.act==='off')g.off=r.say;else g.on=r.say}return L},handle,listen,speak,setFlip,mem:()=>MEM,settings:()=>V,local,tick,_sim:sim,busy:()=>({talk:talkU>Date.now(),listen:!!(turn||rl)}),musicStop:()=>{sim('music',{on:0});return sp('/pause','PUT').then(()=>{spNow='';lastSong='';try{spBtn()}catch(_){}}).catch(()=>{})}};
})();
