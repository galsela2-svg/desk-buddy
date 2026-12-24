/* Pikoro's situations (Gal 2026-12-22: picked 26 of 40). Drawing only: poses of his one full body (noodle.js) plus the things he handles.
   When each one happens, and what is real on the screen (clock, meetings, packages, weather), is decided in the simulator ("situations" block).
   window.BuddyScenes(H) -> {body:{key:def}, eyes:{key:def}, sign, sock}.
   def: d (ms), at(t,C) -> where he stands {x,y,sc}, act(t,C) -> pose, under/over(c,t,C) = things on the screen behind / in front of him,
        ev = [[ms,fn]] one-time events, live = the calendar ring stays on, start(C) = keep the real data for this run.
   Units: h = his height, x right, y negative = up, 0 = ground between the feet. C.P = h units -> pixels, C.U = pixels -> h units. L hand = right side of the screen. */
window.BuddyScenes=function(H){
'use strict';
const M=233,W={gold:'#ffd34d',warm:'#ffb36b',blue:'#79c8ff',green:'#8fe08a',pink:'#ff9ecf',red:'#ff7d7d',paper:'#f3ead8',ink:'#2a2430',box:'#b9804a',boxL:'#e0a868'};
const cl=x=>Math.max(0,Math.min(1,x)),sm=(a,b,v)=>{const q=cl((v-a)/(b-a));return q*q*(3-2*q)},pl=(a,b,c,d,v)=>sm(a,b,v)*(1-sm(c,d,v)),mix=(a,b,q)=>a+(b-a)*q,mix2=(a,b,q)=>[mix(a[0],b[0],q),mix(a[1],b[1],q)];
const ob=q=>{q=cl(q);const c=1.7;return 1+(c+1)*Math.pow(q-1,3)+c*Math.pow(q-1,2)},damp=(t,f,d)=>t<0?0:Math.sin(t*f)*Math.exp(-t*d);
const bl=t=>{const p=(t+.3)%5.3;return p<.28?Math.sin(p/.28*Math.PI):0};
/* pose: hands are given in h units; an arm without a hand hangs at his side */
function pose(t,p){const hx=p.hx||0,hop=p.hop||0,ar=(sg,hd)=>{const sh=[hx+sg*.135,-.4-hop],h=hd||[hx+sg*(.37+.008*Math.sin(t*1.7)),-.3-hop+.012*Math.sin(t*1.7+sg)],far=Math.hypot(h[0]-sh[0],h[1]-sh[1]);return{hand:h,elbow:[(sh[0]+h[0])/2+sg*Math.max(.02,.13-far*.12),(sh[1]+h[1])/2+Math.max(.0,.09-far*.05)],z:-.4}};
 const o={keepHands:1,blink:bl(t),look:0,over:p.front||null};for(const k of['look','eyeY','eyeH','happy','mouth','held','furn','furnK','seatY','post','pose','blink','noShadow'])if(p[k]!==undefined)o[k]=p[k];
 return{s:{hip:[hx,-.218-hop+.003*Math.sin(t*2)],lean:p.lean||0,tilt:p.tilt||0,sq:p.sq||1,headOff:p.headOff,arms:{L:ar(1,p.L),R:ar(-1,p.R)}},o}}
/* drawing helpers (pixels) */
const st=(c,col,w,fill)=>{c.lineCap='round';c.lineJoin='round';if(fill){c.fillStyle=fill;c.fill()}if(col){c.strokeStyle=col;c.lineWidth=w||3;c.stroke()}};
const ln=(c,P,col,w,fill,close)=>{c.beginPath();P.forEach((p,i)=>i?c.lineTo(p[0],p[1]):c.moveTo(p[0],p[1]));if(close)c.closePath();st(c,col,w,fill)};
const rr=(c,x,y,w,h,r,col,lw,fill)=>{c.beginPath();c.roundRect(x,y,w,h,r);st(c,col,lw,fill)};
const dot=(c,x,y,r,fill,col,w)=>{c.beginPath();c.arc(x,y,Math.max(0,r),0,7);st(c,col,w,fill)};
const tx=(c,s,x,y,size,col,o={})=>{c.font=`${o.w||500} ${size}px Rubik,system-ui`;c.textAlign=o.al||'center';c.textBaseline='middle';c.direction=o.ltr?'ltr':'rtl';c.fillStyle=col;s=String(s);if(o.max&&c.measureText(s).width>o.max){while(s.length>2&&c.measureText(s+'…').width>o.max)s=s.slice(0,-1);s+='…'}c.fillText(s,x,y);return c.measureText(s).width};
const wd=(c,s,size,w)=>{c.font=`${w||500} ${size}px Rubik,system-ui`;return c.measureText(s).width};
const at=(c,x,y,r,f,k)=>{c.save();c.translate(x,y);if(r)c.rotate(r);if(k!=null)c.scale(k,k);f(c);c.restore()};
const col=()=>H.col(),say=(t,ms)=>H.toast(t,ms||2200),pick=H.pick,beep=(a,b,d,v)=>H.tone(a,b,d||.08,'sine',v||.035);
const mid=(a,s)=>{const q=a&&a.find(z=>z.s===s);return q?q.H:[0,0]};
/* ---- things ---- */
function sock(c,x,y,s,co,r){at(c,x,y,r||0,c=>{c.beginPath();c.moveTo(-6,-15);c.lineTo(6,-15);c.lineTo(6,2);c.quadraticCurveTo(7,6,13,8);c.quadraticCurveTo(18,14,11,16);c.lineTo(-1,16);c.quadraticCurveTo(-7,14,-6,6);c.closePath();st(c,co,2.6,'#000');c.beginPath();c.moveTo(-6,-9);c.lineTo(6,-9);st(c,co,2.4)},s)}
function pot(c,x,y,h,n,t){ /* the week's plant: n = 0..5 workdays of water */
 const H1=h*(.07+.085*n),sw=Math.sin(t*1.3)*.012*h*n/3,top=[x+sw,y-h*.17-H1];
 if(n>.05){c.beginPath();c.moveTo(x,y-h*.16);c.quadraticCurveTo(x-h*.03,y-h*.17-H1*.5,top[0],top[1]);st(c,W.green,h*.018);
  for(let i=0;i<Math.ceil(n);i++){const q=(i+.7)/(n+.5),g=cl(n-i),ly=y-h*.17-H1*q,sd=i%2?1:-1,lx=x+sw*q-h*.012;at(c,lx,ly,sd*(-.5+.06*Math.sin(t*1.6+i)),c=>{c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(sd*h*.05,-h*.055,sd*h*.115,-h*.01);c.quadraticCurveTo(sd*h*.05,h*.03,0,0);st(c,W.green,h*.013,'#17351d')},g)}
  if(n>4.4){const g=ob((n-4.4)/.6);at(c,top[0],top[1]-h*.03,sw*.02,c=>{for(let i=0;i<6;i++){const a=i/6*6.283;dot(c,Math.cos(a)*h*.04,Math.sin(a)*h*.04,h*.028,W.pink)}dot(c,0,0,h*.028,W.gold)},g)}}
 else dot(c,x,y-h*.17,h*.012,W.green);
 ln(c,[[x-h*.1,y-h*.14],[x+h*.1,y-h*.14],[x+h*.075,y],[x-h*.075,y]],W.warm,h*.018,'#000',1);rr(c,x-h*.12,y-h*.175,h*.24,h*.045,h*.015,W.warm,h*.018,'#000')}
function bag(c,x,y,w,h,open,t){const k=col();if(open>.02){c.beginPath();c.moveTo(x-w/2,y-h);c.quadraticCurveTo(x-w*.2,y-h-26*open,x+w*.32,y-h-20*open);c.lineTo(x+w/2,y-h);c.closePath();st(c,k,3,'#0b1512')}
 rr(c,x-w/2,y-h,w,h,12,k,3.4,'#000');c.beginPath();c.moveTo(x-w/2+3,y-h*.55);c.quadraticCurveTo(x,y-h*.38,x+w/2-3,y-h*.55);st(c,k,2);rr(c,x-7,y-h*.6,14,14,4,W.gold,2.4,'#000');if(open<.5){c.beginPath();c.arc(x,y-h,13,Math.PI,0);st(c,k,3.4)}}
function sign(c,x,y,s,r,nail){at(c,x,y-26,r||0,c=>{if(nail){dot(c,0,0,3,'#fff')}c.save();c.globalAlpha*=.8;ln(c,[[-34,12],[0,0],[34,12]],W.red,2);c.restore();rr(c,-46,12,92,30,9,W.red,2.6,'#1c0b0d');tx(c,'לא להפריע',0,28,15,'#ffd9d9',{w:600})},s)}
function cloud(c,x,y,s,co){c.beginPath();c.moveTo(x-80*s,y+30*s);c.bezierCurveTo(x-118*s,y+28*s,x-112*s,y-18*s,x-74*s,y-16*s);c.bezierCurveTo(x-70*s,y-54*s,x-18*s,y-62*s,x-2*s,y-32*s);c.bezierCurveTo(x+22*s,y-56*s,x+66*s,y-40*s,x+62*s,y-10*s);c.bezierCurveTo(x+104*s,y-12*s,x+106*s,y+30*s,x+72*s,y+30*s);c.closePath();st(c,co,4,'#0c1420')}
function carton(c,x,y,w,h,label){c.beginPath();c.roundRect(x-w/2,y-h,w,h,5);st(c,W.boxL,3,'#4a321c');c.fillStyle='#7a5430';c.fillRect(x-w*.07,y-h+2,w*.14,h*.42);ln(c,[[x-w/2,y-h*.99],[x+w/2,y-h*.99]],W.boxL,3);if(label){rr(c,x+w*.12,y-h*.42,w*.32,h*.3,4,null,0,W.paper);tx(c,label,x+w*.28,y-h*.26,Math.min(17,h*.24),W.ink,{w:700,max:w*.29})}}
function clockTxt(c,x,y,size,s,al=1){c.save();c.globalAlpha*=al;tx(c,s,x,y,size,'#fff',{ltr:1});c.restore()}
function pill(c,t,x,y,size,co,o={}){const w=Math.min(o.max||300,wd(c,t,size,600)+34),h=size*1.75;c.save();c.globalAlpha*=o.al??1;rr(c,x-w/2,y-h/2,w,h,h/2,co,2.2,'#0b1016');tx(c,t,x,y+1,size,'#fff',{w:600,max:w-24});c.restore();return w}
function flare(c,x,y,r,co,a){const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,co+Math.round(255*cl(a)).toString(16).padStart(2,'0'));g.addColorStop(1,co+'00');c.fillStyle=g;c.beginPath();c.arc(x,y,r,0,7);c.fill()}
function zz(c,x,y,t){for(let i=0;i<3;i++){const q=((t*.45+i/3)%1);c.save();c.globalAlpha*=Math.sin(q*Math.PI);tx(c,'z',x+q*34+Math.sin(q*6)*5,y-q*60,15+q*14,'#fff',{w:700,ltr:1});c.restore()}}
function dust(c,x,y,q,sd){if(q<=0||q>=1)return;c.save();c.globalAlpha*=(1-q)*.5;for(let i=0;i<3;i++)dot(c,x+sd*(10+q*34*(1+i*.4)),y-6-q*14*i,4+q*7,'#cfd6d6');c.restore()}

