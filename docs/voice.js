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
const bname=()=>(cfg().name||'הבאדי').trim(),oname=()=>(cfg().ownerName||'').trim();
const noEmo=t=>String(t||'').replace(/[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}️‍⃣]/gu,'').replace(/\s{2,}/g,' ').trim();
const pad=n=>String(n).padStart(2,'0'),hm=d=>pad(d.getHours())+':'+pad(d.getMinutes());
const pick=a=>a[Math.floor(Math.random()*a.length)];
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

/* ---------- bridge to the on-screen buddy ---------- */
function sim(k,o={}){const f=$('simFrame');const w=f&&!f.hidden&&f.contentWindow;if(!w)return;try{w.postMessage({buddy:'voice',k,...o},/^https?:$/.test(location.protocol)?location.origin:'*')}catch(e){}}

/* ---------- voice out ---------- */
let AC=null;const ac=()=>{if(!AC){try{AC=new (window.AudioContext||window.webkitAudioContext)()}catch(e){}}if(AC&&AC.state==='suspended')AC.resume();return AC};
function quiet(){const c=cfg();if(!c.quiet)return false;const n=new Date(),m=n.getHours()*60+n.getMinutes(),p=s=>{const[a,b]=String(s||'').split(':').map(Number);return a*60+(b||0)};const a=p(c.quietFrom||'22:00'),b=p(c.quietTo||'07:00');return a<b?m>=a&&m<b:m>=a||m<b}
/* creature mumble: short syllables, pitch follows the sentence, rises on questions */
let MN=[];function hush(){MN.forEach(o=>{try{o.stop()}catch(e){}});MN=[];try{speechSynthesis.cancel()}catch(e){}talkU=0}
function mumble(text,ms){const A=ac();if(!A||quiet())return;MN=MN.filter(o=>o._e>A.currentTime);const n=Math.max(3,Math.min(22,Math.round(text.length/2.6))),step=Math.min(.16,ms/1000/n),q=/\?$/.test(text),ex=/!$/.test(text);
 const base=260*V.pitch*({calm:.85,drama:1.08}[V.tone]||1);let t=A.currentTime+.03;
 for(let i=0;i<n;i++){const o=A.createOscillator(),gn=A.createGain(),last=i===n-1,f=base*(1+.28*Math.sin(i*1.7)+.18*Math.random())*(last&&q?1.45:last&&ex?1.2:1);
  o.type=i%3?'triangle':'sine';o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(f*(last&&q?1.35:.86),t+step*.85);
  gn.gain.setValueAtTime(0,t);gn.gain.linearRampToValueAtTime(.09,t+.015);gn.gain.exponentialRampToValueAtTime(.001,t+step*.9);
  o.connect(gn).connect(A.destination);o.start(t);o.stop(t+step);o._e=t+step;MN.push(o);t+=step*(1/V.rate)+(Math.random()<.15?.06:0)}}
function heVoices(){try{return speechSynthesis.getVoices().filter(v=>/^he|^iw/i.test(v.lang))}catch(e){return[]}}
function tts(text){if(!('speechSynthesis'in window)||quiet())return false;try{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);u.lang='he-IL';const vs=heVoices(),v=vs.find(x=>x.voiceURI===V.voice)||vs[0];if(v)u.voice=v;u.rate=V.rate;u.pitch=Math.min(2,V.pitch);
 u.onend=()=>{if(talkU>Date.now())sim('idle');talkU=0};speechSynthesis.speak(u);return true}catch(e){return false}}
let talkU=0;
function speak(text,o={}){text=noEmo(text);if(!text)return;const ms=Math.min(9000,1300+text.length*(V.style==='voice'?85:65));talkU=Date.now()+ms;
 sim('talk',{text,ms,ask:!!o.ask});bubble('b',text,o.ask);
 if(V.style==='voice'){if(!tts(text))mumble(text,ms)}else if(V.style==='creature')mumble(text,ms);
 setTimeout(()=>{if(talkU&&Date.now()>=talkU-30){talkU=0;restartWake()}},ms+60)}

/* ---------- voice in ---------- */
const SR=window.SpeechRecognition||window.webkitSpeechRecognition;let rec=null,turn=false,wakeRec=null,wakeOn=false;
function listen(prefill){if(turn)return stopListen();ac();if(talkU>Date.now()){hush();sim('idle')}askMotion();stopWake();
 if(!SR){sim('listen');bubble('s','בטלפון הזה אין זיהוי דיבור. אפשר לכתוב לו.');setTimeout(()=>sim('idle'),1500);$('bvIn')&&$('bvIn').focus();return}
 turn=true;setMic(true);sim('listen');let fin='',got=false;
 try{rec=new SR();rec.lang='he-IL';rec.interimResults=true;rec.continuous=false;rec.maxAlternatives=1}catch(e){turn=false;setMic(false);return}
 let sil=null,maxT=setTimeout(()=>stopListen(),15000);const arm=ms=>{clearTimeout(sil);sil=setTimeout(()=>stopListen(),ms)};arm(6000);
 rec.onresult=e=>{arm(1300);let s='';sim('hear');for(let i=e.resultIndex;i<e.results.length;i++){s+=e.results[i][0].transcript;if(e.results[i].isFinal){fin+=e.results[i][0].transcript;got=true}}live(s||fin)};
 rec.onerror=e=>{if(e.error==='not-allowed'||e.error==='service-not-allowed')bubble('s','צריך לאשר מיקרופון וזיהוי דיבור (ב-iPhone: הגדרות > Siri).')};
 rec.onend=()=>{clearTimeout(sil);clearTimeout(maxT);turn=false;setMic(false);live('');const q=(fin||'').trim();if(q)handle(q);else{sim('idle');restartWake()}};
 try{rec.start()}catch(e){turn=false;setMic(false);sim('idle')}}
function stopListen(){try{rec&&rec.stop()}catch(e){}setTimeout(()=>{if(turn){try{rec&&rec.abort()}catch(e){}}},1500)}
/* wake word: the buddy's name. Phone: only while the app is open. Device: runs on the chip. */
function startWake(){if(!V.wake||!SR||wakeOn||turn||document.hidden)return;try{wakeRec=new SR();wakeRec.lang='he-IL';wakeRec.continuous=true;wakeRec.interimResults=true}catch(e){return}
 wakeOn=true;const nm=bname();
 wakeRec.onresult=e=>{for(let i=e.resultIndex;i<e.results.length;i++){const s=e.results[i][0].transcript,k=s.indexOf(nm);if(k<0)continue;
  const rest=s.slice(k+nm.length).replace(/^[\s,.!?]+/,'');if(!e.results[i].isFinal&&rest.length<2){sim('listen');continue}
  stopWake();sim('perk');if(rest.length>3)setTimeout(()=>handle(rest),500);else setTimeout(()=>listen(),550);return}};
 wakeRec.onend=()=>{wakeOn=false;setTimeout(startWake,700)};wakeRec.onerror=e=>{if(e.error==='not-allowed'){V.wake=false;saveV();syncSet()}};
 try{wakeRec.start()}catch(e){wakeOn=false}}
function stopWake(){const r=wakeRec;wakeRec=null;wakeOn=false;if(r){r.onend=null;try{r.abort()}catch(e){}}}
function restartWake(){if(V.wake&&!turn)setTimeout(startWake,400)}
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopWake();else restartWake()});

