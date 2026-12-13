/* Pikoro radio (Gal 2026-12-13): live Israeli stations inside the buddy.
   Plays in the app and on the buddy screen, by tap or by Hebrew voice/text ("תדליק רדיו", "תעביר לגלגלצ", "תכבה את הרדיו").
   The buddy reacts on screen: station name along the rim with a radio icon, amber ring, bobs to music stations,
   listens and nods on talk stations. Each station has backup addresses; if one fails the next is tried.
   Test page: add ?radiotest to the address and every address is checked (muted). */
(function(){'use strict';
const K='buddyRadio1';
/* bpm = rough tempo for the bobbing; talk = mostly talk, so he listens instead of dancing */
const ST=[
 {id:'glglz',n:'גלגלצ',f:'91.8',bpm:116,al:['91.8','גלגלצ','גלגל"צ','גלגלץ','גלגל צ'],u:['https://glzicylv01.bynetcdn.com/glglz_mp3','https://glzwizzlv.bynetcdn.com/glglz_mp3?awCollectionId=misc&awEpisodeId=glglz','https://api.bynetcdn.com/Redirector/glz/glglz/ICE-LIVE']},
 {id:'glz',n:'גלי צה"ל',f:'102.3',talk:1,al:['102.3','גלי צהל','גלי צה"ל','גלצ','גל"צ','גלי צה״ל'],u:['https://glzwizzlv.bynetcdn.com/glz_mp3?awCollectionId=misc&awEpisodeId=glz','https://glzicylv01.bynetcdn.com/glz_mp3','https://api.bynetcdn.com/Redirector/glz/glz/ICE-LIVE']},
 {id:'kan88',n:'כאן 88',f:'88',bpm:100,al:['כאן 88','88','שמונים ושמונה','כאן שמונים ושמונה'],u:['https://playerservices.streamtheworld.com/api/livestream-redirect/KAN_88.mp3','https://29073.live.streamtheworld.com/KAN_88.mp3','https://27943.live.streamtheworld.com/KAN_88.mp3','https://kancdn.medonecdn.net/livehls/oil/kancdn-live/live/radio/kan_88/live.livx/playlist.m3u8?renditions']},
 {id:'kang',n:'כאן גימל',f:'97.8',bpm:104,al:['97.8','כאן גימל','גימל','רשת ג','כאן ג','רשת גימל'],u:['https://playerservices.streamtheworld.com/api/livestream-redirect/KAN_GIMMEL.mp3','https://27873.live.streamtheworld.com/KAN_GIMMEL.mp3']},
 {id:'eco99',n:'אקו 99',f:'99',bpm:112,al:['אקו 99','99fm','99 fm','אקו','99','eco','תשעים ותשע'],u:['https://eco01.livecdn.biz/ecolive/99fm_aac/icecast.audio','https://eco-live.mediacast.co.il/99fm_aac']},
 {id:'r100',n:'רדיוס 100',f:'100',bpm:120,al:['רדיוס','100fm','100 fm','מאה אף אם','רדיו 100','100'],u:['https://cdn.cybercdn.live/Radios_100FM/Audio/icecast.audio']},
 {id:'tlv102',n:'רדיו תל אביב',f:'102',bpm:115,al:['תל אביב','102','מאה ושתיים'],u:['https://102.livecdn.biz/102fm_aac']},
 {id:'nost',n:'נוסטלגי',f:'96.3',bpm:108,al:['נוסטלגי','נוסטלגיה','96.3','96','963'],u:['https://cdna.streamgates.net/radios-audio/Nostalgia_963fm/icecast.audio']},
 {id:'90s',n:'שנות ה-90',f:'',bpm:118,al:['שנות ה-90','שנות התשעים','ניינטיז','90'],u:['https://gb25.streamgates.net/radios-audio/10090s/icecast.audio']},
 {id:'musica',n:'קול המוזיקה',f:'',bpm:66,al:['קול המוזיקה','קלאסית','מוזיקה קלאסית','קלאסי'],u:['https://playerservices.streamtheworld.com/api/livestream-redirect/KAN_KOL_HAMUSICA.mp3']},
 {id:'kanb',n:'כאן ב',f:'95.5',talk:1,al:['95.5','כאן ב','רשת ב','רשת בית','כאן בית'],u:['https://playerservices.streamtheworld.com/api/livestream-redirect/KAN_BET.mp3','https://28563.live.streamtheworld.com/KAN_BET.mp3','https://r.il.cdn-redge.media/livehls/oil/kancdn-live/live/radio/kan_reshet_bet/live.livx/playlist.m3u8?renditions']},
 {id:'103',n:'103FM',f:'103',talk:1,al:['103','מאה ושלוש','103fm','103 fm'],u:['https://cdn.cybercdn.live/103FM/Live/icecast.audio']}];
const $=id=>document.getElementById(id);
const load=()=>{try{return JSON.parse(localStorage.getItem(K))||{}}catch(e){return{}}};
let S=load();const save=()=>{try{localStorage.setItem(K,JSON.stringify(S))}catch(e){}};
const byId=id=>ST.find(s=>s.id===id);
/* favourites (Gal): chosen in the phone app, kept in buddyRadioFav1, which cloud.js syncs to every screen of the buddy */
const FAV0=['nost','kang','r100','eco99','103','glglz'],FK='buddyRadioFav1';
function favs(){let f=null;try{f=JSON.parse(localStorage.getItem(FK)||'null')}catch(e){}return Array.isArray(f)?f.filter(byId):FAV0}
function setFavs(f){try{localStorage.setItem(FK,JSON.stringify(f))}catch(e){}try{window.BuddyCloud&&window.BuddyCloud.push&&window.BuddyCloud.push()}catch(e){}}
const first=()=>byId(S.last)||byId(favs()[0])||ST[0];
function sim(k,o={}){const f=$('simFrame');const w=f&&!f.hidden&&f.contentWindow;if(!w)return;try{w.postMessage({buddy:'voice',k,...o},/^https?:$/.test(location.protocol)?location.origin:'*')}catch(e){}}
const SILENT='data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=';
const el=new Audio();el.preload='none';el.setAttribute('playsinline','');
let cur=null,ui=0,want=false,stallT=0,tries=0,unlocked=false,state='off';/* off | tuning | on | fail */
/* iPhone ignores volume on media elements, so there we can only mute */
const canVol=(()=>{try{const a=new Audio();a.volume=.5;return Math.abs(a.volume-.5)<.01}catch(e){return false}})();
if(S.vol==null)S.vol=1;
/* iPhone plays sound from code only after the page was touched once: unlock the player on the first touch */
function unlock(){if(unlocked||want)return;unlocked=true;try{el.src=SILENT;el.muted=true;const p=el.play();p&&p.then(()=>{if(!want){el.pause();el.muted=false}}).catch(()=>{unlocked=false;el.muted=false})}catch(e){unlocked=false}}
addEventListener('pointerdown',unlock,{capture:true,passive:true});
function setState(s){state=s;render();if(s==='on'){const d=$('rdDial');if(d&&!d.hidden){clearTimeout(dialT);dialT=setTimeout(dialClose,1800)}}try{window.dispatchEvent(new CustomEvent('buddyradio',{detail:{state:s,id:cur&&cur.id}}))}catch(e){}}
function simOn(){if(!cur)return;sim('music',{on:1,title:cur.n,artist:'רדיו'+(cur.f?' '+cur.f:''),bpm:cur.bpm||0,src:'radio',talk:cur.talk?1:0})}
function tryUrl(){if(!cur)return;const u=cur.u[ui];if(!u){fail();return}clearTimeout(stallT);el.muted=false;el.src=u;try{el.load()}catch(e){}
 const p=el.play();if(p&&p.catch)p.catch(err=>{if(err&&err.name==='NotAllowedError'){want=false;setState('off');say('צריך לגעת במסך פעם אחת, ואז אני מדליק.');return}next()});
 stallT=setTimeout(()=>{if(state==='tuning')next()},9000)}
function next(){if(!want)return;ui++;if(ui<cur.u.length)tryUrl();else fail()}
function fail(){clearTimeout(stallT);want=false;try{el.pause()}catch(e){}setState('fail');sim('music',{on:0});say(`${cur?cur.n:'התחנה'} לא עונה כרגע. ננסה תחנה אחרת?`)}
el.addEventListener('playing',()=>{if(!want)return;clearTimeout(stallT);tries=0;if(state!=='on'){setState('on');simOn();media()}});
el.addEventListener('error',()=>{if(want&&el.src&&el.src!==SILENT)next()});
el.addEventListener('stalled',()=>{if(want&&state==='on'){clearTimeout(stallT);stallT=setTimeout(()=>{if(want&&el.paused)reconnect()},6000)}});
el.addEventListener('pause',()=>{if(want&&state==='on'&&!el.ended){/* paused by the system (call, other app): show it as stopped */setTimeout(()=>{if(want&&el.paused){want=false;setState('off');sim('music',{on:0})}},1500)}});
el.addEventListener('ended',()=>{if(want)reconnect()});
function reconnect(){if(!want||!cur||tries>3)return fail();tries++;setState('tuning');tryUrl()}
function play(id){const s=byId(id)||cur||first();const sw=cur&&cur.id!==s.id&&state==='on';cur=s;ui=0;tries=0;want=true;S.last=s.id;save();setState('tuning');sim('radioTune',{sw:sw?1:0});tryUrl();return s}
function stop(){want=false;clearTimeout(stallT);try{el.pause();el.removeAttribute('src');el.load()}catch(e){}setState('off');sim('music',{on:0});try{navigator.mediaSession&&(navigator.mediaSession.playbackState='none')}catch(e){}}
function nextSt(d){const L=favs().length?favs():ST.map(x=>x.id);const i=cur?L.indexOf(cur.id):-1;return play(L[(i+(d||1)+L.length*2)%L.length])}
function playing(){return want&&(state==='on'||state==='tuning')}
function setVol(v){S.vol=Math.max(.05,Math.min(1,v));save();if(canVol)el.volume=S.vol*duckF}
function media(){try{const ms=navigator.mediaSession;if(!ms||!cur)return;ms.metadata=new MediaMetadata({title:cur.n,artist:'רדיו'+(cur.f?' '+cur.f+' FM':''),album:'פיקורו',artwork:[{src:'icon-512.png',sizes:'512x512',type:'image/png'}]});ms.playbackState='playing';
 ms.setActionHandler('pause',stop);ms.setActionHandler('stop',stop);ms.setActionHandler('play',()=>play());ms.setActionHandler('nexttrack',()=>nextSt(1));ms.setActionHandler('previoustrack',()=>nextSt(-1))}catch(e){}}
/* quieter while he talks, silent while he listens to you (so the mic does not hear the radio) */
let duckF=1;setInterval(()=>{if(!want)return;let b={};try{b=window.BuddyVoice&&window.BuddyVoice.busy?window.BuddyVoice.busy():{}}catch(e){}
 const f=b.listen?0:b.talk?.25:1;if(f===duckF)return;duckF=f;if(canVol){el.muted=f===0;el.volume=S.vol*(f||1)}else el.muted=f<1},250);
/* keep the buddy showing the station (Spotify going quiet must not wipe it) */
setInterval(()=>{if(state==='on')simOn()},15000);
function say(t){try{const V=window.BuddyVoice;if(V&&V.speak)V.speak(t);else if(sheetOpen())msg(t)}catch(e){}}

/* ---------- Hebrew commands ---------- */
const norm=t=>String(t||'').replace(/[״]/g,'"').replace(/[׳]/g,"'").replace(/[?!,]|\.(?!\d)/g,' ').replace(/\s+/g,' ').trim();
/* weak names (numbers, city names, genres) count only when the sentence is clearly about radio */
const WEAK=/^(?:\d+|תל אביב|קלאסית|קלאסי|מוזיקה קלאסית|מאה|מאה ושתיים|מאה ושלוש|תשעים ותשע|שמונים ושמונה|ניינטיז|נוסטלגיה|eco|אקו)$/i;
function findSt(q,radioCtx){let best=null,bl=0;for(const s of ST)for(const a of s.al){if(WEAK.test(a)&&!radioCtx&&q!==a)continue;const esc=a.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/"/g,'"?');const re=new RegExp('(?:^|\\s)(?:ל|ב|ה|ל-|ב-)?'+esc+'(?=$|\\s)','i');if(re.test(q)&&a.length>bl){best=s;bl=a.length}}return best}
const PICK=['על זה!','אחלה בחירה.','יאללה!','מכוון...','בשמחה.'];
const pick=a=>a[Math.floor(Math.random()*a.length)];
function intent(Q){const q=norm(Q);if(!q)return null;const radioW=/רדיו|תחנ/.test(q);
 if(/(?:תכבה|תכבי|כבה|תסגור|תסגרי|סגור|תעצור|תעצרי|עצור|תפסיק|תפסיקי|הפסק|תשתיק|תשתיקי|די עם)\s+(?:את\s+)?(?:ה)?רדיו/.test(q)||(playing()&&/^(?:תכבה|תעצור|תפסיק|תשתיק|שקט|די|מספיק|עצור|תכבי|תעצרי)(?:\s+(?:את\s+)?(?:זה|ה?מוזיקה|ה?שיר))?$/.test(q))){if(!want&&state!=='fail')return{say:'הרדיו כבר כבוי.'};stop();return{say:pick(['כיביתי.','שקט. מה, נגמרה המסיבה?','כבוי. אני ממשיך לזמזם בראש.']),mood:'neutral'}}
 if(/(?:תחנה|ה?תחנה)\s+(?:הבאה|אחרת)|(?:תעביר|תעבירי|תחליף|תחליפי|העבר|החלף)\s+(?:את\s+ה)?תחנה|תחנה הבאה/.test(q)){if(!cur&&!S.last){const f=first();return{say:`מדליק ${f.n}.`,mood:'excited',_do:()=>play(f.id)}}const s=nextSt(1);return{say:`${s.n}.`,mood:'excited'}}
 if(/(?:תחנה|ה?תחנה)\s+(?:הקודמת)|(?:תחזיר|תחזירי)\s+(?:ל)?תחנה/.test(q)){const s=nextSt(-1);return{say:`${s.n}.`,mood:'excited'}}
 if(/(?:איזה|איזו|מה ה|מה)\s*תחנה|מה (?:מתנגן|יש|שומעים) ב?רדיו/.test(q))return{say:playing()&&cur?`זה ${cur.n}${cur.f?', '+cur.f+' אף אם':''}.`:'הרדיו כבוי עכשיו.'};
 if(playing()&&/(?:תגביר|תגבירי|יותר חזק|תעלה את ה?(?:רדיו|ווליום|עוצמה))/.test(q)){if(!canVol)return{say:'בטלפון הזה מגבירים בכפתורים שבצד.'};setVol(S.vol+.25);return{say:'יותר חזק!',mood:'excited'}}
 if(playing()&&/(?:תנמיך|תנמיכי|יותר (?:בשקט|חלש)|תוריד את ה?(?:רדיו|ווליום|עוצמה))/.test(q)){if(!canVol)return{say:'בטלפון הזה מנמיכים בכפתורים שבצד.'};setVol(S.vol-.25);return{say:'הנמכתי.',mood:'neutral'}}
 const st=findSt(q,radioW||/\bfm\b|אף אם/i.test(q)||(playing()&&/^(?:תעביר|תעבירי|העבר|תחליף|תחליפי|תכוון|תכווני)\s/.test(q)));const verb=/(?:^|\s)(?:תדליק|תדליקי|הדלק|תפעיל|תפעילי|הפעל|תשים|תשימי|שים|תנגן|תנגני|תעביר|תעבירי|העבר|תחליף|תחליפי|תכוון|תכווני|בוא נשמע|נשמע|רוצה|אפשר)(?:\s|$)/.test(q);
 if(st&&(verb||radioW||q===st.al.find(a=>q===a)||q.split(' ').length<=2)){const was=playing()&&cur&&cur.id===st.id;if(was)return{say:`כבר על ${st.n}.`};return{say:`${pick(PICK)} ${st.n}.`,mood:'excited',_do:()=>play(st.id)}}
 if(radioW&&(verb||/^(?:רדיו|ה?רדיו בבקשה)$/.test(q))){const s=first();if(playing())return{say:`כבר דולק, ${cur.n}.`};return{say:`מדליק ${s.n}.`,mood:'excited',_do:()=>play(s.id)}}
 return null}
/* called by voice.js before anything else */
function handle(Q){const r=intent(Q);if(!r)return null;if(r._do){const f=r._do;delete r._do;f()}return r}

/* ---------- the station sheet (app + buddy screen) ---------- */
const CSS=`.rd-sheet{position:fixed;inset:0;z-index:9000;display:flex;align-items:flex-end;justify-content:center;background:rgba(0,0,0,.55);opacity:0;transition:opacity .25s;direction:rtl}
.rd-sheet.on{opacity:1}.rd-sheet[hidden]{display:none}
.rd-card{width:min(520px,100%);max-height:86dvh;overflow:auto;background:var(--card2,#1b1922);border:1px solid var(--line,rgba(255,255,255,.1));border-radius:26px 26px 0 0;padding:18px 16px max(16px,env(safe-area-inset-bottom));transform:translateY(30px);transition:transform .3s cubic-bezier(.2,.9,.3,1.2);color:var(--ink,#f4f1f8);font-family:inherit}
.rd-sheet.on .rd-card{transform:none}
.rd-head{display:flex;align-items:center;gap:10px;margin-bottom:12px}.rd-head h2{flex:1;margin:0;font-size:20px;font-weight:700}
.rd-x{width:40px;height:40px;border-radius:50%;border:0;background:rgba(255,255,255,.08);color:inherit;font-size:20px}
.rd-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.rd-sub{grid-column:1/-1;font-size:13px;color:var(--dim,#a9a1b5);margin:12px 2px 6px}.rd-sub:first-child{margin-top:0}
.rd-cell{position:relative;display:flex}.rd-cell .rd-st{flex:1;padding-top:14px}
.rd-fav{position:absolute;top:0;inset-inline-end:0;width:32px;height:22px;border:0;border-radius:50%;background:transparent;color:rgba(255,255,255,.25);font-size:13px;line-height:1;padding:0}
.rd-fav[aria-pressed=true]{color:#ffb040}
.rd-corner{position:fixed;z-index:5;bottom:max(8px,env(safe-area-inset-bottom));inset-inline-start:max(8px,env(safe-area-inset-left));width:64px;height:64px;border:0;background:transparent;padding:0;color:#fff;display:grid;place-items:center;opacity:0;transition:opacity .5s}
body.awake .rd-corner{opacity:.28}.rd-corner.on{opacity:.9!important;color:#ffb040}.rd-corner svg{width:28px;height:28px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}.rd-corner:focus-visible{opacity:.9;outline:2px solid #ffb040;border-radius:50%}
.rd-st{position:relative;min-height:64px;border-radius:16px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.04);color:inherit;font:inherit;font-size:15px;font-weight:600;padding:8px 6px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;line-height:1.2}
.rd-st small{font-size:12px;font-weight:400;color:var(--dim,#a9a1b5)}
.rd-st.on{border-color:#ffb040;background:rgba(255,176,64,.14);box-shadow:0 0 0 1px #ffb040 inset,0 0 18px rgba(255,176,64,.25)}
.rd-eq{display:none;gap:2px;height:12px;align-items:flex-end}.rd-st.on .rd-eq{display:flex}
.rd-eq i{width:3px;background:#ffb040;border-radius:2px;animation:rdEq .9s ease-in-out infinite}.rd-eq i:nth-child(2){animation-delay:-.3s}.rd-eq i:nth-child(3){animation-delay:-.6s}
.rd-st.tune .rd-eq{display:flex}.rd-st.tune .rd-eq i{animation-duration:.35s;opacity:.6}
@keyframes rdEq{0%,100%{height:3px}50%{height:12px}}
.rd-bar{display:flex;gap:10px;align-items:center;margin-top:14px}
.rd-stop{flex:1;min-height:50px;border-radius:16px;border:0;background:#ffb040;color:#1a1206;font:inherit;font-size:17px;font-weight:700}
.rd-stop[disabled]{background:rgba(255,255,255,.08);color:var(--dim,#a9a1b5)}
.rd-vol{flex:1;accent-color:#ffb040}
.rd-msg{min-height:20px;margin-top:10px;font-size:14px;color:#ffd38a;text-align:center}
.rd-tip{margin-top:8px;font-size:13px;color:var(--dim,#a9a1b5);text-align:center}
.rd-btn.on{box-shadow:0 0 0 2px #ffb040 inset}
@media (prefers-reduced-motion:reduce){.rd-sheet,.rd-card{transition:none}.rd-eq i{animation:none;height:8px}}`;
const ICON='<svg class="ico" viewBox="0 0 64 64" aria-hidden="true"><path d="M18 22 46 9" stroke="#c9c3d6" stroke-width="3.5" stroke-linecap="round"/><circle cx="46" cy="9" r="3.5" fill="#c9c3d6"/><rect x="6" y="20" width="52" height="36" rx="10" fill="#ff9f2e"/><rect x="6" y="20" width="52" height="11" rx="5" fill="#ffc067"/><circle cx="22" cy="41" r="10" fill="#3a2410"/><g fill="#ff9f2e"><circle cx="18.5" cy="37.5" r="1.6"/><circle cx="25.5" cy="37.5" r="1.6"/><circle cx="18.5" cy="44.5" r="1.6"/><circle cx="25.5" cy="44.5" r="1.6"/><circle cx="22" cy="41" r="1.6"/></g><rect x="37" y="35" width="15" height="6" rx="3" fill="#3a2410"/><circle cx="44.5" cy="48" r="4" fill="#3a2410"/></svg>';
function css(){if($('rdCss'))return;const s=document.createElement('style');s.id='rdCss';s.textContent=CSS;document.head.appendChild(s)}
function sheetOpen(){const s=$('rdSheet'),d=$('rdDial');return !!(s&&!s.hidden)||!!(d&&!d.hidden)}
function msg(t){const m=$('rdMsg');if(m)m.textContent=t||''}
/* ---------- round dial for the buddy itself (Gal): the picker is a circle like the buddy's screen.
   Favourites sit around the rim like a dial, a big round play/stop in the middle with the station name.
   Everything is sized from the circle, so on a big screen it simply grows. ---------- */
const DCSS=`.rd-dial{position:fixed;inset:0;z-index:9000;display:grid;place-items:center;background:rgba(0,0,0,.72);opacity:0;transition:opacity .3s;direction:rtl;font-family:Rubik,system-ui,-apple-system,sans-serif}
.rd-dial.on{opacity:1}.rd-dial[hidden]{display:none}
.rd-face{position:relative;width:var(--D);height:var(--D);border-radius:50%;background:radial-gradient(circle at 50% 45%,#17131d 0,#0a090d 62%,#000 100%);box-shadow:0 0 0 calc(var(--D)*.006) rgba(255,176,64,.35),0 0 calc(var(--D)*.08) rgba(255,176,64,.12);transform:scale(.86);transition:transform .45s cubic-bezier(.2,1.3,.4,1)}
.rd-dial.on .rd-face{transform:none}
.rd-face::before{content:'';position:absolute;inset:calc(var(--D)*.035);border-radius:50%;border:calc(var(--D)*.004) dashed rgba(255,176,64,.18)}
.rd-ds{position:absolute;width:var(--B);height:var(--B);margin:calc(var(--B)/-2) 0 0 calc(var(--B)/-2);border-radius:50%;border:calc(var(--D)*.005) solid rgba(255,255,255,.14);background:rgba(255,255,255,.05);color:#f4f1f8;font:inherit;font-weight:600;font-size:calc(var(--B)*.2);line-height:1.1;padding:0 calc(var(--B)*.08);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:calc(var(--B)*.03);transition:transform .2s,background .2s}
.rd-ds small{font-size:.72em;font-weight:400;color:#a9a1b5}
.rd-ds.on{border-color:#ffb040;background:rgba(255,176,64,.18);box-shadow:0 0 calc(var(--B)*.25) rgba(255,176,64,.35);transform:scale(1.08)}
.rd-ds.tune{border-color:rgba(255,176,64,.6);animation:rdPulse .5s ease-in-out infinite alternate}
@keyframes rdPulse{to{background:rgba(255,176,64,.12)}}
.rd-ds:active,.rd-mid:active{transform:scale(.94)}
.rd-mid{position:absolute;left:50%;top:50%;width:var(--C);height:var(--C);margin:calc(var(--C)/-2) 0 0 calc(var(--C)/-2);border-radius:50%;border:0;background:#ffb040;color:#1a1206;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:calc(var(--C)*.03);font:inherit;font-weight:700;font-size:calc(var(--C)*.12);box-shadow:0 0 calc(var(--C)*.35) rgba(255,176,64,.35)}
.rd-mid.off{background:rgba(255,255,255,.08);color:#f4f1f8;box-shadow:none}
.rd-mid svg{width:calc(var(--C)*.3);height:calc(var(--C)*.3);fill:currentColor}
.rd-dmsg{position:absolute;left:50%;top:calc(50% + var(--C)*.62);transform:translateX(-50%);width:calc(var(--D)*.5);text-align:center;font-size:calc(var(--D)*.03);color:#ffd38a;min-height:1em}
.rd-ded{position:absolute;left:50%;bottom:calc(var(--D)*.035);transform:translateX(-50%);border:0;background:transparent;color:#ffd38a;font:inherit;font-size:calc(var(--D)*.036);padding:calc(var(--D)*.015) calc(var(--D)*.03);border-radius:999px}
.rd-dx{position:absolute;left:50%;top:calc(var(--D)*.035);transform:translateX(-50%);width:calc(var(--D)*.11);height:calc(var(--D)*.11);border-radius:50%;border:0;background:transparent;color:rgba(255,255,255,.55);font-size:calc(var(--D)*.045)}
.rd-ds:focus-visible,.rd-mid:focus-visible,.rd-dx:focus-visible{outline:calc(var(--D)*.006) solid #9ff3e1;outline-offset:calc(var(--D)*.008)}
@media (prefers-reduced-motion:reduce){.rd-dial,.rd-face,.rd-ds{transition:none}.rd-ds.tune{animation:none}}`;
const PLAY='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>',STOP='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="6.5" width="11" height="11" rx="2"/></svg>';
function dialSize(){const d=$('rdDial');if(!d)return;const lv=$('live'),r=lv&&lv.offsetParent&&lv.getBoundingClientRect();let D=Math.min(innerWidth,innerHeight)*.94;const f=d.querySelector('.rd-face');
 if(r&&r.width>200){D=Math.min(r.width,r.height,innerWidth*.96);d.style.placeItems='start';if(f){f.style.position='absolute';f.style.left=(r.left+r.width/2-D/2)+'px';f.style.top=(r.top+r.height/2-D/2)+'px'}}else if(f){f.style.position='relative';f.style.left=f.style.top=''}
 const n=d.querySelectorAll('.rd-ds').length||1;
 const B=Math.min(D*.23,2*Math.PI*D*.355/n*.86);d.style.setProperty('--D',D+'px');d.style.setProperty('--B',B+'px');d.style.setProperty('--C',D*.3+'px');
 d.querySelectorAll('.rd-ds').forEach((b,i)=>{const a=-Math.PI/2+(i+.5)/n*Math.PI*2,r=D/2-B/2-D*.06;b.style.left=(D/2+Math.cos(a)*r)+'px';b.style.top=(D/2+Math.sin(a)*r)+'px'})}
function dialBuild(){let d=$('rdDial');if(!d){if(!$('rdDcss')){const c=document.createElement('style');c.id='rdDcss';c.textContent=DCSS;document.head.appendChild(c)}
  d=document.createElement('div');d.id='rdDial';d.className='rd-dial';d.hidden=true;d.setAttribute('role','dialog');d.setAttribute('aria-modal','true');d.setAttribute('aria-label','רדיו');document.body.appendChild(d);
  d.addEventListener('click',e=>{if(e.target===d){dialClose();return}if(e.target.closest('.rd-dx')){dialClose();return}if(e.target.closest('.rd-ded')){dialClose();setTimeout(sheetOpenFav,120);return}if(e.target.closest('.rd-mid')){msg('');if(want||state==='fail')stop();else play();return}
   const b=e.target.closest('[data-st]');if(!b)return;if(playing()&&cur&&cur.id===b.dataset.st){stop();return}play(b.dataset.st)});
  addEventListener('resize',dialSize);addEventListener('keydown',e=>{if(e.key==='Escape'&&!d.hidden)dialClose()})}
 let L=favs().map(byId);if(!L.length)L=ST.slice(0,8);L=L.slice(0,10);
 d.innerHTML=`<div class="rd-face"><button type="button" class="rd-dx" aria-label="סגירה">✕</button>${L.map(x=>`<button type="button" class="rd-ds" data-st="${x.id}"><span>${x.n}</span>${x.f&&!x.n.includes(x.f)?`<small>${x.f}</small>`:''}</button>`).join('')}<button type="button" class="rd-mid" aria-live="polite"></button><div class="rd-dmsg" id="rdMsg" role="status" aria-live="polite"></div>${IS_APP()?'<button type="button" class="rd-ded" aria-label="לבחור תחנות מועדפות">מועדפות</button>':''}</div>`;
 dialSize();render()}
function dialOpen(){dialBuild();const d=$('rdDial');lastFocus=document.activeElement;d.hidden=false;requestAnimationFrame(()=>d.classList.add('on'));setTimeout(()=>{const b=d.querySelector('.rd-ds.on')||d.querySelector('.rd-mid');b&&b.focus()},80)}
function dialClose(){const d=$('rdDial');if(!d)return;d.classList.remove('on');setTimeout(()=>{d.hidden=true},300);try{lastFocus&&lastFocus.focus()}catch(e){}}
let dialT=0;
const IS_APP=()=>!!$('doRow');
const stBtn=(s,star)=>`<div class="rd-cell"><button type="button" class="rd-st" data-st="${s.id}"><span>${s.n}</span><small>${(s.f&&!s.n.includes(s.f)?s.f+' · ':'')+(s.talk?'דיבורים':'מוזיקה')}</small><span class="rd-eq" aria-hidden="true"><i></i><i></i><i></i></span></button>${star?`<button type="button" class="rd-fav" data-fav="${s.id}" aria-label="${s.n.replace(/"/g,'&quot;')} במועדפות" aria-pressed="${favs().includes(s.id)}">★</button>`:''}</div>`;
function grid(){const g=$('rdGrid');if(!g)return;const F=favs(),app=IS_APP(),fs=F.map(byId),rest=ST.filter(x=>!F.includes(x.id));
 g.innerHTML=(app?'<div class="rd-sub">מועדפות. הן מופיעות על הבאדי. כוכב מוסיף או מוריד</div>':'')+`<div class="rd-grid">${fs.map(x=>stBtn(x,app)).join('')||'<div class="rd-sub">אין מועדפות עדיין</div>'}</div>`+((app||!fs.length)&&rest.length?`<div class="rd-sub">${app?'עוד תחנות':'תחנות'}</div><div class="rd-grid">${rest.map(x=>stBtn(x,app)).join('')}</div>`:'');render()}
function build(){if($('rdSheet'))return;css();const sh=document.createElement('div');sh.id='rdSheet';sh.className='rd-sheet';sh.hidden=true;sh.setAttribute('role','dialog');sh.setAttribute('aria-modal','true');sh.setAttribute('aria-labelledby','rdT');
 sh.innerHTML=`<div class="rd-card"><div class="rd-head"><h2 id="rdT">רדיו</h2><button type="button" class="rd-x" id="rdX" aria-label="סגירה">✕</button></div>
 <div id="rdGrid"></div>
 <div class="rd-bar"><button type="button" class="rd-stop" id="rdStop">כיבוי</button>${canVol?'<input type="range" class="rd-vol" id="rdVol" min="5" max="100" aria-label="עוצמה">':''}</div>
 <div class="rd-msg" id="rdMsg" role="status" aria-live="polite"></div><div class="rd-tip">אפשר גם להגיד לו: "תעביר לגלגלצ" או "תכבה את הרדיו"</div></div>`;
 document.body.appendChild(sh);
 sh.addEventListener('click',e=>{if(e.target===sh)close()});$('rdX').onclick=close;
 $('rdGrid').onclick=e=>{const fv=e.target.closest('[data-fav]');if(fv){const id=fv.dataset.fav;let F=favs().slice();F=F.includes(id)?F.filter(x=>x!==id):[...F,id];setFavs(F);grid();const nb=$('rdGrid').querySelector(`[data-fav="${id}"]`);nb&&nb.focus();return}
  const b=e.target.closest('[data-st]');if(!b)return;msg('');if(playing()&&cur&&cur.id===b.dataset.st){stop();return}play(b.dataset.st)};
 $('rdStop').onclick=()=>{msg('');if(want||state==='fail')stop();else play()};
 if($('rdVol')){$('rdVol').value=Math.round(S.vol*100);$('rdVol').oninput=e=>setVol(e.target.value/100)}
 addEventListener('keydown',e=>{if(e.key==='Escape'&&sheetOpen())close()});grid()}
let lastFocus=null;
function open(){dialOpen();clearTimeout(dialT)}
function sheetOpenFav(){build();const sh=$('rdSheet');lastFocus=document.activeElement;sh.hidden=false;requestAnimationFrame(()=>sh.classList.add('on'));grid();setTimeout(()=>{const b=sh.querySelector('.rd-st.on')||sh.querySelector('.rd-st');b&&b.focus()},60)}
function close(){const sh=$('rdSheet');if(!sh)return;sh.classList.remove('on');setTimeout(()=>{sh.hidden=true},250);try{lastFocus&&lastFocus.focus()}catch(e){}}
function render(){const dd=$('rdDial');if(dd){dd.querySelectorAll('.rd-ds').forEach(b=>{const me=cur&&b.dataset.st===cur.id;b.classList.toggle('on',me&&state==='on');b.classList.toggle('tune',me&&state==='tuning');b.setAttribute('aria-pressed',me&&want?'true':'false')});const m=dd.querySelector('.rd-mid');if(m){const on=want;m.classList.toggle('off',!on);m.innerHTML=(on?STOP:PLAY)+`<span>${on&&cur?cur.n:first().n}</span>`;m.setAttribute('aria-label',on?'כיבוי הרדיו':'להדליק '+first().n)}}
 const g=$('rdGrid');if(g)g.querySelectorAll('.rd-st').forEach(b=>{const me=cur&&b.dataset.st===cur.id;b.classList.toggle('on',me&&state==='on');b.classList.toggle('tune',me&&state==='tuning');b.setAttribute('aria-pressed',me&&want?'true':'false')});
 const sb=$('rdStop');if(sb){sb.textContent=want?'כיבוי':'להדליק '+first().n;}
 if(state==='tuning')msg('מכוון...');else if(state==='on')msg('');else if(state==='fail')msg((cur?cur.n:'התחנה')+' לא עונה כרגע. נסו תחנה אחרת.');
 const rc=$('rdCorner');if(rc)rc.classList.toggle('on',playing());const rb=$('rdBtn');if(rb){rb.classList.toggle('on',playing());const sp=rb.querySelector('span');if(sp)sp.textContent=playing()&&cur?cur.n:'רדיו'}}
/* app: a "radio" button in the "do with him" row */
function appBtn(){const row=$('doRow');if(!row||$('rdBtn'))return!!row;css();const b=document.createElement('button');b.type='button';b.id='rdBtn';b.className='rd-btn';b.innerHTML=ICON+'<span>רדיו</span>';b.setAttribute('aria-label','רדיו');b.onclick=open;row.appendChild(b);row.style.gridTemplateColumns='repeat('+row.children.length+',1fr)';render();return true}
/* buddy screen: a "radio" line in its menu */
function screenBtn(){const m=document.querySelector('#menuSheet .menu');if(!m||$('rdMenu'))return!!m;css();const c=document.createElement('button');c.type='button';c.id='rdCorner';c.className='rd-corner';c.setAttribute('aria-label','רדיו');c.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 8 17 3.5"/><rect x="3" y="8" width="18" height="12" rx="3"/><circle cx="9" cy="14" r="2.6"/><path d="M14.5 12.5h3.5M14.5 15.5h3.5"/></svg>';c.onclick=open;document.body.appendChild(c);const b=document.createElement('button');b.type='button';b.className='g';b.id='rdMenu';b.textContent='רדיו';b.onclick=()=>{const c=$('mClose');c&&c.click();setTimeout(open,50)};m.insertBefore(b,m.firstChild);return true}
addEventListener('message',e=>{const f=$('simFrame');if(!f||e.source!==f.contentWindow)return;const d=e.data;if(!d||d.buddy!=='radio')return;
 if(d.k==='open')open();
 else if(d.k==='stop'){if(want||state==='fail')stop();else{try{window.BuddyVoice&&window.BuddyVoice.musicStop&&window.BuddyVoice.musicStop()}catch(_){}}}});
addEventListener('storage',e=>{if((e.key===FK||e.key==='scr:'+FK)&&sheetOpen())grid()});
function boot(){if(/[?&]radiotest\b/.test(location.search))test()}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();

/* ---------- ?radiotest: check every address, muted ---------- */
async function test(){css();const box=document.createElement('div');box.style.cssText='position:fixed;inset:0;z-index:99999;background:#0e0d12;color:#fff;overflow:auto;padding:16px;font:14px/1.5 system-ui;direction:rtl';box.id='rdTest';box.innerHTML='<h2 style="margin:0 0 8px">בדיקת תחנות</h2><div id="rdTestOut"></div>';document.body.appendChild(box);const out=$('rdTestOut');
 const one=u=>new Promise(res=>{const a=new Audio();a.muted=true;let done=false;const fin=r=>{if(done)return;done=true;try{a.pause();a.removeAttribute('src');a.load()}catch(e){}res(r)};a.addEventListener('playing',()=>setTimeout(()=>fin(a.currentTime>0?'ok':'ok?'),1500));a.addEventListener('error',()=>fin('error'));setTimeout(()=>fin('timeout'),12000);a.src=u;const p=a.play();p&&p.catch(e=>fin('blocked '+e.name))});
 const res=[];for(const s of ST)for(const u of s.u){const r=await one(u);res.push([s.n,r,u]);const d=document.createElement('div');d.dataset.r=r;d.textContent=(r==='ok'?'✓ ':'✗ ')+s.n+' · '+r+' · '+u;d.style.color=r==='ok'?'#3dd68c':'#ff6b6b';out.appendChild(d)}
 const d=document.createElement('div');d.id='rdTestDone';d.textContent='סיום: '+res.filter(x=>x[1]==='ok').length+'/'+res.length;out.appendChild(d);window.__radioTest=res}

window.BuddyRadio={favs,stations:ST,play,stop,next:nextSt,open,close,handle,intent,playing,now:()=>playing()&&cur?cur.n:'',state:()=>state,current:()=>cur&&cur.id};
})();
