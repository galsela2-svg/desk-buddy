/* Pikoro's full-body games with what is on the screen (Gal 2026-12-24: 1-30 without 12). Same kind of defs as scenes.js, which loads them (see there for the units).
   Meeting arcs, the white now-dot and the end-of-day dot are the real ones: while he holds one, hide() keeps the ring from drawing it, and it always goes back to its place.
   take(): walks up to a thing on the ring at T[0], has it in his hands from T[1], starts back at T[2], it is home at T[3]. T[0] >= 1.05 and T[3] <= d-1.05, when the layer is fully visible.
   Gal 2026-12-24: only things that are really on the screen, starting from their real place, size and look (clock 32 px, song strip, package icon). No stand-ins: the NEED table in the simulator keeps a game from starting when its thing is not shown.
   real:1 = the layer has no fade, so the thing he takes over from the screen never blinks. When each one happens is decided in the simulator ("situations" block). */
window.BuddyGames=function(H,K){
'use strict';
const{M,W,cl,sm,pl,mix,mix2,ob,damp,pose,st,ln,rr,dot,tx,wd,at,col,say,pick,beep,carton,cloud,flare}=K;
const PI=Math.PI,TAU=PI*2,G={},sin=Math.sin,cos=Math.cos,abs=Math.abs;
/* smooth key frames [[t,v],...] */
const kf=(k,t)=>{if(t<=k[0][0])return k[0][1];for(let i=1;i<k.length;i++)if(t<k[i][0])return mix(k[i-1][1],k[i][1],sm(k[i-1][0],k[i][0],t));return k[k.length-1][1]};
/* a bar: centre x,y, turned r, length len, bent by b radians in all (b>0: the ends go down) */
const pt=(S,s)=>{const b=abs(S.b)<.001?.001:S.b,R=S.len/b,f=s*b,x=R*sin(f),y=R*(1-cos(f)),c=cos(S.r),q=sin(S.r);return[S.x+x*c-y*q,S.y+x*q+y*c]};
const pts=S=>Array.from({length:25},(_,i)=>pt(S,i/24-.5));
const mixS=(a,b,q)=>{const d=Math.atan2(sin(b.r-a.r),cos(b.r-a.r));return{x:mix(a.x,b.x,q),y:mix(a.y,b.y,q),r:a.r+d*q,len:mix(a.len,b.len,q),b:mix(a.b,b.b,q)}};
const bar=(c,P,co,w)=>ln(c,P,co,w||7);
const near=(a,h)=>[cos(a)*104,sin(a)*104+.57*h-140],rim=(a,r)=>[M+cos(a)*r,M+sin(a)*r];
const note=(c,x,y,q,co,s)=>{if(q<=0||q>=1)return;c.save();c.globalAlpha*=sin(q*PI);tx(c,s||'♪',x,y,26,co||col(),{ltr:1});c.restore()};
const stars=(c,C,t,a)=>{if(a<=0)return;const p=C.P(0,-1.04);c.save();c.globalAlpha*=a;for(let i=0;i<3;i++){const q=t*4+i*TAU/3;at(c,p[0]+cos(q)*C.h*.24,p[1]+sin(q)*C.h*.06,q,c=>{for(let k=0;k<2;k++)ln(c,[[-5*cos(k*PI/2),-5*sin(k*PI/2)],[5*cos(k*PI/2),5*sin(k*PI/2)]],W.gold,2.6)})}c.restore()};
/* a meeting arc that fits a game: not over yet, about an hour long */
function arc(past){const L=H.arcs(),f=L.filter(a=>past?a.past:!a.past),A=(f.length?f:L).slice().sort((a,b)=>abs(a.da-.5)-abs(b.da-.5))[0];return A}
const home=a=>{const p=rim(a.mid,a.R);return{x:p[0],y:p[1],r:a.mid+PI/2,len:a.R*a.da,b:a.da}};
/* o: n,d,T, k 'arc'|'now', sc, base(t,C)->[x,y], play(t,C)->bar or dot place, len, gs(t) = where on the bar he holds it, hold = keeps holding, free(t) = 1 while it is out of his hands, act, own = draws it alone */
function take(o){const[g,u,b,p]=o.T,sc=o.sc||.5,isA=o.k==='arc',D={n:o.n,d:o.d,c:o.c,live:1};
 D.start=C=>{if(isA){C.a=arc();C.S0=home(C.a);C.len=Math.max(o.len?o.len[0]:70,Math.min(o.len?o.len[1]:125,C.S0.len));C.ang=C.a.mid;C.co=C.a.c}else{C.ang=H.nowA();C.S0=rim(C.ang,222)}C.sd=cos(C.ang)>=0?1:-1;C.S=C.S0;o.start&&o.start(C)};
 D.hide=t=>t<g||t>=p?null:isA?'m':'now';
 D.at=(t,C)=>{const q=cl(pl(0,g-.15,g+.25,u+.35,t)+pl(b,p-.35,p+.1,o.d-.1,t)),B=o.base?o.base(t,C):[0,-16],N=near(C.ang,135),s=o.scale?o.scale(t):sc;C.nq=q;return{x:mix(B[0],N[0],q),y:mix(B[1],N[1],q),sc:mix(s,.5,q)}};
 D.act=(t,C)=>{const aw=C.aw=sm(g,u,t)*(1-sm(p-.65,p,t)),Q=o.play(t,C);C.S=aw<=0?C.S0:isA?mixS(C.S0,Q,aw):mix2(C.S0,Q,aw);if(isA&&aw<1){const f=sin(aw*PI)*18,h=C.P(0,-.57);C.S.x+=(h[0]>C.S.x?1:-1)*f*.3}
  const q=o.act?o.act(t,C):{},w=o.hold?pl(g-.45,g-.1,p,p+.35,t)*(1-(o.free?o.free(t):0)):cl(pl(g-.45,g-.1,u,u+.3,t)+pl(p-.95,p-.6,p,p+.35,t));
  const gr=isA?pt(C.S,mix(0,o.gs?o.gs(t,C):0,aw)):C.S,r=gr[0]-M,s=gr[1]-M,l=Math.hypot(r,s)||1,k=Math.min(1,208/l),hd=C.U(M+r*k,M+s*k),rs=[C.sd*.37,-.3],m=mix2(q.main||rs,hd,w);
  const n=C.nq;if(n>.05&&q.look===undefined)q.look=C.sd*.7*n;if(n>.05)q.eyeY=mix(q.eyeY||0,sin(C.ang)*.15,n);
  if(C.sd>0){q.L=m;q.R=q.oth}else{q.R=m;q.L=q.oth}return pose(t,q)};
 D.under=(c,t,C)=>{if(o.under)o.under(c,t,C)};
 D.over=(c,t,C)=>{const on=t>=g&&t<p;if(on&&!o.own){if(isA)bar(c,pts(C.S),C.co);else dot(c,C.S[0],C.S[1],mix(5,o.r||5,C.aw),'#fff')}if(o.over)o.over(c,t,C,on)};
 D.ev=[[g*1000+20,()=>beep(620,820,.07)],[p*1000,()=>beep(900,560,.09)],...(o.ev||[])].sort((a,b)=>a[0]-b[0]);return D}

/* ---------- meeting arcs ---------- */
/* 1. draws an arc like a sword and fences with the air */
const swA=t=>kf([[2.2,.2],[2.9,.45],[3.3,.45],[3.5,2.05],[3.9,1.9],[4.15,-.7],[4.5,-.7],[4.7,1.9],[5,1.8],[5.35,1.45],[5.9,1.45],[6.3,.1],[7.1,.1+TAU],[7.7,.1+TAU]],t);
const swH=(t,C)=>{const a=swA(t),th=pl(5.35,5.5,5.75,5.95,t);return[C.sd*(.46+.1*sin(a)+.16*th),-.56-.12*cos(a)]};
G.sword=take({n:'נלחם בחרב',d:10600,T:[1.25,2.1,7.7,9.2],k:'arc',hold:1,len:[86,120],gs:(t,C)=>-.5+14/C.len,
 play:(t,C)=>{const a=swA(t),h=C.P(...swH(t,C)),d=[C.sd*sin(a),-cos(a)],l=C.len/2-14;return{x:h[0]+d[0]*l,y:h[1]+d[1]*l,r:Math.atan2(d[1],d[0]),len:C.len,b:.25*C.sd}},
 act:(t,C)=>{const f=pl(2.7,3,5.9,6.2,t),lu=pl(3.35,3.5,3.8,4,t)+pl(4.55,4.7,5,5.2,t)+1.3*pl(5.35,5.5,5.75,5.95,t);return{oth:f?mix2([-C.sd*.37,-.3],[-C.sd*.4,-.62],f):undefined,lean:C.sd*.13*lu,look:f>.3?C.sd*.85:undefined,eyeH:1-.35*f,mouth:lu>.3?'open':f?'flat':'smile',happy:t>6.1&&t<7.7,hop:.03*lu}},
 over:(c,t,C,on)=>{if(!on||C.aw<.98)return;const l=C.len-14,T=[];for(let i=0;i<8;i++){const a=swA(t-i*.018),h=C.P(...swH(t-i*.018,C));T.push([h[0]+C.sd*sin(a)*l,h[1]-cos(a)*l])}for(let i=0;i<7;i++){const v=Math.hypot(T[i+1][0]-T[i][0],T[i+1][1]-T[i][1]);c.save();c.globalAlpha*=cl(v/14)*(1-i/7)*.7;ln(c,[T[i],T[i+1]],'#fff',5);c.restore()}
  const a=swA(t),h=C.P(...swH(t,C));at(c,h[0]+C.sd*sin(a)*7,h[1]-cos(a)*7,a*C.sd,c=>ln(c,[[-9,0],[9,0]],W.gold,5))},
 ev:[[2700,()=>say(pick(['אן גארד!','מי שם?','הגן על עצמך!']),1300)],[3380,()=>beep(1500,500,.12)],[4030,()=>beep(500,1500,.12)],[4600,()=>beep(1500,500,.12)],[5400,()=>beep(900,1900,.1)],[7150,()=>say(pick(['האוויר הפסיד','ניצחתי. שוב','חרב חדה, פגישה ארוכה']),1900)]]});
/* 2. bow and arrow: the arrow is the white now-dot, which flies round the ring back to its place */
const bwR=(t,C)=>C.sd*(PI/2-.5),bwH=C=>[C.sd*.56,-.68];
G.bow=(()=>{const D=take({d:11600,T:[1.25,2.1,8.3,9.9],k:'arc',hold:1,len:[100,116],gs:()=>0,
 play:(t,C)=>{const h=C.P(...bwH(C)),q=pl(4,5.2,5.4,5.45,t);return{x:h[0],y:h[1],r:bwR(t,C)+.03*damp(t-5.42,60,7),len:C.len,b:1.1+.75*q}},
 start:C=>{C.now=rim(H.nowA(),222);C.na=H.nowA()},
 act:(t,C)=>{const q=pl(4,5.2,5.4,5.45,t),on=pl(2.9,3.5,5.5,5.9,t),h=bwH(C),a=bwR(t,C),dr=[-sin(a),cos(a)],k=mix(.12,.5,q),n=[h[0]+dr[0]*k,h[1]+dr[1]*k];C.nk=C.P(...n);return{oth:on?mix2([-C.sd*.37,-.3],n,on):undefined,front:on>.4?[C.sd>0?'R':'L']:null,look:t>2.6&&t<8.3?C.sd*.7:undefined,eyeY:t>2.6&&t<7.6?-.14:0,eyeH:1-.4*q,mouth:q>.4?'flat':t>5.5&&t<7?'o':t>7?'smile':undefined,happy:t>7.4&&t<8.4,lean:-C.sd*.08*q}},
 over:(c,t,C,on)=>{if(!on)return;const s=cl(sm(1.9,2.4,t)-sm(8.2,8.7,t));if(s>0){const A=pt(C.S,-.5),B=pt(C.S,.5),on2=t>3.3&&t<5.42,m=on2?C.nk:[(A[0]+B[0])/2+6*damp(t-5.42,70,6),(A[1]+B[1])/2];c.save();c.globalAlpha*=s*.85;ln(c,[A,m,B],'#fff',2);c.restore()}
  if(t<2.6||t>7.75)return;const a=bwR(t,C),dir=[sin(a),-cos(a)];let p;if(t<3.4)p=mix2(C.now,C.nk,sm(2.6,3.4,t));else if(t<5.42)p=C.nk;
  else{const n0=C.P(...bwH(C)),e=(t-5.42)/.24;/* leaves the bow, meets the rim, runs along it home */let k=0;while(Math.hypot(n0[0]+dir[0]*k-M,n0[1]+dir[1]*k-M)<222)k+=3;const hit=[n0[0]+dir[0]*k,n0[1]+dir[1]*k],ha=Math.atan2(hit[1]-M,hit[0]-M);if(e<1)p=mix2(C.nk,hit,e);else{let d=C.na-ha;while(d<=.6)d+=TAU;const q=1-Math.pow(1-cl((t-5.66)/2.05),2.2);p=rim(ha+d*q,222);for(let i=1;i<9;i++){const z=rim(ha+d*Math.max(0,q-i*.012*(1-q)*3),222);c.save();c.globalAlpha*=(1-i/9)*.5;dot(c,z[0],z[1],5-i*.4,'#fff');c.restore()}}}
  if(t>3.4&&t<5.7)ln(c,[p,[p[0]+dir[0]*20,p[1]+dir[1]*20]],'#fff',2.4);dot(c,p[0],p[1],5.5,'#fff')},
 ev:[[2600,()=>beep(700,1100,.1)],[4100,()=>beep(260,420,1,.015)],[5430,()=>beep(1600,300,.16)],[7700,()=>{beep(990,1320,.1);say(pick(['בול בזמן!','פגיעה. גם השעה נשארה','היא תמיד חוזרת']),1700)}]]});D.n='יורה בחץ וקשת';const h=D.hide;D.hide=t=>{const m=h(t);return t>=2.6&&t<7.75?'m now':m};return D})();
/* 3. the arc becomes a slide: up to the top, down, and again */
const SLD=C=>({x:M+C.sd*4,y:M+34,r:C.sd*.62,len:250,b:-1});
const slS=t=>t<3.4?null:t<5?-.46+.92*Math.pow(cl((t-3.6)/1.3),1.9):t<6.4?null:-.46+.92*Math.pow(cl((t-6.6)/1),1.9);
G.slide=(()=>{const top=C=>pt(SLD(C),-.46*C.sd),end=C=>pt(SLD(C),.46*C.sd),w=C=>[C.sd*150,-22];
 const D=take({d:11200,T:[1.25,2.3,8.2,9.8],k:'arc',sc:.36,scale:t=>mix(.5,.36,pl(1.8,2.4,8,8.8,t)),play:(t,C)=>SLD(C),gs:()=>0,
 base:(t,C)=>{const E=end(C),T=top(C),S=slS(t),f=p=>[p[0]-M,p[1]-M-140];if(t<2.4)return[-C.sd*60,-16];if(t<3.4){const q=sm(2.5,3.3,t),p=mix2([-C.sd*150,-60],f(T),q);p[1]-=sin(q*PI)*50;return p}
  if(S!=null&&t<8){const p=f(pt(SLD(C),S*C.sd));return p}if(t<6.4){const q=sm(5.3,6.3,t),p=mix2(f(E),f(T),q);p[1]-=sin(q*PI)*70;return p}return mix2(f(E),[0,-16],sm(8,8.6,t))},
 act:(t,C)=>{const S=slS(t),go=pl(3.7,3.9,4.8,5.1,t)+pl(6.7,6.8,7.5,7.8,t),wn=C.sd*go,land=damp(t-4.95,14,5)+damp(t-7.65,14,5);return{noShadow:t>2.4&&t<8.2?1:undefined,main:mix2([C.sd*.37,-.3],[C.sd*.4,-1],go),oth:mix2([-C.sd*.37,-.3],[-C.sd*.42,-.98],go),lean:-.28*wn,look:t>2.4&&t<8?C.sd*.5:undefined,eyeY:t>2.4&&t<8&&!go?.12:0,sq:1-.1*land,mouth:go>.3?'open':'smile',happy:go>.4||t>5&&t<6.2}},
 under:(c,t,C)=>{const q=pl(2,2.5,7.9,8.4,t);if(q<=0)return;const T=top(C),b=M+118;c.save();c.globalAlpha*=q*.75;ln(c,[[T[0]-6,T[1]+4],[T[0]-6-C.sd*12,b]],'#fff',2.6);ln(c,[[T[0]-6-C.sd*20,T[1]+8],[T[0]-6-C.sd*32,b]],'#fff',2.6);for(let i=1;i<6;i++){const y=mix(T[1]+8,b,i/6);ln(c,[[T[0]-6-C.sd*12*i/6,y],[T[0]-6-C.sd*(20+12*i/6),y]],'#fff',2.4)}c.restore()},
 ev:[[3650,()=>beep(1300,350,1.1,.02)],[5050,()=>say('שוב!',1100)],[6650,()=>beep(1500,350,.9,.02)],[7700,()=>say(pick(['היידה!','הפגישה הכי כיפית היום','ירדתי מהר מדי']),1600)]]});
 D.n='מתגלש על קשת';return D})();
/* a flexible line made of the arc: from its home shape to any 25 points */
const morph=(C,P)=>{const A=pts(C.S0);return A.map((a,i)=>mix2(a,P[i],C.aw))};
/* 4. hula hoop until he is dizzy */
G.hoop=(()=>{const sp=t=>kf([[2.3,0],[4,6],[6.5,30],[7,33],[7.5,34]],t),hx=t=>.07*sin(sp(t)*1)*pl(2.4,3,6.7,7.3,t);
 const el=(t,C)=>{const a=sp(t),p=C.P(hx(t),-.37+.02*sin(a*.5)),w=pl(2.4,3,7,7.4,t);return Array.from({length:25},(_,i)=>{const q=i/24*TAU-PI/2,x=cos(q)*C.h*.45,y=sin(q)*C.h*.13,r=.16*sin(a)*w;return[p[0]-hx(t)*C.h*1.7+x*cos(r)-y*sin(r),p[1]+x*sin(r)+y*cos(r)]})};
 const D=take({d:11600,T:[1.25,2.3,8.6,10.2],k:'arc',own:1,play:(t,C)=>{const p=C.P(C.sd*.44,-.5);return{...C.S0,x:p[0],y:p[1]}},gs:()=>0,sc:.52,
 act:(t,C)=>{const f=pl(2.4,3,6.8,7.2,t),dz=pl(7.1,7.4,8.8,9.3,t);return{hx:hx(t)*f+.05*sin(t*3)*dz,main:mix2([C.sd*.37,-.3],[C.sd*.44,-.86+.03*sin(t*7)],f),oth:mix2([-C.sd*.37,-.3],[-C.sd*.44,-.86-.03*sin(t*7)],f),tilt:.16*sin(t*3.2)*dz,lean:.09*sin(t*2.7)*dz,look:dz>.3?sin(t*6)*.7:f?0:undefined,eyeH:1-.35*dz,happy:f>.5&&t<5.6,mouth:dz>.3?'o':t>5.6&&f>.4?'open':'smile'}},
 under:(c,t,C)=>{if(t<1.25||t>=10.2)return;const P=morph(C,el(t,C));bar(c,P,C.co,6)},
 over:(c,t,C,on)=>{if(on){const P=morph(C,el(t,C));if(C.aw<.9)bar(c,P,C.co,6);else bar(c,P.slice(6,19),C.co,6);const v=pl(3.6,4.4,6.6,7,t);if(v>0){c.save();c.globalAlpha*=v*.5;const p=C.P(0,-.37);for(const s of[-1,1]){c.beginPath();c.ellipse(p[0],p[1],C.h*.54,C.h*.17,0,s>0?-.5:PI-.5,s>0?.5:PI+.5);st(c,C.co,2)}c.restore()}}stars(c,C,t,pl(7.1,7.4,8.8,9.2,t))},
 ev:[[3000,()=>beep(400,700,.3,.02)],[4200,()=>beep(500,800,.3,.02)],[5200,()=>beep(600,900,.3,.02)],[5900,()=>say(pick(['מהר מדי... מהר מדי...','איך עוצרים את זה?']),1300)],[7400,()=>say(pick(['המשרד מסתובב','רגע, מי הזיז את הרצפה']),1700)]]});
 D.n='מסובב חישוק';return D})();
/* 5. hangs the arc from the top of the ring and swings on it */
G.swing=(()=>{const A=t=>.5*sm(3,5.4,t)*(1-sm(7.4,8.7,t)),th=t=>A(t)*sin((t-3)*2.5),L=236,seat=t=>{const a=th(t);return[M+sin(a)*L*.82,30+cos(a)*L,-a]};
 const D=take({d:12200,T:[1.25,2.5,9.1,10.8],k:'arc',sc:.44,len:[104,118],scale:t=>mix(.5,.44,pl(1.9,2.6,8.9,9.5,t)),play:(t,C)=>{const s=seat(t);return{x:s[0],y:s[1]+8,r:s[2],len:C.len,b:-.55}},gs:()=>0,
 base:(t,C)=>{const s=seat(t),q=pl(2.5,3.1,8.7,9.2,t),j=sin(q*PI)*22;return[mix(-C.sd*56,s[0]-M,q),mix(-16,s[1]+26-M-140,q)-j]},
 act:(t,C)=>{const q=pl(2.7,3.2,8.6,8.9,t),a=th(t),v=A(t)*cos((t-3)*2.5),r=s=>C.U(...pt(C.S,s*.42)),hd=s=>{const p=pt(C.S,s*.46),k=.34;return C.U(mix(p[0],M+s*46,k),mix(p[1],26,k))},rt=C.sd;return{noShadow:q>.2?1:undefined,main:q?mix2([rt*.37,-.3],hd(rt),q):undefined,oth:q?mix2([-rt*.37,-.3],hd(-rt),q):undefined,lean:q*(-a*.45-v*.12),look:q>.3?Math.sign(v)*.4*cl(abs(v)*4):undefined,happy:t>4.2&&t<8,mouth:t>4?'open':'smile'}},
 under:(c,t,C)=>{const q=pl(2.1,2.6,9,9.5,t);if(q<=0)return;c.save();c.globalAlpha*=q;for(const s of[-1,1]){const p=pt(C.S,s*.48);ln(c,[[M+s*46,14],p],'#e8e0d0',2.6);dot(c,M+s*46,14,5,W.gold)}c.restore()},
 ev:[[3000,()=>beep(300,420,.2,.02)],[5000,()=>say(pick(['גבוה יותר!','רואים מפה את החניה','ויייי']),1700)],[8800,()=>beep(500,300,.15)]]});
 D.n='מתנדנד על קשת';return D})();
/* 6. skips with the arc as a rope; in the end it is wrapped around him */
G.rope=(()=>{const t0=2.9,w=6.2,ph=t=>Math.min(PI,0)+(t<7.7?(t-t0)*w+PI:0),n=t=>t>t0&&t<7.5,stuck=t=>pl(7.35,7.75,8.9,9.4,t),hop=t=>n(t)?Math.pow(Math.max(0,cos(ph(t))),1.5)*.15:0;
 const P=(t,C)=>{const s=stuck(t),a=ph(t),f=n(t)?cos(a):t<=t0?-1:.95,A=C.P(-.46,-.44),B=C.P(.46,-.44),am=C.h*(f>0?.47:.68)*f;return Array.from({length:25},(_,i)=>{const q=i/24*PI,x=(A[0]+B[0])/2-cos(q)*(B[0]-A[0])/2*(1+.25*sin(q)*(1-abs(f))),y=A[1]+sin(q)*am,z=i/24*TAU*2.2,k=C.P(cos(z)*.27,-.14-i/24*.24+sin(z)*.05);return mix2([x,y],k,s)})};
 const D=take({d:12000,T:[1.25,2.4,9.1,10.7],k:'arc',own:1,play:(t,C)=>{const p=C.P(C.sd*.44,-.5);return{...C.S0,x:p[0],y:p[1]}},sc:.52,
 act:(t,C)=>{const q=pl(2.2,2.7,8.9,9.3,t),s=stuck(t),a=ph(t),k=n(t)?.05:0,h=g=>[g*(.46+k*sin(a)*.4),-.44-hop(t)*.4+k*cos(a)];return{hop:hop(t),main:mix2([C.sd*.37,-.3],mix2(h(C.sd),[C.sd*.44,-.62+.05*sin(t*13)],s),q),oth:mix2([-C.sd*.37,-.3],mix2(h(-C.sd),[-C.sd*.44,-.62-.05*sin(t*13)],s),q),tilt:.2*damp(t-7.5,9,1.6),lean:.16*damp(t-7.5,8,1.5),look:q>.3?0:undefined,eyeY:s>.4?.16:0,happy:n(t)&&t>4.4,mouth:s>.4?'flat':n(t)?'open':'smile',sq:n(t)?1+.04*sin(ph(t)):1}},
 under:(c,t,C)=>{if(t<1.25||t>=10.7)return;bar(c,morph(C,P(t,C)),C.co,5)},
 over:(c,t,C,on)=>{if(!on)return;const X=morph(C,P(t,C)),s=stuck(t);if(C.aw<.95||n(t)&&sin(ph(t))<0)bar(c,X,C.co,5);else if(s>.5)for(let i=0;i<24;i++)if(sin((i+.5)/24*TAU*2.2)>0)ln(c,[X[i],X[i+1]],C.co,5)},
 ev:[0,1,2,3].map(i=>[(t0+(PI+i*TAU)/w)*1000,()=>beep(420+i*70,620+i*70,.07)]).concat([[7450,()=>{beep(500,160,.25);say(pick(['אוי. נתקעתי','זה לא היה בתוכנית','מי קשר אותי?']),1900)}]])});
 D.n='קופץ בחבל';return D})();
/* 7. boomerang: he throws it, waits, and it comes back from behind */
G.boomerang=(()=>{const hand=(t,C)=>[C.sd*kf([[2.3,.46],[3,.1],[3.35,.1],[3.5,.6],[4,.5]],t),kf([[2.3,-.6],[3,-1.02],[3.35,-1.02],[3.5,-.78],[4,-.6]],t)];
 const D=take({d:11400,T:[1.25,2.1,8.3,9.9],k:'arc',hold:1,len:[66,72],gs:()=>.4,free:t=>pl(3.45,3.55,7.75,7.9,t),
 play:(t,C)=>{const r0=C.sd*.5,b=1.7,B=p=>({x:p[0],y:p[1],r:0,len:C.len,b});if(t<3.5||t>=7.8){const h=t<3.5?C.P(...hand(t,C)):C.P(C.sd*.5,-.66);return{...B([h[0],h[1]-14]),r:r0}}
  const a=C.P(C.sd*.6,-.78),hd=C.P(-C.sd*.08,-1);let p;if(t<4.7){const q=(t-3.5)/1.2;p=[mix(a[0],M+C.sd*290,q),a[1]-70*sin(q*PI*.8)]}else if(t<6.1)p=[M+C.sd*300,-50];else if(t<7.1){const q=(t-6.1);p=[mix(M-C.sd*290,hd[0],q),mix(M-120,hd[1]-8,q*q)]}else{const q=(t-7.1)/.7,e=C.P(C.sd*.5,-.66);p=[mix(hd[0],e[0],q),mix(hd[1]-8,e[1]-14,q)-64*sin(q*PI)]}
  return{...B(p),r:r0+(t-3.5)*13*C.sd}},
 act:(t,C)=>{const wt=pl(4.5,4.9,6.3,6.6,t),bp=damp(t-7.1,16,4),up=pl(7.15,7.4,7.8,8,t);return{main:t<4?hand(t,C):t>7.2&&t<8.4?[C.sd*.5,-.66]:wt?mix2([C.sd*.37,-.3],[C.sd*.3,-.92],wt):undefined,oth:undefined,lean:C.sd*(.14*pl(3.4,3.5,3.8,4.1,t)-.12*pl(2.7,3,3.3,3.45,t)+.2*bp),look:t>2.3&&t<6.9?C.sd*(t>5.6&&t<6?-.1:.9):t<8.3&&t>6.9?C.sd*.3:undefined,eyeY:-.1*wt-.16*up,eyeH:t>7.1&&t<7.6?1.25:wt?.7:1,mouth:t>7.1&&t<7.7?'o':wt?'flat':'smile',happy:t>7.9&&t<9,sq:1-.1*damp(t-7.1,20,6)}},
 over:(c,t,C)=>stars(c,C,t,pl(7.12,7.2,7.6,8,t)),
 ev:[[3480,()=>beep(500,1500,.25)],[5000,()=>say(pick(['עוד רגע חוזר','הוא תמיד חוזר','...נכון?']),1600)],[7100,()=>beep(240,140,.12,.05)],[7900,()=>say(pick(['תפסתי!','מאחורה זה לא הוגן']),1500)]]});
 D.n='זורק בומרנג';return D})();
/* 8. a harp of the day's arcs; every string shakes in its own way */
G.harp={n:'מנגן בנבל',d:12600,live:1,start:C=>{C.A=H.arcs().slice(0,6);const D=['#9fd0ff','#8fe08a','#ff9ecf','#ffd34d'];for(let i=0;C.A.length<4;i++)C.A.push({k:'',mid:.3+i*.4,da:.35,R:222,c:D[i],x:1});C.n=C.A.length;C.hit=C.A.map(()=>-9);C.A.sort((a,b)=>b.da-a.da)},
 hide:t=>t>=1.1&&t<11.4?'all':null,at:()=>({x:-52,y:-16,sc:.54}),sx:(i,C)=>M+18+i*Math.min(22,96/(C.n-1)),
 hand:(t,C)=>{const k=[[2.6,0],[3.1,1],[3.6,1],[4.1,0],[4.7,.25],[5,.5],[5.3,.2],[5.7,.8],[6.1,.4],[6.6,0],[7.1,0],[8.1,1],[8.5,1]];return kf(k,t)},
 act:(t,C)=>{const on=pl(2.1,2.6,8.7,9.1,t),B=G.harp,q=B.hand(t,C),x=B.sx(0,C)-8+(B.sx(C.n-1,C)-B.sx(0,C)+16)*q,y=M+22+20*sin(t*1.7);for(let i=0;i<C.n;i++){const X=B.sx(i,C);if(on>.9&&C.px!=null&&(C.px-X)*(x-X)<0){C.hit[i]=t;beep([330,392,440,523,587,659][i],[330,392,440,523,587,659][i],.5,.03)}}C.px=x;return pose(t,{L:on?mix2([.37,-.3],C.U(x,y),on):null,R:on?mix2([-.37,-.3],[-.4,-.42+.05*sin(t*2)],on):null,front:on>.5?['L']:null,look:on>.3?.7:0,happy:t>6.6&&t<9.4,mouth:'smile',tilt:.07*sin(t*1.6)*on,lean:.05*on})},
 under:(c,t,C)=>{const q=pl(1.7,2.4,9.4,10,t);if(q<=0)return;const a=G.harp.sx(0,C)-14,b=G.harp.sx(C.n-1,C)+14;c.save();c.globalAlpha*=q;c.beginPath();c.moveTo(a,M+104);c.lineTo(b,M+70);c.quadraticCurveTo(b+16,M-60,b-6,M-78);c.quadraticCurveTo((a+b)/2,M-40,a-4,M-112);st(c,W.gold,5);c.restore()},
 over:(c,t,C)=>{if(t<1.1||t>=11.4)return;C.A.forEach((a,i)=>{const q=sm(1.1+i*.1,2+i*.1,t)*(1-sm(9.7+i*.1,11.3,t)),x=G.harp.sx(i,C),u=i/(C.n-1),y0=M-92+30*sin(u*PI)+14*u,y1=M+98-30*u,S=mixS(home(a),{x,y:(y0+y1)/2,r:PI/2,len:y1-y0,b:.02},q),k=t-C.hit[i],am=k<3?(9-i)*Math.exp(-k*1.7)*sin(k*(34+i*9)):0,P=pts(S).map((p,j)=>[p[0]+sin(j/24*PI)*am*q,p[1]]);c.save();if(a.x)c.globalAlpha*=q;else if(a.past)c.globalAlpha*=mix(.4,1,q);bar(c,P,a.c,mix(7,3.6,q));c.restore()});for(let i=0;i<5;i++)note(c,M+40+i*20,M-110-((t*30+i*20)%50),((t*.6+i*.2)%1)*(t>3&&t<9?1:0),C.A[i%C.n].c)},
 ev:[[2500,()=>say(pick(['היום שלך, בצלילים','ככה נשמע היום']),1900)],[9100,()=>say(pick(['תודה, תודה','יש פה מקום להדרן']),1600)]]};
/* 9. blows the dust off a meeting that is over, and sighs */
G.dust={n:'מנקה אבק מפגישה',d:9800,live:1,start:C=>{C.a=arc(1);C.S=home(C.a);C.sd=cos(C.a.mid)>=0?1:-1},hide:t=>t>=1.1&&t<8.7?'m':null,
 at:(t,C)=>{const q=pl(0,1.2,8.2,9.6,t),n=near(C.a.mid,135);return{x:mix(0,n[0]*.86,q),y:mix(-16,n[1]*.9-14,q),sc:.5}},
 act:(t,C)=>{const bl=pl(2.5,2.7,3.5,3.8,t),inh=pl(1.7,2.4,2.5,2.6,t),wp=pl(4,4.4,5.7,6.1,t),sg=pl(6.3,6.8,7.6,8.2,t),p=pt(C.S,.32*sin(t*6)),r=C.U(M+(p[0]-M)*.94,M+(p[1]-M)*.94);return pose(t,{[C.sd>0?'L':'R']:wp?mix2([C.sd*.37,-.3],r,wp):null,look:sg>.4?0:cos(C.a.mid)*.9,eyeY:sg>.3?.12:sin(C.a.mid)*.18,sq:1+.07*inh-.06*sg,lean:C.sd*(.1*bl-.05*inh)*abs(cos(C.a.mid)),eyeH:sg>.2?1-.45*sg:bl?.6:1,mouth:bl>.2||inh>.4?'o':sg>.3?'flat':wp>.5?'smile':undefined})},
 over:(c,t,C)=>{if(t<1.1||t>=8.7)return;const cln=sm(2.6,5.4,t)*(1-sm(7.2,8.5,t)),P=pts(C.S);c.save();c.globalAlpha*=mix(C.a.past?.25:.8,1,cln);bar(c,P,C.a.c,7);c.restore();const du=1-sm(2.6,5.2,t);for(let i=0;i<22;i++){const p=pt(C.S,((i*.618)%1)-.5),q=cl((t-2.6-(i%5)*.07-(i>13?1.6:0))/1.5),k=(i%3-1)*.5,vx=cos(C.a.mid+PI/2*(k||.3)),vy=sin(C.a.mid+PI/2*(k||.3)),a0=sm(1.1,1.6,t);if(q>=1)continue;const x=p[0]-cos(C.a.mid)*(6*(i%2)+q*36)+vx*q*56,y=p[1]-sin(C.a.mid)*(6*(i%2)+q*36)+vy*q*56-q*14;c.save();c.globalAlpha*=a0*(1-q)*.65;dot(c,x,y,3+(i%4)+q*8,'#b9b2a6');c.restore()}
  const g=cl((t-5.2)/.6);if(g>0&&g<1){const p=pt(C.S,g-.5);flare(c,p[0],p[1],22,'#ffffff',.8*sin(g*PI))}},
 ev:[[2600,()=>beep(700,300,.8,.012)],[4400,()=>beep(900,1200,.1,.02)],[5300,()=>beep(1300,1900,.15,.02)],[6500,C=>{beep(420,260,.7,.02);say(C.a.t&&C.a.past?'הייתה פגישה טובה, '+C.a.t:pick(['אחח, זיכרונות','כמעט שכחנו ממנה']),2300)}]]};

/* ---------- the clock ---------- */
/* the real clock: characters of 32 px at their real places C.X, C.y0. f(i) moves one of them (absolute x,y, turn r, a = alpha) */
const ckS=C=>{const k=H.clkH();C.y0=k.y;C.s=[...H.clock()];C.g=C.s.filter(x=>x!==':')},CI=[0,1,3,4];
const clk=(c,C,f)=>{if(!C.X){const w=C.s.map(h=>wd(c,h,32,500));let p=M-w.reduce((a,b)=>a+b,0)/2;C.X=w.map(v=>{p+=v;return p-v/2})}c.save();c.globalAlpha*=.95;C.s.forEach((h,i)=>{const o=f&&f(i,C.X[i])||{};if(o.a===0)return;at(c,o.x??C.X[i],o.y??C.y0,o.r||0,c=>tx(c,h,o.dx||0,o.dy||0,32,'#fff',{ltr:1,w:500}))});c.restore()};
/* the arcs and the now-dot of the real ring, turned together by a (whole turns at the end = everything home) */
const ring=(c,C,a,v)=>{at(c,M,M,a,c=>{c.translate(-M,-M);for(const b of C.A){if(v>3){c.save();c.globalAlpha*=.22;for(let i=1;i<4;i++)at(c,M,M,-i*v*.012,c=>{c.translate(-M,-M);bar(c,pts(home(b)),b.c,6)});c.restore()}c.save();c.globalAlpha*=b.past?.25:.8;bar(c,pts(home(b)),b.c,b.R<222?5:7);c.restore()}const n=rim(C.n,222);dot(c,n[0],n[1],5,'#fff')})};
/* 10. lifts the hour like a weight */
G.weight={n:'מרים את השעה',d:11200,live:1,real:1,start:ckS,at:()=>({y:-14,sc:.56}),
 y:(t,C)=>{const h=151,g=M+126,y=k=>g-k*h;return kf([[1.4,C.y0],[2.3,y(.98)],[2.5,y(.98)],[2.9,y(.2)],[4,y(.2)],[4.9,y(.56)],[5.6,y(.56)],[6.4,y(1.32)],[8.3,y(1.32)],[9.6,C.y0]],t)},
 act:(t,C)=>{const y=C.y=G.weight.y(t,C)+(t>6.3&&t<8.3?2.4*sin(t*37):0),on=pl(1.6,2.2,8.4,8.8,t),ef=pl(4,4.3,8.2,8.4,t),tr=ef*.012*sin(t*41),h=s=>C.U(M+s*30,y+(t>5.8?13:7));return pose(t,{L:on?mix2([.37,-.3],h(1),on):null,R:on?mix2([-.37,-.3],h(-1),on):null,front:t>2.3&&t<6?['L','R']:null,tilt:tr*2,hx:tr,sq:1-.1*pl(2.8,3,4.2,5,t)-.05*pl(5.5,5.7,5.9,6.2,t)+.04*pl(6,6.4,8.2,8.5,t),eyeH:1-.72*ef,eyeY:t<2.4?-.16:.05,mouth:ef>.4?'flat':t>8.6?'smile':'o',happy:t>8.8,look:0})},
 over:(c,t,C)=>{const y=C.y,r=t>6.3&&t<8.3?.05*sin(t*5):0;clk(c,C,(i,x)=>({y:y+(x-M)*r,r}));const s=pl(6.4,6.7,8.1,8.4,t);if(s>0)for(let i=0;i<4;i++){const q=(t*1.1+i*.25)%1,p=C.P((i%2?1:-1)*(.3+q*.2),-.85+q*q*.5-q*.25);c.save();c.globalAlpha*=s*(1-q);dot(c,p[0],p[1],3.4,W.blue);c.restore()}},
 ev:[[2880,()=>beep(170,90,.2,.06)],[4100,()=>beep(180,300,.8,.02)],[6500,()=>say(pick(['השעה... כבדה...','עוד... דקה...']),1700)],[9300,()=>{beep(600,900,.1);say(pick(['קל','כל יום קצת יותר כבד','זה היה חימום']),1500)}]]};
/* 11. steals the colon and juggles with it */
G.colon={n:'מלהטט בנקודתיים',d:12000,live:1,real:1,start:ckS,at:t=>{const q=pl(.2,1.1,2.1,2.8,t)+pl(8.5,9.2,10.1,10.8,t);return{y:-14-116*q,sc:.54}},
 dots:(t,C)=>{const H0=[[M,C.y0-5],[M,C.y0+7]],hR=C.P(-.46,-.52),hL=C.P(.46,-.52),w=.62,T0=3.3,T1=8.1;return[0,1].map(i=>{let p;if(t<T0)p=i?hL:hR;else if(t<T1){const u=(t-T0)/w+i*.5,k=Math.floor(u),q=u-k,A=(k+i)%2?hL:hR,B=(k+i)%2?hR:hL;p=[mix(A[0],B[0],q),mix(A[1],B[1],q)-sin(q*PI)*C.h*.78]}else p=i?hL:hR;if(t>5.55&&t<6.35&&i===0){const q=(t-5.55)/.8;p=[p[0]-46*sin(q*PI),p[1]+26*sin(q*PI)]}const a=sm(1.7,2.1,t)*(1-sm(8.9,9.5,t));return mix2(H0[i],p,a)})},
 act:(t,C)=>{const P=C.D=G.colon.dots(t,C),on=pl(1.2,1.7,9.6,10,t),j=t>3.3&&t<8.1,rc=t<2.2||t>8.9,h=(s,i)=>rc?C.U(P[i][0]+s*4,P[i][1]+4):[s*.46+s*.03*sin(t*10),-.49+(j?.05*sin(t*10+s):0)],m=j?P.reduce((a,p)=>a[1]<p[1]?a:p):null,al=pl(5.55,5.7,6.2,6.4,t);return pose(t,{L:on?mix2([.37,-.3],h(1,1),on):null,R:on?mix2([-.37,-.3],h(-1,0),on):null,look:m?cl(abs(m[0]-M)/60)*Math.sign(m[0]-M)*.8:0,eyeY:j||rc?-.18:0,eyeH:al>.3?1.25:1,lean:-.14*al,mouth:al>.3?'o':j?'smile':undefined,happy:t>6.8&&t<8.2||t>10.2})},
 under:(c,t,C)=>{const o=t>1.7&&t<9.5;clk(c,C,i=>i===2?(o?{a:0}:null):{r:t<9.5&&t>1.9?.05*sin(t*9+i)*pl(1.9,2.1,2.5,3,t):0})},over:(c,t,C)=>{if(t>1.7&&t<9.5)for(const p of C.D||[])dot(c,p[0],p[1],2.6+1.4*pl(2,2.6,8.6,9.3,t),'#fff')},
 ev:[[1800,()=>beep(700,1100,.08)],[2500,()=>say(pick(['אף אחד לא צריך אותן','רק משאיל']),1500)],[5600,()=>beep(900,400,.2)],[6900,()=>say('ידעתי!',1100)],[9500,()=>beep(1100,700,.08)],[10300,()=>say(pick(['הכול במקום. לא ראית כלום','החזרתי!']),1500)]]};
/* 14. topples one digit, all of them fall, and he puts them back in a hurry */
G.domino={n:'מפיל את השעה כמו דומינו',d:13400,live:1,real:1,start:ckS,X:i=>M-26+i*25,fl:M+116,
 rot:(i,t)=>{const s=3.6+i*.22,f=Math.pow(cl((t-s)/.42),2)*[1.02,1.02,1.02,1.5][i],b=6.6+(3-i)*.72;return f*(1-ob(sm(b,b+.34,t)))-.05*damp(t-b-.34,18,6)*(t>b+.34?1:0)},
 at:(t,C)=>{let x=-100+16*pl(3.1,3.5,3.8,4.2,t);for(let i=3;i>=0;i--){const b=6.6+(3-i)*.72;x=mix(x,G.domino.X(i)-M-42,sm(b-.42,b,t))}return{x:mix(x,-100,sm(9.4,10,t)),y:-20,sc:.46}},
 act:(t,C)=>{const pu=pl(2.8,3.5,3.8,4.1,t),sh=pl(4.4,4.7,5.9,6.2,t);let L=[.37,-.3];if(pu)L=mix2(L,[.44,-.2],pu);let f=0;for(let i=0;i<4;i++){const b=6.6+(3-i)*.72,q=pl(b-.2,b,b+.34,b+.5,t),r=G.domino.rot(i,t);if(q>0){f=Math.max(f,q);L=mix2(L,C.U(G.domino.X(i)-5+18*sin(r),G.domino.fl-18*cos(r)),q)}}if(sh)L=mix2(L,[.2,-.6],sh);return pose(t,{L,R:sh?mix2([-.37,-.3],[-.2,-.6],sh):null,front:sh>.5?['L','R']:f?['L']:null,look:t<2.6?.4:t>9.8?(t<11.4?-.8+1.6*sm(10,11,t):0):.8,eyeH:sh>.3?1.25:f?.8:1,lean:.1*pu+.06*f,mouth:sh>.3?'o':f>.3?'flat':t>11?'smile':undefined,happy:t>11.4})},
 over:(c,t,C)=>{const q=sm(1,2,t)*(1-sm(11,12.2,t));clk(c,C,(k,x)=>{const i=CI.indexOf(k);if(i<0)return null;/* the colon stays up there */const r=G.domino.rot(i,t);return{x:mix(x,G.domino.X(i),q)+8,y:mix(C.y0,G.domino.fl-12,q)+12,r,dx:-8,dy:-12}})},
 ev:[[3600,()=>beep(500,500,.05)],[3950,()=>beep(420,420,.05)],[4170,()=>beep(350,350,.05)],[4390,()=>beep(290,290,.05)],[4850,()=>{beep(200,110,.2,.05);say(pick(['אופס','זה לא אני','מה השעה? אין שעה']),1500)}],...[0,1,2,3].map(i=>[6650+i*720,()=>beep(400+i*90,600+i*90,.07)]),[10900,()=>say(pick(['לא קרה פה כלום','מסודר. שום דבר לא נפל']),1700)]]};

/* ---------- the white now-dot and the end-of-day dot ---------- */
/* 15. keeps the white dot up with his head */
G.ball=(()=>{const T0=3,w=.86,N=6,E=T0+w*N;const D=take({d:11400,T:[1.2,2,8.4,10],k:'now',r:11,
 play:(t,C)=>{const hd=C.P(0,-1);const X=C.S0;if(t<T0){const h=C.P(C.sd*.44,-.6),q=sm(2.3,T0,t);return[mix(h[0],hd[0],q),mix(h[1],hd[1]-13,q)-70*sin(q*PI)]}if(t<E){const u=(t-T0)/w,k=Math.floor(u),q=u-k,s=x=>[0,.12,-.1,.14,-.16,.1,.0][x]||0,a=C.P(s(k),-1),b=C.P(s(k+1),-1);return[mix(a[0],b[0],q),hd[1]-13-4*(k===4?104:74)*q*(1-q)]}const h=C.P(C.sd*.44,-.5),q=cl((t-E)/.45);return[mix(hd[0],h[0],q),mix(hd[1]-13,h[1]-8,q)-24*sin(q*PI)]},
 act:(t,C)=>{const on=t>T0&&t<E,q=((t-T0)/w)%1,hit=on?Math.max(0,1-Math.min(q,1-q)*7):0,x=on?C.U(C.S[0],0)[0]:0;return{main:t>E-.2&&t<8.6||t<3&&t>2?[C.sd*.44,-.5]:on?[C.sd*.46,-.46+.03*sin(t*7)]:undefined,oth:on?[-C.sd*.46,-.46-.03*sin(t*7)]:undefined,hop:.05*hit,sq:1+.05*hit,hx:x*.6,look:on?x*3:undefined,eyeY:on?-.2:0,happy:t>E&&t<8.7,mouth:on?'smile':t>E?'open':undefined}},
 over:(c,t,C,on)=>{if(!on||C.aw<.2)return;at(c,C.S[0],C.S[1],t*3,c=>{c.globalAlpha*=C.aw;dot(c,0,0,3.4,'#222');for(let i=0;i<5;i++){const a=i*TAU/5;ln(c,[[cos(a)*3.4,sin(a)*3.4],[cos(a)*8,sin(a)*8]],'#222',1.6)}})},
 ev:[...Array.from({length:N+1},(_,i)=>[(T0+w*i)*1000,()=>beep(300+i*40,420+i*40,.06)]),[4400,()=>say(pick(['שתיים... שלוש...','לא מפיל, לא מפיל']),1600)],[8250,()=>say(pick(['שש! שיא אישי','הזמן שלך, מוקפץ']),1500)]]});D.n='מקפיץ את הנקודה הלבנה';return D})();
/* 16. yo-yo */
G.yoyo=(()=>{const hd=(t,C)=>[C.sd*.5,-.86+.05*sin(t*5)],wd2=t=>pl(5.9,6,7.2,7.3,t);const D=take({d:11200,T:[1.2,2.1,8,9.7],k:'now',r:12,
 play:(t,C)=>{const h=C.P(...hd(t,C)),L=C.h*.72;if(t>5.95&&t<7.25){const a=sm(5.95,7.25,t)*TAU;return[h[0]-C.sd*sin(a)*C.h*.6,h[1]+cos(a)*C.h*.6]}const q=t>2.6&&t<7.9?abs(sin((t-2.6)*PI/1.1)):0,k=t>5.3&&t<5.95?mix(q,.83,sm(5.3,5.95,t)):t>=7.25&&t<7.8?mix(.83,.06,sm(7.25,7.8,t)):t>=7.8?.06:q;return[h[0],h[1]+8+L*k]},
 act:(t,C)=>{const y=C.U(...C.S);return{main:t>2&&t<8.4?hd(t,C):undefined,look:t>2.2&&t<8?y[0]*1.1:undefined,eyeY:t>2.2&&t<8?Math.max(-.2,Math.min(.16,(y[1]+.6)*.3)):0,happy:t>7.3&&t<8.6,mouth:t>5.9&&t<7.3?'o':'smile',lean:-C.sd*.05}},
 over:(c,t,C,on)=>{if(!on||C.aw<.6)return;const h=C.P(...hd(t,C));c.save();c.globalAlpha*=(C.aw-.6)/.4;ln(c,[h,C.S],'#fff',1.8);dot(c,C.S[0],C.S[1],7,null,'#c9a13a',2.4);at(c,C.S[0],C.S[1],t*18,c=>ln(c,[[-4,0],[4,0]],'#c9a13a',2.4));c.restore()},
 ev:[[2700,()=>beep(700,400,.4,.015)],[4900,()=>beep(700,400,.4,.015)],[6000,()=>beep(400,1100,1,.018)],[7500,()=>say(pick(['סיבוב שלם!','ראית את זה?']),1500)]]});D.n='משחק ביויו';return D})();
/* 17. walks the white dot on a lead; the dot does the walking */
G.dog=(()=>{const X=t=>kf([[2.2,-60],[3.4,-96],[5.4,64],[6.2,64],[7.4,-40],[8.3,-10]],t),dX=t=>kf([[2.2,-10],[3,30],[4.9,152],[5.7,152],[5.95,150],[6.9,-128],[7.6,-122],[8.3,44]],t);
 const jump=t=>14*abs(sin(t*9))*pl(5.2,5.4,5.8,6,t)+5*abs(sin(t*11))*pl(2.6,3,8,8.3,t);
 const D=take({d:12200,T:[1.2,2.3,8.8,10.6],k:'now',r:14,sc:.46,scale:()=>.46,base:t=>[X(t),-22],play:(t,C)=>[M+dX(t),M+102-jump(t)],
 act:(t,C)=>{const d=Math.sign(dX(t)-X(t)),v=abs(X(t+.05)-X(t-.05))*10,q=pl(2.3,2.8,8.5,8.9,t),dr=q*cl(v/60),hd=[d*.5,-.46],hold=mix2([d*.37,-.3],hd,q),same=d===C.sd;C.hd=q>0?hold:null;return{main:same?hold:undefined,oth:same?undefined:hold,lean:-d*.17*dr,hop:.03*dr*abs(sin(t*11)),look:q>.2?d*.8:undefined,eyeY:q*.12,mouth:dr>.5?'o':'smile',happy:pl(5.4,5.6,6,6.2,t)>.5||t>8}},
 over:(c,t,C,on)=>{if(!on)return;const q=C.aw,p=C.S,d=Math.sign(dX(t+.08)-dX(t-.08))||1;if(C.hd&&q>.8){const h=C.P(...C.hd),s=20-cl(abs(h[0]-p[0])/90)*18;c.beginPath();c.moveTo(...h);c.quadraticCurveTo((h[0]+p[0])/2,(h[1]+p[1])/2+s,p[0]-d*10,p[1]-4);st(c,W.red,2.8)}if(q<.5)return;c.save();c.globalAlpha*=(q-.5)*2;at(c,p[0],p[1],0,c=>{c.scale(d,1);c.beginPath();c.moveTo(-12,-4);c.quadraticCurveTo(-22,-8,-21+3*sin(t*22),-19);st(c,'#fff',4);c.beginPath();c.moveTo(1,-12);c.quadraticCurveTo(-7,-15,-8,-1);st(c,'#c9c2b4',5);dot(c,7,-4,2.4,'#111');dot(c,14,1,3,'#111');for(const x of[-7,-1,5]){const k=sin(t*18+x)*3;ln(c,[[x,11],[x+k,17]],'#fff',4)}});c.restore()},
 ev:[[2800,()=>beep(900,1300,.06)],[3700,()=>say(pick(['לאט לאט!','מי מוציא את מי לטיול?']),1700)],[5500,()=>{beep(800,1200,.06);beep(900,1300,.06)}],[7200,()=>beep(900,1300,.06)],[8300,()=>say(pick(['כלב טוב','יופי, הביתה']),1500)]]});D.n='מטייל עם הנקודה כמו עם כלב';return D})();
/* 18. looks for the end of the day through binoculars and tells how far it is */
G.binoc={n:'מחפש את סוף היום במשקפת',d:10800,live:1,c:W.gold,start:C=>{C.e=H.eod();C.sd=cos(C.e.a)>=0?1:-1},at:(t,C)=>({x:-C.sd*26,y:-18,sc:.6}),
 up:t=>pl(1.4,2,7,7.5,t),dir:(t,C)=>{const T=C.e.a,o=C.sd>0?PI:0;return kf([[2,-C.sd*.7],[3,C.sd*.2],[3.4,C.sd*.2],[4.4,C.sd]],t)},
 act:(t,C)=>{const u=G.binoc.up(t),k=G.binoc.dir(t,C),pn=pl(7.4,7.8,9.3,9.8,t),f=C.head,e=f?C.U(f[0],f[1]):[0,-.7],h=s=>[e[0]+s*.2,e[1]+.07],pa=C.U(M+cos(C.e.a)*170,M+sin(C.e.a)*170),l=Math.hypot(pa[0]-C.sd*.13,pa[1]+.4),z=Math.min(1,.5/l),P=[C.sd*.13+(pa[0]-C.sd*.13)*z,-.4+(pa[1]+.4)*z];let L=mix2([.37,-.3],h(1),u),R=mix2([-.37,-.3],h(-1),u);if(pn){if(C.sd>0)L=mix2(L,P,pn);else R=mix2(R,P,pn)}
  return pose(t,{L,R,front:u>.3?['L','R']:null,look:u>.2?k*.9:pn?C.sd*.6:0,eyeY:sin(C.e.a)*.16*sm(3.4,4.4,t),lean:.09*k*u,mouth:t>4.4&&t<6.4?'o':t>6.4?'smile':'flat',happy:t>9.4})},
 over:(c,t,C)=>{const u=G.binoc.up(t),f=C.head,E=rim(C.e.a,216);if(u>0&&f){c.save();c.globalAlpha*=u;const r=f[2];at(c,f[0],f[1]+r*.04+(1-u)*r*1.4,.1*G.binoc.dir(t,C),c=>{ln(c,[[-r*.2,0],[r*.2,0]],'#4d5866',r*.2);for(const s of[-1,1]){dot(c,s*r*.44,0,r*.4,'#1b222b','#8a97a8',3.4);dot(c,s*r*.44,0,r*.27,C.e.c||W.gold);c.save();c.globalAlpha*=.75;dot(c,s*r*.44-r*.09,-r*.09,r*.08,'#fff');c.restore()}});c.restore()}
  const s=pl(4.3,5.2,8.6,9.4,t);if(s>0&&f){c.save();c.globalAlpha*=s;const n=9;for(let i=1;i<=n;i++){const q=i/(n+1),p=mix2([f[0],f[1]],E,.24+q*.72);if(q<s*1.1)dot(c,p[0],p[1],2.6+.9*sin(t*5-i*.8),C.e.c||W.gold)}dot(c,E[0],E[1],14+3*sin(t*5),null,C.e.c||W.gold,2.4);c.restore()}},
 ev:[[2100,()=>say(pick(['איפה הוא... איפה הוא...','מחפש את סוף היום']),1700)],[4500,()=>beep(900,1400,.12)],[5000,()=>say('רואה אותו!',1500)],[7500,C=>say(C.e.left,2500)]]};
/* 19. casts a line at the end of the day and tries to reel it in */
G.fish={n:'דג את סוף היום',d:12600,live:1,c:W.blue,start:C=>{C.e=H.eod();C.sd=cos(C.e.a)>=0?1:-1},at:(t,C)=>({x:-C.sd*62,y:-18,sc:.52}),
 pull:t=>30*pl(4.6,5.3,5.6,6,t)+42*pl(6.2,6.9,7.1,7.6,t)+74*pl(7.8,9,9.25,9.4,t),
 act:(t,C)=>{const on=pl(.8,1.3,10.6,11.1,t),p=C.p=G.fish.pull(t),ef=cl(p/40),cs=pl(1.6,2.2,2.4,2.6,t),fa=damp(t-9.4,9,2.4),D=[-cos(C.e.a),-sin(C.e.a)];if(p>.3)H.shift('eod',D[0]*p,D[1]*p+sin(t*36)*ef*1.6);C.pe=p;C.ra=kf([[1.3,.75],[2.2,-.7],[2.6,1.2],[3.2,.85]],t)-.5*ef-.35*fa;
  return pose(t,{[C.sd>0?'L':'R']:mix2([C.sd*.37,-.3],[C.sd*(.36-.1*cs-.1*ef),-.5-.1*cs],on),[C.sd>0?'R':'L']:mix2([-C.sd*.37,-.3],[C.sd*(.2-.08*ef),-.38+.03*sin(t*14)*ef],on*pl(3.4,3.9,9.3,9.7,t)),front:t>3.6&&t<9.5?[C.sd>0?'R':'L']:null,lean:-C.sd*(.2*ef+.16*fa),look:C.sd*.8,eyeY:sin(C.e.a)*.14,eyeH:1-.4*ef,mouth:ef>.4?'flat':t>9.4&&t<10.4?'o':'smile',sq:1-.05*ef,happy:t>10.8})},
 over:(c,t,C)=>{const q=pl(.9,1.4,10.8,11.4,t);if(q<=0)return;const h=C.P(C.sd*(.36-.1*pl(1.6,2.2,2.4,2.6,t)-.1*cl(C.pe/40)),-.5-.1*pl(1.6,2.2,2.4,2.6,t)),a=C.ra*C.sd,L=C.h*.72,ef=cl(C.pe/40),tp=[h[0]+sin(a)*L,h[1]-cos(a)*L],E=rim(C.e.a,216),e=[E[0]-cos(C.e.a)*C.pe,E[1]-sin(C.e.a)*C.pe],cb=[mix(h[0],tp[0],.6)-C.sd*ef*4,mix(h[1],tp[1],.6)-ef*18];c.save();c.globalAlpha*=q;c.beginPath();c.moveTo(h[0]-sin(a)*10,h[1]+cos(a)*10);c.quadraticCurveTo(...cb,...tp);st(c,W.warm,4.4);
  const f=sm(2.45,3.2,t)*(1-sm(9.4,9.8,t)),k=f<1&&t<4?[mix(tp[0],e[0],f),mix(tp[1]+18,e[1],f)-60*sin(f*PI)]:t>9.4?mix2(e,[tp[0],tp[1]+34+3*sin(t*3)],sm(9.4,9.9,t)):e,sg=t>3.2&&t<9.4?22*(1-ef):6;c.beginPath();c.moveTo(...tp);c.quadraticCurveTo((tp[0]+k[0])/2,(tp[1]+k[1])/2+sg,...k);st(c,'#e8f2ff',1.7);c.beginPath();c.arc(k[0],k[1]+3,5,-.4,PI*.95);st(c,'#e8f2ff',2.2);c.restore()},
 ev:[[2500,()=>beep(500,1500,.2,.02)],[3300,()=>beep(1300,900,.06)],[4500,()=>say(pick(['נתפס! בוא אליי','יש משהו כבד']),1500)],[5000,()=>beep(300,450,.4,.015)],[6400,()=>beep(320,500,.5,.015)],[8000,()=>beep(340,620,.9,.018)],[9420,()=>beep(1200,300,.2)],[9900,C=>say(pick(['ברח! '+C.e.left,'כמעט! '+C.e.left]),2200)]]};

/* ---------- music ---------- */
/* 23. surfs on the real song line at the bottom, which rolls under him */
G.surf={n:'גולש על שם השיר',d:12600,live:1,real:1,start:C=>{C.s=H.strip();C.w=Math.min(96,C.s.W/2-14)},
 wv:(x,t)=>(7*sin(x/34-t*2.1)+2*sin(x/15+t*1.3))*pl(.6,1.6,11,12.2,t),x:t=>kf([[0,-.6],[2,-.6],[4.6,.9],[6.4,-.1],[8.6,-.95],[11,.1]],t),jp:t=>54*sin(cl((t-6)/.95)*PI),
 p:(t,C)=>{const x=C.s.W/2+G.surf.x(t)*C.w;return C.s.at(x,15+G.surf.wv(x,t)+G.surf.jp(t))},
 at:(t,C)=>{const p=G.surf.p(t,C),q=cl(pl(.2,1.2,11.4,12.4,t));return{x:mix(0,p[0]-M,q),y:mix(-16,p[1]-M-146,q),sc:.42}},sl:(t,C)=>{const x=C.s.W/2+G.surf.x(t)*C.w;return-(x-C.s.W/2)/C.s.r-(G.surf.wv(x+8,t)-G.surf.wv(x-8,t))/16},
 act:(t,C)=>{const a=G.surf.sl(t,C),j=pl(6,6.2,6.75,6.95,t),b=.06*sin(t*5);return pose(t,{noShadow:1,L:[.47,-.5-.25*a+b-.35*j],R:[-.47,-.5+.25*a-b-.35*j],lean:a*.5,sq:1-.06*sin(cl((t-6.95)/.4)*PI),look:Math.sign(G.surf.x(t+.1)-G.surf.x(t-.1))*.6,mouth:j>.2?'open':'smile',happy:j>.3||t>8.6&&t<10.8,eyeY:.06})},
 over:(c,t,C)=>{C.s.draw(c,x=>({h:G.surf.wv(x,t)}));const q=pl(.8,1.4,11.2,11.8,t),a=G.surf.sl(t,C)*(1-pl(6,6.2,6.8,7,t)),p=C.P(0,-.07);c.save();c.globalAlpha*=q;at(c,p[0],p[1]+4,a+.3*pl(6,6.3,6.5,6.9,t),c=>{c.beginPath();c.moveTo(-42,-3);c.quadraticCurveTo(-20,7,28,5);c.quadraticCurveTo(46,2,51,-8);c.quadraticCurveTo(36,-3,-42,-3);c.closePath();st(c,W.warm,3,'#5a3a1c')});
  for(let i=0;i<7;i++){const f=(t*1.5+i/7)%1;c.save();c.globalAlpha*=(1-f)*(1-pl(6,6.1,6.9,7,t));dot(c,p[0]-42-f*30,p[1]-f*22*(1+(i%3)*.4)+f*f*20,3,'#dff6ff');c.restore()}c.restore()},
 ev:[[6000,()=>beep(500,1200,.4,.02)],[6980,()=>beep(300,200,.12,.04)]]};
/* 24. pulls a letter off the song's name and sings into it */
G.mic={n:'שר לתוך אות',d:12600,live:1,real:1,start:C=>{C.s=H.strip();C.b=60/(H.mus().bpm||110);const l=C.s.let1;C.l=l.t;C.la=l;C.home=C.s.at((l.a+l.b)/2,0)},at:(t,C)=>({x:mix(0,(C.home[0]-M)*.6,pl(.5,1.2,2.6,3.3,t)+pl(8.6,9.3,10.6,11.4,t)),y:-14,sc:.56}),
 act:(t,C)=>{const hm=C.home,sd=C.sd=hm[0]>=M?1:-1,g=pl(1.3,1.9,2.2,2.6,t)+pl(9.4,9.9,10.4,10.8,t),sg=pl(2.7,3.2,9,9.4,t),b=sin(t/C.b*PI),mh=C.head?C.U(C.head[0],C.head[1]):[0,-.7],mc=[mh[0]+sd*.13,mh[1]+.24],reach=C.U(...hm),l=Math.hypot(reach[0],reach[1]+.4),z=Math.min(1,.62/l),far=[reach[0]*z,-.4+(reach[1]+.4)*z],H1=mix2(mix2([sd*.37,-.3],far,g),mc,sg);C.lp=mix2(C.home||hm,C.P(mc[0],mc[1]-.05),sm(2,2.7,t)*(1-sm(9.4,10.1,t)));C.sg=sg;const hi=pl(6.6,6.9,8.3,8.7,t);
  return pose(t,{[sd>0?'L':'R']:H1,[sd>0?'R':'L']:mix2([-sd*.37,-.3],[-sd*(.44+.03*b),-.62-.34*hi],sg),front:sg>.3?[sd>0?'L':'R']:null,tilt:.08*b*sg,lean:-sd*.1*hi,look:g>.3&&sg<.3?sd*.6:0,eyeY:g>.3&&sg<.3?.16:0,eyeH:hi>.3?.12:1,happy:sg>.4&&hi<.3&&t%2.4>1.2,mouth:sg>.5?(sin(t*9)>-.2?'open':'smile'):'smile',hop:.02*abs(b)*sg})},
 over:(c,t,C)=>{const o=t>2&&t<10.1,l=C.la,th=C.s.th((l.a+l.b)/2)-PI/2;C.s.draw(c,x=>o&&x>=l.a&&x<l.b?{skip:1}:null);if(o){const q=sm(2,2.7,t)*(1-sm(9.4,10.1,t));at(c,C.lp[0],C.lp[1],mix(th,C.sd*.35,q),c=>tx(c,C.l,0,0,mix(19,26,q),'#e8e8e8',{w:600}))}const s=C.sg||0;if(s>.5)for(let i=0;i<4;i++){const f=(t*.55+i/4)%1,p=C.P((i%2?1:-1)*(.4+f*.35),-.7-f*.35);note(c,p[0]+6*sin(t*4+i),p[1],f,i%2?'#1ed760':W.pink,i%3?'♪':'♫')}},
 ev:[[2050,()=>beep(500,900,.08)],[3300,()=>say(pick(['לה לה להההה','כולם ביחד!']),1700)],[6700,()=>say('והפזמוןןן',1400)],[10100,()=>beep(900,500,.08)],[10500,()=>say(pick(['תודה, הייתם קהל נהדר','החזרתי את האות']),1500)]]};
/* 25. the real ring is the record: he spins and scratches it, on the beat */
G.dj={n:'מתקלט על הטבעת',d:12800,live:1,real:1,start:C=>{C.m=H.mus();C.b=60/(C.m.bpm||110);C.A=H.arcs();C.n=H.nowA();C.s=H.strip()},hide:t=>'all now',at:t=>({x:78*pl(.4,1.4,11.2,12.2,t),y:-24,sc:.56}),
 sc:(t,C)=>{const s=(a,b)=>pl(a,a+.1,b-.1,b,t);return .55*(s(4,5.7)*sin(t*PI*2/C.b*.5)+s(7.5,9.3)*sin(t*PI*2/C.b))},
 an:(t,C)=>TAU*3*kf([[1.7,0],[11,1]],t)+G.dj.sc(t,C),
 act:(t,C)=>{const b=sin(t/C.b*PI),on=pl(1.2,1.8,10.9,11.4,t),sc=pl(4,4.2,5.5,5.8,t)+pl(7.5,7.7,9.1,9.4,t),a=.14+.4*G.dj.sc(t,C),p=C.U(M+cos(a)*212,M+sin(a)*212),up=pl(5.9,6.3,7.1,7.5,t);return pose(t,{L:mix2([.37,-.3],p,on),R:mix2([-.37,-.3],sc>.4?[-.26,-.72]:[-.44,-.6-.4*up-.05*abs(b)],on),front:sc>.4?['R']:null,hop:.045*abs(b)*on,tilt:.07*b*on,look:sc>.4?.7:.2*b,eyeH:sc>.4?.7:1,happy:up>.3||t>9.6,mouth:up>.3?'open':'smile'})},
 under:(c,t,C)=>{ring(c,C,G.dj.an(t,C),0);C.s.draw(c)},
 over:(c,t,C)=>{const f=C.head;if(f){const q=pl(.8,1.3,11.6,12,t),r=f[2];c.save();c.globalAlpha*=q;at(c,f[0],f[1],0,c=>{c.beginPath();c.arc(0,r*.02,r*1.12,PI*1.04,PI*1.96);st(c,'#e8e8e8',4.4);for(const s of[-1,1])rr(c,s*r*1.1-r*.17,-r*.24,r*.34,r*.56,r*.14,'#1ed760',2.6,'#0c2415')});c.restore()}for(let i=0;i<3;i++){const q=(t*.5+i/3)%1;note(c,M-110+i*70,M-60-q*46,t>1.5&&t<11?q:0,i%2?W.pink:'#1ed760')}},
 ev:[[2000,C=>say(pick(['דיג׳יי פיקורו על העמדה','תגביר'+H.gn('','י')+' קצת']),1800)],[4100,()=>beep(300,900,.12,.025)],[4500,()=>beep(900,300,.12,.025)],[7600,()=>beep(300,900,.1,.025)],[8000,()=>beep(900,300,.1,.025)],[8400,()=>beep(300,900,.1,.025)],[9700,()=>say(pick(['ידיים למעלה!','והקהל משתגע']),1700)]]};

/* ---------- packages, headlines, messages ---------- */
/* 26. shakes the package by his ear and guesses what is inside */
G.shake={n:'מנער את החבילה',d:11600,live:1,real:1,start:C=>{C.b=H.packXY();C.sd=C.b.x<M?-1:1},at:(t,C)=>({x:(C.b.x-M)*.5*pl(.2,1,10,11,t),y:-14,sc:.56}),
 sh:t=>pl(3,3.2,4.1,4.3,t)+pl(5.2,5.4,6.6,6.8,t),
 act:(t,C)=>{const up=pl(1.5,2.4,8.6,9.5,t),s=G.shake.sh(t),j=s*.045*sin(t*30),be=pl(.9,1.3,1.6,2.2,t)+pl(8.9,9.3,9.6,10,t),b=C.U(C.b.x,C.b.y),B=C.B=[mix(b[0],C.sd*.42,up)+j,mix(b[1],-.62,up)],on=pl(1,1.5,9.5,10,t);return pose(t,{L:mix2([.37,-.3],[B[0]+.12,B[1]+.05],on),R:mix2([-.37,-.3],[B[0]-.12,B[1]+.05],on),front:t>1&&t<9.9?['L','R']:null,tilt:C.sd*.16*up,lean:C.sd*.03*up+j,sq:1-.06*be,look:t>6.8&&t<8.4?-C.sd*.4:up>.4?C.sd*.7:0,eyeY:t>6.8&&t<8.4?-.16:up<.4?.14:0,eyeH:s>.3?.5:1,mouth:s>.3?'flat':t>6.9&&t<8.4?'o':'smile',happy:t>10})},
 over:(c,t,C)=>{if(!C.B)return;const p=C.P(C.B[0],C.B[1]),up=pl(1.5,2.4,8.6,9.5,t),s=G.shake.sh(t);H.packDraw(c,p[0],p[1],-.12*up+.12*s*sin(t*30));if(s>.2)for(const k of[-1,1])for(let i=0;i<2;i++){c.save();c.globalAlpha*=s*.8;c.beginPath();c.arc(p[0],p[1],22+i*8,k>0?-.35:PI-.35,k>0?.35:PI+.35);st(c,'#fff',2.4);c.restore()}},
 ev:[...[3100,3400,3700,5300,5600,5900,6200].map(m=>[m,()=>beep(190+Math.random()*90,150,.05,.04)]),[4400,()=>say('ששש... מקשיב',1000)],[7000,()=>say(pick(['נשמע כמו גרביים','או לגו, או מנורה','משהו שלא היית צריך'.replace('היית צריך',H.gn('היית צריך','היית צריכה')),'זה בטח בשבילי']),2300)]]};
function wrap(c,s,z,m){const L=[];let k='';for(const w of String(s).split(/\s+/)){const q=k?k+' '+w:w;if(k&&wd(c,q,z,600)>m){L.push(k);k=w}else k=q}if(k)L.push(k);if(L.length>2){L.length=2;L[1]+='…'}return L}
/* 29. folds a message that was read into a paper plane and lets it fly off the screen */
G.plane={n:'מעיף מטוס נייר',d:11800,live:1,start:C=>{C.t=H.msg()},at:()=>({x:-34,y:-14,sc:.56}),
 act:(t,C)=>{const fo=pl(1.4,1.9,3.9,4.3,t),h=pl(4,4.4,5.9,6,t),bk=pl(5,5.5,5.7,5.85,t),th=pl(5.8,5.92,6.3,6.8,t),wv=pl(8,8.4,9.8,10.2,t),k=.04*sin(t*9);let L=[.37,-.3],R=[-.37,-.3];L=mix2(L,[.2+k,-.42],fo);R=mix2(R,[-.12-k,-.42],fo);L=mix2(L,[mix(.5,.3,bk),mix(-.72,-.86,bk)],h);L=mix2(L,[.6,-.8],th);L=mix2(L,[.42+.06*sin(t*10),-.92],wv);C.h1=L;return pose(t,{L,R,front:fo>.4?['L','R']:null,look:fo>.3?.1:t>4?.8:0,eyeY:fo>.3?.16:t>5.9&&t<8.4?-.16:0,eyeH:bk>.4?.6:1,lean:-.1*bk+.12*th,mouth:t>6&&t<7.6?'o':fo>.3?'flat':'smile',happy:t>8.2})},
 over:(c,t,C)=>{const f=sm(1.7,3.9,t),h=C.P(...(C.h1||[0,0])),fold=C.P(.04,-.44),co=[mix(M,fold[0],sm(1,1.9,t)),mix(M-96,fold[1],sm(1,1.9,t))],q=sm(4,4.4,t),g=t-5.9;let x=mix(co[0],h[0]+4,q),y=mix(co[1],h[1]-9,q),r=-.35*q;if(g>0){const a=C.P(.6,-.8),u=g/2.7;/* one loop, then out over the rim */const lp=cl((u-.28)/.4),an=lp*TAU;x=a[0]-40+u*70+(lp>0?56*sin(an):0)+Math.max(0,u-.68)*640;y=a[1]-8-u*70-(lp>0?50*(1-cos(an)):0)-Math.max(0,u-.68)*300;r=-.4-an;if(u>1.25)return}
  c.save();c.globalAlpha*=sm(.3,.9,t);if(f<.98){const w=mix(230,62,f),hh=mix(74,30,f);at(c,x,y,.05*sin(t*9)*sm(1.7,2,t)*(1-f),c=>{rr(c,-w/2,-hh/2,w,hh,8*(1-f)+2,'#b9ad95',2,W.paper);if(f<.35){c.save();c.globalAlpha*=1-f/.35;const T=wrap(c,C.t,19,200);T.forEach((z,i)=>tx(c,z,0,(i-(T.length-1)/2)*23,19,W.ink,{w:600,max:206}));c.restore()}if(f>.25){ln(c,[[-w/2,0],[w/2,0]],'#b9ad95',2);if(f>.6)ln(c,[[w/2,0],[0,-hh/2]],'#b9ad95',2)}})}
  else at(c,x,y,r,c=>{ln(c,[[34,0],[-26,-20],[-15,-2]],'#8c8472',2,W.paper,1);ln(c,[[34,0],[-15,-2],[-20,13]],'#8c8472',2,'#d8ccb2',1)});c.restore();
  if(g>0&&g<3){c.save();c.globalAlpha*=.4*(1-g/3);c.setLineDash([5,8]);const a=C.P(.6,-.8);c.beginPath();for(let u=0;u<Math.min(1.2,g/2.7);u+=.02){const lp=cl((u-.28)/.4),an=lp*TAU,X=a[0]-40+u*70+(lp>0?56*sin(an):0)+Math.max(0,u-.68)*640,Y=a[1]-8-u*70-(lp>0?50*(1-cos(an)):0)-Math.max(0,u-.68)*300;u?c.lineTo(X,Y):c.moveTo(X,Y)}st(c,'#fff',2);c.setLineDash([]);c.restore()}},
 ev:[[2100,()=>beep(900,700,.05,.02)],[2800,()=>beep(900,700,.05,.02)],[3500,()=>beep(900,700,.05,.02)],[5900,()=>beep(400,1300,.6,.02)],[8300,()=>say(pick(['נשלח בדואר אוויר','ביי הודעה, קראנו אותך']),1900)]]};
/* 30. runs in the real ring (its arcs turn under him) like a hamster until it carries him over and he drops */
G.wheel={n:'רץ בטבעת כמו אוגר',d:13600,live:1,real:1,start:C=>{C.A=H.arcs();C.n=H.nowA();const A=G.wheel.an(13.6);C.k=TAU*Math.round(A/TAU*.6)/A},hide:()=>'all now',sp:t=>kf([[1.6,0],[3.4,3.6],[6.6,8.6],[7.4,9],[8.4,3],[9.6,0]],t),
 an:t=>{let a=0;for(let x=0;x<t;x+=.05)a+=G.wheel.sp(x)*.05;return a},
 pos:t=>{/* angle from the bottom of the wheel, and how far he is from the rim after he lets go */const a=kf([[1.6,0],[3.4,.2],[4.6,-.1],[6.4,.5],[7.3,.9]],t);if(t<7.3)return[a,0];return[.9+(PI*1.02-.9)*sm(7.2,8.35,t),0]},
 at:(t,C)=>{const R=206,h=.40*270,q=sm(.4,1.5,t),fl=cl((t-8.4)/.55),back=sm(10.9,11.9,t),[a]=G.wheel.pos(t);let x=sin(a)*R,y=cos(a)*R;/* feet on the rim: the middle of his body is .55h towards the centre */const cx=sin(a)*(R-.5*h),cy=cos(a)*(R-.5*h);x=cx;y=cy+.5*h;if(t>8.4){y=mix(y,R,fl*fl)-26*abs(sin(cl((t-8.95)/.45)*PI));x=mix(x,0,fl)}return{x:mix(0,x,q)*(1-back),y:mix(mix(-16,y-140,q),-16,back),sc:mix(.5,.4,q)+.1*back}},
 act:(t,C)=>{const s=G.wheel.sp(t),rn=pl(1.6,2.2,7.2,7.6,t),[a]=G.wheel.pos(t),ph=G.wheel.an(t)*1.9,ca=pl(7.2,7.5,8.4,8.5,t),dz=pl(8.95,9.1,10.9,11.3,t),f=cl(s/9);return pose(t,{noShadow:t<11.4?1:undefined,L:rn?mix2([.37,-.3],[.4+.08*cos(ph),-.45+.16*sin(ph)],rn):ca?[.45,-.95]:dz?[.42,-.16]:null,R:rn?mix2([-.37,-.3],[-.4+.08*cos(ph),-.45-.16*sin(ph)],rn):ca?[-.45,-.95]:dz?[-.42,-.16]:null,hop:.045*abs(sin(ph))*rn,lean:-a*.62*(t<8.4?1:0)+.16*rn*f,sq:1-.17*pl(8.93,9.02,9.4,9.8,t),look:ca>.3?0:dz>.3?.6*sin(t*6):.8*rn,eyeH:ca>.3?1.3:dz>.3?.55:1-.25*f*rn,mouth:ca>.3||dz>.3||f>.75?'o':rn?'smile':undefined,happy:t>1.8&&t<4.4||t>11.8,tilt:.12*sin(t*3)*dz})},
 under:(c,t,C)=>{const s=G.wheel.sp(t);ring(c,C,-G.wheel.an(t)*C.k,s);const v=cl((s-4)/5);if(v>0)for(let i=0;i<5;i++){const b=PI/2+.5+((i*.37+t*1.6)%1)*.8;c.save();c.globalAlpha*=v*.7;c.beginPath();c.arc(M,M,140+i*13,b,b+.22);st(c,'#fff',2.4);c.restore()}},
 over:(c,t,C)=>stars(c,C,t,pl(9.1,9.3,10.8,11.2,t)),
 ev:[...Array.from({length:12},(_,i)=>[1900+i*430-i*i*8,()=>beep(320+i*18,300,.03,.02)]),[7400,()=>beep(400,1100,.9,.025)],[8950,()=>beep(180,80,.25,.06)],[11700,()=>say(pick(['מי עצר את הגלגל?','עשיתי חמישה קילומטר','הגלגל ניצח']),1800)]]};
/* ---------- Gal 2026-12-24, second round: 98-112 ---------- */
const nxt=C=>{ckS(C);C.nx=H.nextI()},line=(c,y,r,x)=>at(c,M+(x||0),y,r||0,c=>H.nextDraw(c,y)),FT=y=>y-M-140;/* FT: feet at screen height y */
/* 98. hangs on the clock and swings */
G.hang={n:'נתלה על השעון',d:12200,live:1,real:1,start:ckS,w:t=>.34*sin((t-2)*2.6)*pl(2,3,7.6,8.4,t),
 at:(t,C)=>{const q=pl(1.2,2,8.4,9.1,t),w=G.hang.w(t),y=FT(C.y0+178);return{x:sin(w)*120*q,y:mix(-16,y-24*(1-cos(w)),q)-(t<2?26*sin(cl((t-1.2)/.8)*PI):0),sc:.5}},
 act:(t,C)=>{const q=pl(1.3,1.9,8.3,8.6,t),w=G.hang.w(t),c=C.cy=C.y0+7*q+3*abs(w)*q,h=s=>C.U(M+s*22,c+13+s*w*20);return pose(t,{noShadow:q>.3?1:undefined,L:mix2([.37,-.3],h(1),q),R:mix2([-.37,-.3],h(-1),q),lean:-w*.8*q,look:w*2,eyeH:t>7&&t<8.4?1.2:1,happy:t>3.4&&t<6.6||t>10,mouth:t>3&&t<7?'open':t>7&&t<8.6?'o':undefined})},
 over:(c,t,C)=>{const y=C.cy||C.y0,r=G.hang.w(t)*.5;clk(c,C,(i,x)=>({y:y+(x-M)*r+4*damp(t-8.5,18,4),r}))},
 ev:[[1950,()=>beep(300,500,.12,.04)],[3500,()=>say(pick(['וויייי!','נתלה על הזמן']),1700)],[7000,()=>say('איך יורדים?',1200)],[8450,()=>beep(700,250,.35,.03)],[10200,()=>say(pick(['השעון מחזיק חזק','עוד פעם? אחר כך']),1500)]]};
/* 99. straightens the clock like a picture on a wall */
G.picture={n:'מיישר את השעון כמו תמונה',d:12400,live:1,real:1,start:ckS,r:t=>kf([[.5,0],[1,.17],[2.4,.17],[3.2,-.13],[4.6,-.13],[5.4,.05],[6.6,.05],[7,0]],t),
 at:t=>({x:0,y:mix(-16,-104,pl(.8,1.7,7.4,8.4,t)),sc:.46}),
 act:(t,C)=>{const r=G.picture.r(t),a=pl(1.7,2.3,3.2,3.6,t),b=pl(3.9,4.5,5.4,5.8,t),d=pl(6.2,6.6,7,7.4,t),ck=pl(3.4,3.7,4,4.3,t)+pl(5.6,5.8,6.2,6.4,t),ok=pl(8.6,9,10.6,11,t);return pose(t,{L:mix2(mix2([.37,-.3],C.U(M+36,C.y0+12+36*r),Math.max(a,d)),[.44,-.62],ok),R:mix2([-.37,-.3],C.U(M-36,C.y0+12-36*r),b),eyeY:-.17*pl(1,1.6,8,8.6,t),tilt:.2*ck*(t<5?1:-1),eyeH:1-.35*ck,look:0,mouth:ok>.4?'smile':'flat',happy:t>9})},
 over:(c,t,C)=>{const r=G.picture.r(t);clk(c,C,(i,x)=>({y:C.y0+(x-M)*r,r}))},
 ev:[[1900,()=>say('זה עקום',1100)],[3150,()=>beep(620,500,.07)],[3500,()=>say('עכשיו לצד השני',1100)],[5350,()=>beep(500,620,.07)],[7000,()=>beep(620,1000,.1)],[8700,()=>say(pick(['ישר כמו סרגל','עכשיו אפשר לעבוד']),1800)]]};
/* 100. walks on the next-meeting line like a tightrope */
{const X=(t,C)=>C.w*kf([[1.8,-1],[3.4,-.45],[4,-.45],[5.4,.2],[6.6,.2],[8.4,1]],t),wo=t=>sin(t*3.1)*.09*pl(1.9,2.4,8.2,8.6,t)+.32*sin((t-5.4)*6.5)*pl(5.4,5.7,6.2,6.7,t),RY=(t,C)=>mix(C.nx.y,268,pl(.3,1.5,9.8,11.2,t));
G.tightrope={n:'לוליין על שורת הפגישה',d:12600,live:1,real:1,start:C=>{nxt(C);C.w=60},
 at:(t,C)=>{const q=pl(1.1,1.8,8.7,9.5,t),x=X(t,C),sg=5*(1-Math.pow(x/(C.w*1.6),2));return{x:x*q,y:mix(-16,FT(RY(t,C)+12+sg),q)-30*(sin(cl((t-1.1)/.7)*PI)+sin(cl((t-8.7)/.8)*PI)),sc:.44}},
 act:(t,C)=>{const w=wo(t),q=pl(1.8,2.3,8.4,8.8,t),pn=pl(5.4,5.7,6.3,6.7,t);return pose(t,{noShadow:q>.2?1:undefined,L:mix2([.37,-.3],[.5,-.56-w*1.1],q),R:mix2([-.37,-.3],[-.5,-.56+w*1.1],q),lean:w,look:q*.6,eyeY:.12*q,eyeH:pn>.3?1.3:1,mouth:pn>.3?'o':q>.3?'flat':undefined,happy:t>9.4,hop:.015*abs(sin(t*6))*q*(1-pn)})},
 under:(c,t,C)=>{clk(c,C);if(!C.wm){C.wm=1;C.w=Math.max(34,Math.min(112,wd(c,C.nx.t,21,500)/2-16))}const x=X(t,C),q=pl(1.8,2,8.4,8.9,t);line(c,RY(t,C)+5*q,q*(x/C.w*.035+.02*wo(t)))},
 ev:[[1500,()=>say('לא להסתכל למטה',1400)],[5450,()=>{beep(700,300,.3,.03);say('ווואו וואו וואו',1100)}],[8800,()=>beep(500,1100,.14)],[9700,()=>say(pick(['תודה, תודה!','הגעתי לפגישה בשלום']),1900)]]}}
/* 101. holds the next-meeting line up like a sign at a protest */
G.protest={n:'מפגין עם שורת הפגישה',d:12200,live:1,real:1,start:nxt,on:t=>pl(1.4,2.3,9.4,10.6,t),
 at:t=>({x:44*sin((t-2.4)*1.3)*pl(2.4,3.2,8.4,9.2,t),y:mix(-16,-10,G.protest.on(t))-6*abs(sin(t*4.2))*pl(2.6,3,8.6,9,t),sc:.5}),
 act:(t,C)=>{const q=G.protest.on(t),b=.05*sin(t*4.2)*pl(2.6,3,8.6,9,t),y=C.ly=mix(C.nx.y,C.P(0,-1.36+b)[1],q),up=pl(1.1,1.8,10,10.9,t);C.lx=(C.P(0,0)[0]-M)*q;return pose(t,{L:mix2([.37,-.3],[.3,-1.08+b],up*q),R:mix2([-.37,-.3],[-.3,-1.08+b],up*q),lean:.05*sin(t*2.1)*q,look:.6*cos((t-2.4)*1.3)*q,mouth:q>.6?(sin(t*7)>-.1?'open':'flat'):undefined,eyeH:1-.2*q,happy:t>10.8})},
 over:(c,t,C)=>{clk(c,C);const y=C.ly??C.nx.y,q=G.protest.on(t),r=.05*sin(t*4.2)*q;if(q>.6){c.save();c.globalAlpha*=(q-.6)/.4;for(const s of[-1,1])ln(c,[C.P(s*.3,-1.06),[M+C.lx+s*C.h*.3,y+14]],W.warm,4);c.restore()}line(c,y,r,C.lx)},
 ev:[[2700,()=>say('הפסקה! עכשיו!',1700)],[5200,()=>say(pick(['פחות פגישות! יותר נשנושים!','העם דורש קפה!']),2100)],[8200,()=>say(pick(['לא נזוז! טוב, קצת נזוז','מי איתי?']),1700)]]};
/* 102. wipes the words at the top with a cloth */
{const A=t=>-PI/2+kf([[1.8,-.3],[2.6,.05],[3.2,-.2],[4.2,.3],[4.8,.02],[5.8,.34],[6.4,.2]],t);
G.wipe={n:'מנקה את הכיתוב למעלה',d:11600,live:1,real:1,start:ckS,at:t=>({x:76*cos(A(t))/.3*pl(1,1.8,6.8,7.8,t)*.9,y:mix(-16,-104,pl(.8,1.7,7,8,t)),sc:.46}),
 act:(t,C)=>{const a=A(t),q=pl(1.2,1.8,6.7,7.2,t),r=200+5*sin(t*16),h=C.h1=mix2([.37,-.3],C.U(M+cos(a)*r,M+sin(a)*r),q);return pose(t,{L:h,look:q*.5*sin(t*2),eyeY:-.18*q,mouth:q>.4?'flat':t>8?'smile':undefined,eyeH:1-.25*q,happy:t>8.4,lean:.03*sin(t*16)*q})},
 over:(c,t,C)=>{H.topDraw(c);clk(c,C);const q=pl(1.1,1.5,8.8,9.4,t),p=C.P(...(C.h1||[.37,-.3]));c.save();c.globalAlpha*=q;at(c,p[0],p[1],.2*sin(t*16),c=>{ln(c,[[-13,-9],[11,-11],[14,6],[4,11],[-11,8]],W.gold,2.4,'#3a2f10',1);ln(c,[[-6,-3],[7,-4]],W.gold,1.8)});c.restore();const g=pl(6.6,6.9,8.2,9,t);if(g>0)for(let i=0;i<5;i++){const a=-PI/2+(i-2)*.17,s=(4+3*sin(t*6+i*1.9))*g,x=M+cos(a)*208,y=M+sin(a)*208;ln(c,[[x-s,y],[x+s,y]],'#fff',2);ln(c,[[x,y-s],[x,y+s]],'#fff',2)}},
 ev:[[2000,()=>beep(900,1100,.1,.012)],[3300,()=>beep(900,1150,.1,.012)],[4400,()=>beep(950,1200,.1,.012)],[5000,()=>say('מי נגע פה עם הידיים?',1400)],[6650,()=>beep(1200,2000,.22,.03)],[8000,()=>say(pick(['מבריק','היום נראה נקי']),1600)]]}}
/* 103. the arcs become a ladder */
G.ladder={n:'מטפס על הקשתות כמו סולם',d:14200,live:1,start:C=>{C.A=H.arcs();C.R=C.A.filter(a=>!a.past).concat(C.A.filter(a=>a.past)).slice(0,5);C.n=C.R.length},hide:()=>'all',real:1,
 q:(i,t,C)=>sm(.5+i*.3,1.5+i*.3,t)*(1-sm(11+(C.n-1-i)*.2,12.3+(C.n-1-i)*.2,t)),up:(t,C)=>(C.n-1)*pl(3.4,3.5+(C.n-1)*.75,9.2,9.9,t),RY:i=>M+92-i*36,
 at:(t,C)=>{const u=G.ladder.up(t,C),on=pl(2.9,3.4,10,10.6,t),st1=Math.floor(u)+sm(.25,.75,u%1);return{x:mix(-86,42,on)*(1-sm(11,12,t)),y:mix(-16,FT(G.ladder.RY(st1)+17),on),sc:.38}},
 act:(t,C)=>{const u=G.ladder.up(t,C),on=pl(3,3.4,9.2,9.5,t),st1=Math.floor(u),f=u%1,g=k=>C.U(M+42,G.ladder.RY(Math.min(C.n-1,k))-3),tp=pl(6.9,7.3,8.8,9.1,t),a=[g(st1+2+(st1%2?sm(0,.6,f):0)),g(st1+2+(st1%2?0:sm(0,.6,f)))];return pose(t,{noShadow:on>.2?1:undefined,L:mix2(mix2([.37,-.3],[.2,Math.max(-.95,a[0][1])],on),[.44,-.95+.05*sin(t*9)],tp),R:mix2(mix2([-.37,-.3],[-.2,Math.max(-.95,a[1][1])],on),[-.2,-.86],tp),front:tp>.3?['R']:null,eyeY:on>.4&&tp<.3?-.16:0,look:tp>.3?.8*sin((t-7)*1.9):t<3?.7:0,mouth:t>9.2&&t<10?'open':tp>.3?'smile':on>.4?'flat':undefined,happy:t>9.2&&t<11})},
 under:(c,t,C)=>{for(const a of C.A){const i=C.R.indexOf(a),q=i<0?0:G.ladder.q(i,t,C),S={x:M+42,y:G.ladder.RY(i),r:0,len:74,b:.02};c.save();c.globalAlpha*=mix(a.past?.25:.8,1,q);bar(c,pts(q>0?mixS(home(a),S,q):home(a)),a.c,a.R<222&&q<.5?5:7);c.restore()}},
 ev:[[1700,()=>beep(400,600,.08)],[2100,()=>beep(500,700,.08)],[2500,()=>beep(600,800,.08)],[3400,()=>beep(400,460,.05)],[4200,()=>beep(460,520,.05)],[5000,()=>beep(520,580,.05)],[7200,()=>say(pick(['מפה רואים כבר את מחר','כל פגישה היא שלב']),1900)],[9250,()=>beep(1000,300,.6,.03)],[12600,()=>say('הסולם חזר להיות יום',1400)]]};
/* 104. leans on an arc like on a railing and looks at you */
G.rail={n:'נשען על קשת',d:11600,live:1,real:1,start:C=>{const f=H.arcs(),k=a=>abs(sin(a.mid)-.05);C.a=f.sort((p,q)=>k(p)-k(q))[0];C.sd=cos(C.a.mid)>=0?1:-1},hide:()=>'m',
 at:(t,C)=>{const q=pl(.5,1.7,9.6,10.8,t),N=near(C.a.mid,132);return{x:mix(0,N[0]*1.08,q),y:mix(-16,N[1],q),sc:.48}},
 act:(t,C)=>{const q=C.q=pl(1.7,2.4,9,9.6,t),a=C.a.mid,sl=pl(6,6.12,6.3,6.8,t),h=C.U(M+cos(a)*(218+4*q),M+sin(a)*(218+4*q)),s=C.sd,H1=mix2([s*.37,-.3],h,q),wv=pl(3.4,3.8,5,5.4,t),O=mix2([-s*.37,-.3],[-s*.42,-.86+.07*sin(t*9)],wv);return pose(t,{L:s>0?H1:O,R:s>0?O:H1,lean:s*.17*q+s*.16*sl,look:0,eyeH:sl>.3?1.3:1-.22*pl(2.6,3,5.8,6,t),mouth:sl>.3?'o':'smile',happy:t>7.4&&t<9})},
 over:(c,t,C)=>{const a=C.a;c.save();c.globalAlpha*=a.past?.25:.8;bar(c,pts(home({...a,R:a.R+3*(C.q||0)+4*damp(t-6.05,20,4)})),a.c,a.R<222?5:7);c.restore()},
 ev:[[2500,()=>say(pick(['מה המצב?','בא לפה הרבה?']),1800)],[6050,()=>beep(700,300,.15,.04)],[7300,()=>say(pick(['התכוונתי לזה','רחב פה, המעקה']),1800)]]};
/* 105. salutes a finished meeting and says goodbye */
G.salute={n:'מצדיע לפגישה שעברה',d:10800,live:1,start:C=>{const L=H.arcs().filter(a=>a.past);C.a=L[L.length-1];C.sd=cos(C.a.mid)>=0?1:-1},
 at:(t,C)=>{const q=pl(.4,1.6,8.8,10,t),N=near(C.a.mid,118);return{x:mix(0,N[0],q),y:mix(-16,N[1],q),sc:.5}},
 act:(t,C)=>{const s=C.sd,sa=pl(2,2.3,4.8,5.1,t),wv=pl(6,6.4,7.9,8.3,t),A=mix2([-s*.37,-.3],[-s*.19,-.88],sa),B=mix2([s*.37,-.3],[s*.48,-.8+.07*sin(t*8)],wv);return pose(t,{L:s>0?B:A,R:s>0?A:B,front:sa>.4?[s>0?'R':'L']:null,sq:1+.05*sa,look:s*.7,eyeY:sin(C.a.mid)*.14,eyeH:sa>.4?1.1:1,mouth:sa>.4?'flat':'smile',happy:t>7&&t<8.6})},
 over:(c,t,C)=>{const g=pl(2.2,3,4.8,7.6,t);if(g>0){c.save();c.globalAlpha*=g*.9;c.shadowColor=C.a.c;c.shadowBlur=20;bar(c,pts(home(C.a)),C.a.c,8);c.restore()}},
 ev:[[2250,()=>beep(520,520,.12,.04)],[2450,()=>beep(780,780,.3,.04)],[3000,C=>say(C.a.t?'תודה על השירות, '+C.a.t:'תודה על השירות',2300)],[6600,()=>say(pick(['ביי ביי','יש פגישות שלא שוכחים']),1700)]]};
/* 106. the white dot is a torch */
G.torch=(()=>{const an=(t,C)=>{const k=kf([[2.6,.5],[4,1.15],[5.1,.35],[6.4,-1.1],[7.3,-.5],[8.3,.6]],t);return PI/2-k*C.sd},hd=(t,C)=>[C.sd*.45,-.55+.03*sin(t*4)],D=take({d:12000,T:[1.2,2,8.8,10.2],k:'now',r:7,hold:1,base:t=>[34*sin((t-2.6)*1),-16],
 play:(t,C)=>C.P(...hd(t,C)),act:(t,C)=>{const a=an(t,C),on=pl(2.2,2.7,8.5,8.9,t);return{look:on>.3?cos(a)*.95:undefined,eyeY:on>.3?.12*sin(a):0,eyeH:1-.2*on,mouth:t>7.3&&t<8.4?'o':'flat',lean:cos(a)*.08*on}},
 under:(c,t,C)=>{const q=pl(2.2,2.6,8.4,8.8,t)*(t>4.4&&t<4.75?.25+.75*(sin(t*50)>0):1);if(q<=0||!C.S.length)return;const a=an(t,C),x=C.S[0],y=C.S[1],R=250,g=c.createRadialGradient(x,y,4,x,y,R);g.addColorStop(0,'rgba(255,246,214,.55)');g.addColorStop(1,'rgba(255,246,214,0)');c.save();c.globalAlpha*=q;c.fillStyle=g;c.beginPath();c.moveTo(x,y);c.arc(x,y,R,a-.3,a+.3);c.closePath();c.fill();c.restore()},
 ev:[[2300,()=>beep(1800,1800,.02,.05)],[3000,()=>say('איפה הנחתי את זה...',1600)],[4500,()=>beep(1500,1500,.02,.04)],[6500,()=>say(pick(['גם פה לא','יש פה מישהו?']),1300)],[8500,()=>say(pick(['לא משנה, שכחתי מה חיפשתי','מצאתי! את הנקודה']),1900)]]});D.n='מחפש עם הנקודה כמו פנס';return D})();
/* 107. bowls the white dot along the rim */
G.bowl=(()=>{const R0=4.1,D=take({d:12200,T:[1.2,2,8.5,9.7],k:'now',r:9,
 play:(t,C)=>{const sw=kf([[2.5,0],[3.4,1],[4.1,-1]],t),h=C.P(C.sd*(.42-.3*sw),-.32+.08*abs(sw)*(sw>0?-1:1));if(t<R0)return h;const a0=PI/2-C.sd*.35,g=rim(a0,222),e=(t-R0)/.35;if(!C.h0)C.h0=h;if(e<1)return mix2(C.h0,g,e);let d=(C.ang-a0)*C.sd*-1;d=((d%TAU)+TAU)%TAU;if(d<1)d+=TAU;/* starts towards the side he threw it to and rolls all the way home */const q=1-Math.pow(1-cl((t-R0-.35)/3.7),1.7);return rim(a0-C.sd*d*q,222)},
 act:(t,C)=>{const sw=kf([[2.5,0],[3.4,1],[4.1,-1],[4.8,-.4],[5.4,0]],t),on=pl(2.3,2.6,4.6,5.4,t),w=t>4.4&&t<8.4,u=w?C.U(...C.S):[0,0];return{main:on>.02?mix2([C.sd*.37,-.3],[C.sd*(.42-.3*sw),-.32+.08*abs(sw)*(sw>0?-1:1)],on):undefined,lean:C.sd*(.1*sw*-1)*on,sq:1-.1*on*abs(sw),look:w?Math.max(-1,Math.min(1,u[0]*1.2)):undefined,eyeY:w?Math.max(-.2,Math.min(.16,(u[1]+.6)*.2)):0,mouth:w?'o':'smile',happy:t>8.4&&t<11}},
 over:(c,t,C,on)=>{if(!on||C.aw<.4)return;c.save();c.globalAlpha*=C.aw;for(const[a,r]of[[0,0],[2.1,0],[4.2,0]])dot(c,C.S[0]+cos(a+t*5)*3.4,C.S[1]+sin(a+t*5)*3.4,1.3,'#222');c.restore()},
 ev:[[4100,()=>beep(180,120,.12,.06)],[4500,()=>beep(140,170,3.4,.018)],[5200,()=>say('קדימה, קדימה...',1400)],[8450,()=>beep(900,1500,.16,.05)],[8800,()=>say(pick(['סטרייק!','ישר לשעה הנכונה']),1800)]]});D.n='באולינג לאורך השפה';return D})();
/* 108. reaches for the end of the day, cannot get there */
G.reach={n:'מושיט יד לסוף היום',d:11200,live:1,start:C=>{C.e=H.eod();C.E=rim(C.e.a,222);C.sd=cos(C.e.a)>=0?1:-1},
 at:(t,C)=>({x:C.sd*44*pl(.6,1.4,9,10,t),y:-16,sc:.54}),r:t=>pl(1.6,2.6,3.2,3.5,t)*.8+pl(3.7,5,6.2,6.5,t),
 act:(t,C)=>{const r=G.reach.r(t),s=C.sd,g=C.P(s*.3,-.5),D=[C.E[0]-g[0],C.E[1]-g[1]],l=Math.hypot(...D)||1,k=Math.max(0,l-26)*Math.min(1,r),h=C.U(g[0]+D[0]/l*k,g[1]+D[1]/l*k+1.4*sin(t*38)*pl(4.8,5.2,6.2,6.4,t)),rs=[s*.37,-.3],H1=r>0?mix2(rs,h,cl(r*3)):rs,sad=pl(6.6,7,8.8,9.4,t),aw=pl(4.9,5.6,6.2,7,t);H.shift('eod',cos(C.e.a)*5*aw,sin(C.e.a)*5*aw);return pose(t,{[s>0?'L':'R']:H1,lean:s*.2*Math.min(1,r),look:sad>.4?0:s*.85,eyeY:sad>.4?.1:sin(C.e.a)*.15,eyeH:r>.8?.55:sad>.4?.8:1,mouth:r>.8?'flat':sad>.4?'flat':undefined,sq:1-.07*sad,happy:t>10})},
 over:(c,t,C)=>{const q=pl(4.9,5.3,6.2,6.6,t);if(q>0){c.save();c.globalAlpha*=q*.8;dot(c,C.E[0],C.E[1],12+2*sin(t*6),null,C.e.c,2);c.restore()}},
 ev:[[1700,()=>beep(300,450,.8,.012)],[3900,()=>beep(300,620,1.6,.015)],[5200,()=>say('עוד... קצת...',1300)],[6500,()=>beep(500,200,.3,.03)],[7000,C=>say(C.e.left,2300)]]};
/* 109. dances on the song's name like on a stage */
G.stage={n:'רוקד על שורת השיר',d:12800,live:1,real:1,start:C=>{const m=H.mus();C.s=H.strip();C.b=60/(m.bpm||110);while(C.b<.42)C.b*=2;C.w=Math.min(74,C.s.W/2-14)},
 x:(t,C)=>C.w*kf([[1.8,0],[3.2,-1],[4.2,-1],[5.8,.9],[6.8,.9],[8,0]],t),bt:(t,C)=>abs(sin(t/C.b*PI))*pl(1.6,2,10.6,11,t),dip:(x,t,C)=>-5*(1-G.stage.bt(t,C))*pl(1.6,2,10.6,11,t)*Math.exp(-Math.pow((x-(C.s.W/2-G.stage.x(t,C)))/40,2)),
 at:(t,C)=>{const cx=C.s.W/2-G.stage.x(t,C),q=pl(.4,1.5,11.3,12.4,t),p=C.s.at(cx,4+G.stage.dip(cx,t,C)+12*G.stage.bt(t,C));return{x:mix(0,p[0]-M,q),y:mix(-16,FT(p[1]),q),sc:.44}},
 act:(t,C)=>{const b=sin(t/C.b*PI),on=pl(1.5,2,10.6,11.2,t),up=pl(6.9,7.2,8.2,8.5,t),sp=pl(9,9.3,10.4,10.8,t),A=[.44,-.62-.24*b],B=[-.44,-.62+.24*b];return pose(t,{noShadow:1,L:mix2([.37,-.3],mix2(mix2(A,[.34,-1.05],up),[.5,-.86],sp),on),R:mix2([-.37,-.3],mix2(mix2(B,[-.34,-1.05],up),[-.44,-.36],sp),on),tilt:.1*b*on,lean:.07*b*on,sq:1-.05*(1-abs(b))*on,look:.5*b*on,mouth:up>.4?'open':'smile',happy:t%3.4>1.9||up>.4||sp>.4})},
 over:(c,t,C)=>{C.s.draw(c,x=>({h:G.stage.dip(x,t,C)}));for(let i=0;i<3;i++){const u=(t*.5+i/3)%1,p=C.P((i-1)*.6,-1);note(c,p[0]+6*sin(t*3+i),p[1]-u*40,t>2&&t<10.8?u:0,i%2?W.pink:'#1ed760')}},ev:[[9050,()=>beep(700,1300,.14,.03)]]};
/* ---------- the real package ---------- */
const pk0=C=>{C.b=H.packXY();C.sd=C.b.x<M?-1:1},pkAt=(d,sc)=>(t,C)=>{const q=pl(.4,1.5,C.D-1.7,C.D-.6,t);return{x:mix(0,C.b.x-M-C.sd*d,q),y:mix(-16,FT(Math.max(C.b.y+24,364)),q),sc}};
/* 110. drums on it */
{const T=[2,2.4,2.8,3,3.2,3.8,4.2,4.6,4.8,5,5.7,5.9,6.1,6.3,6.5,6.7,6.9,7.1,7.6];
G.drum={n:'מתופף על החבילה',d:11200,live:1,real:1,start:C=>{pk0(C);C.D=11.2},at:pkAt(46,.46),hit:(t,k)=>T.reduce((a,x,i)=>k==null||i%2===k||i===T.length-1?Math.max(a,pl(x-.12,x,x+.02,x+.16,t)):a,0),
 act:(t,C)=>{const on=pl(1.4,1.8,8,8.5,t),s=C.sd,p=C.U(C.b.x,C.b.y-12),h=k=>{const v=G.drum.hit(t,k);return[p[0]+(k?-.09:.09),p[1]-.3*(1-v)]},w=pl(8.4,8.8,9.6,10,t);return pose(t,{L:mix2(mix2([.37,-.3],h(0),on),[.4,-.95],w),R:mix2(mix2([-.37,-.3],h(1),on),[-.4,-.95],w),front:on>.3?['L','R']:null,lean:s*.16*on,look:on?s*.55:0,eyeY:.12*on,tilt:.05*sin(t*8)*on,hop:.02*G.drum.hit(t)*on,mouth:t>5.6&&t<7.6||w>.3?'open':'smile',happy:t>5.6&&t<7.7||w>.3})},
 over:(c,t,C)=>{const v=G.drum.hit(t),[x,y]=[C.b.x,C.b.y];c.save();c.translate(x,y+11);c.scale(1+.07*v,1-.13*v);H.packDraw(c,0,-11,0);c.restore();for(const T0 of T){const u=(t-T0)/.4;if(u>0&&u<1){c.save();c.globalAlpha*=(1-u)*.6;for(const s of[-1,1]){c.beginPath();c.arc(x,y,20+u*14,s>0?-.5:PI-.5,s>0?.5:PI+.5);st(c,'#fff',2)}c.restore()}}},
 ev:[...T.map((x,i)=>[x*1000,()=>beep(i%2?170:230,90,.08,.06)]),[8500,()=>say(pick(['בה דום טסס!','תודה, הופעה כל יום']),1800)]]}}
/* 111. struggles to lift it; it is light */
G.lift={n:'מרים חבילה כבדה. או לא',d:12000,live:1,real:1,start:C=>{pk0(C);C.D=12},at:pkAt(34,.5),
 act:(t,C)=>{const s=C.sd,on=pl(1.4,2,10,10.5,t),st1=pl(2.2,2.8,5.2,5.5,t),wp=pl(5.5,5.8,6.1,6.4,t),up=pl(6.4,6.62,9,9.9,t),b=C.U(C.b.x,C.b.y),j=st1*sin(t*42),B=C.B=[mix(b[0],0,up)+.004*j,mix(b[1],-1.2,up)-.03*st1*abs(sin(t*2.4))-(.16*sin(cl((t-7.4)/.6)*PI)+.16*sin(cl((t-8.2)/.6)*PI))];return pose(t,{L:mix2(mix2([.37,-.3],[B[0]+.11,B[1]+.06],on),[.2,-.78],wp),R:mix2(mix2([-.37,-.3],[B[0]-.11,B[1]+.06],on),[-.37,-.3],wp),front:t<6.3||t>9.4&&t<10.5?['L','R']:null,lean:s*.16*on*(1-up)-s*.1*st1,sq:1-.1*st1,eyeH:st1>.4?.3:up>.3&&t<7.6?1.3:1,look:up>.3?0:s*.6,eyeY:up>.3?-.18:.12*on,mouth:st1>.4?'flat':up>.3&&t<7.4?'o':'smile',happy:t>7.6&&t<9.2||t>11})},
 over:(c,t,C)=>{if(!C.B)return;const p=C.P(...C.B),s=pl(2.4,2.9,5.2,5.5,t);H.packDraw(c,p[0],p[1],.03*s*sin(t*40));if(s>0)for(let i=0;i<4;i++){const u=(t*1.1+i*.25)%1,q=C.P((i%2?1:-1)*(.3+u*.2),-.85+u*u*.5-u*.25);c.save();c.globalAlpha*=s*(1-u);dot(c,q[0],q[1],3.2,W.blue);c.restore()}},
 ev:[[2500,()=>beep(160,220,.9,.02)],[3300,()=>say('כבדה... מאוד...',1700)],[4200,()=>beep(160,260,1,.02)],[6420,()=>beep(400,1200,.16,.04)],[7000,()=>say(pick(['אה. היא ריקה?','רגע, היא קלה!']),1800)],[9900,()=>beep(260,180,.08,.05)]]};
/* 112. guards it with folded arms */
G.guard={n:'שומר על החבילה',d:12200,live:1,real:1,start:C=>{pk0(C);C.D=12.2},at:pkAt(52,.52),
 act:(t,C)=>{const s=C.sd,f=pl(1.6,2.2,9.6,10.1,t),lk=kf([[2.4,0],[2.9,-.9],[4,-.9],[4.5,.9],[5.6,.9],[6.1,0]],t),st1=pl(6.4,6.7,8.2,8.6,t),pt1=pl(6.9,7.2,8,8.3,t);return pose(t,{L:mix2(mix2([.37,-.3],[-.13,-.43],f),s>0?[.3,-.2]:[-.13,-.43],s>0?pt1:0),R:mix2(mix2([-.37,-.3],[.13,-.37],f),s<0?[-.3,-.2]:[.13,-.37],s<0?pt1:0),front:f>.3?['L','R']:null,look:f*lk,eyeH:1-.5*f+.1*st1,eyeY:0,sq:1+.04*f,lean:.05*lk*f,mouth:'flat',hop:.012*Math.max(0,sin(t*9))*pl(8.4,8.6,9.2,9.4,t),happy:t>10.6})},
 over:(c,t,C)=>H.packDraw(c,C.b.x,C.b.y,0),
 ev:[[2800,()=>beep(200,200,.08,.03)],[4400,()=>beep(200,200,.08,.03)],[6600,()=>say(pick(['רק עם תעודה מזהה','החבילה הזאת לא פנויה לשיחות']),2100)],[9900,()=>say(pick(['המשמרת נגמרה','הכול בטוח']),1500)]]};
for(const k in G)G[k].game=1;
return{body:G,eyes:window.BuddyEyeGames?window.BuddyEyeGames(H,K,{kf,pt,pts,mixS,bar,arc,home,rim,note,wrap}):{}}};
