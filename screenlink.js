/* "Turn a screen into the buddy" (Gal 2026-12-12), phone side.
   A row at the top of settings opens a sheet with a QR code + typed code. Scanning it on an iPad / any screen opens
   buddy.html#pair=CODE, and that screen becomes this buddy (see screen.js). Code = cloud.js makeCode() (10 minutes, or the own fixed code which never expires, Gal 2026-12-20). */
(function(){
'use strict';
const el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e};
const base=()=>location.origin+location.pathname.replace(/[^/]*$/,'');
const bname=()=>{try{return JSON.parse(localStorage.getItem('buddyCfg1')||'{}').name||'פיקורו'}catch(e){return'פיקורו'}};
let sheet=null;
function build(){
  sheet=el('div');sheet.id='scrSheet';sheet.hidden=true;sheet.setAttribute('role','dialog');sheet.setAttribute('aria-modal','true');sheet.setAttribute('aria-labelledby','scrT');
  sheet.style.cssText='position:fixed;inset:0;z-index:2147483000;background:rgba(8,7,12,.94);display:flex;align-items:center;justify-content:center;padding:max(16px,env(safe-area-inset-top)) 16px max(16px,env(safe-area-inset-bottom));direction:rtl';
  sheet.innerHTML=`<div style="width:min(420px,100%);background:#16141c;border:1px solid rgba(255,255,255,.1);border-radius:26px;padding:22px;color:#f4f1f8;text-align:center">
   <h2 id="scrT" style="margin:0 0 6px;font-size:22px"></h2>
   <p id="scrSub" style="margin:0 0 14px;color:#c9c1d4;font-size:15px">מכוונים את המצלמה של האייפד (או כל מסך) לריבוע. הוא נפתח ומתחבר לבד.</p>
   <div id="scrQr" style="background:#fff;border-radius:18px;padding:12px;width:min(260px,70vw);aspect-ratio:1;margin:0 auto;display:grid;place-items:center;color:#000">...</div>
   <p style="margin:14px 0 4px;color:#a9a1b5;font-size:14px">או מקלידים במסך את הקוד:</p>
   <div id="scrCode" style="direction:ltr;font:600 24px ui-monospace,Menlo,monospace;letter-spacing:.06em;user-select:all;-webkit-user-select:all">...</div>
   <p id="scrExp" style="margin:6px 0 14px;color:#a9a1b5;font-size:13px">הקוד עובד 10 דקות</p>
   <form id="scrMine" style="margin:0 0 14px;padding:12px;border:1px solid rgba(255,255,255,.1);border-radius:16px;text-align:start">
    <div style="font-size:15px;font-weight:600;margin-bottom:2px">הקודים הקבועים שלך</div>
    <div style="font-size:13px;color:#a9a1b5;margin-bottom:10px">בוחרים פעם אחת. במסך חדש מקלידים את שניהם והוא מתחבר מיד, בלי לפתוח את הטלפון.</div>
    <label for="scrGrpIn" style="display:block;font-size:14px;margin-bottom:4px">קוד הקבוצה</label>
    <input id="scrGrpIn" inputmode="text" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="12" style="width:100%;box-sizing:border-box;margin-bottom:10px;font:600 20px ui-monospace,Menlo,monospace;direction:ltr;text-align:center;letter-spacing:.08em;padding:10px;border-radius:14px;border:1px solid rgba(255,255,255,.16);background:#1e1b25;color:#fff">
    <label for="scrMineIn" style="display:block;font-size:14px;margin-bottom:4px" id="scrMineL">קוד הפיקורו שלך</label>
    <input id="scrMineIn" inputmode="text" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="12" placeholder="למשל 2580" style="width:100%;box-sizing:border-box;margin-bottom:10px;font:600 20px ui-monospace,Menlo,monospace;direction:ltr;text-align:center;letter-spacing:.08em;padding:10px;border-radius:14px;border:1px solid rgba(255,255,255,.16);background:#1e1b25;color:#fff">
    <div style="font-size:12px;color:#a9a1b5;margin-bottom:10px">כל אחד: 4 עד 12 אותיות באנגלית או ספרות. שינוי קוד הקבוצה מעביר אליו גם את החברים והמסכים.</div>
    <button type="submit" style="width:100%;font:inherit;font-size:16px;font-weight:600;padding:10px 16px;border-radius:14px;border:0;background:#9ff3e1;color:#07070b;min-height:44px">שמירה</button>
    <div id="scrMineMsg" role="status" aria-live="polite" style="font-size:13px;color:#ffd34d;min-height:18px;margin-top:6px"></div>
   </form>
   <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">
    <button type="button" id="scrShare" style="font:inherit;font-size:16px;padding:12px 18px;border-radius:16px;border:1px solid rgba(255,255,255,.16);background:transparent;color:#f4f1f8;min-height:48px">לשלוח קישור</button>
    <button type="button" id="scrClose" style="font:inherit;font-size:16px;font-weight:600;padding:12px 22px;border-radius:16px;border:0;background:#9ff3e1;color:#07070b;min-height:48px">סיום</button>
   </div></div>`;
  document.body.append(sheet);
  sheet.querySelector('#scrClose').onclick=()=>{sheet.hidden=true};
  sheet.addEventListener('click',e=>{if(e.target===sheet)sheet.hidden=true});
  addEventListener('keydown',e=>{if(e.key==='Escape'&&!sheet.hidden)sheet.hidden=true});
}
async function open(){
  if(!sheet)build();const $=s=>sheet.querySelector(s);
  $('#scrT').textContent='להפוך מסך ל'+bname();$('#scrQr').textContent='מכין קוד...';$('#scrCode').textContent='...';sheet.hidden=false;$('#scrClose').focus();
  const C=window.BuddyCloud,SV=window.BuddyServer,mine=()=>(C&&C.myCode)||'';
  try{await SV.ready}catch(_){}
  $('#scrMineL').textContent='קוד ה'+bname()+' שלך';$('#scrGrpIn').value=(SV&&SV.group)||'';$('#scrMineIn').value=mine();
  const msg=t=>{$('#scrMineMsg').textContent=t};
  $('#scrMine').onsubmit=async e=>{e.preventDefault();const cl=x=>x.toUpperCase().replace(/[^A-Z0-9]/g,''),g=cl($('#scrGrpIn').value),v=cl($('#scrMineIn').value);
    if(!/^[A-Z0-9]{4,12}$/.test(g)||(v&&!/^[A-Z0-9]{4,12}$/.test(v))){msg('כל קוד: 4 עד 12 אותיות באנגלית או ספרות');return}
    const btn=$('#scrMine button');btn.disabled=true;msg('שומר...');
    if(g!==SV.group){const r=await SV.recode(g);if(!r.code){btn.disabled=false;msg(r.err==='taken'?'קוד הקבוצה הזה כבר תפוס. נסו אחר.':'לא הצלחתי לשנות את קוד הקבוצה');return}
      try{localStorage.setItem('buddyGroup1',r.code);v?localStorage.setItem('buddyMyCode1',v):localStorage.removeItem('buddyMyCode1')}catch(_){}
      msg('נשמר. האפליקציה נטענת מחדש...');setTimeout(()=>location.reload(),900);return} /* after the reload cloud.js re-makes the fixed code in the new group */
    const r=await C.setMyCode(v);btn.disabled=false;
    if(r==='ok'){msg(v?'נשמר. במסך חדש מקלידים '+g+' ו-'+v:'הקוד הקבוע בוטל. חזרנו לקוד מתחלף');open()}
    else msg(r==='taken'?'מישהו אחר בקבוצה כבר בחר את הקוד הזה. נסו אחר.':r==='off'?'צריך חיבור לשרת':'לא הצלחתי לשמור. נסו שוב.')};
  let code;try{code=await C.makeCode(mine())}catch(e){$('#scrQr').textContent='צריך חיבור לשרת כדי ליצור קוד';return}
  let vk='';try{vk=window.BuddyCloud.vaultKey()}catch(_){}
  const url=base()+'buddy.html#pair='+encodeURIComponent(code)+(vk?'&k='+vk:''); /* the vault key travels only inside the QR / link, never to the server */
  try{const q=qrcode(0,'M');q.addData(url);q.make();$('#scrQr').innerHTML=q.createSvgTag({cellSize:6,margin:0,scalable:true});const s=$('#scrQr svg');if(s){s.style.width='100%';s.style.height='100%';s.setAttribute('role','img');s.setAttribute('aria-label','ריבוע לסריקה')}}
  catch(e){$('#scrQr').textContent=''}
  $('#scrCode').textContent=code;$('#scrExp').textContent=mine()?'הקוד הקבוע שלך. עובד תמיד, גם בלי לפתוח את המסך הזה':'הקוד עובד 10 דקות. עם קודים קבועים (למטה) לא צריך לחזור לכאן';
  $('#scrShare').onclick=async()=>{const text='זה המסך של '+bname()+'. פותחים את הקישור במסך שרוצים:';
    try{if(navigator.share){await navigator.share({title:bname(),text,url});return}}catch(e){if(e&&e.name==='AbortError')return}
    try{await navigator.clipboard.writeText(url);$('#scrExp').textContent='הקישור הועתק'}catch(e){prompt('הקישור:',url)}};
}
function row(){
  const root=document.getElementById('meRoot'),gl=root&&root.querySelector('.glist');if(!gl||document.getElementById('scrRow'))return!!gl;
  const li=el('li'),bt=el('button');bt.type='button';bt.id='scrRow';const tx=el('span');tx.append(el('b','','להפוך מסך לבאדי'),el('small','','אייפד, מחשב או כל מסך. סורקים ריבוע וזהו'));
  bt.append(el('span','gi','📺'),tx,el('span','chev','‹'));li.append(bt);gl.insertBefore(li,gl.firstChild);
  bt.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();open()},true);return true}