const B={};
/* 1. waters his plant; it grows a little every workday */
B.plant={n:'משקה עציץ',d:9600,c:W.green,at:()=>({x:-64,y:-12,sc:.8}),start:C=>{C.n1=H.plant();C.n0=Math.max(0,C.n1-1)},
 act:(t,C)=>{const up=sm(.8,1.6,t)*(1-sm(5.6,6.3,t)),po=pl(1.8,2.3,4.6,5.1,t),gl=sm(6.2,6.7,t);C.po=po;
  return pose(t,{L:mix2([.37,-.3],[.47,-.62+.012*Math.sin(t*3)],up),R:gl?[-.4,-.52-.06*Math.abs(Math.sin(t*5))]:null,lean:.07*up,tilt:.08*up-.06*gl,look:mix(.2,.95,up),eyeY:.08*po,happy:gl>.5,mouth:t>1.6?'smile':undefined,front:null,
   held:(c,lw,arms)=>{if(up<.05)return;const h=C.h,p=mid(arms,'L');c.save();c.globalAlpha*=up;at(c,p[0],p[1],.55*po,c=>{const w=h*.17,k=h*.13;c.beginPath();c.moveTo(w*.95,-k*.1);c.lineTo(w*1.75,-k*.85);st(c,W.blue,h*.022);ln(c,[[w*1.62,-k*1.05],[w*1.9,-k*.68]],W.blue,h*.022);c.beginPath();c.arc(-w*.02,k*.05,k*.46,2.2,5.2);st(c,W.blue,h*.018);rr(c,0,-k*.55,w,k*1.1,h*.02,W.blue,h*.018,'#08131c')});c.restore()}})},
 under:(c,t,C)=>{const p=C.P(.86,0),n=mix(C.n0,C.n1,ob(sm(4.2,5.8,t)));pot(c,p[0],p[1],C.h,Math.max(0,n),t);if(C.po>.4){const q=C.P(.47+.24,-.6+.03);for(let i=0;i<6;i++){const f=((t*1.8+i/6)%1);c.save();c.globalAlpha*=(1-f*.4)*C.po;dot(c,q[0]+f*C.h*.12+(i%3-1)*3,q[1]+f*f*C.h*.4,2.6,W.blue);c.restore()}}},
 ev:[[2100,()=>beep(900,700,.5,.02)],[6300,C=>{say(C.n1>=5?'פרח! חיכיתי לזה כל השבוע':pick(['הוא גדל! ראית?','עוד עלה אחד','גדל קצת מאתמול']),2200);beep(700,1050,.12)}]]};
/* 2. straightens the clock and the line, steps back to check */
/* the real clock and next-meeting line, at their places */
B.tidy={n:'מסדר את המסך',d:11200,live:1,real:1,at:t=>{const z=sm(.2,1,t),a=sm(3,4.9,t),b=sm(6.5,8,t);return{x:mix(mix(-92*z,96,a),0,b),y:mix(mix(-18,-112,z)+60*Math.sin(a*Math.PI),-18,b),sc:.46}},start:C=>{C.ln=H.nextI();C.k=H.clkH();C.s=H.clock()},
 act:(t,C)=>{const a=pl(1.1,1.8,3.1,3.5,t),b=pl(4.6,5.3,6.3,6.7,t),pu=sm(2,2.8,t),pu2=sm(5.4,6.1,t),chk=pl(7.8,8.2,9.3,9.7,t),ok=sm(9.4,9.8,t);
  return pose(t,{L:a>0?mix2([.37,-.3],C.U(M-44,C.k.y+10-5*pu),a):null,R:b>0?mix2([-.37,-.3],C.U(M+Math.min(C.w2/2,96)-10,C.ln.y+12-5*pu2),b):ok>0?mix2([-.37,-.3],[-.42,-.6],ok):null,look:a>.3?.8:b>.3?-.8:0,eyeY:-.16*Math.max(a,b)-.12*chk,tilt:.22*chk*Math.sin((t-7.8)*2.1),eyeH:1-.3*chk,happy:ok>.6,mouth:ok>.5?'smile':'flat'})},
 under:(c,t,C)=>{C.w2=Math.min(270,wd(c,C.ln.t,20)+10);const r1=.13*sm(.1,.7,t)*(1-sm(2,2.8,t))+.05*damp(t-2.8,16,5),r2=-.09*sm(.1,.7,t)*(1-sm(5.4,6.1,t))-.04*damp(t-6.1,16,5);at(c,M,C.k.y,r1,c=>clockTxt(c,0,0,32,C.s,.95));at(c,M,C.ln.y,r2,c=>H.nextDraw(c,C.ln.y))},
 ev:[[2800,()=>beep(620,820)],[6100,()=>beep(620,820)],[9500,()=>say(pick(['עכשיו זה ישר','ככה יותר טוב','מסודר!']),1500)]]};
/* 3. hangs a hammock on the ring and swings */
B.hammock={n:'מתנדנד בערסל',d:13500,at:(t,C)=>{const s=Math.sin(t*1.25)*16*sm(.8,3,t),h=270*.74;C.sw=s;C.bx=M+s;C.by=M+44-Math.abs(s)*.25;return{x:C.bx-.37*h-M,y:C.by+.375*h-(M+140),sc:.74}},
 act:(t,C)=>{const z=sm(4.6,5.6,t);return pose(t,{lean:1+C.sw*.004,L:[.42+.03*Math.sin(t*1.25),-.06],R:[.62,-.72],look:.2*Math.sin(t*.8)*(1-z),pose:z>.6?'sleep':undefined,happy:z<.6&&t>1.5,eyeH:1-.5*z,mouth:'smile',noShadow:1,
  furn:(c,s)=>{const k=col(),x=C.bx,y=C.by,E1=[12,M-46],E2=[454,M-46],h=C.h,up=y+h*.13,lo=y+h*.36;if(!s){c.save();c.globalAlpha*=.5;c.beginPath();c.moveTo(...E1);c.quadraticCurveTo(x,y+h*.1,...E2);st(c,k,2);c.restore();return}
   c.beginPath();c.moveTo(...E1);c.bezierCurveTo(x-h*.72,up-6,x-h*.4,up,x,up);c.bezierCurveTo(x+h*.4,up,x+h*.72,up-6,...E2);c.bezierCurveTo(x+h*.62,lo-10,x+h*.42,lo,x,lo);c.bezierCurveTo(x-h*.42,lo,x-h*.62,lo-10,...E1);st(c,k,3.4,'#07110f');
   c.save();c.clip();for(let i=-3;i<=3;i++){c.beginPath();c.moveTo(x+i*h*.16,up-10);c.quadraticCurveTo(x+i*h*.15,(up+lo)/2,x+i*h*.12,lo+4);st(c,i%2?W.warm:W.pink,5)}c.restore();dot(c,E1[0]+2,E1[1],5,W.gold);dot(c,E2[0]-2,E2[1],5,W.gold)}})},
 over:(c,t,C)=>{if(t>6)zz(c,C.bx+C.h*.42,C.by-C.h*.42,t)},ev:[[2200,()=>say(pick(['אחח... זה החיים','רק חמש דקות','נדנדה קטנה']),2200)]]};
/* 4. lunch: a sandwich, with a look around before the bite */
B.sandwich={n:'מכין כריך',d:10200,c:W.warm,at:()=>({y:-14,sc:.9}),
 act:(t,C)=>{const bt=[4.1,5.7,7.2],r=bt.reduce((a,b)=>a+pl(b-.45,b-.05,b+.25,b+.6,t),0),n=bt.filter(b=>t>b+.05).length,ch=bt.some(b=>t>b+.4&&t<b+1.05),y=-.36-.235*r,sn=pl(1.7,2,3.4,3.7,t);C.n=n;C.y=y;
  return pose(t,{L:mix2([.17,y+.02],[.37,-.3],sm(8,8.5,t)),R:mix2([-.17,y+.02],[-.37,-.3],sm(8,8.5,t)),front:t<8.3?['L','R']:null,look:sn?(t<2.3?-.95:t<2.9?.95:0):0,eyeY:sn?0:.12*(1-r),eyeH:sn?.72:r>.5?.5:1,happy:ch||t>8.2,mouth:r>.3?'o':ch?'flat':t>8.2?'smile':undefined,sq:ch?1+.02*Math.sin(t*22):1,
   held:(c,lw,arms)=>{const a=mid(arms,'L'),b=mid(arms,'R'),x=(a[0]+b[0])/2,yy=(a[1]+b[1])/2,h=C.h,w=h*.36,k=h*.05,ap=sm(.7,1.1,t)*(1-sm(7.7,8,t));c.save();c.globalAlpha*=ap;at(c,x,yy,0,c=>{rr(c,-w/2,0,w,k*1.1,k*.5,W.warm,3,'#5a3a1c');c.beginPath();for(let i=0;i<=8;i++){const px=-w*.53+i*w*1.06/8,py=-k*.05+(i%2?4:-3);i?c.quadraticCurveTo(px-w*.066,py+(i%2?6:-6),px,py):c.moveTo(px,py)}st(c,W.green,4.5);ln(c,[[-w*.46,-k*.42],[w*.46,-k*.42]],W.red,4);c.beginPath();c.moveTo(-w/2,-k*.7);c.bezierCurveTo(-w/2,-k*2.6,w/2,-k*2.6,w/2,-k*.7);c.closePath();st(c,W.warm,3,'#5a3a1c');
     const X=[-.05,.2,-.3];for(let i=0;i<n;i++){for(const d of[-.11,0,.11])dot(c,(X[i]+d)*w,-k*1.9+(d?2:7),k*.72,'#000')}});c.restore()}})},
 over:(c,t,C)=>{for(const b of[4.1,5.7,7.2]){const q=(t-b-.05)/.9;if(q>0&&q<1)for(let i=0;i<5;i++){const p=C.P((i-2)*.06*(1+q),-.56+q*q*.45);c.save();c.globalAlpha*=1-q;dot(c,p[0],p[1],2.4,W.warm);c.restore()}}},
 ev:[[1900,()=>say(pick(['רק שלי. אף אחד לא ראה','מה? זה לא שלך']),1700)],[4150,()=>beep(260,180,.07)],[5750,()=>beep(260,180,.07)],[7250,()=>beep(260,180,.07)],[8300,()=>say(pick(['טעיםםם','כריך של אלופים','נגמר מהר מדי']),1600)]]};
