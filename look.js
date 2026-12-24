/* BuddyLook: shared eye styles and full-body figures for the desk buddy.
   Used by the simulator and the personalization app. Coordinates are in the 466x466 screen space.
   drawEye draws only the eye shape inside a w x h box; callers apply lids/blink themselves. */
(function(){
const TAU=Math.PI*2;
const GROUPS={simple:'פשוטות',anime:'אנימה קלאסית',power:'רמות כוח',animal:'חיות',human:'אנושיות',strange:'משונות',robot:'רובוטיות'};
const EYE_STYLES=[
 ['soft','רכות','simple'],['round','עגולות','simple'],['pill','גבוהות','simple'],['dots','נקודות קטנות','simple'],['square','מרובעות','simple'],
 ['ring','טבעות','simple'],['crescent','חצי ירח','simple'],['diamond','יהלומים','simple'],
 ['slit','חתול','animal'],['snake','נחש','animal'],['goat','עז','animal'],['owl','ינשוף','animal'],['frog','צפרדע','animal'],
 ['fly','זבוב','animal'],['spider','עכביש','animal'],['shark','כריש','animal'],['bunny','ארנב','animal'],
 ['human','אנושיות','human'],['iris','עם אישון','human'],['anime','אנימה נוצצות','human'],['button','כפתורים של בובה','human'],['lash','עם ריסים','human'],
 ['cyclops','עין אחת','strange'],['three','שלוש עיניים','strange'],['alien','חייזר','strange'],['spiral','מהופנט','strange'],['heart','לבבות','strange'],['star','כוכבים','strange'],
 ['hero','גיבור אנימה','anime'],['superT','מצב-על טורקיז','anime'],['wildG','פרא זהוב','anime'],['glare','מבט יריב','anime'],['shoujo','נוצצות ענקיות','anime'],['pie','קריקטורה ישנה','anime'],
 ['pw0','רגיל עם גבות','power'],['pw1','זהב','power'],['pw2','זהב עם ברקים','power'],['pw3','זהב בלי גבות','power'],['pw4','פרא אדום','power'],['pw5','אל אדום','power'],['pw6','אל כחול','power'],
 ['scanner','סורק','robot'],['visor','מסכה','robot'],['pixel','פיקסלים','robot'],['led','נורות לד','robot'],['crt','מסך ישן','robot']];
/* fill = share of the box the shape really covers, so lids/blink line up with it */
const LAYOUT={pw0:{w:.88,h:1.08,sep:.95,fill:.9},pw1:{w:1.4,h:.6,sep:1.06,fill:.75},pw2:{w:1.4,h:.6,sep:1.06,fill:.75},pw3:{w:1.45,h:.5,sep:1.08,fill:.72},pw4:{w:1.4,h:.6,sep:1.06,fill:.75},pw5:{w:1.4,h:.58,sep:1.06,fill:.75},pw6:{w:1.4,h:.6,sep:1.06,fill:.75},hero:{w:1.3,h:.8,sep:1.06,fill:.86},superT:{w:1.3,h:.74,sep:1.06,fill:.84},wildG:{w:1.3,h:.78,sep:1.06,fill:.86},glare:{w:1.35,h:.52,sep:1.06,fill:.8},shoujo:{w:1.05,h:1.32,sep:.98},pie:{w:.82,h:1.2,sep:.8},square:{w:1,h:.85},ring:{w:1,h:1},diamond:{w:1.05,h:1.1},snake:{w:1.05,h:.95},shark:{w:.9,h:.9},bunny:{w:1,h:1,fill:.92},alien:{w:1.25,h:1.05,sep:.95},
 three:{w:.85,h:.85},visor:{w:3.2,h:.62,single:1},led:{w:1.05,h:1.05},crt:{w:1.15,h:1},crescent:{w:1.05,h:.7,fill:.8},pill:{w:.72,h:1.12,sep:.86},dots:{w:.9,h:.9,fill:.62},button:{w:.95,h:.85},human:{w:1.25,h:.82,sep:1.02},anime:{w:1,h:1.12},
 owl:{w:1.18,h:1,sep:1.02,fill:.96},frog:{w:1.12,h:.98,sep:1.04,fill:.96},fly:{w:1.3,h:1.15,sep:1.02},spider:{w:1.3,h:1,sep:.98},
 cyclops:{w:1.75,h:1.32,single:1},scanner:{w:3.1,h:.4,single:1},heart:{w:1.1,h:1},star:{w:1.15,h:1.05,fill:.92},spiral:{fill:.96}};
const layout=s=>Object.assign({w:1,h:1,sep:1,single:0,fill:1},LAYOUT[s]||{});
/* eye positions relative to the face centre: [dx,dy,scale] (scale multiplies the base 96x118 eye after layout w/h) */
function eyeLayout(s){const L=layout(s);if(s==='three')return[[-112,14,.8],[0,-40,1],[112,14,.8]];if(L.single)return[[0,0,1]];return[[-86*L.sep,0,1],[86*L.sep,0,1]]}
function drawBrow(c,cx,cy,w,h,side,tilt,col){c.save();c.strokeStyle=col;c.lineCap='round';c.lineWidth=Math.max(3,w*.1);const y=cy-h/2-Math.max(10,h*.18),k=(tilt||0)*h*.25;c.beginPath();c.moveTo(cx+side*w*.42,y-k);c.quadraticCurveTo(cx,y-h*.08-k*.2,cx-side*w*.42,y+k);c.stroke();c.restore()}
function rr(c,x,y,w,h,r){r=Math.max(0,Math.min(r,w/2,h/2));c.beginPath();if(c.roundRect)c.roundRect(x,y,w,h,r);else{c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath()}}
function almond(c,x,y,w,h){c.beginPath();c.moveTo(x-w/2,y);c.bezierCurveTo(x-w/4,y-h*.68,x+w/4,y-h*.68,x+w/2,y);c.bezierCurveTo(x+w/4,y+h*.68,x-w/4,y+h*.68,x-w/2,y);c.closePath()}
function heartP(c,x,y,s){c.beginPath();c.moveTo(x,y+s*.35);c.bezierCurveTo(x-s*.7,y-s*.1,x-s*.35,y-s*.65,x,y-s*.25);c.bezierCurveTo(x+s*.35,y-s*.65,x+s*.7,y-s*.1,x,y+s*.35);c.closePath()}
function starP(c,x,y,R,r){c.beginPath();for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,q=i%2?r:R;c.lineTo(x+Math.cos(a)*q,y+Math.sin(a)*q)}c.closePath()}
/* Gal 2026-12-19: reads #rgb, #rrggbb and rgb() (a tinted eye colour used to come in as rgb() and turned the eyes grey/black) */function shade(hex,k){hex=String(hex||'#9ff3e1');let r,g,b;const mm=/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(hex);if(mm){r=+mm[1];g=+mm[2];b=+mm[3]}else{let h=hex.replace('#','');if(h.length===3)h=h.split('').map(x=>x+x).join('');const n=parseInt(h.slice(0,6),16)||0;r=n>>16&255;g=n>>8&255;b=n&255}const f=v=>Math.max(0,Math.min(255,Math.round(k<0?v*(1+k):v+(255-v)*k)));return`rgb(${f(r)},${f(g)},${f(b)})`}
function sharp(c,cx,cy,w,h,side,k=1){const ix=cx-side*w/2,iy=cy+h*.14,ox=cx+side*w/2,oy=cy-h*.2*k;c.beginPath();c.moveTo(ix,iy);c.bezierCurveTo(cx-side*w*.28,cy-h*.66,cx+side*w*.22,cy-h*.7,ox,oy);c.bezierCurveTo(cx+side*w*.26,cy+h*.5,cx-side*w*.28,cy+h*.62,ix,iy);c.closePath()}
function animeEye(c,cx,cy,w,h,side,px,py,o){const k=o.k||1;sharp(c,cx,cy,w,h,side,k);c.fillStyle=o.white||'#f7f5f2';c.fill();c.save();sharp(c,cx,cy,w,h,side,k);c.clip();
 const R=h*(o.ir||.46),ix=px+side*w*.02,iy=py+h*.04;const g=c.createRadialGradient(ix,iy-R*.3,R*.1,ix,iy,R);g.addColorStop(0,o.i1);g.addColorStop(1,o.i2);c.fillStyle=g;c.beginPath();c.arc(ix,iy,R,0,TAU);c.fill();
 if(o.pupil)dot(c,ix,iy,R*o.pupil,'#0a0a10');dot(c,ix-side*R*.35,iy-R*.42,R*.22,'#fff');dot(c,ix+side*R*.3,iy+R*.35,R*.09,'rgba(255,255,255,.8)');
 c.fillStyle=o.lid||'#111';c.globalAlpha=.9;c.fillRect(cx-w,cy-h,w*2,h*.08);c.globalAlpha=1;c.restore();
 sharp(c,cx,cy,w,h,side,k);c.lineWidth=Math.max(2,h*(o.lw||.09));c.strokeStyle=o.line||'#151218';c.lineJoin='round';c.stroke();
 if(o.flare){c.beginPath();c.moveTo(cx+side*w*.38,cy-h*.12*k);c.lineTo(cx+side*w*.64,cy-h*.38*k);c.lineTo(cx+side*w*.46,cy-h*.02);c.closePath();c.fillStyle=o.line||'#151218';c.fill()}}
const PW={pw1:{brow:'#ffd23f',iris:'#3cc8ad'},pw2:{brow:'#ffd23f',iris:'#3cc8ad',bolt:1},pw3:{iris:'#58d2bf',ridge:1},pw4:{brow:'#2b2b33',iris:'#ffd400',rim:'#d4161b'},pw5:{brow:'#e2464c',iris:'#cf2e4a'},pw6:{brow:'#2f6dff',iris:'#3d92ff'}};
function pwShape(c,cx,cy,w,h,side,k){const ix=cx-side*w/2,ox=cx+side*w/2;c.beginPath();c.moveTo(ix,cy-h*.02*k);c.lineTo(ox,cy-h*.52*k);c.quadraticCurveTo(ox-side*w*.02,cy-h*.05,ox-side*w*.16,cy+h*.18);c.quadraticCurveTo(cx,cy+h*.6,ix+side*w*.06,cy+h*.42);c.closePath()}
function drawPower(c,style,cx,cy,w,h,side,gx,gy,col,T){
 const L=LAYOUT[style]||{w:1,h:1},H0=w*(118*L.h)/(96*L.w);  /* full (unblinked) height: brows never move with a blink */
 if(style==='pw0'){c.save();c.fillStyle='#f7f5f2';c.beginPath();c.ellipse(cx,cy,w/2,h/2,0,0,TAU);c.fill();c.clip();dot(c,cx+gx*w*.3,cy+gy*h*.3,Math.min(w,H0)*.11,'#0b0b0b');c.restore();
  c.fillStyle=col;c.beginPath();const by=cy-H0*.66;c.moveTo(cx-side*w*.42,by+H0*.06);c.quadraticCurveTo(cx,by-H0*.2,cx+side*w*.55,by+H0*.02);c.lineTo(cx+side*w*.5,by+H0*.13);c.quadraticCurveTo(cx,by-H0*.06,cx-side*w*.4,by+H0*.17);c.closePath();c.fill();return}
 const P=PW[style],k=style==='pw3'?.8:1,cy0=cy;cy=cy+Math.max(0,H0-h)*.4;  /* blink closes toward the lower lid */
 if(P.rim){c.save();c.translate(cx,cy);c.scale(1.1,1.35);c.translate(-cx,-cy);pwShape(c,cx,cy,w,h,side,k);c.fillStyle=P.rim;c.fill();c.restore()}
 pwShape(c,cx,cy,w,h,side,k);c.fillStyle='#f7f5f2';c.fill();c.save();pwShape(c,cx,cy,w,h,side,k);c.clip();
 const ir=H0*.44,ix=cx-side*w*.06+gx*w*.3,iy=cy+h*.12+gy*h*.35;const g=c.createRadialGradient(ix,iy-ir*.3,ir*.1,ix,iy,ir);g.addColorStop(0,shade(P.iris,.45));g.addColorStop(1,shade(P.iris,-.25));c.fillStyle=g;c.beginPath();c.arc(ix,iy,ir,0,TAU);c.fill();
 c.lineWidth=ir*.12;c.strokeStyle=shade(P.iris,-.5);c.stroke();if(style!=='pw1'&&style!=='pw2'&&style!=='pw3')dot(c,ix,iy,ir*.3,shade(P.iris,-.6));dot(c,ix-side*ir*.3,iy-ir*.35,ir*.16,'#fff');c.restore();
 if(P.brow){const ix0=cx-side*w*.56,ox0=cx+side*w*.62;c.beginPath();c.moveTo(ix0,cy0-H0*.12);c.lineTo(ox0,cy0-H0*.98);c.lineTo(ox0-side*w*.06,cy0-H0*.52);c.lineTo(ix0+side*w*.06,cy0+H0*.08);c.closePath();c.fillStyle=P.brow;c.fill();
  c.lineWidth=Math.max(1.5,H0*.04);c.strokeStyle=P.rim||shade(P.brow,-.45);c.stroke();c.fillStyle='rgba(255,255,255,.35)';c.beginPath();c.moveTo(ix0+side*w*.1,cy0-H0*.14);c.lineTo(ox0-side*w*.1,cy0-H0*.86);c.lineTo(ox0-side*w*.14,cy0-H0*.78);c.closePath();c.fill()}
 else{c.lineJoin='round';c.strokeStyle='rgba(255,255,255,.75)';c.lineWidth=Math.max(2,H0*.07);c.beginPath();c.moveTo(cx-side*w/2,cy-h*.02*k);c.lineTo(cx+side*w/2,cy-h*.52*k);c.stroke()}
 if(P.ridge){c.strokeStyle='rgba(255,255,255,.55)';c.lineWidth=Math.max(2,H0*.07);c.lineCap='round';c.beginPath();c.moveTo(cx-side*w*.55,cy0-H0*.25);c.quadraticCurveTo(cx+side*w*.05,cy0-H0*1.25,cx+side*w*.62,cy0-H0*.72);c.stroke();c.beginPath();c.moveTo(cx-side*w*.2,cy0-H0*.75);c.quadraticCurveTo(cx+side*w*.15,cy0-H0*1.05,cx+side*w*.45,cy0-H0*1.05);c.stroke()}
 if(P.bolt){const f=Math.floor(T*12);for(let i=0;i<2;i++){const rr=Math.sin(f*7.1+i*3+side)*.5+.5;if(rr<.35)continue;const x0=cx+side*w*(.2+rr*.5),y0=cy0-H0*(1.1+rr*.3);c.strokeStyle='rgba(180,235,255,.95)';c.lineWidth=Math.max(1.5,H0*.05);c.beginPath();c.moveTo(x0,y0);
   for(let j=1;j<5;j++)c.lineTo(x0+side*w*.08*(j%2?1:-1)*(1+rr),y0+H0*.18*j);c.stroke()}}}
function dot(c,x,y,r,col){c.fillStyle=col;c.beginPath();c.arc(x,y,Math.max(.5,r),0,TAU);c.fill()}
/* Soft pupils (Gal 2026-12-21): a dark, soft-edged pupil inside the plain filled eye styles, for depth.
   o.pupil = on, o.dil = -1 (pinpoint: scared, angry) .. 1 (wide: excited, in love). The pupil follows the gaze further
   than the eye moves, stays inside the eye shape, and fades away as the eye closes so a blink never shows a dark stripe. */
const PUPIL_OK={soft:1,round:1,pill:1,square:1,lash:1};
function eyeClip(c,style,cx,cy,w,h,r){c.beginPath();if(style==='round'){c.ellipse(cx,cy,w/2,h/2,0,0,TAU)}else{const k=style==='pill'?w/2:style==='square'?Math.min(8,Math.min(w,h)*.08):r;rr(c,cx-w/2,cy-h/2,w,h,k)}}
function softPupil(c,style,cx,cy,w,h,r,o,col,gx,gy,side){
 const open=Math.max(0,Math.min(1,(h/w-.14)/.26))*(o.lidA??1);if(open<=0)return false;const dil=Math.max(-1,Math.min(1,o.dil??window.BuddyPupilDil??0));
 const R=w*(.285+.1*dil),x=cx+Math.max(-1,Math.min(1,gx))*w*.2,y=cy+h*.04+Math.max(-1,Math.min(1,gy))*h*.18+(o.py||0);
 c.save();eyeClip(c,style,cx,cy,w,h,r);c.clip();pupilAt(c,x,y,R,col,open);if(o.wp)dot(c,x,y,R*.84,'#fff');/* a white pupil: he borrowed the now-dot (eyegames.js) */c.restore();if(o.sparkle&&!o.wp)pupilShine(c,x,y,R,open);return true}
/* Gal 2026-12-21: with pupils the shine sits ON the pupil edge: a big one upper-left and a small one lower-right, each half on the pupil, half outside */
function pupilShine(c,x,y,R,a){c.save();c.shadowBlur=0;c.globalAlpha*=(a??1);const d=R*.72;dot(c,x-d,y-d,R*.36,'rgba(255,255,255,.95)');dot(c,x+d,y+d,R*.17,'rgba(255,255,255,.85)');c.restore()}
/* bare pupil (iris halo + dark soft disc) at x,y with radius R; the caller clips it to its eye or blob */
function pupilAt(c,x,y,R,col,a){c.save();c.shadowBlur=0;c.globalAlpha*=(a??1);
 const gi=c.createRadialGradient(x,y,R*.8,x,y,R*1.55),ic=shade(col,-.35);gi.addColorStop(0,ic.replace('rgb(','rgba(').replace(')',',.45)'));gi.addColorStop(1,ic.replace('rgb(','rgba(').replace(')',',0)'));c.fillStyle=gi;c.fillRect(x-R*2,y-R*2,R*4,R*4);
 const gp=c.createRadialGradient(x,y,0,x,y,R);gp.addColorStop(0,'rgba(6,10,14,.94)');gp.addColorStop(.8,'rgba(6,10,14,.9)');gp.addColorStop(1,'rgba(6,10,14,0)');c.fillStyle=gp;c.beginPath();c.arc(x,y,R,0,TAU);c.fill();
 const gl=c.createRadialGradient(x,y+R*.75,0,x,y+R*.75,R*.95);gl.addColorStop(0,shade(col,-.3).replace('rgb(','rgba(').replace(')',',.5)'));gl.addColorStop(1,shade(col,-.3).replace('rgb(','rgba(').replace(')',',0)'));c.fillStyle=gl;c.beginPath();c.arc(x,y,R*.86,0,TAU);c.fill();
 c.restore()}
function drawEye(c,style,cx,cy,w,h,r,o){
 const col=o.col||'#9ff3e1',c2=o.col2,gx=o.gx||0,gy=o.gy||0,side=o.side||1,m=Math.min(w,h),px=cx+gx*w*.16,py=cy+gy*h*.14,T=(o.t??performance.now()/1000);
 drawShape(c,style,cx,cy,w,h,r,o,col,c2,gx,gy,side,m,px,py,T);
 let hasP=false;{const pu=o.pupil??window.BuddyPupils;if(pu&&PUPIL_OK[style])hasP=!!softPupil(c,style,cx,cy,w,h,r,o,col,gx,gy,side)}
 if(o.sparkle&&!hasP&&!/^(pw|hero|superT|wildG|glare|shoujo|pie)/.test(style)){dot(c,cx-w*.2,cy-h*.22,m*.1,'rgba(255,255,255,.9)');dot(c,cx+w*.14,cy+h*.18,m*.045,'rgba(255,255,255,.8)')}
 if(o.lashes&&style!=='lash'){c.save();c.strokeStyle=c2||col;c.lineWidth=Math.max(2,m*.06);c.lineCap='round';for(let i=0;i<3;i++){const x=cx+side*(w*.08+i*w*.16);c.beginPath();c.moveTo(x,cy-h/2+2);c.lineTo(x+side*m*.12,cy-h/2-m*.2);c.stroke()}c.restore()}}
function drawShape(c,style,cx,cy,w,h,r,o,col,c2,gx,gy,side,m,px,py,T){
 c.save();c.fillStyle=col;c.strokeStyle=col;const P2=c2||'#0b0b0b';
 switch(style){
 case'round':c.beginPath();c.ellipse(cx,cy,w/2,h/2,0,0,TAU);c.fill();break;
 case'dots':c.beginPath();c.ellipse(cx,cy,m*.3,Math.min(h/2,m*.36),0,0,TAU);c.fill();break;
 case'button':c.fillStyle='#14121a';c.beginPath();c.ellipse(cx,cy,w/2,h/2,0,0,TAU);c.fill();c.lineWidth=Math.max(2,m*.07);c.strokeStyle=col;c.stroke();dot(c,cx-w*.18,cy-h*.2,m*.13,'#fff');dot(c,cx+w*.16,cy+h*.18,m*.06,'rgba(255,255,255,.7)');break;
 case'iris':c.fillStyle='#f4f4f4';rr(c,cx-w/2,cy-h/2,w,h,r);c.fill();dot(c,px,py,m*.3,col);dot(c,px,py,m*.13,P2);dot(c,px-m*.1,py-m*.12,m*.07,'#fff');break;
 case'human':{almond(c,cx,cy,w,h);c.fillStyle='#f6f2ee';c.fill();c.save();almond(c,cx,cy,w,h);c.clip();dot(c,px,py,h*.42,col);dot(c,px,py,h*.42*.55,shade(col,-.55));dot(c,px,py,h*.18,P2);dot(c,px-h*.12,py-h*.14,h*.07,'#fff');c.restore();
  almond(c,cx,cy,w,h);c.lineWidth=Math.max(2,h*.07);c.strokeStyle='#2a2028';c.stroke();break}
 case'anime':{c.fillStyle='#17142a';c.beginPath();c.ellipse(cx,cy,w/2,h/2,0,0,TAU);c.fill();const g=c.createLinearGradient(0,cy-h/2,0,cy+h/2);g.addColorStop(0,shade(col,-.35));g.addColorStop(1,shade(col,.35));c.fillStyle=g;c.beginPath();c.ellipse(px,py+h*.05,w*.38,h*.4,0,0,TAU);c.fill();
  dot(c,px,py+h*.06,w*.17,'#0d0b18');c.fillStyle='#fff';c.beginPath();c.ellipse(px-w*.14,py-h*.17,w*.13,h*.11,-.4,0,TAU);c.fill();dot(c,px+w*.16,py+h*.2,w*.06,'#fff');break}
 case'slit':{c.save();c.translate(cx,cy);c.rotate(side*-.14);almond(c,0,0,w,h*1.05);c.fill();const g=c.createRadialGradient(0,0,2,0,0,w/2);g.addColorStop(0,'rgba(255,255,255,.25)');g.addColorStop(1,'rgba(0,0,0,.25)');c.fillStyle=g;c.fill();
  c.fillStyle=c2||'#050505';c.beginPath();c.ellipse(gx*w*.14,gy*h*.06,w*(.06+Math.abs(o.dil||0)*.08),h*.4,0,0,TAU);c.fill();dot(c,-w*.16,-h*.18,m*.07,'#fff');c.restore();break}
 case'goat':c.beginPath();c.ellipse(cx,cy,w/2,h/2,0,0,TAU);c.fill();c.fillStyle='#070707';rr(c,px-w*.3,py-h*.08,w*.6,h*.16,h*.08);c.fill();dot(c,cx-w*.2,cy-h*.25,m*.07,'#fff');break;
 case'owl':c.lineWidth=m*.09;c.strokeStyle=shade(col,-.45);c.beginPath();c.arc(cx,cy,m*.48,0,TAU);c.stroke();dot(c,cx,cy,m*.42,col);dot(c,px,py,m*.24,P2);dot(c,px-m*.09,py-m*.1,m*.07,'#fff');break;
 case'frog':dot(c,cx,cy,m*.48,col);c.fillStyle='#070707';c.beginPath();c.ellipse(px,py,m*.3,m*.13,0,0,TAU);c.fill();dot(c,cx-m*.2,cy-m*.22,m*.07,'#fff');break;
 case'fly':{c.beginPath();c.ellipse(cx,cy,w/2,h/2,side*.25,0,TAU);c.fill();c.save();c.clip();const s=Math.max(6,m*.13);c.fillStyle=shade(col,-.4);
  for(let j=-6;j<=6;j++)for(let i=-6;i<=6;i++){const x=cx+i*s+(j%2?s/2:0),y=cy+j*s*.87;dot(c,x,y,s*.3,shade(col,-.4))}
  const g=c.createRadialGradient(cx-w*.2,cy-h*.25,2,cx,cy,w*.6);g.addColorStop(0,'rgba(255,255,255,.45)');g.addColorStop(.5,'rgba(255,255,255,0)');c.fillStyle=g;c.fillRect(cx-w,cy-h,w*2,h*2);c.restore();break}
 case'spider':{const P=[[.12,.1,.3],[-.28,-.28,.15],[.3,-.33,.13],[-.05,-.42,.1]];for(const[a,b,k]of P){const x=cx+side*a*w,y=cy+b*h;dot(c,x+gx*m*.05,y,m*k,col);dot(c,x+gx*m*.05-m*k*.3,y-m*k*.35,m*k*.28,'#fff')}break}
 case'cyclops':c.fillStyle='#f4f4f4';c.beginPath();c.ellipse(cx,cy,w/2,h/2,0,0,TAU);c.fill();dot(c,px,py,m*.3,col);dot(c,px,py,m*.14,P2);dot(c,px-m*.1,py-m*.12,m*.07,'#fff');break;
 case'scanner':{c.fillStyle='#1a0b0b';rr(c,cx-w/2,cy-h/2,w,h,h/2);c.fill();const t=(o.t??performance.now()/1000),x=cx+(gx?gx*.42:Math.sin(t*2.2)*.42)*w,g=c.createRadialGradient(x,cy,1,x,cy,w*.22);
  g.addColorStop(0,'#fff');g.addColorStop(.15,col);g.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=g;rr(c,cx-w/2,cy-h/2,w,h,h/2);c.fill();break}
 case'pixel':{const n=5,k=6,cw=w/n,ch=h/k;for(let i=0;i<n;i++)for(let j=0;j<k;j++){if((i==0||i==n-1)&&(j==0||j==k-1))continue;c.fillRect(cx-w/2+i*cw+1.5,cy-h/2+j*ch+1.5,cw-3,ch-3)}break}
 case'heart':heartP(c,cx,cy+h*.08,Math.min(w*1.1,h*1.15));c.fill();dot(c,cx-w*.2,cy-h*.12,m*.07,'rgba(255,255,255,.7)');break;
 case'star':starP(c,cx,cy,m*.56,m*.24);c.fill();break;
 case'lash':{rr(c,cx-w/2,cy-h/2,w,h,r);c.fill();c.lineWidth=Math.max(2,m*.06);c.lineCap='round';const o2=side;for(let i=0;i<3;i++){const x=cx+o2*(w*.1+i*w*.17);c.beginPath();c.moveTo(x,cy-h/2+2);c.lineTo(x+o2*m*.12,cy-h/2-m*.2);c.stroke()}break}
 case'pill':rr(c,cx-w/2,cy-h/2,w,h,w/2);c.fill();break;
 case'square':rr(c,cx-w/2,cy-h/2,w,h,Math.min(8,m*.08));c.fill();break;
 case'ring':c.lineWidth=m*.2;c.beginPath();c.ellipse(cx,cy,w/2-m*.1,h/2-m*.1,0,0,TAU);c.stroke();if(c2)dot(c,px,py,m*.14,c2);break;
 case'crescent':c.lineWidth=m*.26;c.lineCap='round';c.beginPath();c.ellipse(cx,cy+h*.3,w*.36,h*.55,0,1.15*Math.PI,1.85*Math.PI);c.stroke();break;
 case'diamond':c.beginPath();c.moveTo(cx,cy-h/2);c.lineTo(cx+w/2,cy);c.lineTo(cx,cy+h/2);c.lineTo(cx-w/2,cy);c.closePath();c.fill();c.fillStyle='rgba(255,255,255,.35)';c.beginPath();c.moveTo(cx,cy-h/2);c.lineTo(cx-w/4,cy-h/4);c.lineTo(cx,cy);c.closePath();c.fill();break;
 case'snake':{c.save();c.translate(cx,cy);c.beginPath();c.ellipse(0,0,w/2,h/2,0,0,TAU);c.fill();c.clip();c.strokeStyle=shade(col,-.3);c.lineWidth=2;for(let i=-4;i<=4;i++){c.beginPath();c.arc(i*w*.16,h*.6,w*.2,Math.PI*1.2,Math.PI*1.8);c.stroke()}
  c.fillStyle=c2||'#050505';c.beginPath();c.ellipse(gx*w*.12,0,w*.035,h*.44,0,0,TAU);c.fill();c.restore();break}
 case'shark':c.fillStyle='#0a0a0e';c.beginPath();c.ellipse(cx,cy,w/2,h/2,0,0,TAU);c.fill();c.lineWidth=Math.max(2,m*.05);c.strokeStyle=col;c.stroke();dot(c,cx-w*.16,cy-h*.18,m*.09,col);break;
 case'bunny':dot(c,cx,cy,m*.46,c2||'#3a1f2b');dot(c,px,py,m*.34,col);dot(c,px-m*.12,py-m*.14,m*.12,'#fff');dot(c,px+m*.1,py+m*.1,m*.05,'#fff');break;
 case'alien':c.save();c.translate(cx,cy);c.rotate(side*.45);c.fillStyle='#07070c';c.beginPath();c.ellipse(0,0,w/2,h*.36,0,0,TAU);c.fill();c.strokeStyle=col;c.lineWidth=Math.max(2,m*.05);c.stroke();c.fillStyle=col;c.globalAlpha*=.5;c.beginPath();c.ellipse(-w*.15,-h*.1,w*.12,h*.06,0,0,TAU);c.fill();c.restore();break;
 case'three':c.fillStyle='#f4f4f4';c.beginPath();c.ellipse(cx,cy,w/2,h/2,0,0,TAU);c.fill();dot(c,px,py,m*.28,col);dot(c,px,py,m*.12,P2);dot(c,px-m*.09,py-m*.1,m*.06,'#fff');break;
 case'spiral':{dot(c,cx,cy,m*.48,'#f4f4f4');c.save();c.translate(cx,cy);c.rotate(T*side*3);c.strokeStyle=col;c.lineWidth=m*.08;c.beginPath();for(let a=0;a<14;a+=.2){const q=a/14*m*.44;c.lineTo(Math.cos(a)*q,Math.sin(a)*q)}c.stroke();c.restore();break}
 case'visor':{c.fillStyle='#08121a';rr(c,cx-w/2,cy-h/2,w,h,h*.45);c.fill();c.lineWidth=3;c.strokeStyle=shade(col,-.4);c.stroke();for(const sd of[-1,1]){rr(c,cx+sd*w*.24-w*.09+gx*w*.06,cy-h*.28+gy*h*.1,w*.18,h*.56,h*.2);c.fillStyle=col;c.fill()}break}
 case'led':{const n=6;dot(c,cx,cy,m*.48,'#0b0d10');for(let i=0;i<n;i++){const a=i/n*TAU+T*side;dot(c,cx+Math.cos(a)*m*.3,cy+Math.sin(a)*m*.3,m*.08,col)}dot(c,px,py,m*.12,col);break}
 case'crt':{c.fillStyle='#0b120e';rr(c,cx-w/2,cy-h/2,w,h,m*.18);c.fill();c.save();rr(c,cx-w/2,cy-h/2,w,h,m*.18);c.clip();dot(c,px,py,m*.28,col);c.fillStyle='rgba(0,0,0,.45)';for(let y=cy-h/2+((T*40)%6);y<cy+h/2;y+=6)c.fillRect(cx-w/2,y,w,2.5);c.restore();c.lineWidth=3;c.strokeStyle=shade(col,-.5);rr(c,cx-w/2,cy-h/2,w,h,m*.18);c.stroke();break}
 case'pw0':case'pw1':case'pw2':case'pw3':case'pw4':case'pw5':case'pw6':drawPower(c,style,cx,cy,w,h,side,gx,gy,col,T);break;
 case'hero':animeEye(c,cx,cy,w,h,side,px,py,{i1:'#4a4058',i2:'#14111c',pupil:.5,flare:1});break;
 case'superT':animeEye(c,cx,cy,w,h,side,px,py,{i1:'#b8fff0',i2:'#14b894',pupil:.38,k:1.5,flare:1,ir:.42});break;
 case'wildG':{c.save();c.translate(cx,cy);c.scale(1.12,1.25);c.translate(-cx,-cy);sharp(c,cx,cy,w,h,side,1.3);c.fillStyle='rgba(200,20,30,.85)';c.fill();c.restore();animeEye(c,cx,cy,w,h,side,px,py,{i1:'#fff3a8',i2:'#e9a400',pupil:.42,k:1.3,line:'#c8161e',lw:.11,flare:1,white:'#fff8ea'});break}
 case'glare':animeEye(c,cx,cy,w,h,side,px,py,{i1:col,i2:shade(col,-.55),pupil:.55,k:1.7,ir:.62,flare:1});break;
 case'shoujo':{c.fillStyle='#120f22';c.beginPath();c.ellipse(cx,cy,w/2,h/2,0,0,TAU);c.fill();c.save();c.beginPath();c.ellipse(cx,cy,w/2,h/2,0,0,TAU);c.clip();
  const g=c.createLinearGradient(0,cy-h/2,0,cy+h/2);g.addColorStop(0,'#1d1530');g.addColorStop(.55,shade(col,-.2));g.addColorStop(1,shade(col,.55));c.fillStyle=g;c.beginPath();c.ellipse(px,py+h*.06,w*.44,h*.43,0,0,TAU);c.fill();
  dot(c,px,py+h*.05,w*.15,'#0b0816');c.fillStyle='#fff';c.beginPath();c.ellipse(px-w*.16,py-h*.18,w*.15,h*.12,-.5,0,TAU);c.fill();dot(c,px+w*.17,py+h*.22,w*.07,'#fff');
  c.save();c.translate(px+w*.12,py-h*.27);c.rotate(T*.8);starP(c,0,0,w*.08,w*.03);c.fillStyle='#fff';c.fill();c.restore();c.restore();break}
 case'pie':{c.fillStyle='#f7f5f2';c.beginPath();c.ellipse(cx,cy,w/2,h/2,0,0,TAU);c.fill();c.lineWidth=Math.max(2,m*.06);c.strokeStyle=col;c.stroke();
  const rx=w*.24,ry=h*.3,x=cx+gx*w*.18,y=cy+h*.08+gy*h*.12;c.fillStyle='#0b0b0b';c.beginPath();c.ellipse(x,y,rx,ry,0,0,TAU);c.fill();c.fillStyle='#f7f5f2';c.beginPath();c.moveTo(x-side*rx*.15,y-ry*.2);c.arc(x-side*rx*.15,y-ry*.2,ry*.62,-Math.PI/2-.5,-Math.PI/2+.05);c.closePath();c.fill();break}
 default:rr(c,cx-w/2,cy-h/2,w,h,r);c.fill()}
 c.restore()}

/* ---------- cute chibi bodies ---------- */
const PAL={cat:{b:'#f7ecdf',s:'#e6d3bd',l:'#a88c72',i:'#f5a9b8',bel:'#fffaf3'},dog:{b:'#e9bb84',s:'#d39c60',l:'#8a5a35',i:'#8a5a35',bel:'#fbe6c9'},
 monkey:{b:'#a06d4a',s:'#87593a',l:'#5e3b26',i:'#f2d3ad',bel:'#f2d3ad'},robot1:{b:'#dfe6ee',s:'#b8c3d0',l:'#7d8b9c',i:'#16202c',bel:'#eef2f6'},
 robot2:{b:'#f3f3f6',s:'#cfd2da',l:'#8c90a0',i:'#16202c',bel:'#ffffff'},hedgehog:{b:'#f1dcc2',s:'#d9bf9f',l:'#6b4a35',i:'#7d5a43',bel:'#fbeedd'}};
const ANIMALS=[['cat','חתול'],['dog','כלב'],['monkey','קוף'],['robot1','רובוט'],['robot2','רובוט עגול']];
function drawBody(c,an,x,y,s,o={}){
 if(an==='robot')an='robot1';const P=PAL[an]||PAL.cat,t=o.t??performance.now()/1000,ph=o.ph||0,pose=o.pose||'stand',acc=o.accent||'#9ff3e1';
 const look=(o.look||0),blink=((t*.9+ph)%3.7)<.12,walk=o.walk?Math.sin(t*12+ph):0,br=Math.sin(t*2.2+ph);
 const robot=an.startsWith('robot');
 c.save();c.translate(x,y);c.scale(s*(o.flip?-1:1),s);c.globalAlpha*=o.alpha??1;c.lineJoin='round';c.lineCap='round';
 const fs=(path,fill,lw=3.5)=>{c.beginPath();path();c.fillStyle=fill;c.fill();c.lineWidth=lw;c.strokeStyle=P.l;c.stroke()};
 const ell=(X,Y,a,b,rot=0)=>()=>c.ellipse(X,Y,a,b,rot,0,TAU);
 const shine=(X,Y,a,b)=>{c.fillStyle='rgba(255,255,255,.35)';c.beginPath();c.ellipse(X,Y,a,b,-.4,0,TAU);c.fill()};
 // face, relative to head centre (hx,hy) with radius k
 const face=(hx,hy,k,closed)=>{const fx=hx+look*k*.16;
  if(robot){fs(()=>rr(c,fx-k*.74,hy-k*.42,k*1.48,k*.84,k*.36),P.i,3);c.fillStyle=acc;
   for(const sd of[-1,1]){if(closed||blink){c.fillRect(fx+sd*k*.3-k*.13,hy-1.5,k*.26,3.5)}else if(o.happy){c.lineWidth=4;c.strokeStyle=acc;c.beginPath();c.arc(fx+sd*k*.3,hy+k*.08,k*.13,1.1*Math.PI,1.9*Math.PI);c.stroke()}else{rr(c,fx+sd*k*.3-k*.1,hy-k*.18,k*.2,k*.34,k*.08);c.fill()}}
   c.fillStyle='rgba(255,150,170,.5)';for(const sd of[-1,1]){c.beginPath();c.ellipse(fx+sd*k*.56,hy+k*.28,k*.1,k*.05,0,0,TAU);c.fill()}return}
  if(an==='monkey'){c.fillStyle=P.i;c.beginPath();c.ellipse(fx-k*.25,hy-k*.06,k*.36,k*.4,0,0,TAU);c.ellipse(fx+k*.25,hy-k*.06,k*.36,k*.4,0,0,TAU);c.fill();c.beginPath();c.ellipse(fx,hy+k*.3,k*.46,k*.3,0,0,TAU);c.fill()}
  if(an==='dog'){c.fillStyle=P.bel;c.beginPath();c.ellipse(fx,hy+k*.3,k*.36,k*.25,0,0,TAU);c.fill()}
  c.lineWidth=3.2;c.strokeStyle='#2b1d18';c.fillStyle='#1d1416';
  for(const sd of[-1,1]){const ex=fx+sd*k*.36,ey=hy-k*.02;
   if(closed||blink){c.beginPath();c.arc(ex,ey-k*.02,k*.12,.15*Math.PI,.85*Math.PI);c.stroke()}
   else if(o.happy){c.beginPath();c.arc(ex,ey+k*.1,k*.13,1.15*Math.PI,1.85*Math.PI);c.stroke()}
   else if(o.eyeStyle&&o.eyeStyle!=='dots'){if(sd>0&&layout(o.eyeStyle).single)continue;const L=layout(o.eyeStyle),sx=L.single?fx:ex;drawEye(c,o.eyeStyle,sx,ey,k*.3*L.w*(L.single?1.2:1),k*.36*L.h,k*.1,{col:o.eyeCol||acc,col2:o.col2,side:sd,gx:look*.5,t,sparkle:o.sparkle})}
   else{c.fillStyle='#1d1416';c.beginPath();c.ellipse(ex,ey,k*.12,k*.16,0,0,TAU);c.fill();dot(c,ex-k*.04,ey-k*.07,k*.05,'#fff');dot(c,ex+k*.04,ey+k*.06,k*.022,'rgba(255,255,255,.8)')}}
  c.fillStyle='rgba(255,130,150,.45)';for(const sd of[-1,1]){c.beginPath();c.ellipse(fx+sd*k*.62,hy+k*.24,k*.15,k*.09,0,0,TAU);c.fill()}
  c.lineWidth=2.6;c.strokeStyle='#4a302a';
  if(an==='cat'||an==='hedgehog'){if(an==='cat'){c.fillStyle='#f08aa0';c.beginPath();c.moveTo(fx-k*.07,hy+k*.16);c.lineTo(fx+k*.07,hy+k*.16);c.lineTo(fx,hy+k*.24);c.fill()}else dot(c,fx,hy+k*.2,k*.08,'#1d1416');
   c.beginPath();c.arc(fx-k*.07,hy+k*.27,k*.07,.1*Math.PI,.9*Math.PI);c.arc(fx+k*.07,hy+k*.27,k*.07,.1*Math.PI,.9*Math.PI);c.stroke();
   if(an==='cat'){c.lineWidth=1.6;c.strokeStyle='rgba(120,90,70,.55)';for(const sd of[-1,1])for(const d of[-.05,.06]){c.beginPath();c.moveTo(fx+sd*k*.5,hy+k*(.2+d));c.lineTo(fx+sd*k*.86,hy+k*(.14+d*2));c.stroke()}}}
  else if(an==='dog'){c.fillStyle='#1d1416';c.beginPath();c.ellipse(fx,hy+k*.18,k*.12,k*.085,0,0,TAU);c.fill();dot(c,fx-k*.04,hy+k*.15,k*.03,'rgba(255,255,255,.6)');
   c.beginPath();c.moveTo(fx,hy+k*.26);c.lineTo(fx,hy+k*.33);c.stroke();if(o.happy){c.fillStyle='#f27d93';c.beginPath();c.ellipse(fx,hy+k*.42,k*.07,k*.1,0,0,TAU);c.fill()}
   c.beginPath();c.arc(fx-k*.08,hy+k*.32,k*.08,.1*Math.PI,.9*Math.PI);c.arc(fx+k*.08,hy+k*.32,k*.08,.1*Math.PI,.9*Math.PI);c.stroke()}
  else{dot(c,fx-k*.06,hy+k*.22,k*.035,'#4a302a');dot(c,fx+k*.06,hy+k*.22,k*.035,'#4a302a');c.beginPath();c.arc(fx,hy+k*.3,k*.16,.15*Math.PI,.85*Math.PI);c.stroke()}};
 const ears=(hx,hy,k,back)=>{
  if(an==='cat'){if(back)return;for(const sd of[-1,1]){fs(()=>{c.moveTo(hx+sd*k*.88,hy-k*.28);c.quadraticCurveTo(hx+sd*k*.98,hy-k*1.05,hx+sd*k*.72,hy-k*1.12);c.quadraticCurveTo(hx+sd*k*.5,hy-k*.95,hx+sd*k*.22,hy-k*.8)},P.b);
   c.fillStyle=P.i;c.beginPath();c.moveTo(hx+sd*k*.78,hy-k*.45);c.quadraticCurveTo(hx+sd*k*.84,hy-k*.9,hx+sd*k*.7,hy-k*.95);c.quadraticCurveTo(hx+sd*k*.52,hy-k*.82,hx+sd*k*.38,hy-k*.72);c.fill()}}
  else if(an==='dog'){if(!back)for(const sd of[-1,1])fs(ell(hx+sd*k*.9,hy+k*.05+Math.abs(walk)*3,k*.28,k*.55,sd*.35),P.i)}
  else if(an==='monkey'){if(back)for(const sd of[-1,1]){fs(ell(hx+sd*k*1.0,hy,k*.3,k*.3),P.b);dot(c,hx+sd*k*1.0,hy,k*.17,P.i)}}
  else if(an==='hedgehog'){if(back){c.fillStyle='#7a5a44';c.strokeStyle=P.l;c.lineWidth=3;c.beginPath();for(let i=0;i<=14;i++){const a=Math.PI*(1.02+i/14*.96),r1=k*1.02,r2=k*1.42;c.lineTo(hx+Math.cos(a)*r1,hy+Math.sin(a)*r1*.95);const a2=a+Math.PI/28;if(i<14)c.lineTo(hx+Math.cos(a2)*r2,hy+Math.sin(a2)*r2*.95)}c.closePath();c.fill();c.stroke()}
   else for(const sd of[-1,1]){fs(ell(hx+sd*k*.62,hy-k*.7,k*.16,k*.14),P.b);}}
  else if(an==='robot1'){if(!back){c.lineWidth=4;c.strokeStyle=P.l;c.beginPath();c.moveTo(hx,hy-k*.85);c.lineTo(hx,hy-k*1.2);c.stroke();dot(c,hx,hy-k*1.26,k*.1,acc);for(const sd of[-1,1])fs(()=>rr(c,hx+sd*k*1.02-k*.1,hy-k*.22,k*.2,k*.44,k*.08),P.s,3)}}
  else if(an==='robot2'){if(!back)for(const sd of[-1,1]){c.lineWidth=4;c.strokeStyle=P.l;c.beginPath();c.moveTo(hx+sd*k*.4,hy-k*.85);c.lineTo(hx+sd*k*.55,hy-k*1.15);c.stroke();dot(c,hx+sd*k*.55,hy-k*1.18,k*.08,acc)}}};
 const head=(hx,hy,k,closed)=>{ears(hx,hy,k,1);
  if(an==='robot1')fs(()=>rr(c,hx-k*.98,hy-k*.85,k*1.96,k*1.62,k*.42),P.b);else fs(ell(hx,hy,k*(an==='robot2'?.95:1.02),k*.86),P.b);
  shine(hx-k*.45,hy-k*.5,k*.26,k*.12);if(an==='cat'){c.strokeStyle='rgba(200,160,120,.6)';c.lineWidth=3;for(const d of[-.12,0,.12]){c.beginPath();c.moveTo(hx+d*k,hy-k*.84);c.lineTo(hx+d*k*.8,hy-k*.62);c.stroke()}}
  ears(hx,hy,k,0);face(hx,hy,k,closed)};
 const tail=(sit)=>{if(robot)return;c.lineWidth=13;const sw=Math.sin(t*(an==='dog'?14:2.6)+ph);
  const path=()=>{c.beginPath();if(an==='cat'){c.moveTo(24,-30);c.bezierCurveTo(62,-26,58,-70,66+sw*10,-92)}else if(an==='dog'){c.moveTo(26,-34);c.quadraticCurveTo(44,-44,48+sw*9,-66)}else if(an==='monkey'){c.moveTo(24,-26);c.bezierCurveTo(80,-20,82,-86,58+sw*5,-86);c.quadraticCurveTo(44,-86,48,-72)}else{c.moveTo(22,-22);c.lineTo(32,-30)}};
  if(sit){c.save();c.translate(0,26);}path();c.strokeStyle=P.l;c.lineWidth=15;c.stroke();path();c.strokeStyle=an==='monkey'?P.b:P.b;c.lineWidth=10;c.stroke();if(sit)c.restore()};
 if(pose==='sleep'){
  if(!robot){c.save();c.lineWidth=15;c.strokeStyle=P.l;c.beginPath();c.ellipse(14,-12,66,18,0,.02*Math.PI,.92*Math.PI);c.stroke();c.lineWidth=10;c.strokeStyle=P.b;c.stroke();c.restore()}
  fs(ell(12,-28+br*.8,60,28+br*.6),P.b);shine(-4,-46,20,7);
  if(an==='hedgehog'){c.fillStyle='#7a5a44';c.beginPath();for(let i=0;i<=12;i++){const a=Math.PI*(1.05+i/12*.9);c.lineTo(12+Math.cos(a)*62,-24+Math.sin(a)*30);const a2=a+Math.PI/24;if(i<12)c.lineTo(12+Math.cos(a2)*80,-24+Math.sin(a2)*44)}c.fill()}
  c.save();c.translate(-38,-34+br*.5);c.rotate(-.12);head(0,0,36,1);c.restore();
  c.restore();return}
 const sit=pose==='sit';
 tail(sit);
 // legs and feet
 if(robot){for(const sd of[-1,1])fs(()=>rr(c,sd*16-9,-30+(sd>0?walk:-walk)*5,18,30,6),P.s,3)}
 else if(sit){for(const sd of[-1,1])fs(ell(sd*17,-7,14,9),P.bel===P.b?P.s:P.b)}
 else for(const sd of[-1,1]){const lift=Math.max(0,sd*walk)*7;fs(()=>rr(c,sd*16-10,-28-lift,20,28,10),P.b)}
 // body
 if(robot)fs(()=>rr(c,-32,sit?-70:-74,64,sit?56:50,16),P.b);else fs(ell(0,sit?-38:-44,sit?34:32,sit?32:28),P.b);
 c.fillStyle=P.bel;c.beginPath();c.ellipse(0,sit?-34:-40,robot?18:19,robot?16:17,0,0,TAU);c.fill();
 if(robot){dot(c,0,(sit?-46:-50),5,acc)}
 // arms
 for(const sd of[-1,1]){const sw=o.walk?-sd*walk*.5:0;c.save();c.translate(sd*28,sit?-50:-56);c.rotate(sd*.5+sw);fs(robot?()=>rr(c,-6,0,12,24,6):ell(0,10,8,12),P.b,3);c.restore()}
 // collar in the owner's eye colour
 if(!robot){c.lineWidth=7;c.strokeStyle=acc;c.beginPath();c.arc(0,sit?-108:-112,52,.36*Math.PI,.64*Math.PI);c.stroke();if(an==='cat'||an==='dog')dot(c,0,(sit?-58:-62),5.5,'#ffd34d')}
 head(look*4,sit?-100:-104+br*.6,50,0);
 c.restore()}
/* pupil on any eye drawn outside drawEye (full-body blob): on when o.pupil, or window.BuddyPupils when o.pupil is not given */
function pupil(c,style,cx,cy,w,h,r,o,col){const pu=o.pupil??window.BuddyPupils;if(pu)softPupil(c,style,cx,cy,w,h,r,Object.assign({sparkle:window.BuddySparkle},o),col,o.gx||0,o.gy||0,o.side||1)}
/* ---------- gaze and lids (how he looks at things; needs motion.js, only the live buddy uses it) ----------
   x,y = where he looks (-1..1), jx,jy = jelly wobble of the eye after a fast glance, lid = per-eye lid springs (0 left, 1 right). */
function createGaze(){return{x:0,y:0,vx:0,vy:0,jx:0,jy:0,jvx:0,jvy:0,lid:[0,1].map(()=>({base:0,vb:0,top:0,vt:0,bot:.06,vo:0,tilt:0,vl:0}))}}
function stepGaze(G,tx,ty,dt){const S=window.BuddyMotion.springStep,cl=v=>Math.max(-1,Math.min(1,v));
 S(G,'x','vx',tx,75,16.5,dt);S(G,'y','vy',ty,75,16.5,dt);S(G,'jx','jvx',cl(G.vx*.08),160,17,dt);S(G,'jy','jvy',cl(G.vy*.08),160,17,dt);return G}
/* Gal 2026-12-23: his face sits on a ball. Looking to the side turns the ball: both eyes slide along it, the one near the rim gets
   narrow and leans along the curve, the other comes to the middle and stays wide. dx,dy = the eye's place when he looks ahead,
   R = radius of the ball in the same units, flat 0..1 = back to a plain slide (for the merged drop).
   Returns the new place (x,y) and the squeeze m = [a,b,c,d] for ctx.transform around it; looking ahead changes nothing. */
const BALL=185;
function ball(dx,dy,gx,gy,R=BALL,flat=0){const as=v=>Math.asin(Math.max(-.97,Math.min(.97,v))),mix=(a,b)=>a+(b-a)*flat,
 lon=as(dx/R),lat=as(dy/R),yaw=mix(1.1*Math.tanh(.95*gx),as(gx*44/BALL)),pit=mix(.44*Math.tanh(.9*gy),as(gy*40/BALL)),
 cp=Math.cos(pit),sp=Math.sin(pit),cl=Math.cos(lon),sl=Math.sin(lon),
 turn=(x,y,z)=>{const Y=y*cp+z*sp,Z=z*cp-y*sp,t=Math.max(-1.36,Math.min(1.36,Math.atan2(x,Z)+yaw)),r=Math.hypot(x,Z);return[r*Math.sin(t),Y]},
 at=(o,a)=>turn(Math.sin(o)*Math.cos(a),Math.sin(a),Math.cos(o)*Math.cos(a)),e=.01,p=at(lon,lat),u0=at(lon-e,lat),u1=at(lon+e,lat),v0=at(lon,lat-e),v1=at(lon,lat+e),
 ku=2*e*cl*Math.cos(lat),kv=2*e*Math.cos(lat);
 return{x:p[0]*R,y:p[1]*R,m:[Math.max(.2,(u1[0]-u0[0])/ku),(u1[1]-u0[1])/ku,(v1[0]-v0[0])/kv,(v1[1]-v0[1])/kv]}}
/* draw fn as if the eye were at (cx,cy) looking ahead, squeezed onto the ball */
function onBall(c,b,cx,cy,fn){c.save();c.translate(cx,cy);c.transform(b.m[0],b.m[1],b.m[2],b.m[3],0,0);c.translate(-cx,-cy);fn();c.restore()}
/* follow-through between the eyes: the one on the far side of a move sets off a moment later (px, side = -1 left / 1 right) */
const trailEye=(G,side)=>side*G.vx<0?-Math.max(-9,Math.min(9,G.vx*1.4)):0;
/* Each eye has its own lids. E = the face pose {top,bot,tilt,asym}. The lid nearer to where he looks leads and the other follows a moment
   later, both rise and fall a little with the gaze, and each droops by its own slow noise, so the two eyes are never exact mirror images. */
function stepLids(G,E,t,dt){const M=window.BuddyMotion,S=M.springStep;
 for(let i=0;i<2;i++){const side=i?1:-1,L=G.lid[i],lead=Math.max(-1,Math.min(1,side*G.x)),k=900+420*lead,d=1.7*Math.sqrt(k),live=1-Math.max(0,Math.min(1,(E.top-.5)/.3));
  S(L,'base','vb',E.top,k,d,dt);
  const follow=(.1*Math.max(0,G.y)-(E.top>.02?.07*Math.max(0,-G.y):0))*live,droop=.035*Math.max(0,M.fbm(t*.23,60+i*9))*live;
  S(L,'top','vt',E.top+side*(E.asym||0)*.5+follow+droop,k,d,dt);S(L,'bot','vo',E.bot,k*.8,d*.9,dt);S(L,'tilt','vl',E.tilt+.05*M.fbm(t*.19,61+i*9)*live,k,d,dt)}
 return G}
/* blink of one eye, 0 open .. 1 shut: snaps shut, opens slower; the second eye is a hair behind. e = ms since the blink began, null = done */
const BLINK={d:290,lag:8};
function blinkAt(e,i){const p=(e-(i?BLINK.lag:0))/BLINK.d;if(p<0)return 0;if(p>=1)return e>BLINK.d+BLINK.lag?null:0;return p<.36?Math.sin(p/.36*Math.PI/2):.5+.5*Math.cos((p-.36)/.64*Math.PI)}
/* cut the lids out of the eye's own shape (a clip), never paint over the screen. b = {cx,cy,w,h,ww,hh,side,top}, S = canvas size */
function clipLids(c,L,b,S){const{cx,cy,w,h,ww,hh,side,top}=b;
 if(top>.01||Math.abs(L.tilt)>.01){const yt=cy-hh/2+top*hh,k=L.tilt*hh*.45,xi=cx-side*(w/2+4),xo=cx+side*(w/2+4);
  c.beginPath();c.rect(-S,-S,S*3,S*3);c.moveTo(xi,yt+k);c.lineTo(xo,yt-k);c.lineTo(xo,cy-h);c.lineTo(xi,cy-h);c.closePath();c.clip('evenodd')}
 if(L.bot>.01){c.beginPath();c.rect(-S,-S,S*3,S*3);c.ellipse(cx,cy+hh/2+hh*(.55-L.bot),Math.max(ww,w*.6)*.85,hh*.55,0,0,7);c.clip('evenodd')}}
/* Rounded-rectangle eyes don't get cut by the lids, they change shape (Gal 2026-12-22: same eyes, only better). The lids set the height of
   the four corners, every corner stays round, and a raised lower lid bends the bottom into a smile. Same b as clipLids; r = corner radius.
   Returns [middle, height] of the open part, for the pupil. */
const LID_OK={soft:1,square:1,pill:1};
function lidShape(c,L,b,r){const{cx,cy,w,h,ww,hh,side,top}=b,t0=cy-hh/2,b0=cy+hh/2,k=L.tilt*hh*.45,yt=t0+top*hh,bot=Math.max(0,L.bot),soft=v=>v>0?v*v/(v+hh*.05):0;
 let ti=t0+soft(yt+k-t0),to=t0+soft(yt-k-t0),q=Math.max(0,Math.min(1,(bot-.17)/.2)),arch=hh*.17*q*q*(3-2*q),bi=b0-Math.max(0,bot-.105)*hh,bo=bi;const mn=Math.min(hh*.5,ww*.17);
 if(bi-ti<mn){const m=(bi+ti)/2;ti=m-mn/2;bi=m+mn/2}if(bo-to<mn){const m=(bo+to)/2;to=m-mn/2;bo=m+mn/2}arch=Math.min(arch,((bi-ti)+(bo-to))*.25);
 const xi=cx-side*w/2,xo=cx+side*w/2,P=[[xi,ti],[xo,to],[xo,bo],[xi,bi]],C=[cx,(bi+bo)/2-2*arch],K=.5523,
  cor=(p,a,z,rr)=>{const u=(q)=>{const l=Math.hypot(q[0]-p[0],q[1]-p[1])||1;return[(q[0]-p[0])/l,(q[1]-p[1])/l]},A=u(a),Z=u(z);c.lineTo(p[0]+A[0]*rr,p[1]+A[1]*rr);c.bezierCurveTo(p[0]+A[0]*rr*(1-K),p[1]+A[1]*rr*(1-K),p[0]+Z[0]*rr*(1-K),p[1]+Z[1]*rr*(1-K),p[0]+Z[0]*rr,p[1]+Z[1]*rr);return[p[0]+Z[0]*rr,p[1]+Z[1]*rr]},
  up=r+(w*.49-r)*q,R=v=>Math.max(1,Math.min(r,w*.49,v*.49)),ri=R(bi-ti),ro=R(bo-to),T=v=>Math.max(1,Math.min(up,w*.49,v*(.49+.22*q))),rti=T(bi-ti),rto=T(bo-to); // a smiling eye has a rounder top
 c.beginPath();c.moveTo((xi+xo)/2,(ti+to)/2);cor(P[1],P[0],P[2],rto);cor(P[2],P[1],arch>.5?C:P[3],Math.min(ro,(bo-to)*(.49-.2*q)));
 if(arch>.5){const d=Math.hypot(C[0]-xi,C[1]-bi)||1,rb=Math.min(ri,(bi-ti)*(.49-.2*q)),s=[xi+(C[0]-xi)/d*rb,bi+(C[1]-bi)/d*rb];c.quadraticCurveTo(C[0],C[1],s[0],s[1])}
 cor(P[3],arch>.5?C:P[2],P[0],Math.min(ri,(bi-ti)*(.49-.2*q)));cor(P[0],P[3],P[1],rti);c.closePath();return[((ti+to)/2+(bi+bo)/2-arch)/2,(bi+bo)/2-(ti+to)/2-arch]}
/* Gal 2026-12-22: "in some states the eyes go back to the old shape, without shading". One recipe for every eye and every drop:
   eyeShade = soft light upper-left + shade on the side he looks to (the caller has clipped to the shape);
   fullEye = the resting eye exactly as on the main screen (lids, pupil, shading), for transitions, visits and reflections;
   volume = the same light on a liquid drop, as a fill style. */
function eyeShade(c,cx,cy,w,h,gx,gy){const sh=Math.max(-1,Math.min(1,gx||0)),ex=Math.sign(sh)||1,sa=Math.abs(sh);gy=gy||0;
 const g1=c.createLinearGradient(cx-ex*w*.1,cy,cx+ex*w*.62,cy+gy*h*.3);g1.addColorStop(0,'rgba(0,0,0,0)');g1.addColorStop(1,`rgba(0,0,0,${(.12+.4*sa)*Math.min(1,sa*5)})`);c.fillStyle=g1;c.fillRect(cx-w*.7,cy-h*.7,w*1.4,h*1.4);
 const lx=cx-w*.2-sh*w*.16,ly=cy-h*.26-gy*h*.08,g2=c.createRadialGradient(lx,ly,0,lx,ly,Math.min(w,h)*.3);g2.addColorStop(0,'rgba(255,255,255,.4)');g2.addColorStop(1,'rgba(255,255,255,0)');c.fillStyle=g2;c.fillRect(cx-w*.7,cy-h*.7,w*1.4,h*1.4)}
/* how far the pupil follows the open part of the eye: most in the soft resting smile, so the lower lid doesn't cut it */
const pupilLift=b=>.28+.55*Math.max(0,1-Math.abs(b-.26)/.15);
const REST={top:.14,tilt:0,bot:.26};
function fullEye(c,style,cx,cy,w,h,r,o){const L={...REST,...o.lid},F=layout(style).fill||1,side=o.side||1,top=Math.max(0,L.top),col=o.col;c.save();
 if(LID_OK[style]&&!o.lashes){const m=lidShape(c,L,{cx,cy,w,h,ww:w*F,hh:h*F,side,top},Math.min(r,w/2,h/2));c.fillStyle=col;c.fill();c.shadowBlur=0;c.clip();drawEye(c,style,cx,cy,w*1.04,h*1.04,1,{...o,py:(m[0]-cy)*pupilLift(L.bot),lidA:Math.max(0,Math.min(1,(m[1]/w-.17)/.13))})}
 else{clipLids(c,L,{cx,cy,w,h,ww:w*F,hh:h*F,side,top:/^pw/.test(style)?0:top},1000);drawEye(c,style,cx,cy,w,h,Math.min(r,w/2,h/2),o);c.shadowBlur=0;c.globalCompositeOperation='source-over';c.restore();return}
 eyeShade(c,cx,cy,w,h,o.gx,o.gy);c.restore()}
function volume(c,x,y,r,col){const g=c.createRadialGradient(x-r*.34,y-r*.4,0,x-r*.1,y-r*.1,r*1.3);g.addColorStop(0,shade(col,.42));g.addColorStop(.34,col);g.addColorStop(.62,col);g.addColorStop(1,shade(col,-.42));return g}
window.BuddyLook={ball,onBall,pupilLift,eyeShade,fullEye,volume,REST,LID_OK,lidShape,EYE_STYLES,GROUPS,ANIMALS,layout,eyeLayout,drawEye,drawBrow,drawBody,shade,pupil,pupilAt,pupilShine,createGaze,stepGaze,trailEye,stepLids,blinkAt,clipLids};
})();
