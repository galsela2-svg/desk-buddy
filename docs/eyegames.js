/* Pikoro's 30 eye games with what is on the screen (Gal 2026-12-24: 45-52 and 61-82). Eyes only, no body.
   Gal 2026-12-24: only things that are really on the screen at that moment, at their real place, size and look. Never draw a stand-in (big clock, sun, headline); the simulator's NEED table keeps a game from starting when its thing is not shown.
   def: d (ms), start(C), eyes(t,C) -> [left,right] = where each eye is, hide(t,C) -> names of real things the game draws itself meanwhile
   ('clk','now','next','song','pack','m:<arc>','all' = the arcs), under/over(c,t,C) = drawn behind / in front of the eyes, ev = [[ms,fn]].
   An eye: {x,y,w,h, r = turn, gx,gy = gaze, cl = closed 0-1, hap = laughing arc, top,tilt,bot = lids, col, dot}. The simulator (eyeOn) draws them in the owner's own eye style and
   blends from and back to the resting eyes. Every borrowed thing starts at its real place and goes back there. When each game runs: "situations" block in the simulator. */
window.BuddyEyeGames=function(H,K,Z){
'use strict';
const{M,W,cl,sm,pl,mix,mix2,ob,damp,st,ln,rr,dot,tx,wd,at,col,say,pick,beep,carton,cloud,flare}=K,{kf,pt,pts,mixS,bar,arc,home,rim,note,wrap}=Z;
const PI=Math.PI,TAU=PI*2,sin=Math.sin,cos=Math.cos,abs=Math.abs,G={};
const e=(x,y,s=1,o)=>({x,y,w:96*s,h:94*s,r:0,gx:0,gy:0,cl:0,...o});
/* both eyes round x,y at size s, turned r together */
const two=(x,y,s=1,o={},r=0)=>[-1,1].map(d=>e(x+d*86*s*cos(r),y+d*86*s*sin(r),s,{r,...o}));
const to=(E,p)=>{E.gx=Math.max(-1.1,Math.min(1.1,(p[0]-E.x)/110));E.gy=Math.max(-1,Math.min(1,(p[1]-E.y)/110));return E};
const see=(E,p)=>E.map(q=>to(q,p));
const bk=(t,...T)=>T.reduce((a,b)=>Math.max(a,pl(b-.09,b,b+.03,b+.15,t)),0);
const hx=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)),mc=(a,b,q)=>{const A=hx(a),B=hx(b);return'#'+A.map((v,i)=>Math.round(mix(v,B[i],cl(q))).toString(16).padStart(2,'0')).join('')};
const now=()=>rim(H.nowA(),222),ball=(c,p,r=6)=>dot(c,p[0],p[1],r,'#fff');
const spark=(c,x,y,r,a,k='#fff')=>{if(a<=0)return;c.save();c.globalAlpha*=a;for(const d of[0,PI/2])ln(c,[[x-cos(d)*r,y-sin(d)*r],[x+cos(d)*r,y+sin(d)*r]],k,2.6);c.restore()};
/* the real clock (32 px, its own place at the top) while he moves it or one of its characters: f(i). q takes it to x,y and back */
function clock(c,C,q,x,y,f,T){const S=C.s,X=mix(M,x,q),Y=mix(C.ck.y,y,q),zz=32;c.save();c.globalAlpha*=.95;c.translate(X,Y);if(T)T(c);const w=[...S].map(h=>wd(c,h,zz,500)),W0=w.reduce((a,b)=>a+b,0);let p=-W0/2;C.at=[];[...S].forEach((h,i)=>{const m=p+w[i]/2;p+=w[i];C.at.push([X+m,Y,w[i]]);const o=f&&f(i)||{};at(c,m+(o.x||0),o.y||0,o.r||0,c=>{if(o.a!=null)c.globalAlpha*=o.a;tx(c,h,0,0,zz,o.c||'#fff',{ltr:1,w:500})},o.k)});c.restore()}
const ck=C=>{C.ck=H.clkH();C.s=H.clock()};
const arcs=()=>H.arcs().slice(0,6);
const inR=(a,r)=>[M+cos(a.mid)*r,M+sin(a.mid)*r];
const barS=(c,S,a,w)=>bar(c,pts(S),a.c,w);

/* 45. the eyes are the bats, the white dot is the ball */
{const T=[2.4,3.25,4.05,4.8,5.5,6.15,6.75,7.3],Y=[180,290,210,300,170,270,200,262];
G.pong={n:'פינג פונג עם הנקודה',d:10600,start:C=>{C.n=now()},hide:()=>['now'],
 b:(t,C)=>{if(t<1.1)return C.n;if(t<T[0])return mix2(C.n,[92,Y[0]],sm(1.1,T[0],t));for(let i=1;i<T.length;i++)if(t<T[i]){const q=(t-T[i-1])/(T[i]-T[i-1]),a=i%2?92:374,b=i%2?374:92;return[mix(a,b,q),mix(Y[i-1],Y[i],q)-26*sin(q*PI)]}const q=(t-T[7])/.35;if(q<1)return[mix(374,455,q),262];const h=Math.atan2(29,222),n=H.nowA();let d=n-h;while(d<0)d+=TAU;return rim(h+d*sm(7.65,9.2,t),222)},
 eyes:(t,C)=>{const b=C.b=G.pong.b(t,C),L=[],lo=t>7.3;for(const s of[0,1]){const k=T.map((x,i)=>i%2===s?[x,Y[i]]:null).filter(Boolean);let y=kf([[1.2,233],...k],t);if(lo&&s)y=kf([[7.3,262],[7.5,205],[8,300]],t);let hit=0;T.forEach((x,i)=>{if(i%2===s&&!(i===7))hit+=pl(x-.05,x,x+.03,x+.2,t)});L.push(to(e((s?414:52)+(s?1:-1)*9*hit,y,1,{w:44+8*hit,h:120-14*hit,hap:!s&&t>7.7&&t<9,cl:s&&t>7.9&&t<8.9?.35:0,top:s&&lo?.3:.04,bot:.03}),b))}return L},
 over:(c,t,C)=>{c.save();c.globalAlpha*=.35*pl(1,1.6,7.2,7.8,t);c.setLineDash([9,13]);ln(c,[[M,60],[M,350]],'#fff',2.4);c.setLineDash([]);c.restore();for(let i=5;i>0;i--){const p=G.pong.b(t-i*.022,C);c.save();c.globalAlpha*=.13*(6-i);ball(c,p,5);c.restore()}ball(c,C.b,mix(5,8,pl(1.1,1.6,8.6,9.2,t)))},
 ev:[...T.slice(0,7).map((x,i)=>[x*1000,()=>beep(i%2?520:420,i%2?540:440,.05,.04)]),[7650,()=>{beep(400,180,.3);say(pick(['נקודה לשמאל!','הימנית ישנה','משחקון!']),1900)}]]}}
/* 46. limbo under the next-meeting line */
G.limbo={n:'לימבו מתחת לפגישה',d:11200,start:C=>{C.x=H.nextI()},hide:()=>[],
 ly:(t,C)=>kf([[.5,C.x.y],[1.5,212],[4.8,212],[5.6,262],[9,262],[10.2,C.x.y]],t),
 eyes:(t,C)=>{const y=G.limbo.ly(t,C),x=kf([[.4,M],[1.5,96],[2.2,96],[4.6,374],[6,374],[8.6,100],[10,M]],t),u=pl(2.1,2.7,4.1,4.6,t)*.52+pl(5.9,6.6,8.1,8.6,t)*.72,s=.62;C.x0=x;const E=two(x,mix(mix(233,y<230?y-70:y-78,pl(.6,1.5,9,10.2,t)*(1-sm(.0,1,u/.5))),y+24+94*s*(1-u)*.5,cl(u/.5)),mix(1,s,pl(.4,1.4,9.4,10.4,t)));for(const q of E){q.h*=1-u;q.w*=1+.32*u;q.gy=u>.2?-.5:.3;q.gx=(t>2.2&&t<4.6?.7:t>6&&t<8.6?-.7:0);q.bot=u>.2?.1:.26}C.u=u;return E},
 over:(c,t,C)=>{const y=G.limbo.ly(t,C),w=.05*damp(t-7.5,18,2.2)+.02*damp(t-3.4,18,3),q=pl(.6,1.4,9.2,10,t);if(q>0){c.save();c.globalAlpha*=q*.7;for(const s of[-1,1])ln(c,[[M+s*158,y-8],[M+s*158,348]],W.warm,4);c.restore()}H.shift('next',0,y-C.x.y,w);at(c,M,y,w,c=>{c.globalAlpha*=q;ln(c,[[-156,16],[156,16]],W.warm,5)})},
 ev:[[1700,()=>say(pick(['כמה נמוך אתם יכולים?','לימבו!']),1500)],[4650,()=>{beep(600,900,.1);say('עוד יותר נמוך',1200)}],[7500,()=>beep(260,200,.1)],[8700,()=>{beep(700,1100,.12);say(pick(['עברתי! כמעט בלי לגעת','גמיש זה השם השני שלי']),1700)}]]};
