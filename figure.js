/* BuddyFigure: customizable line-art full-body figure for the desk buddy.
   Shared by the personalization app and the simulator. Owned by the personalization-app thread.
   Drawn as outlines only, in the buddy's main colour, on the black screen. Coordinates: 466x466 screen space.
   Figure is about 170px tall at scale 1, feet at groundY. Needs look.js (BuddyLook) loaded first for eyes.
   draw(ctx, fig, x, groundY, scale, {col, eyeStyle, col2, t (seconds), walk, flip, pose:'stand'|'sleep'|'sit' (seatH px above ground, default 40; feetUp raises legs), happy, bg,
     arms:[left,right] radians from hanging (0 down, ~2.6 up), lean (radians, pivot at feet), squash (1 normal), mouth:'open'|'o'|'flat', extra (accessory override), alpha}) */
(function(){
const TAU=Math.PI*2;
const PARTS={
 kind:['דמות',[['person','אדם'],['cat','חתול'],['dog','כלב'],['bear','דוב'],['monkey','קוף'],['bird','ציפור'],['ghost','רוח רפאים'],['blob','בלוב'],['robot','רובוט קופסה'],['robot2','רובוט עגול'],['robot3','רובוט מסך']]],
 face:['פה',[['grin','צחוק'],['smile','חיוך'],['smirk','חיוך שובב'],['cat','פה של חתול'],['o','או'],['tongue','לשון בחוץ']]],
 extra:['אביזר',[['none','בלי'],['bow','פפיון'],['scarf','צעיף'],['collar','קולר'],['hat','כובע צילינדר'],['crown','כתר'],['party','כובע מסיבה'],['glasses','משקפיים'],['phones','אוזניות'],['flower','פרח'],['cap','כובע מצחייה'],['cape','גלימה']]],
 pattern:['דוגמה על הגוף',[['none','בלי'],['belly','בטן'],['heart','לב'],['stripes','פסים'],['spots','נקודות'],['star','כוכב']]],
 line:['סגנון קו',[['neon','ניאון זוהר'],['clean','נקי'],['bold','עבה'],['double','כפול']]]};
const PRESETS={
 person:{kind:'person',face:'grin',extra:'none',pattern:'none',line:'neon'},
 cat:{kind:'cat',face:'cat',extra:'none',pattern:'none',line:'neon'},
 dog:{kind:'dog',face:'tongue',extra:'collar',pattern:'none',line:'neon'},
 bear:{kind:'bear',face:'grin',extra:'none',pattern:'belly',line:'neon'},
 monkey:{kind:'monkey',face:'smirk',extra:'none',pattern:'none',line:'neon'},
 bird:{kind:'bird',face:'grin',extra:'none',pattern:'belly',line:'neon'},
 ghost:{kind:'ghost',face:'o',extra:'none',pattern:'none',line:'neon'},
 blob:{kind:'blob',face:'tongue',extra:'party',pattern:'spots',line:'neon'},
 robot1:{kind:'robot',face:'smile',extra:'none',pattern:'star',line:'neon'},
 robot2:{kind:'robot2',face:'grin',extra:'none',pattern:'none',line:'neon'},
 robot3:{kind:'robot3',face:'smirk',extra:'none',pattern:'none',line:'neon'}};
const PRESET_NAMES={person:'אדם',cat:'חתול',dog:'כלב',bear:'דוב',monkey:'קוף',bird:'ציפור',ghost:'רוח',blob:'בלוב',robot1:'רובוט קופסה',robot2:'רובוט עגול',robot3:'רובוט מסך'};
const preset=k=>({...(PRESETS[k]||PRESETS[{robot:'robot1'}[k]]||PRESETS.cat)});
function random(){const f={};for(const k in PARTS){const o=PARTS[k][1];f[k]=o[Math.floor(Math.random()*o.length)][0]}if(Math.random()<.7)f.line='neon';if(Math.random()<.5)f.extra='none';if(Math.random()<.5)f.pattern='none';return f}
/* follow-through (opt-in: pass o.key, needs motion.js): arms chase their pose on a spring, and the tail, dog ears and scarf swing after the
   body has turned or leaned. State is kept per key; without a key the drawing stays stateless as before. */
const RIG=new Map();
function rigOf(o,x,t){const M=window.BuddyMotion;if(!M||!o.key)return null;const n=performance.now()/1000;let r=RIG.get(o.key);if(!r||n-r.at>.35){r={at:n,x,lean:o.lean||0,arm:{},sw:M.spring(90,6),swT:0};RIG.set(o.key,r)}
 const dt=M.clampDt(n-r.at);if(dt){const vx=(x-r.x)/dt*(o.flip?-1:1),vl=((o.lean||0)-r.lean)/dt;r.x=x;r.lean=o.lean||0;r.swT=M.cl(-vx/900-vl*.12,-.6,.6)}r.at=n;r.dt=dt;r.sw.step(r.swT,dt);
 r.armTo=(sd,a)=>{const s=r.arm[sd]||(r.arm[sd]=M.spring(210,15,a));return s.step(a,dt)};return r}
/* older saved figures (part-based) map to the closest kind */
function kindOf(f){if(f.kind&&PARTS.kind[1].some(k=>k[0]===f.kind))return f.kind;if(f.body==='ghost')return'ghost';
 return{cat:'cat',fox:'cat',dog:'dog',bear:'bear',mouse:'bear',bunny:'bear',monkey:'monkey',antenna:f.head==='tv'?'robot3':f.legs==='float'?'robot2':'robot',horns:'blob',leaf:'blob'}[f.ears]||'cat'}

function draw(c,fig,x,y,s,o={}){
 fig=Object.assign({face:'grin',extra:'none',pattern:'none',line:'neon'},fig||{});const K=kindOf(fig);if(o.extra)fig={...fig,extra:o.extra};
 const col=o.col||'#9ff3e1',bg=o.bg||'#000',t=o.t??performance.now()/1000,sleep=o.pose==='sleep',sit=o.pose==='sit',run=o.pose==='run',walk=!!o.walk||run,happy=!!o.happy,seatH=o.seatH??40;
 const robot=K.startsWith('robot'),floaty=K==='ghost'||K==='robot2',bird=K==='bird';
 const LW={neon:3.6,clean:3.4,bold:5,double:6}[fig.line]||3.6;
 const ph=t*(run?13:8),sw=walk?Math.sin(ph):0;
 /* rig */
 const legL=bird?24:K==='blob'?16:robot?22:26,hipW=bird?7:K==='blob'?12:10;
 const BD={person:[19,24],cat:[21,23],dog:[22,23],bear:[24,25],monkey:[21,23],bird:[27,30],ghost:[25,30],blob:[30,27],robot:[22,22],robot2:[20,22],robot3:[17,24]}[K];
 const HR={person:25,cat:27,dog:27,bear:27,monkey:26,bird:0,ghost:0,blob:0,robot:26,robot2:25,robot3:26}[K];
 const [bw,bh]=BD,hover=floaty&&!sit?10+Math.sin(t*2.4)*4:0,bob=walk?-Math.abs(Math.cos(ph))*(run?6:3):0;
 const hipY=sit?-seatH:-(floaty?0:legL+4)-hover+bob,by=hipY-bh*.7,shY=by-bh*.45,hy=HR?by-bh-HR*.72:by-bh*.2;
 const rig=rigOf(o,x,t),swing=rig?rig.sw.x:0;
 c.save();c.translate(x,y);c.scale(s*(o.flip?-1:1),s);
 const lean=(o.lean||0)+(run?.18:0);if(lean)c.rotate(lean);if(o.squash&&o.squash!==1)c.scale(1+(1-o.squash)*.5,o.squash);if(o.alpha!=null)c.globalAlpha*=o.alpha;
 c.lineJoin='round';c.lineCap='round';
 const glow=(b=6)=>{if(fig.line==='neon'){c.shadowColor=col;c.shadowBlur=b}else c.shadowBlur=0};
 const S=(p,w=LW)=>{c.save();c.beginPath();p();c.fillStyle=bg;c.shadowBlur=0;c.fill();c.strokeStyle=col;c.lineWidth=w;glow();c.stroke();if(fig.line==='double'){c.shadowBlur=0;c.strokeStyle=bg;c.lineWidth=w*.4;c.stroke()}c.restore()};
 const L=(p,w=LW)=>{c.save();c.beginPath();p();c.strokeStyle=col;c.lineWidth=w;glow();c.stroke();c.restore()};
 const F=(p,a=1)=>{c.save();c.globalAlpha*=a;c.beginPath();p();c.fillStyle=col;glow(4);c.fill();c.restore()};
 const E=(X,Y,a,b,r=0)=>()=>c.ellipse(X,Y,Math.max(.4,a),Math.max(.4,b),r,0,TAU);
 const RR=(X,Y,w,h,r)=>()=>{r=Math.min(r,Math.abs(w)/2,Math.abs(h)/2);c.roundRect?c.roundRect(X,Y,w,h,r):c.rect(X,Y,w,h)};
 /* a limb: noodle with a soft bend, from root at angle a (0 = straight down, + = outward for side sd) */
 const limb=(rx,ry,a,len,sd,bend,w)=>{const ex=rx+Math.sin(a)*len*sd,ey=ry+Math.cos(a)*len,mx=(rx+ex)/2,my=(ry+ey)/2,nx=-(ey-ry)/len,ny=(ex-rx)/len;
  L(()=>{c.moveTo(rx,ry);c.quadraticCurveTo(mx+nx*bend*sd,my+ny*bend*sd,ex,ey)},w||LW);return[ex,ey]};
 /* ---------- legs ---------- */
 const feet=[];
 if(!floaty){
  if(sit&&o.feetUp){for(const sd of[-1,1]){const p=limb(sd*hipW,hipY,2.1,legL*.95,sd,-3);feet.push([p,sd,-.9])}}
  else if(sit){for(const sd of[-1,1]){const p=limb(sd*hipW,hipY+2,sd*Math.sin(t*2+sd)*.05,seatH-6,sd,2);feet.push([p,sd,0])}}
  else for(const sd of[-1,1]){const a=walk?sd*sw*(run?.75:.4):.06,p=limb(sd*hipW,hipY,a,legL,sd,run?-4:0);feet.push([p,sd,0])}}
 /* ---------- tail (behind body) ---------- */
 const tw=Math.sin(t*(K==='dog'?9:2))*(K==='dog'?.35:.12);
 const _AR=Array.isArray(o.arms)?o.arms:null,upL=_AR?(_AR[0]||0)>1.2:false,upR=_AR?(_AR[1]||0)>1.2:(!walk&&happy&&!o.hold),tSd=upR&&!upL?-1:1,tTuck=upL&&upR?.9:0;
 c.save();c.translate(tSd*bw*.7,by+bh*(tTuck?.5:.35));c.scale(tSd,1);c.rotate(tw+tTuck+swing*tSd*.9);
 ({cat:()=>L(()=>{c.moveTo(0,0);c.bezierCurveTo(22,4,30,-14,22,-30);c.quadraticCurveTo(18,-40,26,-44)}),
   dog:()=>L(()=>{c.moveTo(0,0);c.quadraticCurveTo(14,-2,16,-18)}),
   monkey:()=>L(()=>{c.moveTo(0,0);c.bezierCurveTo(22,6,32,-12,26,-26);c.bezierCurveTo(22,-36,10,-32,14,-24)}),
   bear:()=>S(E(2,2,5,5)),
   bird:()=>S(()=>{c.moveTo(-2,-2);c.lineTo(18,-12);c.lineTo(14,0);c.lineTo(20,8);c.closePath()}),
   robot:()=>{},robot2:()=>{},robot3:()=>{},person:()=>{},ghost:()=>{},blob:()=>{}}[K]||(()=>{}))();
 c.restore();
 /* ---------- feet / shoes over leg ends ---------- */
 for(const[[fx,fy],sd,up]of feet){if(bird){L(()=>{for(const d of[-.5,0,.5]){c.moveTo(fx,fy);c.lineTo(fx+Math.sin(d+sd*.3)*9,fy+Math.cos(d)*4+1)}},3);continue}
  if(robot)S(RR(fx-9+sd*2,fy-5,18,9,3));else if(up)S(E(fx+sd*2,fy-3,5,7.5,sd*.6));else L(()=>{c.moveTo(fx-sd*2,fy);c.quadraticCurveTo(fx+sd*4,fy+.5,fx+sd*9,fy-1.5)},LW+1.6)}
 if(!sit&&!floaty){c.save();c.globalAlpha*=.25;L(()=>{c.moveTo(-26,1);c.lineTo(26,1)},2.4);c.restore()}
 if(floaty&&!sit){c.save();c.globalAlpha*=.3;L(E(0,1,18,2.4),2.4);c.restore();if(K==='robot2'){const fl=6+Math.sin(t*20)*2;F(()=>{c.moveTo(-5,hipY+bh*.45);c.quadraticCurveTo(0,hipY+bh*.45+fl*2,5,hipY+bh*.45)},.8)}}
 /* ---------- body ---------- */
 const wob=K==='blob'?(i)=>Math.sin(t*3+i*1.7)*1.6:()=>0;
 ({personX:()=>S(()=>{c.moveTo(-bw*.62,by-bh);c.lineTo(bw*.62,by-bh);c.quadraticCurveTo(bw,by-bh,bw,by-bh*.3);c.lineTo(bw*.92,by+bh*.75);c.quadraticCurveTo(bw*.9,by+bh,bw*.6,by+bh);c.lineTo(-bw*.6,by+bh);c.quadraticCurveTo(-bw*.9,by+bh,-bw*.92,by+bh*.75);c.lineTo(-bw,by-bh*.3);c.quadraticCurveTo(-bw,by-bh,-bw*.62,by-bh)}),
   robot:()=>S(RR(-bw,by-bh,bw*2,bh*2,6)),robot3:()=>S(RR(-bw,by-bh,bw*2,bh*2,bw*.6)),
   robot2:()=>S(()=>{c.moveTo(-bw,by-bh*.6);c.quadraticCurveTo(-bw,by-bh,0,by-bh);c.quadraticCurveTo(bw,by-bh,bw,by-bh*.6);c.quadraticCurveTo(bw*.9,by+bh,0,by+bh);c.quadraticCurveTo(-bw*.9,by+bh,-bw,by-bh*.6)}),
   ghost:()=>S(()=>{const top=by-bh*2.1;c.moveTo(-bw,by+bh*.7);c.lineTo(-bw,top+bw);c.arc(0,top+bw,bw,Math.PI,0);c.lineTo(bw,by+bh*.7);const n=3,st=bw*2/n;for(let i=0;i<n;i++){const x0=bw-i*st,w2=Math.sin(t*5+i)*3;c.quadraticCurveTo(x0-st/2,by+bh*1.15+w2,x0-st,by+bh*.7)}c.closePath()}),
   blob:()=>S(()=>{const n=8,pts=[];for(let i=0;i<n;i++){const a=i/n*TAU-Math.PI/2,rx=bw+wob(i)*1.2,ry=bh*1.45+wob(i+3);pts.push([Math.cos(a)*rx,by-bh*.55+Math.sin(a)*ry*(Math.sin(a)>0?.78:1)])}
     c.moveTo((pts[0][0]+pts[1][0])/2,(pts[0][1]+pts[1][1])/2);for(let i=1;i<=n;i++){const p=pts[i%n],q=pts[(i+1)%n];c.quadraticCurveTo(p[0],p[1],(p[0]+q[0])/2,(p[1]+q[1])/2)}c.closePath()}),
   bird:()=>S(()=>{c.ellipse(0,by-bh*.35,bw,bh*1.25,0,0,TAU)})}[K]||(()=>S(()=>{c.moveTo(0,by-bh);c.bezierCurveTo(bw*.95,by-bh,bw*1.05,by+bh*.2,bw*.9,by+bh*.65);c.quadraticCurveTo(bw*.8,by+bh,0,by+bh);c.quadraticCurveTo(-bw*.8,by+bh,-bw*.9,by+bh*.65);c.bezierCurveTo(-bw*1.05,by+bh*.2,-bw*.95,by-bh,0,by-bh)})))();
 /* body markings */
 const bcy=K==='bird'?by:by+bh*.15;
 ({belly:()=>L(E(0,bcy+bh*.15,bw*.5,bh*.55),2.6),heart:()=>F(()=>{const s2=12,yy=bcy;c.moveTo(0,yy+s2*.35);c.bezierCurveTo(-s2*.7,yy-s2*.1,-s2*.35,yy-s2*.65,0,yy-s2*.25);c.bezierCurveTo(s2*.35,yy-s2*.65,s2*.7,yy-s2*.1,0,yy+s2*.35)},.9),
   stripes:()=>{for(const dy of[-6,2,10])L(()=>{c.moveTo(-bw*.75,bcy+dy);c.quadraticCurveTo(0,bcy+dy+3,bw*.75,bcy+dy)},2.2)},
   spots:()=>{F(E(-bw*.35,bcy-2,3.4,3.4),.9);F(E(bw*.3,bcy+8,2.6,2.6),.9);F(E(bw*.05,bcy-12,2,2),.9)},
   star:()=>F(()=>{for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,r=i%2?4:9;c.lineTo(Math.cos(a)*r,bcy+Math.sin(a)*r)}c.closePath()},.9),none:()=>{}}[fig.pattern]||(()=>{}))();
 if(fig.extra==='cape'){const fl=Math.sin(t*3)*3;S(()=>{c.moveTo(-bw*.7,shY-4);c.quadraticCurveTo(-bw*1.4,by+bh*.4,-bw*1.2+fl,by+bh*1.1);c.lineTo(-bw*.6,by+bh*.8);c.closePath()})}
 /* ---------- head ---------- */
 const HP=(w,h)=>()=>{c.moveTo(0,hy-h);c.bezierCurveTo(w*.6,hy-h,w,hy-h*.6,w*1.0,hy-h*.02);c.bezierCurveTo(w,hy+h*.62,w*.62,hy+h,0,hy+h);c.bezierCurveTo(-w*.62,hy+h,-w,hy+h*.62,-w,hy-h*.02);c.bezierCurveTo(-w,hy-h*.6,-w*.6,hy-h,0,hy-h);c.closePath()};
 const hx=0,er=HR;
 if(HR){
  /* ears behind */
  ({cat:()=>{},
    bear:()=>{for(const sd of[-1,1])S(E(sd*er*.72,hy-er*.78,er*.32,er*.32))},
    monkey:()=>{for(const sd of[-1,1])S(E(sd*er*1.02,hy+er*.05,er*.3,er*.34))},
    robot:()=>{L(()=>{c.moveTo(0,hy-er*.9);c.lineTo(0,hy-er*1.35)},3);S(E(0,hy-er*1.45,4,4));for(const sd of[-1,1])S(RR(sd*er*1.02-4,hy-8,8,16,3))},
    robot2:()=>{for(const sd of[-1,1]){L(()=>{c.moveTo(sd*er*.45,hy-er*.85);c.lineTo(sd*er*.7,hy-er*1.35)},3);S(E(sd*er*.72,hy-er*1.42,3.5,3.5))}},
    robot3:()=>{for(const sd of[-1,1])L(()=>{c.moveTo(sd*er*.3,hy-er*.82);c.lineTo(sd*er*.55,hy-er*1.2)},3)}}[K]||(()=>{}))();
  ({robot:()=>S(RR(-er*1.02,hy-er*.88,er*2.04,er*1.76,8)),robot3:()=>{S(RR(-er*1.1,hy-er*.82,er*2.2,er*1.64,9));L(RR(-er*.88,hy-er*.62,er*1.76,er*1.24,5),2.4)},
    robot2:()=>{S(E(0,hy,er,er*.95));L(()=>{c.moveTo(-er*.95,hy-er*.05);c.lineTo(er*.95,hy-er*.05)},2.4)},
    cat:()=>{S(()=>{const w=er*1.06,h=er*.9,half=sd=>[[sd*w*.18,hy-h*.9,sd*w*.28,hy-h*.94,sd*w*.36,hy-h*.95],[sd*w*.52,hy-h*1.1,sd*w*.68,hy-h*1.32,sd*w*.8,hy-h*1.4],[sd*w*.92,hy-h*1.2,sd*w*1.0,hy-h*.75,sd*w*1.0,hy-h*.4],[sd*w*1.08,hy-h*.05,sd*w*1.1,hy+h*.25,sd*w*.98,hy+h*.45],[sd*w*.8,hy+h*.95,sd*w*.4,hy+h,0,hy+h]];const R=half(1),Lf=half(-1);c.moveTo(0,hy-h*.88);R.forEach(q=>c.bezierCurveTo(...q));const pts=[[0,hy-h*.88],...Lf.map(q=>[q[4],q[5]])];for(let i=Lf.length-1;i>=0;i--){const q=Lf[i],p=pts[i];c.bezierCurveTo(q[2],q[3],q[0],q[1],p[0],p[1])}c.closePath()})},
    person:()=>S(HP(er*.9,er))}[K]||(()=>S(HP(er,er*.94))))();
  if(K==='person'){S(()=>{c.moveTo(-er*.95,hy-er*.05);c.bezierCurveTo(-er*1.05,hy-er*1.25,er*.9,hy-er*1.4,er*.97,hy-er*.12);c.bezierCurveTo(er*.7,hy-er*.5,er*.1,hy-er*.75,-er*.35,hy-er*.42);c.quadraticCurveTo(-er*.75,hy-er*.3,-er*.95,hy-er*.05)})}
  if(K==='dog')for(const sd of[-1,1]){const fl=Math.sin(t*3+sd)*.06;c.save();c.translate(sd*er*.78,hy-er*.72);c.rotate(-sd*(.12+fl)+swing*.7);S(()=>{c.moveTo(-sd*3,0);c.bezierCurveTo(sd*16,-6,sd*20,22,sd*11,34);c.bezierCurveTo(sd*4,40,-sd*6,26,-sd*3,0)});c.restore()}
  if(K==='bear'||K==='dog'||K==='monkey')L(()=>{K==='monkey'?(c.moveTo(0,hy-er*.38),c.bezierCurveTo(er*.95,hy-er*.75,er*.95,hy+er*.85,0,hy+er*.82),c.bezierCurveTo(-er*.95,hy+er*.85,-er*.95,hy-er*.75,0,hy-er*.38)):c.ellipse(0,hy+er*.38,er*.42,er*.3,0,0,TAU)},2.4);
 }
 /* ---------- face ---------- */
 const fy=HR?hy+(K==='bird'?0:er*.02):by-bh*(K==='bird'?.9:K==='ghost'?1.3:.95),fx=K==='bird'?0:0,esp=HR?er*.38:K==='bird'?bw*.36:bw*.34;
 const BL=window.BuddyLook,SMALL={pixel:'square',led:'round',crt:'square',fly:'round',spider:'round',scanner:'visor',lash:'soft',button:'round'},st=SMALL[o.eyeStyle]||o.eyeStyle||'soft',blink=((t*.8+.3)%3.6)<.11;
 const lay=BL?BL.eyeLayout(st):[[-86,0,1],[86,0,1]],ly=BL?BL.layout(st):{w:1,h:1},k=esp/86;
 const gzx=walk?(o.flip?-1:1)*.15:Math.sin(t*.7)*.12;
 c.save();glow(4);
 for(const[dx,dy,sc]of lay){const ex=dx*k+gzx*4,eyy=fy+dy*k,w=Math.min(96*ly.w*sc*k*1.05,lay.length===1?34:14),h=Math.min(118*ly.h*sc*k*1.05,lay.length===1?26:17),sd=dx<0?-1:1;
  if(sleep||blink){L(()=>{c.moveTo(ex-w*.45,eyy);c.quadraticCurveTo(ex,eyy+4,ex+w*.45,eyy)},3);continue}
  if(happy&&!run){L(()=>{c.moveTo(ex-w*.45,eyy+2);c.quadraticCurveTo(ex,eyy-6,ex+w*.45,eyy+2)},3.2);continue}
  if(BL)BL.drawEye(c,st,ex,eyy,w,h,Math.min(w,h)*.42,{col,col2:o.col2,side:sd,gx:0,gy:0,t,sparkle:false});else F(E(ex,eyy,w/2,h/2));
  c.save();c.shadowBlur=0;c.fillStyle=bg;c.beginPath();c.arc(ex-w*.16,eyy-h*.2,Math.max(1.6,Math.min(w,h)*.17),0,TAU);c.fill();c.restore()}
 c.restore();
 if(K==='bird'){S(()=>{c.moveTo(-6,fy+5);c.quadraticCurveTo(0,fy+2,6,fy+5);c.quadraticCurveTo(2,fy+14,0,fy+15);c.quadraticCurveTo(-2,fy+14,-6,fy+5)});L(()=>{c.moveTo(-2,by-bh*1.62);c.quadraticCurveTo(0,by-bh*1.9,5,by-bh*1.95)},3)}
 const my=fy+(HR?er*.4:12),mo=o.mouth||(sleep?'flat':null);
 if(K==='cat'||K==='dog'||K==='bear')F(()=>{c.moveTo(-3.5,my-6.5);c.quadraticCurveTo(0,my-8,3.5,my-6.5);c.quadraticCurveTo(0,my-1.5,-3.5,my-6.5)});
 if(K!=='bird'){
  if(mo==='open')S(E(0,my+2,5,5));else if(mo==='o')L(E(0,my+1,2.8,3.4),2.8);else if(mo==='flat')L(()=>{c.moveTo(-5,my);c.lineTo(5,my)},2.8);else
  ({grin:()=>S(()=>{c.moveTo(-7,my-1);c.quadraticCurveTo(0,my+10,7,my-1);c.closePath()},2.8),
    smile:()=>L(()=>{c.moveTo(-6,my-1);c.quadraticCurveTo(0,my+6,6,my-1)},2.8),
    smirk:()=>L(()=>{c.moveTo(-6,my+1);c.quadraticCurveTo(1,my+5,7,my-3)},2.8),
    cat:()=>L(()=>{c.moveTo(-6,my-1);c.quadraticCurveTo(-3,my+4,0,my);c.quadraticCurveTo(3,my+4,6,my-1)},2.6),
    o:()=>L(E(0,my+1,2.8,3.4),2.8),
    tongue:()=>{L(()=>{c.moveTo(-7,my-1);c.quadraticCurveTo(0,my+5,7,my-1)},2.8);S(()=>{c.moveTo(-3,my+2.5);c.lineTo(-3,my+7);c.arc(0,my+7,3,Math.PI,0,true);c.lineTo(3,my+2.5)},2.4)}}[fig.face]||(()=>{}))()}
 /* ---------- head accessories ---------- */
 const R2=HR||bw,top=HR?hy-R2*(K==='person'?1.02:.95):by-bh*(K==='ghost'?2.1:K==='bird'?1.6:1.85),hcx=0;
 const RP=(pts,r)=>()=>{const n=pts.length;c.moveTo((pts[0][0]+pts[n-1][0])/2,(pts[0][1]+pts[n-1][1])/2);for(let i=0;i<n;i++){const p=pts[i],q=pts[(i+1)%n];c.arcTo(p[0],p[1],q[0],q[1],r)}c.closePath()};
 ({bow:()=>{c.save();c.translate(R2*.55,top+R2*.25);c.rotate(.3);S(RP([[0,0],[-11,-7],[-11,7]],3));S(RP([[0,0],[11,-7],[11,7]],3));F(E(0,0,3,3));c.restore()},
   hat:()=>{S(RP([[-R2*.42,top+3],[-R2*.38,top-24],[R2*.38,top-24],[R2*.42,top+3]],4));L(()=>{c.moveTo(-R2*.72,top+3);c.lineTo(R2*.72,top+3)},4.4)},
   crown:()=>S(RP([[-R2*.42,top+4],[-R2*.46,top-13],[-R2*.2,top-4],[0,top-16],[R2*.2,top-4],[R2*.46,top-13],[R2*.42,top+4]],2.5)),
   party:()=>{c.save();c.translate(R2*.25,top+5);c.rotate(.25);S(RP([[-10,0],[0,-28],[10,0]],2.5));F(E(0,-31,3.5,3.5));c.restore()},
   glasses:()=>{for(const sd of[-1,1])L(E(sd*esp,fy,10,9),2.6);L(()=>{c.moveTo(-esp+10,fy);c.lineTo(esp-10,fy)},2.6)},
   phones:()=>{const hr=HR||bw;L(()=>c.ellipse(0,HR?hy:fy,hr+4,hr+3,0,Math.PI*1.12,Math.PI*1.88),3.2);for(const sd of[-1,1])S(E(sd*(hr+2),HR?hy:fy,6,10))},
   flower:()=>{c.save();c.translate(-R2*.6,top+R2*.25);for(let i=0;i<5;i++){const a=i/5*TAU;S(E(Math.cos(a)*5.5,Math.sin(a)*5.5,4,4),2.6)}F(E(0,0,2.6,2.6));c.restore()},
   cap:()=>{S(()=>{c.moveTo(-R2*.9,top+R2*.48);c.bezierCurveTo(-R2*.9,top-R2*.15,R2*.9,top-R2*.15,R2*.9,top+R2*.48);c.closePath()});L(()=>{c.moveTo(R2*.85,top+R2*.48);c.lineTo(R2*1.45,top+R2*.5)},4.4)},
   scarf:()=>{L(()=>{c.moveTo(-bw*.8,shY-2);c.quadraticCurveTo(0,shY+5,bw*.8,shY-2)},6);L(()=>{c.moveTo(bw*.35,shY+1);c.quadraticCurveTo(bw*.45,shY+12,bw*.3+Math.sin(t*3)*2+swing*14,shY+20)},5)},
   collar:()=>{L(()=>{c.moveTo(-bw*.7,by-bh+2);c.quadraticCurveTo(0,by-bh+8,bw*.7,by-bh+2)},3);F(E(0,by-bh+9,3.2,3.2))},none:()=>{},cape:()=>{}}[fig.extra]||(()=>{}))();
 /* ---------- arms (in front) ---------- */
 const AR=Array.isArray(o.arms)?o.arms:null,wave=Math.sin(t*9)*.35,armL=bird?20:K==='blob'?18:24,shX=bird?bw*.92:K==='ghost'||K==='blob'?bw*.92:bw*.9,shYY=bird?by-bh*.2:K==='ghost'?by-bh*.55:K==='blob'?by-bh*.2:shY+3;
 for(const sd of[-1,1]){let a=AR?(AR[sd<0?0:1]||0):walk?(-sd*sw*(run?.9:.45)+.25):(sd>0&&happy?2.5+wave:.28+Math.sin(t*1.6+sd)*.04);
  if(sd>0&&o.hold&&!AR)a=1.15;
  if(rig)a=rig.armTo(sd,a);
  if(bird){c.save();c.translate(sd*shX,shYY);c.rotate(-sd*(a-.2));S(()=>{c.moveTo(0,-2);c.bezierCurveTo(sd*6,6,sd*8,18,sd*2,24);c.bezierCurveTo(-sd*2,18,-sd*3,8,0,-2)});c.restore();continue}
  const up=a>1.2&&!(sd>0&&o.hold&&!AR),bend=sd>0&&o.hold&&!AR?-9:up?3:5,[hx2,hy2]=limb(sd*shX,shYY,a,up?armL*1.38:armL,sd,bend,up?LW+1.4:LW);
  if(up&&!robot)S(E(hx2,hy2,4.6,4.6),LW);
  if(robot)L(()=>{c.arc(hx2,hy2+2,5,-Math.PI*.1+(sd>0?0:0),Math.PI*1.1,true)},3);else if(sd>0&&o.hold)S(E(hx2,hy2,3.6,3.6),3);
  if(sd>0&&o.hold){c.save();c.translate(hx2,hy2);
   ({cup:()=>{S(RR(-7,-18,14,16,3),3);L(()=>c.arc(8,-10,4,-Math.PI/2,Math.PI/2),2.6);for(const dx of[-3,3]){const w3=Math.sin(t*3+dx)*2;L(()=>{c.moveTo(dx,-22);c.quadraticCurveTo(dx+w3,-27,dx,-32)},2)}},
     phone:()=>{S(RR(-6,-22,12,20,3),3);F(E(0,-6,1.4,1.4))},
     paper:()=>{S(RR(-14,-26,24,28,2),2.6);for(const yy of[-20,-14,-8])L(()=>{c.moveTo(-10,yy);c.lineTo(6,yy)},1.8)}}[o.hold]||(()=>{}))();c.restore()}}
 if(sleep){c.save();c.fillStyle=col;c.font='600 15px Rubik,system-ui';c.textAlign='center';for(let i=0;i<3;i++){const p=(t*.4+i/3)%1;c.globalAlpha=Math.sin(p*Math.PI)*.9;c.save();c.translate((HR||bw)*.8+p*20,(HR?hy-HR:by-bh*1.8)-p*26);c.scale(o.flip?-1:1,1);c.fillText('z',0,0);c.restore()}c.restore()}
 c.restore()}

/* ---------- holidays (Hebrew calendar via Intl, no network) ----------
   HOLIDAYS: [id, Hebrew name, what the buddy does]. holidayOn(date) -> id or null.
   drawSufganiya(ctx,x,y,r,bites), drawMouth(ctx,kind,cx,cy,w,col,t,alpha) kinds smile|grin|o|cat|tongue|wavy.
   drawHoliday(ctx, id, t(seconds), col): overlay (top band only, y<160, never on the eyes except the Purim mask) in 466x466 screen space for the eyes view (eyes at y~233, x~147/319). */
const HOLIDAYS=[['purim','פורים','שם מסכה על העיניים'],['hanukkah','חנוכה','סביבון מסתובב ונרות'],['roshhashana','ראש השנה','תפוח ודבש'],['sukkot','סוכות','קישוטי סוכה'],
 ['tubishvat','ט״ו בשבט','עלים ופירות'],['pesach','פסח','מצה וכובע'],['independence','יום העצמאות','דגל וזיקוקים'],['shavuot','שבועות','זר פרחים'],['newyear','השנה האזרחית','זיקוקים בחצות']];
function holidayOn(d=new Date()){let m='',day=0;try{for(const p of new Intl.DateTimeFormat('en-u-ca-hebrew',{month:'long',day:'numeric'}).formatToParts(d)){if(p.type==='month')m=p.value;if(p.type==='day')day=+p.value}}catch(e){return null}
 const g=(d.getMonth()+1)*100+d.getDate();if(g===1231||g===101)return'newyear';
 if(m==='Tishri'&&day<=2)return'roshhashana';if(m==='Tishri'&&day>=15&&day<=21)return'sukkot';
 if((m==='Kislev'&&day>=25)||(m==='Tevet'&&day<=2))return'hanukkah';if(m==='Shevat'&&day===15)return'tubishvat';
 if((m==='Adar'||m==='Adar II')&&day>=13&&day<=15)return'purim';if(m==='Nisan'&&day>=15&&day<=21)return'pesach';
 if(m==='Iyar'&&day>=4&&day<=6)return'independence';if(m==='Sivan'&&day===6)return'shavuot';return null}
let HOFF=null,SOFF=null;
/* sufganiya with bites cut only from the doughnut (offscreen), so nothing behind it is erased. bites 0-3 */
function drawSufganiya(c,x,y,r,bites=0){if(!SOFF){SOFF=document.createElement('canvas')}const S2=Math.ceil(r*3)*2;SOFF.width=SOFF.height=S2;const o=SOFF.getContext('2d'),m=S2/2;
 o.fillStyle='#d9913f';o.beginPath();o.ellipse(m,m+r*.15,r,r*.82,0,0,TAU);o.fill();o.fillStyle='#fff';o.beginPath();o.ellipse(m,m-r*.18,r*.8,r*.42,0,0,TAU);o.fill();
 o.fillStyle='#e0245e';o.beginPath();o.arc(m,m-r*.42,r*.22,0,TAU);o.fill();
 o.globalCompositeOperation='destination-out';const B=[[.95,-.25],[1.05,.3],[.7,.85]];for(let i=0;i<Math.min(3,bites);i++){const[bx,by]=B[i];for(const k of[-.22,0,.22]){o.beginPath();o.arc(m+bx*r,m+(by+k)*r,r*.26,0,TAU);o.fill()}}
 o.globalCompositeOperation='source-over';c.drawImage(SOFF,x-m,y-m)}
/* mouth for the eyes view, 466 space. kind: smile|grin|o|cat|tongue|wavy. a (0..1) lets it fade in/out */
function drawMouth(c,kind,cx,cy,w,col,t=0,a=1){if(!kind||a<=0)return;c.save();c.globalAlpha*=Math.min(1,a);c.strokeStyle=col;c.fillStyle=col;c.lineWidth=Math.max(5,w*.09);c.lineCap='round';c.lineJoin='round';c.shadowColor=col;c.shadowBlur=10;const h=w*.5;
 if(kind==='smile'){c.beginPath();c.moveTo(cx-h,cy-h*.18);c.quadraticCurveTo(cx,cy+h*.55,cx+h,cy-h*.18);c.stroke()}
 else if(kind==='grin'){c.beginPath();c.moveTo(cx-h,cy-h*.3);c.quadraticCurveTo(cx,cy-h*.1,cx+h,cy-h*.3);c.quadraticCurveTo(cx+h*.8,cy+h*.75,cx,cy+h*.78);c.quadraticCurveTo(cx-h*.8,cy+h*.75,cx-h,cy-h*.3);c.closePath();c.fill();c.shadowBlur=0;c.fillStyle='#000';c.beginPath();c.ellipse(cx,cy+h*.42,h*.42,h*.2,0,0,TAU);c.fill();c.fillStyle='#ff7aa8';c.beginPath();c.ellipse(cx,cy+h*.5,h*.34,h*.16,0,0,TAU);c.fill()}
 else if(kind==='o'){const s2=1+Math.sin(t*6)*.06;c.beginPath();c.ellipse(cx,cy+h*.1,h*.28*s2,h*.36*s2,0,0,TAU);c.stroke()}
 else if(kind==='cat'){c.beginPath();c.moveTo(cx-h*.7,cy-h*.1);c.quadraticCurveTo(cx-h*.35,cy+h*.45,cx,cy);c.quadraticCurveTo(cx+h*.35,cy+h*.45,cx+h*.7,cy-h*.1);c.stroke()}
 else if(kind==='tongue'){c.beginPath();c.moveTo(cx-h,cy-h*.18);c.quadraticCurveTo(cx,cy+h*.5,cx+h,cy-h*.18);c.stroke();c.fillStyle='#ff7aa8';c.shadowBlur=0;c.beginPath();c.ellipse(cx+h*.25,cy+h*.33,h*.22,h*.3,0,0,TAU);c.fill()}
 else if(kind==='wavy'){c.beginPath();c.moveTo(cx-h*.8,cy);for(let i=1;i<=4;i++)c.quadraticCurveTo(cx-h*.8+(i-.5)*h*.4,cy+(i%2?-1:1)*h*.18,cx-h*.8+i*h*.4,cy);c.stroke()}
 c.restore()}
function drawHoliday(c,id,t,col){c.save();c.lineJoin='round';c.lineCap='round';
 const star=(x,y,r,k)=>{c.beginPath();for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,q=i%2?r*.45:r;c.lineTo(x+Math.cos(a)*q,y+Math.sin(a)*q)}c.closePath();c.fillStyle=k;c.fill()};
 const fw=(x,y,p,k)=>{c.strokeStyle=k;c.globalAlpha=Math.max(0,1-p);c.lineWidth=4;for(let i=0;i<10;i++){const a=i/10*TAU,r1=p*48,r2=p*62;c.beginPath();c.moveTo(x+Math.cos(a)*r1,y+Math.sin(a)*r1);c.lineTo(x+Math.cos(a)*r2,y+Math.sin(a)*r2);c.stroke()}c.globalAlpha=1};
 if(id==='purim'){const main=c;if(!HOFF){HOFF=document.createElement('canvas');HOFF.width=HOFF.height=932}const hx=HOFF.getContext('2d');hx.setTransform(2,0,0,2,0,0);hx.clearRect(0,0,466,466);hx.lineJoin='round';c=hx;c.fillStyle='#d23c7a';c.strokeStyle='#ffd34d';c.lineWidth=5;c.beginPath();c.moveTo(40,215);c.bezierCurveTo(70,140,200,150,233,190);c.bezierCurveTo(266,150,396,140,426,215);c.bezierCurveTo(410,300,300,300,233,262);c.bezierCurveTo(166,300,56,300,40,215);c.closePath();c.fill();c.stroke();
  c.globalCompositeOperation='destination-out';for(const x of[147,319]){c.beginPath();c.ellipse(x,233,52,46,0,0,TAU);c.fill()}c.globalCompositeOperation='source-over';
  c.strokeStyle='#ffd34d';c.lineWidth=4;for(const x of[147,319]){c.beginPath();c.ellipse(x,233,52,46,0,0,TAU);c.stroke()}
  c=main;c.drawImage(HOFF,0,0,466,466);for(let i=0;i<6;i++)star(70+i*65,150+Math.sin(t*2+i)*8,7,['#ffd34d','#79c8ff','#ff9ecf'][i%3])}
 else if(id==='hanukkah'){c.save();c.translate(368,112);c.scale(.62,.62);c.rotate(Math.sin(t*9)*.25);c.fillStyle='#79c8ff';c.beginPath();c.moveTo(-26,-18);c.lineTo(26,-18);c.lineTo(26,10);c.lineTo(0,36);c.lineTo(-26,10);c.closePath();c.fill();c.fillRect(-4,-34,8,18);c.fillStyle='#fff';c.font='700 24px Rubik,system-ui';c.textAlign='center';c.textBaseline='middle';c.fillText('נ',0,-2);c.restore();
  c.strokeStyle='#ffd34d';c.lineWidth=3;c.beginPath();c.moveTo(150,128);c.lineTo(296,128);c.moveTo(223,128);c.lineTo(223,140);c.moveTo(208,140);c.lineTo(238,140);c.stroke();
  for(let i=0;i<9;i++){const x=155+i*17,tall=i===4?34:24,y=126;c.fillStyle=i===4?'#ffd34d':'#79c8ff';c.fillRect(x-3,y-tall,6,tall);c.fillStyle='#ffb347';c.beginPath();c.ellipse(x,y-tall-6+Math.sin(t*12+i),3,6,0,0,TAU);c.fill()}
  drawSufganiya(c,100,120,20,1+Math.floor((t/4)%3))}
 else if(id==='roshhashana'){c.save();c.translate(165,110);c.scale(.75,.75);c.translate(-130,-385);c.fillStyle='#e23b3b';c.beginPath();c.arc(130,385,28,0,TAU);c.fill();c.strokeStyle='#5b3a1a';c.lineWidth=4;c.beginPath();c.moveTo(130,358);c.lineTo(136,342);c.stroke();c.fillStyle='#4caf50';c.beginPath();c.ellipse(148,346,12,6,-.5,0,TAU);c.fill();c.restore();c.save();c.translate(300,112);c.scale(.75,.75);c.translate(-330,-385);
  c.fillStyle='#f2b134';c.beginPath();c.moveTo(310,360);c.lineTo(350,360);c.lineTo(345,410);c.lineTo(315,410);c.closePath();c.fill();const dy=(t*40)%60;c.beginPath();c.ellipse(330,355+dy*.4,5,8,0,0,TAU);c.fill();c.restore()}
 else if(id==='sukkot'){c.strokeStyle='#4caf50';c.lineWidth=4;c.beginPath();c.moveTo(40,80);for(let x=40;x<=426;x+=20)c.quadraticCurveTo(x+10,100+Math.sin(x)*6,x+20,80);c.stroke();for(let i=0;i<7;i++){const x=80+i*52;c.strokeStyle='#ccc';c.lineWidth=2;c.beginPath();c.moveTo(x,85);c.lineTo(x,112+Math.sin(t*2+i)*4);c.stroke();c.fillStyle=['#ff7a6b','#ffd34d','#79c8ff','#ff9ecf'][i%4];c.beginPath();c.arc(x,122+Math.sin(t*2+i)*4,10,0,TAU);c.fill()}}
 else if(id==='tubishvat'){for(let i=0;i<7;i++){const p=(t*.15+i/7)%1,x=120+i*38+Math.sin(t+i)*14,y=40+Math.sin(p*TAU)*14+i%2*50;c.save();c.translate(x,y);c.rotate(t+i);c.fillStyle=i%2?'#7cc46a':'#b6f27a';c.beginPath();c.ellipse(0,0,14,7,0,0,TAU);c.fill();c.restore()}}
 else if(id==='pesach'){c.save();c.translate(233,72);c.rotate(Math.sin(t*1.5)*.06);c.fillStyle='#e8c98a';c.fillRect(-70,-26,140,52);c.fillStyle='#b98d4a';for(let i=0;i<6;i++)for(let j=0;j<3;j++){c.beginPath();c.arc(-55+i*22,-13+j*13,2.5,0,TAU);c.fill()}c.restore()}
 else if(id==='independence'){c.save();c.translate(205,118);c.scale(.75,.75);c.strokeStyle='#ddd';c.lineWidth=4;c.beginPath();c.moveTo(0,40);c.lineTo(0,-50);c.stroke();const w=Math.sin(t*4)*4;c.fillStyle='#fff';c.beginPath();c.moveTo(0,-50);c.lineTo(70,-50+w);c.lineTo(70,-4+w);c.lineTo(0,-4);c.closePath();c.fill();c.fillStyle='#1c5bd8';c.fillRect(2,-45+w/2,66,5);c.fillRect(2,-15+w/2,66,5);c.strokeStyle='#1c5bd8';c.lineWidth=2.5;c.beginPath();c.moveTo(35,-38+w/2);c.lineTo(45,-21+w/2);c.lineTo(25,-21+w/2);c.closePath();c.moveTo(35,-15+w/2);c.lineTo(45,-32+w/2);c.lineTo(25,-32+w/2);c.closePath();c.stroke();c.restore();
  fw(110,115,(t*.7)%1,'#79c8ff');fw(350,105,(t*.7+.5)%1,'#ffffff')}
 else if(id==='shavuot'){for(let i=0;i<7;i++){const a=Math.PI*(1.15+i*.117),x=233+Math.cos(a)*175,y=233+Math.sin(a)*175;c.fillStyle=['#ff9ecf','#ffd34d','#fff'][i%3];for(let k=0;k<5;k++){const b=k/5*TAU+t*.5;c.beginPath();c.arc(x+Math.cos(b)*9,y+Math.sin(b)*9,7,0,TAU);c.fill()}c.fillStyle='#ffb347';c.beginPath();c.arc(x,y,5,0,TAU);c.fill()}}
 else if(id==='newyear'){fw(110,110,(t*.6)%1,'#ffd34d');fw(350,120,(t*.6+.4)%1,'#ff9ecf');fw(240,70,(t*.6+.75)%1,col||'#9ff3e1')}
 c.restore()}
window.BuddyFigure={PARTS,PRESETS,PRESET_NAMES,preset,random,draw,kindOf,HOLIDAYS,holidayOn,drawHoliday,drawSufganiya,drawMouth};
})();
