/* SMS codes on the buddy (Gal 2026-12-14: "every SMS from StoreNext, show the number big on Pikoro's screen").
   An iPhone Shortcuts automation sends the SMS to the "buddy" function (server/buddy/index.ts, ?sms=TOKEN).
   The function writes the code, encrypted with a key made from TOKEN, to docs coll 'otp' id <owner uid>.
   TOKEN lives only on the owner's own screens (localStorage 'buddySms1', synced to paired screens in the vault),
   so friends in the same group can't read the code. live.js (app) and screen.js (buddy screens) call open(),
   then post {k:'otp',code} to the buddy, which shows it big (sim mode 'otp').
   On the phone app this file also adds the settings card (חיבורים > קודי אימות). */
(function(){
'use strict';
const K='buddySms1',SEEN='buddyOtpSeen1',FRESH=5*60e3;
const LS={get(k){try{return localStorage.getItem(k)}catch(e){return null}},set(k,v){try{v==null?localStorage.removeItem(k):localStorage.setItem(k,v)}catch(e){}}};
const ub64=t=>Uint8Array.from(atob(String(t).replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
async function key(tok){return crypto.subtle.importKey('raw',await crypto.subtle.digest('SHA-256',new TextEncoder().encode('pikoro-sms:'+tok)),'AES-GCM',false,['decrypt'])}
/* d = the doc's data {iv,ct,at}; answers {code,from,at} once per new code, or null.
   Any doc that my key opens is mine (Gal 2026-12-29: the doc id is the uid that made the link, which may be an older sign-in). */
async function open(d){const tok=LS.get(K);if(!tok||!d||!d.ct||!d.iv||!(window.crypto&&crypto.subtle))return null;
  const at=+d.at||0;if(at<=+(LS.get(SEEN)||0)||Date.now()-at>FRESH)return null;
  try{const o=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:ub64(d.iv)},await key(tok),ub64(d.ct))));
    const code=String(o&&o.code||'').replace(/\D/g,'').slice(0,10);if(!code)return null;LS.set(SEEN,String(at));return{code,from:String(o.from||'').slice(0,30),at}}catch(e){return null}}

/* package SMS (Gal 2026-12-22), doc '<owner>_pk' = {iv,ct}: the last ones [{t,from,at}], for pwa/packs.js */
async function packs(d){const tok=LS.get(K);if(!tok||!d||!d.ct||!d.iv||!window.BuddyPacks||!(window.crypto&&crypto.subtle))return;
  try{window.BuddyPacks.sms(JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:ub64(d.iv)},await key(tok),ub64(d.ct)))).sms)}catch(e){}}