/* 47. blows at the hour, it swings like a sign */
G.blow={n:'נושף על השעה',d:10200,start:ck,hide:()=>['clk'],puff:t=>pl(2.6,2.8,3.4,3.7,t)+pl(5.2,5.4,6.4,6.7,t),
 eyes:(t,C)=>{const b=G.blow.puff(t),i=pl(1.9,2.5,2.55,2.7,t)+pl(4.5,5.1,5.15,5.3,t),E=two(M,mix(C.ck.y+152,C.ck.y+162,b)-8*i,.8+.08*i);for(const q of E){q.gy=-.75;q.gx=.35*sin((t-2.7)*3.1)*(t>3.6?1:0);q.h*=1-.42*b;q.top=.12+.18*b;q.bot=.26+.14*b;q.x+=(q.x<M?1:-1)*13*b;q.hap=t>7.4&&t<9}return E},
 over:(c,t,C)=>{const a=(.3*damp(t-2.75,3.1,.5)*(t<5.3?1:0)+.55*damp(t-5.3,3.1,.55))*(1-sm(7.8,8.8,t));c.save();c.translate(M,-10);c.rotate(a);c.translate(-M,10);clock(c,C,0,M,0);c.restore();
  const b=G.blow.puff(t);if(b>0)for(let i=0;i<9;i++){const f=(t*1.9+i*.37)%1,x=M+(i-4)*(7+f*15),y=C.ck.y+112-f*76;c.save();c.globalAlpha*=b*sin(f*PI)*.75;ln(c,[[x,y],[x+(i-4)*2,y-17]],'#cfe9ff',3);c.restore()}},
 ev:[[2650,()=>beep(900,500,.7,.012)],[5250,()=>beep(1000,400,1.1,.015)],[7000,()=>say(pick(['רוח של אחר הצהריים','הזמן עף','תראו איך היא מתנדנדת']),1900)]]};
/* 48. the white dot rolls round like a marble until they are dizzy */
G.marble={n:'גולה בטבעת',d:11400,start:C=>{C.a=H.nowA()},hide:()=>['now'],
 p:(t,C)=>{const q=sm(1,2,t)*(1-sm(8.4,9.6,t)),a=C.a+TAU*(5*(t<1?0:Math.pow(cl((t-1)/7.4),1.0)-.055*sin(cl((t-1)/7.4)*TAU)));return[M+cos(a)*(222-q*14*(1+sin(a*2))),M+sin(a)*(222-q*14*(1+sin(a*2)))]},
 eyes:(t,C)=>{const p=C.p=G.marble.p(t,C),dz=pl(6.2,7,9.4,10.2,t),E=two(M+(p[0]-M)*.09,M+(p[1]-M)*.09,.95,{},.16*sin(t*2.6)*dz);E.forEach((q,i)=>{to(q,p);if(dz>0){const a=t*7*(i?-1:1);q.gx=mix(q.gx,cos(a)*.8,dz);q.gy=mix(q.gy,sin(a)*.7,dz);q.y+=dz*9*sin(t*5+i*2);q.top=.14+.26*dz}});return E},
 over:(c,t,C)=>{for(let i=7;i>0;i--){const p=G.marble.p(t-i*.02,C);c.save();c.globalAlpha*=.08*(8-i);ball(c,p,6);c.restore()}const r=mix(5,9,pl(1,1.6,8.8,9.6,t)),p=C.p;ball(c,p,r);dot(c,p[0]+r*.25*cos(t*9),p[1]+r*.25*sin(t*9),r*.4*pl(1,1.6,8.8,9.6,t),'#8fb9d8')},
 ev:[[1100,()=>beep(300,340,.3,.015)],[2600,()=>beep(320,360,.3,.015)],[4100,()=>beep(340,380,.3,.015)],[6700,()=>say(pick(['רגע... איפה היא עכשיו?','עצרו את הגולה']),1900)],[9700,()=>say('הכול מסתובב',1300)]]};
/* 49. the clock is a pillow for a minute */
G.pillow={n:'מנמנם על השעון',d:12600,start:ck,hide:()=>['clk'],
 eyes:(t,C)=>{const q=pl(1.4,2.8,9.2,9.6,t),br=sin(t*1.7),wk=pl(9.2,9.35,10,10.6,t),E=two(mix(M,M-4,q),mix(233,212+2*br,q)-22*wk,mix(1,.46,q),{},.24*q);E.forEach((x,i)=>{x.cl=Math.max(pl(3+i*.7,4.2+i*.4,9.1,9.25,t),0);x.top=.14+.3*pl(1.8,3,9.1,9.3,t);x.gy=.5*q;if(wk>.2){x.h*=1.1;x.top=0;x.bot=.05;x.gx=i?.6:.6*cos(t*5)}});return E},
 under:(c,t,C)=>{const q=pl(.5,1.6,10,11.4,t),p=pl(2.2,2.8,9.2,9.5,t),b=sin(t*1.7);clock(c,C,q,M,254,i=>({y:p*(2.4*sin(i*PI/4)+1.2*b)}),c=>c.rotate(.05*p))},
 over:(c,t)=>{if(t>4.8&&t<9.1)for(let i=0;i<3;i++){const f=(t*.4+i/3)%1;c.save();c.globalAlpha*=sin(f*PI)*sm(4.8,5.4,t);tx(c,'z',M+66+f*36+sin(f*6)*5,196-f*84,14+f*12,'#fff',{w:700,ltr:1});c.restore()}},
 ev:[[2600,()=>say(pick(['רק לרגע...','כרית של זמן']),1500)],[9200,()=>beep(500,1200,.1)],[9500,()=>say(pick(['לא ישנתי!','מה השעה? אה, הנה']),1600)]]};
/* 50. goes over the day's arcs one by one and nods */
G.scan={n:'סורק את היום',d:12000,start:C=>{C.A=arcs().slice(0,5);C.n=C.A.length;C.u=7.6/C.n},hide:()=>[],
 eyes:(t,C)=>{const T0=1.2;let x=M,y=233,g=[0,0],nod=0;C.A.forEach((a,i)=>{const s=T0+i*C.u,q=sm(s-.1,s+.5,t),p=inR(a,96);x=mix(x,p[0],q);y=mix(y,p[1],q);g=mix2(g,[cos(a.mid)*1.05,sin(a.mid)*.95],q);nod+=sin(cl((t-s-.75)/.5)*PI)});const o=sm(9.3,10.4,t),E=two(mix(x,M,o),mix(y,233,o)+15*nod,mix(1,.58,pl(.6,1.4,9.4,10.4,t)));for(const q of E){q.gx=g[0]*(1-o);q.gy=g[1]*(1-o)+.5*nod;q.cl=.75*nod;q.hap=t>10&&t<11.3}return E},
 over:(c,t,C)=>C.A.forEach((a,i)=>{const s=1.2+i*C.u,q=pl(s+.3,s+.6,s+C.u,s+C.u+.4,t);if(q<=0)return;c.save();c.globalAlpha*=q;c.shadowColor=a.c;c.shadowBlur=18;bar(c,pts(home(a)),a.past?mc(a.c,'#000000',.3):a.c,11);c.shadowBlur=0;const v=pl(s+1,s+1.15,s+C.u,s+C.u+.4,t),p=inR(a,190);c.globalAlpha*=v;ln(c,[[p[0]-7,p[1]],[p[0]-1,p[1]+6],[p[0]+8,p[1]-7]],W.green,4);c.restore()}),
 ev:[[1400,()=>say(pick(['מה יש לנו היום','בודק את הלוז']),1500)],[9700,C=>say(pick(['ראיתי הכול. אפשר להמשיך','היום נראה לי בסדר']),1900)]]};
