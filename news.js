/* BuddyNews (Gal 2026-12-13): current top headlines from ynet's main RSS feed, for the buddy's news screen
   (swipe right-to-left) and the voice "תן לי בריף חדשות". The browser can't always read ynet directly (CORS),
   so it tries ynet itself first, then a few free public relays, remembers the one that worked, and caches 10 minutes.
   BuddyNews.get(force) -> Promise<[{t:title, d:summary, u:link, img, at:ms}]> (empty list if nothing could be reached). */
(function(){
 const FEED='https://www.ynet.co.il/Integration/StoryRss2.xml',KEY='buddyNews1',RK='buddyNewsRoute1',TTL=6e5,N=8;
 const enc=encodeURIComponent(FEED);
 const ROUTES=[
  ['direct',FEED,'xml'],
  ['allorigins','https://api.allorigins.win/raw?url='+enc,'xml'],
  ['corsproxy','https://corsproxy.io/?url='+enc,'xml'],
  ['codetabs','https://api.codetabs.com/v1/proxy?quest='+enc,'xml'],
  ['rss2json','https://api.rss2json.com/v1/api.json?rss_url='+enc,'json']];
 const clean=s=>String(s||'').replace(/<!\[CDATA\[|\]\]>/g,'').replace(/<[^>]*>/g,' ').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&nbsp;/g,' ').replace(/\s+/g,' ').trim();
 const imgOf=s=>{const m=/<img[^>]+src=['"]([^'"]+)/i.exec(String(s||''));return m?m[1]:''};
 function fromXml(txt){const doc=new DOMParser().parseFromString(txt,'text/xml');const it=[...doc.getElementsByTagName('item')];if(!it.length)throw new Error('no items');
  const g=(n,k)=>{const e=n.getElementsByTagName(k)[0];return e?e.textContent:''};
  return it.map(n=>({t:clean(g(n,'title')),d:clean(g(n,'description')),u:clean(g(n,'link')),img:imgOf(g(n,'description')),at:Date.parse(clean(g(n,'pubDate')))||0}))}
 function fromJson(j){if(!j||!j.items||!j.items.length)throw new Error('no items');
  return j.items.map(n=>({t:clean(n.title),d:clean(n.description),u:n.link||'',img:n.thumbnail||imgOf(n.description),at:Date.parse((n.pubDate||'').replace(' ','T'))||0}))}
 async function tryRoute(r){const c=new AbortController(),tm=setTimeout(()=>c.abort(),7000);
  try{const res=await fetch(r[1],{signal:c.signal,cache:'no-store'});if(!res.ok)throw new Error(res.status);
   const L=r[2]==='json'?fromJson(await res.json()):fromXml(await res.text());return L.filter(x=>x.t).slice(0,N)}finally{clearTimeout(tm)}}
 let busy=null;
 function cached(){try{return JSON.parse(localStorage.getItem(KEY)||'null')}catch(e){return null}}
 async function get(force){const C=cached();if(!force&&C&&Date.now()-C.at<TTL&&C.items&&C.items.length)return C.items;
  if(busy)return busy;
  busy=(async()=>{let first=null;try{first=localStorage.getItem(RK)}catch(e){}
   const order=ROUTES.slice().sort((a,b)=>(b[0]===first)-(a[0]===first));
   for(const r of order){try{const L=await tryRoute(r);if(L.length){try{localStorage.setItem(KEY,JSON.stringify({at:Date.now(),items:L}));localStorage.setItem(RK,r[0])}catch(e){}console.log('[news]',r[0],L.length);return L}}catch(e){console.log('[news] fail',r[0],String(e&&e.message||e))}}
   return C&&C.items||[]})().finally(()=>{busy=null});
  return busy}
 /* "לפני 20 דקות" style age, short */
 function ago(at){if(!at)return'';const m=Math.max(0,Math.round((Date.now()-at)/6e4));return m<1?'עכשיו':m<60?`לפני ${m} דק׳`:m<120?'לפני שעה':m<24*60?`לפני ${Math.round(m/60)} שעות`:'מאתמול'}
 window.BuddyNews={get,ago,FEED};
})();
