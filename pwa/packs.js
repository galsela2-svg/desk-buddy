/* Packages (Gal 2026-12-22): "איפה החבילה שלי?" answered from the owner's own mail (Israel Post, Temu, couriers, shops),
   plus a small quiet parcel on Pikoro's screen while something waits for pickup or arrives today. He never talks about it on his own.
   Mail comes through the Google bridge op 'mail' (shared/google-bridge.gs). A bridge that knows full:1 returns the text (place + shelf number);
   an older bridge ignores it, so there the state is learned by searching for the post's fixed phrases instead.
   The rules are mirrored in brain/packs.py (the round screen asks the server): change both, tools/packs_test.sh checks that they agree. */
(function(){
const DAY=864e5,KEY='buddyPacks1';
const Q='newer_than:45d -category:promotions -from:wolt {from:postil.co.il from:israelpost.co.il from:gaashwd.com from:ydm.co.il from:chita-il.com from:orders.temu.com from:hfd.co.il subject:משלוח subject:חבילה subject:החבילה subject:נשלחה subject:shipped subject:delivered subject:"out for delivery" subject:package subject:parcel subject:tracking}';
const POSTQ=[['{"בדרכו לארץ" "בדרכו לישראל"}','בדרכו לארץ'],['"הגיע לארץ"','הגיע לארץ'],['"ממתין"','ממתין'],['"תודה שאספת"','תודה שאספת']];
/* first match wins; Israel Post's "on its way" mail also mentions pickup points, so the order matters */
const ST=[
 ['done',/תודה שאספת|נמסרה? בהצלחה|נמסרה? ל(?:ידי|ך|יעד)|(?:המשלוח|החבילה|[A-Z]{2,3}\d{8,12}[A-Z0-9]{0,2}) נאס(?:ף|פה)|(?:was|been|were) delivered|order delivered|package delivered|^\s*delivered\b/i],
 ['ret',/הוחזרה? (?:מנקוד|לשולח|אל השולח)|returned to (?:the )?sender/i],
 ['wait',/ממתי(?:ן|נה) (?:לך )?ב|ממתין$|מחכה לך ב|עדיין לא אספת|לא נאס(?:ף|פה)|ניתן לאסוף|מוכ(?:ן|נה) לאיסוף|waiting (?:for you|for pick|to be picked)|ready for pick ?-?up/i],
 ['out',/out[- ]for[- ]delivery|צפוי להגיע אליך (?:במהלך )?היום|שליח.{0,60}בדרך אליך|יצאה? לחלוקה/i],
 ['il',/הגיעה? ל(?:ארץ|ישראל)|cleared customs|נסרקה? לחברת ההפצה/i],
 ['way',/בדרכ[וה] ל(?:ארץ|ישראל)/],
 ['ship',/נשלחה|יצאה? לדרך|(?:has|have) (?:been )?shipped|order shipped|^\s*shipped\b|(?:is )?on (?:its|the) way/i]];
/* days until a state with no news stops being shown (couriers do not always send a last mail) */
const KEEP={wait:21,out:2,il:25,way:45,ship:16,ret:10};
const SHOPS=[['Temu',/temu|טמו/i],['AliExpress',/ali ?express|עלי ?אקספרס|אלי ?אקספרס/i],['Amazon',/amazon|אמזון/i],['Shein',/shein|שיין/i],['iHerb',/iherb|אייהרב/i],['eBay',/ebay|איביי/i],['Next',/\bnext\b|נקסט/i]];
const CARRIER=/israel ?post|postil|דואר ישראל|gaash|ydm|cheetah|chita|hfd|dhl|ups|fedex|no-?reply|admin@/i;
const clean=s=>String(s||'').replace(/https?:\/\/\S+/g,' ').replace(/[\u00ad\u034f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g,'').replace(/[<>\[\]()®]/g,' ').replace(/(?:\?\s+){3,}/g,' ').replace(/\s+/g,' ').trim();
function ids(t){const L=[];const add=x=>{if(x&&!L.includes(x))L.push(x)};
 for(const m of t.matchAll(/\b[A-Z]{2,3}\d{8,12}[A-Z0-9]{0,2}\b/g))add(m[0]);
 for(const m of t.matchAll(/\bPO-\d{3}-\d{10,}\b/g))add(m[0]);
 for(const m of t.matchAll(/\b\d{3}-\d{7}-\d{7}\b/g))add(m[0]);
 for(const m of t.matchAll(/#(\d{3,10})\b/g))add('#'+m[1]);
 for(const m of t.matchAll(/שמספר[הו] (\d{6,12})/g))add(m[1]);
 return L}
function one(m){const sub=clean(m.sub),raw=clean(m.txt!=null?m.txt:m.snip),t=sub+' \n '+raw;
 if(!/משלוח|חביל|הזמנ|package|parcel|order|shipment|delivery/i.test(t))return null;
 let st='';for(const[k,re]of ST)if(re.test(sub)||re.test(raw)){st=k;break}
 if(!st)return null;
 const o={ids:ids(t),st,at:+m.at||0,from:clean(m.from),shop:''};
 const sh=SHOPS.find(s=>s[1].test(o.from+' '+t));if(sh)o.shop=sh[0];else if(o.from&&!CARRIER.test(o.from))o.shop=o.from.slice(0,30);
 if(st==='wait'){const p=raw.match(/ממתי(?:ן|נה) (?:לך )?ב\s*(.{2,110}?)(?:\.(?:\s|$)|\s+למידע|\s+לתשומת|\s+לחץ|$)/);
  if(p){const a=p[1].split(/\s*בית עסק\s*/);o.place=a[0].trim();if(a[1])o.addr=a[1].replace(/^רחוב\s+/,'').trim()}
  const s=raw.match(/\b[A-Z]{2,3}\d{8,12}[A-Z0-9]{0,2}\s+([א-ת]['׳]?\s?\d{1,5}|\d{1,6})\s+ש?נשלח/);if(s)o.shelf=s[1]}
 return o}
/* mails -> packages: mails that share a number are one package, the newest mail decides where it is */
function parse(mails,now,gone,fin){now=now||Date.now();gone=gone||{};
 const E=(mails||[]).map(one).filter(Boolean).sort((a,b)=>a.at-b.at),P=[];
 for(const e of E){
  if(!e.ids.length){/* a courier mail with no number: only good for closing or updating what the same sender already said */
   const same=P.filter(p=>p.froms.includes(e.from)&&p.st!=='done'&&e.at-p.at<14*DAY);
   if(e.st==='done'){same.forEach(p=>{p.st='done';p.at=e.at});continue}
   if(!same.length&&e.st==='out')P.push({...e,ids:['@'+e.at],froms:[e.from]});else if(same.length===1){same[0].st=e.st;same[0].at=e.at}
   continue}
  if(e.st==='wait')e.since=e.at;
  const hit=P.filter(p=>p.ids.some(i=>e.ids.includes(i)));let p=hit[0];
  if(!p){P.push({...e,froms:[e.from]});continue}
  for(const h of hit.slice(1)){h.ids.forEach(i=>p.ids.includes(i)||p.ids.push(i));h.froms.forEach(f=>p.froms.includes(f)||p.froms.push(f));if(!p.shop)p.shop=h.shop;P.splice(P.indexOf(h),1)}
  e.ids.forEach(i=>p.ids.includes(i)||p.ids.push(i));if(!p.froms.includes(e.from))p.froms.push(e.from);
  if(p.st==='done'&&e.st!=='done')continue; /* "how was it?" mails after the delivery */
  if(e.st==='wait')p.since=p.st==='wait'&&p.since||e.at;/* reminders keep the first day */
  p.st=e.st;p.at=e.at;for(const k of['place','addr','shelf'])if(e[k])p[k]=e[k];if(e.shop&&!p.shop)p.shop=e.shop}
 if(fin)for(const p of P)if(p.st==='done')for(const i of p.ids)fin[i]=p.at;
 const ORD=['wait','out','il','way','ship','ret'];
 return P.filter(p=>p.st!=='done'&&now-p.at<KEEP[p.st]*DAY&&!p.ids.some(i=>gone[i]>=p.at)).map(p=>({id:p.ids[0]||'',ids:p.ids,st:p.st,at:p.at,shop:p.shop||'',place:p.place||'',addr:p.addr||'',shelf:p.shelf||'',since:p.st==='wait'?p.since||p.at:0}))
  .sort((a,b)=>ORD.indexOf(a.st)-ORD.indexOf(b.st)||b.at-a.at)}
const dm=t=>{const d=new Date(t);return d.getDate()+'/'+(d.getMonth()+1)};
const sameDay=(a,b)=>new Date(a).toDateString()===new Date(b).toDateString();
const many=(L,one,two,n)=>L.length===1?one:L.length===2?two:L.length+' '+n;
const of=p=>p.shop?' מ'+(/^[א-ת]/.test(p.shop)?'':'-')+p.shop:'';
function say(L,now){now=now||Date.now();if(!L.length)return'לפי המיילים, אין כרגע חבילות בדרך.';
 const by=k=>L.filter(p=>p.st===k),out=[],W=by('wait');
 W.slice(0,3).forEach((p,i)=>out.push((i?'עוד חבילה':'חבילה')+of(p)+' מחכה לך'+(p.place?' ב'+p.place+(p.addr?', '+p.addr:''):' לאיסוף')+(trip(p).min?', '+trip(p).min+' דקות נסיעה מ'+home():'')+(p.shelf?'. המספר שלה: '+p.shelf:'')));
 if(W.length>3)out.push('ועוד '+(W.length-3)+' מחכות לאיסוף');
 for(const p of by('out'))out.push('חבילה'+of(p)+(sameDay(p.at,now)?' אמורה להגיע היום עם שליח':' יצאה עם שליח ב-'+dm(p.at)));
 const I=by('il'),A=by('way');
 if(I.length)out.push(many(I,'חבילה אחת','שתי חבילות','חבילות')+' כבר בארץ ובדרך אליך');
 if(A.length)out.push(many(A,'חבילה אחת','שתי חבילות','חבילות')+' עוד בדרך מחו״ל');
 for(const p of by('ship').slice(0,2))out.push('הזמנה'+of(p)+' נשלחה ב-'+dm(p.at));
 for(const p of by('ret').slice(0,1))out.push('חבילה'+of(p)+' הוחזרה מנקודת האיסוף');
 return out.join('. ')+'.'}

let H=null,C={at:0,list:[],old:0},busy=null;try{C=Object.assign(C,JSON.parse(localStorage.getItem(KEY)||'{}'))}catch(e){}
/* collected packages {number: time}. Kept here, in the memory (the server brain reads it there), and shared between this buddy's own screens
   through docs coll 'packdone' (encrypted with the vault key, so friends in the group can't read it) */
const DK='buddyPackDone1',LJ=(k,d)=>{try{return JSON.parse(localStorage.getItem(k)||'')||d}catch(e){return d}};
let DONE=LJ(DK,{});
function gone(){const o={...DONE};let m={};try{m=H.mem().packDone||{}}catch(e){}for(const s of[m,LJ('buddyMem1',{}).packDone||{}])for(const i in s)o[i]=Math.max(o[i]||0,+s[i]||0);return o}
function merge(add){let ch=false;for(const i in add)if((+add[i]||0)>(DONE[i]||0)&&Date.now()-add[i]<60*DAY){DONE[i]=+add[i];ch=true}
 for(const i in DONE)if(Date.now()-DONE[i]>60*DAY)delete DONE[i];if(!ch)return false;
 try{localStorage.setItem(DK,JSON.stringify(DONE))}catch(e){}
 if(!window.BuddyScreen)try{const m=H.mem();m.packDone={...(m.packDone||{}),...DONE};H.save()}catch(e){} /* a buddy screen's memory comes from the phone, not the other way */
 push();return true}
function collect(L,at){const o={};for(const p of L)for(const i of p.ids)o[i]=at||Date.now();if(merge(o))share(true)}
function ctx(){const S=window.BuddyScreen;if(S&&S.paired&&S.client)return{c:S.client,g:S.paired.grp,b:S.paired.bid};const B=window.BuddyServer;return B&&B.state==='on'&&B.client&&B.group?{c:B.client,g:B.group,b:localStorage.getItem('buddyId1')}:null}
const b64=u=>btoa(String.fromCharCode(...new Uint8Array(u))),un=t=>Uint8Array.from(atob(String(t).replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
async function share(write){try{const x=ctx(),vk=localStorage.getItem('buddyVaultK1');if(!x||!x.b||!vk||!window.crypto||!crypto.subtle)return;
 const k=await crypto.subtle.importKey('raw',un(vk),'AES-GCM',false,['encrypt','decrypt']);
 if(write){const u=(await x.c.auth.getSession()).data.session.user.id,iv=crypto.getRandomValues(new Uint8Array(12)),at=Date.now(),ct=await crypto.subtle.encrypt({name:'AES-GCM',iv},k,new TextEncoder().encode(JSON.stringify(DONE)));
  await x.c.from('docs').upsert({grp:x.g,coll:'packdone',id:x.b+'_'+u,data:{iv:b64(iv),ct:b64(ct),at},at,created_by:u,updated_at:new Date().toISOString()});return}
 const r=await x.c.from('docs').select('data').eq('grp',x.g).eq('coll','packdone').like('id',x.b+'_%');
 for(const d of r.data||[])try{merge(JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:un(d.data.iv)},k,un(d.data.ct)))))}catch(e){}}catch(e){}}
/* SMS (Gal 2026-12-22): "you collected the package" takes the parcel away. From an iPhone automation through pwa/otp.js: [{t,from,at}].
   With a number: that package. Without one: only when a single package is waiting, so a wrong one never disappears. */
let SMS=[];
function sms(L){if(Array.isArray(L))SMS=L;if(!H)return;let seen=+localStorage.getItem('buddyPackSms1')||0;
 for(const m of SMS.slice().sort((a,b)=>a.at-b.at)){if(!(m.at>seen))continue;const e=one({from:m.from,sub:'',txt:m.t,at:m.at});
  if(e&&e.st==='done'){if(e.ids.length)collect([e],m.at);else{if(C.at<m.at){sync(0).then(()=>sms(),()=>{});return}const W=now().filter(p=>(p.st==='wait'||p.st==='out')&&p.at<=m.at);if(W.length===1)collect(W,m.at)}}
  seen=m.at;try{localStorage.setItem('buddyPackSms1',String(seen))}catch(e){}}}
/* the ring button on the big package screen */
if(window.addEventListener)window.addEventListener('message',e=>{const f=document.getElementById('simFrame');if(!f||e.source!==f.contentWindow||!e.data||e.data.buddy!=='packs'||e.data.k!=='got')return;collect(now().filter(p=>p.ids.includes(e.data.id)))});
/* what matters right now: the kept list, minus what was collected or went stale since the last read */
function now(){const n=Date.now(),G=gone();return(C.list||[]).filter(p=>n-p.at<KEEP[p.st]*DAY&&!p.ids.some(i=>G[i]>=p.at))}
/* driving time from home (the city in the settings) to the pickup place: bridge op 'drive', asked once per address and kept.
   A failure is asked again after 20 minutes; an older bridge doesn't know the op and then the line is simply not shown. */
const TK='buddyPackTrip1';let TRIP=LJ(TK,{}),tbusy=0;
const home=()=>String(H&&H.home&&H.home()||'קבוצת יבנה').trim(),dest=p=>p.addr||p.place||'',tkey=p=>home()+'|'+dest(p);
const trip=p=>{const t=p.st==='wait'&&dest(p)&&TRIP[tkey(p)];return t&&t.min>0?{min:t.min,home:home()}:{}};
async function drive(){if(tbusy||!H||!H.ok())return;const n=Date.now(),p=now().filter(p=>p.st==='wait'&&dest(p)).slice(0,5).find(p=>{const t=TRIP[tkey(p)];return!t||(!t.min&&n-t.at>20*6e4)});if(!p)return;
 tbusy=1;const k=tkey(p);let min=0;try{min=+(await H.gcall('drive',{from:home(),to:dest(p)})).min||0}catch(e){}
 for(const i in TRIP)if(n-TRIP[i].at>60*DAY)delete TRIP[i];TRIP[k]={min,at:n};try{localStorage.setItem(TK,JSON.stringify(TRIP))}catch(e){}tbusy=0;push()}
/* Gal 2026-12-22: a package that waits for pickup is also a task (MEM.tasks + Google Tasks). "אספתי" (button, voice, SMS, thank-you mail) closes the
   task, and closing the task takes the parcel away. Several devices share one Google list, so a task is recognised by its title too, the list is
   read again right before adding, and an extra copy is closed. asks:3 = he never nags about it. A buddy screen only closes, the app adds. */
const PT='buddyPackTask1';let PTASK=LJ(PT,{}),tkBusy=0,tkReady=0,tkMore=0;const closed={};
const title=p=>('לאסוף חבילה'+(p.place?' מ'+p.place:of(p))+(p.shelf?', מספר '+p.shelf:p.id?', משלוח '+p.id:'')).slice(0,180);
function memTasks(){const M=H.mem();if(window.BuddyScreen){const L=LJ('buddyMem1',{}).tasks;if(Array.isArray(L))M.tasks=L}return M.tasks||(M.tasks=[])}
const mine=(p,L)=>L.filter(t=>t&&!t.dup&&((t.pk&&p.ids.includes(t.pk))||t.t===title(p))&&(!t.done||t.done>=(p.since||p.at)));
function shut(t,dup){t.done=Date.now();if(dup)t.dup=1;if(t.gid&&!closed[t.gid]){closed[t.gid]=1;H.gcall('doneTask',{id:t.gid}).catch(()=>{delete closed[t.gid]})}}
async function tasks(){if(!H||!H.syncTasks||!H.ok())return;if(tkBusy){tkMore=1;return}tkBusy=1;let ch=false;
 try{const G=gone();
  /* collected: close its task */
  for(const t of memTasks())if(t&&!t.done&&t.pk&&(t.pks||[t.pk]).some(i=>G[i]>=(t.pat||t.at))){shut(t);ch=true}
  for(const p of now().filter(p=>p.st==='wait')){let T=mine(p,memTasks()),open=T.filter(t=>!t.done);
   if(!T.length&&!PTASK[p.id]&&tkReady&&!C.old&&!window.BuddyScreen){if(!await H.syncTasks())break;if(!now().some(q=>q.id===p.id))continue;
    T=mine(p,memTasks());open=T.filter(t=>!t.done);
    if(!T.length){const j=await H.gcall('addTask',{title:title(p)}),t={id:'p'+Date.now(),gid:j.id,gat:Date.now(),t:title(p),at:Date.now(),nextAsk:0,asks:3,done:0};if(!memTasks().some(x=>x.gid===j.id))memTasks().push(t);T=mine(p,memTasks());open=T.filter(t=>!t.done);ch=true}}
   if(T.length&&!PTASK[p.id]){PTASK[p.id]=Date.now();for(const i in PTASK)if(Date.now()-PTASK[i]>90*DAY)delete PTASK[i];try{localStorage.setItem(PT,JSON.stringify(PTASK))}catch(e){}}
   for(const t of open)if(!t.pk||t.asks<3){t.pk=p.id;t.pks=p.ids;t.pat=p.since||p.at;t.asks=3;ch=true}
   if(open.length>1&&open.every(t=>t.gid)){open.sort((a,b)=>a.gid<b.gid?-1:1).slice(1).forEach(t=>shut(t,1));ch=true}
   /* the task was closed (in the list, by voice or in Google Tasks): the package was collected */
   if(T.length&&!open.length)collect([p])}
 }catch(e){}finally{tkBusy=0}
 if(ch){H.save();try{H.renderTasks&&H.renderTasks()}catch(e){}}
 if(tkMore){tkMore=0;setTimeout(tasks,50)}}
function push(){if(!H)return;const n=Date.now();H.sim('packs',{list:now().filter(p=>p.st==='wait'||(p.st==='out'&&sameDay(p.at,n))).slice(0,9).map(p=>({st:p.st,shop:p.shop,place:p.place,addr:p.addr,shelf:p.shelf,since:p.st==='wait'?p.since||p.at:0,id:p.id,...trip(p)}))});drive();tasks()}
async function read(){const j=await H.gcall('mail',{q:Q,n:40,full:1});let M=j.mail||[],old=M.length>0&&M.every(m=>m.txt==null);
 if(old)for(const[q,t]of POSTQ){const k=await H.gcall('mail',{q:'from:postil.co.il newer_than:45d '+q,n:25});M=M.concat((k.mail||[]).map(m=>({...m,txt:t})))}
 const fin={};C={at:Date.now(),list:parse(M,Date.now(),gone(),fin),old:old?1:0};try{localStorage.setItem(KEY,JSON.stringify(C))}catch(e){}if(!merge(fin))push();return now()}
function sync(maxAge){if(!H||!H.ok())return Promise.resolve(now());if(Date.now()-C.at<maxAge)return Promise.resolve(now());return busy||(busy=read().finally(()=>{busy=null}))}
const WORD='(?:ה?חביל(?:ה|ות)|ה?משלוח(?:ים)?)';
function handle(q){const t=String(q||'').replace(/[״"'׳?!.,]/g,' ').replace(/\s+/g,' ').trim();
 if(!new RegExp('(?:^|\\s)'+WORD+'(?:\\s|$)').test(t))return null;
 if(new RegExp('^(?:כבר )?(?:אספתי|לקחתי|קיבלתי) (?:כבר )?(?:את )?(?:כל )?'+WORD).test(t)){const W=now().filter(p=>p.st==='wait'||p.st==='out');if(!W.length)return{say:'יופי! לא חיכתה לי ברשימה חבילה, אבל אני שמח.',mood:'happy'};
  if(W.length>1&&!/חבילות|משלוחים/.test(t)){const hit=W.filter(p=>(p.place&&t.includes(p.place))||(p.shop&&(SHOPS.find(s=>s[0]===p.shop)||[0,{test:()=>t.includes(p.shop)}])[1].test(t)));if(hit.length!==1)return{say:'איזו מהן? '+W.slice(0,3).map(p=>p.place||p.shop||p.id).join(', או ')+'? ואם את כולן: "אספתי את החבילות".',mood:'focus'};W.splice(0,W.length,...hit)}
  collect(W);return{say:'מעולה, הורדתי את הסימן. מה היה בפנים?',mood:'excited'}}
 if(/^(?:תזכיר|תוסיף|תרשום|תקבע|תשלח|תזמין|תחפש|תכתוב|תמחק|תזיז)|פגישה|משימה|תזכורת|כמה עולה|מחיר/.test(t))return null;
 if(!/איפה|היכן|מתי|מה עם|מה קורה|מה המצב|מה מצב|סטטוס|יש לי|יש לנו|יש חביל|הגיע|תגיע|יגיע|מחכ|ממתינ|בדרך|לאסוף|כמה|אילו|איזה|תבדוק/.test(t))return null;
 if(!H||!H.ok())return{say:H?H.no():'',mood:'focus'};
 return{mood:'focus',p:sync(10*6e4).then(L=>{const s=SHOPS.find(x=>x[1].test(t)),F=s?L.filter(p=>p.shop===s[0]):L;
   return(s&&!F.length?'לא מצאתי במיילים חבילה פתוחה מ-'+s[0]+'. ':'')+(s&&!F.length&&!L.length?'':say(F.length?F:L))+(C.old&&L.some(p=>p.st==='wait'&&!p.place)?' איפה בדיוק? את זה אדע אחרי עדכון החיבור לגוגל.':'')})
  .catch(e=>{const m=String(e&&e.message||e);return/permission|authoriz|GmailApp|scope/i.test(m)?'עוד לא אישרת לי לקרוא מיילים.':/bad key/.test(m)?'הגשר לא מזהה אותי. צריך לחבר מחדש בהגדרות.':'לא הצלחתי להגיע למיילים עכשיו. ננסה שוב עוד רגע?'})}}
window.BuddyPacks={tasks,ready(){tkReady=1},parse,say,handle,now,push,sync,sms,Q,
 /* h = {gcall,sim,ok:()=>bool,no:()=>text,mem:()=>MEM,save} from voice.js */
 init(h){H=h;setTimeout(()=>{push();sync(C.old?6e4:36e5).catch(()=>{})},9000);setTimeout(()=>{share().finally(()=>{tkReady=1;tasks()});sms()},12000);setInterval(()=>{push();if(!document.hidden)share()},6e4);setInterval(()=>sync(C.old?6e4:36e5).catch(()=>{}),10*6e4)}};
if(typeof module!=='undefined')module.exports=window.BuddyPacks;
})();