/* 5. reads, and falls asleep under the book */
B.book={n:'קורא ספר ונרדם',d:13800,at:()=>({y:-6,sc:.86}),
 act:(t,C)=>{const dr=sm(5.6,7.4,t),fl=sm(7.9,8.5,t),y=mix(-.37,-.735,fl),pg=(t%2.1)/2.1;return pose(t,{hx:0,L:mix2([.25,-.34],[.38,-.24],fl),R:mix2([-.25,-.34],[-.38,-.24],fl),front:fl<.4?['L','R']:null,furnK:'chair',seatY:-.2,look:fl?0:-.4+.8*(1-pg),eyeY:.14,eyeH:1-.85*dr,tilt:.1*Math.sin(t*1.1)*dr*(1-fl),headOff:[0,.05*dr],
  held:(c,lw)=>{const h=C.h,p=C.P(0,y+.012*Math.sin(t*1.6)*fl);at(c,p[0],p[1],fl*.09,c=>{const w=h*.27,k=h*.17;for(const s of[-1,1]){c.beginPath();c.moveTo(0,-k*.8);c.quadraticCurveTo(s*w*.5,-k*1.12,s*w,-k*.86);c.lineTo(s*w,k*.8);c.quadraticCurveTo(s*w*.5,k*.55,0,k*.88);c.closePath();st(c,W.warm,3.4,fl>.5?'#3a2413':'#15100c');if(fl<.5)for(let i=0;i<4;i++)ln(c,[[s*w*.2,-k*.5+i*k*.3],[s*w*.8,-k*.58+i*k*.3]],'rgba(243,234,216,.5)',2)}
    if(fl>.5){c.save();c.globalAlpha*=fl;dot(c,w*.5,0,h*.03,null,W.gold,2.4);c.restore()}else if(pg>.82&&t>1.5&&t<6){const q=(pg-.82)/.18;c.beginPath();c.moveTo(0,-k*.8);c.quadraticCurveTo(Math.cos(q*3.14)*w*.5,-k*(1.1+Math.sin(q*3.14)*.4),Math.cos(q*3.14)*w,-k*(.86+Math.sin(q*3.14)*.4));c.lineTo(Math.cos(q*3.14)*w,k*(.8-Math.sin(q*3.14)*.3));c.lineTo(0,k*.88);c.closePath();st(c,W.paper,2.2,'#2b231a')}})}})},
 over:(c,t,C)=>{if(t>8.8){const p=C.P(.3,-.95);zz(c,p[0],p[1],t)}},ev:[[1800,()=>say(pick(['ששש, זה החלק הטוב','רק עוד עמוד אחד']),1900)],[8300,()=>beep(300,170,.09)]]};
/* 6. catches a spot of light, looks at it and lets it go */
B.light={n:'תופס נקודת אור',d:11200,c:W.gold,at:()=>({x:-34,y:-12,sc:.8}),
 spot:(t,C)=>{const hd=C.P(.52,-.7),a=[M+150-40*t+18*Math.sin(t*2.1),M-150+Math.sin(t*1.7)*22+t*14],q=sm(2.2,3.9,t),o=sm(7.6,10.4,t),p=mix2(a,[hd[0],hd[1]-13+2*Math.sin(t*2.4)],q);return[p[0]-150*o*o+20*Math.sin(t*2)*o,p[1]-250*o]},
 act:(t,C)=>{const p=B.light.spot(t,C),u=C.U(p[0],p[1]),r=sm(2,3.4,t),nr=pl(4.4,5.2,6.8,7.4,t),o=sm(7.5,8.1,t);return pose(t,{L:mix2([.37,-.3],[.5,-.66-.12*o],r*(1-sm(9.2,9.9,t))),lean:.05*nr,tilt:.12*nr,look:cl(Math.abs(u[0])/.5)*Math.sign(u[0]),eyeY:Math.max(-.22,Math.min(.1,(u[1]+.75)*.4)),happy:pl(5.2,5.6,6.9,7.3,t)>.5,mouth:t>4&&t<9?'smile':t<2.4?'o':undefined})},
 over:(c,t,C)=>{const p=B.light.spot(t,C),a=.55+.2*Math.sin(t*4);flare(c,p[0],p[1],34+5*Math.sin(t*3),'#ffe9a8',a);dot(c,p[0],p[1],5.5,'#fff6d8')},
 ev:[[3900,()=>beep(1200,1600,.12,.025)],[5400,()=>say(pick(['היא חמימה','היי קטנה','בחרה דווקא בי']),1900)],[8300,()=>say('ביי, נקודה',1400)]]};
/* 9. the next meeting is close: he drags its line to the middle, then lets it spring back */
B.meet={n:'סוחב את הפגישה',d:10200,live:1,c:W.blue,start:C=>{C.ln=H.line();C.y0=H.nextY()},
 ty:(t,C)=>{const q=(sm(1.5,2.1,t)+sm(2.5,3.1,t)+sm(3.5,4.2,t))/3,b=sm(7.9,8.3,t);return mix(mix(C.y0,M-62,q),C.y0,b)+(b?-10*damp(t-8.3,18,5):0)},
 at:(t,C)=>{const y=B.meet.ty(t,C),h=135,rel=sm(5,5.6,t);return{x:0,y:mix(y+22+1.2*h,M+128,Math.max(rel,1-sm(0,1.1,t)))-(M+140),sc:.5}},
 act:(t,C)=>{const y=B.meet.ty(t,C),g=pl(1,1.4,4.6,5,t),tug=pl(1.5,1.8,2,2.2,t)+pl(2.5,2.8,3,3.2,t)+pl(3.5,3.8,4,4.3,t),pt=pl(5.4,5.8,7.6,7.9,t);return pose(t,{L:g?mix2([.37,-.3],C.U(M+82,y+32),g):null,R:g?mix2([-.37,-.3],C.U(M-82,y+32),g):pt?mix2([-.37,-.3],[-.42,-1.02+.03*Math.sin(t*7)],pt):null,sq:1+.06*tug,eyeY:-.14*(g+pt),eyeH:1-.35*tug,mouth:tug>.3?'flat':pt>.5?'smile':undefined,look:t>5.6&&t<7.8?-.2:0})},
 under:(c,t,C)=>{const y=B.meet.ty(t,C),q=cl((y-C.y0)/(M-62-C.y0)),a=sm(.2,.8,t);c.save();c.globalAlpha*=a;pill(c,C.ln.t,M,y,mix(20,27,q),C.ln.c,{max:mix(280,390,q)});if(q>.6){c.globalAlpha*=(q-.6)/.4;tx(c,C.ln.in,M,y-38,21,C.ln.c,{w:600})}c.restore()},
 ev:[[1700,()=>beep(330,250,.1)],[2700,()=>beep(330,250,.1)],[3700,()=>beep(330,250,.1)],[5500,()=>say(pick(['זאת הבאה בתור','היא כבר קרובה','שלא תשכח'+H.gn('','י')+' אותה']),2100)],[8000,()=>beep(400,900,.12)]]};
