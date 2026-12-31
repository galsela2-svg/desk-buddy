/* E-ink calendar settings (Gal 2026-12-15): the TRMNL 7.5" panel on the desk shows Gal's Google Calendar.
   Pikoro's brain draws it (brain/eink.py) and the Supabase function "eink" hands it to the panel.
   Everything here is saved in localStorage 'buddyEink1' {devs:[{id,rk}], mode, mine:[cal ids], hide:[cal ids], every, night, gray},
   which goes to the brain inside the encrypted vault (cloud.js), so the panel's render key never sits on the server in clear.
   Opened from Settings > מסכים > לוח שנה E-Ink (settings-layout.js). */
(function(){
'use strict';
const K='buddyEink1';
const el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e};
const load=()=>{try{return JSON.parse(localStorage.getItem(K)||'{}')||{}}catch(e){return{}}};
let C=load();
let fastUntil=0;
const save=()=>{C.at=Date.now();try{localStorage.setItem(K,JSON.stringify(C))}catch(e){}try{window.BuddyCloud&&window.BuddyCloud.vault&&window.BuddyCloud.vault(true)}catch(e){}
  /* the look settings (no keys) also go plain to docs 'einkcfg', which the brain reads every few seconds, so a new mode shows at once */
  try{const s=window.BuddyServer;if(s&&s.client&&s.group&&s.uid){const d={};for(const k of['mode','days','mine','hide','names','every','night','gray','at'])if(C[k]!=null)d[k]=C[k];
    s.client.from('docs').upsert({grp:s.group,coll:'einkcfg',id:s.uid,data:d,at:Date.now(),created_by:s.uid,updated_at:new Date().toISOString()}).then(()=>{},()=>{})}}catch(e){}
  fastUntil=Date.now()+9e4;if(sheet&&!sheet.hidden){const m=sheet.querySelector('#einkPeekMsg');if(m)m.textContent='מצייר מחדש...'+((C.devs||[]).length?' הלוח עצמו מתעדכן כשהוא מתעורר. לחיצה קצרה על הכפתור שמאחוריו מעדכנת מיד.':'');clearTimeout(pollT);pollT=setTimeout(peek,4000)}};
const S=()=>window.BuddyServer;
const SERVER=()=>((window.BUDDY_SERVER||{}).url||'').replace(/\/+$/,'')+'/functions/v1/eink';
const call=async body=>{const s=S();if(!s)throw new Error('אין חיבור לשרת');await s.ready;const r=await s.client.functions.invoke('eink',{body});
  if(r.error){let m='';try{m=(await r.error.context.json()).error}catch(_){}throw new Error(m||r.error.message||'שגיאה')}return r.data};
const MODES=[
  ['agenda','חודש + היום','החודש, ולצידו הפגישות של היום, מחר ושאר השבוע'],
  ['month','חודש מלא','כל החודש, עם הפגישות כתובות בכל יום'],
  ['tasks','משימות + חודש','המשימות הפתוחות, ולצידן החודש והפגישה הבאה'],
  ['week','שבוע','שבעה ימים בטורים, כל פגישה עם השעות שלה'],
  ['week2','שבוע + הבא','השבוע בגדול, ובחלק התחתון השבוע הבא'],
  ['today','היום שלי','תאריך גדול, הפגישה הבאה, משימות וציר זמן של היום'],
  ['auto','אוטומטי','בשעות העבודה חודש + היום, בערב השבוע, בסוף שבוע החודש']];
const base=location.origin+location.pathname.replace(/[^/]*$/,'');
let sheet=null;
const css=`#einkSheet{position:fixed;inset:0;z-index:2147483000;background:#0b0a10;overflow:auto;direction:rtl;color:#f4f1f8;-webkit-overflow-scrolling:touch}
#einkSheet .in{width:min(560px,100%);margin:0 auto;padding:max(16px,env(safe-area-inset-top)) 16px max(24px,env(safe-area-inset-bottom))}
#einkSheet h2{font-size:22px;margin:6px 0 4px}#einkSheet h3{font-size:17px;margin:22px 0 8px}
#einkSheet p,#einkSheet .dim{color:#a9a1b5;font-size:14px;margin:0 0 8px}
#einkSheet .box{background:#16141c;border:1px solid rgba(255,255,255,.1);border-radius:20px;padding:14px}
#einkSheet button{font:inherit;font-size:16px;min-height:44px;border-radius:14px;padding:8px 16px;border:1px solid rgba(255,255,255,.16);background:transparent;color:#f4f1f8;cursor:pointer}
#einkSheet button.pri{background:#9ff3e1;color:#07070b;border:0;font-weight:600}
#einkSheet .modes{display:grid;grid-template-columns:1fr 1fr;gap:10px}
#einkSheet .mode{display:block;text-align:start;padding:8px;border-radius:16px;min-height:0}
#einkSheet .mode img{width:100%;aspect-ratio:5/3;object-fit:cover;border-radius:8px;background:#fff;display:block}
#einkSheet .mode b{display:block;margin:6px 2px 0;font-size:15px}#einkSheet .mode small{display:block;margin:2px;color:#a9a1b5;font-size:12px;line-height:1.3}
#einkSheet .mode[aria-pressed="true"]{border:2px solid #9ff3e1;background:rgba(159,243,225,.08)}
#einkSheet .auto{display:flex;align-items:center;justify-content:center;aspect-ratio:5/3;border-radius:8px;background:#fff;color:#000;font-size:34px;font-weight:700}
#einkSheet .row{display:flex;align-items:center;gap:10px;min-height:48px;border-bottom:1px solid rgba(255,255,255,.08)}#einkSheet .row:last-child{border:0}
#einkSheet .row .t{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#einkSheet .seg{display:flex;border:1px solid rgba(255,255,255,.16);border-radius:12px;overflow:hidden;flex:none}
#einkSheet .seg button{border:0;border-radius:0;min-height:36px;padding:4px 10px;font-size:14px}
#einkSheet .seg button[aria-pressed="true"]{background:#f4f1f8;color:#07070b;font-weight:600}
#einkSheet input,#einkSheet select{font:inherit;font-size:18px;padding:10px;border-radius:12px;border:1px solid rgba(255,255,255,.16);background:#1e1b25;color:#fff}
#einkSheet canvas{width:100%;border-radius:10px;background:#fff;display:block}
#einkSheet ol{margin:0;padding-inline-start:22px;font-size:15px;line-height:1.7}#einkSheet code{direction:ltr;unicode-bidi:embed;font-size:13px;word-break:break-all}
#einkFullV{position:fixed;inset:0;z-index:2147483001;background:#000;display:flex;align-items:center;justify-content:center}
#einkFullV canvas{background:#fff;flex:none}
#einkFullV button{position:fixed;top:max(12px,env(safe-area-inset-top));left:12px;font:inherit;font-size:16px;min-height:44px;border-radius:14px;padding:8px 16px;border:0;background:rgba(40,38,48,.85);color:#fff}
#einkSheet .msg{min-height:20px;font-size:14px;color:#ffd34d;margin-top:6px}`;
function build(){
  const st=el('style');st.textContent=css;document.head.append(st);
  sheet=el('div');sheet.id='einkSheet';sheet.hidden=true;sheet.setAttribute('role','dialog');sheet.setAttribute('aria-modal','true');sheet.setAttribute('aria-labelledby','einkT');
  sheet.innerHTML=`<div class="in">
  <div style="display:flex;align-items:center;gap:10px"><h2 id="einkT" style="flex:1">לוח שנה E-Ink</h2><button type="button" id="einkClose" class="pri">סיום</button></div>
  <p>היומן שלך על המסך השחור-לבן שעל השולחן. היומנים שלך מלאים בשחור, יומנים אחרים (משותפים, של בני משפחה) במסגרת או בפסים.</p>
  <h3>הלוחות שלי</h3><div class="box"><div id="einkDevs"></div>
   <form id="einkLink" style="margin-top:8px"><label for="einkCode" style="display:block;font-weight:600;margin-bottom:6px">לחבר לוח: הקוד שמופיע על הלוח</label>
    <div style="display:flex;gap:8px"><input id="einkCode" inputmode="numeric" autocomplete="one-time-code" maxlength="7" placeholder="123456" style="flex:1;min-width:0;direction:ltr;text-align:center;letter-spacing:.15em;font-weight:600">
    <button type="submit" class="pri">חיבור</button></div><div id="einkLinkMsg" class="msg" role="status" aria-live="polite"></div></form>
   <details id="einkHow" style="margin-top:6px"><summary style="cursor:pointer;min-height:40px;display:flex;align-items:center">איך מכינים לוח חדש (פעם אחת)</summary>
    <ol><li>מחברים את הסוללה לכרטיס ומדליקים את המתג.</li>
    <li>אם על הלוח כתוב TRMNL והוא מבקש וויי-פיי, מדלגים לשלב 4.</li>
    <li>אחרת: במחשב, ב-Chrome, נכנסים ל-<a href="https://usetrmnl.com/flash" target="_blank" rel="noopener" style="color:#9ff3e1">usetrmnl.com/flash</a>, מחברים את הלוח בכבל, בוחרים TRMNL DIY Kit ומתקינים.</li>
    <li>בטלפון, בהגדרות וויי-פיי, מתחברים לרשת TRMNL.</li>
    <li>בדף שנפתח בוחרים Advanced Settings ואז Server.</li>
    <li>מדביקים את הכתובת הזו ושומרים:<br><code id="einkUrl"></code> <button type="button" id="einkCopy" style="min-height:34px;padding:2px 10px;font-size:14px">העתקה</button></li>
    <li>חוזרים, בוחרים Wi-Fi, את הרשת של המשרד ואת הסיסמה שלה.</li>
    <li>אחרי דקה מופיע על הלוח קוד של 6 ספרות. מקלידים אותו כאן למעלה.</li></ol></details>
  </div>
  <h3>מה מוצג עכשיו</h3><div class="box"><canvas id="einkPeek" width="800" height="480" role="img" aria-label="התמונה שעל הלוח" style="cursor:zoom-in"></canvas>
   <div style="display:flex;align-items:center;gap:10px;margin-top:8px"><div id="einkPeekMsg" class="dim" style="flex:1;margin:0"></div><button type="button" id="einkFull">מסך מלא</button></div></div>
  <h3>תצוגה</h3><div class="modes" id="einkModes" role="group" aria-label="תצוגה"></div>
  <h3 id="einkDaysH">אילו ימים בלוח</h3><div class="box"><div class="seg" id="einkDays" role="group" aria-labelledby="einkDaysH" style="width:100%"></div>
   <p style="margin:8px 0 0">בלי שישי ושבת, החודש והשבוע מראים רק ימי עבודה, ויש יותר מקום לכל יום.</p></div>
  <h3>צבעים</h3><div class="box">
   <div class="row"><label class="t" for="einkGray">גווני אפור</label><input type="checkbox" id="einkGray" style="width:24px;height:24px"></div>
   <p style="margin:8px 0 0">כבוי: שחור ולבן בלבד, הכי חד. דלוק: יומנים של אחרים באפור בהיר, ימים שעברו באפור כהה. הלוח מתרענן קצת יותר לאט.</p></div>
  <h3>אילו יומנים</h3><div class="box"><p>"שלי" מלא בשחור, "אחר" במסגרת (או באפור, כשגווני אפור דלוקים). מה שמוסתר לא מופיע בכלל. לוחצים על שם כדי לשנות אותו.</p><div id="einkCals"></div><div id="einkCalMsg" class="msg"></div></div>
  <h3>רענון וסוללה</h3><div class="box">
   <div class="row"><label class="t" for="einkEvery">בודק שינויים כל</label><select id="einkEvery"><option value="5">5 דקות</option><option value="10">10 דקות</option><option value="15">רבע שעה</option><option value="30">חצי שעה</option><option value="60">שעה</option></select></div>
   <div class="row"><label class="t" for="einkNight">ישן בלילה (22:00 עד 06:00)</label><input type="checkbox" id="einkNight" style="width:24px;height:24px"></div>
   <p style="margin-top:8px">המסך מתחלף רק כשמשהו ביומן משתנה. שינוי כאן מגיע ללוח בבדיקה הבאה שלו.</p></div>
  </div>`;
  document.body.append(sheet);
  const $=s=>sheet.querySelector(s);
  $('#einkClose').onclick=close;
  $('#einkFull').onclick=fullView;$('#einkPeek').onclick=fullView;
  addEventListener('keydown',e=>{if(e.key==='Escape'&&!sheet.hidden)close()});
  $('#einkUrl').textContent=SERVER();
  $('#einkCopy').onclick=async()=>{try{await navigator.clipboard.writeText(SERVER());$('#einkCopy').textContent='הועתק ✓'}catch(e){prompt('הכתובת:',SERVER())}};
  $('#einkLink').onsubmit=async e=>{e.preventDefault();const code=$('#einkCode').value.replace(/\D/g,'');const m=$('#einkLinkMsg');
    if(code.length!==6){m.textContent='הקוד הוא 6 ספרות';return}m.textContent='מחבר...';
    try{const s=S();const j=await call({op:'link',code,grp:s.group});C.devs=(C.devs||[]).filter(d=>d.id!==j.dev).concat([{id:j.dev,rk:j.rk,n:'לוח '+((C.devs||[]).length+1)}]);
      if(!C.mode)C.mode='agenda';save();$('#einkCode').value='';m.textContent='מחובר! תוך כמה דקות היומן יופיע על הלוח.';drawDevs()}
    catch(err){m.textContent=String(err.message)==='code'?'לא מצאתי את הקוד. בודקים שהוא בדיוק כמו על הלוח':'לא הצלחתי: '+String(err.message).slice(0,80)}};
  const grid=$('#einkModes');
  for(const[id,t,d]of MODES){const b=el('button','mode');b.type='button';b.dataset.mode=id;
    const pic=id==='auto'?el('div','auto','A'):el('img');if(id!=='auto'){pic.dataset.mode=id;pic.alt='';pic.loading='lazy'}
    b.append(pic,el('b',null,t),el('small',null,d));b.onclick=()=>{C.mode=id;save();drawModes()};grid.append(b)}
  const dg=$('#einkDays');
  for(const[v,t]of[[5,'ראשון עד חמישי'],[6,'ראשון עד שישי'],[7,'כל השבוע']]){const b=el('button',null,t);b.type='button';b.dataset.days=v;b.style.flex='1';b.onclick=()=>{C.days=v;save();drawDays();drawModes()};dg.append(b)}
  $('#einkEvery').onchange=e=>{C.every=+e.target.value;save()};
  $('#einkNight').onchange=e=>{C.night=e.target.checked?1:0;save()};
  $('#einkGray').onchange=e=>{C.gray=e.target.checked?1:0;save();drawModes()};
}
function drawDays(){for(const b of sheet.querySelectorAll('#einkDays button'))b.setAttribute('aria-pressed',String(+(C.days||7)===+b.dataset.days))}
function drawModes(){const d=+(C.days||7);for(const b of sheet.querySelectorAll('.mode'))b.setAttribute('aria-pressed',String((C.mode||'agenda')===b.dataset.mode));
  for(const i of sheet.querySelectorAll('.mode img'))i.src=base+'eink/prev-'+i.dataset.mode+(d===7?'':'-'+d)+(C.gray?'-g':'')+'.png' /* the example matches the days picked */}
const ago=t=>{if(!t)return'עוד לא';const m=Math.round((Date.now()-t)/6e4);return m<1?'עכשיו':m<60?'לפני '+m+' דק׳':m<1440?'לפני '+Math.round(m/60)+' שע׳':'לפני '+Math.round(m/1440)+' ימים'};
const pct=v=>v?Math.max(0,Math.min(100,Math.round((v-3.3)/(4.15-3.3)*100))):null;
async function drawDevs(){const box=sheet.querySelector('#einkDevs');box.textContent='';const L=C.devs||[];
  if(!L.length){box.append(el('p',null,'עוד אין לוח מחובר.'));peek();return}
  let st={};try{const j=await call({op:'status',devs:L.map(d=>({dev:d.id,rk:d.rk}))});for(const x of j.devs||[])st[x.id]=x}catch(e){}
  box.textContent='';
  for(const d of L){const r=el('div','row'),t=el('div','t'),s=st[d.id]||{};
    t.append(el('b',null,d.n||'לוח'));const p=pct(s.bat);
    t.append(el('div','dim',s.ok===false?'התנתק. צריך לחבר מחדש עם הקוד שעל הלוח':'התעדכן '+ago(s.seen)+(p!=null?' · סוללה '+p+'%':'')+(p!=null&&p<15?' · כדאי להטעין':'')));
    const u=el('button',null,'ניתוק');u.type='button';u.onclick=async()=>{if(!confirm('לנתק את הלוח? כדי לחבר שוב צריך את הקוד שיופיע עליו.'))return;
      try{await call({op:'unlink',dev:d.id,rk:d.rk})}catch(e){}C.devs=(C.devs||[]).filter(x=>x.id!==d.id);save();drawDevs()};
    r.append(t,u);box.append(r)}
  peek()}
/* the simulator panel: the brain draws for it even with no real panel; its id + key come encrypted with the vault key */
const ub64=t=>Uint8Array.from(atob(t.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
async function simDev(){try{const s=S();await s.ready;const r=await s.client.from('docs').select('data').eq('grp',s.group).eq('coll','einksim').eq('id',s.uid).maybeSingle();const d=r.data&&r.data.data;if(!d)return null;
  const k=await crypto.subtle.importKey('raw',ub64(window.BuddyCloud.vaultKey()),'AES-GCM',false,['decrypt']);
  const o=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:ub64(d.iv)},k,ub64(d.ct))));return{id:o.dev,rk:o.rk}}catch(e){return null}}
