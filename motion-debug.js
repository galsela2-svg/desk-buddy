/* BuddyMotionDebug: hidden panel for tuning the motion engine (motion.js). The simulator loads it only on ?debug=motion or Alt+Shift+M.
   Shows live springs, state weights and the audio level, and can fake a level, a feeling or speech. It only reads the buddy's state;
   the controls go through the same doors as real events. src() returns the live objects (see the end of simulator/index.html). */
(function(){
  const CSS=`#mdbg{position:fixed;z-index:99;top:8px;left:8px;width:min(320px,calc(100vw - 16px));max-height:calc(100% - 16px);overflow:auto;box-sizing:border-box;padding:10px 12px 12px;border-radius:14px;
    background:rgba(14,13,18,.88);border:1px solid rgba(255,255,255,.16);color:#f4f1f8;font:12px/1.4 ui-monospace,Menlo,Consolas,monospace;direction:ltr;text-align:left;-webkit-user-select:none;user-select:none}
  #mdbg[hidden]{display:none}#mdbg header{display:flex;align-items:center;gap:8px;font-size:13px}#mdbg header b{flex:1}#mdbg.min .body{display:none}
  #mdbg h4{margin:10px 0 4px;font:600 12px system-ui;color:#9ff3e1}#mdbg canvas{display:block;width:100%;height:64px;margin-top:6px;border-radius:8px;background:rgba(255,255,255,.05)}
  #mdbg .r{display:grid;grid-template-columns:78px 1fr 88px;gap:6px;align-items:center;height:17px}#mdbg .r span:last-child{text-align:right;font-variant-numeric:tabular-nums;color:#c9c1d4}
  #mdbg .b{position:relative;height:7px;border-radius:4px;background:rgba(255,255,255,.1);overflow:hidden}#mdbg .b i{position:absolute;top:0;bottom:0;border-radius:4px;background:#9ff3e1}#mdbg .b u{position:absolute;top:0;bottom:0;width:2px;background:#ffc46b}
  #mdbg .c{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px;align-items:center}#mdbg button,#mdbg select{font:12px system-ui;min-height:30px;padding:4px 9px;border-radius:9px;border:1px solid rgba(255,255,255,.2);background:#241f2e;color:#f4f1f8}
  #mdbg button.on{background:#9ff3e1;color:#07070b}#mdbg input{flex:1;min-width:90px;accent-color:#9ff3e1}`;
  const f=(v,n=2)=>(v<0?'':' ')+v.toFixed(n),pct=v=>(Math.max(0,Math.min(1,v))*100).toFixed(1)+'%';
  function open(src){
    const s0=src(),st=document.createElement('style');st.textContent=CSS;document.head.appendChild(st);
    const el=document.createElement('div');el.id='mdbg';el.innerHTML=`<header><b>motion</b><span id="mdFps"></span><button data-a="min" aria-label="collapse">–</button><button data-a="close" aria-label="close">✕</button></header><div class="body">
      <h4>springs (orange = target)</h4><div id="mdS"></div><canvas id="mdG" width="592" height="128"></canvas>
      <h4>pose weights</h4><div id="mdP"></div><h4>activity weights</h4><div id="mdA"></div>
      <h4>audioLevel</h4><div id="mdL"></div><div class="c"><button data-a="real">real</button><button data-a="speech">fake speech</button><input type="range" min="0" max="1" step=".01" value="0" id="mdV" aria-label="audio level"></div>
      <h4>try</h4><div class="c"><select id="mdF" aria-label="pose">${s0.poses.map(p=>`<option>${p}</option>`).join('')}</select><button data-a="pose">show 2s</button><button data-a="hop">hop</button><button data-a="talk">talk 4s</button></div>
      <h4>lottie</h4><div id="mdO"></div></div>`;
    document.body.appendChild(el);const $=id=>el.querySelector('#'+id),gc=$('mdG').getContext('2d'),H=[];let raf=0,last=0,fps=60;
    for(const ev of['pointerdown','pointermove','pointerup','touchstart','touchmove','click'])el.addEventListener(ev,e=>e.stopPropagation());
    // value bar: a..b is the range, t = target mark
    const row=(n,v,txt,a,b,t)=>{const p=x=>Math.max(0,Math.min(1,(x-a)/(b-a))),z=p(0),q=p(v);return`<div class="r"><span>${n}</span><span class="b"><i style="left:${pct(Math.min(z,q))};width:${pct(Math.max(.004,Math.abs(q-z)))}"></i>${t==null?'':`<u style="left:${pct(p(t))}"></u>`}</span><span>${txt}</span></div>`};
    const sp=(n,v,vel,a,b,t)=>row(n,v,f(v)+' '+f(vel,1).padStart(6),a,b,t);
    const wt=w=>Object.entries(w).sort((x,y)=>y[1]-x[1]).slice(0,5).map(([n,v])=>row(n,v,f(v),0,1)).join('');
    function draw(t){raf=requestAnimationFrame(draw);if(el.hidden)return;const S=src(),A=S.stage.audio,G=S.gaze;fps+=((1/Math.max(.004,S.stage.clock.raw||.016))-fps)*.05;
      H.push([G.x,S.body.y/40,S.body.s*4,A.level]);if(H.length>296)H.shift();
      if(t-last<90)return;last=t;
      $('mdFps').textContent=fps.toFixed(0)+' fps · dt '+(S.stage.clock.dt*1000).toFixed(0)+'ms';
      $('mdS').innerHTML=sp('gaze.x',G.x,G.vx,-1.3,1.3,S.goal[0])+sp('gaze.y',G.y,G.vy,-1.3,1.3,S.goal[1])+sp('jelly.x',G.jx,G.jvx,-1.3,1.3)+sp('jelly.y',G.jy,G.jvy,-1.3,1.3)+sp('body.y',S.body.y,S.body.vy,-45,45,S.lift)+sp('stretch',S.body.s,S.body.vs,-.25,.25)
        +sp('lid L',G.lid[0].top,G.lid[0].vt,0,1,S.pose.top)+sp('lid R',G.lid[1].top,G.lid[1].vt,0,1,S.pose.top)+sp('eye h',S.pose.h,S.poseV.h,0,160)+sp('merge',S.merge.k,S.merge.v,-.2,1.05);
      $('mdP').innerHTML=wt(S.stage.pose.w);$('mdA').innerHTML=wt(S.stage.act.w);
      $('mdL').innerHTML=row(A.src,A.level,'raw '+f(A.raw),0,1,A.raw)+row('pump',S.stage.pump(),f(S.stage.pump()),0,1)+row('breath',S.stage.breath,f(S.stage.breath,3),-.05,.05);
      const y=S.stage.sync();$('mdO').innerHTML=row('rate',y.rate,f(y.rate),0,1.6)+S.lottie.map(h=>`<div>${h.name} · ${h.ph.toFixed(2)}s</div>`).join('');
      el.querySelector('[data-a=real]').classList.toggle('on',A.force==null);el.querySelector('[data-a=speech]').classList.toggle('on',A.force==='speech');
      gc.clearRect(0,0,592,128);['#9ff3e1','#ffc46b','#ff9ecf','#79c8ff'].forEach((c,k)=>{gc.strokeStyle=c;gc.lineWidth=2.5;gc.beginPath();H.forEach((h,i)=>gc.lineTo(i*2,k===3?126-h[3]*120:64-h[k]*52));gc.stroke()});
      gc.font='18px system-ui';[['gaze.x','#9ff3e1'],['body.y','#ffc46b'],['stretch','#ff9ecf'],['audio','#79c8ff']].forEach(([n,c],i)=>{gc.fillStyle=c;gc.fillText(n,8+i*84,18)})}
    el.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(!b)return;const S=src(),A=S.stage.audio;
      ({min:()=>el.classList.toggle('min'),close:()=>api.toggle(),real:()=>{A.force=null},speech:()=>{A.force='speech'},pose:()=>S.force($('mdF').value,2000),hop:()=>S.hop(30),talk:()=>S.talk(4000)})[b.dataset.a]()});
    $('mdV').addEventListener('input',e=>{src().stage.audio.force=+e.target.value});
    // closing always hands the sound back to the real source
    const api={toggle(){el.hidden=!el.hidden;if(el.hidden){src().stage.audio.force=null;cancelAnimationFrame(raf)}else raf=requestAnimationFrame(draw)}};
    raf=requestAnimationFrame(draw);return api}
  window.BuddyMotionDebug={open};
})();
