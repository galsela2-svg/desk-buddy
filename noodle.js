/* BuddyNoodle v2: the buddy's one and only full body. Very simple chibi figure: big round screen-head with the buddy's eyes
   (+ animal ears), small bean body, short noodle arms and legs, one clear outline. Motion comes from professional CC0 animation
   joint tracks (noodle-data.js); poses (sit, feet up, sleep, arms up, lean, squash, hold cup/phone/paper) are built from the same
   skeleton so every situation uses the same figure. Pure vector, cheap on the ESP32. Owned by the simulator thread.
   API: BuddyNoodle.draw(ctx,clip,tSec,x,y,h,col,o)   play a clip (x,y = ground point between the feet, h = full height px)
        BuddyNoodle.drawPose(ctx,x,y,h,col,o)          pose from options: {pose:'stand'|'sit'|'sleep'|'run', walk, arms:[l,r],
                                                       lean, squash, feetUp, hold:'cup'|'phone'|'paper', extra:'party', happy, mouth,
                                                       flip, kind, blink, look, alpha, t}
        BuddyNoodle.headFrac  head centre height / full height (to place things on the head) */
(function(){
  const D=window.BuddyNoodleData;if(!D){window.BuddyNoodle={ok:false};return}
  const I={};D.J.forEach((n,i)=>I[n]=i);
  const KL=.6,KT=.72,KA=.46,HEADK=1.0; // chibi: short legs, short torso, short arms, big head
  const UP=['Neck','Torso_1','Head','Head_end','UpperArmL','LowerArmL','Palm2L','Middle2L_end','UpperArmR','LowerArmR','Palm2R','Middle2R_end'];
  const ARM=s=>['UpperArm'+s,'LowerArm'+s,'Palm2'+s,'Middle2'+s+'_end'],LEG=s=>['UpperLeg'+s,'LowerLeg'+s,'LowerLeg'+s+'_end','Foot'+s+'_end'];
  const cp=f=>f.map(p=>[p[0],p[1],p[2]]);
  const rest=D.clips.Idle.f[0];
  const restLeg=((rest[I.LowerLegL_end][1]+rest[I.LowerLegR_end][1])/2)-rest[I.Hips][1];
  function chibi(f){f=cp(f);const hip=f[I.Hips];
    for(const s of['L','R']){const L=LEG(s),a=f[I[L[0]]];for(let i=1;i<4;i++){const p=f[I[L[i]]];p[0]=a[0]+(p[0]-a[0])*KL;p[1]=a[1]+(p[1]-a[1])*KL}}
    const nk=f[I.Neck],nn=[hip[0]+(nk[0]-hip[0])*KT,hip[1]+(nk[1]-hip[1])*KT],dx=nn[0]-nk[0],dy=nn[1]-nk[1];
    const ch=f[I.Torso_1];ch[0]=hip[0]+(ch[0]-hip[0])*KT;ch[1]=hip[1]+(ch[1]-hip[1])*KT;
    for(const n of['Neck','Head','Head_end',...ARM('L'),...ARM('R')]){f[I[n]][0]+=dx;f[I[n]][1]+=dy}
    for(const s of['L','R']){const A=ARM(s),a=f[I[A[0]]];for(let i=1;i<4;i++){const p=f[I[A[i]]];p[0]=a[0]+(p[0]-a[0])*KA;p[1]=a[1]+(p[1]-a[1])*KA}}
    const lift=restLeg*(1-KL);for(const p of f)p[1]+=lift;return f}
  // normalise so the chibi rest figure is 1 unit tall (feet 0 to head top)
  const cr=chibi(rest),hrR=Math.hypot(cr[I.Head_end][0]-cr[I.Head][0],cr[I.Head_end][1]-cr[I.Head][1])*.78*HEADK;
  const hcR=(cr[I.Head][1]+cr[I.Head_end][1])/2,NORM=1/(-(hcR)+hrR);
  const headFrac=(-hcR)*NORM;
  function lerpF(a,b,q){return a.map((p,i)=>[p[0]+(b[i][0]-p[0])*q,p[1]+(b[i][1]-p[1])*q,p[2]+(b[i][2]-p[2])*q])}
  function clipFrame(c,t,loop){const fl=t*c.fps;if(!loop&&fl>=c.n-1)return{f:c.f[c.n-1],done:fl>=c.n-1+c.fps*.4};const i=Math.floor(fl),q=fl-i;
    const a=c.f[((i%c.n)+c.n)%c.n],b=c.f[(((i+1)%c.n)+c.n)%c.n];return{f:lerpF(a,b,q),done:false}}
  function tube(ctx,pts,w,col,lw){const path=()=>{ctx.beginPath();ctx.moveTo(pts[0][0],pts[0][1]);if(pts.length===3)ctx.quadraticCurveTo(pts[1][0]*2-(pts[0][0]+pts[2][0])/2,pts[1][1]*2-(pts[0][1]+pts[2][1])/2,pts[2][0],pts[2][1]);else for(let i=1;i<pts.length;i++)ctx.lineTo(pts[i][0],pts[i][1])};
    ctx.lineCap='round';ctx.lineJoin='round';path();ctx.strokeStyle=col;ctx.lineWidth=w+lw*2;ctx.stroke();path();ctx.strokeStyle='#000';ctx.lineWidth=Math.max(0,w);ctx.stroke()}
  function blob(ctx,x,y,r,col,lw,ry){ctx.beginPath();ctx.ellipse(x,y,r,ry||r,0,0,7);ctx.fillStyle='#000';ctx.fill();ctx.lineWidth=lw;ctx.strokeStyle=col;ctx.stroke()}
  function ears(ctx,k,r,col,lw){if(!k)return;ctx.lineWidth=lw;ctx.strokeStyle=col;ctx.fillStyle='#000';ctx.lineJoin='round';
    for(const s of[-1,1]){ctx.beginPath();
      if(k==='cat'){ctx.moveTo(s*r*.3,-r*.9);ctx.lineTo(s*r*.74,-r*1.3);ctx.lineTo(s*r*.86,-r*.5)}
      else if(k==='dog'){ctx.moveTo(s*r*.55,-r*.8);ctx.quadraticCurveTo(s*r*1.4,-r*.6,s*r*1.1,r*.3);ctx.quadraticCurveTo(s*r*.85,r*.12,s*r*.92,-r*.35)}
      else if(k==='monkey'){ctx.arc(s*r*1.02,0,r*.3,0,7)}
      else if(k==='bear'){ctx.arc(s*r*.66,-r*.78,r*.27,0,7)}
      else if(/^robot/.test(k)){ctx.rect(s*r*1.0-r*.12,-r*.22,r*.24,r*.44)}
      else return;ctx.closePath();ctx.fill();ctx.stroke()}}
  function prop(ctx,k,x,y,s,col,lw,fx){ctx.save();ctx.translate(x,y);ctx.scale(fx,1);ctx.lineWidth=lw;ctx.strokeStyle=col;ctx.fillStyle='#000';ctx.lineJoin='round';
    if(k==='cup'){ctx.beginPath();ctx.rect(-s*.05,-s*.13,s*.11,s*.13);ctx.fill();ctx.stroke();ctx.beginPath();ctx.arc(s*.075,-s*.07,s*.03,-1.4,1.4);ctx.stroke();
      ctx.globalAlpha*=.6;for(const dx of[-.02,.03]){ctx.beginPath();ctx.moveTo(s*dx,-s*.16);ctx.quadraticCurveTo(s*(dx+.03),-s*.2,s*dx,-s*.24);ctx.stroke()}}
    else if(k==='phone'){ctx.beginPath();if(ctx.roundRect)ctx.roundRect(-s*.04,-s*.14,s*.08,s*.14,s*.015);else ctx.rect(-s*.04,-s*.14,s*.08,s*.14);ctx.fill();ctx.stroke()}
    else if(k==='paper'){ctx.beginPath();ctx.rect(-s*.2,-s*.26,s*.26,s*.22);ctx.fill();ctx.stroke();ctx.globalAlpha*=.6;for(let i=0;i<3;i++){ctx.beginPath();ctx.moveTo(-s*.17,-s*.2+i*s*.06);ctx.lineTo(s*.03,-s*.2+i*s*.06);ctx.stroke()}}
    ctx.restore()}
  // ---- jelly blob body (Gal 2026-12-08): the full body is one floating jelly blob with the eyes in its upper part and small fluid arms.
  // Same skeleton/acts/clips drive it: the blob spans hips -> head top, arms grow out of its sides (gooey union outline),
  // it hovers with a soft shadow, squashes/stretches with its own velocity, hands lag a little (follow-through) and a liquid
  // remnant trails behind on moves and is reabsorbed when it stops. State is kept per figure (o.key or colour).
  const BST=new Map();let lastHov=0;
  const nowS=()=>performance.now()/1000;
  function bstate(key,cx,cy){const t=nowS();let s=BST.get(key);if(!s||t-s.t>.35){s={t,cx,cy,vx:0,vy:0,sq:0,sqv:0,va:0,rm:null,hd:{}};BST.set(key,s)}const dt=Math.min(.05,Math.max(.001,t-s.t));s.dt=dt;s.t=t;return s}
  function spring(p,tx,ty,K,D,dt){if(!p.v)p.v=[0,0];p.v[0]+=((tx-p[0])*K-p.v[0]*D)*dt;p.v[1]+=((ty-p[1])*K-p.v[1]*D)*dt;p[0]+=p.v[0]*dt;p[1]+=p.v[1]*dt;return p}
  // ---- follow-through: the body leads, then the elbow, then the hand, and the face settles last ----
  // A hand that holds something or points stays exactly where the pose puts it (hold = 1, blended so that it never snaps).
  function followArm(st,s,hx,hy,ex,ey,hold,h,dt){const MO=window.BuddyMotion,A=st.hd[s]||(st.hd[s]={c:[],k:hold?1:0});
    if(!MO){if(!A.p||Math.hypot(A.p[0]-hx,A.p[1]-hy)>h*.6)A.p=[hx,hy];if(hold){A.p[0]=hx;A.p[1]=hy;A.p.v=[0,0]}else spring(A.p,hx,hy,240,17,dt);return[A.p[0],A.p[1],ex,ey]}
    MO.chain(A.c,[[ex,ey],[hx,hy]],[{k:240,d:25},{k:130,d:16}],dt,{pass:.7,max:h*.6});A.k+=((hold?1:0)-A.k)*MO.damp(16,dt);if(hold&&A.k>.98)A.k=1;
    const E=A.c[0],H=A.c[1],m=(a,b)=>a+(b-a)*A.k;return[m(H.x,hx),m(H.y,hy),m(E.x,ex),m(E.y,ey)]}
  // ---- arms and hands (Gal 2026-12-22: "his hands don't look good"; before: a ball on a stick) ----
  // One soft jelly shape per arm: wide where it grows out of the body, a little slimmer in the middle, round and full at the end. No wrist, no
  // thumb; a finger appears only when he points or gives a thumbs-up. The end of the arm flops a little behind the rest.
  const cs=(a,b,v)=>{const q=Math.max(0,Math.min(1,(v-a)/(b-a)));return q*q*(3-2*q)};
  function limbShape(A,h,k,rim){const R=A.root,H=A.H,mx=(R[0]+H[0])/2,my=(R[1]+H[1])/2,SP=[];
    // the elbow bends softly: a sharper bend than this folds the arm over itself
    let bx=(A.E[0]-mx)*1.7,by=(A.E[1]-my)*1.7;const bl=Math.hypot(bx,by)||1,bm=Math.max(h*.05,Math.hypot(H[0]-R[0],H[1]-R[1])*.62);if(bl>bm){bx*=bm/bl;by*=bm/bl}const C=[mx+bx,my+by];
    for(let i=0;i<=22;i++){const t=i/22,u=1-t;SP.push([u*u*R[0]+2*u*t*C[0]+t*t*H[0],u*u*R[1]+2*u*t*C[1]+t*t*H[1],t])}
    const dx=Math.cos(A.dir),dy=Math.sin(A.dir),er=h*.043*k,cap=er+(rim?rim(1):0);for(let i=1;i<=10;i++){const q=Math.sin(i/10*Math.PI/2);SP.push([H[0]+dx*cap*q,H[1]+dy*cap*q,1,q])}
    const L=[],Rr=[];SP.forEach((q,i)=>{const a=SP[Math.max(0,i-1)],b=SP[Math.min(SP.length-1,i+1)],l=Math.hypot(b[0]-a[0],b[1]-a[1])||1,nx=-(b[1]-a[1])/l,ny=(b[0]-a[0])/l,
      w=q[3]!=null?cap*Math.sqrt(Math.max(0,1-q[3]*q[3])):(rim?rim(q[2]):0)+(h*k*(.033+.034*(1-cs(0,.4,q[2])))+(er-h*k*.033)*cs(.45,.95,q[2]));L.push([q[0]+nx*w,q[1]+ny*w]);Rr.push([q[0]-nx*w,q[1]-ny*w])});
    return{L,R:Rr,SP}}
  const smooth=(c,P)=>{for(let i=1;i<P.length-1;i++)c.quadraticCurveTo(P[i][0],P[i][1],(P[i][0]+P[i+1][0])/2,(P[i][1]+P[i+1][1])/2);c.lineTo(P[P.length-1][0],P[P.length-1][1])};
  // a free arm as a row of overlapping dots (one path, one fill): it can't tear or fold, whatever the pose. pad = line width
  function armDots(c,A,h,k,pad){const B=limbShape(A,h,k);c.beginPath();let q=null;const dot=(x,y,r)=>{c.moveTo(x+r,y);c.arc(x,y,r,0,Math.PI*2)};
    for(let i=0;i<=22;i++){const x=(B.L[i][0]+B.R[i][0])/2,y=(B.L[i][1]+B.R[i][1])/2,r=Math.hypot(B.L[i][0]-B.R[i][0],B.L[i][1]-B.R[i][1])/2+pad;if(q){const n=Math.min(12,Math.ceil(Math.hypot(x-q[0],y-q[1])/(h*.006)));for(let j=1;j<n;j++){const v=j/n;dot(q[0]+(x-q[0])*v,q[1]+(y-q[1])*v,q[2]+(r-q[2])*v)}}dot(x,y,r);q=[x,y,r]}c.fill()}
  const outline=(c,B,from)=>{const P=B.L.slice(from).concat(B.R.slice(from).reverse());c.moveTo(P[0][0],P[0][1]);smooth(c,P);c.closePath()};
  // the finger of a pointing hand is a capsule that melts into the arm
  function finger(c,A,h,g,lw){const x=Math.sin(g.a||0),y=-Math.cos(g.a||0),l=h*(.04+(g.l||.065)*.8),w=h*.05;c.beginPath();c.moveTo(A.H[0]+x*h*.01,A.H[1]+y*h*.01);c.lineTo(A.H[0]+x*l,A.H[1]+y*l);c.lineWidth=w+(lw||0)*2;c.stroke()}
  // an arm in front of the body: its line starts thin inside the body and grows, like a brush stroke, so the shoulder stays part of the body
  function drawArm(c,A,h,k,col,lw,dg){if(k<.05)return;const F=5,I=limbShape(A,h,k),O=limbShape(A,h,k,u=>lw*cs(F/22,.5,u));c.save();c.lineCap='round';c.fillStyle='#000';c.beginPath();outline(c,I,F);c.fill();
    c.shadowColor=col;c.shadowBlur=8;c.strokeStyle=c.fillStyle=col;if(dg)finger(c,A,h,dg,lw);c.beginPath();outline(c,O,F);outline(c,I,F);c.fill('evenodd');
    if(dg){c.shadowBlur=0;c.strokeStyle=c.fillStyle='#000';c.beginPath();outline(c,I,F);c.fill();finger(c,A,h,dg,0)}c.restore()}
  let lastFace=null; // where the face was drawn last [x, y, head radius]: the big eyes start from here
  // the face floats in the jelly: it trails a sudden move by a little and swings back, but never leaves its place by more than a bit
  function followFace(st,p,c,hr,dt){const MO=window.BuddyMotion;if(!MO)return p;const F=st.fc||(st.fc={x:p[0]-c[0],y:p[1]-c[1],vx:0,vy:0,cx:c[0],cy:c[1]}),jump=Math.hypot(c[0]-F.cx,c[1]-F.cy)>hr*2;
    if(!jump){F.x-=(c[0]-F.cx)*.6;F.y-=(c[1]-F.cy)*.6}F.cx=c[0];F.cy=c[1];const tx=p[0]-c[0],ty=p[1]-c[1];
    MO.springStep(F,'x','vx',tx,150,20,dt);MO.springStep(F,'y','vy',ty,150,20,dt);const ox=F.x-tx,oy=F.y-ty,l=Math.hypot(ox,oy),mx=hr*.2;if(l>mx){F.x=tx+ox/l*mx;F.y=ty+oy/l*mx}
    return[c[0]+F.x,c[1]+F.y]}
  // a push on every full body on the screen now (dx,dy in body heights per second), e.g. a tap on him
  function impulse(dx,dy){const t=nowS();for(const s of BST.values())if(t-s.t<.35&&s.jb)window.BuddyJelly.impulse(s.jb,dx*(s.h||200),dy*(s.h||200))}
  // translucent frames (zoom in/out crossfade): draw opaque offscreen first so inner outlines never show through, then fade as one
  let OFF=null;
  // 10 blob body shapes: w = width, h = height, pw = side curve (lower = squarer), bot = fuller bottom, top = narrower top
  const SHAPES={classic:{n:'קלאסי',w:1,h:1,pw:.82,bot:.1,top:0},slim:{n:'צר',w:.8,h:1.04,pw:.82,bot:.08,top:0},chubby:{n:'שמנמן',w:1.3,h:.96,pw:.85,bot:.16,top:0},
    short:{n:'נמוך',w:1.08,h:.8,pw:.8,bot:.12,top:0},tall:{n:'גבוה',w:.92,h:1.22,pw:.82,bot:.08,top:0},pear:{n:'אגס',w:1.02,h:1.02,pw:.85,bot:.38,top:.12},
    ball:{n:'כדור',w:1.18,h:.86,pw:1,bot:0,top:0},mochi:{n:'מוצ׳י',w:1.36,h:.74,pw:.7,bot:.22,top:0},cube:{n:'קוביה רכה',w:1.05,h:.96,pw:.5,bot:.04,top:0},drop:{n:'טיפה',w:1,h:1.1,pw:.9,bot:.2,top:.42}};
  function renderBlob(ctx,f,x,y,h,col,o){const al=ctx.globalAlpha*(o.alpha??1);if(al<.99&&typeof document!=='undefined'&&ctx.getTransform){const cv=ctx.canvas;if(!OFF)OFF=document.createElement('canvas');if(OFF.width!==cv.width||OFF.height!==cv.height){OFF.width=cv.width;OFF.height=cv.height}
      const oc=OFF.getContext('2d');oc.setTransform(1,0,0,1,0,0);oc.clearRect(0,0,OFF.width,OFF.height);oc.setTransform(ctx.getTransform());renderBlob0(oc,f,x,y,h,col,{...o,alpha:1});ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=al;ctx.drawImage(OFF,0,0);ctx.restore();return}
    renderBlob0(ctx,f,x,y,h,col,o)}
  function renderBlob0(ctx,f,x,y,h,col,o){
    // bigger acting: in the free clips (walk, wave, dance...) the hips' own movement around their slow average is enlarged. Not when
    // seated or with a prop, which must stay put.
    const x0=x,S=h*NORM,fx=o.flip?-1:1,free=!o.post&&!o.furn&&!o.hold&&o.pose!=='sit'&&o.pose!=='sleep'&&!!window.BuddyMotion;
    const st=bstate(o.key||col,x,y);
    if(free){const q=f[I.Hips],s0=st,a=s0.avg||(s0.avg=[q[0],q[1]]),k=window.BuddyMotion.damp(1.3,s0.dt||.016),lim=h*.075,c=v=>lim*Math.tanh(v/lim);
      a[0]+=(q[0]-a[0])*k;a[1]+=(q[1]-a[1])*k;x+=c((q[0]-a[0])*S*fx*.45);y+=c((q[1]-a[1])*S*.45)}
    const P=n=>{const p=f[I[n]];return[x+p[0]*S*fx,y+p[1]*S,p[2]]};
    const lw=o.lw||Math.max(2.2,h*.02),armW=h*.05,t=o.t??nowS(),seated=!!o.furn||o.pose==='sit'||o.pose==='sleep';
    const head=P('Head'),top=P('Head_end'),neck=P('Neck'),hips=P('Hips'),hr=hrR*S,hdx=(top[0]-head[0]),hdy=(top[1]-head[1]),hdl=Math.hypot(hdx,hdy)||1;
    const hc=[(head[0]+top[0])/2,(head[1]+top[1])/2],T=[hc[0]+hdx/hdl*hr,hc[1]+hdy/hdl*hr];
    const ux=hips[0]-neck[0],uy=hips[1]-neck[1],ul=Math.hypot(ux,uy)||1,B=[hips[0]+ux/ul*h*.07,hips[1]+uy/ul*h*.07];
    const hov=seated?0:-(h*.05+h*.026*Math.sin(t*1.5));lastHov=hov;
    const SH=SHAPES[o.shape||(typeof window!=='undefined'&&window.BuddyBlobShape)||'classic']||SHAPES.classic,bb0=Math.hypot(T[0]-B[0],T[1]-B[1])/2,ux0=(B[0]-T[0])/(2*bb0||1),uy0=(B[1]-T[1])/(2*bb0||1);
    // body shape (Gal: 10 blob shapes to pick from): width/height scale, squareness, bottom/top fullness. Height grows half up, half down.
    const C0=[(T[0]+B[0])/2+ux0*bb0*(SH.h-1)*.5,(T[1]+B[1])/2+hov+uy0*bb0*(SH.h-1)*.5],MO=window.BuddyMotion,calm=seated?.5:1,bre=.045*calm*Math.sin(t*1.5+.9),bb=bb0*SH.h*(1+bre),aa=hr*1.22*SH.w*(1-bre*.8), // he breathes: taller and thinner, then lower and wider
      ang=Math.atan2(T[0]-B[0],-(T[1]-B[1]))*(free?1.1:1)+(MO?.1*calm*MO.fbm(t*.22,51):0);
    // per-figure soft body (BuddyJelly): ring of springy points around the goal shape; trailing side soft -> stretches, overshoots, wobbles
    const dt=st.dt;st.h=h;const BJ=window.BuddyJelly;
    const shape=th=>{const c=Math.cos(th),s=Math.sin(th),bot=Math.max(0,s),tp=Math.max(0,-s),sc=Math.sign(c)*Math.pow(Math.abs(c),SH.pw),r=1+.03*BJ.swell(th,t,3);return[aa*sc*(1+SH.bot*bot)*(1-SH.top*tp*tp)*r,bb*s*r]};
    const jb=st.jb||(st.jb=BJ.create(30));BJ.step(jb,dt,{x:C0[0],y:C0[1],rot:ang,shape,reset:h*1.6},{k:46,d:4.2,soft:.8,smooth:.2,press:1.15,spRef:h*1.5,maxOff:h*.3,kmin:.2});
    if(!seated)BJ.trail(jb,dt,{count:4,r0:h*.075,k:55,kd:.86,kA:15,zeta:.6,fuse:3,inset:.58,spVis:h*1.4,sp0:h*.8,leash:.7,gx:0,gy:0,min:h*.036});else jb.tr=[],jb.hist=null;
    const jc=BJ.centroid(jb);let gcx=0,gcy=0;{const ca=Math.cos(ang),sa=Math.sin(ang);for(let i=0;i<30;i++){const q=shape(i/30*Math.PI*2);gcx+=C0[0]+q[0]*ca-q[1]*sa;gcy+=C0[1]+q[0]*sa+q[1]*ca}gcx/=30;gcy/=30}
    const dcx=(jc[0]-gcx)*.8,dcy=(jc[1]-gcy)*.8,tf=p=>[p[0]+dcx,p[1]+dcy];
    const L2W=(lx,ly)=>{const th=Math.atan2(ly/bb,lx/aa)-0,i=((Math.round(th/(Math.PI*2)*30)%30)+30)%30,q=jb.p[i];return[q.x+(jc[0]-q.x)*.1,q.y+(jc[1]-q.y)*.1]};
    const path=()=>BJ.path(ctx,jb);
    // arms: anchored on the blob sides, keep the skeleton's arm vector, hands lag slightly
    const armK=o.armK??1,keep=!!(o.keepHands||o.hold||o.furn||o.post&&o.news),bodyZ=(P('Torso_1')[2]+hips[2])/2,grip=s=>!!(o.grip&&o.grip.includes(s)),ov=s=>o.hands||grip(s)||(o.over&&o.over.includes(s));
    const arms=['L','R'].map(s=>{const sh=P('UpperArm'+s),e=P('LowerArm'+s),w=P('Palm2'+s),tip=P('Middle2'+s+'_end'),side=Math.sign((sh[0]-neck[0])*1)||(s==='L'?fx:-fx);
      const an=L2W(side*aa*.9,bb*.12);const hx0=(w[0]+tip[0])/2,hy0=(w[1]+tip[1])/2;
      let hx,hy,ex,ey;if(keep||ov(s)){hx=hx0;hy=hy0+hov;ex=e[0];ey=e[1]+hov}else{hx=an[0]+(hx0-sh[0])*1.05;hy=an[1]+(hy0-sh[1])*1.05;ex=an[0]+(e[0]-sh[0]);ey=an[1]+(e[1]-sh[1])}
      const F=followArm(st,s,hx,hy,ex,ey,!!(keep||ov(s)),h,dt);hx=F[0];hy=F[1];ex=F[2];ey=F[3];
      const H=[an[0]+(hx-an[0])*armK,an[1]+(hy-an[1])*armK],E=[an[0]+(ex-an[0])*armK,an[1]+(ey-an[1])*armK];
      // Gal: nothing may stick out alone under the body (a hanging arm/hand read as a single leg): hands and elbows low in the middle are moved out to the sides
      // (a hand that holds a cup or phone in front of the body stays on it)
      if(!ov(s)){const ca=Math.cos(ang),sa=Math.sin(ang),fix=Q=>{const dx=Q[0]-jc[0],dy=Q[1]-jc[1];let lx=dx*ca+dy*sa,ly=-dx*sa+dy*ca;if(ly>bb*.42&&Math.abs(lx)<aa*.95){lx=(Math.sign(lx)||side)*aa*.95;ly=Math.min(ly,bb*.62)}else if(ly>bb*.62)ly=bb*.62;Q[0]=jc[0]+lx*ca-ly*sa;Q[1]=jc[1]+lx*sa+ly*ca};fix(H);fix(E)}
      else{H[1]=Math.min(H[1],jc[1]+bb-h*.12);E[1]=Math.min(E[1],jc[1]+bb*.5)} // the prop and elbows stay inside short bodies too
      // free hands stay clear of the body: lying half on its edge they made bumps and thin slits
      if(!keep&&!ov(s)){const ca=Math.cos(ang),sa=Math.sin(ang),out=(Q,min)=>{const dx=Q[0]-jc[0],dy=Q[1]-jc[1],lx=dx*ca+dy*sa,ly=-dx*sa+dy*ca,q=Math.hypot(lx/aa,ly/bb)||1e-3;if(q<min){const m=1+(min/q-1)*armK;Q[0]=jc[0]+dx*m;Q[1]=jc[1]+dy*m}};out(H,1.3);out(E,1.16)}
      const root=[an[0]+(jc[0]-an[0])*.16,an[1]+(jc[1]-an[1])*.16];
      // a hand that comes up right next to its own shoulder (a cup at the mouth): the arm then grows from lower on the side, so there is still an arm to see
      if(ov(s)){const l=Math.hypot(H[0]-root[0],H[1]-root[1])/h,q=1-cs(.11,.19,l);if(q>0){const lo=L2W(side*aa*.9,bb*.62),lx=lo[0]+(jc[0]-lo[0])*.16,ly=lo[1]+(jc[1]-lo[1])*.16;root[0]+=(lx-root[0])*q;root[1]+=(ly-root[1])*q;E[0]+=((root[0]+H[0])/2+side*h*.02-E[0])*q;E[1]+=((root[1]+H[1])/2+h*.02-E[1])*q}}
      // a free arm never stretches further than this
      if(!keep&&!ov(s)){const dx=H[0]-root[0],dy=H[1]-root[1],l=Math.hypot(dx,dy),mx=h*.33;if(l>mx){H[0]=root[0]+dx/l*mx;H[1]=root[1]+dy/l*mx}}
      const hs=st.hd[s],ta=Math.atan2(H[1]-E[1],H[0]-E[0]);
      if(hs.a==null){hs.a=ta;hs.av=0}const wrap=v=>Math.atan2(Math.sin(v),Math.cos(v));if(MO){const o={x:wrap(hs.a-ta),v:hs.av};MO.springStep(o,'x','v',0,ov(s)||keep?420:140,ov(s)||keep?34:17,dt);o.x=Math.max(-.9,Math.min(.9,o.x));hs.a=ta+o.x;hs.av=o.v}else hs.a=ta;
      return{s,an,root,E,H,dir:hs.a,z:(sh[2]+w[2])/2,front:ov(s)}});
    const digit=s=>[o.thumb,o.finger].find(g=>g&&g.s===s),arm=A=>drawArm(ctx,A,h,Math.min(1,armK),col,lw,digit(A.s));
    // kick: a liquid "foot" pseudopod to the kicking ankle
    let pod=null;if(o.actName==='kick'){const a=P('LowerLegL_end'),tp=P('FootL_end');const ca=Math.cos(ang),sa=Math.sin(ang),toL=Q=>{const dx=Q[0]-jc[0],dy=Q[1]-jc[1];return[dx*ca+dy*sa,-dx*sa+dy*ca]},toW=(lx,ly)=>[jc[0]+lx*ca-ly*sa,jc[1]+lx*sa+ly*ca];
      // Gal: a single foot under the body read as genitals -> the kick is a short pseudopod out of the SIDE, kicking sideways, never below
      const hl=toL([a[0]+(tp[0]-a[0])*.3,a[1]+(tp[1]-a[1])*.3]),sd=Math.sign(hl[0])||-fx,ext=Math.max(0,Math.abs(hl[0])-aa*.3);
      const Hx=sd*(aa*1.1+Math.min(ext*.8,h*.26)),Hy=Math.min(bb*.2,Math.max(-bb*.05,hl[1]*.3));
      pod={an:L2W(sd*aa*.95,bb*.15),E:toW(sd*(aa*1+Math.min(ext*.4,h*.13)),(bb*.15+Hy)/2),H:toW(Hx,Hy)};const far=arms.reduce((a,b)=>toL(a.root)[0]*sd>toL(b.root)[0]*sd?a:b);far.off=1;pod.root=[pod.an[0]+(jc[0]-pod.an[0])*.16,pod.an[1]+(jc[1]-pod.an[1])*.16];pod.dir=Math.atan2(pod.H[1]-pod.E[1],pod.H[0]-pod.E[0])}
    ctx.save();if(o.alpha!=null)ctx.globalAlpha*=o.alpha;ctx.lineCap='round';ctx.lineJoin='round';
    // ground shadow
    if(!seated&&!o.noShadow){ctx.save();ctx.globalAlpha*=.22-.06*Math.sin(t*1.5);ctx.fillStyle=col;ctx.beginPath();ctx.ellipse(x0,y,h*(.17+.02*Math.sin(t*1.5)),h*.025,0,0,7);ctx.fill();ctx.restore()}
    if(o.furn)o.furn(ctx,0);
    ctx.shadowColor=col;ctx.shadowBlur=o.glow??10;
    // ears / hat behind the blob top
    if(o.ears&&!/^robot/.test(o.kind||'')){ctx.save();ctx.translate(...tf(hc));ctx.rotate(ang);ears(ctx,o.kind,hr*1.02,col,lw);ctx.restore()} // robot side-boxes looked like a square behind the shoulder (Gal)
    const front=arms.filter(a=>a.front);
    // pass 1: colour silhouette (outline) of blob + side arms + remnant as one union
    ctx.strokeStyle=col;ctx.fillStyle=col;path();ctx.lineWidth=lw*2;ctx.stroke();ctx.fill();
    if(armK>.05)for(const A of arms){if(A.front||A.off)continue;if(digit(A.s))finger(ctx,A,h,digit(A.s),lw);armDots(ctx,A,h,Math.min(1,armK),lw)}
    if(pod)armDots(ctx,pod,h,1.15,lw);
    ctx.lineWidth=lw*2;BJ.trailPath(ctx,jb,c=>{c.fill();c.stroke()});
    // pass 2: black inside, so the outlines melt together
    ctx.shadowBlur=0;ctx.strokeStyle='#000';ctx.fillStyle='#000';
    if(armK>.05)for(const A of arms){if(A.front||A.off)continue;if(digit(A.s))finger(ctx,A,h,digit(A.s),0);armDots(ctx,A,h,Math.min(1,armK),0)}
    if(pod)armDots(ctx,pod,h,1.15,0);
    BJ.trailPath(ctx,jb,c=>c.fill());
    path();ctx.fill();
    // a soft light along the upper left of the jelly
    {ctx.save();ctx.globalAlpha*=.34;ctx.lineWidth=lw*1.15;ctx.shadowBlur=0;ctx.strokeStyle=col;const hl=i=>{const q=jb.p[i];return[jc[0]+(q.x-jc[0])*.83,jc[1]+(q.y-jc[1])*.86]};ctx.beginPath();const a=hl(17),b=hl(18),c=hl(19),d=hl(20);ctx.moveTo(...a);ctx.bezierCurveTo(...b,...c,...d);ctx.stroke();ctx.restore()}
    if(o.furn)o.furn(ctx,1);
    // eyes + mouth in the upper part
    const E0=followFace(st,tf(hc),jc,hr,dt);ctx.save();ctx.translate(E0[0],E0[1]);ctx.rotate(ang);ctx.shadowColor=col;
    if(o.extra==='party'){ctx.lineWidth=lw;ctx.beginPath();ctx.moveTo(-hr*.35,-hr*.92);ctx.lineTo(hr*.05,-hr*1.75);ctx.lineTo(hr*.38,-hr*.9);ctx.closePath();ctx.fillStyle='#000';ctx.fill();ctx.strokeStyle='#ff9ecf';ctx.stroke();ctx.fillStyle='#ffd34d';ctx.beginPath();ctx.arc(hr*.05,-hr*1.77,hr*.1,0,7);ctx.fill()}
    const G=st.gz||(st.gz={x:o.look??.25*fx,y:0,vx:0,vy:0,tx:0,ty:0,n:0,b:t+1.5});
    if(t>G.n||G.n-t>4){const r=Math.random();G.tx=r<.5?0:(Math.random()*2-1)*.35;G.ty=r<.5?0:(Math.random()*2-1)*.2;G.n=t+2.2+Math.random()*3.5}if(G.b-t>7)G.b=t;
    const calmG=o.look==null?1:.35,tgx=(o.look??.25*fx)+G.tx*calmG,tgy=G.ty*calmG;if(MO){MO.springStep(G,'x','vx',tgx,75,16.5,dt);MO.springStep(G,'y','vy',tgy,75,16.5,dt)}else{G.x=tgx;G.y=tgy}
    let bk=o.blink||0;if(o.blink==null){if(t>G.b+.29)G.b=t+3+Math.random()*4;const p=(t-G.b)/.29;if(p>0&&p<1)bk=Math.sin(p*Math.PI)}
    const look=G.x,ec=o.eyeCol||col,ew=hr*.33*(1+.18*bk),open=Math.min(1,.8*(o.eyeH??1)),eh=hr*.56*Math.max(.11,open*(1-bk)),lid=Math.max(0,hr*.56*(1-open)*(1-bk)),rb=Math.min(ew,eh)/2,rt=Math.min(rb,Math.max(ew*.3,ew*.5-lid*.8));ctx.fillStyle=ec;ctx.strokeStyle=ec;ctx.shadowBlur=14;{const u=hr*.86*Math.sin(1.1*Math.tanh(.8*look))*.88,v=hr*.02+(o.eyeY||0)*hr+G.y*hr*.14,ca=Math.cos(ang),sa=Math.sin(ang);lastFace=[E0[0]+u*ca-v*sa,E0[1]+u*sa+v*ca,hr]}const ga=ctx.globalAlpha;ctx.globalAlpha=ga*(window.BuddyNoodle.eyesA??1);
    for(const sd of[-1,1]){const bp=BuddyLook.ball(sd*hr*.4,0,look*.85,G.y*.5,hr*.86),ex=bp.x,ey=hr*.02+(o.eyeY||0)*hr+bp.y+(o.happy?0:lid*.3);ctx.save();ctx.translate(ex,ey);ctx.transform(...bp.m,0,0);ctx.translate(-ex,-ey);ctx.beginPath();
      if(o.happy){ctx.lineWidth=lw*1.6;ctx.arc(ex,ey+eh*.15,ew*.75,Math.PI*1.1,Math.PI*1.9);ctx.stroke()}
      else if(o.pose==='sleep'){ctx.lineWidth=lw*1.4;ctx.arc(ex,ey-eh*.1,ew*.7,Math.PI*.15,Math.PI*.85);ctx.stroke()}
      else{if(ctx.roundRect)ctx.roundRect(ex-ew/2,ey-eh/2,ew,eh,[rt,rt,rb,rb]);else ctx.rect(ex-ew/2,ey-eh/2,ew,eh);ctx.fill();if(window.BuddyLook&&BuddyLook.pupil)BuddyLook.pupil(ctx,'pill',ex,ey,ew,eh,Math.min(ew,eh)/2,{pupil:o.pupil,gx:Math.max(-1,Math.min(1,look*1.6)),gy:G.y,dil:.9,py:-lid*.3,lidA:Math.max(0,Math.min(1,(eh/ew-.25)/.2)),side:sd},ec);ctx.fillStyle=ec}ctx.restore()}
    ctx.globalAlpha=ga;
    if(o.mouth){ctx.lineWidth=lw*1.2;ctx.beginPath();const my=hr*.45,mx=look*hr*.2;if(o.mouth==='open'||o.mouth==='o'){ctx.ellipse(mx,my,hr*.11,hr*(o.mouth==='o'?.11:.08),0,0,7);ctx.fill()}else if(o.mouth==='flat'){ctx.moveTo(mx-hr*.12,my);ctx.lineTo(mx+hr*.12,my);ctx.stroke()}else{ctx.arc(mx,my-hr*.08,hr*.14,.2*Math.PI,.8*Math.PI);ctx.stroke()}}
    ctx.restore();
    if(o.held&&armK>.02){ctx.save();ctx.globalAlpha*=Math.min(1,armK*armK);o.held(ctx,lw,arms);ctx.restore()} // grows in with the arms; cup / phone: over the body, under the hands that hold it
    // arms in front of the body (holding things, pointing): own outline, clipped base melts into the blob edge
    for(const A of front)arm(A);
    if(o.post)o.post(ctx,lw);
    const hR=arms.find(a=>a.s==='R');if(o.hold&&hR){prop(ctx,o.hold,hR.H[0],hR.H[1]+h*.03,h,col,lw,fx);arm(hR)}
    ctx.restore()}
  function render(ctx,f,x,y,h,col,o){if((window.BuddyFigStyle||'blob')==='blob')return renderBlob(ctx,f,x,y,h,col,o);lastHov=0;
    const S=h*NORM,fx=o.flip?-1:1,P=n=>{const p=f[I[n]];return[x+p[0]*S*fx,y+p[1]*S,p[2]]};
    const lw=o.lw||Math.max(2.2,h*.02),limbW=h*.065;
    ctx.save();if(o.alpha!=null)ctx.globalAlpha*=o.alpha;ctx.shadowColor=col;ctx.shadowBlur=o.glow??10;
    const head=P('Head'),top=P('Head_end'),neck=P('Neck'),chest=P('Torso_1'),hips=P('Hips');
    let handR=null;
    const arm=s=>({s,z:(P('UpperArm'+s)[2]+P('Palm2'+s)[2])/2,draw:()=>{const a=P('UpperArm'+s),e=P('LowerArm'+s),w=P('Palm2'+s),tip=P('Middle2'+s+'_end');
      tube(ctx,[a,e,w],limbW,col,lw);const hx=(w[0]+tip[0])/2,hy=(w[1]+tip[1])/2;blob(ctx,hx,hy,h*.052,col,lw);if(s==='R')handR=[hx,hy];
      for(const g of[o.thumb,o.finger])if(g&&g.s===s){const a=g.a||0,L=h*(g.l||.065);tube(ctx,[[hx+Math.sin(a)*h*.03,hy-Math.cos(a)*h*.03],[hx+Math.sin(a)*(h*.03+L),hy-Math.cos(a)*(h*.03+L)]],h*(g.w||.03),col,lw);blob(ctx,hx,hy,h*.052,col,lw)}}});
    const leg=s=>({leg:1,z:(P('UpperLeg'+s)[2]+P('LowerLeg'+s+'_end')[2])/2,draw:()=>{const a0=P('UpperLeg'+s),a=[hips[0]+(a0[0]-hips[0])*.45,a0[1]-h*.02,a0[2]],k=P('LowerLeg'+s),an=P('LowerLeg'+s+'_end'),toe=P('Foot'+s+'_end');
      tube(ctx,[a,k,an],limbW*1.15,col,lw);const ex=an[0]+(toe[0]-an[0])*.45,ey=an[1]+(toe[1]-an[1])*.45;tube(ctx,[[an[0],an[1]],[ex,ey]],h*.06,col,lw)}});
    const parts=[arm('L'),arm('R'),leg('L'),leg('R')].sort((a,b)=>b.z-a.z),bodyZ=(chest[2]+hips[2])/2;
    const ov=p=>o.hands||(o.over&&o.over.includes(p.s));if(o.furn)o.furn(ctx,0);
    parts.filter(p=>p.leg||(!ov(p)&&p.z>bodyZ)).forEach(p=>p.draw());if(o.furn)o.furn(ctx,1);
    {const bw=h*.3,ux=neck[0]-hips[0],uy=neck[1]-hips[1],ul=Math.hypot(ux,uy)||1,k=Math.min(.9,bw*.45/ul),b0=[hips[0]+ux*k,hips[1]+uy*k],t0=[neck[0]-ux*.05,neck[1]-uy*.05];tube(ctx,[t0,[(t0[0]+b0[0])/2+(chest[0]-(neck[0]+hips[0])/2)*.5,(t0[1]+b0[1])/2],b0],bw,col,lw)}
    parts.filter(p=>!p.leg&&!ov(p)&&p.z<=bodyZ).forEach(p=>p.draw());
    const hx=(head[0]+top[0])/2,hy=(head[1]+top[1])/2,hr=hrR*S,ang=Math.atan2(top[0]-head[0],-(top[1]-head[1]));
    ctx.save();ctx.translate(hx,hy);ctx.rotate(ang);ears(ctx,o.kind,hr,col,lw);
    ctx.beginPath();ctx.arc(0,0,hr,0,7);ctx.fillStyle='#000';ctx.fill();ctx.lineWidth=lw*1.2;ctx.strokeStyle=col;ctx.stroke();
    if(o.extra==='party'){ctx.beginPath();ctx.moveTo(-hr*.35,-hr*.85);ctx.lineTo(hr*.05,-hr*1.7);ctx.lineTo(hr*.38,-hr*.82);ctx.closePath();ctx.fillStyle='#000';ctx.fill();ctx.strokeStyle='#ff9ecf';ctx.stroke();ctx.fillStyle='#ffd34d';ctx.beginPath();ctx.arc(hr*.05,-hr*1.72,hr*.1,0,7);ctx.fill()}
    const look=(o.look??(.25*fx)),ec=o.eyeCol||col,ew=hr*.28,eh=hr*.5*(o.eyeH??1)*Math.max(.1,1-(o.blink||0));ctx.fillStyle=ec;ctx.strokeStyle=ec;ctx.shadowBlur=14;
    for(const sd of[-1,1]){const bp=BuddyLook.ball(sd*hr*.38,0,look*.85,0,hr*.86),ex=bp.x,ey=hr*.02+(o.eyeY||0)*hr+bp.y;ctx.save();ctx.translate(ex,ey);ctx.transform(...bp.m,0,0);ctx.translate(-ex,-ey);ctx.beginPath();
      if(o.happy){ctx.lineWidth=lw*1.6;ctx.lineCap='round';ctx.arc(ex,ey+eh*.15,ew*.75,Math.PI*1.1,Math.PI*1.9);ctx.stroke()}
      else if(o.pose==='sleep'){ctx.lineWidth=lw*1.4;ctx.lineCap='round';ctx.arc(ex,ey-eh*.1,ew*.7,Math.PI*.15,Math.PI*.85);ctx.stroke()}
      else{if(ctx.roundRect)ctx.roundRect(ex-ew/2,ey-eh/2,ew,eh,Math.min(ew,eh)/2);else ctx.rect(ex-ew/2,ey-eh/2,ew,eh);ctx.fill();if(window.BuddyLook&&BuddyLook.pupil)BuddyLook.pupil(ctx,'pill',ex,ey,ew,eh,Math.min(ew,eh)/2,{pupil:o.pupil,gx:Math.max(-1,Math.min(1,look*1.6)),gy:0,side:sd},ec);ctx.fillStyle=ec}ctx.restore()}
    if(o.mouth){ctx.lineWidth=lw*1.2;ctx.beginPath();const my=hr*.45,mx=look*hr*.2;if(o.mouth==='open'||o.mouth==='o'){ctx.ellipse(mx,my,hr*.11,hr*(o.mouth==='o'?.11:.08),0,0,7);ctx.fill()}else if(o.mouth==='flat'){ctx.moveTo(mx-hr*.12,my);ctx.lineTo(mx+hr*.12,my);ctx.stroke()}else{ctx.arc(mx,my-hr*.08,hr*.14,.2*Math.PI,.8*Math.PI);ctx.stroke()}}
    ctx.restore();
    parts.filter(p=>!p.leg&&ov(p)).forEach(p=>p.draw());
    if(o.post)o.post(ctx,lw);
    if(o.hold&&handR){prop(ctx,o.hold,handR[0],handR[1]+h*.03,h,col,lw,fx);blob(ctx,handR[0],handR[1],h*.052,col,lw)}
    ctx.restore()}
  function draw(ctx,clip,t,x,y,h,col,o={}){const c=D.clips[clip];if(!c)return{done:true};const F=clipFrame(c,t*(o.speed||1),o.loop!==false);render(ctx,chibi(F.f),x,y,h,col,o);return{done:F.done}}
  // ---- parametric poses on the same skeleton ----
  function rot(p,c,a){const dx=p[0]-c[0],dy=p[1]-c[1],s=Math.sin(a),k=Math.cos(a);p[0]=c[0]+dx*k-dy*s;p[1]=c[1]+dx*s+dy*k}
  function poseFrame(o){const t=o.t??performance.now()/1000;let f;
    if(o.pose==='run')f=clipFrame(D.clips.Running,t,true).f;else if(o.walk)f=clipFrame(D.clips.Walking,t,true).f;
    else if(o.pose==='sleep')f=D.clips.Death.f[D.clips.Death.n-1];else f=clipFrame(D.clips.Idle,t,true).f;
    f=chibi(f);const hip=f[I.Hips];
    if(o.arms&&o.pose!=='sleep'&&o.pose!=='run'){for(const[s,ai]of[['L',0],['R',1]]){const A=ARM(s).map(n=>f[I[n]]),sh=A[0],out=Math.sign(sh[0]-hip[0])||(s==='L'?-1:1),a=Math.min(2.45,(o.arms[ai]||0)*.9);
      const lu=Math.hypot(A[1][0]-sh[0],A[1][1]-sh[1]),lf=Math.hypot(A[2][0]-A[1][0],A[2][1]-A[1][1]),lt=Math.hypot(A[3][0]-A[2][0],A[3][1]-A[2][1]),b=a+.35;
      A[1][0]=sh[0]+out*Math.sin(a)*lu;A[1][1]=sh[1]+Math.cos(a)*lu;A[2][0]=A[1][0]+out*Math.sin(b)*lf;A[2][1]=A[1][1]+Math.cos(b)*lf;A[3][0]=A[2][0]+out*Math.sin(b)*lt;A[3][1]=A[2][1]+Math.cos(b)*lt}}
    if(o.hands){const fx=o.flip?-1:1,lx=f[I.UpperArmL][0]*fx<f[I.UpperArmR][0]*fx,hSide=Math.sin(o.hands[0])<0,hArm=(hSide===lx)?'L':'R',mArm=hArm==='L'?'R':'L';for(const[s,ai,k]of[[hArm,0,.8],[mArm,1,1.05]]){const A=ARM(s).map(n=>f[I[n]]),sh=A[0],L=[1,2,3].map(i=>Math.hypot(A[i][0]-A[i-1][0],A[i][1]-A[i-1][1])*k),ang=o.hands[ai],dx=Math.sin(ang)*fx,dy=-Math.cos(ang);
      for(let i=1;i<4;i++){A[i][0]=A[i-1][0]+dx*L[i-1];A[i][1]=A[i-1][1]+dy*L[i-1]}}}
    if(o.hold&&o.pose!=='sleep'&&o.pose!=='run'){const hc=[(f[I.Head][0]+f[I.Head_end][0])/2,(f[I.Head][1]+f[I.Head_end][1])/2];
      for(const s of(o.hold==='paper'?['L','R']:['R'])){const A=ARM(s).map(n=>f[I[n]]),sh=A[0],out=Math.sign(sh[0]-hip[0])||1,lu=Math.hypot(A[1][0]-sh[0],A[1][1]-sh[1]),lf=Math.hypot(A[2][0]-A[1][0],A[2][1]-A[1][1]);
        A[1][0]=sh[0]+out*Math.sin(.7)*lu;A[1][1]=sh[1]+Math.cos(.7)*lu;const tx=o.hold==='paper'?hip[0]+(sh[0]-hip[0])*.4:hc[0]+(sh[0]-hc[0])*.35,ty=o.hold==='paper'?sh[1]+lu*.2:hc[1]+(sh[1]-hc[1])*.75;
        const vx=tx-A[1][0],vy=ty-A[1][1],vl=Math.hypot(vx,vy)||1;A[2][0]=A[1][0]+vx/vl*lf;A[2][1]=A[1][1]+vy/vl*lf;A[3][0]=A[2][0]+vx/vl*lf*.4;A[3][1]=A[2][1]+vy/vl*lf*.4}}
    if(o.pose==='sit'){const seat=(o.seat??.17)/NORM,dy=-seat-hip[1],fw=o.flip?-1:1;for(const p of f)p[1]+=dy;
      for(const s of['L','R']){const L=LEG(s).map(n=>f[I[n]]),a=L[0],th=(o.feetUp?.16:.1)/NORM,sh=.15/NORM;
        if(o.feetUp){L[1][0]=a[0]+th*fw;L[1][1]=a[1]-th*.15;L[2][0]=L[1][0]+sh*.95*fw;L[2][1]=L[1][1]-sh*.35;L[3][0]=L[2][0]+sh*.25*fw;L[3][1]=L[2][1]-sh*.1}
        else{L[1][0]=a[0]+th*fw;L[1][1]=a[1];L[2][0]=L[1][0]+th*.05*fw;L[2][1]=0;L[3][0]=L[2][0]+sh*.35*fw;L[3][1]=0}}}
    if(o.lean){for(const n of UP)rot(f[I[n]],hip,o.lean)}
    if(o.squash&&o.squash!==1){const q=o.squash,w=1/Math.sqrt(q);for(const p of f){p[1]*=q;p[0]=hip[0]+(p[0]-hip[0])*w}}
    return f}
  function drawPose(ctx,x,y,h,col,o={}){render(ctx,poseFrame(o),x,y,h,col,o)}
  // ---- hand-made "acts": front/side poses built directly (no mocap), for situations the clips can't show ----
  // units: h (full height = 1), x right, y up negative, ground = 0. L arm/leg = +x side of the screen.
  const ACT_ARM=[.1,.12],ACT_LEG=[.11,.13];
  function ik(a,b,l1,l2,bend){const dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy)||1e-6,ux=dx/d,uy=dy/d;
    if(d>=l1+l2-1e-4)return{m:[a[0]+ux*l1,a[1]+uy*l1],e:[a[0]+ux*(l1+l2),a[1]+uy*(l1+l2)]};
    const ang=Math.acos(Math.max(-1,Math.min(1,(l1*l1+d*d-l2*l2)/(2*l1*d))))*bend,c=Math.cos(ang),s=Math.sin(ang);return{m:[a[0]+(ux*c-uy*s)*l1,a[1]+(ux*s+uy*c)*l1],e:b}}
  function build(sp){const f=D.J.map(()=>[0,0,0]),set=(n,p,z)=>{f[I[n]]=[p[0]/NORM,p[1]/NORM,z||0]};
    const hip=sp.hip,ln=sp.lean||0,up=[Math.sin(ln),-Math.cos(ln)],pp=[Math.cos(ln),Math.sin(ln)],at=(b,u,q)=>[b[0]+up[0]*u+pp[0]*q,b[1]+up[1]*u+pp[1]*q];
    const neck=at(hip,.286,0),ho=sp.headOff||[0,0],hc=[neck[0]+up[0]*.248+ho[0],neck[1]+up[1]*.248+ho[1]],ta=ln+(sp.tilt||0),hd=[Math.sin(ta),-Math.cos(ta)];
    set('Hips',hip);set('Abdomen',at(hip,.09,0));set('Torso_1',at(hip,.166,0));set('Neck',neck);set('Head',[hc[0]-hd[0]*.159,hc[1]-hd[1]*.159]);set('Head_end',[hc[0]+hd[0]*.159,hc[1]+hd[1]*.159]);
    for(const[s,sg]of[['L',1],['R',-1]]){const A=(sp.arms||{})[s]||{},sh=at(hip,.18,sg*.135),hand=A.hand||[sh[0]+sg*.06,sh[1]+.2],k=A.elbow?{m:A.elbow,e:hand}:ik(sh,hand,ACT_ARM[0],ACT_ARM[1],A.bend??-sg),e=k.e,vx=e[0]-k.m[0],vy=e[1]-k.m[1],vl=Math.hypot(vx,vy)||1,z=A.z??-.3;
      set('UpperArm'+s,sh,z);set('LowerArm'+s,k.m,z);set('Palm2'+s,[e[0]-vx/vl*.018,e[1]-vy/vl*.018],z);set('Middle2'+s+'_end',[e[0]+vx/vl*.018,e[1]+vy/vl*.018],z);
      const G=(sp.legs||{})[s]||{},att=[hip[0]+pp[0]*sg*.075,hip[1]+pp[1]*sg*.075],an=G.ankle||[att[0],-.012],kn=G.knee?{m:G.knee,e:an}:ik(att,an,ACT_LEG[0],ACT_LEG[1],G.bend??-sg),toe=G.toe||[kn.e[0]+sg*.05,kn.e[1]+.012],gz=G.z??(s==='L'?.1:.2);
      set('UpperLeg'+s,[hip[0]+(att[0]-hip[0])/.45,hip[1]+(att[1]+.02-hip[1])/.45],gz);set('LowerLeg'+s,kn.m,gz);set('LowerLeg'+s+'_end',kn.e,gz);set('Foot'+s+'_end',[kn.e[0]+(toe[0]-kn.e[0])/.45,kn.e[1]+(toe[1]-kn.e[1])/.45],gz)}
    if(sp.sq&&sp.sq!==1){const q=sp.sq,w=1/Math.sqrt(q),hx=hip[0]/NORM;for(const p of f){p[1]*=q;p[0]=hx+(p[0]-hx)*w}}
    return f}
  const bl=t=>{const p=(t+.3)%5.3;return p<.28?Math.sin(p/.28*Math.PI):0},sm=(a,b,v)=>{const q=Math.max(0,Math.min(1,(v-a)/(b-a)));return q*q*(3-2*q)},ob=q=>{const c=1.7;return 1+(c+1)*Math.pow(q-1,3)+c*Math.pow(q-1,2)};
  const LEGS={L:{knee:[.088,-.115],ankle:[.088,-.012],toe:[.14,0]},R:{knee:[-.088,-.115],ankle:[-.088,-.012],toe:[-.14,0]}};
  const SEAT=y=>({L:{knee:[.1,y+.035],ankle:[.105,-.012],toe:[.15,0]},R:{knee:[-.1,y+.035],ankle:[-.105,-.012],toe:[-.15,0]}});
  // furniture / props drawn in h units around the ground point
  function furn(kind,seat){return(ctx,stage,U)=>{const{X0,Y0,h,col,lw}=U,P=(x,y)=>[X0+x*h,Y0+y*h];ctx.save();ctx.lineWidth=lw;ctx.strokeStyle=col;ctx.fillStyle='#000';ctx.lineJoin='round';ctx.lineCap='round';ctx.globalAlpha*=.85;
    const L=(pts,fill)=>{ctx.beginPath();pts.forEach((p,i)=>{const q=P(p[0],p[1]);i?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1])});if(fill){ctx.closePath();ctx.fill()}ctx.stroke()},R=(x,y,w,hh,r)=>{const a=P(x,y);ctx.beginPath();ctx.roundRect?ctx.roundRect(a[0],a[1],w*h,hh*h,r*h):ctx.rect(a[0],a[1],w*h,hh*h);ctx.fill();ctx.stroke()};
    if(kind==='chair'){if(stage===0){R(-.22,seat-.36,.44,.33,.06);L([[-.2,seat],[-.21,0]]);L([[.2,seat],[.21,0]])}else{R(-.25,seat-.012,.5,.04,.02)}}
    else if(kind==='toilet'){if(stage===0){R(-.19,seat-.27,.38,.2,.04);ctx.beginPath();const a=P(-.2,seat+.01),b=P(.2,seat+.01);ctx.moveTo(a[0],a[1]);ctx.bezierCurveTo(a[0],a[1]+.1*h,X0-.1*h,Y0-.06*h,X0-.1*h,Y0);ctx.lineTo(X0+.1*h,Y0);ctx.bezierCurveTo(X0+.1*h,Y0-.06*h,b[0],b[1]+.1*h,b[0],b[1]);ctx.fill();ctx.stroke();
        const c=P(.38,-.3);ctx.beginPath();ctx.ellipse(c[0],c[1],.045*h,.05*h,0,0,7);ctx.fill();ctx.stroke();ctx.beginPath();ctx.ellipse(c[0],c[1],.014*h,.016*h,0,0,7);ctx.stroke();L([[.38,-.25],[.4,-.16],[.36,-.12]]);L([[.33,-.36],[.43,-.36]])}
      else{const c=P(0,seat+.005);ctx.beginPath();ctx.ellipse(c[0],c[1],.23*h,.035*h,0,0,7);ctx.fill();ctx.stroke()}}
    else if(kind==='side'){if(stage===0){L([[.2,seat],[.34,seat-.42]]);L([[-.08,seat],[-.1,0]]);L([[.2,seat],[.22,0]]);R(-.36,-.24,.18,.035,.015);L([[-.34,-.205],[-.35,0]]);L([[-.2,-.205],[-.19,0]])}else{R(-.12,seat-.01,.34,.035,.015)}}
    ctx.restore()}}
  function mug(ctx,x,y,s,col,lw,steam,t,sh=1){ctx.save();ctx.lineWidth=lw;ctx.strokeStyle=col;ctx.fillStyle='#000';ctx.lineJoin='round';ctx.beginPath();ctx.moveTo(x-s*.05,y-s*.1);ctx.lineTo(x-s*.045,y);ctx.lineTo(x+s*.045,y);ctx.lineTo(x+s*.05,y-s*.1);ctx.closePath();ctx.fill();ctx.stroke();
    ctx.beginPath();ctx.arc(x+s*.06,y-s*.055,s*.025,-1.3,1.3);ctx.stroke();if(steam){ctx.globalAlpha*=.55*steam;for(const dx of[-.02,.02]){const ph=t*3+dx*40;ctx.beginPath();ctx.moveTo(x+s*dx,y-s*.12);ctx.bezierCurveTo(x+s*(dx+.025*Math.sin(ph)),y-s*(.12+.03*sh),x+s*(dx-.025*Math.sin(ph)),y-s*(.12+.06*sh),x+s*dx,y-s*(.12+.1*sh));ctx.stroke()}}ctx.restore()}
  // a fluid arm that stretches far across the screen (bye / come here), sg = side, bk = beckon (calling someone over)
  function longArm(t,sg,bk){const ext=sm(0,1.1,t)*(1-sm(bk?3.1:3.7,bk?3.7:4.4,t)),w=Math.sin(t*(bk?6:9)),cur=bk?.06*Math.max(0,w):0,s1=sg>0?'L':'R',s2=sg>0?'R':'L';
    const A={};A[s1]={elbow:[sg*(.3+.22*ext),-.5-.2*ext],hand:[sg*(.3+.55*ext-cur),-.5-.12*ext+.09*w*ext],z:-.2};A[s2]={hand:[-sg*.2,-.22],elbow:[-sg*.25,-.32],z:-.3};
    return{s:{hip:[-sg*.02*ext,-.218],lean:-sg*.08*ext,tilt:-sg*.06*ext,arms:A,legs:LEGS},o:{look:sg*.8*ext,happy:!bk&&ext>.5,mouth:ext>.5?(bk?'open':'smile'):undefined,blink:bl(t),keepHands:1}}}
  const ACTS={
    stand:t=>{const br=Math.sin(t*2.2),sw=Math.sin(t*.8)*.01;return{s:{hip:[sw,-.218+br*.003],lean:sw*.5,tilt:Math.sin(t*.9)*.04,arms:{L:{elbow:[.19,-.31],hand:[.2+br*.004,-.2]},R:{elbow:[-.19,-.31],hand:[-.2-br*.004,-.2]}},legs:LEGS},o:{look:.35*Math.sin(t*.45),blink:bl(t)}}},
    no:t=>{const g=sm(0,.25,t),sh=Math.sin(t*10)*g,w=Math.sin(t*10+.8);return{s:{hip:[0,-.218],lean:sh*.02,tilt:sh*.24,arms:{L:{hand:[.165,-.26],z:-.2},R:{elbow:[-.25,-.32],hand:[-.25-.012*w,-.42-.05*g],z:-.6}},legs:LEGS},o:{look:-sh*.6,mouth:'flat',eyeH:.8,finger:{s:'R',a:w*.4*g,w:.02,l:.085},blink:0}}},
    thumbs:t=>{const q=ob(sm(0,.35,t)),b=Math.abs(Math.sin(t*5))*.008*sm(.35,.6,t);return{s:{hip:[0,-.218-b],tilt:-.08*q,arms:{L:{hand:[.165,-.26],z:-.2},R:{elbow:[-.2-.06*q,-.3-.04*q],hand:[-.2-.1*q,-.2-.29*q],z:-.6}},legs:LEGS},o:{happy:q>.6,mouth:q>.6?'smile':undefined,thumb:{s:'R',a:.15},look:.2}}},
    rub:t=>{const a=t*5.5,c=t%2.6,gr=c>2&&c<2.5?Math.sin((c-2)/.5*Math.PI):0,sh=gr*Math.sin(t*60)*.006;return{s:{hip:[sh,-.218],sq:1-gr*.03,tilt:.14+.03*Math.sin(t*1.3),arms:{L:{hand:[.05,-.27],z:-.6},R:{hand:[-.03+.04*Math.cos(a),-.3+.03*Math.sin(a)],bend:1,z:-.7}},legs:LEGS},
      o:{mouth:'o',eyeY:-.12,look:.15,eyeH:.9-.2*gr,blink:bl(t),post:gr>0?(ctx,lw,U)=>{const{X0,Y0,h,col}=U;ctx.save();ctx.strokeStyle=col;ctx.lineWidth=lw*.8;ctx.globalAlpha*=gr;for(const s of[-1,1]){ctx.beginPath();for(let i=0;i<4;i++){const x=X0+s*(.2+i*.025)*h,y=Y0+(-.3+(i%2?.015:-.015))*h;i?ctx.lineTo(x,y):ctx.moveTo(x,y)}ctx.stroke()}ctx.restore()}:null}}},
    runFront:t=>{const ph=t*11,a=Math.sin(ph),b=Math.abs(Math.cos(ph)),L=s=>Math.max(0,s*a),arm=(sg,q)=>({elbow:[sg*.225,-.315+.025*q],hand:[sg*(.165-.055*q),-.245-.075*q],z:-q*.7}),
      leg=(sg,l)=>({knee:[sg*(.085-.02*l),-.115-.075*l],ankle:[sg*(.088-.01*l),-.012-.08*l],toe:[sg*(.13-.01*l),-.08*l]});
      return{s:{hip:[a*.008,-.232-b*.025],lean:a*.03,tilt:-a*.05,arms:{L:arm(1,-a),R:arm(-1,a)},legs:{L:leg(1,L(1)),R:leg(-1,L(-1))}},o:{happy:true,mouth:'open',look:0}}},
    coffeeUp:t=>{const c=t%5,sip=sm(2.6,3.1,c)*(1-sm(4.1,4.6,c)),br=Math.sin(t*1.8);return{s:{hip:[.02,-.25],lean:.26-.04*sip,tilt:-.1+.22*sip+.03*br,
      arms:{L:{hand:[.32,-.82],bend:-1,z:1},R:{hand:[-.1+.07*sip,-.34-.26*sip],bend:1,z:-.8}},legs:{L:{knee:[-.1,-.255],ankle:[-.24,-.27],toe:[-.26,-.33],z:.3},R:{knee:[-.09,-.25],ankle:[-.225,-.275],toe:[-.245,-.335],z:.4}}},
      o:{look:-.85,happy:sip>.5,mouth:sip>.5?undefined:'smile',blink:bl(t),over:sip>.2?['R']:null,furnK:'side',seatY:-.17,mugAt:'R',steam:1-sip}}},
    slump:t=>{const c=t%6,sip=sm(3.4,4,c)*(1-sm(4.9,5.4,c)),sw=Math.sin(t*.9),nod=Math.max(0,Math.sin(t*.55))**6;return{s:{hip:[0,-.22],sq:.94,headOff:[sw*.01,.07+nod*.04],tilt:.22+.06*sw,
      arms:{L:{elbow:[.2,-.29-.04*sip],hand:[.085,-.33-.1*sip],z:-.7},R:{elbow:[-.2,-.29-.04*sip],hand:[-.085,-.33-.1*sip],z:-.7}},legs:SEAT(-.2)},
      o:{look:-.1,eyeH:sip>.5?.12:.38-.25*nod,eyeY:.12,mouth:'flat',over:sip>.2?['L','R']:null,furnK:'chair',seatY:-.2,mugAt:'C',steam:1-sip}}},
    paper:t=>{const c=t%7,pk=sm(4.4,4.8,c)*(1-sm(6,6.4,c)),rd=(t%2.4)/2.4,sw=Math.sin(t*.9)*.008;return{s:{hip:[0,-.22],tilt:.04*Math.sin(t*.7),
      arms:{L:{hand:[.27,-.5+.12*pk+sw],bend:1,z:-.7},R:{hand:[-.27,-.5+.12*pk-sw],bend:-1,z:-.7}},legs:SEAT(-.2)},
      o:{look:pk>.3?0:-.45+.9*rd,eyeY:pk>.3?0:.08,blink:bl(t),over:['L','R'],furnK:'chair',seatY:-.2,news:[0,-.5+.12*pk,sw*4]}}},
    kick:t=>{const w=sm(0,.32,t)*(1-sm(.32,.42,t)),k=sm(.32,.42,t)*(1-sm(.75,1.05,t)),ax=-.04+.18*w-.22*k,ay=-.012-.07*w-.19*k;
      return{s:{hip:[0,-.218-.012*k],lean:.08*w+.16*k,tilt:.05*k,arms:{R:{hand:[-.13+.3*k-.08*w,-.36+.05*w],bend:1,z:-.6},L:{hand:[.13-.3*k+.06*w,-.37],bend:-1,z:.6}},
        legs:{R:{knee:[.03,-.115],ankle:[.03,-.012],toe:[-.03,0],z:.5},L:{ankle:[ax,ay],toe:[ax-.06,ay-.01-.04*k],bend:1,z:-.2}}},o:{look:-.85,eyeH:.75+.25*k,mouth:k>.3?'smile':'o',happy:false}}},
    // ---- Gal 17:07 full-body gestures ----
    bow:t=>{const c=t%3.4,d=sm(.25,.85,c)*(1-sm(2,2.7,c)),fl=sm(.1,.7,c)*(1-sm(2.1,2.8,c));return{s:{hip:[0,-.218],sq:1-.08*d,headOff:[0,.075*d],tilt:.05*Math.sin(t*1.2)*(1-d),
      arms:{L:{elbow:[.18,-.27+.03*d],hand:[.0,-.3+.04*d],z:.7},R:{elbow:[-.21-.04*fl,-.36+.03*fl],hand:[-.2-.17*fl,-.36+.16*fl],z:-.3}},legs:LEGS},o:{happy:d>.45,eyeY:.16*d,look:0,mouth:d>.45?'smile':undefined,blink:d>.45?0:bl(t),over:['L'],keepHands:1}}},
    umbrella:t=>{const sw=Math.sin(t*1.3)*.012,rn=Math.sin(t*.9);return{s:{hip:[sw,-.218],tilt:-.04+.03*rn,arms:{L:{elbow:[.5,-.72],hand:[.05+sw,-1.0],bend:1,z:-.2},R:{hand:[-.3,-.25],elbow:[-.29,-.34],z:-.3}},legs:LEGS},
      o:{look:.15*rn,eyeY:-.1,happy:Math.sin(t*.7)>.6,mouth:Math.sin(t*.7)>.6?'smile':undefined,blink:bl(t),keepHands:1,
        post:(c,lw,U)=>{const{X0,Y0,h,col}=U,hx=X0+(.05+sw)*h,hy=Y0-1.0*h,R=.36*h;c.save();c.lineWidth=lw;c.strokeStyle=col;c.fillStyle='#000';c.lineJoin='round';c.lineCap='round';
          // the hand melts into a liquid umbrella dome with a soft scalloped rim
          c.beginPath();c.moveTo(hx-R,hy+.02*h);c.bezierCurveTo(hx-R,hy-.22*h,hx+R,hy-.22*h,hx+R,hy+.02*h);for(let i=3;i>=1;i--){const x0=hx-R+(i)*R*2/3,x1=x0-R*2/3;c.quadraticCurveTo((x0+x1)/2,hy-.045*h+.012*h*Math.sin(t*3+i),x1,hy+.02*h)}c.closePath();c.fill();c.stroke();
          c.beginPath();c.moveTo(hx,hy-.165*h);c.lineTo(hx,hy-.2*h);c.stroke();
          c.globalAlpha*=.75;c.strokeStyle='rgba(121,200,255,.9)';c.lineWidth=lw*.8;for(let i=0;i<14;i++){const k=((t*1.7+i*.37)%1),x=hx+(-1.6+3.2*((i*.618)%1))*R;if(Math.abs(x-hx)<R*1.05&&k>.25)continue;const y=hy-.6*h+k*1.25*h;if(y>Y0)continue;c.beginPath();c.moveTo(x,y);c.lineTo(x-.008*h,y+.05*h);c.stroke()}
          for(let i=0;i<4;i++){const k=((t*2.2+i*.29)%1),x=hx+(-.8+1.6*((i*.41)%1))*R,y=hy-.16*h-k*.08*h+Math.abs(x-hx)/R*.14*h;c.globalAlpha=(1-k)*.8;c.beginPath();c.arc(x+(i%2?1:-1)*k*.04*h,y,.008*h,0,7);c.fillStyle='rgba(121,200,255,1)';c.fill()}c.restore()}}}},
    sip:t=>{const c=t%4,sip=sm(1.2,1.6,c)*(1-sm(2.6,3,c)),warm=sm(2.8,3.4,c)*(1-sm(3.7,4,c)),br=Math.sin(t*1.6);return{s:{hip:[0,-.218-.004*br],sq:1+.03*warm,tilt:.06*warm*Math.sin(t*5),
      arms:{L:{elbow:[.2,-.29-.06*sip],hand:[.085,-.35-.12*sip],z:-.7},R:{elbow:[-.2,-.29-.06*sip],hand:[-.085,-.35-.12*sip],z:-.7}},legs:LEGS},o:{look:0,eyeY:sip>.3?-.05:.1,eyeH:sip>.5?.6:1,happy:warm>.3,mouth:warm>.3?'smile':undefined,blink:warm>.3?0:bl(t),over:['L','R'],mugAt:'C',steam:1-sip}}},
    paperPeek:t=>{const c=t%5,pk=sm(2.2,2.55,c)*(1-sm(3.7,4.1,c)),rd=(t%2.2)/2.2,sw=Math.sin(t*.9)*.008;return{s:{hip:[0,-.22],tilt:.04*Math.sin(t*.7),
      arms:{L:{hand:[.27,-.5+.13*pk+sw],bend:1,z:-.7},R:{hand:[-.27,-.5+.13*pk-sw],bend:-1,z:-.7}},legs:SEAT(-.2)},
      o:{look:pk>.3?0:-.45+.9*rd,eyeY:pk>.3?-.02:.08,eyeH:pk>.3?.8:1,blink:bl(t),over:['L','R'],furnK:'chair',seatY:-.2,news:[0,-.5+.13*pk,sw*4]}}},
    jacks:t=>{const ph=(t/.75)%1,u=Math.sin(ph*Math.PI),air=Math.max(0,Math.sin(ph*Math.PI*2-.3))*.06;return{s:{hip:[0,-.218-air],sq:1-.05*(1-u)*(ph<.1||ph>.9?1:0),
      arms:{L:{elbow:[.4+.02*u,-.36-.3*u],hand:[.36-.04*u,-.26-.78*u],z:-.3},R:{elbow:[-.4-.02*u,-.36-.3*u],hand:[-.36+.04*u,-.26-.78*u],z:-.3}},
      legs:{L:{knee:[.09+.05*u,-.12-air],ankle:[.088+.08*u,-.012-air],toe:[.14+.08*u,-air]},R:{knee:[-.09-.05*u,-.12-air],ankle:[-.088-.08*u,-.012-air],toe:[-.14-.08*u,-air]}}},o:{happy:u>.6,mouth:'open',look:0,blink:0,keepHands:1}}},
    byeLong:t=>longArm(t,1,0),beckonR:t=>longArm(t,1,1),beckonL:t=>longArm(t,-1,1),
    selfHug:t=>{const sh=Math.sin(t*42)*.004*(.5+.5*Math.sin(t*.8)),rb=Math.sin(t*3)*.015,sq=sm(0,.6,t);return{s:{hip:[sh,-.218],sq:1-.05*sq,tilt:.06*Math.sin(t*.9),
      arms:{L:{elbow:[.17,-.3],hand:[-.1+.0*rb,-.36+rb*sq],z:.7},R:{elbow:[-.17,-.29],hand:[.1,-.33-rb*sq],z:.8}},legs:LEGS},o:{happy:true,look:0,blink:0,over:['L','R'],keepHands:1,mouth:'smile'}}},
    guitar:t=>{const st=Math.sin(t*15),bang=Math.sin(t*6.5),hop=Math.abs(Math.sin(t*3.25))*.02;return{s:{hip:[.01*bang,-.218-hop],lean:-.05,tilt:.13*bang,headOff:[0,.012*Math.abs(bang)],
      arms:{L:{elbow:[.36,-.4],hand:[.5,-.55+.015*Math.sin(t*4)],z:-.2},R:{elbow:[-.22,-.3],hand:[-.02,-.3+.05*st],bend:1,z:.6}},legs:{L:{knee:[.1,-.11],ankle:[.12,-.012],toe:[.17,0]},R:{knee:[-.08,-.12],ankle:[-.088,-.012],toe:[-.14,0]}}},o:{happy:true,mouth:Math.sin(t*1.3)>.4?'open':'smile',look:.2,blink:0,over:['R'],keepHands:1}}},
    toilet:t=>{const c=t%4.5,lol=c>3.2&&c<4.2?Math.sin((c-3.2)*Math.PI):0,sh=lol*Math.sin(t*40)*.005,tap=Math.sin(t*14)>.7?.006:0;return{s:{hip:[sh,-.226],headOff:[0,.03],tilt:.05*Math.sin(t*.6),
      arms:{L:{hand:[.115,-.36+tap],z:-.7},R:{hand:[-.115,-.36],z:-.7}},legs:{L:{knee:[.075,-.19],ankle:[.07,-.012],toe:[.09,0]},R:{knee:[-.075,-.19],ankle:[-.07,-.012],toe:[-.09,0]}}},
      o:{look:0,eyeY:lol>.2?0:.2,eyeH:lol>.2?1:.7,happy:lol>.2,mouth:lol>.2?'open':undefined,blink:lol?0:bl(t),furnK:'toilet',seatY:-.206,phone:1}}}
  };
  function act(ctx,name,t,x,y,h,col,o={}){const A=(ACTS[name]||ACTS.stand)(t);if(o.lean)A.s.lean=(A.s.lean||0)+o.lean;if(o.squash&&o.squash!==1)A.s.sq=(A.s.sq||1)*o.squash;const f=build(A.s),ao=A.o,lw=o.lw||Math.max(2.2,h*.02),U={X0:x,Y0:y,h,col,lw};
    const oo={...ao,...o,actName:name};if(o.happy===undefined)oo.happy=ao.happy;
    if(ao.furnK){const F=furn(ao.furnK,ao.seatY);oo.furn=(c,st)=>F(c,st,U)}
    const pre=oo.post;if(ao.mugAt||ao.phone)oo.grip=ao.mugAt==='R'?['R']:['L','R'];
    // the cup or phone sits in the drawn hands (arms), not in the raw skeleton, so prop, hands and arms always move together
    const held=(c,lw2,arms)=>{const hand=s=>{const A=arms&&arms.find(a=>a.s===s);if(A)return A.H;const w=f[I['Palm2'+s]],e=f[I['Middle2'+s+'_end']];return[x+(w[0]+e[0])/2*h*NORM,y+(w[1]+e[1])/2*h*NORM]},R=hand('R'),L=hand('L');
      if(ao.mugAt==='C')mug(c,(L[0]+R[0])/2,(L[1]+R[1])/2+h*.07,h*1.5,col,lw,ao.steam,t,.55);
      else if(ao.mugAt){c.save();c.translate(R[0]+h*.095,R[1]+h*.06);c.scale(-1,1);mug(c,0,0,h*1.25,col,lw,ao.steam,t);c.restore()} // handle on the hand's side
      if(ao.phone){const cx=(L[0]+R[0])/2,cy=(L[1]+R[1])/2-h*.01;c.save();c.lineWidth=lw;c.strokeStyle=col;c.fillStyle='#000';c.beginPath();c.roundRect?c.roundRect(cx-h*.1,cy-h*.05,h*.2,h*.1,h*.018):c.rect(cx-h*.1,cy-h*.05,h*.2,h*.1);c.fill();c.stroke();
        c.globalAlpha*=.3;c.fillStyle=col;c.fillRect(cx-h*.075,cy-h*.033,h*.15,h*.066);c.restore();}};
    if(ao.mugAt||ao.phone)oo.held=held;
    oo.post=(c,lw2)=>{if(pre)pre(c,lw2,U);if(oo.held&&(window.BuddyFigStyle||'blob')!=='blob')held(c,lw2);
      if(ao.news){const[nx,ny,rt]=ao.news,c0=[x+nx*h,y+ny*h];c.save();c.translate(c0[0],c0[1]);c.rotate(rt*.05);c.lineWidth=lw;c.strokeStyle=col;c.fillStyle='#000';c.lineJoin='round';
        c.beginPath();c.moveTo(-.31*h,-.17*h);c.lineTo(-.01*h,-.15*h);c.lineTo(.01*h,-.15*h);c.lineTo(.31*h,-.17*h);c.lineTo(.3*h,.2*h);c.lineTo(.01*h,.21*h);c.lineTo(-.01*h,.21*h);c.lineTo(-.3*h,.2*h);c.closePath();c.fill();c.stroke();
        c.beginPath();c.moveTo(0,-.15*h);c.lineTo(0,.21*h);c.stroke();c.globalAlpha*=.7;c.lineWidth=lw*1.6;c.beginPath();c.moveTo(-.26*h,-.1*h);c.lineTo(-.06*h,-.1*h);c.moveTo(.05*h,-.1*h);c.lineTo(.2*h,-.1*h);c.stroke();
        c.lineWidth=lw*.6;for(let i=0;i<4;i++){c.beginPath();c.moveTo(-.26*h,(-.03+i*.05)*h);c.lineTo(-.05*h,(-.03+i*.05)*h);c.stroke()}c.strokeRect(.05*h,-.04*h,.1*h,.09*h);for(let i=0;i<3;i++){c.beginPath();c.moveTo(.18*h,(-.03+i*.04)*h);c.lineTo(.26*h,(-.03+i*.04)*h);c.stroke()}c.restore();
        for(const s of['L','R']){const P=n=>{const p=f[I[n]];return[x+p[0]*h*NORM,y+p[1]*h*NORM]},w=P('Palm2'+s),tp=P('Middle2'+s+'_end');blob(c,(w[0]+tp[0])/2,(w[1]+tp[1])/2,h*.04,col,lw,h*.055)}}};
    lastFace=null;delete oo.lean;delete oo.squash;render(ctx,f,x,y,h,col,oo);const hd=f[I.Head],he=f[I.Head_end],S=h*NORM;return{face:lastFace,head:[x+(hd[0]+he[0])/2*S*(o.flip?-1:1),y+(hd[1]+he[1])/2*S+lastHov,hrR*S],tilt:Math.atan2(he[0]-hd[0],-(he[1]-hd[1]))}}
  window.BuddyNoodle={ok:true,eyesA:1,get face(){return lastFace},SHAPES:Object.entries(SHAPES).map(([k,v])=>[k,v.n]),clips:Object.keys(D.clips),dur:n=>D.clips[n]?D.clips[n].n/D.clips[n].fps:0,draw,drawPose,act,impulse,acts:Object.keys(ACTS),add:o=>Object.assign(ACTS,o),headFrac};
})();