let lastImg=null,pollT=0,lastAt=0;
function fullView(){if(!lastImg){sheet.querySelector('#einkPeekMsg').textContent='עוד אין תמונה להציג';return}const v=el('div');v.id='einkFullV';v.setAttribute('role','dialog');v.setAttribute('aria-label','הלוח במסך מלא');
  const cv=el('canvas');cv.width=800;cv.height=480;cv.getContext('2d').putImageData(lastImg,0,0);const b=el('button',null,'סגירה');b.type='button';
  const fit=()=>{const W=innerWidth,H=innerHeight,rot=H>W;const s=rot?Math.min(H/800,W/480):Math.min(W/800,H/480);cv.style.width=800*s+'px';cv.style.height=480*s+'px';cv.style.transform=rot?'rotate(90deg)':''};
  const done=()=>{removeEventListener('resize',fit);v.remove();try{document.fullscreenElement&&document.exitFullscreen()}catch(_){}};
  b.onclick=done;v.onclick=e=>{if(e.target===v)done()};v.append(cv,b);document.body.append(v);fit();addEventListener('resize',fit);try{v.requestFullscreen&&v.requestFullscreen().catch(()=>{})}catch(_){}b.focus()}
async function peek(){const cv=sheet.querySelector('#einkPeek'),m=sheet.querySelector('#einkPeekMsg');clearTimeout(pollT);if(sheet.hidden)return;pollT=setTimeout(peek,Date.now()<fastUntil?4000:20000);
  const d=(C.devs||[])[0]||await simDev();
  if(!d){cv.hidden=true;m.textContent='המוח של פיקורו עוד לא צייר. אחרי שהוא מתעדכן (עד 3 שעות) התמונה מופיעה כאן לבד, גם בלי לוח.';return}
  try{const j=await call({op:'peek',dev:d.id,rk:d.rk});if(!j.img){cv.hidden=true;m.textContent='המוח של פיקורו עוד לא צייר. זה לוקח עד כמה דקות.';return}
    const b=Uint8Array.from(atob(j.img),c=>c.charCodeAt(0)),off=b[10]|b[11]<<8,x=cv.getContext('2d');let im;
    if(b[0]===0x89){const bm=await createImageBitmap(new Blob([b],{type:'image/png'}));x.drawImage(bm,0,0);im=x.getImageData(0,0,800,480)} /* gray mode: 2-bit PNG */
    else{im=x.createImageData(800,480);
    for(let y=0;y<480;y++){const row=off+(479-y)*100;for(let i=0;i<800;i++){const v=(b[row+(i>>3)]>>(7-(i&7)))&1?255:0,p=(y*800+i)*4;im.data[p]=im.data[p+1]=im.data[p+2]=v;im.data[p+3]=255}}}
    x.putImageData(im,0,0);lastImg=im;cv.hidden=false;if(j.at>lastAt&&lastAt)fastUntil=0;lastAt=j.at;m.textContent=(Date.now()<fastUntil?'מצייר מחדש... ':'')+((C.devs||[]).length?'':'סימולטור · ')+'צויר '+ago(j.at)}
  catch(e){m.textContent='לא הצלחתי להביא את התמונה: '+String(e.message).slice(0,60)}}
