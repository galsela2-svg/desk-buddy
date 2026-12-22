/* BuddyJelly: tiny soft-body for the buddy's liquid blob (eyes merged, and the full-body jelly figure). Owned by the simulator thread.
   Body = closed ring of N point masses. Each point is pulled to its goal (centre + rest shape, "shape matching") with a spring whose
   stiffness depends on where the point faces relative to the motion: leading side firm, trailing side soft, so the body stretches
   into a tail while moving and overshoots/wobbles when it stops. Neighbour smoothing keeps the edge smooth, area pressure keeps it
   plump. Drawn as one smooth closed Catmull-Rom curve. Trail = chain of droplets (each a spring to the one before) that neck off
   the body with metaball bridges, can snap off when stretched too far, and are reabsorbed when the body rests.
   Pure math + canvas paths: fixed-step springs port directly to the ESP32 (LVGL vector paths). */
(function(){
  const TAU=Math.PI*2;
  function create(n){return{n:n||28,p:[],init:false,gx:0,gy:0,gvx:0,gvy:0,tr:[],last:0}}
  // g = {x,y, rot, shape:(th)=>[lx,ly], reset(px)}   P = {k,d,soft,smooth,press,spRef}
  function step(B,dt,g,P){
    P=Object.assign({k:80,d:6,soft:.7,smooth:.22,press:.9,spRef:600},P||{});dt=Math.min(Math.max(dt,.001),.04);
    const n=B.n,c=Math.cos(g.rot||0),s=Math.sin(g.rot||0),G=new Array(n);
    for(let i=0;i<n;i++){const q=g.shape(i/n*TAU),lx=q[0],ly=q[1];G[i]=[g.x+lx*c-ly*s,g.y+lx*s+ly*c]}
    if(!B.init||Math.hypot(B.gx-g.x,B.gy-g.y)>(g.reset||1e9)){B.p=G.map(q=>({x:q[0],y:q[1],vx:0,vy:0}));B.init=true;B.gx=g.x;B.gy=g.y;B.gvx=B.gvy=0;B.tr=[]}
    const ivx=(g.x-B.gx)/dt,ivy=(g.y-B.gy)/dt;B.gvx+=(ivx-B.gvx)*Math.min(1,dt*14);B.gvy+=(ivy-B.gvy)*Math.min(1,dt*14);B.gx=g.x;B.gy=g.y;
    const sp=Math.hypot(B.gvx,B.gvy),ux=sp>1?B.gvx/sp:0,uy=sp>1?B.gvy/sp:0,m=Math.min(1,sp/P.spRef);B.sp=sp;B.ux=ux;B.uy=uy;
    // rest area
    let A0=0;for(let i=0;i<n;i++){const a=G[i],b=G[(i+1)%n];A0+=a[0]*b[1]-b[0]*a[1]}A0=Math.abs(A0/2)||1;
    const SUB=2,h=dt/SUB;
    for(let it=0;it<SUB;it++){
      let A=0,cx=0,cy=0;for(let i=0;i<n;i++){const a=B.p[i],b=B.p[(i+1)%n];A+=a.x*b.y-b.x*a.y;cx+=a.x;cy+=a.y}A=Math.abs(A/2)||1;cx/=n;cy/=n;
      const pr=P.press*(A0-A)/A0;
      for(let i=0;i<n;i++){const q=B.p[i],gx=G[i][0],gy=G[i][1],ox=gx-g.x,oy=gy-g.y,ol=Math.hypot(ox,oy)||1,lead=(ox*ux+oy*uy)/ol;
        const k=P.k*Math.max(P.kmin??.3,1+P.soft*lead*m);
        const a=B.p[(i+n-1)%n],b=B.p[(i+1)%n];let nx=b.y-a.y,ny=-(b.x-a.x);const nl=Math.hypot(nx,ny)||1;nx/=nl;ny/=nl;if(nx*(q.x-cx)+ny*(q.y-cy)<0){nx=-nx;ny=-ny}
        const f=pr*P.k*ol*.9;
        q.vx+=((gx-q.x)*k-q.vx*P.d+nx*f)*h;q.vy+=((gy-q.y)*k-q.vy*P.d+ny*f)*h}
      for(let i=0;i<n;i++){const q=B.p[i];q.x+=q.vx*h;q.y+=q.vy*h;if(P.maxOff){const dx=q.x-G[i][0],dy=q.y-G[i][1],dl=Math.hypot(dx,dy);if(dl>P.maxOff){const f=P.maxOff/dl;q.x=G[i][0]+dx*f;q.y=G[i][1]+dy*f;q.vx*=.7;q.vy*=.7}}}
      if(P.smooth){const o=B.p.map(q=>[q.x,q.y]);for(let i=0;i<n;i++){const a=o[(i+n-1)%n],b=o[(i+1)%n],q=B.p[i];q.x+=((a[0]+b[0])/2-q.x)*P.smooth;q.y+=((a[1]+b[1])/2-q.y)*P.smooth}}
    }
    return B}
  function centroid(B){let x=0,y=0;for(const q of B.p){x+=q.x;y+=q.y}return[x/B.n,y/B.n]}
  function path(ctx,B,begin){const p=B.p,n=p.length;if(begin!==false)ctx.beginPath();ctx.moveTo(p[0].x,p[0].y);
    for(let i=0;i<n;i++){const p0=p[(i+n-1)%n],p1=p[i],p2=p[(i+1)%n],p3=p[(i+2)%n];
      ctx.bezierCurveTo(p1.x+(p2.x-p0.x)/6,p1.y+(p2.y-p0.y)/6,p2.x-(p3.x-p1.x)/6,p2.y-(p3.y-p1.y)/6,p2.x,p2.y)}ctx.closePath()}
  // point of the body facing direction (dx,dy) from its centroid
  function edge(B,dx,dy){const c=centroid(B);let best=0,bv=-1e9;for(let i=0;i<B.n;i++){const q=B.p[i],v=(q.x-c[0])*dx+(q.y-c[1])*dy;if(v>bv){bv=v;best=i}}return{i:best,x:B.p[best].x,y:B.p[best].y,c}}
  // metaball neck between circle (x1,y1,r1) and (x2,y2,r2): adds a closed path (caller fills both circles too)
  function meta(ctx,x1,y1,r1,x2,y2,r2,v,hs){v=v??.5;hs=hs??2.4;const dx=x2-x1,dy=y2-y1,d=Math.hypot(dx,dy);if(d<=Math.abs(r1-r2)+.5||d<1)return false;
    let u1=0,u2=0;if(d<r1+r2){u1=Math.acos(Math.max(-1,Math.min(1,(r1*r1+d*d-r2*r2)/(2*r1*d))));u2=Math.acos(Math.max(-1,Math.min(1,(r2*r2+d*d-r1*r1)/(2*r2*d))))}
    const a=Math.atan2(dy,dx),ms=Math.acos(Math.max(-1,Math.min(1,(r1-r2)/d))),PI=Math.PI;
    const a1=a+u1+(ms-u1)*v,a2=a-u1-(ms-u1)*v,a3=a+PI-u2-(PI-u2-ms)*v,a4=a-PI+u2+(PI-u2-ms)*v;
    const P=(x,y,r,t)=>[x+r*Math.cos(t),y+r*Math.sin(t)],p1=P(x1,y1,r1,a1),p2=P(x1,y1,r1,a2),p3=P(x2,y2,r2,a3),p4=P(x2,y2,r2,a4);
    const tot=r1+r2,d2=Math.min(v*hs,Math.hypot(p1[0]-p3[0],p1[1]-p3[1])/tot)*Math.min(1,d*2/tot),h1=r1*d2,h2=r2*d2;
    const H1=P(p1[0],p1[1],h1,a1-PI/2),H2=P(p2[0],p2[1],h1,a2+PI/2),H3=P(p3[0],p3[1],h2,a3+PI/2),H4=P(p4[0],p4[1],h2,a4-PI/2);
    ctx.moveTo(p1[0],p1[1]);ctx.bezierCurveTo(H1[0],H1[1],H3[0],H3[1],p3[0],p3[1]);ctx.lineTo(p4[0],p4[1]);ctx.bezierCurveTo(H4[0],H4[1],H2[0],H2[1],p2[0],p2[1]);ctx.closePath();return true}
  // trail = lava-lamp bubbles (Gal): soft wobbly blobs of different sizes. Each follows the one before (spring), stays fused to it with a
  // fat metaball waist while close, pinches off when pulled apart, drifts a little on its own, and melts back in when it touches again.
  const SZ=[1,.66,.84,.5,.7,.42,.6],LAT=[.15,-.95,.8,-.45,.9,-.7,.4],sst=(a,b,v)=>{const q=Math.max(0,Math.min(1,(v-a)/(b-a)));return q*q*(3-2*q)};
  function trail(B,dt,P){P=Object.assign({count:4,r0:10,k:40,kd:.86,kA:6,inset:.6,fuse:2.6,zeta:.62},P||{});dt=Math.min(Math.max(dt,.001),.04);
    // rear direction: smoothly turns between "behind the motion" and "down" (no jumps), radius along it from the real outline
    const gx0=P.gx||0,gy0=P.gy??1,w=Math.min(1,Math.max(0,(B.sp-25)/160));let tx=-B.ux*w+gx0*(1-w),ty=-B.uy*w+gy0*(1-w);
    if(P.lowOnly&&tx*gx0+ty*gy0<.15){const k=(.15-(tx*gx0+ty*gy0));tx+=gx0*k;ty+=gy0*k}
    {const l=Math.hypot(tx,ty)||1;tx/=l;ty/=l}
    if(B.adx==null){B.adx=tx;B.ady=ty}const ar=Math.min(1,dt*7);B.adx+=(tx-B.adx)*ar;B.ady+=(ty-B.ady)*ar;{const l=Math.hypot(B.adx,B.ady)||1;B.adx/=l;B.ady/=l}
    const c=centroid(B);let Rm=0,Rn=0;for(const q of B.p){const v=(q.x-c[0])*B.adx+(q.y-c[1])*B.ady,w=Math.abs(-(q.x-c[0])*B.ady+(q.y-c[1])*B.adx);if(v>Rm)Rm=v;if(w>Rn)Rn=w}B.Rn=B.Rn==null?Rn:B.Rn+(Rn-B.Rn)*Math.min(1,dt*10);B.R=B.R==null?Rm:B.R+(Rm-B.R)*Math.min(1,dt*10);
    const ax=c[0]+B.adx*B.R*P.inset,ay=c[1]+B.ady*B.R*P.inset;
    if(B.tr.length!==P.count)B.tr=Array.from({length:P.count},(_,i)=>({x:ax,y:ay,vx:0,vy:0,ph:i*1.7+Math.random(),vis:0,far:0}));
    let px=ax,py=ay,pvx=B.gvx||0,pvy=B.gvy||0;const nx=-B.ady,ny=B.adx,tt=B.tt||0,lw=P.lat??1;
    B.tr.forEach((q,i)=>{const r=P.r0*SZ[i%SZ.length],k=P.k*Math.pow(P.kd,i),dmp=2*P.zeta*Math.sqrt(k);
      // amorphous (Gal): bubbles sit off the centre line, zig-zag sideways and breathe, so they cluster instead of one straight row.
      // the first ones leave from different spots across the wide back edge, not from one point
      const lo=(LAT[i%LAT.length]*(.75+.35*Math.sin(tt*1.1+q.ph)))*lw,ox=nx*lo*(i<2?B.R*.55:P.r0*1.15),oy=ny*lo*(i<2?B.R*.55:P.r0*1.15);
      const tx2=(i<2?ax:px)+ox,ty2=(i<2?ay:py)+oy,bx=ax+nx*lo*B.R*.5,by=ay+ny*lo*B.R*.5;
      // spring to the bubble ahead (relative velocity damping = fluid drag), plus a weak pull back to the blob
      q.vx+=((tx2-q.x)*k+(pvx-q.vx)*dmp+(bx-q.x)*P.kA)*dt;q.vy+=((ty2-q.y)*k+(pvy-q.vy)*dmp+(by-q.y)*P.kA)*dt;q.x+=q.vx*dt;q.y+=q.vy*dt;q.r=r;
      // short leash (Gal: separate bubbles must not wander far from the blob): past a short distance from the blob the bubble is softly pulled back
      {const lx=q.x-ax,ly=q.y-ay,ld=Math.hypot(lx,ly),Lm=(B.R||P.r0*3)*(P.leash??(.75+.38*i));if(ld>Lm){const ux=lx/ld,uy=ly/ld,ex=ld-Lm,pull=Math.min(1,dt*14);q.x-=ux*ex*pull;q.y-=uy*ex*pull;const vo=q.vx*ux+q.vy*uy;if(vo>0){q.vx-=ux*vo*.6;q.vy-=uy*vo*.6}}}
      q.vis+=((Math.min(1,Math.max(0,(B.sp-(P.sp0??25))/(P.spVis||220)))-q.vis)*Math.min(1,dt*(q.vis<.05?6:2.2)));
      const d=Math.hypot(q.x-px,q.y-py),rp=i?P.r0*SZ[(i-1)%SZ.length]:Math.max(r*1.3,B.R*.45),far=d>(r+rp)*1.1?1:0;
      // reabsorbed into the blob: a soft wobble pushes the nearby outline outwards
      if(i===0&&q.far&&!far&&q.vis>.2){for(const p of B.p){const v=(p.x-c[0])*B.adx+(p.y-c[1])*B.ady;if(v>B.R*.6){p.vx+=B.adx*B.R*2.2*q.vis;p.vy+=B.ady*B.R*2.2*q.vis}}}
      q.far=far;q.px=px;q.py=py;q.pr=rp;px=q.x;py=q.y;pvx=q.vx;pvy=q.vy});
    // path history for the goo ribbon: kept short (Gal: close to the blob), collapses into the blob when it stops
    if(P.smear!==0){const H=B.hist||(B.hist=[]);H.unshift({x:c[0],y:c[1]});const Lm=B.R*(P.smear||2.3);let acc=0,k=1;
      for(;k<H.length;k++){acc+=Math.hypot(H[k].x-H[k-1].x,H[k].y-H[k-1].y);if(acc>Lm)break}H.length=Math.min(H.length,k+1,26);
      // the tail end eases toward the blob so it never hangs far behind
      for(let j=1;j<H.length;j++){H[j].x+=(c[0]-H[j].x)*Math.min(1,dt*2.2);H[j].y+=(c[1]-H[j].y)*Math.min(1,dt*2.2);if(P.lowOnly){H[j].x+=gx0*B.R*dt*2.4;H[j].y+=gy0*B.R*dt*2.4}}}else B.hist=null;
    B.anchor={x:ax,y:ay,R:B.R};B.minR=P.min||0;B.tt=(B.tt||0)+dt;B.fuse=P.fuse;return B.tr}
  // wobbly blob outline for one bubble (stretched a bit along its velocity)
  function bubble(ctx,x,y,r,vx,vy,ph,t){const sv=Math.min(.45,Math.hypot(vx,vy)/900),an=Math.atan2(vy,vx),ca=Math.cos(an),sa=Math.sin(an),N=14,P=[];
    for(let i=0;i<N;i++){const th=i/N*TAU,rr=r*(1+.13*Math.sin(3*th+t*2.3+ph)+.08*Math.sin(2*th-t*1.7+ph*2)),lx=Math.cos(th)*rr*(1+sv),ly=Math.sin(th)*rr/(1+sv*.6);P.push([x+lx*ca-ly*sa,y+lx*sa+ly*ca])}
    ctx.moveTo((P[0][0]+P[1][0])/2,(P[0][1]+P[1][1])/2);for(let i=1;i<=N;i++){const a=P[i%N],b=P[(i+1)%N];ctx.quadraticCurveTo(a[0],a[1],(a[0]+b[0])/2,(a[1]+b[1])/2)}ctx.closePath()}
  // necks thin out continuously as two bubbles drift apart (no on/off), bubbles grow out of the blob as they leave it
  function trailPath(ctx,B,fn,grow){const tr=B.tr||[],g=grow??1,t=B.tt||0,F=B.fuse||2.6;
    const on=tr.map(q=>{const em=sst(0,q.r*1.8+1,Math.hypot(q.x-q.px,q.y-q.py)),r=q.r*g*(.25+.75*em)*q.vis;return B.minR?r*sst(B.minR*.7,B.minR*1.2,r):r});
    const neck=(x1,y1,r1,x2,y2,r2)=>{const d=Math.hypot(x2-x1,y2-y1),f=1-sst((r1+r2)*.85,(r1+r2)*F,d);if(f<.03)return;ctx.beginPath();if(meta(ctx,x1,y1,r1,x2,y2,r2,.25+.55*f,2.2+f))fn(ctx,1)};
    // smeared mass (Gal: not from a single point, more amorphous): a wide goo ribbon that follows the path the blob just took,
    // starting as wide as the blob's back and tapering with wobbly uneven edges; the bubbles bud off around it
    const H0=B.hist;if(H0&&H0.length>2&&B.anchor){const R=Math.min(B.anchor.R,B.Rn||B.anchor.R), // ribbon never wider than the blob is thick (a stretched blob made fins)
      v=Math.min(1,(tr[0]?tr[0].vis:0)*1.25)*g;
      // resample the path evenly and smooth it twice, so the edges stay soft (no jagged teeth)
      let cum=[0];for(let k=1;k<H0.length;k++)cum.push(cum[k-1]+Math.hypot(H0[k].x-H0[k-1].x,H0[k].y-H0[k-1].y));const TL=cum[cum.length-1];
      let H=[];if(TL>R*.15){for(let m=0,j=0;m<10;m++){const L=TL*m/9;while(j<H0.length-2&&cum[j+1]<L)j++;const u=Math.min(1,(L-cum[j])/((cum[j+1]-cum[j])||1));H.push({x:H0[j].x+(H0[j+1].x-H0[j].x)*u,y:H0[j].y+(H0[j+1].y-H0[j].y)*u})}
        for(let it=0;it<2;it++)H=H.map((p,k)=>k===0||k===H.length-1?p:{x:(H[k-1].x+p.x*2+H[k+1].x)/4,y:(H[k-1].y+p.y*2+H[k+1].y)/4})}
      // width = how thick the blob is across the ribbon's own direction (not the lagging rear direction), and a short path makes a thin ribbon
      let Wk=R;if(H.length>2){const dx0=H[H.length-1].x-H[0].x,dy0=H[H.length-1].y-H[0].y,l0=Math.hypot(dx0,dy0)||1,nx0=-dy0/l0,ny0=dx0/l0,c0=centroid(B);let th=0;for(const q of B.p){const w=Math.abs((q.x-c0[0])*nx0+(q.y-c0[1])*ny0);if(w>th)th=w}Wk=Math.min(R,th)*Math.min(1,TL/(R*1.3))}
      const N=H.length;if(N>2&&Wk>2)
      if(v>.04){const Lp=[],Rp=[];for(let k=0;k<N;k++){const p=H[k],q=H[Math.min(N-1,k+2)],o=H[Math.max(0,k-2)],tx=q.x-o.x,ty=q.y-o.y,l=Math.hypot(tx,ty)||1,nx=-ty/l,ny=tx/l,f=k/(N-1),
          w=Wk*.82*v*(.38+.62*Math.pow(1-f,1.3))*(1+.12*Math.sin(t*3.1+f*4)),sk=.16*Wk*v*Math.sin(t*2.2+f*3)*f;
          Lp.push([p.x+nx*(w+sk),p.y+ny*(w+sk)]);Rp.push([p.x-nx*(w*(.82+.22*Math.sin(t*2.6+f*3.5))-sk),p.y-ny*(w*(.82+.22*Math.sin(t*2.6+f*3.5))-sk)])}
        const e=H[N-1],e0=H[N-2],el=Math.hypot(e.x-e0.x,e.y-e0.y)||1,we=Wk*.82*v*.38,tip=[e.x+(e.x-e0.x)/el*we*1.1,e.y+(e.y-e0.y)/el*we*1.1],pts=Lp.concat([tip],Rp.reverse()),M=pts.length; // round end, never a spike (Gal)
        ctx.beginPath();ctx.moveTo(pts[0][0],pts[0][1]);
        for(let i=1;i<M-1;i++){const a=pts[i],b=pts[i+1];ctx.quadraticCurveTo(a[0],a[1],(a[0]+b[0])/2,(a[1]+b[1])/2)}ctx.lineTo(pts[M-1][0],pts[M-1][1]);ctx.closePath();fn(ctx,2)}}
    tr.forEach((q,i)=>{const r=on[i];if(r<1)return;const rp=i?on[i-1]:q.pr*g;if(rp>=1)neck(q.px,q.py,i?rp:Math.max(r*1.1,rp*Math.min(1,q.vis*1.2)),q.x,q.y,r);
      for(let j=i+2;j<tr.length;j++){const o=tr[j],r2=on[j];if(r2>=1)neck(q.x,q.y,r,o.x,o.y,r2)}});
    tr.forEach((q,i)=>{const r=on[i];if(r<1)return;ctx.beginPath();bubble(ctx,q.x,q.y,r,q.vx,q.vy,q.ph,t);fn(ctx,0)})}
  // ---- impulses and the envelope around the eyes (live buddy only, needs motion.js) ----
  // push the soft body: (dx,dy) = velocity in px/s, felt most at the side it comes from (x,y; default: the whole body)
  function impulse(B,dx,dy,x,y,rad){if(!B||!B.init)return;const r=rad||80;for(const q of B.p){const f=x==null?1:Math.exp(-((q.x-x)**2+(q.y-y)**2)/(2*r*r));q.vx+=dx*f;q.vy+=dy*f}}
  // slow uneven swelling of an outline at angle th: noise sampled around a circle, so it closes without a seam
  const swell=(th,t,seed)=>window.BuddyMotion?window.BuddyMotion.fbm2(Math.cos(th)*1.25+t*.5,Math.sin(th)*1.25-t*.37,seed||0,2):.6*Math.sin(3*th+t*3)+.4*Math.sin(5*th-t*4);
  // body spring of the two eyes: y follows the hops (never teleports), s = stretch(+)/squash(-) that comes from the speed and rings out
  function createEnv(){return{y:0,vy:0,s:0,vs:0}}
  function stepEnv(V,lift,dt){const S=window.BuddyMotion.springStep;S(V,'y','vy',lift,1900,58,dt);S(V,'s','vs',Math.max(-.12,Math.min(.16,-V.vy/3600)),260,11,dt);V.s=Math.max(-.22,Math.min(.24,V.s));return V}
  const kickEnv=(V,v)=>{V.vs+=v};
  // two eyes melting into one: k = 0 apart .. 1 one blob, dir = the leading side, vx,vy = smoothed speed of the pair
  function createMerge(){return{k:0,v:0,dir:0,vx:0,vy:0,plx:0,ply:0}}
  // x,y = place of the pair, o = {ok: may merge at all, forced: merge now, small: shrunk while moving}
  function stepMerge(G,x,y,dt,o){const M=window.BuddyMotion,h=dt||.016,a=M.damp(12,h);G.vx+=((x-G.plx)/h-G.vx)*a;G.vy+=((y-G.ply)/h-G.vy)*a;G.plx=x;G.ply=y;
    const sp=Math.hypot(G.vx,G.vy),tg=!o.ok?0:o.forced?1:o.small&&sp>160?Math.min(1,(sp-160)/260):0;
    if(o.forced)G.dir=Math.abs(G.vx)>40?Math.sign(G.vx):0;else if(sp>160)G.dir=Math.abs(G.vx)>Math.abs(G.vy)*.6?Math.sign(G.vx):0;
    M.springStep(G,'k','v',tg,140,8,h);G.k=Math.max(-.22,Math.min(1.05,G.k));return G}
  window.BuddyJelly={create,step,path,edge,centroid,meta,trail,trailPath,bubble,impulse,swell,createEnv,stepEnv,kickEnv,createMerge,stepMerge};
})();
