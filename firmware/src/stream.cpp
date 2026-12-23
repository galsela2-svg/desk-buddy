#include "stream.h"
#include "config.h"
#include "gfx.h"
#include <WiFi.h>
#include <JPEGDEC.h>

namespace Live {
static const size_t MAXF = 240 * 1024;
static uint8_t *rx = nullptr, *ready = nullptr;  // PSRAM buffers: one being received, one waiting to be shown
static volatile size_t readyLen = 0;             // >0 = 'ready' holds a frame for core 1
static volatile uint32_t lastFrame = 0;
static volatile bool connected = false;
static volatile uint32_t usbAt = 0;  // last frame over the cable
static volatile bool usbStats = false;
static SemaphoreHandle_t txLock;
static WiFiClient cli;
static QueueHandle_t touchQ;

// stats, reset every second
static volatile uint32_t nShown = 0, nLocal = 0, decSum = 0, flSum = 0, bytesSum = 0;
static float fps = 0, locFps = 0, decMs = 0, flMs = 0, kb = 0;
static uint32_t statT = 0;

static void sendText(const String &s) {
  if (!connected) return;
  xSemaphoreTake(txLock, portMAX_DELAY);
  uint8_t h[2] = {0x81, (uint8_t)min((size_t)125, (size_t)s.length())};
  cli.write(h, 2);
  cli.write((const uint8_t *)s.c_str(), h[1]);
  xSemaphoreGive(txLock);
}

static bool readN(uint8_t *p, size_t n, uint32_t to = 3000) {
  uint32_t t = millis();
  while (n) {
    int a = cli.available();
    if (a > 0) {
      int r = cli.read(p, min((size_t)a, n));
      if (r > 0) { p += r; n -= r; t = millis(); continue; }
    }
    if (!cli.connected() || millis() - t > to) return false;
    vTaskDelay(1);
  }
  return true;
}


// tiny SHA-1 + base64, only for the WebSocket handshake (this core has no mbedtls sha1 header)
static uint32_t rol(uint32_t v, int n) { return (v << n) | (v >> (32 - n)); }
static void sha1(const uint8_t *m, size_t len, uint8_t out[20]) {
  uint32_t h[5] = {0x67452301, 0xEFCDAB89, 0x98BADCFE, 0x10325476, 0xC3D2E1F0};
  size_t tot = ((len + 8) / 64 + 1) * 64;
  uint8_t *b = (uint8_t *)calloc(tot, 1);
  memcpy(b, m, len);
  b[len] = 0x80;
  uint64_t bits = (uint64_t)len * 8;
  for (int i = 0; i < 8; i++) b[tot - 1 - i] = bits >> (8 * i);
  for (size_t o = 0; o < tot; o += 64) {
    uint32_t w[80];
    for (int i = 0; i < 16; i++) w[i] = (b[o + 4 * i] << 24) | (b[o + 4 * i + 1] << 16) | (b[o + 4 * i + 2] << 8) | b[o + 4 * i + 3];
    for (int i = 16; i < 80; i++) w[i] = rol(w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16], 1);
    uint32_t a = h[0], bb = h[1], c = h[2], d = h[3], e = h[4];
    for (int i = 0; i < 80; i++) {
      uint32_t f, k;
      if (i < 20) { f = (bb & c) | (~bb & d); k = 0x5A827999; }
      else if (i < 40) { f = bb ^ c ^ d; k = 0x6ED9EBA1; }
      else if (i < 60) { f = (bb & c) | (bb & d) | (c & d); k = 0x8F1BBCDC; }
      else { f = bb ^ c ^ d; k = 0xCA62C1D6; }
      uint32_t t = rol(a, 5) + f + e + k + w[i];
      e = d; d = c; c = rol(bb, 30); bb = a; a = t;
    }
    h[0] += a; h[1] += bb; h[2] += c; h[3] += d; h[4] += e;
  }
  free(b);
  for (int i = 0; i < 20; i++) out[i] = h[i / 4] >> (24 - 8 * (i % 4));
}
static String b64(const uint8_t *p, size_t n) {
  static const char T[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  String o;
  for (size_t i = 0; i < n; i += 3) {
    uint32_t v = p[i] << 16 | (i + 1 < n ? p[i + 1] << 8 : 0) | (i + 2 < n ? p[i + 2] : 0);
    o += T[(v >> 18) & 63]; o += T[(v >> 12) & 63];
    o += i + 1 < n ? T[(v >> 6) & 63] : '=';
    o += i + 2 < n ? T[v & 63] : '=';
  }
  return o;
}

static bool handshake() {
  String key;
  uint32_t t = millis();
  while (millis() - t < 3000) {
    if (!cli.available()) { vTaskDelay(2); continue; }
    String l = cli.readStringUntil('\n');
    l.trim();
    if (l.length() == 0) break;
    if (l.substring(0, 18).equalsIgnoreCase("Sec-WebSocket-Key:")) { key = l.substring(18); key.trim(); }
  }
  if (!key.length()) return false;
  key += "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
  uint8_t sha[20];
  sha1((const uint8_t *)key.c_str(), key.length(), sha);
  cli.print(String("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ") + b64(sha, 20) + "\r\n\r\n");
  return true;
}

// one client at a time; reads whole messages, hands each JPEG to core 1, acks with "k" once it has a free slot
static void session() {
  size_t have = 0;
  int op0 = 0;
  while (cli.connected()) {
    uint8_t h[2];
    if (!cli.available()) {
      TouchEv e;
      while (xQueueReceive(touchQ, &e, 0)) sendText(String("t,") + (int)e + "," + In::tx + "," + In::ty);
      vTaskDelay(1);
      continue;
    }
    if (!readN(h, 2)) break;
    int op = h[0] & 15;
    bool fin = h[0] & 0x80;
    uint64_t len = h[1] & 127;
    if (len == 126) { uint8_t e[2]; if (!readN(e, 2)) break; len = (e[0] << 8) | e[1]; }
    else if (len == 127) { uint8_t e[8]; if (!readN(e, 8)) break; len = 0; for (int i = 0; i < 8; i++) len = (len << 8) | e[i]; }
    uint8_t mk[4] = {0, 0, 0, 0};
    if (h[1] & 0x80) { if (!readN(mk, 4)) break; }
    if (op == 8) break;
    if (op == 9 || op == 10 || op == 1) {  // ping / pong / text: read and drop (answer pings)
      uint8_t tmp[126];
      if (len > 125 || !readN(tmp, len)) break;
      if (op == 9) { xSemaphoreTake(txLock, portMAX_DELAY); uint8_t p[2] = {0x8A, (uint8_t)len}; cli.write(p, 2); for (size_t i = 0; i < len; i++) tmp[i] ^= mk[i & 3]; cli.write(tmp, len); xSemaphoreGive(txLock); }
      continue;
    }
    if (op == 2) { have = 0; op0 = 2; }
    if (op0 != 2 || have + len > MAXF) {  // too big: skip it
      uint8_t tmp[512];
      while (len) { size_t n = min((uint64_t)sizeof tmp, len); if (!readN(tmp, n)) return; len -= n; }
      op0 = 0;
      continue;
    }
    if (!readN(rx + have, len)) break;
    for (size_t i = 0; i < len; i++) rx[have + i] ^= mk[i & 3];
    have += len;
    if (!fin) continue;
    op0 = 0;
    uint32_t w = millis();
    while (readyLen && cli.connected() && millis() - w < 1000) vTaskDelay(1);  // wait until core 1 took the last one
    uint8_t *t = ready; ready = rx; rx = t;
    bytesSum += have;
    readyLen = have;
    lastFrame = millis();
    have = 0;
    sendText("k");
  }
}

static void task(void *) {
  WiFiServer srv(81);
  bool started = false;
  for (;;) {
    if (!WiFi.isConnected()) { vTaskDelay(500); continue; }
    if (!started) { srv.begin(); srv.setNoDelay(true); started = true; }
    WiFiClient c = srv.accept();
    if (!c) { vTaskDelay(20); continue; }
    cli = c;
    cli.setNoDelay(true);
    WiFi.setSleep(false);  // Wi-Fi power save adds 100+ ms gaps; the board is always plugged in
    if (handshake()) {
      connected = true;
      sendText("s," + stats());
      session();
    }
    connected = false;
    cli.stop();
  }
}

void begin() {
  rx = (uint8_t *)heap_caps_malloc(MAXF, MALLOC_CAP_SPIRAM);
  ready = (uint8_t *)heap_caps_malloc(MAXF, MALLOC_CAP_SPIRAM);
  txLock = xSemaphoreCreateMutex();
  touchQ = xQueueCreate(8, sizeof(TouchEv));
  Serial.setRxBufferSize(32768);
  if (rx && ready) xTaskCreatePinnedToCore(task, "stream", 8192, nullptr, 2, nullptr, 0);
}

bool active() { return (connected || millis() - usbAt < 1500) && millis() - lastFrame < 1500; }
uint8_t *usbBuf(size_t &max) { max = MAXF; return rx; }
void usbFrame(size_t len) {
  uint32_t w = millis();
  while (readyLen && millis() - w < 1000) vTaskDelay(1);
  uint8_t *t = ready; ready = rx; rx = t;
  bytesSum += len;
  readyLen = len;
  lastFrame = usbAt = millis();
  Serial.print("k\n");
}
void usbPump() {
  if (millis() - usbAt > 3000) return;
  TouchEv e;
  while (xQueueReceive(touchQ, &e, 0)) Serial.print(String("t,") + (int)e + "," + In::tx + "," + In::ty + "\n");
  if (usbStats) { usbStats = false; Serial.print("s," + stats() + "\n"); }
}

static JPEGDEC jpg;
static int drawCb(JPEGDRAW *d) {
  for (int r = 0; r < d->iHeight; r++) {
    int y = d->y + r;
    if (y < 0 || y >= SCR) continue;
    int x = d->x, w = d->iWidth;
    if (x >= SCR) return 1;
    if (x + w > SCR) w = SCR - x;
    memcpy(G::fb + y * SCR + x, d->pPixels + r * d->iWidth, w * 2);
  }
  return 1;
}

static void tickStats() {
  uint32_t ms = millis();
  if (ms - statT < 1000) return;
  float s = (ms - statT) / 1000.f;
  statT = ms;
  fps = nShown / s;
  locFps = nLocal / s;
  decMs = nShown ? (float)decSum / nShown : 0;
  flMs = nShown ? (float)flSum / nShown : 0;
  kb = nShown ? bytesSum / 1024.f / nShown : 0;
  nShown = nLocal = decSum = flSum = bytesSum = 0;
  if (connected) sendText("s," + stats());
  usbStats = true;
}

bool show() {
  tickStats();
  size_t n = readyLen;
  if (!n) return false;
  uint32_t t0 = millis();
  bool ok = false;
  if (jpg.openRAM(ready, n, drawCb)) {
    jpg.setPixelType(RGB565_LITTLE_ENDIAN);
    ok = jpg.decode(0, 0, 0);
    jpg.close();
  }
  readyLen = 0;  // the buffer is free for the next frame while we push this one to the screen
  uint32_t t1 = millis();
  if (ok) G::flush();
  decSum += t1 - t0;
  flSum += millis() - t1;
  nShown++;
  return ok;
}

void localFrame() { nLocal++; tickStats(); }
void touch(TouchEv e) { if ((connected || millis() - usbAt < 3000) && e != T_NONE) xQueueSend(touchQ, &e, 0); }

String stats() {
  char b[96];
  snprintf(b, sizeof b, "fps=%.1f;dec=%.0f;fl=%.0f;kb=%.1f;loc=%.1f", fps, decMs, flMs, kb, locFps);
  return b;
}

static const char PAGE[] = R"HTML(<!doctype html><html dir="rtl" lang="he"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>פיקורו: תמונה חיה</title><style>
body{font-family:-apple-system,system-ui,sans-serif;background:#0b0d10;color:#e8eef2;margin:0;padding:16px;text-align:center}
h1{font-size:20px;margin:6px 0 4px}p{color:#9aa7b0;font-size:14px;margin:4px 0}
button{font-size:17px;padding:10px 18px;margin:6px;border-radius:12px;border:0;background:#1f6f63;color:#fff}button.off{background:#2a3138}
#box{width:300px;height:300px;margin:12px auto;border-radius:50%;overflow:hidden;position:relative;background:#000}
#box canvas{width:300px;height:300px}#hid.show{position:static;opacity:1;pointer-events:auto;z-index:1;width:100%;height:640px;margin-top:10px}#hid.show iframe{width:100%;height:640px}#hid{position:fixed;left:0;top:0;width:466px;height:466px;opacity:.01;pointer-events:none;z-index:-1;overflow:hidden}#hid iframe{width:466px;height:466px;border:0}
#st{font-size:15px;line-height:1.7;margin-top:8px}b{color:#9ff3e1}select{font-size:16px;padding:6px;border-radius:8px}
</style></head><body>
<h1>פיקורו על המסך העגול</h1><p>הדף הזה מצייר את פיקורו ושולח אותו ללוח. צריך להשאיר אותו פתוח ועל המסך.</p>
<div><button id="bS">פיקורו</button><button id="bT" class="off">בדיקה</button></div>
<div><label>איכות <select id="q"><option value=".5">נמוכה</option><option value=".65" selected>בינונית</option><option value=".8">גבוהה</option></select></label></div>
<div id="box"></div><div id="hid"></div><div id="st">מתחבר ללוח...</div>
<script>
const W=466,BASE='https://galsela2-svg.github.io/desk-buddy/';
const box=document.getElementById('box'),hid=document.getElementById('hid'),st=document.getElementById('st'),out=document.createElement('canvas');out.width=out.height=W;const ox=out.getContext('2d');box.appendChild(out);
let simT=0,ws,busy=false,mode='',sent=0,sentFps=0,board='',touchMsg='',fr,tc,tx,t0=performance.now();
function connect(){ws=new WebSocket('ws://'+location.hostname+':81/');ws.binaryType='arraybuffer';
 ws.onopen=()=>{busy=false;show()};ws.onclose=()=>{board='';st.textContent='החיבור ללוח נותק, מתחבר שוב...';setTimeout(connect,1500)};
 ws.onmessage=e=>{const m=String(e.data);if(m==='k'){busy=false}else if(m.startsWith('s,')){board=m.slice(2);show()}else if(m.startsWith('t,')){touch(m.split(',').map(Number))}}}
function kv(s){const o={};s.split(';').forEach(p=>{const[a,b]=p.split('=');o[a]=b});return o}
function show(){const b=kv(board||'');st.innerHTML=(ws&&ws.readyState===1?'מחובר ללוח':'לא מחובר')+'<br>בלוח: <b>'+(b.fps||'0')+'</b> פריימים בשנייה'+
 '<br>פענוח '+(b.dec||0)+' מ"ש · שליחה למסך '+(b.fl||0)+' מ"ש · '+(b.kb||0)+' KB לפריים<br>מהדף: '+sentFps.toFixed(1)+' בשנייה · כשהלוח מצייר לבד: '+(b.loc||0)+(touchMsg?'<br>'+touchMsg:'')}
function srcCanvases(){if(mode==='test')return[{c:tc,x:0,y:0,w:W,h:W}];if(!fr)return[];let d;try{d=fr.contentDocument;const sf=d&&d.getElementById('simFrame');d=sf&&sf.contentDocument}catch(e){return[]}if(!d)return[];
 const cs=[...d.querySelectorAll('canvas')].filter(c=>c.width>50&&getComputedStyle(c).display!=='none'&&getComputedStyle(c).visibility!=='hidden');if(!cs.length)return[];
 let big=cs[0],ba=0;cs.forEach(c=>{const r=c.getBoundingClientRect(),a=r.width*r.height;if(a>ba){ba=a;big=c}});const R=big.getBoundingClientRect(),s=Math.min(R.width,R.height),L=R.left+(R.width-s)/2,T=R.top+(R.height-s)/2,k=W/s;
 window.__map={L,T,s,d};return cs.map(c=>{const r=c.getBoundingClientRect();return{c,x:(r.left-L)*k,y:(r.top-T)*k,w:r.width*k,h:r.height*k}})}
function frame(){requestAnimationFrame(frame);if(mode==='test')drawTest();const L=srcCanvases();const need=mode==='sim'&&!localStorage.getItem('scr:buddyScreen1')&&performance.now()-simT>3000;if(need!==hid.classList.contains('show')){hid.classList.toggle('show',need);box.style.display=need?'none':''}if(need)st.textContent='פעם ראשונה בדף הזה: מקלידים למטה את הקודים מהאפליקציה (הגדרות, מסכים, להפוך מסך לבאדי)';if(!L.length)return;
 ox.fillStyle='#000';ox.fillRect(0,0,W,W);try{L.forEach(o=>ox.drawImage(o.c,o.x,o.y,o.w,o.h))}catch(e){}if(!ws||ws.readyState!==1||busy)return;busy=true;
 try{out.toBlob(b=>{if(!b){busy=false;return}b.arrayBuffer().then(a=>{ws.send(a);sent++})},'image/jpeg',+document.getElementById('q').value)}catch(e){busy=false;st.textContent='הדפדפן לא נותן לקרוא את הציור ('+e.name+')'}
 const n=performance.now();if(n-t0>1000){sentFps=sent*1000/(n-t0);sent=0;t0=n;show()}}
function drawTest(){const x=tx,t=performance.now()/1000;x.fillStyle='#000';x.fillRect(0,0,W,W);const gx=Math.sin(t*.9)*40,gy=Math.cos(t*.7)*20,bl=(t%4)<.15?.1:1;
 [-1,1].forEach(s=>{const cx=W/2+s*88+gx,cy=W/2+gy,w=110,h=150*bl;const g=x.createRadialGradient(cx-30,cy-50,5,cx,cy,120);g.addColorStop(0,'#d8fff6');g.addColorStop(.4,'#5fd8c2');g.addColorStop(1,'#16705f');
 x.fillStyle=g;x.beginPath();x.roundRect(cx-w/2,cy-h/2,w,h,40*bl);x.fill();if(bl>.5){x.fillStyle='rgba(6,10,14,.9)';x.beginPath();x.arc(cx+gx*.4,cy+gy*.6,30,0,7);x.fill();x.fillStyle='#fff';x.beginPath();x.arc(cx+gx*.4-20,cy+gy*.6-20,10,0,7);x.fill()}});
 x.strokeStyle='#ff9bd1';x.lineWidth=6;x.beginPath();x.arc(W/2,W/2,226,t%6.28,t%6.28+1.2);x.stroke()}
function pev(el,type,X,Y){const o={clientX:X,clientY:Y,bubbles:true,cancelable:true,pointerId:1,pointerType:'touch',isPrimary:true,button:0,buttons:type==='pointerup'?0:1};
 try{el.dispatchEvent(new PointerEvent(type,o))}catch(e){}try{el.dispatchEvent(new MouseEvent(type.replace('pointer','mouse'),o))}catch(e){}}
const KIND=['','נגיעה','נגיעה כפולה','לחיצה ארוכה','החלקה שמאלה','החלקה ימינה','החלקה למעלה','החלקה למטה','ליטוף','שחרור'];
function touch(a){const[,k,x,y]=a;touchMsg='מגע מהלוח: '+(KIND[k]||k);show();const M=window.__map;if(mode!=='sim'||!M)return;const X=M.L+x/W*M.s,Y=M.T+y/W*M.s,el=M.d.elementFromPoint(X,Y)||M.d.body;
 const tap=(d)=>{pev(el,'pointerdown',X,Y);setTimeout(()=>{pev(el,'pointerup',X,Y);try{el.dispatchEvent(new MouseEvent('click',{clientX:X,clientY:Y,bubbles:true}))}catch(e){}},d)};
 const sw=(dx,dy)=>{pev(el,'pointerdown',X,Y);for(let i=1;i<=6;i++)setTimeout(()=>pev(el,'pointermove',X+dx*i/6,Y+dy*i/6),i*25);setTimeout(()=>pev(el,'pointerup',X+dx,Y+dy),180)};
 if(k===1)tap(60);else if(k===2){tap(50);setTimeout(()=>tap(50),150)}else if(k===3)tap(800);else if(k===4)sw(-M.s*.4,0);else if(k===5)sw(M.s*.4,0);else if(k===6)sw(0,-M.s*.4);else if(k===7)sw(0,M.s*.4)}
/* the real buddy screen (buddy.html: pairing, the owner's look and settings, messages), with its sim made same-origin so its picture can be read */
const get=async f=>(await fetch(BASE+f,{cache:'no-store'})).text(),BTAG='<base href="'+BASE+'">',addBase=h=>h.replace(/<head[^>]*>/i,m=>m+BTAG);
const HOOK='<scr'+'ipt>(function(){var P=HTMLIFrameElement.prototype,D=Object.getOwnPropertyDescriptor(P,"src");Object.defineProperty(P,"src",{configurable:true,get:function(){return this.__s||D.get.call(this)},set:function(v){if(/sim\\.html/.test(v)){this.__s=v;this.srcdoc=parent.__simH}else D.set.call(this,v)}});var R=history.replaceState;history.replaceState=function(){try{return R.apply(history,arguments)}catch(e){}}})()</scr'+'ipt>';
async function startSim(){mode='sim';simT=performance.now();hid.innerHTML='';fr=document.createElement('iframe');fr.allow='autoplay';hid.appendChild(fr);st.textContent='טוען את פיקורו...';
 try{const[b,s]=await Promise.all([get('buddy.html'),get('sim.html')]);window.__simH=addBase(s).replace(/(?<![\w.])location\.search/g,'"?embed=1&ns=scr"');fr.srcdoc=addBase(b).replace(BTAG,BTAG+HOOK)}catch(e){st.textContent='לא הצלחתי לטעון את פיקורו מהאתר'}}
function startTest(){mode='test';hid.classList.remove('show');box.style.display='';hid.innerHTML='';fr=null;tc=document.createElement('canvas');tc.width=tc.height=W;tx=tc.getContext('2d')}
document.getElementById('bS').onclick=()=>{bS.className='';bT.className='off';startSim()};document.getElementById('bT').onclick=()=>{bT.className='';bS.className='off';startTest()};
connect();startSim();frame();
</script></body></html>)HTML";

const char *page() { return PAGE; }
}  // namespace Live
