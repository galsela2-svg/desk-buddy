/* Display mode (Gal 2026-12-17): new Picoro (Muse avatar) or eyes+blob, on every screen.
   Choice lives in the group: docs coll 'settings', id 'display_<uid>' (newest wins, like group name).
   Muse seeded id 'display' with round_device_mode='picoro'. Settings UI toggles it. */
(function(){
'use strict';
let mode='blob',img=null,btn=null;
function ensureImg(){
  if(img)return img;
  img=document.createElement('img');
  img.src='picoro.png';img.alt='פיקורו';
  img.style.cssText='position:fixed;inset:0;margin:auto;width:min(92vmin,560px);height:min(92vmin,560px);object-fit:cover;border-radius:50%;z-index:4;pointer-events:none;display:none;animation:picoroBreath 4s ease-in-out infinite';
  const st=document.createElement('style');
  st.textContent='@keyframes picoroBreath{0%,100%{transform:scale(1)}50%{transform:scale(1.02)}}';
  document.head.append(st);document.body.append(img);
  return img;
}
function apply(){
  ensureImg().style.display=mode==='picoro'?'block':'none';
  if(btn)btn.querySelector('b').textContent=mode==='picoro'?'מצב תצוגה: פיקורו החדש':'מצב תצוגה: עיניים ובלוב';
}
let ownSb=null;
async function ctx(){
  const BS=window.BuddyServer;
  if(BS){await BS.ready;if(BS.client&&BS.group)return{sb:BS.client,grp:BS.group,uid:BS.uid}}
  /* buddy screen (buddy.html): no BuddyServer, use the screen's own session + pairing */
  try{
    const P=JSON.parse(localStorage.getItem('buddyScreen1')||'null');
    const CFG=window.BUDDY_SERVER||{};
    if(!P||!P.grp||!window.supabase||!CFG.url)return null;
    if(!ownSb)ownSb=window.supabase.createClient(CFG.url,CFG.key,{auth:{persistSession:true,autoRefreshToken:true,storageKey:'buddy-screen-auth'}});
    const{data:{session}}=await ownSb.auth.getSession();
    return{sb:ownSb,grp:P.grp,uid:session&&session.user.id};
  }catch(e){return null}
}
async function readMode(){
  try{
    const c=await ctx();if(!c)return;const sb=c.sb,grp=c.grp;
    const r=await sb.from('docs').select('data,at').eq('grp',grp).eq('coll','settings').like('id','display%').order('at',{ascending:false}).limit(1);
    const d=r.data&&r.data[0]&&r.data[0].data;
    if(d&&(d.round_device_mode==='picoro'||d.round_device_mode==='blob')){mode=d.round_device_mode;apply()}
  }catch(e){}
}
async function setMode(m){
  mode=m;apply();
  try{
    const c=await ctx();if(!c||!c.uid)return;
    await c.sb.from('docs').upsert({grp:c.grp,coll:'settings',id:'display_'+c.uid,
      data:{round_device_mode:m,options:['picoro','blob'],at:Date.now()},at:Date.now(),created_by:c.uid,updated_at:new Date().toISOString()});
  }catch(e){}
}
function addSettingsButton(){
  const gl=document.querySelector('#meRoot .glist');
  if(!gl||document.getElementById('dispModeBtn'))return;
  const li=document.createElement('li');
  btn=document.createElement('button');btn.id='dispModeBtn';btn.type='button';
  btn.innerHTML='<span class="gi">🟢</span><span><b></b><small>לחיצה מחליפה בין פיקורו החדש לעיניים ובלוב, בכל המסכים</small></span><span class="chev">‹</span>';
  btn.onclick=()=>setMode(mode==='picoro'?'blob':'picoro');
  li.append(btn);gl.prepend(li);apply();
}
function init(){ensureImg();addSettingsButton();readMode();setInterval(readMode,5000)}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
window.PikoroDisplay={get mode(){return mode},set:setMode};
})();
