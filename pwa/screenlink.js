/* "Turn a screen into the buddy" (Gal 2026-12-12), phone side.
   A row at the top of settings opens a sheet with a QR code + typed code. Scanning it on an iPad / any screen opens
   buddy.html#pair=CODE, and that screen becomes this buddy (see screen.js). Code = cloud.js makeCode() (10 minutes). */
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
  let code;try{code=await window.BuddyCloud.makeCode()}catch(e){$('#scrQr').textContent='צריך חיבור לשרת כדי ליצור קוד';return}
  const url=base()+'buddy.html#pair='+encodeURIComponent(code);
  try{const q=qrcode(0,'M');q.addData(url);q.make();$('#scrQr').innerHTML=q.createSvgTag({cellSize:6,margin:0,scalable:true});const s=$('#scrQr svg');if(s){s.style.width='100%';s.style.height='100%';s.setAttribute('role','img');s.setAttribute('aria-label','ריבוע לסריקה')}}
  catch(e){$('#scrQr').textContent=''}
  $('#scrCode').textContent=code;
  $('#scrShare').onclick=async()=>{const text='זה המסך של '+bname()+'. פותחים את הקישור במסך שרוצים:';
    try{if(navigator.share){await navigator.share({title:bname(),text,url});return}}catch(e){if(e&&e.name==='AbortError')return}
    try{await navigator.clipboard.writeText(url);$('#scrExp').textContent='הקישור הועתק'}catch(e){prompt('הקישור:',url)}};
}
function row(){
  const root=document.getElementById('meRoot'),gl=root&&root.querySelector('.glist');if(!gl||document.getElementById('scrRow'))return!!gl;
  const li=el('li'),bt=el('button');bt.type='button';bt.id='scrRow';const tx=el('span');tx.append(el('b','','להפוך מסך לבאדי'),el('small','','אייפד, מחשב או כל מסך. סורקים ריבוע וזהו'));
  bt.append(el('span','gi','📺'),tx,el('span','chev','‹'));li.append(bt);gl.insertBefore(li,gl.firstChild);
  bt.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();open()},true);return true}
window.BuddyScreenLink={open};
const go=()=>{if(!row()){let n=0;const t=setInterval(()=>{if(row()||++n>20)clearInterval(t)},500)}};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',go);else go();
})();