/* 10. a task is done: strikes it out, ticks it, crumples the note and throws it */
B.check={n:'מסמן וי על משימה',d:9400,c:W.green,start:C=>{C.t=H.task()},at:()=>({x:-34,y:-8,sc:.56}),
 act:(t,C)=>{const wr=pl(.9,1.4,3.9,4.2,t),s=sm(1.6,2.5,t),v=sm(3,3.6,t),gr=pl(4.2,4.6,5.2,5.5,t),th=sm(5.5,5.85,t)*(1-sm(5.85,6.05,t)),re=sm(5.85,6.05,t)*(1-sm(6.5,7,t)),ch=sm(6.9,7.2,t);
  const pen=v>0?(v<.4?[mix(M-108,M-96,v/.4),mix(M-92,M-78,v/.4)]:[mix(M-96,M-70,(v-.4)/.6),mix(M-78,M-112,(v-.4)/.6)]):[mix(C.x1||M+90,C.x0||M-50,s),M-92];C.pen=pen;C.s=s;C.v=v;
  let L=[.37,-.3];if(wr)L=mix2(L,C.U(pen[0]+8,pen[1]+22),wr);if(gr)L=mix2(L,C.U(M+30,M-60),gr);if(th)L=mix2(L,[.1,-1.2],th);if(re)L=mix2(L,[.62,-.85],re);
  const cy=Math.abs(Math.sin(t*6))*.08;if(ch)L=mix2(L,[.42,-.95-cy],ch*(1-sm(8.4,8.9,t)));C.hand=L;
  return pose(t,{L,R:ch?mix2([-.37,-.3],[-.42,-.95-cy],ch*(1-sm(8.4,8.9,t))):gr?mix2([-.37,-.3],C.U(M-14,M-60),gr):null,hop:ch?cy*.4:0,look:wr?.5:.4,eyeY:-.16*(wr+gr),happy:ch>.5,mouth:ch>.5?'open':v>.9?'smile':undefined,lean:-.1*th+.12*re,
   held:(c,lw,arms)=>{if(wr<.3)return;const p=mid(arms,'L');at(c,p[0],p[1]-4,-.35,c=>{rr(c,-5,-24,10,30,4,W.green,2.6,'#10240f');ln(c,[[0,-24],[0,-30]],W.green,5)})}})},
 under:(c,t,C)=>{const cr=sm(4.6,5.3,t),fly=(t-5.85)/.8;if(fly>1)return;c.save();c.globalAlpha*=sm(.3,.8,t);const hp=C.P(...(C.hand||[0,0]));let x=mix(M+6,hp[0]+4,cr),y=mix(M-92,hp[1]-14,cr);if(fly>0){x+=fly*300;y+=-150*fly+260*fly*fly}
  if(cr<1){at(c,x,y,-.03+cr*2,c=>{c.scale(1-cr*.86,1-cr*.62);rr(c,-128,-40,256,80,10-cr*2+cr*20,null,0,W.paper);const w=Math.min(190,wd(c,C.t,23,600));C.x1=M+20+w/2;C.x0=M+20-w/2;tx(c,C.t,14,1,23,W.ink,{w:600,max:190});if(C.s>0)ln(c,[[14+w/2+4,1],[14+w/2+4-(w+8)*C.s,2]],'#2f9e63',5);if(C.v>0){const a=[-114,0],b=[-102,14],d=[-76,-20];c.beginPath();c.moveTo(...a);const q=C.v;if(q<.4)c.lineTo(...mix2(a,b,q/.4));else{c.lineTo(...b);c.lineTo(...mix2(b,d,(q-.4)/.6))}st(c,'#2f9e63',7)}})}
  else at(c,x,y,t*(fly>0?9:0),c=>{ln(c,[[-15,-6],[-6,-15],[7,-13],[15,-4],[12,9],[2,15],[-11,11]],'#b9ad95',2,W.paper,1);ln(c,[[-7,-6],[1,0],[8,-5]],'#b9ad95',2);ln(c,[[-4,7],[1,0]],'#b9ad95',2)});c.restore()},
 ev:[[1700,()=>beep(900,500,.4,.02)],[3300,()=>beep(700,1200,.12)],[4800,()=>beep(240,160,.18,.03)],[7000,()=>{say(pick(['ירד מהרשימה!','אחת פחות','זהו, נמחק']),1800);beep(660,990,.12)}]]};
/* 11. waits on the package, and gets up when it is collected */
const boxOf=C=>{const p=C.P(0,0);return{x:p[0],y:p[1],w:C.h*.98,h:C.h*.4}};
B.pack={n:'יושב על החבילה',d:13600,c:W.boxL,start:C=>{C.p=H.pack()},at:()=>({y:-28,sc:.72}),
 act:(t,C)=>{const w=pl(3.6,4.1,5.8,6.3,t),ya=pl(7.6,8.1,9.3,9.8,t),tap=Math.max(0,Math.sin(t*9))*.03*(1-w)*(1-ya);return pose(t,{hop:.215,noShadow:1,sq:1+.05*ya,L:w?mix2([.34,-.4],[.42,-.82],w):ya?mix2([.34,-.4],[.4,-1.16],ya):[.34,-.4-tap],R:ya?mix2([-.34,-.4],[-.4,-1.16],ya):[-.34,-.4],look:w>.4?.8:ya>.3?0:.9*Math.sin(t*.9),eyeY:0,eyeH:ya>.4?.12:1,mouth:ya>.4?'o':w>.4?'flat':undefined,tilt:.05*Math.sin(t*.8),happy:t>11})},
 under:(c,t,C)=>{const b=boxOf(C);carton(c,b.x,b.y,b.w,b.h,C.p.shelf)},ev:[[1900,C=>say(C.p.place?'מחכה לך ב'+C.p.place:'אני שומר עליה',2600)],[4400,()=>say('נו, מתי אוספים?',1800)],[8300,()=>beep(330,200,.7,.02)]]};
B.packUp={n:'קם מהחבילה שנאספה',d:6400,c:W.boxL,start:C=>{C.p=H.pack()},at:t=>({x:-86*sm(1.2,2,t),y:-28,sc:.72}),
 act:(t,C)=>{const q=sm(1.2,2,t),hop=mix(.215,0,q)+.16*Math.sin(q*Math.PI),pu=pl(2.4,2.8,3.4,3.7,t),wv=sm(3.7,4,t);return pose(t,{hop,noShadow:q<1?1:undefined,L:pu?mix2([.37,-.3],[.52,-.34],pu):q<1?[.36,-.3-hop]:null,R:wv?mix2([-.37,-.3],[-.46-.05*Math.sin(t*11),-.86],wv):q<1?[-.36,-.3-hop]:null,lean:.12*pu,look:q>.6?.8:0,happy:t>3.6||t<1.1,mouth:'smile'})},
 under:(c,t,C)=>{const y=M+112,x=M+30*sm(1.3,2,t)+330*Math.pow(sm(2.9,4.8,t),1.3);carton(c,x,y,C.h*.98,C.h*.4,C.p.shelf);if(t>2){const g=ob((t-2)/.35);at(c,x-C.h*.22,y-C.h*.2,0,c=>{dot(c,0,0,17,'#2f9e63');ln(c,[[-7,0],[-2,6],[8,-6]],'#fff',4)},g)}},
 ev:[[1200,()=>beep(400,800,.12)],[2050,()=>beep(700,1000,.1)],[3700,()=>say(pick(['ביי חבילה!','סוף סוף נאספה','טוב, שמרתי עליה יפה']),1800)]]};
/* 12. rain within the hour: feels a drop and opens an umbrella */
B.umb={n:'פותח מטרייה',d:9400,c:W.blue,start:C=>{C.at=H.rainAt()},at:()=>({y:-10,sc:.8}),
 act:(t,C)=>{const o=pl(.9,1.5,2.7,3,t),up=sm(3,3.5,t),op=ob((t-3.6)/.45)*sm(3.6,3.7,t),sw=Math.sin(t*1.3)*.012;return pose(t,{R:o?mix2([-.37,-.3],[-.5,-.62],o):null,L:up?mix2([.37,-.3],[.3+sw,-.86],up):null,look:o>.3?-.7:0,eyeY:o>.2||t>7?-.2:0,eyeH:t>2.3&&t<2.9?1.2:1,mouth:t>2.3&&t<3?'o':op>.5?'smile':undefined,happy:t>4.4&&t<6.6,tilt:.03*Math.sin(t*.9),
  post:up?(c,lw)=>{const h=C.h,p=C.P(.3+sw,-.86),R=h*(.05+.37*op),tp=[p[0]-h*.16,p[1]-h*.36],y=tp[1]+h*(.1+.1*(1-op));c.save();c.globalAlpha*=up;ln(c,[[p[0]+h*.02,p[1]+h*.07],tp],W.blue,lw);c.beginPath();c.moveTo(tp[0]-R,y);c.bezierCurveTo(tp[0]-R*.9,tp[1]-h*.05,tp[0]-R*.4,tp[1]-h*.06,tp[0],tp[1]-h*.06);c.bezierCurveTo(tp[0]+R*.4,tp[1]-h*.06,tp[0]+R*.9,tp[1]-h*.05,tp[0]+R,y);for(let i=1;i>=-1;i--)c.quadraticCurveTo(tp[0]+(i)*R*.667,y-h*.05*op,tp[0]+(i-.5)*R*.667,y);c.closePath();st(c,W.blue,lw,'#081522');ln(c,[[tp[0],tp[1]-h*.06],[tp[0],tp[1]-h*.09]],W.blue,lw);c.restore()}:undefined})},
 over:(c,t,C)=>{const q=(t-1.6)/.7,p=C.P(-.5,-.66);if(q>0&&q<1)dot(c,p[0],mix(p[1]-190,p[1],q*q),4,W.blue);if(t>2.3&&t<2.8){const k=(t-2.3)/.5;c.save();c.globalAlpha*=1-k;dot(c,p[0],p[1],6+k*18,null,W.blue,2.4);c.restore()}
  const g=sm(4,4.8,t),u=C.P(.3-.16,-1.31);if(g>0){c.save();c.globalAlpha*=g*.75;for(let i=0;i<22;i++){const f=(t*.9+i*.37)%1,x=30+((i*.618)%1)*406,y=20+f*360;if(Math.abs(x-u[0])<C.h*.42&&y>u[1]-10)continue;if(Math.hypot(x-M,y-M)>220)continue;ln(c,[[x,y],[x-2,y+12]],W.blue,2.4)}c.restore()}},
 ev:[[2300,()=>beep(1400,900,.06)],[3700,()=>beep(300,700,.1)],[4500,C=>say(C.at?'גשם צפוי ב-\u2066'+C.at+'\u2069, '+H.gn('קח','קחי')+' מטרייה':'עוד מעט גשם',3400)]]};
/* 13. the last minutes of the workday: pushes the white now-dot towards the end-of-day dot */
B.push={n:'דוחף את השעון',d:9600,live:1,start:C=>{C.a=H.nowA();C.e=H.eod();C.sd=Math.sign(Math.sin(C.e.a-C.a))||1},
 at:(t,C)=>{const h=135,a=C.a,q=sm(0,1.2,t);return{x:Math.cos(a)*104*q,y:Math.sin(a)*104*q+.57*h-140,sc:.5}},
 f:t=>pl(1.7,2.4,2.9,3.1,t)*.6+pl(3.5,4.2,5.4,5.7,t),
 act:(t,C)=>{const f=B.push.f(t),a=C.a,T=[-Math.sin(a)*C.sd,Math.cos(a)*C.sd],o=C.off=f*9+Math.sin(t*40)*f*.8,rch=pl(1,1.6,5.8,6.3,t),x=M+Math.cos(a)*205+T[0]*(o-9),y=M+Math.sin(a)*205+T[1]*(o-9),pa=pl(6.3,6.6,8,8.4,t);H.shift('now',T[0]*o,T[1]*o);
  const p1=C.U(x+Math.cos(a)*-6,y-8),p2=C.U(x+Math.cos(a)*-6,y+10),rt=Math.cos(a)>=0;return pose(t,{L:rch?mix2([.37,-.3],rt?p1:p2,rch):null,R:rch?mix2([-.37,-.3],rt?p2:p1,rch):null,front:rch>.2?[rt?'R':'L']:null,lean:.2*Math.cos(a)*(.4*rch+f),sq:1-.06*f+.05*pa*Math.sin(t*9),look:Math.cos(a)*.9*rch,eyeY:.14*Math.sin(a)*rch,eyeH:1-.6*f,mouth:f>.3?'flat':pa>.3?'open':undefined})},
 under:(c,t,C)=>{},over:(c,t,C)=>{const f=B.push.f(t);if(f>.4){const p=C.P(-.34*Math.sign(Math.cos(C.a)||1),-.9);for(let i=0;i<3;i++){const q=(t*1.6+i/3)%1;c.save();c.globalAlpha*=(1-q)*f;dot(c,p[0]+(i-1)*12,p[1]-q*20,3,W.blue);c.restore()}}},
 ev:[[1700,()=>beep(200,260,.3,.03)],[3600,()=>beep(180,280,.5,.03)],[6300,C=>say(C.e.left+' וזהו!',2300)]]};
