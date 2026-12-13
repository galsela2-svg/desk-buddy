/* Watch face row in settings (Gal 2026-12-13): opens watch.html, which saves the buddy's eyes as a photo for the
   CMF / Nothing watch's Album dial. Same app scope, so it reads the same buddyCfg1 look. */
(function(){
'use strict';
const el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e};
function row(){
  const root=document.getElementById('meRoot'),gl=root&&root.querySelector('.glist');if(!gl||document.getElementById('watchRow'))return!!gl;
  const li=el('li'),bt=el('button');bt.type='button';bt.id='watchRow';const tx=el('span');tx.append(el('b','','פרצוף לשעון'),el('small','','העיניים של הבאדי על השעון שביד'));
  bt.append(el('span','gi','⌚'),tx,el('span','chev','‹'));li.append(bt);
  const first=document.getElementById('scrRow');const after=first&&first.closest('li');gl.insertBefore(li,after?after.nextSibling:gl.firstChild);
  bt.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();location.href='watch.html'},true);return true}
const go=()=>{if(!row()){let n=0;const t=setInterval(()=>{if(row()||++n>20)clearInterval(t)},500)}};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',go);else go();
})();