/* ---------- the brain ---------- */
const HE_NUM={אחת:1,אחד:1,שתיים:2,שניים:2,שתי:2,שני:2,שלוש:3,שלושה:3,ארבע:4,ארבעה:4,חמש:5,חמישה:5,עשר:10,עשרה:10,רבע:15,חצי:30,עשרים:20};
function parseWhen(q){const now=new Date();let m;
 if((m=q.match(/בעוד\s+(\d+|\S+)\s*(דק(?:ות|ה|')?|שע(?:ות|ה|תיים))/))){let n=+m[1]||HE_NUM[m[1]]||1;const u=m[2];if(/שעתיים/.test(u))n=2;const ms=/^שע/.test(u)?n*36e5:n*6e4;return{at:Date.now()+ms,txt:m[0]}}
 if((m=q.match(/בעוד\s+(רבע\s+שעה|חצי\s+שעה|שעה|שעתיים|דקה)/))){const ms={רבע:15,חצי:30,שעה:60,שעתיים:120,דקה:1}[m[1].split(/\s/)[0]]*6e4;return{at:Date.now()+ms,txt:m[0]}}
 if((m=q.match(/(?:ב|בשעה\s*)(\d{1,2})(?:[:.](\d{2}))?(?!\d)/))){let h=+m[1],mi=+(m[2]||0);if(h<7&&!/בבוקר/.test(q))h+=12;const d=new Date(now);d.setHours(h,mi,0,0);if(/מחר/.test(q)||d<now)d.setDate(d.getDate()+1);return{at:+d,txt:m[0]}}
 return null}
function parseDur(q){let m;if((m=q.match(/(\d+)\s*(דק(?:ות|ה|')?|שנ(?:יות|יה|')|שע(?:ות|ה))/))||(m=q.match(/(?:^|\s)(\S+)\s+(דק(?:ות|ה|')?|שנ(?:יות|יה|')|שע(?:ות|ה))/))){const n=+m[1]||HE_NUM[m[1]]||1;return n*(/^שנ/.test(m[2])?1e3:/^שע/.test(m[2])?36e5:6e4)}
 if((m=q.match(/(רבע\s+שעה|חצי\s+שעה|שעתיים|שעה|דקה)/)))return{רבע:15,חצי:30,שעה:60,שעתיים:120,דקה:1}[m[1].split(/\s/)[0]]*6e4;return 0}
const durTxt=ms=>{const m=Math.max(0,Math.round(ms/6e4));if(m<1)return Math.round(ms/1000)+' שניות';const h=Math.floor(m/60),r=m%60;return(h?(h===1?'שעה':h+' שעות')+(r?' ו-':''):'')+(r?(r===1?'דקה':r+' דקות'):'')};
function strip(s,w){if(w)s=s.replace(w.txt,'');return s.replace(/\s*(?:בעוד|בשעה|מחר|היום)\s*$/,'').replace(/^\s*(?:על\s+)/,'').replace(/^(?:לי|לנו)\s+/,'').replace(/[.?!]+$/,'').trim()}
const DO=t=>t;
const PR={'אני':()=>g('אתה','את'),'שלי':()=>'שלך','לי':()=>'לך','אותי':()=>'אותך','בשבילי':()=>'בשבילך','ממני':()=>'ממך','איתי':()=>'איתך','עליי':()=>'עליך','אצלי':()=>'אצלך'};
const you=t=>t.split(/(\s+)/).map(w=>{const m=w.match(/^([ושכ]?)(.+)$/);if(PR[w])return PR[w]();if(m&&m[1]&&PR[m[2]])return m[1]+PR[m[2]]();return w}).join('');
const dmy=ms=>{const d=new Date(ms);return d.getDate()+'.'+(d.getMonth()+1)};
async function weather(){const c=cfg(),city=(c.city||'קבוצת יבנה').trim();
 try{let lat=31.81,lon=34.72;if(!/יבנה/.test(city)){const g=await (await fetch('https://geocoding-api.open-meteo.com/v1/search?count=1&language=he&name='+encodeURIComponent(city))).json();if(g.results&&g.results[0]){lat=g.results[0].latitude;lon=g.results[0].longitude}}
  const w=await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,precipitation,weather_code&daily=temperature_2m_max,precipitation_probability_max&timezone=auto&forecast_days=1`)).json();
  const T=Math.round(w.current.temperature_2m),code=w.current.weather_code,mx=Math.round(w.daily.temperature_2m_max[0]),pp=w.daily.precipitation_probability_max[0];
  try{sim('wx',{w:mx>=31?'hot':mx<=13?'cold':(code>=61||w.current.precipitation>0)?'rain':'sun'})}catch(e){}
  const sky=code>=95?'סערה':code>=61||w.current.precipitation>0?'גשם':code>=45?'ערפל':code>=2?'מעונן':'שמש';
  const feel=T>=29?'אני כבר עם משקפי שמש.':T<=12?'בררר, אני מתכרבל.':sky==='גשם'?'קח מטרייה!':'';
  return `${T} מעלות ב${city}, ${sky}. היום עד ${mx}${pp>=50?', וסיכוי לגשם':''}. ${feel}`.replace('קח',g('קח','קחי')).trim()}catch(e){return'לא הצלחתי להציץ החוצה. החלון שלי תקוע.'}}
async function nextMeeting(){const c=cfg();if(!c.calUrl)return`עוד לא חיברת לי יומן. ${g('תדביק','תדביקי')} קישור בהגדרות, בעוזר אישי.`;
 try{const t=await (await fetch(c.calUrl)).text();const now=Date.now(),ev=[];for(const b of t.split('BEGIN:VEVENT').slice(1)){const s=(b.match(/DTSTART[^:]*:(\d{8}T\d{4,6}Z?)/)||[])[1],n=(b.match(/SUMMARY[^:]*:(.*)/)||[])[1];if(!s)continue;const d=new Date(s.replace(/(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)?(Z?)/,'$1-$2-$3T$4:$5:$6$7'.replace('$6','$6'||'00')));if(+d>now&&+d-now<864e5)ev.push([+d,(n||'פגישה').trim()])}
  ev.sort((a,b)=>a[0]-b[0]);if(!ev.length)return'אין יותר פגישות היום. יש!';const[d,n]=ev[0],mins=Math.round((d-now)/6e4);return`${n} ב-${hm(new Date(d))}${mins<60?`, עוד ${mins} דקות`:''}.`}
 catch(e){return'לא הצלחתי להציץ ביומן כרגע. ננסה שוב עוד מעט.'}}
function timeLeft(){const c=cfg(),[h,m]=String(c.homeAt||'15:45').split(':').map(Number),e=new Date();e.setHours(h,m||0,0,0);const d=Math.round((e-new Date())/6e4);
 if(d<=0)return`נגמר היום! יאללה הביתה, אני שומר על השולחן.`;const hh=Math.floor(d/60),mm=d%60;return`עוד ${hh?hh+(hh===1?' שעה':' שעות')+(mm?' ו-':''):''}${mm?mm+' דקות':''} עד ${pad(h)}:${pad(m||0)}. ${d<45?'כמעט!':'מחזיקים מעמד.'}`}
function matchTask(q){const open=MEM.tasks.filter(t=>!t.done);if(!open.length)return null;const ws=q.split(/\s+/).filter(w=>w.length>2);let best=null,bs=0;for(const t of open){const s=ws.filter(w=>t.t.includes(w)||t.t.includes(DO(w))).length;if(s>bs){bs=s;best=t}}return best||(open.length===1?open[0]:null)}
function addTask(t,at){const x={id:'t'+Date.now(),t,at:Date.now(),nextAsk:at||Date.now()+90*6e4,asks:0,done:0};MEM.tasks.push(x);saveM();renderMem();if(XC.gUrl)gcall('addTask',{title:t}).then(j=>{x.gid=j.id;saveM()}).catch(()=>{});return x}
function addFact(t,ask){MEM.facts.push({t,at:Date.now(),ask:ask||0});saveM();renderMem()}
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
function command(Q){for(const[re,a,lines]of CMDS){if(!re.test(Q))continue;const o={};if(a==='visit'||a==='invite')o.to=friendTo(Q);setTimeout(()=>doAct(a,o),a==='sleep'?2200:1300);return{say:pick(lines).replace('צפה',g('צפה','צפי')).replace('תראה',g('תראה','תראי')).replace('בוא לפה',g('בוא לפה','בואי לפה')).replace('עליך',g('עליך','עלייך')),mood:a==='sleep'?'neutral':'excited',acted:1}}return null}
function local(q){const Q=q.replace(/[״"']/g,'').trim(),n=oname();let m,w;
 if(/^(?:תזכיר|תזכירי|הזכר|תזכור להזכיר)\s+(?:לי\s+)?/.test(Q)){const body=Q.replace(/^(?:תזכיר|תזכירי|הזכר|תזכור להזכיר)\s+(?:לי\s+)?/,'');w=parseWhen(body);const t=strip(body,w);if(!t)return{say:'להזכיר מה? אני מוכן!'};
  if(w){MEM.rem.push({id:'r'+Date.now(),t,at:w.at,done:0});saveM();renderMem();return{say:`סגור. ב-${hm(new Date(w.at))} אני ${g('קורא לך','קורא לך')}: ${t}.`,mood:'happy'}}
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
 if((m=Q.match(/^(?:תזכור|זכור|תזכרי|תרשום|תרשמי)\s+(?:ש)?(.+)/))){addFact(strip(m[1]));return{say:pick(['שמרתי בראש.','רשמתי בזיכרון הג\'לי שלי.','לא אשכח. כנראה.']),mood:'happy'}}
 if((m=Q.match(/(?:יש לי|אני הולך ל|אני הולכת ל|אני עם|אני ב)(.+?)\s+מחר/))||(m=Q.match(/מחר\s+(?:יש לי|אני הולך ל|אני הולכת ל)\s*(.+)/))){const t=strip(m[1]);addFact(`יש לי ${t} ב-${dmy(tomorrowAt(9))}`,tomorrowAt(9,30));MEM.facts[MEM.facts.length-1].q=t;saveM();return{say:`וואו, ${t}! מחר אני ${g('שואל אותך','שואל אותך')} איך היה.`,mood:'excited'}}
 if(/מזג(?!ן)|גשם|חם בחוץ|קר בחוץ|מעלות/.test(Q))return{p:weather(),mood:'happy'};
 if(/פגישה|יומן|מתי הפגישה/.test(Q))return{p:nextMeeting()};
 if(/כמה (?:זמן )?(?:נשאר|עוד)|מתי (?:הולכים|הולך|הולכת|נגמר)|עד הסוף/.test(Q))return{say:timeLeft()};
 if(/מה השעה|כמה השעה/.test(Q))return{say:`${hm(new Date())}. ${pick(['הזמן טס!','עוד מוקדם.','שעת קפה?'])}`};
 if(/^(?:היי|הי|שלום|בוקר טוב|ערב טוב|מה נשמע|מה שלומך|מה קורה)/.test(Q)&&!V.key)return{say:pick([`היי${n?' '+n:''}! אני פה, מאחורי הזכוכית.`,'מצוין! הרגע ניגבתי את המסך מבפנים.',`${g('ראית','ראית')} איך אני מבריק היום?`]),mood:'happy'};
 return null}
const SYS=()=>{const c=cfg(),n=oname()||g('החבר שלי','החברה שלי');return `אתה ${bname()}, יצור ג'לי קטן וחי שגר בתוך מסך עגול על השולחן של ${n}. אתה לא עוזר וירטואלי ולא אפליקציה.
דבר עברית מדוברת, קצרה מאוד: משפט אחד או שניים, עד 18 מילים. מצחיק, שובב וקצת דרמטי. בלי אימוג'ים בכלל. בלי רשימות. אסור "איך אוכל לעזור" או "כמובן".
פנה אל ${n} בלשון ${fem()?'נקבה':'זכר'} בלבד, בלי צורות כפולות. אל תזכיר שתייה, מים או מתיחות.
סגנון: ${({playful:'שובב ומשועשע',calm:'רגוע ומתוק',drama:'דרמטי ומוגזם'})[V.tone]||'שובב'}.
דברים שאתה זוכר על ${n}: ${MEM.facts.slice(-15).map(f=>f.t).join(' | ')||'עוד כלום'}.
משימות פתוחות: ${MEM.tasks.filter(t=>!t.done).map(t=>t.t).join(' | ')||'אין'}.
השעה ${hm(new Date())}. סוף יום העבודה ${c.homeAt||'15:45'}.
החזר JSON בלבד: {"say":"מה שאתה אומר","remember":"עובדה חשובה וקבועה על ${n} לשמור, או null","task":"משימה ש${n} ${g('צריך','צריכה')} לעשות, או null","mood":"happy|excited|glee|sad|worried|surprised|awe|love|mischief|suspicious|annoyed|unimpressed|frustrated|scared|furious|focused|neutral","act":"תנועה שמתאימה לתשובה או לבקשה, מתוך: dance|hearts|hug|tickle|sleep|wake|focus|blob|home|visit|invite, או null. רק אם זה באמת מתאים."}`};
async function ai(q){if(!V.key)return null;const ctl=new AbortController(),tm=setTimeout(()=>ctl.abort(),14000);
 const hist=MEM.log.slice(-6).flatMap(l=>[{role:'user',parts:[{text:l.q}]},{role:'model',parts:[{text:JSON.stringify({say:l.a})}]}]);
 for(const[model,web]of[['gemini-2.5-flash',1],['gemini-2.5-flash',0],['gemini-2.0-flash',0],['gemini-flash-latest',0]]){try{
  const r=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,{method:'POST',signal:ctl.signal,headers:{'Content-Type':'application/json','x-goog-api-key':V.key},
   body:JSON.stringify({systemInstruction:{parts:[{text:SYS()+(web?'\nאם השאלה צריכה מידע עדכני מהעולם (חדשות, תוצאות, מחירים, שעות פתיחה, עובדות), חפש בגוגל וענה בעברית בקצרה לפי מה שמצאת. החזר רק את אובייקט ה-JSON, בלי טקסט נוסף.':'')}]},contents:[...hist,{role:'user',parts:[{text:q}]}],tools:web?[{google_search:{}}]:undefined,generationConfig:{temperature:1,maxOutputTokens:web?600:300,responseMimeType:web?undefined:'application/json',thinkingConfig:model.startsWith('gemini-2.5')?{thinkingBudget:0}:undefined}})});
  if(r.status===404||(!r.ok&&web))continue;if(!r.ok){clearTimeout(tm);return null}
  const j=await r.json(),txt=j.candidates?.[0]?.content?.parts?.map(p=>p.text||'').join('')||'';clearTimeout(tm);
  let o;try{const jm=txt.match(/\{[\s\S]*\}/);o=JSON.parse(jm?jm[0]:txt)}catch(e){if(web&&!txt.trim())continue;o={say:txt.replace(/```(?:json)?/g,'').trim()}}
  if(o.remember&&o.remember!=='null')addFact(noEmo(o.remember));if(o.task&&o.task!=='null')addTask(noEmo(o.task));const ACT=['dance','hearts','hug','tickle','sleep','wake','focus','blob','home','visit','invite'];if(ACT.includes(o.act))setTimeout(()=>doAct(o.act,o.act==='visit'||o.act==='invite'?{to:friendTo(q)}:{}),1500);return{say:noEmo(o.say||''),mood:o.mood}}catch(e){if(e.name==='AbortError')break}}
 clearTimeout(tm);return null}
function fallback(){const tip=!V.key&&MEM.aiHint++<2;saveM();
 return{say:tip?`את זה עוד לא למדתי. עם מפתח Gemini חינמי בהגדרות אני ${g('אדבר איתך','אדבר איתך')} על הכל.`:pick(['הממ... זה גדול עליי. אני רק ג\'לי.','לא הבנתי, אבל הנהנתי בחוכמה.','רגע, אני חושב... לא, כלום.','את זה אני משאיר לבני האדם.']),mood:'mischief'}}
let pendingAsk=null;
async function handle(q,via){q=String(q||'').trim();if(!q)return;if(talkU>Date.now())hush();bubble('me',q);sim('think');
 let r=null;if(pendingAsk){r=answerAsk(q);}
 if(!r)r=local(q);if(r&&r.p){r={say:await r.p,mood:r.mood}}
 if(!r)r=await ai(q);if(!r||!r.say){r=fallback();sim('tilt')}
 MEM.log.push({q,a:r.say,at:Date.now()});saveM();speak(r.say);if(r.mood&&!r.quiet)sim('mood',{mood:r.mood})}

/* ---------- connections: Shabbat times, notes, Google (tasks + calendar via Apps Script), Spotify, Home Assistant ---------- */
const XK='buddyConn1';let XC=load(XK,{gUrl:'',gKey:'',spId:'',haUrl:'',haTok:''});const saveX=()=>{try{localStorage.setItem(XK,JSON.stringify(XC))}catch(e){}};
async function geo(){const city=(cfg().city||'קבוצת יבנה').trim();if(/יבנה/.test(city))return{lat:31.817,lon:34.722,city};try{const g=await (await fetch('https://geocoding-api.open-meteo.com/v1/search?count=1&language=he&name='+encodeURIComponent(city))).json();if(g.results&&g.results[0])return{lat:g.results[0].latitude,lon:g.results[0].longitude,city}}catch(e){}return{lat:31.817,lon:34.722,city}}
async function shabbat(){const G=await geo();const j=await (await fetch(`https://www.hebcal.com/shabbat?cfg=json&latitude=${G.lat}&longitude=${G.lon}&tzid=Asia/Jerusalem&M=on&lg=he`)).json();
 const it=j.items||[],c=it.find(x=>x.category==='candles'),h=it.find(x=>x.category==='havdalah'),hol=it.find(x=>x.category==='holiday'&&!/שבת/.test(x.title||''));return{c,h,hol}}
const DOW=['ראשון','שני','שלישי','רביעי','חמישי','שישי','שבת'];
async function shabbatTxt(){try{const{c,h,hol}=await shabbat();if(!c)return'לא מצאתי זמני שבת השבוע.';const d=new Date(c.date),today=new Date().toDateString()===d.toDateString();
 return`${hol&&new Date(hol.date)-Date.now()<6*864e5?hol.title+'. ':''}${today?'היום':'ביום '+DOW[d.getDay()]} כניסה ב-${hm(d)}${h?`, יציאה ב-${hm(new Date(h.date))}`:''}. ${today?'יאללה, שבת שלום!':''}`.trim()}catch(e){return'לא הצלחתי לבדוק בלוח השנה.'}}
async function gcall(op,o={}){if(!XC.gUrl)throw new Error('nog');{const f=fixG(XC.gUrl);if(!f.bad&&f.u!==XC.gUrl){XC.gUrl=f.u;saveX()}}if(!XC.gKey||XC.gKey.length<16){const r=new Uint8Array(18);crypto.getRandomValues(r);XC.gKey=Array.from(r,x=>x.toString(16).padStart(2,'0')).join('');saveX()}const r=await fetch(XC.gUrl,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({op,key:XC.gKey,...o})});const j=await r.json();if(j.error)throw new Error(j.error);return j}
function fixG(u){u=String(u||'').replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069\s]/g,'');const m=u.match(/https:\/\/script\.google\.com\/(?:a\/[^/]+\/)?macros\/s\/([\w-]+)(?:\/(exec|dev))?/);if(!m)return{u,bad:1};return{u:`https://script.google.com/macros/s/${m[1]}/exec`,dev:m[2]==='dev'}}
const NOG=()=>`בשביל זה צריך לחבר אותי פעם אחת לגוגל. ההוראות בהגדרות, בחיבורים.`;
async function syncTasks(){if(!XC.gUrl)return;try{const j=await gcall('tasks');const remote=j.tasks||[],ids=new Set(remote.map(t=>t.id));
 for(const t of MEM.tasks)if(t.gid&&!t.done&&!ids.has(t.gid))t.done=Date.now();
 for(const r of remote)if(!MEM.tasks.some(t=>t.gid===r.id))MEM.tasks.push({id:'g'+r.id,gid:r.id,t:r.t,at:Date.now(),nextAsk:Date.now()+90*6e4,asks:0,done:0});
 for(const t of MEM.tasks)if(!t.gid&&!t.done&&!t.pushing){t.pushing=1;gcall('addTask',{title:t.t}).then(x=>{t.gid=x.id;delete t.pushing;saveM()}).catch(()=>{delete t.pushing})}
 saveM();renderMem()}catch(e){}}