/* 14. hangs a do-not-disturb sign for the length of a meeting */
const sgPath=(t,C,a,b)=>{const q=sm(a,b,t),s=H.signAt(),p=C.P(0,-.4);return{q,x:mix(p[0],s[0],q),y:mix(p[1],s[1],q)-20*Math.sin(q*Math.PI),k:mix(1.15,1,q)}};
B.signUp={n:'תולה שלט לא להפריע',d:8400,live:1,c:W.red,start:C=>{C.s=Math.sign(H.signAt()[0]-M)},at:(t,C)=>({x:C.s*62*sm(1.4,2.6,t)*(1-.7*sm(4.6,5.6,t)),y:-6,sc:.6}),
 act:(t,C)=>{const g=sgPath(t,C,1.7,3.2),hd=1-sm(3.5,4,t),sh=pl(4.7,5.1,7,7.4,t);C.g=g;const a=C.U(g.x+40*g.k,g.y+18),b=C.U(g.x-40*g.k,g.y+18);return pose(t,{L:sh&&C.s<0?null:hd?mix2([.37,-.3],a,hd):null,R:hd?mix2([-.37,-.3],b,hd):sh?mix2([-.37,-.3],[-.42,-.62],sh):null,front:g.q<.35?['L','R']:null,tilt:-.08*sh,look:g.q>.2&&hd?C.s*.8:0,eyeY:g.q>.2&&hd?-.18:0,eyeH:sh>.4?.8:1,mouth:sh>.4?undefined:'smile',happy:t>7.2})},
 over:(c,t,C)=>{const g=C.g;if(g)sign(c,g.x,g.y,g.k,.22*damp(t-3.4,7,1.4),g.q>.98)},ev:[[3300,()=>beep(500,380,.07)],[5000,()=>say(pick(['ששש... פגישה','אני שומר על השקט']),2000)]]};
B.signDown={n:'מוריד את השלט',d:6800,live:1,c:W.red,start:C=>{C.s=Math.sign(H.signAt()[0]-M)},at:(t,C)=>({x:C.s*62*pl(.6,1.5,2.8,3.6,t),y:-6,sc:.6}),
 act:(t,C)=>{const g=sgPath(5-t,C,1.9,3.1),hd=pl(1.2,1.8,4.5,4.9,t),ch=sm(4.7,5,t);C.g=g;return pose(t,{L:ch?mix2([.37,-.3],[.46,-.9],ch*(1-sm(5.8,6.2,t))):hd?mix2([.37,-.3],C.U(g.x+40,g.y+18),hd):null,R:ch?mix2([-.37,-.3],[-.46,-.9],ch*(1-sm(5.8,6.2,t))):hd?mix2([-.37,-.3],C.U(g.x-40,g.y+18),hd):null,front:g.q<.35&&hd>.5?['L','R']:null,look:g.q>.3?C.s*.8:0,eyeY:g.q>.3?-.18:0,happy:ch>.4,mouth:'smile'})},
 over:(c,t,C)=>{const g=C.g;if(!g)return;const o=1-sm(4.3,4.8,t);if(o>0){c.save();c.globalAlpha*=o;sign(c,g.x,g.y,g.k*mix(.5,1,o),0,g.q>.98);c.restore()}},ev:[[1900,()=>beep(380,560,.07)],[4800,()=>say(pick(['נגמרה הפגישה!','אפשר שוב לדבר']),1700)]]};
/* 15. the evening before a birthday: blows up a balloon with the name on it */
B.balloon={n:'מנפח בלון',d:12000,c:W.pink,start:C=>{C.who=H.bday()},at:()=>({x:-74,y:-2,sc:.72}),
 r:t=>[1.3,2.3,3.3,4.3].reduce((a,b)=>a+ob((t-b)/.6)*.25*(t>b?1:0),0),
 act:(t,C)=>{const r=B.balloon.r(t),fl=sm(5.4,7.2,t),bw=[1.3,2.3,3.3,4.3].reduce((a,b)=>a+pl(b-.35,b,b+.3,b+.55,t),0),h=C.h,m=C.P(.2,-.62),R=mix(10,62,r),A=[m[0]+R*.95,m[1]-R*.25],Z=[M+76+7*Math.sin(t*1.3),M-92+5*Math.sin(t*1.7)];C.R=R;C.b=mix2(A,Z,fl);C.fl=fl;
  return pose(t,{L:fl?mix2([.24,-.56],[.45,-.6],fl):[.24,-.56],R:fl<.1?[-.02,-.52]:t>8?[-.45,-.8-.03*Math.sin(t*6)]:null,front:fl<.1?['L','R']:null,look:.8,eyeY:-.16*fl,eyeH:bw>.4?.4:1,mouth:fl<.05?(bw>.3?'o':'flat'):'smile',sq:1+.07*bw*(1)-.0,happy:t>7.4})},
 over:(c,t,C)=>{if(!C.b)return;const R=C.R,[x,y]=C.b,hd=C.P(.45,-.6),tl=[x-(1-C.fl)*R*.9,y+(C.fl?R*1.12*C.fl:0)+(1-C.fl)*R*.25];if(C.fl>.02){c.beginPath();c.moveTo(tl[0],tl[1]);c.bezierCurveTo(x+12,y+R+34,hd[0]+16,hd[1]-24,...mix2(tl,hd,1));st(c,'rgba(255,255,255,.6)',1.8)}
  c.beginPath();c.ellipse(x,y,R*.94,R*1.06,0,0,7);st(c,W.pink,3.4,'#3a1428');ln(c,[[tl[0],tl[1]-1],[tl[0]-5,tl[1]+7],[tl[0]+5,tl[1]+7]],W.pink,2.4,W.pink,1);c.beginPath();c.ellipse(x-R*.42,y-R*.5,R*.12,R*.24,.6,0,7);c.fillStyle='rgba(255,255,255,.5)';c.fill();
  if(R>30){let s=30*R/62;while(s>10&&wd(c,C.who,s,700)>R*1.5)s-=1;tx(c,C.who,x,y+2,s,'#fff',{w:700,max:R*1.6})}},
 ev:[[1300,()=>beep(300,420,.35,.02)],[2300,()=>beep(330,470,.35,.02)],[3300,()=>beep(360,520,.35,.02)],[4300,()=>beep(390,570,.35,.02)],[7000,C=>say('מחר יום ההולדת של '+C.who+'!',3000)]]};
/* 16. stretches a tape measure along the ring, from now to the next meeting */
B.tape={n:'מודד זמן פנוי',d:10200,live:1,c:W.gold,start:C=>{C.g=H.gap();C.a0=H.nowA();let d=C.g.a-C.a0;while(d<0)d+=Math.PI*2;C.da=d;C.rt=Math.cos(C.a0+d)>=Math.cos(C.a0);C.am=C.a0+Math.min(d,1.6)/2},at:(t,C)=>{const q=pl(0,1.2,7.6,8.8,t);return{x:Math.cos(C.am)*84*q,y:mix(-46,Math.sin(C.am)*84+.57*135-140,q),sc:.5}},
 e:t=>sm(1.6,3.9,t)*(1-sm(6.9,7.2,t)),
 act:(t,C)=>{const on=pl(1,1.5,7.3,7.7,t),e=B.tape.e(t),pt=a=>C.U(M+Math.cos(a)*186,M+Math.sin(a)*186),A=pt(C.a0),Z=pt(C.a0+C.da*e),L=C.rt?Z:A,R=C.rt?A:Z,hi=t>4.2&&t<6.8;return pose(t,{L:on?mix2([.37,-.3],L,on):null,R:on?mix2([-.37,-.3],R,on):null,look:on>.4?Math.max(-1,Math.min(1,Z[0]*1.4)):0,eyeY:on>.4?Math.max(-.2,Math.min(.16,(Z[1]+.75)*.2)):0,mouth:hi?'smile':t>1.6&&t<4?'flat':undefined,happy:t>4.6&&t<6.6||t>8.2,sq:t>7.1&&t<7.5?.92:1})},
 under:(c,t,C)=>{const e=B.tape.e(t);if(e<.005)return;const a=C.a0,b=C.a0+C.da*e;c.save();c.lineCap='butt';c.lineWidth=17;c.strokeStyle='#5c4710';c.beginPath();c.arc(M,M,197,a,b);c.stroke();c.lineWidth=2;c.strokeStyle=W.gold;for(const r of[188.5,205.5]){c.beginPath();c.arc(M,M,r,a,b);c.stroke()}const stp=Math.PI/72;for(let i=0;i*stp<=C.da*e;i++){const q=a+i*stp,r=i%6===0?190:i%3===0?196:200;ln(c,[[M+Math.cos(q)*r,M+Math.sin(q)*r],[M+Math.cos(q)*205,M+Math.sin(q)*205]],W.gold,i%6===0?2.4:1.5)}c.restore()},
 ev:[[1700,()=>beep(500,900,1.6,.012)],[4100,C=>say(C.g.t,3000)],[6950,()=>beep(1200,300,.12)]]};