/* Gal 2026-12-20: a home-screen icon that opens only the buddy, full screen (not the settings).
   It is a buddy screen (buddy.html) paired by a link that works for 24 hours, so the icon pairs itself the first time it opens.
   iPhone: Safari > Share > Add to Home Screen. Android: the install button on that page (or Chrome menu > Add to Home screen). */
let hs=null;
async function home(){
  if(!hs){hs=el('div');hs.id='homeSheet';hs.hidden=true;hs.setAttribute('role','dialog');hs.setAttribute('aria-modal','true');hs.setAttribute('aria-labelledby','hsT');
    hs.style.cssText='position:fixed;inset:0;z-index:2147483000;background:rgba(8,7,12,.94);display:flex;align-items:center;justify-content:center;padding:max(16px,env(safe-area-inset-top)) 16px max(16px,env(safe-area-inset-bottom));direction:rtl';
    hs.innerHTML=`<div style="width:min(420px,100%);background:#16141c;border:1px solid rgba(255,255,255,.1);border-radius:26px;padding:22px;color:#f4f1f8;text-align:start">
     <h2 id="hsT" style="margin:0 0 8px;font-size:22px;text-align:center"></h2>
     <ol id="hsSteps" style="margin:0 0 14px;padding-inline-start:22px;color:#c9c1d4;font-size:15px;line-height:1.55"></ol>
     <div id="hsMsg" role="status" aria-live="polite" style="min-height:20px;font-size:14px;color:#ffd34d;margin-bottom:10px;text-align:center"></div>
     <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center">
      <a id="hsGo" target="_blank" rel="noopener" style="font:inherit;font-size:16px;font-weight:600;padding:12px 20px;border-radius:16px;background:#9ff3e1;color:#07070b;text-decoration:none;min-height:48px;box-sizing:border-box;display:inline-flex;align-items:center">פתיחת פיקורו</a>
      <button type="button" id="hsCopy" style="font:inherit;font-size:16px;padding:12px 16px;border-radius:16px;border:1px solid rgba(255,255,255,.16);background:transparent;color:#f4f1f8;min-height:48px">העתקת הקישור</button>
      <button type="button" id="hsClose" style="font:inherit;font-size:16px;padding:12px 16px;border-radius:16px;border:1px solid rgba(255,255,255,.16);background:transparent;color:#f4f1f8;min-height:48px">סגירה</button></div></div>`;
    document.body.append(hs);hs.querySelector('#hsClose').onclick=()=>{hs.hidden=true};hs.addEventListener('click',e=>{if(e.target===hs)hs.hidden=true})}
  const $=x=>hs.querySelector(x),ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  $('#hsT').textContent=bname()+' על מסך הבית';$('#hsMsg').textContent='מכין קישור...';$('#hsGo').removeAttribute('href');hs.hidden=false;
  const steps=ios?['לוחצים "פתיחת '+bname()+'". אם זה נפתח בתוך האפליקציה, לוחצים על סמל ה-Safari או מדביקים את הקישור ב-Safari.','ב-Safari: כפתור השיתוף (ריבוע עם חץ למעלה).','"הוספה למסך הבית", ואז "הוסף".','מהאייקון החדש '+bname()+' נפתח ישר במסך מלא.']
    :['לוחצים "פתיחת '+bname()+'".','בעמוד שנפתח לוחצים "התקנה למסך הבית" (או בתפריט ⋮ של כרום: "הוספה למסך הבית").','מהאייקון החדש '+bname()+' נפתח ישר במסך מלא.'];
  $('#hsSteps').textContent='';for(const t of steps)$('#hsSteps').append(el('li',null,t));
  let code;try{code=await window.BuddyCloud.makeCode('',24*36e5)}catch(e){$('#hsMsg').textContent='צריך חיבור לשרת כדי ליצור קישור';return}
  let vk='';try{vk=window.BuddyCloud.vaultKey()}catch(_){}
  const url=base()+'buddy.html?home=1#pair='+encodeURIComponent(code)+(vk?'&k='+vk:'');
  $('#hsGo').href=url;$('#hsMsg').textContent='הקישור מוכן. הוא עובד 24 שעות.';
  $('#hsCopy').onclick=async()=>{try{await navigator.clipboard.writeText(url);$('#hsMsg').textContent='הקישור הועתק. מדביקים אותו ב-Safari / כרום.'}catch(e){prompt('הקישור:',url)}}}
window.BuddyScreenLink={open,home};
const go=()=>{if(!row()){let n=0;const t=setInterval(()=>{if(row()||++n>20)clearInterval(t)},500)}};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',go);else go();
})();