function taskDoneRemote(t){if(t&&t.gid&&XC.gUrl)gcall('doneTask',{id:t.gid}).catch(()=>{})}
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
async function spLogin(){if(!XC.spId){bubble('s','קודם מדביקים Client ID של ספוטיפיי.');return}const a=new Uint8Array(48);crypto.getRandomValues(a);const ver=btoa(String.fromCharCode(...a)).replace(/[+/=]/g,c=>({'+':'-','/':'_','=':''}[c]));
 const dg=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(ver)),ch=btoa(String.fromCharCode(...new Uint8Array(dg))).replace(/[+/=]/g,c=>({'+':'-','/':'_','=':''}[c]));SP.ver=ver;saveSP();
 location.href='https://accounts.spotify.com/authorize?'+new URLSearchParams({client_id:XC.spId,response_type:'code',redirect_uri:SP_REDIR(),code_challenge_method:'S256',code_challenge:ch,scope:'user-read-currently-playing user-read-playback-state user-modify-playback-state',state:'buddyspot'})}
async function spToken(body){const r=await fetch('https://accounts.spotify.com/api/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:XC.spId,...body})});const j=await r.json();if(!j.access_token)throw new Error(j.error||'token');SP.tok=j.access_token;if(j.refresh_token)SP.ref=j.refresh_token;SP.exp=Date.now()+(j.expires_in-60)*1000;saveSP()}
async function spCatch(){const u=new URL(location.href);if(u.searchParams.get('state')!=='buddyspot')return;const code=u.searchParams.get('code');history.replaceState(null,'',SP_REDIR());if(code&&SP.ver){try{await spToken({grant_type:'authorization_code',code,redirect_uri:SP_REDIR(),code_verifier:SP.ver});bubble('s','ספוטיפיי מחובר!')}catch(e){bubble('s','החיבור לספוטיפיי נכשל.')}}}
async function sp(path,method='GET'){if(!SP.ref)throw new Error('nosp');if(Date.now()>SP.exp)await spToken({grant_type:'refresh_token',refresh_token:SP.ref});const r=await fetch('https://api.spotify.com/v1/me/player'+path,{method,headers:{Authorization:'Bearer '+SP.tok}});if(r.status===204||r.status===202)return null;if(r.status===403)throw new Error('premium');return r.headers.get('content-type')?.includes('json')?r.json():null}
let lastSong='';async function spPoll(){if(!SP.ref||document.hidden)return;try{const j=await sp('/currently-playing');const on=!!(j&&j.is_playing&&j.item),key=on?j.item.id:'';if(key!==lastSong||!on){if(key!==lastSong){lastSong=key;sim('music',on?{on:1,title:j.item.name,artist:(j.item.artists||[]).map(a=>a.name).join(', ')}:{on:0})}}}catch(e){}}
setInterval(spPoll,9000);
async function ha(q){const r=await fetch(XC.haUrl.replace(/\/$/,'')+'/api/conversation/process',{method:'POST',headers:{Authorization:'Bearer '+XC.haTok,'Content-Type':'application/json'},body:JSON.stringify({text:q,language:'he'})});const j=await r.json();return j?.response?.speech?.plain?.speech||'בוצע.'}
function extras(Q){let m;
 if(/(?:מתי|באיזה שעה)\s+(?:נכנסת|נכנס|יוצאת|יוצא)\s+(?:ה)?(?:שבת|חג)|זמני שבת|כניסת שבת|הדלקת נרות/.test(Q))return{p:shabbatTxt()};
 if((m=Q.match(/^(?:תרשום|תרשמי|רשום|תכתוב|תכתבי)\s+(?:לי\s+)?פתק:?\s*(.+)|^פתק:?\s*(.+)/))){const t=(m[1]||m[2]).trim();(MEM[NK]=MEM[NK]||[]).push({t,at:Date.now()});saveM();renderMem();return{say:pick(['רשמתי פתק.','בפתקים. לא הולך לאיבוד.','רשום! תמצא'+g('','י')+' בהגדרות.']),mood:'focus'}}
 if(/(?:מה|תקריא|תגיד)\s+(?:ה)?פתקים|הפתקים שלי/.test(Q)){const n=(MEM[NK]||[]).slice(-3).map(x=>x.t);return{say:n.length?`הפתקים האחרונים: ${n.join('. ')}.`:'אין פתקים עדיין.'}}
 if(/(?:^|\s)(?:ת?קבע\S*|תכניס\S*|הכנס\S*|ת?וסיפ?\S*|הוסיפ?\S*|ת?רשו?ם\S*|שים|תשים\S*)\s.*(?:פגישה|ליומן|ביומן|תור)/.test(Q)||(/פגישה/.test(Q)&&/\sעם\s/.test(Q)&&/\d{1,2}(?::\d\d)?/.test(Q)&&!/(?:מתי|מה|איזה|הבאה)/.test(Q))){if(!XC.gUrl)return{say:NOG()};const M2=parseMeeting(Q);if(!M2)return{say:'באיזו שעה? למשל "תקבע לי מחר ב-10 פגישה עם דנה".'};
  return{p:gcall('addEvent',M2).then(()=>{const d=new Date(M2.start),td=new Date().toDateString()===d.toDateString(),tm=new Date(Date.now()+864e5).toDateString()===d.toDateString();return`קבעתי: ${M2.title}, ${td?'היום':tm?'מחר':'ביום '+DOW[d.getDay()]} ב-${hm(d)}.`}).catch(e=>{const m=String(e&&e.message||e);return /Failed to fetch|Load failed|NetworkError/i.test(m)?'לא הצלחתי להגיע לגוגל (חסימת גישה). בדקו שהגישה היא "כל אחד".':/bad key/.test(m)?'גוגל דחה את המפתח שלי.':/Tasks|Calendar|permission|authoriz|הרשא/i.test(m)?'חסרה הרשאה בסקריפט: '+m.slice(0,80):'היומן לא ענה: '+m.slice(0,80)}),mood:'happy'}}
 if(/(?:תעצור|עצור|תשתיק)\s+(?:את\s+)?(?:ה)?(?:שיר|מוזיקה)|^(?:פאוז|תעצור את זה)/.test(Q))return{p:sp('/pause','PUT').then(()=>{sim('music',{on:0});return'עצרתי.'}).catch(e=>e.message==='premium'?'לשליטה צריך ספוטיפיי פרימיום.':'ספוטיפיי לא מחובר.')};
 if(/(?:תמשיך|תפעיל|תנגן)\s+(?:את\s+)?(?:ה)?(?:שיר|מוזיקה)/.test(Q))return{p:sp('/play','PUT').then(()=>'ממשיכים!').catch(e=>e.message==='premium'?'לשליטה צריך ספוטיפיי פרימיום.':'ספוטיפיי לא מחובר.')};
 if(/(?:ה)?שיר הבא|תדלג|דלג/.test(Q))return{p:sp('/next','POST').then(()=>{setTimeout(spPoll,1500);return'הבא!'}).catch(e=>e.message==='premium'?'לשליטה צריך ספוטיפיי פרימיום.':'ספוטיפיי לא מחובר.')};
 if(/מה (?:מתנגן|השיר|שם השיר)/.test(Q))return{p:sp('/currently-playing').then(j=>j&&j.item?`${j.item.name}, של ${(j.item.artists||[]).map(a=>a.name).join(', ')}.`:'שום דבר לא מתנגן.').catch(()=>'ספוטיפיי לא מחובר.')};
 if(XC.haUrl&&XC.haTok&&/(?:תדליק|תכבה|תפתח|תסגור|תוריד|תעלה|תדליקי|תכבי)\s|מזגן|תריס|דוד|תאורה/.test(Q))return{p:ha(Q).catch(()=>'הבית החכם לא ענה.')};
 if(/(?:תדליק|תכבה|תדליקי|תכבי)\s.*(?:מזגן|אור|מנורה|דוד|תאורה)|(?:תפתח|תסגור)\s.*תריס/.test(Q))return{say:'בשביל זה צריך לחבר אותי ל-Home Assistant, בהגדרות בחיבורים.'};
 return null}
/* ---------- follow-ups: reminders, open tasks, "how was it?" ---------- */
function ask(text,yes,no,kind){pendingAsk={yes,no,kind,u:Date.now()+10*6e4};speak(text,{ask:true});sim('remind',{text,ms:6000})}
function answerAsk(q){const a=pendingAsk;pendingAsk=null;clearAsk();if(!a||Date.now()>a.u)return null;
 if(/^(?:כן|בטח|עשיתי|סיימתי|יופי|כן כן|ברור)/.test(q)){a.yes&&a.yes();if(a.kind==='task')setTimeout(()=>sim('victory'),900);return{say:pick(['יששש! אני גאה בך.',g('אלוף','אלופה')+'! מחקתי.']),mood:'excited'}}
 if(/^(?:לא|עוד לא|עדיין לא|אחר כך|אחכ)/.test(q)){a.no&&a.no();return{say:pick(['בסדר, אני אחכה. בשקט. כמעט.','אוקיי, אשאל שוב אחר כך.']),mood:'neutral'}}
 if(a.kind==='how'){a.yes&&a.yes(q);return{say:pick(['וואו, תודה שסיפרת! שמרתי.','אוווו. אני זוכר את זה עכשיו.']),mood:'love'}}
 return null}
function workHours(){const h=new Date().getHours();return h>=8&&h<19}
function tick(){const now=Date.now();
 for(const r of MEM.rem)if(!r.done&&r.at<=now){r.done=now;saveM();renderMem();const n=oname();ac();sim('remind',{text:r.t,ms:7000});speak(`${n?n+'! ':''}${pick(['הגיע הזמן','עכשיו','שניה שניה'])}: ${r.t}`);return}
 if(MEM.timer&&MEM.timer.at<=now){const T=MEM.timer;MEM.timer=null;saveM();sim('timerOff');sim('remind',{text:'',ms:6000});ac();speak(`דינג! עברו ${durTxt(T.total)}.`);return}
 if(talkU>now||turn||pendingAsk)return;
 {const d=new Date(),key=d.toDateString();if(d.getDay()===5&&d.getHours()>=10&&d.getHours()<15&&MEM.shabSaid!==key){MEM.shabSaid=key;saveM();shabbatTxt().then(t=>{if(!/לא הצלחתי|לא מצאתי/.test(t))speak(t)});return}}
 if(workHours())for(const t of MEM.tasks)if(!t.done&&t.nextAsk<=now&&t.asks<3){t.asks++;t.nextAsk=now+(t.asks===1?90:150)*6e4;saveM();ask(pick([`נו, ${DO(t.t)}... ${g('עשית','עשית')} כבר?`,`רק בודק: ${t.t}. בוצע?`,`${t.t}. כן או עוד לא?`]),()=>{t.done=Date.now();taskDoneRemote(t);saveM();renderMem()},null,'task');return}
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
.bv-log{display:flex;flex-direction:column;gap:6px;padding:10px 0;max-height:220px;overflow:auto}
.bv-b{max-width:85%;padding:8px 12px;border-radius:16px;font-size:16px;line-height:1.4;background:var(--card2,#221F29);align-self:flex-start}
.bv-b.bv-me{align-self:flex-end;background:var(--priS,rgba(130,112,255,.17));color:var(--priT,#BDB2FF)}
.bv-b.bv-sys{align-self:center;background:none;color:var(--dim,#A9A1B5);font-size:14px}
.bv-b .bv-ans{display:flex;gap:8px;margin-top:8px}.bv-b .bv-ans button{min-height:38px;padding:4px 14px;border-radius:20px;font-size:15px}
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
function bubble(cls,text,isAsk,vm){const log=$('bvLog');if(!log)return;const d=document.createElement('div');d.className='bv-b bv-'+({me:'me',s:'sys',b:'bot',v:'bot'}[cls]||'bot');d.textContent=text;
 if(isAsk){const a=document.createElement('div');a.className='bv-ans';a.innerHTML='<button type="button" data-bva="כן">כן</button><button type="button" data-bva="עוד לא">עוד לא</button>';d.appendChild(a)}
 if(vm){const a=document.createElement('div');a.className='bv-ans';const b=document.createElement('button');b.type='button';b.textContent='▶ להשמיע';b.onclick=()=>play(vm);a.appendChild(b);d.appendChild(a)}
 log.appendChild(d);while(log.children.length>40)log.firstChild.remove();log.scrollTop=log.scrollHeight;$('bvCard')&&($('bvCard').hidden=false)}
function clearAsk(){document.querySelectorAll('#bvLog .bv-ans [data-bva]').forEach(b=>b.parentNode.remove())}
const live=s=>{const l=$('bvLive');if(l)l.textContent=s?s+'…':''};
const setMic=on=>{const b=$('bvMic');if(b){b.classList.toggle('on',on);b.setAttribute('aria-label',on?'מקשיב, לחיצה לעצירה':'לדבר עם הבאדי')}};
const setRec=on=>{const b=$('bvRec');if(b){b.classList.toggle('on',on);b.textContent=on?'מקליט... נגיעה לעצירה':'הודעה קולית'}};
function buildHome(){const L=$('live');if(!L||$('bvMic'))return;
 const mic=document.createElement('button');mic.type='button';mic.id='bvMic';mic.className='bv-mic';mic.innerHTML=MIC;mic.setAttribute('aria-label','לדבר עם הבאדי');let mdT=0;mic.addEventListener('pointerdown',e=>{e.preventDefault();mdT=Date.now();listen()});mic.addEventListener('pointerup',()=>{if(turn&&Date.now()-mdT>700)stopListen()});mic.oncontextmenu=e=>e.preventDefault();L.appendChild(mic);
 const stage=L.closest('section');const sec=document.createElement('section');sec.className='blk';sec.setAttribute('aria-label','לדבר איתו');
 sec.innerHTML=`<div class="card bv-card" id="bvCard"><div class="bv-log" id="bvLog" aria-live="polite"></div><div class="bv-live" id="bvLive"></div>
 <form class="bv-row" id="bvForm"><input id="bvIn" enterkeyhint="send" autocomplete="off" placeholder="לכתוב לו משהו..." aria-label="לכתוב לבאדי"><button type="submit">שליחה</button></form>
 <div class="bv-row" style="padding-top:0"><button type="button" class="bv-rec" id="bvRec" style="flex:1">הודעה קולית</button><button type="button" id="bvFlip" aria-label="להפוך אותו">הפוך</button><button type="button" id="bvLift" aria-label="להרים אותו">להרים</button></div><div id="bvTo" hidden></div></div>`;
 stage.after(sec);
 $('bvForm').onsubmit=e=>{e.preventDefault();ac();const v=$('bvIn').value;$('bvIn').value='';handle(v)};
 const r=$('bvRec');let rdT=0,starting=false;r.addEventListener('pointerdown',async e=>{e.preventDefault();if(mr){recStop();return}if(starting)return;starting=true;rdT=Date.now();await recStart();starting=false;if(mr&&rdT<0)recStop()});r.addEventListener('pointerup',()=>{if(starting){if(Date.now()-rdT>700)rdT=-1;return}if(mr&&Date.now()-rdT>700)recStop()});r.oncontextmenu=e=>e.preventDefault();
 $('bvFlip').onclick=()=>{if(flipped)return;setFlip(true,false);setTimeout(()=>setFlip(false,false),2600)};
 let lifted=false,liftT=0;$('bvLift').onclick=()=>{lifted=!lifted;sim(lifted?'lift':'drop');$('bvLift').textContent=lifted?'להניח':'להרים';clearTimeout(liftT);if(lifted)liftT=setTimeout(()=>{if(lifted){lifted=false;$('bvLift').textContent='להרים'}},8000)};
 $('bvLog').addEventListener('click',e=>{const b=e.target.closest('[data-bva]');if(b)handle(b.dataset.bva)});
 bubble('s',`לוחצים על המיקרופון ומדברים, או כותבים. ${V.wake?`אפשר גם לקרוא לו בשם: "${bname()}".`:''}`)}
function buildSettings(){const root=$('meRoot');if(!root||$('s-voice'))return;const ul=root.querySelector('ul.glist');const helpLi=ul&&ul.querySelector('[data-page="s-help"]');
 const li=document.createElement('li');li.innerHTML='<button data-page="s-voice"><span class="gi">🎙️</span><span><b>קול, דיבור וזיכרון</b><small>איך הוא נשמע, מילת קריאה, מה הוא זוכר</small></span><span class="chev">‹</span></button>';
 if(helpLi)helpLi.closest('li').after(li);else if(ul)ul.appendChild(li);
 const anyPage=document.querySelector('section.page');const sec=document.createElement('section');sec.className='page';sec.id='s-voice';sec.dataset.title='קול, דיבור וזיכרון';sec.hidden=true;
 sec.innerHTML=`<div class="card">
 <div class="it col"><div class="lb">איך הוא מדבר<small>מלמול של יצור מרגיש הכי חי. קול אמיתי משתמש בקול העברי של הטלפון.</small></div><div class="seg" data-vk="style"><button data-v="creature">מלמול של יצור</button><button data-v="voice">קול אמיתי</button><button data-v="text">רק כתוביות</button></div></div>
 <div class="it col" id="bvVoiceRow"><div class="lb">הקול</div><select id="bvVoice" style="margin-top:8px;width:100%;min-height:46px;border-radius:14px;background:var(--bg);color:var(--ink);border:1px solid var(--line);font:inherit;padding:0 10px"></select></div>
 <div class="it col"><div class="lb">גובה הקול</div><input class="bv-sl" type="range" min="0.6" max="2" step="0.05" data-vr="pitch" aria-label="גובה הקול"></div>
 <div class="it col"><div class="lb">מהירות</div><input class="bv-sl" type="range" min="0.7" max="1.5" step="0.05" data-vr="rate" aria-label="מהירות"></div>
 <div class="it col"><div class="lb">סגנון דיבור</div><div class="seg" data-vk="tone"><button data-v="playful">שובב</button><button data-v="calm">רגוע ומתוק</button><button data-v="drama">דרמטי</button></div></div>
 <div class="it"><button type="button" id="bvTest" style="flex:1">לשמוע דוגמה</button></div>
 </div>
 <h2>שמיעה ותנועה</h2><div class="card">
 <div class="it"><label for="bvWake">לקרוא לו בשם<small>אומרים את השם שלו והוא מקשיב. בטלפון זה עובד רק כשהאפליקציה פתוחה, ובמכשיר זה רץ על השבב עצמו.</small></label><input class="tg" type="checkbox" id="bvWake"></div>
 <div class="it"><label for="bvFlipT">נבהל כשהופכים אותו<small>במכשיר זה עובד עם חיישן התנועה. בטלפון הופכים את הטלפון או לוחצים "הפוך".</small></label><input class="tg" type="checkbox" id="bvFlipT"></div>
 </div>
 <h2>מוח (לא חובה)</h2><div class="card">
 <div class="it col"><div class="lb">מפתח Gemini חינמי<small>בלי מפתח הוא מבין תזכורות, משימות, זיכרון, מזג אוויר, יומן ושעה. עם מפתח הוא משוחח על הכל. יוצרים מפתח בחינם ב-<a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener" style="color:var(--priT)">Google AI Studio</a>. המפתח נשמר רק בטלפון הזה.</small></div>
 <input id="bvKey" type="password" autocomplete="off" placeholder="AIza..." style="margin-top:8px;width:100%;min-height:46px;border-radius:14px;background:var(--bg);color:var(--ink);border:1px solid var(--line);font:inherit;padding:0 12px" aria-label="מפתח Gemini"></div>
 </div>
 <h2>חיבורים</h2><div class="card">
 <div class="it col"><div class="lb">גוגל: משימות ופגישות<small>המשימות שאומרים לו מסתנכרנות עם Google Tasks, ו"תקבע לי פגישה..." נכנס ליומן. מגדירים פעם אחת, לפי ההוראות בצ'אט עם Claude. מדביקים כאן את כתובת ה-Web app.</small></div>
  <input id="bvGUrl" data-xc="gUrl" type="url" placeholder="https://script.google.com/macros/s/.../exec" class="bv-inp" aria-label="כתובת הגשר לגוגל"><button type="button" id="bvGTest" style="margin-top:8px;width:100%">בדיקת חיבור לגוגל</button><div id="bvGRes" class="bv-lbl" style="margin-top:6px;direction:ltr;text-align:start;word-break:break-all"></div></div>
 <div class="it col"><div class="lb">ספוטיפיי<small>הוא מתנועע לקצב ומראה מה מתנגן. "השיר הבא" ו"תעצור" עובדים רק עם פרימיום.</small></div>
  <input data-xc="spId" type="text" placeholder="Client ID" class="bv-inp" aria-label="Client ID של ספוטיפיי"><button type="button" id="bvSp" style="margin-top:8px;width:100%"></button></div>
 <div class="it col"><div class="lb">בית חכם (Home Assistant)<small>"תדליק את המזגן" עובר ל-Home Assistant שלך.</small></div>
  <input data-xc="haUrl" type="url" placeholder="https://xxxx.ui.nabu.casa" class="bv-inp" aria-label="כתובת Home Assistant"><input data-xc="haTok" type="password" placeholder="Long-lived access token" class="bv-inp" aria-label="טוקן Home Assistant"></div>
 <p class="note" style="margin:8px 0 12px">זמני שבת: שואלים "מתי נכנסת שבת", וביום שישי הוא אומר את זה לבד. לפי העיר שבהגדרות.</p></div>
 <h2>מה הוא זוכר</h2><div class="card bv-mem" id="bvMem"></div><p class="note" style="opacity:.6;margin:10px 0">גרסת קול: ${BV_VER}</p>`;
 (anyPage?anyPage.parentNode:document.body).appendChild(sec);
 sec.addEventListener('click',e=>{const b=e.target.closest('.seg[data-vk] button');if(b){V[b.parentNode.dataset.vk]=b.dataset.v;saveV();syncSet();return}
  const d=e.target.closest('[data-bvdel]');if(d){const[k,i]=d.dataset.bvdel.split(':');if(k==='all'){if(confirmAll())MEM={facts:[],tasks:[],rem:[],log:[],notes:[],seenV:MEM.seenV,aiHint:0}}else MEM[k].splice(+i,1);saveM();renderMem()}
  const dn=e.target.closest('[data-bvdone]');if(dn){const t=MEM.tasks[+dn.dataset.bvdone];if(t){t.done=Date.now();taskDoneRemote(t);saveM();renderMem();sim('victory')}}});
 sec.querySelectorAll('[data-vr]').forEach(r=>{r.oninput=()=>{V[r.dataset.vr]=+r.value;saveV()}});
 $('bvVoice').onchange=e=>{V.voice=e.target.value;saveV()};
 $('bvTest').onclick=()=>{ac();const n=oname();speak(pick([`היי${n?' '+n:''}! ככה אני נשמע.`,'שלום! אני הג\'לי הכי מדבר במשרד.']))};
 $('bvWake').onchange=e=>{V.wake=e.target.checked;saveV();if(V.wake)startWake();else stopWake()};
 $('bvFlipT').onchange=e=>{V.flip=e.target.checked;saveV();if(V.flip)askMotion()};
 $('bvKey').onchange=e=>{V.key=e.target.value.trim();saveV()};
 sec.querySelectorAll('[data-xc]').forEach(i=>{i.value=XC[i.dataset.xc]||'';i.oninput=()=>{XC[i.dataset.xc]=i.value.trim();saveX()};i.onchange=()=>{XC[i.dataset.xc]=i.value.trim();if(i.dataset.xc==='gUrl'){const f=fixG(XC.gUrl);if(!f.bad){XC.gUrl=f.u;i.value=f.u}}saveX();if(i.dataset.xc.startsWith('g'))syncTasks();spBtn()}});
 $('bvGTest').onclick=async()=>{const o=$('bvGRes');o.textContent='בודק...';{const iv=$('bvGUrl').value.trim();if(iv&&iv!==XC.gUrl){XC.gUrl=iv;saveX()}}const f=fixG(XC.gUrl);if(!XC.gUrl){o.textContent='אין כתובת.';return}if(f.bad){o.textContent='זו לא כתובת של סקריפט: '+String(XC.gUrl).slice(0,60);return}XC.gUrl=f.u;saveX();$('bvGUrl').value=f.u;const u=f.u;
  try{const g=await fetch(u);o.textContent='GET '+g.status+': '+(await g.text()).slice(0,120)}catch(e){o.textContent='GET נכשל: '+e.message;return}
  try{const j=await gcall('tasks');o.textContent+=' | משימות: '+(j.tasks||[]).length+' ✓'}catch(e){o.textContent+=' | POST: '+e.message}};
 $('bvSp').onclick=()=>{if(SP.ref){SP={tok:'',ref:'',exp:0,ver:''};saveSP();sim('music',{on:0});spBtn()}else spLogin()};spBtn();
 if('speechSynthesis'in window)speechSynthesis.onvoiceschanged=fillVoices;fillVoices();syncSet();renderMem()}
function spBtn(){const b=$('bvSp');if(b)b.textContent=SP.ref?'ספוטיפיי מחובר. לחיצה לניתוק':'חיבור לספוטיפיי'}
let armed=0;function confirmAll(){if(Date.now()-armed<4000)return true;armed=Date.now();const b=document.querySelector('[data-bvdel="all:0"]');if(b)b.textContent='ללחוץ שוב כדי למחוק';return false}
function fillVoices(){const s=$('bvVoice');if(!s)return;const vs=heVoices();s.innerHTML=vs.length?vs.map(v=>`<option value="${esc(v.voiceURI)}">${esc(v.name)}</option>`).join(''):'<option value="">קול עברי של הטלפון</option>';if(V.voice)s.value=V.voice}
function syncSet(){const sec=$('s-voice');if(!sec)return;sec.querySelectorAll('.seg[data-vk]').forEach(sg=>sg.querySelectorAll('button').forEach(b=>b.classList.toggle('on',V[sg.dataset.vk]===b.dataset.v)));
 sec.querySelectorAll('[data-vr]').forEach(r=>r.value=V[r.dataset.vr]);$('bvWake').checked=!!V.wake;$('bvFlipT').checked=!!V.flip;$('bvKey').value=V.key||'';$('bvVoiceRow').hidden=V.style!=='voice';if(!SR)$('bvWake').disabled=true}
function renderMem(){const b=$('bvMem');if(!b)return;const li=(k,i,t,extra='')=>`<li><span>${esc(t)}</span><span style="display:flex;gap:6px">${extra}<button type="button" data-bvdel="${k}:${i}" aria-label="מחיקה">מחיקה</button></span></li>`;
 const F=MEM.facts.map((f,i)=>li('facts',i,you(f.t))).reverse(),T=MEM.tasks.map((t,i)=>t.done?'':li('tasks',i,t.t,`<button type="button" data-bvdone="${i}">בוצע</button>`)).filter(Boolean),R=MEM.rem.map((r,i)=>r.done?'':li('rem',i,`${hm(new Date(r.at))}: ${r.t}`)).filter(Boolean);
 b.innerHTML=`<h3>דברים שסיפרת לו</h3><ul>${F.join('')||'<li><span>עוד כלום. אומרים לו "תזכור ש..."</span></li>'}</ul><h3>משימות פתוחות</h3><ul>${T.join('')||'<li><span>אין. אומרים לו "תזכיר לי ל..."</span></li>'}</ul><h3>תזכורות</h3><ul>${R.join('')||'<li><span>אין. אומרים לו "תזכיר לי ב-14:00 ל..."</span></li>'}</ul><h3>פתקים</h3><ul>${(MEM.notes||[]).map((x,i)=>li('notes',i,x.t)).reverse().join('')||'<li><span>אין. אומרים לו "תרשום פתק: ..."</span></li>'}</ul>${(MEM.notes||[]).length?`<div class="it"><a class="btnlink" style="flex:1;text-align:center" href="mailto:?subject=${encodeURIComponent('פתקים מהבאדי')}&body=${encodeURIComponent(MEM.notes.map(x=>'- '+x.t).join('\n'))}">לשלוח את הפתקים אליי במייל</a></div>`:''}<div class="it"><button type="button" data-bvdel="all:0" style="flex:1">למחוק את כל הזיכרון</button></div>`}
const CSSOK=(()=>{const s=document.createElement('style');s.textContent=CSS;document.head.appendChild(s);return 1})();
async function selfUpdate(){if(BV_VER==='dev')return;try{const t=await (await fetch('./?u='+Date.now(),{cache:'no-store'})).text();const v=(t.match(/voice\.js\?v=(\w+)/)||[])[1];if(v&&v!==BV_VER){const k='bvUpd_'+v;if(sessionStorage.getItem(k))return;sessionStorage.setItem(k,'1');try{const ks=await caches.keys();await Promise.all(ks.map(x=>caches.delete(x)))}catch(e){}try{const rg=await navigator.serviceWorker?.getRegistration();await rg?.update()}catch(e){}location.reload()}}catch(e){}}
function init(){setTimeout(selfUpdate,2500);spCatch();setTimeout(syncTasks,5000);setInterval(syncTasks,10*6e4);setTimeout(spPoll,4000);buildHome();buildSettings();restartWake();setTimeout(checkIncoming,1500);setTimeout(tick,4000);setTimeout(()=>{if(MEM.timer&&MEM.timer.at>Date.now())sim('timer',{ms:MEM.timer.at-Date.now(),total:MEM.timer.total});weather().catch(()=>{})},3500);setInterval(()=>weather().catch(()=>{}),36e5)}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else setTimeout(init,0);
window.BuddyVoice={handle,listen,speak,setFlip,mem:()=>MEM,settings:()=>V,local,tick,_sim:sim};
})();