/* 19. closes the day: everything left on the screen goes into a small bag, then the lamp goes off */
const IT=[[M-112,M-58],[M-14,M-104],[M+150,M+34]];
B.close={n:'סוגר את היום',d:13400,c:W.gold,start:C=>{C.k=H.clock();C.tasks=H.open();C.pk=H.hasPack()},at:t=>({x:-36,y:6,sc:.56}),
 bag:[M+86,M+142],
 item:(i,t,C)=>{const s=1.3+i*1.9,g=sm(s+.55,s+1.35,t),dn=sm(s+1.25,s+1.5,t),p=mix2(IT[i],[B.close.bag[0],B.close.bag[1]-84],g);return{x:p[0],y:p[1]-34*Math.sin(g*Math.PI)+46*dn,k:1-.45*g-.4*dn,on:t<s+1.5,h:pl(s,s+.5,s+1.25,s+1.6,t),r:Math.sin(g*Math.PI)*.2}},
 dark:t=>sm(9.25,9.4,t),
 act:(t,C)=>{let L=[.37,-.3],R=null,lk=0,ey=0;for(let i=0;i<3;i++){const q=B.close.item(i,t,C);if(q.h>0){const u=C.U(q.x,q.y+16);L=mix2(L,u,q.h);lk+=q.h*Math.sign(u[0])*.8;ey-=q.h*.1}}const z=pl(7,7.4,7.9,8.2,t);if(z)L=mix2(L,C.U(mix(M+56,M+116,sm(7.3,7.9,t)),M+80),z);const lp=pl(8.3,8.8,9.5,9.9,t);if(lp){R=mix2([-.37,-.3],C.U(M-96,M-70+14*pl(9,9.25,9.3,9.5,t)),lp);lk=-.7;ey=-.18*lp}
  return pose(t,{L,R,look:Math.max(-1,Math.min(1,lk+z*.8)),eyeY:ey,happy:t>10.4,mouth:t>10?'smile':undefined})},
 under:(c,t,C)=>{const on=1-B.close.dark(t),b=B.close.bag;if(on>0){const g=c.createLinearGradient(0,M-170,0,M+150);g.addColorStop(0,`rgba(255,211,120,${.26*on})`);g.addColorStop(1,'rgba(255,211,120,0)');ln(c,[[M-128,M-150],[M-64,M-150],[M+80,M+150],[M-250,M+150]],null,0,g,1)}
  ln(c,[[M-96,0],[M-96,M-184]],'#8b8794',2.4);ln(c,[[M-108,M-184],[M-84,M-184],[M-62,M-150],[M-130,M-150]],W.gold,3,'#1c160a',1);dot(c,M-96,M-146,7,on>.5?'#ffe9a8':'#3a3324');const pu=pl(9,9.25,9.3,9.5,t)*14;ln(c,[[M-96,M-140],[M-96,M-78+pu]],'#8b8794',1.6);dot(c,M-96,M-74+pu,4,W.gold)},
 over:(c,t,C)=>{const b=B.close.bag;for(let i=0;i<3;i++){const q=B.close.item(i,t,C);if(!q.on)continue;c.save();c.globalAlpha*=sm(.2,.8,t);at(c,q.x,q.y,q.r,c=>{if(i===1)clockTxt(c,0,0,46,C.k);else if(i===0){rr(c,-30,-24,60,48,7,null,0,W.paper);tx(c,C.tasks?String(C.tasks):'✓',0,-5,20,W.ink,{w:700,ltr:1});tx(c,C.tasks===1?'משימה':'משימות',0,13,12,W.ink)}else if(C.pk)carton(c,0,20,46,38);else{rr(c,-25,-22,50,46,7,W.blue,2.6,'#08131c');ln(c,[[-25,-9],[25,-9]],W.blue,2.6);for(let k=0;k<6;k++)dot(c,-13+(k%3)*13,2+(k/3|0)*11,2.4,W.blue)}},q.k);c.restore()}
  bag(c,b[0],b[1],92,62,1-sm(7.3,7.9,t),t);const d=B.close.dark(t);if(d>0){c.save();c.globalAlpha*=d*.72;c.fillStyle='#000';c.fillRect(0,0,466,466);c.restore();const f=C.head;if(f){flare(c,f[0],f[1],64,col(),.16*d)}}},
 ev:[[2700,()=>beep(500,350,.08)],[4600,()=>beep(500,350,.08)],[6500,()=>beep(500,350,.08)],[7400,()=>beep(400,900,.4,.02)],[9250,()=>beep(1500,900,.04,.05)],[10000,()=>say(pick(['זהו להיום. נתראה מחר','סגרנו. ערב טוב','כל הכבוד על היום']),2600)]]};
/* 20. first morning of the week: takes today's meetings out of a bag, one by one */
B.week={n:'פותח את השבוע',d:9000,c:W.blue,start:C=>{const L=H.today();C.more=Math.max(0,L.length-4);C.L=L.slice(0,4);C.n=C.L.length;C.dd=3.2+Math.max(1,C.n)*1.7+2.2},dur:C=>C.dd*1000,at:()=>({x:64,y:-8,sc:.52}),
 act:(t,C)=>{let R=[-.37,-.3],lk=-.5,h=0;for(let i=0;i<Math.max(1,C.n);i++){const s=1.6+i*1.7,g=sm(s+.35,s+1.1,t),on=pl(s-.25,s+.2,s+1.2,s+1.5,t);if(on>0){const y=C.n?M-146+i*41:M+4;R=mix2(R,C.U(M-10-60*(1-g),mix(M+70,y+20,g)),on);h=Math.max(h,on*g)}}const e=t>1.6+Math.max(1,C.n)*1.7;return pose(t,{R,look:e?0:lk,eyeY:-.16*h+.1*(1-h)*(e?0:1),happy:e,mouth:e?'smile':undefined})},
 under:(c,t,C)=>{},over:(c,t,C)=>{const b=[M-66,M+124];for(let i=0;i<C.n;i++){const s=1.6+i*1.7,g=sm(s+.35,s+1.1,t);if(t<s+.2)continue;const m=C.L[i];c.save();c.globalAlpha*=sm(s+.2,s+.5,t);at(c,mix(b[0],M,g),mix(M+58,M-146+i*41+(i?0:0),g),(1-g)*-.25,c=>{pill(c,'\u2066'+m.hm+'\u2069  '+m.t,0,0,19,m.c||W.blue,{max:[250,310,350,370][i]})},mix(.35,1,ob(g)));c.restore()}bag(c,b[0],b[1],100,64,sm(.9,1.5,t),t);
  if(!C.n&&t>2.6){const g=sm(2.6,3.2,t);for(let i=0;i<9;i++){const a=-Math.PI/2+(i-4)*.24,r=g*110+Math.sin(t*2+i)*6;c.save();c.globalAlpha*=1-sm(4,5.5,t);dot(c,b[0]+Math.cos(a)*r,M+60+Math.sin(a)*r+g*g*30,4,[W.gold,W.pink,W.blue,W.green][i%4]);c.restore()}}},
 ev:[[1200,()=>say('שבוע חדש!',1700)],[2300,()=>beep(500,800,.1)],[4000,C=>C.n>1&&beep(540,860,.1)],[5700,C=>C.n>2&&beep(580,920,.1)],[7400,C=>C.n>3&&beep(620,980,.1)]],
 end:C=>C.n?(C.more?'ועוד '+C.more+' אחריהן':C.n===1?'פגישה אחת היום, וזהו':'זה מה שיש היום'):'אין פגישות היום!'};
/* 21. hangs tiny socks to dry between the two sides of the ring */
const RY=x=>M-96+16*(1-Math.pow((x-M)/200,2));
B.laundry={n:'תולה כביסה',d:13600,at:(t,C)=>{let x=-104;for(let i=1;i<4;i++)x=mix(x,-104+i*69,sm(1.1+i*2-.3,1.6+i*2,t));return{x:mix(x-10,0,sm(9.4,10.2,t)),y:-26,sc:.54}},
 act:(t,C)=>{let L=[.37,-.3],on=0;for(let i=0;i<4;i++){const s=1.1+i*2,o=pl(s,s+.75,s+1.2,s+1.55,t);if(o>0){L=mix2([.2,-.3],C.U(M-104+i*69,RY(M-104+i*69)+8),o);on=o}}const e=sm(9.6,10,t);return pose(t,{L,R:on?mix2([-.37,-.3],[-.3,-.42],on):null,front:null,look:on?.45:e?.6*Math.sin(t*1.2):.2,eyeY:-.18*Math.max(on,e),happy:t>10.6,mouth:t>9.8?'smile':on>.6?'flat':undefined})},
 over:(c,t,C)=>{const E=[W.pink,W.gold,W.blue,W.green],wn=sm(9.2,10,t);c.beginPath();c.moveTo(18,RY(18));for(let x=18;x<=448;x+=10)c.lineTo(x,RY(x));st(c,'rgba(255,255,255,.7)',2.2);dot(c,20,RY(20),5,W.gold);dot(c,446,RY(446),5,W.gold);
  for(let i=0;i<4;i++){const s=1.1+i*2,x=M-104+i*69;if(t<s)continue;const g=sm(s,s+.8,t),y=RY(x)+20,hp=C.P(.2,-.3),p=mix2(hp,[x,y],g);at(c,p[0],p[1]-15,(g<1?0:.22*damp(t-s-.8,7,1.3))+.24*wn*Math.sin(t*3.2+i*.7),c=>{sock(c,0,16,1.15,E[i]);if(g>.95)rr(c,-2.5,-9,5,13,2,null,0,W.paper)})}
  if(wn>0){c.save();c.globalAlpha*=wn*.4;for(let i=0;i<3;i++){const q=(t*.5+i/3)%1,x=20+q*430,y=M-20+i*16;c.save();c.globalAlpha*=Math.sin(q*Math.PI);c.beginPath();c.moveTo(x-40,y);c.quadraticCurveTo(x-10,y-10,x+30,y);st(c,'#dff',2);c.restore()}c.restore()}},
 ev:[[1950,()=>beep(700,850,.05)],[3950,()=>beep(740,900,.05)],[5950,()=>beep(780,950,.05)],[7950,()=>beep(820,1000,.05)],[9900,()=>say(pick(['גרב אחת תמיד נעלמת','ריח של נקי','עד הערב זה יבש']),2200)]]};