G.scan.ev.push(...[0,1,2,3,4].map(i=>[2100+i*1520,C=>i<C.n&&beep(700+i*70,900+i*70,.06)]));G.scan.ev.sort((a,b)=>a[0]-b[0]);
/* 51. takes the colour of the arc it touches */
G.chameleon={n:'זיקית',d:11600,start:C=>{const A=arcs(),s=new Set();C.A=A.filter(a=>!s.has(a.c)&&s.add(a.c)).slice(0,3);C.n=C.A.length;C.u=7/C.n},hide:()=>[],
 eyes:(t,C)=>{let x=M,y=233,k=col(),g=[0,0],to1=0;const b=k;C.A.forEach((a,i)=>{const s=1+i*C.u,q=sm(s,s+.7,t),p=inR(a,132);x=mix(x,p[0],q);y=mix(y,p[1],q);g=mix2(g,[cos(a.mid),sin(a.mid)],q);const h=pl(s+.65,s+.8,s+.9,s+1.2,t);to1+=h;x+=cos(a.mid)*16*h;y+=sin(a.mid)*16*h;k=mc(k,a.c,sm(s+.75,s+1.3,t))});const o=sm(8,9,t),bk2=sm(9.3,10,t),sh=pl(9.1,9.3,9.9,10.1,t);k=mc(k,b,bk2);C.k=k;const E=two(mix(x,M,o)+7*sh*sin(t*42),mix(y,233,o),mix(1,.52,pl(.5,1.3,8,9,t)));E.forEach((q,i)=>{q.col=k;q.gx=g[0]*(1-o);q.gy=g[1]*(1-o);if(t>8.2&&t<9.2){q.gx=i?-.8:.8;q.gy=.1}q.h*=1-.14*to1});return E},
 ev:[[1800,()=>beep(500,900,.12)],[2300,()=>say(pick(['אני עכשיו פגישה','מתאים לי הצבע?']),1700)],[8400,()=>say(pick(['רגע, מי זה?','איזה צבע הייתי?']),1400)],[9300,()=>beep(900,500,.3,.02)]]};
/* 52. swallows the dot, enjoys it and gives it back */
G.taste={n:'טועם נקודה',d:10400,start:C=>{C.n=now()},hide:()=>['now'],
 eyes:(t,C)=>{const up=pl(1,1.8,2.7,3.2,t),E=two(M+(C.n[0]-M)*.2*up,233+(C.n[1]-M)*.2*up,1),g=pl(2.55,2.7,2.8,3.1,t),j=t>3.1&&t<6.6,p=pl(7,7.35,7.4,7.5,t),sp=pl(7.42,7.5,7.6,7.9,t);E.forEach((q,i)=>{if(t<3)to(q,C.n);const m=j?.09*sin(t*11+(i?0:PI)):0;q.w*=1+m+(i?.2*g:0)+(i?0:.12*p-.2*sp);q.h*=1-m+(i?.2*g:0)+(i?0:.12*p-.2*sp);q.hap=t>4.2&&t<6.6;q.cl=t>3.2&&t<4.2?.6:0;if(t>6.6&&t<9.3)to(q,C.p||C.n);if(p>.1)q.gx=-.5});C.E=E;return E},
 over:(c,t,C)=>{let p;const R=C.E[1],L=C.E[0];if(t<1.7)p=C.n;else if(t<2.65)p=mix2(C.n,[R.x,R.y],Math.pow(cl((t-1.7)/.95),1.8));else if(t<7.45){const f=pl(3.2,3.5,6.3,6.6,t);if(f>0)for(let i=0;i<4;i++){const q=(t*.6+i/4)%1;spark(c,M+(i-1.5)*90,150-q*30,7,f*sin(q*PI),W.gold)}return}else{const q=sm(7.45,8.6,t);p=mix2([L.x,L.y],C.n,q);p[1]-=sin(q*PI)*50}C.p=p;ball(c,p,t<1.7||t>8.5?5:7)},
 ev:[[2650,()=>beep(700,300,.12,.05)],[4300,()=>say(pick(['ממממ. טעם של עכשיו','קצת מלוח','דקה טרייה']),1900)],[7430,()=>beep(300,900,.1,.05)],[8700,()=>say('טוב, מחזיר',1300)]]};

/* ---------- arcs ---------- */
/* 61. two arcs come down as angry eyebrows */
G.brows={n:'גבות מקשתות',d:10600,start:C=>{const A=arcs().filter(a=>!a.past),B=(A.length>1?A:arcs()).slice(0,2).sort((a,b)=>cos(a.mid)-cos(b.mid));C.B=B},hide:(t,C)=>C.B.map(a=>'m:'+a.k),
 eyes:(t,C)=>{const an=pl(2.4,2.9,5.6,6,t),su=pl(6.2,6.4,7.2,7.6,t),wg=pl(7.6,7.8,8.3,8.5,t),sh=pl(4,4.2,4.9,5.1,t),E=two(M+5*sh*sin(t*40),mix(233,246,pl(1.4,2.2,8.4,9.2,t)));E.forEach((q,i)=>{q.top=.14+.2*an-.14*su;q.tilt=.42*an;q.bot=.26-.2*su;q.gx=t>2.8&&t<4?.6*sin((t-2.8)*4):0;q.h*=1+.12*su;q.hap=wg>.5;if(t<2){to(q,inR(C.B[i],200))}});C.an=an;C.su=su;C.wg=wg;C.sh=sh;return E},
 over:(c,t,C)=>C.B.forEach((a,i)=>{const s=i?1:-1,q=sm(.8+i*.15,2+i*.15,t)*(1-sm(8.5,9.9,t)),L=Math.max(78,Math.min(104,a.R*a.da)),S={x:M+s*86+5*C.sh*sin(t*40),y:178+20*C.an-26*C.su-9*C.wg*sin(t*20+i*PI)-6,r:-s*.34*C.an+s*.1*C.su,len:L,b:.55-.3*C.an+.5*C.su};barS(c,mixS(home(a),S,q),a,mix(7,12,q))}),
 ev:[[2700,()=>{beep(220,170,.3,.04);say(pick(['מי קבע את זה לשמונה?','אני. רציני. מאוד.']),1900)}],[6250,()=>{beep(500,1100,.12);say(pick(['סתם!','הבהלתי אותך?']),1500)}]]};
