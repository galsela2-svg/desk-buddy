// Desk buddy service worker. VERSION is replaced by build.sh on each deploy.
const VERSION='20261224balls3d';
const CACHE='buddy-'+VERSION;
const CORE=['./','index.html','sim.html','manifest.webmanifest','apple-touch-icon.png','icon-192.png',
  'motion.js','look.js','figure.js','noodle-data.js','noodle.js','eyegames.js','games.js','scenes.js','jelly.js','anim.js','anim-data.js','lottie_light_canvas.min.js','config.js','supabase.js','server.js','cloud.js','live.js','wide.js','home.html','buddy.html','buddy.webmanifest','screen.js','screenlink.js','qr.js','voice.js','radio.js','nightscreen.js'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>Promise.all(CORE.map(u=>c.add(new Request(u,{cache:'reload'})).catch(()=>{})))).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
// Pages: network first so updates show up, cache when offline. Always answers with a page:
// a failed answer here is what Safari shows as "the server stopped responding".
const OFFLINE='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body dir="rtl" style="background:#0E0D12;color:#eee;font:18px system-ui;display:grid;place-items:center;height:100vh;margin:0;text-align:center"><div><p>אין כרגע חיבור לאינטרנט</p><button onclick="location.reload()" style="font:inherit;padding:10px 20px;border-radius:20px;border:0">לנסות שוב</button></div>';
async function page(r){
  // Gal 2026-12-24: GitHub Pages' CDN keeps a page up to 10 minutes after a publish, so ask it for a fresh copy
  // (a throwaway query it ignores), else a reopen right after a publish still showed the old version
  const fresh=r.url+(r.url.includes('?')?'&':'?')+'_fresh='+Date.now();
  try{let res=await fetch(fresh,{cache:'no-store',credentials:'same-origin'}).catch(()=>null);if(!res||!res.ok)res=await fetch(r.url,{cache:'no-store',credentials:'same-origin'});if(res&&res.redirected)return Response.redirect(res.url,302);if(res&&(res.ok||res.status===404)){if(res.ok){const cp=res.clone();caches.open(CACHE).then(c=>c.put(r.url,cp)).catch(()=>{})}return res}throw new Error('status '+(res&&res.status))}
  catch(err){
    const m=await caches.match(r,{ignoreSearch:true})||await caches.match(new URL(r.url).pathname.endsWith('/')?'./':'index.html',{ignoreSearch:true})||await caches.match('index.html',{ignoreSearch:true});
    if(m)return m;
    try{return await fetch(r)}catch(_){return new Response(OFFLINE,{headers:{'Content-Type':'text/html; charset=utf-8'}})}
  }
}
self.addEventListener('fetch',e=>{
  const r=e.request;if(r.method!=='GET')return;
  const u=new URL(r.url);
  if(u.pathname.includes('/firmware/'))return; // the round device's firmware: always fresh from the network
  // Pages: network first so updates show up, cache when offline.
  if(r.mode==='navigate'){e.respondWith(page(r));return}
  // Same-origin files and Google fonts: cache first.
  if(u.origin===location.origin||u.host.endsWith('gstatic.com')||u.host.endsWith('googleapis.com')){
    e.respondWith(caches.match(r).then(m=>m||fetch(r).then(res=>{if(res.ok||res.type==='opaque'){const cp=res.clone();caches.open(CACHE).then(c=>c.put(r,cp)).catch(()=>{})}return res})).catch(()=>fetch(r)));
  }
});
// Push notifications (used once the message server is connected).
self.addEventListener('push',e=>{let d={};try{d=e.data.json()}catch(_){d={body:e.data&&e.data.text()}}
  e.waitUntil(self.registration.showNotification(d.title||'הבאדי שלי',{body:d.body||'',icon:'icon-192.png',badge:'icon-192.png',tag:d.tag||'buddy',data:{url:d.url||'./'}}))});
self.addEventListener('notificationclick',e=>{e.notification.close();const url=(e.notification.data&&e.notification.data.url)||'./';
  e.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(ws=>{for(const w of ws){if('focus'in w)return w.focus()}return clients.openWindow(url)}))});