/* 22. a quick sweep before a friend walks in */
B.sweep={n:'מנקה לפני אורחים',d:5600,at:t=>({x:78*Math.sin((t-.6)*2.3)*pl(.5,.9,3.4,3.8,t),y:-34,sc:.7}),
 act:(t,C)=>{const sw=pl(.4,.8,3.6,3.9,t),s=Math.sin(t*9),hd=sm(3.6,4,t);C.s=s;C.sw=sw;return pose(t,{L:hd>.5?[.16,-.36]:[.3+.07*s*sw,-.5],R:hd>.5?[-.16,-.36]:[.14+.1*s*sw,-.32],front:hd>.5?null:['R'],lean:.08*s*sw,look:hd>.5?.9:.5*s,eyeY:hd>.5?0:.16,happy:t>4.2,mouth:hd>.5?'smile':'flat',
  held:(c,lw,arms)=>{const o=1-hd;if(o<.05)return;const a=mid(arms,'L'),b=mid(arms,'R');let dx=b[0]-a[0],dy=b[1]-a[1];const l=Math.hypot(dx,dy)||1;dx/=l;dy/=l;if(dy<.3){dy=.9;dx=-.3}const e=[C.P(0,0)[0]-C.h*.02+C.h*.22*s*sw,C.P(0,-.02)[1]],tp=[a[0]+(a[0]-e[0])*.35,a[1]+(a[1]-e[1])*.35];c.save();c.globalAlpha*=o;ln(c,[tp,[e[0],e[1]-C.h*.12]],W.warm,4);const w=C.h*.09;ln(c,[[e[0]-w*.5,e[1]-C.h*.13],[e[0]+w*.5,e[1]-C.h*.13],[e[0]+w*1.1-8*s,e[1]],[e[0]-w*1.1-8*s,e[1]]],W.gold,3,'#2a2208',1);for(let i=-1;i<2;i++)ln(c,[[e[0]+i*w*.3,e[1]-C.h*.1],[e[0]+i*w*.6-8*s,e[1]-2]],W.gold,2);c.restore()}})},
 under:(c,t,C)=>{const p=C.P(0,0);if(C.sw>.4)for(let i=0;i<3;i++){const q=(t*1.5+i/3)%1;dust(c,p[0]+(C.s>0?20:-20),p[1],q,C.s>0?1:-1)}},ev:[[500,()=>say('רגע, באים אורחים!',2400)],[4100,()=>beep(700,1000,.1)]]};
/* 23. looks for something behind the clock and under the line, and finds a sock */
B.search={n:'מחפש משהו',d:12400,live:1,real:1,start:C=>{C.k=H.clkH();C.s=H.clock()},at:t=>{const b=pl(.9,1.8,3.7,4.4,t);return{x:mix(-40*b,-26,sm(4.4,5,t))*(1-sm(7.6,8.2,t)),y:mix(-32,-122,b),sc:.5}},
 act:(t,C)=>{const b=pl(1.2,1.9,3.6,4.1,t),l=pl(4.9,5.5,7.2,7.6,t),f=sm(7.6,8.1,t);C.l=l;C.f=f;return pose(t,{noShadow:t<4.2?1:undefined,L:b>.05?mix2([.37,-.3],C.U(M+18,C.k.y+18),b):f?mix2([.37,-.3],[.44,-.84],f):l?mix2([.37,-.3],C.U(M+30,M+118-6*l),l):null,R:l?mix2([-.37,-.3],[-.3,-.12],l):null,look:b>.4?(t<2.7?-1:1):l>.3?.5:f?.4:Math.sin(t*2)*.6,eyeY:b>.4?-.08:l>.3?.22:f?-.2:0,tilt:.12*l,headOff:[0,.04*l],eyeH:l>.4?.8:1,happy:t>8.6,mouth:f>.5?'open':'flat'})},
 over:(c,t,C)=>{const b=pl(1.6,2,3.4,3.8,t);at(c,M,C.k.y-5*b,-.12*b+Math.sin(t*9)*.02*b,c=>clockTxt(c,0,0,32,C.s,.95));const s=sm(5.8,6.4,t);if(s>0){const h=C.P(.44,-.84),p=mix2([M+24,M+128],[h[0],h[1]-10],C.f||0);c.save();c.globalAlpha*=s;sock(c,p[0],p[1]-6*Math.sin(t*5)*(C.f||0),1.4,W.pink,mix(1.5,.1*Math.sin(t*4),C.f||0));c.restore()}},
 ev:[[600,()=>say('איפה שמתי את זה...',1500)],[6300,()=>beep(500,900,.12)],[8200,()=>say(pick(['הנה היא! הגרב','מצאתי את הגרב!']),2200)]]};
/* 24. yoga: arms up, wobbles, finds his balance */
B.yoga={n:'יוגה',d:13200,c:'#b79cff',at:()=>({y:-30,sc:.8}),
 act:(t,C)=>{const up=pl(1.1,2.3,8.8,9.6,t),wb=pl(2.6,4.6,5,5.7,t),st2=pl(5.8,6.4,8.5,8.8,t),w=Math.sin(t*5.2)*wb,na=sm(9.7,10.4,t),br=Math.sin(t*1.4)*.02;let L=mix2([.37,-.3],[.045+.22*Math.abs(w),-1.17-br],up),R=mix2([-.37,-.3],[-.045-.22*Math.abs(w),-1.17-br],up);if(na){L=mix2([.37,-.3],[.035,-.42],na);R=mix2([-.37,-.3],[-.035,-.42],na)}
  return pose(t,{L,R,front:na>.2?['L','R']:null,lean:.17*w,tilt:-.12*w,hx:.02*w,sq:1+.05*up+br*.5,look:w*.8,eyeH:wb>.5?1.15:1,pose:st2>.5||na>.8?'sleep':undefined,mouth:wb>.5?'o':st2>.5||na>.5?'smile':undefined})},
 under:(c,t,C)=>{const p=C.P(0,.005);c.save();c.globalAlpha*=.9;c.beginPath();c.ellipse(p[0],p[1]+4,C.h*.52,C.h*.055,0,0,7);st(c,'#b79cff',3,'#120d20');c.restore()},
 ev:[[1200,()=>say('נושמים פנימה...',1500)],[4600,()=>say('אופס...',900)],[6500,()=>{say('מצאתי את האיזון',1900);beep(520,520,1,.02)}],[10500,()=>say('אוממ...',1500)]]};
/* 25. climbs the inside of the ring to the top and looks out */
B.climb={n:'מטפס על הטבעת',d:14200,live:1,a:t=>{const k=[1.3,2.2,3.1,4.9,5.8,6.7,7.6];let q=0;for(const s of k)q+=sm(s,s+.6,t)/7;q-=.09*pl(4,4.2,4.5,5,t);return mix(1.05,-Math.PI/2,cl(q))},
 at:(t,C)=>{const a=B.climb.a(t),r=mix(0,128,sm(.3,1.2,t))*(1-sm(11.2,12.3,t)),h=124;return{x:Math.cos(a)*r,y:Math.sin(a)*r+.57*h-140,sc:.46}},
 act:(t,C)=>{const a=B.climb.a(t),on=pl(.8,1.2,8.3,8.7,t),st1=Math.sin(t*3.45),pt=(b,r)=>C.U(M+Math.cos(b)*r,M+Math.sin(b)*r),A=pt(a-.24-.1*st1,212),Z=pt(a+.24-.1*st1,212),L=A[0]>Z[0]?A:Z,R=A[0]>Z[0]?Z:A,tp=pl(8.4,8.9,10.8,11.1,t),slp=pl(4,4.15,4.6,4.9,t);
  return pose(t,{noShadow:1,L:tp?mix2([.37,-.3],pt(-Math.PI/2+.34,212),tp):on?mix2([.37,-.3],L,on):null,R:tp?mix2([-.37,-.3],[-.2,-.9],tp):on?mix2([-.37,-.3],R,on):null,front:tp>.3?['R']:null,lean:.12*Math.cos(a)*on,look:tp>.3?Math.sin((t-8.6)*1.9):Math.cos(a)*.5*on,eyeY:tp>.3?.05:-.16*on,eyeH:slp>.4?1.25:tp>.4?.75:1,mouth:slp>.4?'o':tp>.3?'smile':on?'flat':undefined,happy:t>12})},
 ev:[[4050,()=>{say('אוי אוי',900);beep(700,300,.2)}],[9000,()=>say(pick(['איזה נוף מפה!','רואים את כל המשרד','מפה הכול נראה קטן']),2300)],[11300,()=>beep(900,300,.7,.025)]]};
/* 27. builds a tower out of the clock's digits, then puts them back */
B.digits={n:'בונה מגדל מהשעון',d:13800,live:1,real:1,at:t=>({x:34-8*sm(7.6,8.2,t),y:-20,sc:.52}),start:C=>{C.y0=H.clkH().y;C.s=[...H.clock()]},
 /* the real digits drop from the clock, he catches and stacks them; the colon stays up */
 X0:(c,C)=>{if(C.X)return;const w=C.s.map(h=>wd(c,h,32,500));let p=M-w.reduce((a,b)=>a+b,0)/2;C.X=w.map(v=>{p+=v;return p-v/2})},
 pos:(i,t,C)=>{const s=1.1+i*1.55,g=sm(s+.1,s+1.15,t),b=sm(9.6+(3-i)*.35,10.4+(3-i)*.35,t),A=[C.X?C.X[[0,1,3,4][i]]:M,C.y0],Z=[M-52+(i%2?2:-2)+Math.sin(t*2.6)*pl(7,7.6,9.2,9.6,t)*(i+1)*1.4,M+108-i*24];let p=mix2(A,Z,g);p[0]-=Math.sin(g*Math.PI)*14;p=mix2(p,A,b);return{x:p[0],y:p[1],h:pl(s+.6,s+.95,s+1.15,s+1.45,t),r:Math.sin(g*Math.PI)*.35+Math.sin(b*Math.PI)*.8}},
 act:(t,C)=>{let R=[-.37,-.3],lk=-.3,ey=0,on=0;for(let i=0;i<4;i++){const q=B.digits.pos(i,t,C);if(q.h>0){const u=C.U(q.x+9,q.y+4);R=mix2(R,u,q.h);on=q.h;lk=-.8;ey=Math.max(-.2,Math.min(.14,(u[1]+.7)*.25))}}const pr=pl(7.4,7.8,9.1,9.5,t),pk=pl(9.2,9.4,9.6,9.9,t);if(pk)R=mix2(R,C.U(M-44,M+40),pk);return pose(t,{R,L:pr?mix2([.37,-.3],[.42,-.62],pr):null,front:null,look:pr>.4?-.8:t>10.8?0:lk,eyeY:pr>.4?-.1:ey,happy:pr>.5||t>11.6,mouth:pr>.4?'smile':on>.4?'flat':undefined})},
 over:(c,t,C)=>{B.digits.X0(c,C);c.globalAlpha*=.95;tx(c,':',C.X[2],C.y0,32,'#fff',{ltr:1,w:500});for(let i=0;i<4;i++){const q=B.digits.pos(i,t,C);at(c,q.x,q.y,q.r,c=>tx(c,C.s[[0,1,3,4][i]],0,0,32,'#fff',{ltr:1,w:500}))}},
 ev:[[2200,()=>beep(300,300,.06)],[3750,()=>beep(340,340,.06)],[5300,()=>beep(380,380,.06)],[6850,()=>beep(430,430,.06)],[7500,()=>say(pick(['המגדל הכי גבוה במשרד','מגדל של זמן','לא לגעת!']),1700)],[9400,()=>beep(600,1000,.12)],[11700,()=>say('החזרתי, הכול במקום',1700)]]};
