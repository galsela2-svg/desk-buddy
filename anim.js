/* BuddyAnim: plays ready-made Lottie animations (window.BuddyAnimData) onto the buddy canvas.
   Needs lottie_light_canvas.min.js (lottie-web, MIT) and anim-data.js (Noto Emoji Animation, Google, CC BY 4.0).
   Owned by the simulator thread. On the ESP32-S3 the same JSON files play with LVGL 9 lv_lottie (ThorVG),
   or are pre-rendered to small sprite frames if that is too slow.
   API:
     BuddyAnim.names                       list of animation names
     BuddyAnim.play(name,{x,y,size,loops,tint,dur,fade,rise,id})  start an overlay, returns handle
     BuddyAnim.stop(idOrHandle)            stop one (or all if no arg)
     BuddyAnim.draw(ctx,nowMs,tintCol,sync)  draw all live overlays (call every frame, after the eyes).
       sync = BuddyMotion stage.sync() {now,dt,level,rate}: overlays then run on the buddy's own clock, and looping ones pulse with the
       audio level and keep his pace. Without it they run on the page clock, as before.
     BuddyAnim.frame(ctx,name,x,y,size,t,tintCol)  draw one frame at time t seconds (for previews) */
(function(){
  const D=window.BuddyAnimData||{},L=window.lottie;
  const SZ=256,cache={};
  // which ones get recoloured to the buddy colour by default (the rest keep their real colours: poop stays brown, food stays tasty)
  const TINT={heart:1,love:1,sparkle:1,star:1,music:1,dizzy:1,boom:1,zap:1,idea:1,hundred:1};
  function get(name){
    if(cache[name])return cache[name];
    if(!L||!D[name])return null;
    const c=document.createElement('canvas');c.width=c.height=SZ;const cx=c.getContext('2d');
    const t=document.createElement('canvas');t.width=t.height=SZ;const tx=t.getContext('2d');
    const a=L.loadAnimation({renderer:'canvas',loop:false,autoplay:false,animationData:JSON.parse(JSON.stringify(D[name])),
      rendererSettings:{context:cx,clearCanvas:true,preserveAspectRatio:'xMidYMid meet'}});
    const d=D[name],e={a,c,cx,t,tx,fr:d.fr||60,n:(d.op-d.ip)||60,ip:d.ip||0,w:d.w,last:-1,lastTint:null};
    a.resize&&a.resize();
    return cache[name]=e;
  }
  function render(e,f,tint){
    f=Math.floor(f);
    if(e.last!==f){e.cx.setTransform(1,0,0,1,0,0);e.cx.globalAlpha=1;e.cx.clearRect(0,0,SZ,SZ);e.a.goToAndStop(e.ip+f,true);e.cx.setTransform(1,0,0,1,0,0);e.last=f;e.lastTint=null}
    if(!tint)return e.c;
    if(e.lastTint!==tint){const tx=e.tx;tx.setTransform(1,0,0,1,0,0);tx.globalAlpha=1;tx.globalCompositeOperation='source-over';tx.clearRect(0,0,SZ,SZ);tx.drawImage(e.c,0,0);
      tx.globalCompositeOperation='source-in';tx.fillStyle=tint;tx.fillRect(0,0,SZ,SZ);
      tx.globalCompositeOperation='luminosity';tx.globalAlpha=.45;tx.drawImage(e.c,0,0);tx.globalAlpha=1;
      tx.globalCompositeOperation='color';tx.fillStyle=tint;tx.fillRect(0,0,SZ,SZ);
      tx.globalCompositeOperation='destination-in';tx.drawImage(e.c,0,0);tx.globalCompositeOperation='source-over';e.lastTint=tint}
    return e.t;
  }
  const live=[];
  function play(name,o={}){
    if(!D[name])return null;
    const h={name,x:o.x??233,y:o.y??233,size:o.size??140,loops:o.loops??1,tint:o.tint,dur:o.dur,fade:o.fade??300,rise:o.rise||0,
      id:o.id||null,t0:performance.now(),ph:0,speed:o.speed||1,alpha:o.alpha??1};
    if(h.id)stop(h.id);
    live.push(h);return h;
  }
  function stop(x){if(x==null){live.length=0;return}for(let i=live.length-1;i>=0;i--)if(live[i]===x||live[i].id===x)live.splice(i,1)}
  function frame(ctx,name,x,y,size,ts,tintCol,alpha=1){
    const e=get(name);if(!e)return false;
    const f=(ts*e.fr)%e.n,useT=tintCol&&(TINT[name]);
    const img=render(e,f,useT?tintCol:null);
    ctx.save();ctx.globalAlpha*=alpha;ctx.drawImage(img,x-size/2,y-size/2,size,size);ctx.restore();return true;
  }
  function draw(ctx,now,tintCol,sync){
    now=sync?sync.now:performance.now();
    for(let i=live.length-1;i>=0;i--){
      const h=live[i],e=get(h.name);if(!e){live.splice(i,1);continue}
      const el=Math.max(0,(now-h.t0)/1000*h.speed),len=e.n/e.fr,total=h.dur?h.dur/1000:len*h.loops;
      if(el>=total){live.splice(i,1);continue}
      const fin=Math.min(1,el*1000/180),fout=Math.min(1,(total-el)*1000/h.fade);
      const pop=fin<1?.6+.4*(1-Math.pow(1-fin,3))*1.08:1;
      const tc=h.tint===false?null:(typeof h.tint==='string'?h.tint:tintCol);
      // one-shots must reach their last frame exactly when they end, so only loops may change pace
      const loop=!!h.dur||h.loops>1,k=sync&&loop?sync.level:0;h.ph+=sync?sync.dt*h.speed*sync.rate:0;
      const f=((sync&&loop?h.ph:el)*e.fr)%e.n,img=render(e,f,tc&&(h.tint===true||typeof h.tint==='string'||TINT[h.name])?tc:null);
      const s=h.size*pop*(1+.16*k),y=h.y-h.rise*(el/total);
      ctx.save();ctx.globalAlpha*=h.alpha*Math.min(fin,fout);ctx.drawImage(img,h.x-s/2,y-s/2,s,s);ctx.restore();
    }
  }
  window.BuddyAnim={names:Object.keys(D),play,stop,draw,frame,live,TINT,ok:!!(L&&Object.keys(D).length)};
})();