/* 62. an arc bends into glasses */
{const P=(x,y,s)=>{const L=[];for(let i=0;i<=22;i++){const a=i/22*TAU;L.push([x-86*s+cos(a)*66*s,y+sin(a)*60*s])}for(let i=1;i<5;i++)L.push([x+mix(-20,20,i/5)*s,y-9*s*sin(i/5*PI)]);for(let i=0;i<=22;i++){const a=PI+i/22*TAU;L.push([x+86*s+cos(a)*66*s,y+sin(a)*60*s])}return L},N=50;
G.glasses={n:'משקפיים מקשת',d:10800,start:C=>{C.a=arc()},hide:(t,C)=>['m:'+C.a.k],
 eyes:(t,C)=>{const on=pl(1.9,2.4,8.6,9,t),sl=C.sl=pl(4.4,5.6,5.9,6.15,t),E=two(M,233,1);E.forEach((q,i)=>{q.w*=1-.14*on;q.h*=1-.14*on;if(t<2)to(q,inR(C.a,200));else if(t<4.4){q.gx=kf([[2.4,-.8],[3.2,.8],[3.3,-.8],[4.2,.8]],t);q.gy=.5}else if(t<6.2){q.gy=-.1+.4*sl;q.top=.14+.2*sl}q.h*=1+.1*pl(6.2,6.35,6.8,7.1,t);q.hap=t>7.4&&t<8.6;q.cl=q.cl||bk(t,3.25,6.9)});return E},
 over:(c,t,C)=>{const q=sm(.8,2.2,t)*(1-sm(8.8,10.2,t)),S=home(C.a),A=Array.from({length:N},(_,i)=>pt(S,i/(N-1)-.5)),B=P(M,233+22*C.sl,1);ln(c,A.map((a,i)=>mix2(a,B[i],q)),C.a.c,7);const g=pl(6.3,6.5,7,7.4,t);if(q>.95&&g>0)for(const s of[-1,1]){const x=M+s*86+mix(-40,40,cl((t-6.3)/.7));c.save();c.beginPath();c.arc(M+s*86,233,58,0,TAU);c.clip();c.globalAlpha*=.35*g;ln(c,[[x-14,290],[x+20,176]],'#fff',13);c.restore()}},
 ev:[[2300,()=>beep(700,1000,.08)],[2700,()=>say(pick(['עכשיו אני רואה את הסעיפים הקטנים','נראה לי חכם יותר']),1900)],[6150,()=>beep(900,1200,.06)],[7500,()=>say(pick(['מתאים לי, נכון?','פרופסור פיקורו']),1500)]]}}
/* 63. an arc is a trampoline, one eye up while the other is down */
G.tramp={n:'טרמפולינה',d:11200,start:C=>{C.a=arc()},hide:(t,C)=>['m:'+C.a.k],
 j:(t,i)=>{const f=pl(1.9,2.6,8,8.6,t),u=(t-1.9)/.86+(i&&t>4.6?.5*sm(4.6,5.6,t):0),q=u-Math.floor(u);return{f,h:4*q*(1-q),d:Math.max(0,1-Math.min(q,1-q)*8)}},
 eyes:(t,C)=>[0,1].map(i=>{const{f,h,d}=G.tramp.j(t,i),A=mix(80,190,sm(2,4,t)),s=mix(1,.74,pl(1,1.8,8.8,9.8,t)),y=mix(233,296-A*h+20*d,f),q=e(M+(i?1:-1)*86*s*(s<1?1.08:1),y,s);q.h*=1-.26*d*f+.13*h*f;q.w*=1+.2*d*f-.08*h*f;q.gy=f?mix(.5,-.6,h):.3;q.hap=f&&h>.55&&t>3.4;return q}),
 over:(c,t,C)=>{const q=sm(.7,1.8,t)*(1-sm(8.6,10,t)),S=home(C.a),B={x:M,y:334,r:0,len:290,b:-.08},P=pts(mixS(S,B,q));for(const i of[0,1]){const{f,d}=G.tramp.j(t,i),x=M+(i?1:-1)*70;for(const p of P)p[1]+=24*d*f*q*Math.exp(-Math.pow((p[0]-x)/52,2))}bar(c,P,C.a.c,8);c.save();c.globalAlpha*=pl(1.6,2,8.4,8.8,t);for(const s of[-1,1])ln(c,[[M+s*140,338],[M+s*150,362]],'#cfd6d6',4);c.restore()},
 ev:[...Array.from({length:7},(_,i)=>[1900+i*860,()=>beep(240+i*25,520+i*40,.13,.03)]),[4700,()=>say(pick(['ויי!','עכשיו לסירוגין','הקפיצה של הפגישה']),1500)]]};
G.tramp.ev.sort((a,b)=>a[0]-b[0]);
/* 64. a roller coaster along the arcs */
G.coaster={n:'רכבת הרים על הקשתות',d:11800,start:C=>{C.A=arcs();C.a0=C.A[0].mid-C.A[0].da/2-.5},hide:()=>[],
 a:(t,C)=>C.a0+TAU*2*(t<1.6?0:Math.pow(cl((t-1.6)/6.8),1.5)+.03*sin(cl((t-1.6)/6.8)*TAU*3)),
 eyes:(t,C)=>{const q=pl(.7,1.6,8.4,9.6,t),s=mix(1,.42,q);return[0,1].map(i=>{const a=G.coaster.a(t-(i?0:.0),C)-(i?0:.36),on=C.A.some(b=>{const d=Math.atan2(sin(a-b.mid),cos(a-b.mid));return abs(d)<b.da/2+.04});C['h'+i]=mix(C['h'+i]||0,on?1:0,.25);const R=172+14*C['h'+i]-13*(1-C['h'+i])*abs(sin(a*5)),p=[M+cos(a)*R,M+sin(a)*R],b=[M+(i?86:-86),233],E=e(...mix2(b,p,q),s);E.r=q>.98?a+PI/2+PI:Math.atan2(sin(a+PI*1.5),cos(a+PI*1.5))*q;E.gx=-.0+.9*q;E.gx=q>.5?.9:0;E.h*=1+.12*pl(5,6,8,8.4,t);E.w*=1+.1*pl(5,6,8,8.4,t);E.hap=t>3.4&&t<5.4;return E})},
 over:(c,t,C)=>{const v=pl(3.6,5,7.6,8.4,t);if(v>0){const a=G.coaster.a(t,C)-.62;c.save();for(let i=0;i<4;i++){c.globalAlpha=v*(.5-i*.1);c.beginPath();c.arc(M,M,150+i*15,a-.35-.1*i,a);st(c,'#fff',2.6)}c.restore()}},
 ev:[[1500,()=>say(pick(['מחזיקים חזק','כל הנוסעים לשבת']),1300)],[3400,()=>beep(300,900,1.2,.02)],[5600,()=>beep(900,400,1.2,.02)],[6300,()=>say('אאאאאא!',1400)],[9400,()=>say(pick(['שוב?','עברנו על כל היום בשבע שניות']),1700)]]};
/* 65. they stretch an arc like a rubber band until it snaps home */
G.rubber={n:'מותח קשת כמו גומי',d:10000,start:C=>{C.a=arc()},hide:(t,C)=>['m:'+C.a.k],
 eyes:(t,C)=>{const g=pl(1.8,2.2,6.1,6.14,t),x=C.x=kf([[1.6,66],[2.4,66],[3.3,96],[3.7,86],[4.8,138],[5.1,130],[6.05,166],[6.2,46],[6.6,96],[7.1,82]],t)*pl(.8,1.6,99,100,t)+86*(1-pl(.8,1.6,99,100,t)),k=pl(2.4,3.3,6,6.12,t),b=pl(6.12,6.2,6.3,6.6,t),wb=damp(t-6.2,16,2.6),E=[-1,1].map((s,i)=>{const q=e(M+s*x,233+(k>.5?1.6*sin(t*40+i)*k*sm(4.6,6,t):0),mix(1,.8,pl(.8,1.6,8,9,t)));q.gx=-s*(.85*g);q.w*=1+.12*k-.3*b;q.h*=1-.12*k+.22*b+.1*wb;q.top=.14+.16*k;q.bot=.26+.1*k;q.r=s*.1*wb;q.hap=t>7.4&&t<8.8;return q});C.g=g;return E},
 over:(c,t,C)=>{const S=home(C.a);if(t<6.1){const q=sm(.7,1.9,t),w=Math.max(20,2*C.x-70),B={x:M,y:236,r:0,len:w,b:.02};barS(c,mixS(S,B,q),C.a,mix(7,Math.max(3.4,Math.min(9,900/w)),q))}else{const u=cl((t-6.1)/.42),q=1-Math.pow(u,1.4),B={x:M,y:236,r:0,len:90,b:.4};const X=mixS(S,B,q);X.r+=u<1?TAU*(1-u)*1.5:0;const h=.7*damp(t-6.52,40,3);X.b=X.b+h*.4;barS(c,X,C.a,7);if(t>6.5&&t<7.1){const p=inR(C.a,212);for(let i=0;i<5;i++){const a=C.a.mid+PI+(i-2)*.4,k=(t-6.5)/.6;c.save();c.globalAlpha*=1-k;ln(c,[[p[0]+cos(a)*(12+k*18),p[1]+sin(a)*(12+k*18)],[p[0]+cos(a)*(20+k*28),p[1]+sin(a)*(20+k*28)]],C.a.c,3);c.restore()}}}},
 ev:[[2500,()=>beep(200,320,.8,.015)],[3900,()=>beep(240,480,.9,.015)],[5200,()=>{beep(300,700,.8,.018)}],[6120,()=>beep(1300,200,.2,.05)],[7000,()=>say(pick(['טוויינג!','חזרה למקום!']),1800)]]};