/* 34. the rain is over: pushes the cloud off the screen and the sun comes out */
B.cloud={n:'דוחף ענן',d:9800,c:W.gold,cx:t=>M+16-(26*sm(1.5,2.2,t)+34*sm(2.6,3.3,t)+300*Math.pow(sm(3.6,6.2,t),1.4)),at:t=>({x:Math.max(-64,B.cloud.cx(t)-M+112)*(1-sm(6.4,7.2,t)),y:-16,sc:.58}),
 act:(t,C)=>{const x=B.cloud.cx(t),g=pl(.9,1.4,5,5.4,t),u=C.U(x+88,M-58),f=pl(1.5,1.8,2,2.2,t)+pl(2.6,2.9,3.1,3.3,t)+pl(3.6,4,4.8,5.2,t),ok=sm(6.6,7,t);return pose(t,{R:g?mix2([-.37,-.3],u,g):ok?mix2([-.37,-.3],[-.43,-.9],ok*(1-sm(8.4,8.8,t))):null,L:g?mix2([.37,-.3],[u[0]+.12,u[1]+.16],g):ok?mix2([.37,-.3],[.43,-.9],ok*(1-sm(8.4,8.8,t))):null,lean:-.16*f*g-.05*g,look:g?-.9:0,eyeY:-.1*g,eyeH:1-.5*f,mouth:f>.4?'flat':ok>.4?'smile':undefined,happy:ok>.5})},
 under:(c,t,C)=>{const s=sm(4.6,6.8,t),x=M+70,y=M-120;if(s>0){c.save();c.globalAlpha*=s;flare(c,x,y,110,'#ffd34d',.32);for(let i=0;i<10;i++){const a=i/10*6.283+t*.25,r=46+4*Math.sin(t*2+i);ln(c,[[x+Math.cos(a)*r,y+Math.sin(a)*r],[x+Math.cos(a)*(r+15),y+Math.sin(a)*(r+15)]],W.gold,4)}dot(c,x,y,34*ob(s),'#3b2d08',W.gold,4);c.restore()}
  const cx=B.cloud.cx(t);cloud(c,cx,M-86,1,W.blue);c.save();c.globalAlpha*=1-sm(3,5,t);for(let i=0;i<5;i++){const f=(t*.8+i*.31)%1;if(i>4-t*.9)continue;ln(c,[[cx-60+i*28,M-46+f*110],[cx-61+i*28,M-37+f*110]],W.blue,3)}c.restore()},
 ev:[[1600,()=>beep(180,240,.3,.03)],[2700,()=>beep(190,260,.3,.03)],[3700,()=>beep(200,330,.8,.025)],[6700,()=>{say(pick(['נגמר הגשם!','פיניתי לך שמש','שמש! סוף סוף']),2200);beep(660,990,.14)}]]};

/* ---- situations that keep his own two eyes ---- */
const EY={};
/* 8. a cold day: pulls a blanket up from the bottom of the screen */
EY.blanket={n:'מתכסה בשמיכה',d:14500,up:(t,u)=>{const q=pl(1.6,3.2,12.2,13.6,t);u.y=(u.y||0)-14*q+3*Math.sin(t*1.2)*q;u.s=(u.s||1)*(1-.06*q)},
 over:(c,t)=>{const q=ob(sm(1.6,3.2,t))*(1-sm(12.2,13.6,t)),k=col(),y=mix(480,M+56+3*Math.sin(t*1.2),q);if(q<=0)return;const e=x=>y+7*Math.sin(x/38+1)+Math.pow((x-M)/233,2)*-10;c.save();c.beginPath();c.moveTo(0,e(0));for(let x=0;x<=466;x+=8)c.lineTo(x,e(x));c.lineTo(466,470);c.lineTo(0,470);c.closePath();c.fillStyle='#17142a';c.fill();c.save();c.clip();
  for(let i=0;i<7;i++){c.globalAlpha=.55;ln(c,[[-10+i*80,y-20],[-30+i*84,480]],W.warm,9)}for(let i=0;i<4;i++){c.beginPath();for(let x=0;x<=466;x+=12){const yy=e(x)+44+i*52;x?c.lineTo(x,yy):c.moveTo(x,yy)}c.globalAlpha=.5;st(c,W.pink,9)}c.restore();
  c.shadowColor=k;c.shadowBlur=8;c.beginPath();for(let x=0;x<=466;x+=8)x?c.lineTo(x,e(x)):c.moveTo(x,e(x));st(c,k,5);
  for(const s of[-1,1]){const x=M+s*128,yy=e(x);c.beginPath();c.moveTo(x-17,yy+20);c.bezierCurveTo(x-22,yy-20,x+22,yy-20,x+17,yy+20);c.closePath();st(c,k,4,'#000');c.shadowBlur=0;for(const d of[-6,6])ln(c,[[x+d,yy+4],[x+d,yy+13]],k,3)}c.restore()},
 ev:[[100,()=>{H.shiver();H.face('worried',1600)}],[1500,()=>H.face('focus',1300)],[3400,()=>{H.face('happy',3500);say(pick(['אחח, חמים','קר היום. אני פה','מישהו רוצה פינה?']),2200)}],[7600,()=>H.face('sleepy',4200)],[12000,()=>H.face('happy',1500)]]};
/* 18. the air conditioner is on: a light breeze moves him */
EY.breeze={n:'נהנה מהמזגן',d:9000,up:(t,u)=>{const q=pl(.3,1.4,7.4,8.8,t);u.x=(u.x||0)+q*(20+9*Math.sin(t*2.1));u.y=(u.y||0)+q*5*Math.sin(t*1.6)},
 over:(c,t)=>{const q=pl(.2,1,7.4,8.8,t);c.save();for(let i=0;i<7;i++){const f=((t*.34+i*.29)%1),x=-90+f*600,y=74+i*50+Math.sin(i*2.3)*12,a=Math.sin(f*Math.PI)*q*.6;c.globalAlpha=a;c.beginPath();c.moveTo(x-62,y);c.bezierCurveTo(x-20,y-14,x+14,y+14,x+56,y);if(i%3===0)c.bezierCurveTo(x+84,y-12,x+78,y-30,x+62,y-22);st(c,'#bfe6ff',3)}
  for(let i=0;i<9;i++){const f=((t*.22+i*.137)%1),x=-20+f*510,y=60+((i*.618)%1)*340+Math.sin(t*1.5+i)*14;c.globalAlpha=Math.sin(f*Math.PI)*q*.85;at(c,x,y,t*.8+i,c=>{for(let k=0;k<3;k++){const a=k*Math.PI/3;ln(c,[[-Math.cos(a)*6,-Math.sin(a)*6],[Math.cos(a)*6,Math.sin(a)*6]],'#dff3ff',2)}})}c.restore()},
 ev:[[200,()=>H.face('surprised',500)],[800,()=>H.face('happy',6400)],[1400,()=>H.look(-.7,-.2,1500)],[2600,()=>say(pick(['אחחח, איזה כיף','רוח! תשאיר'+H.gn('','י')+' ככה','סוף סוף קריר']),2300)]]};
/* 7. what he draws in the breath fog: strokes in a -60..60 box */
const cir=(x,y,r,a=0,b=6.3)=>{const L=[];for(let i=0;i<=20;i++){const q=a+(b-a)*i/20;L.push([x+Math.cos(q)*r,y+Math.sin(q)*r])}return L};
const FOGP={sun:[cir(0,0,24),...[0,1,2,3,4,5,6,7].map(i=>{const a=i*Math.PI/4;return[[Math.cos(a)*36,Math.sin(a)*36],[Math.cos(a)*54,Math.sin(a)*54]]})],
 rain:[[...cir(-20,-8,18,1.7,4.6),...cir(4,-22,20,3.6,6),...cir(28,-4,16,4.8,7.7),[-22,10]],[[-20,26],[-26,44]],[[4,26],[-2,44]],[[28,26],[22,44]]],
 pack:[[[-42,-18],[42,-18],[42,42],[-42,42],[-42,-18]],[[-42,-18],[-28,-42],[28,-42],[42,-18]],[[0,-42],[0,4]]],
 cal:[[[-42,-32],[42,-32],[42,44],[-42,44],[-42,-32]],[[-42,-10],[42,-10]],[[-20,-46],[-20,-24]],[[20,-46],[20,-24]],[[-16,16],[-4,28],[20,4]]],
 cake:[[[-44,4],[44,4],[44,44],[-44,44],[-44,4]],[[-44,22],[-22,32],[0,20],[22,32],[44,22]],[[0,4],[0,-22]],cir(0,-36,8)]};
/* games.js, eyegames.js: games with the things on the screen, full body and eyes only */
if(window.BuddyGames){const GM=window.BuddyGames(H,{M,W,cl,sm,pl,mix,mix2,ob,damp,pose,st,ln,rr,dot,tx,wd,at,col,say,pick,beep,carton,cloud,flare});Object.assign(B,GM.body);Object.assign(EY,GM.eyes)}
return{body:B,eyes:EY,sign,FOGP,W};
};