/* ---------- settings card (phone app only) ---------- */
const CFG=window.BUDDY_SERVER||{};
const linkUrl=t=>CFG.url?CFG.url.replace(/\/$/,'')+'/functions/v1/buddy?sms='+encodeURIComponent(t):'';
const S=()=>window.BuddyServer;
async function call(op){const s=S();if(!s||!s.client)throw new Error('off');await s.ready;const r=await s.client.functions.invoke('buddy',{body:{op}});if(r.error||!r.data||!r.data.ok)throw new Error((r.data&&r.data.err)||'net');return r.data}
const STEPS=['פותחים באייפון את האפליקציה "קיצורים".','למטה בוחרים "אוטומציה".','לוחצים על + למעלה.','בוחרים "הודעה".','ליד "השולח" בוחרים את StoreNext.','מסמנים "הפעל מיד" (בלי אישור).','לוחצים "הבא", ואז "אוטומציה ריקה חדשה".','מוסיפים פעולה: מחפשים "קבל תוכן של URL" (Get Contents of URL).','במקום ה-URL מדביקים את הקישור שהעתקת כאן.','פותחים את החץ הקטן בפעולה.','"שיטה": POST.','"גוף הבקשה": JSON.','מוסיפים שדה טקסט: מפתח m.','בערך שלו בוחרים את המשתנה "קלט קיצור" (Shortcut Input).','לוחצים "סיום". זהו.'];
function card(){const host=document.getElementById('s-conn');if(!host||document.getElementById('otpCard'))return!!host;
  const el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e};
  const toast=t=>{const s=document.getElementById('saved');if(s)s.textContent=t};
  const h=el('h2',null,'קודי אימות');h.id='otpH';const box=el('div','card');box.id='otpCard';
  const r1=el('div','it'),l1=el('div','lb','קוד מהודעה, בגדול על פיקורו');const s1=el('small');l1.append(s1);const b1=el('button');b1.type='button';r1.append(l1,b1);
  const r2=el('div','it'),l2=el('div','lb','בדיקה');l2.append(el('small',null,'שולח קוד לדוגמה (123456) כאילו הגיעה הודעה.'));const b2=el('button',null,'לנסות');b2.type='button';r2.append(l2,b2);
  const r3=el('div','it'),l3=el('div','lb','לכבות');l3.append(el('small',null,'הקישור הישן מפסיק לעבוד. אפשר ליצור חדש מתי שרוצים.'));const b3=el('button',null,'כיבוי');b3.type='button';r3.style.borderBottom='0';r3.append(l3,b3);
  const steps=el('ol','note');steps.style.cssText='margin:6px 0 10px;padding-inline-start:22px;line-height:1.7';steps.hidden=true;for(const t of STEPS)steps.append(el('li',null,t));
  const pk=el('p','note','גם לחבילות: בונים עוד אוטומציה באותם שלבים ועם אותו קישור. בשלב של השולח בוחרים במקום זה "ההודעה מכילה" וכותבים: משלוח. כשמגיע SMS שהחבילה נאספה, הסימן שלה נמחק מהמסך.');pk.hidden=true;const note=el('p','note','אם אין אפשרות לבחור את StoreNext כשולח: בוחרים במקום זה "ההודעה מכילה" וכותבים: קוד אימות הנתונים');note.hidden=true;
  box.append(r1,r2,r3);host.append(h,box,steps,note,pk);
  const draw=()=>{const on=!!LS.get(K);s1.textContent=on?'פועל. קוד שמגיע בהודעה מופיע על המסכים שלך בלבד, החברים לא רואים אותו.':'קוד אימות שמגיע ב-SMS (למשל מ-StoreNext) מופיע בגדול על המסכים שלך. מחברים פעם אחת דרך "קיצורים" באייפון.';
    b1.textContent=on?'להעתיק קישור':'הפעלה';r2.hidden=!on;r3.hidden=!on};
  async function copy(t){try{await navigator.clipboard.writeText(t);return true}catch(e){try{const a=el('textarea');a.value=t;a.style.cssText='position:fixed;opacity:0';document.body.append(a);a.select();const ok=document.execCommand('copy');a.remove();return ok}catch(_){return false}}}
  b1.onclick=async()=>{b1.disabled=true;try{let t=LS.get(K);if(!t){t=(await call('smskey')).tok;LS.set(K,t);try{window.BuddyCloud&&window.BuddyCloud.push&&window.BuddyCloud.push(true)}catch(_){}}
      const ok=await copy(linkUrl(t));toast(ok?'הקישור הועתק. עכשיו בונים את האוטומציה לפי השלבים.':'לא הצלחתי להעתיק. נסו שוב.');steps.hidden=false;note.hidden=false;pk.hidden=false}
    catch(e){toast('צריך חיבור לשרת. אם זה חוזר, הפונקציה buddy בשרת עוד לא עודכנה.')}b1.disabled=false;draw()};
  b2.onclick=async()=>{const t=LS.get(K);if(!t)return;b2.disabled=true;try{const r=await fetch(linkUrl(t),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({m:'קוד אימות הנתונים: 123456'})});const j=await r.json().catch(()=>({}));
      if(!j.ok){toast(j.err==='link'?'הקישור לא מוכר בשרת. מכבים ומפעילים מחדש.':'השרת לא קיבל. נסו שוב עוד מעט.');b2.disabled=false;return}
      toast('נשלח. בודק שהוא מגיע לפיקורו...');const t0=Date.now()-60e3;let shown=false;for(let i=0;i<12&&!shown;i++){await new Promise(r=>setTimeout(r,1000));shown=+(LS.get(SEEN)||0)>t0}
      toast(shown?'הגיע. 123456 מופיע עכשיו על פיקורו (במסך הבית של האפליקציה ובמסכים המחוברים).':await why(t0))}catch(e){toast('אין חיבור לשרת כרגע.')}b2.disabled=false};
  async function why(t0){try{const s=S();const r=await s.client.from('docs').select('id,data,at').eq('grp',s.group).eq('coll','otp');const L=(r.data||[]).filter(x=>!/_pk$/.test(x.id)&&+x.at>t0);
      if(!L.length)return'השרת קיבל, אבל הקוד לא נכתב לקבוצה הפעילה בטלפון הזה. מכבים, מפעילים מחדש ומעדכנים את הקישור בקיצור.';
      for(const x of L){try{await crypto.subtle.decrypt({name:'AES-GCM',iv:ub64(x.data.iv)},await key(LS.get(K)),ub64(x.data.ct));return'הקוד הגיע לטלפון אבל פיקורו לא הציג אותו. סוגרים את האפליקציה לגמרי, פותחים ומנסים שוב.'}catch(e){}}
      return'הקוד הגיע עם מפתח ישן. מכבים, מפעילים מחדש ומעדכנים את הקישור בקיצור.'}catch(e){return'לא הצלחתי לבדוק. נסו שוב.'}}
  b3.onclick=async()=>{if(!confirm('לכבות את קודי האימות על פיקורו?'))return;b3.disabled=true;try{await call('smsoff')}catch(e){}LS.set(K,null);steps.hidden=true;note.hidden=true;pk.hidden=true;b3.disabled=false;draw();toast('כובה.')};
  draw();return true}
if(document.getElementById('meSub')||/index\.html|\/$/.test(location.pathname)){let n=0;const iv=setInterval(()=>{if(card()&&document.getElementById('otpCard')||++n>60)clearInterval(iv)},1000)}

window.BuddyOtp={open,packs,get on(){return!!LS.get(K)}};
})();