async function cals(){const box=sheet.querySelector('#einkCals'),msg=sheet.querySelector('#einkCalMsg');box.textContent='';msg.textContent='';
  let X={};try{X=JSON.parse(localStorage.getItem('buddyConn1')||'{}')||{}}catch(e){}
  if(!X.gUrl||!X.gKey){msg.textContent='קודם מחברים את גוגל: הגדרות, חיבורים.';return}
  let L=[];msg.textContent='טוען יומנים...';
  try{const r=await fetch(X.gUrl,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({op:'cals',key:X.gKey})});const j=await r.json();if(j.error)throw new Error(j.error);L=j.cals||[]}
  catch(e){msg.textContent=/unknown op/.test(String(e.message))?'צריך לעדכן את הסקריפט של גוגל כדי לבחור יומנים. עד אז מוצג רק היומן הראשי, כ"שלי".':'לא הצלחתי לקרוא את היומנים: '+String(e.message).slice(0,60);return}
  msg.textContent='';
  const mine=()=>C.mine||L.filter(c=>c.own).map(c=>c.id),hide=()=>C.hide||L.filter(c=>!c.sel&&!c.own).map(c=>c.id);
  const set=(id,k)=>{let M=mine().filter(x=>x!==id),Hd=hide().filter(x=>x!==id);if(k==='mine')M.push(id);if(k==='hide')Hd.push(id);C.mine=M;C.hide=Hd;save();draw()};
  function draw(){box.textContent='';for(const c of L){const r=el('div','row');const dot=el('span');dot.style.cssText='width:14px;height:14px;border-radius:50%;flex:none;background:'+(c.c||'#78c8ff');
    const k=hide().includes(c.id)?'hide':mine().includes(c.id)?'mine':'other';const sg=el('div','seg');sg.setAttribute('role','group');sg.setAttribute('aria-label',c.n);
    for(const[v,t]of[['mine','שלי'],['other','אחר'],['hide','להסתיר']]){const b=el('button',null,t);b.type='button';b.setAttribute('aria-pressed',String(k===v));b.onclick=()=>set(c.id,v);sg.append(b)}
    const nm=el('button','t',((C.names||{})[c.id]||c.n)+(c.def?' (ראשי)':'')+' ✎');nm.type='button';nm.setAttribute('aria-label','שינוי השם של '+((C.names||{})[c.id]||c.n));
    nm.style.cssText='border:0;background:none;padding:0;text-align:start;min-height:44px;font-size:15px';
    nm.onclick=()=>{const v=prompt('איך לקרוא ליומן הזה על הלוח?',(C.names||{})[c.id]||c.n);if(v===null)return;C.names=C.names||{};const t=v.trim().slice(0,30);if(t&&t!==c.n)C.names[c.id]=t;else delete C.names[c.id];save();draw()};
    r.append(dot,nm,sg);box.append(r)}}
  draw()}
function open(){if(!sheet)build();C=load();if(!C.mode){C.mode='agenda';save()} /* the brain draws the simulator once there are settings */const $=s=>sheet.querySelector(s);
  $('#einkEvery').value=String(C.every||15);$('#einkNight').checked=C.night!==0;$('#einkGray').checked=!!C.gray;$('#einkHow').open=!(C.devs||[]).length;
  sheet.hidden=false;sheet.scrollTop=0;$('#einkPeekMsg').textContent='טוען את התמונה...';drawModes();drawDays();drawDevs();cals();$('#einkClose').focus()}
function close(){sheet.hidden=true;clearTimeout(pollT)}
window.BuddyEink={open};
})();