/* 66. gets closer to the arc of the next meeting, as close as the time that is left */
G.near={n:'מתקרב לפגישה',d:10800,start:C=>{const f=H.arcs().filter(a=>!a.past);C.a=f[0]||arc();C.x=H.line()},hide:()=>[],
 eyes:(t,C)=>{const a=C.a.mid,r=C.r=kf([[.8,0],[1.8,60],[2.7,60],[3.3,100],[4.2,100],[4.7,136],[7.4,136],[8,40],[9,0]],t),pr=pl(4.7,5,7.2,7.5,t),s=mix(1,.6,cl(r/100)),E=two(M+cos(a)*r,Math.max(136,233+sin(a)*r),s);const ax=abs(cos(a));E.forEach((q,i)=>{q.gx=cos(a)*cl(r/50);q.gy=sin(a)*cl(r/50);q.w*=1-.1*pr*ax;q.h*=1-.1*pr*(1-ax);q.x+=pr*(cos(a)<0?1:-1)*0+(ax>.6?(i?-1:1)*8*pr:0);q.cl=bk(t,2.2,3.8,5.6,6.6);if(t>7.9&&t<9.4)q.gx=q.gy=0});return E},
 over:(c,t,C)=>{const q=pl(2,2.6,7.4,8.2,t);if(q<=0)return;c.save();c.globalAlpha*=q*(.55+.45*sin(t*(4+5*sm(3,5,t))));c.shadowColor=C.a.c;c.shadowBlur=20;bar(c,pts(home(C.a)),C.a.c,12);c.restore()},
 ev:[[2000,()=>beep(400,420,.08,.02)],[3300,()=>beep(500,520,.08,.02)],[4700,()=>beep(600,640,.08,.03)],[5000,C=>say(C.x.in?C.x.in:'עוד מעט...',2300)],[7500,()=>say(pick(['סתם, יש זמן','אני אשמור עליה']),1500)]]};

/* ---------- the clock ---------- */
/* 68. sits on the digits and rocks */
G.seat={n:'יושב על השעון',d:11000,start:ck,hide:()=>['clk'],
 eyes:(t,C)=>{const q=pl(1.2,2.1,8.6,9.6,t),r=.13*sin(t*2.3)*pl(2.4,3.2,8,8.6,t),hp=40*sin(cl((t-1.2)/.9)*PI),s=mix(1,.46,q);C.r=r;const E=two(M+sin(r)*34,mix(233,224,q)-hp*q,s,{},r);E.forEach((x,i)=>{x.y+=q*3*abs(sin(t*2.3+i*PI/2));x.gx=q*.7*sin(t*1.15);x.gy=.1;x.hap=t>4.6&&t<7;x.bot=.3;x.cl=bk(t,3.4,7.6)});return E},
 under:(c,t,C)=>{const q=pl(.4,1.4,9.2,10.4,t),l=damp(t-2.1,16,4);clock(c,C,q,M,264,i=>({y:4*l+2*sin(t*2.3+i*.9)*pl(2.4,3.2,8,8.6,t)}),c=>c.rotate(C.r*.6))},
 ev:[[2100,()=>beep(300,200,.1,.04)],[2700,()=>say(pick(['נוח פה','ספסל עם נוף לטבעת']),1700)],[6500,()=>say(pick(['תגידו אם אני מסתיר','השעה מחזיקה אותי יפה']),1700)]]};
/* 69. rubs a digit until it shines */
G.polish={n:'מלטש ספרה',d:10800,start:C=>{ck(C);C.nx=H.nextI();C.i=pick([0,1,3,4])},hide:()=>['clk'],
 eyes:(t,C)=>{const q=pl(1.4,2.2,7.2,8,t),p=C.at&&C.at[C.i]||[M,150],rb=pl(2.2,2.5,6.2,6.6,t),s=mix(1,.42,q),dx=rb*11*sin(t*11);if(C.nx.on)H.shift('next',0,44*pl(1.2,1.9,7.6,8.4,t));const E=two(mix(M,p[0]+dx,q),mix(233,C.ck.y+44+rb*(-7+4*cos(t*22)),q),s,{},.12*rb*sin(t*11));E.forEach((x,i)=>{x.gy=-.7*q;x.hap=rb>.6&&t%2.2>.7;x.h*=1-.12*rb;if(t>6.6&&t<9.6){x.top=0;x.bot=t>7.3?.26:.05;x.h*=1.06}});return E},
 under:(c,t,C)=>{const s=sm(2.4,6.2,t);clock(c,C,0,M,0,i=>i===C.i?{c:mc(mc('#ffffff','#7b7468',pl(.8,1.5,99,100,t)),'#ffffff',s),k:1+.08*pl(6.4,6.7,7.4,7.9,t)}:{});const p=C.at[C.i];if(t>1&&s<1)for(let i=0;i<4;i++){c.save();c.globalAlpha*=(1-s)*.6*sm(1,1.6,t);dot(c,p[0]+(i%2?4:-4),p[1]-8+i*5,1.8+i%3*.7,'#57513f');c.restore()}},
 over:(c,t,C)=>{const p=C.at&&C.at[C.i];if(!p)return;const g=pl(6.4,6.7,8.2,8.9,t);if(g>0){flare(c,p[0],p[1],34,'#fff6d8',.35*g);for(let i=0;i<4;i++){const a=i*TAU/4+.6,k=.5+.5*sin(t*6+i*1.7);spark(c,p[0]+cos(a)*19,p[1]+sin(a)*21,3+5*k,g*k,W.gold)}}const r=pl(2.2,2.5,6.2,6.6,t);if(r>.3)for(let i=0;i<3;i++){const f=(t*1.7+i/3)%1;c.save();c.globalAlpha*=r*(1-f)*.6;dot(c,p[0]+(i-1)*17,p[1]+22-f*12,1.6+f*3,'#b9b2a6');c.restore()}},
 ev:[[2400,()=>beep(900,1100,.1,.015)],[3400,()=>beep(900,1150,.1,.015)],[4400,()=>beep(950,1200,.1,.015)],[5400,()=>beep(1000,1300,.1,.015)],[6450,()=>beep(1200,2000,.25,.03)],[6900,()=>say(pick(['מבריק!','עכשיו רואים את השעה','דקה כמו חדשה']),1800)]]};
/* 70. bumps into the hour by mistake, gets dizzy and straightens it */
G.bump={n:'נתקע בשעה',d:11600,start:C=>{ck(C);C.nx=H.nextI()},hide:()=>['clk'],
 eyes:(t,C)=>{const Y=C.ck.y;if(C.nx.on)H.shift('next',0,52*pl(1.2,1.9,7.7,8.4,t));const y=kf([[1.2,240],[1.8,250],[2.12,Y+42],[2.5,190],[5.6,190],[6.4,Y+48],[7.6,Y+42],[8.4,233]],t),dz=pl(2.2,2.5,4.9,5.6,t),h=pl(2.05,2.12,2.18,2.4,t),fx=pl(6.2,6.6,7.6,8,t),E=two(M+13*fx-10*pl(1.2,1.8,1.9,2.4,t),y,mix(1,.5,pl(1.2,2.05,7.8,8.8,t)),{},.18*sin(t*3.4)*dz);E.forEach((q,i)=>{q.h*=1-.35*h;q.w*=1+.2*h;if(dz>0){const a=t*8*(i?1:-1);q.gx=cos(a)*.85*dz;q.gy=sin(a)*.75*dz;q.top=.14+.2*dz}else if(t<1.9){q.gx=t<1.6?-.8:0;q.gy=t<1.6?.1:-.7}else{q.gy=-.8*pl(5.4,5.8,8.2,8.8,t);q.gx=.2*fx}q.hap=t>8.8&&t<10.2});C.dz=dz;return E},
 over:(c,t,C)=>{const a=t<2.12?0:(-.26+.24*damp(t-2.12,13,1.8))*(1-sm(6.4,7.6,t))+.03*damp(t-7.6,16,4);clock(c,C,0,M,0,i=>({y:t>2.12?4*damp(t-2.12-i*.05,22,3):0}),c=>c.rotate(a));if(C.dz>0)for(let i=0;i<4;i++){const k=t*4+i*TAU/4;at(c,M+cos(k)*84,158+sin(k)*14,k,c=>spark(c,0,0,7,C.dz,W.gold))}},
 ev:[[2120,()=>beep(180,80,.2,.06)],[2700,()=>say(pick(['אאוץ. מי שם פה שעה?','אני רואה ארבע שעות']),1900)],[6500,()=>beep(400,600,.5,.015)],[7650,()=>beep(900,1200,.08)],[8200,()=>say(pick(['ישר. כמעט','לא קרה כלום']),1500)]]};
