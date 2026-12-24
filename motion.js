/* BuddyMotion: the shared motion core of the buddy. No drawing here, only time, springs, noise and state weights.
   Load it before jelly.js / noodle.js / anim.js. Who does what:
     motion.js        clock (clamped delta time), spring-damper, organic noise, StateDirector, audio level
     look.js          gaze spring and the two eyes' (asymmetric) lids
     jelly.js         soft envelope of the body/merged eyes, impulses, the eyes-melt-together spring
     noodle/figure.js follow-through: what the arms, hands and face do after the body has moved
     anim.js          Lottie overlays, played on the clock and audio level handed out here
   Pages that draw a figure without this file (index.html) still work: noodle/figure then skip the follow-through.
   Pure math with fixed sub-steps, so it ports to the ESP32 as is. */
(function(){
  const MAX_DT=.05,SUB=1/120,cl=(v,a,b)=>v<a?a:v>b?b:v,ease=q=>{q=cl(q,0,1);return q*q*(3-2*q)};
  /* ---------- time ---------- */
  // seconds since the last frame, never negative and never more than 50 ms: a hidden tab or a slow frame can't make a spring explode
  const clampDt=s=>s>0?Math.min(s,MAX_DT):0;
  function createClock(){return{now:0,t:0,dt:0,raw:0,tick(ms){this.raw=this.now?(ms-this.now)/1000:MAX_DT;this.dt=clampDt(this.raw);this.now=ms;this.t+=this.dt;return this.dt}}}
  // how much of the way to go this frame, same speed at 30, 60 or 120 fps. rate = per second
  const damp=(rate,dt)=>1-Math.exp(-rate*dt);
  /* ---------- springs ---------- */
  // one spring-damper step on o[x], o[v] towards target (k = stiffness, d = damping), in sub-steps of at most 1/120 s
  function springStep(o,x,v,target,k,d,dt){dt=clampDt(dt);const n=Math.max(1,Math.ceil(dt/SUB)),h=dt/n;for(let i=0;i<n;i++){o[v]+=((target-o[x])*k-o[v]*d)*h;o[x]+=o[v]*h}return o[x]}
  function spring(k,d,x){return{x:x||0,v:0,to:x||0,k,d,step(target,dt){this.to=target;return springStep(this,'x','v',target,this.k,this.d,dt)},kick(v){this.v+=v;return this},set(x){this.x=this.to=x;this.v=0;return this}}}
  // chain of points: each one springs to its own place plus part of how far the one before it still lags, so a move travels down the chain
  // st = array kept by the caller, pts = [[x,y],...] targets from root to tip, K = [{k,d},...], max = teleport distance (then it snaps)
  function chain(st,pts,K,dt,o){o=o||{};const pass=o.pass??.55,max=o.max||1e9;let lx=0,ly=0;
    pts.forEach((p,i)=>{let q=st[i];if(!q||Math.hypot(q.x-p[0],q.y-p[1])>max)q=st[i]={x:p[0],y:p[1],vx:0,vy:0};const s=K[Math.min(i,K.length-1)];
      springStep(q,'x','vx',p[0]+lx*pass,s.k,s.d,dt);springStep(q,'y','vy',p[1]+ly*pass,s.k,s.d,dt);lx=q.x-p[0];ly=q.y-p[1]});return st}
  /* ---------- organic noise, all in -1..1 ---------- */
  const hash=n=>{n=Math.imul(n^(n>>>15),0x2c1b3c6d);n=Math.imul(n^(n>>>12),0x297a2d39);return((n^(n>>>15))>>>0)/2147483647.5-1};
  const q5=f=>f*f*f*(f*(f*6-15)+10),h1=(i,s)=>hash(Math.imul(i,374761393)+Math.imul(s,668265263)|0),h2=(i,j,s)=>hash(Math.imul(i,374761393)+Math.imul(j,1274126177)+Math.imul(s,668265263)|0);
  function noise(x,seed){const i=Math.floor(x),f=q5(x-i),s=(seed||0)+1,a=h1(i,s);return a+(h1(i+1,s)-a)*f}
  function noise2(x,y,seed){const i=Math.floor(x),j=Math.floor(y),u=q5(x-i),v=q5(y-j),s=(seed||0)+1,a=h2(i,j,s),b=h2(i+1,j,s),c=h2(i,j+1,s),d=h2(i+1,j+1,s);return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v}
  function fbm(x,seed,oct){let s=0,a=1,n=0;for(let o=0;o<(oct||3);o++){s+=a*noise(x,(seed||0)+o*17);n+=a;a*=.5;x=x*2.03+11.7}return s/n}
  function fbm2(x,y,seed,oct){let s=0,a=1,n=0;for(let o=0;o<(oct||2);o++){s+=a*noise2(x,y,(seed||0)+o*17);n+=a;a*=.5;x=x*2.03+11.7;y=y*2.03+5.3}return s/n}
  /* ---------- state director ---------- */
  // Holds one weight per state, always summing to 1. to(name) starts a cross-fade from whatever mix is showing right now, so an
  // interrupted transition never jumps. secs: how long each state takes to come in ({surprised:.07, ...}, def = everything else).
  function createDirector(first,secs,def){
    return{w:{[first]:1},cur:first,prev:null,from:{},q:1,dur:0,onChange:null,
      to(name,dur){if(name===this.cur)return this;this.from={...this.w};this.prev=this.cur;this.cur=name;this.q=0;this.dur=dur??(secs&&secs[name])??def??.2;if(this.onChange)this.onChange(name,this.prev);return this},
      step(dt){if(this.q>=1)return this;this.q=this.dur>0?Math.min(1,this.q+clampDt(dt)/this.dur):1;const e=ease(this.q),w={};
        for(const n in this.from){const v=this.from[n]*(1-e);if(v>1e-4)w[n]=v}w[this.cur]=(w[this.cur]||0)+e;let s=0;for(const n in w)s+=w[n];for(const n in w)w[n]/=s;this.w=w;return this},
      weight(name){return this.w[name]||0},
      // weighted mix of a table {state:number} or, with key, {state:{key:number}}
      mix(table,key,dflt){let s=0;for(const n in this.w){const v=table[n],x=key==null?v:v&&v[key];s+=this.w[n]*(x??dflt??0)}return s},
      mixAll(table,keys,dflt){const o={};for(const k of keys)o[k]=this.mix(table,k,dflt&&dflt[k]);return o}}}
  /* ---------- audio level, 0..1 ---------- */
  // feed() = a real measurement (mic, his own voice). When he talks and nothing can be measured (Google / phone voices are closed to us)
  // a speech-like envelope is made from noise. force = the debug panel: a number, 'speech', or null.
  function createAudio(){return{level:0,raw:0,src:'off',fed:0,fedAt:-1e9,fedSrc:'',voiceAt:-1e9,talkAt:0,talking:false,force:null,
    feed(v,src,now){this.fed=cl(+v||0,0,1);this.fedAt=now;this.fedSrc=src||'real';if(src==='voice')this.voiceAt=now},
    speech(t){const word=ease((fbm(t*1.3,41,2)+.55)*2.2);return word*cl(.5+.75*fbm(t*7.5,42,2),0,1)},
    // once his real voice was heard in this turn, silence after it is real silence: no made-up speech
    step(dt,now,t,talk){let r=0,s='off';if(talk>.02){if(!this.talking){this.talking=true;this.talkAt=now}}else this.talking=false;
      if(this.force!=null){r=this.force==='speech'?this.speech(t):+this.force;s='debug'}else if(now-this.fedAt<260){r=this.fed;s=this.fedSrc}else if(talk>.02&&this.voiceAt<this.talkAt){r=this.speech(t)*talk;s='synth'}
      this.raw=r;this.src=s;this.level+=(r-this.level)*damp(r>this.level?28:10,dt);if(this.level<.002&&!r)this.level=0;return this.level}}}
  /* ---------- the stage: one clock, two directors and one audio level for everything on the screen ---------- */
  // pose = which face, act = what he is doing. Every act has its own temperament:
  //   drift = how much the gaze wanders, breath = depth, rate = breathing speed, aud = how strongly sound moves him, float = how much he hovers and sways
  // Gal 2026-12-22 saw no difference at 2 px of idle movement, and found fast, bouncy movement restless ("crazy eyes"). So: noticeable but
  // slow. Make him livelier with size, never with speed.
  const ACTS={idle:{drift:1.3,breath:.04,rate:1.15,aud:.25,float:.9},busy:{drift:.6,breath:.03,rate:1.2,aud:.25,float:.5},sleep:{drift:.2,breath:.075,rate:.8,aud:.05,float:.7},focus:{drift:.5,breath:.025,rate:1,aud:.15,float:.4},
    listen:{drift:.5,breath:.035,rate:1.1,aud:.4,float:.6},think:{drift:1.5,breath:.035,rate:1.1,aud:.15,float:.8},talk:{drift:.8,breath:.03,rate:1.2,aud:.6,float:.6}};
  function createStage(){
    const S={clock:createClock(),audio:createAudio(),ACTS,
      pose:createDirector('neutral',{surprised:.14,awe:.18,scared:.14,squeeze:.1,press:.1,excited:.26,glee:.26,angry:.26,furious:.22,sleepy:.6,sad:.45,worried:.35,asleep:.45},.28),
      act:createDirector('idle',{sleep:1.1,focus:.6,talk:.14,listen:.22,busy:.2},.35),
      breathP:0,breath:0,drift:[0,0],lift:0,sway:0,
      tick(ms){return this.clock.tick(ms)},
      // after the caller has picked pose/act for this frame
      step(){const c=this.clock,dt=c.dt,t=c.t;this.pose.step(dt);this.act.step(dt);this.audio.step(dt,c.now,t,this.act.weight('talk'));
        this.breathP+=dt/1.4*this.act.mix(ACTS,'rate',1)*(1+.18*noise(t*.21,7));this.breath=Math.sin(this.breathP)*this.act.mix(ACTS,'breath',.015)*(1+.35*noise(t*.13,8));
        const a=this.act.mix(ACTS,'drift',1);this.drift[0]=a*.055*fbm(t*.26,1);this.drift[1]=a*.045*fbm(t*.22,2);
        // hover: rises with every breath and wanders on slow noise (px); sway: the head tips from side to side; a loud sound lifts him
        const f=this.act.mix(ACTS,'float',1);this.lift=f*(-5*Math.sin(this.breathP-.5)+7*fbm(t*.2,3))-16*this.pump();this.sway=f*.085*fbm(t*.17,4)},
      // how strongly sound moves him right now
      pump(){return this.audio.level*this.act.mix(ACTS,'aud',.35)},
      // what a follower (Lottie) needs to stay on the same timeline: loops run a little faster and bigger with the sound, slower when he sleeps
      sync(){const l=this.pump();return{now:this.clock.now,dt:this.clock.dt,level:l,rate:(1-.4*this.act.weight('sleep'))*(1+.5*l)}}};
    return S}
  window.BuddyMotion={MAX_DT,clampDt,createClock,damp,springStep,spring,chain,noise,noise2,fbm,fbm2,createDirector,createAudio,createStage,ACTS,ease,cl};
})();
