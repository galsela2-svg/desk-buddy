/* Settings layout (Gal 2026-12-13: "too many duplicate / similar settings, make it minimal").
   The settings pages are built by several modules (app index.html, voice.js, server.js, cloud.js, screenlink.js).
   This file only re-arranges them, after they are built: it moves items between pages, hides duplicates and
   dead demo items, and sets one short root list. Moved elements keep their own listeners, so no module changes.
   Runs again every half second for a while (modules add their parts late, e.g. after the server answers). */
(function(){
'use strict';
const $=id=>document.getElementById(id);
const el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e};
const hide=n=>{if(n&&!n.hidden){n.hidden=true;n.style.display='none'}};
const itemOf=n=>n&&n.closest('.it');
/* the .it row whose title starts with text */
function item(scope,text){if(!scope)return null;for(const it of scope.querySelectorAll('.it')){const l=it.querySelector('.lb,label');if(l&&l.textContent.trim().startsWith(text))return it}return null}
function page(id,title){let s=$(id);if(!s){const sub=$('meSub');if(!sub)return null;s=el('section','page');s.id=id;s.hidden=true;sub.append(s)}if(title)s.dataset.title=title;return s}
function h2(sec,text,id){let h=$(id);if(!h){h=el('h2',null,text);h.id=id}if(h.parentNode!==sec)sec.append(h);return h}
function card(sec,id){let c=$(id);if(!c){c=el('div','card');c.id=id}if(c.parentNode!==sec)sec.append(c);return c}
/* move an <h2> of a voice.js page and every node after it, up to the next <h2>, into another page */
function moveBlock(from,title,to){if(!from||!to)return;const h=[...from.querySelectorAll(':scope>h2')].find(x=>x.textContent.trim().startsWith(title));if(!h)return;
  const L=[h];let n=h.nextElementSibling;while(n&&n.tagName!=='H2'){L.push(n);n=n.nextElementSibling}to.append(...L)}

/* root list: [page, icon, title, subtitle (null = keep the module's own live summary)] */
const ROOT=[
  ['s-name','✨','שם ואופי',null],
  ['s-look','👀','מראה',null],
  ['s-voice','🎙️','קול ודיבור','איך הוא נשמע, קריאה בשם'],
  ['s-sound','🔔','צלילים ושקט',null],
  ['s-night','🌙','כיבוי והדלקה','באיזו שעה המסך נכבה ונדלק כל יום'],
  ['s-life','🗓️','היום שלו',null],
  ['s-gest','👆','מגע והודעות מוכנות','מה קורה כשנוגעים, מה שולחים מהבאדי'],
  ['s-friends','👋','חברים וקבוצה','קבוצה, משחקים וביקורים'],
  ['s-conn','🔌','חיבורים','גוגל ויומנים, AI, ספוטיפיי, אלקסה, טלגרם'],
  ['s-mem','🧠','מה הוא זוכר','זיכרון, משימות, תזכורות ומסמכים'],
  ['s-screens','📺','מסכים','אייפד, מחשב, השעון, מסך עגול, לוח שנה'],
  ['s-adv','⚙️','עוד','איפוס ומצב בדיקה']];

function layout(){
  const root=$('meRoot'),gl=root&&root.querySelector('ul.glist');if(!gl||!$('meSub'))return;

  /* screens: one place (was a root row + a card inside friends, both making the same pairing code) */
  const scr=page('s-screens','מסכים');const sc=card(scr,'lyScrCard');
  if(!$('lyHomeOpen')){const it=el('div','it'),lb=el('div','lb','פיקורו על מסך הבית');lb.append(el('small',null,'אייקון בטלפון שפותח רק את פיקורו, במסך מלא (בלי ההגדרות).'));
    const b=el('button',null,'הוספה');b.type='button';b.id='lyHomeOpen';b.onclick=()=>{try{window.BuddyScreenLink.home()}catch(e){}};it.append(lb,b);sc.prepend(it)}
  if(!$('lyScrOpen')){const it=el('div','it'),lb=el('div','lb','להפוך מסך לבאדי');lb.append(el('small',null,'אייפד, מחשב או כל מסך: סורקים ריבוע (או מקלידים קוד) וזהו.'));
    const b=el('button',null,'פתיחה');b.type='button';b.id='lyScrOpen';b.onclick=()=>{try{window.BuddyScreenLink.open()}catch(_){}};it.append(lb,b);sc.prepend(it)}
  if(!$('lyRound')){const it=el('div','it'),lb=el('div','lb','המסך העגול (פיקורו)');lb.append(el('small',null,'מתקינים פעם אחת מהמחשב ב-Chrome, דרך הכבל. אחרי זה מחברים אותו כאן עם הקוד, כמו כל מסך.'));
    const b=el('button',null,'קישור להתקנה');b.type='button';b.id='lyRound';const url=location.origin+location.pathname.replace(/[^/]*$/,'')+'flash.html';
    b.onclick=async()=>{try{if(navigator.share){await navigator.share({title:'התקנת פיקורו',text:'פותחים את הקישור ב-Chrome במחשב:',url});return}}catch(e){if(e&&e.name==='AbortError')return}try{await navigator.clipboard.writeText(url);b.textContent='הקישור הועתק'}catch(_){location.href=url}};
    it.append(lb,b);sc.append(it)}
  /* watch (Gal 2026-12-13): the root list hides rows it doesn't know, so the watch entry lives here */
  if(!$('lyWatchOpen')){const it=el('div','it'),lb=el('div','lb','פיקורו בשעון');lb.append(el('small',null,'לחבר את השעון עם הקוד שמופיע בו, או פרצוף שעון.'));
    const b=el('button',null,'פתיחה');b.type='button';b.id='lyWatchOpen';b.onclick=()=>{location.href='watch.html'};it.append(lb,b);const o=$('lyScrOpen');const oi=o&&o.closest('.it');if(oi)oi.after(it);else sc.prepend(it)}
  /* e-ink calendar (Gal 2026-12-15): the TRMNL panel on the desk, see einklink.js */
  if(!$('lyEink')){const it=el('div','it'),lb=el('div','lb','לוח שנה E-Ink');lb.append(el('small',null,'היומן שלך על מסך הנייר שעל השולחן: חיבור, תצוגה ויומנים.'));
    const b=el('button',null,'פתיחה');b.type='button';b.id='lyEink';b.onclick=()=>{try{window.BuddyEink.open()}catch(_){}};it.append(lb,b);const w=$('lyWatchOpen');const wi=w&&w.closest('.it');if(wi)wi.after(it);else sc.append(it)}
  const cc=$('cloudCard');if(cc){if(cc.parentNode!==scr)scr.append(cc);hide(item(cc,'לחבר מסך נוסף'))}

  /* look: + the full figure; stand colour was preview-only; night dim belongs with quiet */
  const look=page('s-look','מראה');const fig=$('s-fig');
  if(fig&&look&&fig.children.length){h2(look,'הדמות המלאה','lyFigH');look.append(...fig.children)}
  hide(itemOf($('standCols')));
  {const c2=item(look,'צבע שני');const l=c2&&c2.querySelector('.lb');if(l&&l.firstChild&&l.firstChild.nodeType===3)l.firstChild.textContent='צבע האישון'}
  {const g1=item(look,'זוהר סביב המסך');const l=g1&&g1.querySelector('.lb');if(l&&l.firstChild&&l.firstChild.nodeType===3)l.firstChild.textContent='טבעת כשמגיעה הודעה'}
  const snd=page('s-sound','צלילים ושקט'),sndCard=snd&&snd.querySelector('.card');
  /* "סוג הקולות" (animal / chimes / beeps) was never wired to any sound, and "איך הוא מדבר" in voice already picks how he sounds */
  hide(itemOf(document.querySelector('#s-sound [data-k="voice"]')));
  const dim=itemOf($('f-dim'));if(dim&&sndCard&&dim.parentNode!==sndCard)sndCard.append(dim);

  /* Gal 2026-12-22: on Android every restart of the name listening makes a system beep no page can mute, so its switch is also here while it's on */
  {const bw=$('bvWake');if(bw&&sndCard&&/Android/.test(navigator.userAgent)){let it=$('lyWakeIt');if(!it&&bw.checked){it=el('div','it');it.id='lyWakeIt';const lb=el('label',null,'להקשיב לשם שלו');lb.htmlFor='lyWake';lb.append(el('small',null,'אנדרואיד עצמו מצפצף בכל פעם שההקשבה מתחדשת, ואי אפשר להשתיק רק את זה. כיבוי ההקשבה מפסיק את הצפצוף, ואז מדברים איתו דרך כפתור המיקרופון.'));
    const c=el('input','tg');c.type='checkbox';c.id='lyWake';c.onchange=()=>{bw.checked=c.checked;bw.dispatchEvent(new Event('change',{bubbles:true}))};it.append(lb,c);const ss=sndCard.querySelector('[data-k="selfSnd"]');const si=itemOf(ss);si?si.after(it):sndCard.append(it)}
    if(it&&$('lyWake').checked!==bw.checked)$('lyWake').checked=bw.checked}}

  /* voice.js page: keep voice + hearing; brain and connections -> 'חיבורים'; documents and memory -> 'מה הוא זוכר' */
  const v=$('s-voice');
  if(v){v.dataset.title='קול ודיבור';const cn=page('s-conn','חיבורים'),mm=page('s-mem','מה הוא זוכר');
    moveBlock(v,'מוח',cn);moveBlock(v,'חיבורים',cn);moveBlock(v,'מה הוא זוכר',mm);moveBlock(v,'מסמכים',mm);
    for(const h of cn.querySelectorAll('h2'))if(h.textContent.trim()==='חיבורים')h.textContent='שירותים';
    for(const h of cn.querySelectorAll('h2'))if(h.textContent.trim().startsWith('מוח'))h.textContent='מוח AI (לא חובה)';
    /* backup brain sits next to the Gemini key */
    const bb=item(cn,'מוח גיבוי'),gk=itemOf($('bvKey'));if(bb&&gk&&bb.previousElementSibling!==gk)gk.after(bb);
    /* Spotify remote choice sits right under Spotify (Gal 2026-12-13) */
    {const sr=$('spRemoteIt'),spi=itemOf($('bvSp'));if(sr&&spi&&spi.nextElementSibling!==sr)spi.after(sr)}
    /* Home Assistant is not used (home runs through Alexa) */
    hide(item(cn,'בית חכם'));
    /* the first h2 on the memory page duplicates the page title */
    const mh=mm.querySelector(':scope>h2');if(mh&&mh.textContent.trim().startsWith('מה הוא זוכר'))hide(mh)}

  /* his day: work life + assistant + holidays in one page. iCal and the demo birthdays are replaced by the Google bridge (🎈 events) */
  const life=page('s-life','היום שלו'),help=$('s-help');
  if(life&&help){const hc=help.querySelector('.card');if(hc&&hc.children.length){const c=card(life,'lyHelpCard');h2(life,'עוזר','lyHelpH').after(c);c.append(...hc.children)}}
  hide(itemOf($('f-calu')));
  /* holidays + screen marks get their own heading, after the assistant */
  if(life){const lc=life.querySelector(':scope>.card');const hol=['מתחפש בחגים','באילו חגים','כמה זמן בחג','סימנים שנשארים','הסתרת משהו'].map(t=>item(lc,t)).filter(Boolean);
    if(hol.length){const hc3=card(life,'lyHolCard');const hh=h2(life,'חגים','lyHolH');hh.after(hc3);hc3.append(...hol)}
    const hc4=$('lyHelpCard'),hh4=$('lyHelpH');if(hc4&&hh4&&lc&&hh4.previousElementSibling!==lc){lc.after(hh4);hh4.after(hc4)}
    const bn=$('lyBdNote');if(bn&&hc4&&hc4.nextElementSibling!==bn)hc4.after(bn)}
  if(help){const b=$('bdays');if(b){hide(b);const n=b.previousElementSibling;if(n&&n.classList.contains('note'))hide(n)}}
  if(life&&!$('lyBdNote')){const n=el('p','note','ימי הולדת: מוסיפים ביומן גוגל אירוע שנתי עם 🎈 ושם (למשל 🎈דנה). ביום עצמו הוא חוגג ומזכיר.');n.id='lyBdNote';const hc2=$('lyHelpCard');if(hc2)hc2.after(n)}

  /* touch + ready messages */
  const g=page('s-gest','מגע והודעות מוכנות'),q=$('s-quick');
  if(g&&q&&q.children.length){h2(g,'הודעות מוכנות','lyQuickH');g.append(...q.children)}

  /* friends + group in one page; per-friend demo list ("names are examples") removed; hearts toggle lives with friends */
  const fr=page('s-friends','חברים וקבוצה');
  const gc=$('grpCard');if(gc&&fr){const box=gc.closest('.card')||gc;if(box.parentNode!==fr)fr.prepend(box)}
  const fl=$('friends');if(fl){hide(fl);const n=fl.previousElementSibling;if(n&&n.classList.contains('note'))hide(n)}
  const hug=itemOf($('f-hug')),frc=fr&&[...fr.querySelectorAll(':scope>.card')].find(c=>c.querySelector('[data-k="play"]'));if(hug&&frc&&hug.parentNode!==frc)frc.append(hug);

  /* more: only reset + test mode */
  const adv=$('s-adv');if(adv){hide(itemOf($('copy')));adv.querySelectorAll('details').forEach(hide)}

  /* root list */
  for(const li of gl.querySelectorAll(':scope>li'))li.dataset.ly||(li.dataset.ly='old');
  for(const[id,ic,t,s]of ROOT){if(!$(id))continue;const all=[...gl.querySelectorAll(`button[data-page="${id}"]`)];let b=all[0];let li=b&&b.closest('li');
    /* a module's own row wins over one made here before the module loaded */
    if(all.length>1){const own=all.find(x=>x.closest('li').dataset.ly==='old')||all[0];b=own;li=own.closest('li');for(const x of all)if(x!==own)x.closest('li').remove()}
    if(!li){li=el('li');b=el('button');b.type='button';b.dataset.page=id;const tx=el('span');tx.append(el('b',null,t),el('small',null,s||''));b.append(el('span','gi',ic),tx,el('span','chev','‹'));li.append(b)}
    li.dataset.ly='on';const gi=b.querySelector('.gi');if(gi&&!gi.querySelector('img'))gi.textContent=ic;const bt=b.querySelector('b');if(bt)bt.textContent=t;
    if(s!=null){const sm=[...b.querySelectorAll('small')];let mine=sm.find(x=>x.dataset.ly);if(!mine){mine=el('small',null,s);mine.dataset.ly='1';if(sm[0]){sm[0].after(mine);sm.forEach(hide)}else{const bt2=b.querySelector('b');bt2&&bt2.after(mine)}}mine.textContent=s}
    gl.append(li)}
  for(const li of gl.querySelectorAll(':scope>li'))if(li.dataset.ly!=='on')hide(li);
}
let n=0;const run=()=>{try{layout()}catch(e){console.warn('settings layout',e)}};
const go=()=>{run();const t=setInterval(()=>{run();if(++n>40)clearInterval(t)},500);document.addEventListener('click',e=>{if(e.target.closest&&e.target.closest('[data-page],#meBtn,.gear,[aria-label*="הגדרות"]'))run()},true)};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',go);else go();
})();