/* 71. stares at the last digit until the minute changes. Started a few seconds before a real change; the time shown is always the real one */
G.minute={n:'מחכה שהדקה תתחלף',d:13000,start:ck,hide:()=>['clk'],
 eyes:(t,C)=>{const n=H.clock();if(C.ch==null&&t>1.6&&(n!==C.s||t>10)){C.ch=t;C.real=n!==C.s;C.old=C.s;C.s=n;beep(C.real?500:300,C.real?1300:200,.12,.05);say(C.real?pick(['אההה! היא זזה!','ראית?! דקה חדשה']):'כמעט... מצמצתי',1700)}const p=C.at&&C.at[4]||[M+80,130],u=C.ch==null?0:t-C.ch,j=C.ch==null?0:pl(0,.08,.5,1.1,u),w=pl(1,1.8,99,100,t)*(1-(C.ch==null?0:sm(1.4,2.2,u))),cr=C.ch==null?sm(2.5,8,t):0,E=two(M+16*w,mix(233,C.ck.y+142-16*cr,w)+40*j,mix(1,.8,w));E.forEach(q=>{to(q,p);q.gx*=w;q.gy*=w;q.top=.14+.16*w*(1-j)*(C.ch==null?1:0)-.14*j;q.bot=.26-.22*j;q.h*=1+.24*j;q.w*=1+.1*j;q.x+=j*5*sin(t*50);q.hap=C.ch!=null&&u>1.5&&u<2.6});return E},
 over:(c,t,C)=>{const u=C.ch==null?-1:t-C.ch;clock(c,C,0,M,0,i=>{const ch=C.ch!=null&&C.real&&C.old[i]!==C.s[i];return ch&&u<.35?{y:-9*(1-ob(u/.35)),k:.6+.4*ob(u/.35),c:W.gold}:i===4&&u<0?{k:1+.04*sin(t*6)*sm(2,6,t)}:{c:ch?mc(W.gold,'#ffffff',(u-.4)/1.2):'#fff'}})},
 ev:[[1700,()=>say(pick(['עכשיו... עכשיו...','לא ממצמץ']),1500)]]};

/* ---------- the dot and the ring ---------- */
/* 72. chases the white dot like a cat after a laser */
{const Q=[[1,0,0],[1.7,-120,60],[2.5,100,70],[2.7,100,70],[3.3,120,-70],[3.9,-90,-96],[4.2,-90,-96],[4.8,-130,90],[5.6,40,104],[6.7,40,104],[6.95,146,10],[7.7,-20,-130],[8.2,-20,-130]];
G.laser={n:'רודף אחרי הנקודה',d:10800,start:C=>{C.n=now()},hide:()=>['now'],
 p:(t,C)=>{if(t<=1)return C.n;const p=[M+kf(Q.map(q=>[q[0],q[1]]),t),M+kf(Q.map(q=>[q[0],q[2]]),t)];p[0]+=3*sin(t*31);p[1]+=3*sin(t*27);const a=sm(1,1.7,t)*(1-sm(8.2,9.3,t));return mix2(C.n,p,a)},
 eyes:(t,C)=>{const p=C.p=G.laser.p(t,C),l=G.laser.p(t-.34,C),cr=pl(5.7,6,6.5,6.62,t),pc=pl(6.6,6.75,6.95,7.2,t),k=pl(1.2,1.9,8,8.8,t),s=mix(1,.62,k);let x=mix(M,M+(l[0]-M)*.72,k),y=mix(233,233+(l[1]-M)*.6-24,k);y+=26*cr-0*pc;x+=cr*(-10+5*sin(t*30));y=mix(y,320,pc*.8);x=mix(x,M+40,pc);const E=two(x,y,s);E.forEach(q=>{to(q,p);q.top=.14+.16*cr;q.h*=1-.18*cr-.2*pc;q.w*=1+.12*cr+.12*pc;q.hap=t>9.2&&t<10.2});return E},
 over:(c,t,C)=>{flare(c,...C.p,22,'#ffffff',.4*pl(1,1.5,8.8,9.3,t));ball(c,C.p,mix(5,7,pl(1,1.5,8.8,9.3,t)))},
 ev:[[1500,()=>beep(1500,1900,.05,.02)],[2700,()=>say(pick(['מה זה? מה זה?','היא זזה!']),1400)],[5900,()=>say('ששש...',800)],[6620,()=>beep(300,900,.12,.04)],[7300,()=>say(pick(['היה לי אותה!','מהירה מדי']),1500)]]}}
/* 73. the white dot becomes a pupil */
G.pupil={n:'אישון חדש',d:11000,start:C=>{C.n=now()},hide:()=>['now'],
 eyes:(t,C)=>{const on=t>2.4&&t<7.6,E=two(M,233,1),g=kf([[2.8,0],[3.3,-.9],[3.9,-.9],[4.4,.9],[5,.9],[5.4,0]],t),sn=pl(6.8,7.4,7.5,7.6,t),bo=pl(7.6,7.66,7.75,8.1,t),in1=pl(2.35,2.42,2.5,2.8,t);E.forEach((q,i)=>{if(t<2.4||t>7.7&&t<9)to(q,C.p||C.n);else{q.gx=g;q.gy=t>5.4&&t<6.7?-.1:.25*abs(g);if(!i&&t>5.5&&t<6.8)q.gx=.95}q.top=.08;q.bot=.1+.2*sn;q.h*=1-.3*sn+.2*bo+(i?.18*in1:0);q.w*=i?1+.15*in1:1;if(i&&on)q.dot=1});C.E=E;return E},
 over:(c,t,C)=>{const R=C.E[1];let p;if(t<1.3)p=C.n;else if(t<2.4)p=mix2(C.n,[R.x,R.y],sm(1.3,2.4,t));else if(t<7.6)return;else{const q=sm(7.6,8.7,t);p=mix2([R.x,R.y],C.n,q);p[1]-=60*sin(q*PI)}C.p=p;const k=t<2.4?sm(1.3,2.4,t):1-sm(7.6,8.7,t);ball(c,p,mix(5,17,k))},
 ev:[[2400,()=>beep(500,250,.1,.05)],[3200,()=>say(pick(['אני רואה הכול לבן','אישון על הזמן']),1700)],[5700,()=>say(H.gn('מה אתה לובש?','מה את לובשת?'),1100)],[7000,()=>say('אה... אה...',700)],[7600,()=>beep(300,1300,.12,.05)],[8000,()=>say("אפצ'י!",1100)]]};
/* 74. dips in the ring and leaves eye prints on it */
G.stamp={n:'טביעות עין בטבעת',d:12600,start:C=>{const a=arcs().filter(a=>!a.past)[0]||arcs()[0];C.a=a;C.S=[1.9,3.2,4.5].map(k=>a.mid+k)},hide:()=>[],T:[3.6,5.3,7],
 eyes:(t,C)=>{const T=G.stamp.T,P=[[1,1.9,C.a.mid,2.4],...C.S.map((a,i)=>[T[i]-.7,T[i]-.05,a,T[i]+.4])];let p=[M,M],h=0,g=[0,0];for(const[a,b,an,o]of P){const q=sm(a,b,t),r=pl(b-.3,b,b+.12,o,t);h=Math.max(h,r);p=mix2(p,[M+cos(an)*(112+46*r),M+sin(an)*(112+46*r)],q);g=mix2(g,[cos(an),sin(an)],q)}const o=sm(8.2,9.2,t),cw=pl(2,2.4,8.6,9.6,t),E=two(mix(p[0],M,o),mix(p[1],233,o),mix(1,.5,pl(.7,1.5,8.2,9.2,t)));const ax=abs(g[0]);E.forEach((q,i)=>{q.gx=g[0]*(1-o);q.gy=g[1]*(1-o);q.w*=1-.16*h*ax;q.h*=1-.16*h*(1-ax);q.col=mc(col(),C.a.c,cw);q.hap=t>9.4&&t<11;q.cl=h>.9?.5:0});return E},
 under:(c,t,C)=>{C.S.forEach((a,i)=>{const T=G.stamp.T[i],q=sm(T-.02,T+.1,t)*(1-sm(10.6,11.8,t));if(q<=0)return;const p=[M+cos(a)*188,M+sin(a)*188];c.save();c.globalAlpha*=q*.85;for(const s of[-1,1]){const x=p[0]+s*22,y=p[1];rr(c,x-15,y-15,30,30,12,null,0,C.a.c);dot(c,x,y,6,'#000');const f=cl((t-T)/1.6);if(s>0){c.beginPath();c.roundRect(x+4,y+8,5,8+18*f,2.5);st(c,null,0,C.a.c)}}c.restore()});const d=pl(1.8,2,2.3,3,t);if(d>0)flare(c,...inR(C.a,214),44,C.a.c,.6*d)},
 ev:[[1900,()=>beep(300,200,.2,.03)],[2300,()=>say(pick(['צבע טרי','טובלים...']),1200)],[3600,()=>beep(250,150,.08,.05)],[5300,()=>beep(270,160,.08,.05)],[7000,()=>beep(290,170,.08,.05)],[9200,()=>say(pick(['חתימה של אמן','הייתי כאן']),1800)]]};
/* 75. spins the whole ring with a look */
G.spin={n:'מסובב את הטבעת במבט',d:11600,start:C=>{C.A=arcs();C.n=H.nowA()},hide:()=>['all','now'],
 r:t=>TAU*kf([[1.6,0],[2.2,-.05],[8.6,4]],t),
 eyes:(t,C)=>{const a=G.spin.r(t),v=(G.spin.r(t+.04)-G.spin.r(t-.04))/.08,f=pl(2.1,2.6,8.2,8.8,t),wu=pl(1.4,2,2.15,2.4,t),E=two(M,233,1,{},.05*cl(v/12)*sin(t*20)*0-.12*wu+.07*cl(v/14));E.forEach(q=>{q.gx=mix(-.95*wu,cos(a*.5)*.95,f);q.gy=f*sin(a*.5)*.85;q.top=.14+.14*wu;q.h*=1+.08*cl(v/14);q.hap=t>9.2&&t<10.6});return E},
 over:(c,t,C)=>{const a=G.spin.r(t),v=abs(G.spin.r(t+.04)-G.spin.r(t-.04))/.08;c.save();c.translate(M,M);c.rotate(a);c.translate(-M,-M);for(const b of C.A){c.save();if(v>3){c.globalAlpha*=.25;for(let i=1;i<4;i++){c.save();c.translate(M,M);c.rotate(-i*v*.012);c.translate(-M,-M);bar(c,pts(home(b)),b.c,6);c.restore()}c.globalAlpha*=4}c.globalAlpha*=b.past?.25:.8;bar(c,pts(home(b)),b.c,b.R<222?5:7);c.restore()}ball(c,rim(C.n,222),5);c.restore()},
 ev:[[2200,()=>beep(300,900,.5,.03)],[3000,()=>say(pick(['סביבון, סוב סוב סוב','היום טס']),1900)],...[0,1,2,3,4].map(i=>[4200+i*(480+i*110),()=>beep(700-i*60,720-i*60,.03,.03)]),[8800,()=>say(pick(['נעצרה בדיוק במקום','נס גדול היה פה']),1700)]]};

/* ---------- weather ---------- */
/* 77. rain drops land on the eyes; runs only while it rains on the screen */
G.drops={n:'טיפות גשם על העיניים',d:11200,start:()=>{},hide:()=>[],T:[2.5,4.7,7.1],
 eyes:(t,C)=>{const T=G.drops.T,E=two(M,270,.9),dg=pl(6.5,6.95,7.6,8.2,t);E.forEach((q,i)=>{const h=i?T[1]:T[0],b=t-h;q.cl=Math.max(pl(-.02,.04,.3,.45,b),pl(.55,.62,.68,.8,b));q.h*=1-.2*pl(-.02,.05,.1,.4,b);q.y+=10*damp(b,20,6);const n=t<T[0]?[M-79,60]:t<T[1]?[M+79,60]:[M-79,60];if(b<0||t>5.6)to(q,n);else if(b<1.6){q.gx=0;q.gy=.1}if(!i&&t>4.8&&t<5.8||i&&t>2.6&&t<3.6){q.gx=i?-.9:.9;q.gy=.1}if(!i){q.x-=22*dg;q.y+=16*dg;q.r=-.25*dg}q.hap=t>8.2&&t<9.8});return E},
 over:(c,t,C)=>{G.drops.T.forEach((h,i)=>{const x=i===1?M+79:M-79,y0=-20,yl=i<2?236:336,f=(t-h+.62)/.62;/* one of the rain drops that fall on the screen anyway, same look */if(f>0&&f<1){const y=mix(y0,yl,f);ln(c,[[x+4,y-16],[x,y]],'rgba(121,200,255,.8)',3)}const s=(t-h)/.5;if(s>0&&s<1)for(let k=0;k<6;k++){const an=PI+(k+.5)*PI/6;c.save();c.globalAlpha*=1-s;dot(c,x+cos(an)*(14+s*44),yl+sin(an)*(10+s*36)+s*s*34,4,W.blue);c.restore()}})},
 ev:[[2500,()=>beep(1300,700,.06,.04)],[2900,()=>say('הי!',900)],[4700,()=>beep(1400,750,.06,.04)],[7100,()=>beep(1100,600,.06,.03)],[7700,()=>say(pick(['פספסת!','הפעם הייתי מוכן']),1700)]]};

/* ---------- music ---------- */
/* 78. the two eyes are the bars of an equaliser, over the song's name */
G.eq={n:'אקולייזר',d:11600,start:C=>{C.m=H.mus();C.b=60/(C.m.bpm||110)},hide:()=>[],
 l:(t,C,i)=>{const p=(t/C.b)%1,q=(t/C.b/2+i*.37)%1;return cl(.25+.55*Math.exp(-p*3.2)*(i%2?1:.75)+.35*abs(sin(t*2.3+i*1.9))*(1-q*.4))},
 eyes:(t,C)=>{const on=pl(.8,1.6,9.6,10.4,t);return[0,1].map(i=>{const v=G.eq.l(t,C,i*5+1),h=mix(94,60+130*v,on),E=e(M+(i?1:-1)*mix(86,78,on),mix(233,330-h/2,on));E.h=h;E.w=mix(96,82-10*v,on);E.gy=on*-.3*v;E.gx=on*(i?-.3:.3);E.top=.06;E.bot=.1;E.hap=0;E.cl=bk(t,4,7.4);return E})},
 ev:[[1900,()=>say(pick(['מרגיש את הבס?','מכוון את הצליל']),1500)],[9000,()=>say(pick(['הסאונד מושלם','עוד אחד כזה!']),1500)]]};
/* 79. karaoke: a little ball jumps over the words of the real song line at the bottom */
G.karaoke={n:'קריוקי',d:11800,start:C=>{const m=H.mus();C.p=[M,220,-1];C.b=60/(m.bpm||110);while(C.b<.42)C.b*=2;C.s=H.strip();C.N=C.s.words.length;C.n=Math.max(4,Math.floor(6.6/C.b))},hide:()=>['song'],
 bp:(t,C)=>{const S=C.s,w=k=>S.words[k%C.N],p=(x,h)=>S.at(x,18+h);const u=(t-2)/C.b;if(u<0)return[...mix2([M,300],p(w(0).x,0),sm(1,2,t)),-1];const k=Math.min(C.n,Math.floor(u)),q=k>=C.n?0:u-k;return[...p(mix(w(k).x,w(Math.min(k+1,C.n)).x,q),k>=C.n?0:46*4*q*(1-q)),k%C.N]},
 eyes:(t,C)=>{const p=C.p=G.karaoke.bp(t,C),q=pl(.6,1.4,9.8,10.8,t),E=two(M+(p[0]-M)*.3*q,mix(233,250,q)+4*sin(t/C.b*PI)*q,mix(1,.84,q),{},.05*sin(t/C.b*PI)*q);E.forEach(x=>{if(q>.3)to(x,p);x.hap=t>9.2&&t<10.4});return E},
 over:(c,t,C)=>{const w=C.p[2]>=0&&t<9.6?C.s.words[C.p[2]]:null;C.s.draw(c,x=>w&&x>=w.a&&x<=w.b?{h:5}:null);c.save();c.globalAlpha*=pl(.6,1.4,10,10.9,t);dot(c,C.p[0],C.p[1],6,W.gold);c.restore()},
 ev:[[1300,()=>say('כולם ביחד!',1300)],[9200,()=>say(pick(['לא זייפתי בכלל','מאה מתוך מאה']),1500)]]};

/* ---------- packages ---------- */
/* 80. x-ray eyes: what is in the package */
{const IN={'זוג גרביים':(c,k)=>{for(const s of[-1,1]){c.beginPath();c.moveTo(s*20-8,-26);c.lineTo(s*20+8,-26);c.lineTo(s*20+8,2);c.quadraticCurveTo(s*20+10,8,s*20+20,10);c.quadraticCurveTo(s*20+24,22,s*20+10,22);c.lineTo(s*20-2,22);c.quadraticCurveTo(s*20-10,18,s*20-8,6);c.closePath();st(c,k,3)}},
 'ברווז גומי':(c,k)=>{c.beginPath();c.ellipse(-2,10,28,15,0,0,TAU);st(c,k,3);dot(c,16,-13,13,null,k,3);ln(c,[[28,-14],[39,-10],[28,-7]],k,3);dot(c,19,-16,2.4,k);c.beginPath();c.arc(-8,8,11,.2,PI-.2);st(c,k,3)},
 'מנורה':(c,k)=>{ln(c,[[-20,-4],[-11,-27],[11,-27],[20,-4]],k,3,null,1);ln(c,[[0,-4],[0,18]],k,3);ln(c,[[-14,20],[14,20]],k,4)},
 'עוד קופסה':(c,k)=>{for(const z of[28,17,8])rr(c,-z,-z*.7,z*2,z*1.4,3,k,3)}};
G.xray={n:'קרני רנטגן',d:11600,start:C=>{C.p=H.packXY();C.i=pick(Object.keys(IN))},hide:()=>[],
 b:t=>pl(2.6,3,8,8.4,t),
 eyes:(t,C)=>{const q=pl(.8,1.6,9,10,t),b=G.xray.b(t),su=pl(6.2,6.4,7.4,7.7,t),sw=pl(3,3.2,5.6,6,t),E=two(mix(M,mix(M,C.p.x,.7),q),mix(233,C.p.y-120,q)+1.2*sin(t*50)*b,mix(1,.62,q));C.g=sin((t-3)*2.4)*sw;E.forEach(x=>{if(q>.2)to(x,[C.p.x+C.g*30,C.p.y]);x.top=.14+.16*b*(1-su)-.1*su;x.bot=.26+.1*b*(1-su)-.2*su;x.h*=1+.15*su;x.col=mc(col(),'#9dff8a',b);x.cl=bk(t,2.3,8.5)});C.E=E;return E},
 over:(c,t,C)=>{const b=G.xray.b(t);if(b<=0)return;const x=C.p.x,y=C.p.y+1,r=19;c.save();c.globalAlpha*=b;for(const E of C.E||[]){const g=c.createLinearGradient(0,E.y,0,y);g.addColorStop(0,'rgba(157,255,138,.4)');g.addColorStop(1,'rgba(157,255,138,.08)');c.fillStyle=g;c.beginPath();c.moveTo(E.x-9,E.y+10);c.lineTo(E.x+9,E.y+10);c.lineTo(x+r,y);c.lineTo(x-r,y);c.closePath();c.fill()}c.shadowColor='#9dff8a';c.shadowBlur=14;rr(c,x-r,y-r*.86,r*2,r*1.72,5,'#9dff8a',1.8,'#06180a');c.shadowBlur=0;at(c,x,y+1,0,c=>IN[C.i](c,'#9dff8a'),.52);const s=C.g*r*.9;c.globalAlpha*=.6;ln(c,[[x+s,y-r*.8],[x+s,y+r*.8]],'#9dff8a',2);c.restore()},
 ev:[[2650,()=>beep(300,1200,.5,.02)],[3600,()=>say('סורק...',1300)],[6250,C=>{beep(700,1300,.12);say(pick(['אני רואה... ','נראה לי שזה ','בטוח שזה '])+C.i,2400)}],[8300,()=>beep(1000,300,.3,.02)]]}}
/* 81. pulls the package with a look, it keeps sliding back */
G.magnet={n:'מגנט לחבילה',d:11800,start:C=>{C.p=H.packXY()},hide:()=>[],
 q:t=>kf([[1.6,0],[2.9,.42],[3.2,.42],[3.6,.06],[4.1,.06],[5.6,.72],[5.9,.72],[6.3,.12],[6.8,.12],[8,1],[8.9,1],[9.5,0]],t),
 pl:t=>pl(1.5,1.8,2.9,3.2,t)+pl(4,4.3,5.6,5.9,t)+pl(6.7,7,7.9,8,t),
 eyes:(t,C)=>{const p=C.b||[C.p.x,C.p.y],k=G.magnet.pl(t),hit=pl(7.98,8.04,8.12,8.4,t),fr=pl(3.2,3.4,3.8,4,t)+pl(5.9,6.1,6.5,6.7,t),E=two(M,mix(233,200,pl(.8,1.5,9.6,10.4,t))-16*hit,.94);E.forEach((x,i)=>{to(x,[p[0],p[1]-14]);x.top=.14+.18*k;x.tilt=.2*k+.0;x.bot=.26+.12*k;x.h*=1-.1*k-.2*hit;x.w*=1+.12*hit;x.x+=1.6*sin(t*46+i)*k;x.y+=9*fr;if(fr>.4)x.top=.32;x.hap=t>8.4&&t<9.4});return E},
 over:(c,t,C)=>{const q=G.magnet.q(t),k=G.magnet.pl(t),b=C.p,x=mix(b.x,M,q),y=mix(b.y,276,q);C.b=[x,y];H.shift('pack',x-b.x,y-b.y,.06*sin(t*30)*k);if(k>0)for(const s of[-1,1])for(let i=0;i<4;i++){const f=1-((t*1.3+i/4)%1),X=mix(M+s*78,x,f),Y=mix(210,y-14,f),a=Math.atan2(y-14-210,x-M-s*78);c.save();c.globalAlpha*=k*sin(f*PI)*.8;c.beginPath();c.arc(X,Y,9+9*f,a-.8,a+.8);st(c,s>0?W.blue:W.red,3);c.restore()}},
 ev:[[1700,()=>beep(200,420,1.1,.015)],[3300,()=>beep(500,200,.2,.02)],[4200,()=>beep(200,560,1.3,.015)],[4500,()=>say(pick(['בואי... בואי...','לפתוח בכוח המחשבה']),1400)],[6000,()=>beep(600,200,.2,.02)],[6900,()=>beep(240,800,1,.02)],[8000,()=>{beep(180,110,.12,.05);say(pick(['הגיעה!','תפסתי אותך']),1200)}],[9300,()=>say('טוב, חוזרת למקום',1400)]]};
for(const k in G){G[k].game=1;G[k].up=()=>{}}
return G};
