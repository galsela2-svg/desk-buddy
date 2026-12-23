#include "buddy.h"
#include "gfx.h"
#include "sound.h"
#include "voice.h"
#include "config.h"
#include "font_data.h"
#include <time.h>

namespace Buddy {
static float now_s() { return millis() / 1000.f; }
static float frand(float a, float b) { return a + (b - a) * (esp_random() % 10000) / 10000.f; }
static bool chance(float p) { return frand(0, 1) < p; }

/* ---------------- expressions (same lid model as the app: top lid + tilt, bottom "smile" lid, height) ---------------- */
struct Ex { float top, tilt, bot, h, w; };
enum X : uint8_t { X_NEUTRAL, X_HAPPY, X_MISCHIEF, X_SLEEPY, X_ASLEEP, X_SURPRISED, X_SAD, X_ANGRY, X_LOVE, X_DIZZY, X_SQUINT, X_SKEPTIC, X_WIDE, X_TALL, X_SQUEEZE, X__N };
static const Ex PRE[X__N] = {
  {0, 0, 0, 1, 1},          // neutral
  {0, 0, .42f, .95f, 1},    // happy
  {.32f, .45f, .18f, .88f, 1}, // mischief
  {.56f, -.1f, 0, .95f, 1}, // sleepy
  {1, 0, 0, .95f, 1},       // asleep
  {0, 0, 0, 1.18f, 1.06f},  // surprised
  {.3f, -.5f, 0, .95f, 1},  // sad
  {.36f, .55f, 0, .95f, 1}, // angry
  {0, 0, 0, 1, 1},          // love (hearts)
  {0, 0, 0, 1, 1},          // dizzy (spirals)
  {.22f, 0, .34f, .9f, 1.04f}, // squint (giggle)
  {0, 0, 0, 1, 1},          // skeptic (one lid down, set per eye)
  {0, 0, 0, 1.08f, 1.12f},  // wide
  {0, 0, 0, 1.3f, .86f},    // tall
  {.4f, 0, .4f, .7f, 1.15f},// squeeze
};
static Ex cur[2] = {PRE[0], PRE[0]};
static X baseX = X_NEUTRAL, tmpX = X_NEUTRAL;
static uint32_t tmpU = 0;
static uint32_t winkU[2] = {0, 0};
static void tmp(X x, uint32_t ms) { tmpX = x; tmpU = millis() + ms; }
static X showX() { return millis() < tmpU ? tmpX : baseX; }

/* ---------------- motion of the face ---------------- */
static float gx = 0, gy = 0, tgx = 0, tgy = 0;   // gaze -1..1
static uint32_t nextSacc = 0, gazeHoldU = 0;
static float hy = 0, hv = 0;                     // hop spring
static float sq = 0, sv = 0;                     // squash spring (+ = wide)
static float shakeA = 0;
static uint32_t blinkT = 0, nextBlink = 2000;
static bool doubleBlink = false;
static float blush = 0;
static void look(float x, float y, uint32_t ms) { tgx = x; tgy = y; gazeHoldU = millis() + ms; }
static void hop(float v) { hv -= v * 9; }
static void squash(float v) { sv += v * 6; }

/* ---------------- life cycle ---------------- */
enum Life : uint8_t { AWAKE, DROWSY, ASLEEP };
static Life life = AWAKE;
static uint32_t lastActive = 0, wakeU = 0, nextHabit = 15000, greetDay = 0;
static bool wasAway = false;
static uint32_t absentSince = 0;
static bool quiet = false, isFlipped = false;
static Cfg cfg;
static uint32_t cfgVer = 0xFFFFFFFF;

static int minuteOfDay() { struct tm t; if (!St::timeOk || !getLocalTime(&t, 0)) return -1; return t.tm_hour * 60 + t.tm_min; }
static bool inRange(int m, int a, int b) { return a <= b ? (m >= a && m < b) : (m >= a || m < b); }
static bool night() { int m = minuteOfDay(); return m >= 0 && inRange(m, cfg.quietFrom, cfg.quietTo); }
static bool canSound() { return cfg.sound && !quiet && !night() && life != ASLEEP; }
static void snd(Snd s) { if (canSound()) Sound::play(s); }
static void active() {
  lastActive = millis();
  if (life != AWAKE) { life = AWAKE; tmp(X_SLEEPY, 900); }
  if (night()) wakeU = millis() + 25000;
}

/* ---------------- particles (hearts, z's, the fly) ---------------- */
struct P { float x, y, vx, vy, t, life, s; uint8_t k; uint16_t c; };
enum { PK_HEART, PK_Z, PK_SPARK };
static P ps[28];
static int pn = 0;
static void spawn(uint8_t k, float x, float y, float vx, float vy, float life, float s, uint16_t c) {
  if (pn >= 28) return;
  ps[pn++] = {x, y, vx, vy, 0, life, s, k, c};
}
static void hearts(uint16_t c, int n) {
  for (int i = 0; i < n; i++) spawn(PK_HEART, MID + frand(-120, 120), MID + frand(40, 140), frand(-15, 15), frand(-90, -50), frand(1.6f, 2.6f), frand(14, 26), c);
}
static bool fly = false;
static float fx, fy, fvx, fvy;
static uint32_t flyU = 0;

/* ---------------- ring around the rim, toast, visitor ---------------- */
static uint16_t ringCol = 0;
static float ringA = 0, ringT = 0;    // current / target strength
static bool ringPulse = false;
static String toast;
static uint32_t toastU = 0;
static void say(const String &s, uint32_t ms = 2600) { toast = s; toastU = millis() + ms; }
static uint32_t visitU = 0;
static uint16_t visitCol = 0;

/* ---------------- reading a message (eyes shrink to the top and read the lines) ---------------- */
static bool reading = false;
static String lines[24];
static int nLines = 0, page = 0;
static String rHead, rFrom;
static uint16_t rCol = 0;
static uint32_t rLast = 0, rLineT = 0;
static const int PER_PAGE = 4;
static int pages() { return (nLines + PER_PAGE - 1) / PER_PAGE; }
static void openRead(const String &head, const String &text, uint16_t col, const String &from) {
  nLines = G::wrap(text.c_str(), F_TEXT, 320, lines, 24);
  if (!nLines) return;
  reading = true; page = 0; rHead = head; rCol = col; rFrom = from; rLast = millis(); rLineT = millis();
  ringCol = col; ringT = 1; ringPulse = false;
}
static void closeRead() { reading = false; ringT = 0; tmp(X_HAPPY, 1200); hop(6); }

/* ---------------- talking (voice.h): listening pose, thinking, and the spoken answer shown as captions ---------------- */
static bool answering = false, listenHold = false, hadAudio = false;
static String foundText;   // web search findings, read after the spoken answer (Gal 2026-12-21)
static uint32_t talkStart = 0, talkDur = 0, talkEnd = 0;
static X moodX(const String &m) {
  if (m == "happy") return X_HAPPY; if (m == "love") return X_LOVE; if (m == "mischief") return X_MISCHIEF;
  if (m == "surprised") return X_SURPRISED; if (m == "sad") return X_SAD; if (m == "sleepy") return X_SLEEPY;
  if (m == "focus") return X_SQUINT; return X_HAPPY;
}
static void heartToFriends();
static void endAnswer(bool more) {
  if (!answering) return;
  answering = false;
  Sound::stopPcm();
  closeRead();
  if (more && foundText.length()) {   // the findings stay on screen: tap or swipe up for the next page
    String f = foundText; foundText = "";
    openRead("מה מצאתי", f, cfg.eye, "");
    return;
  }
  foundText = "";
  if (more) Voice::followUp(6000);   // he keeps listening a moment, like a real conversation
}
static void gotAnswer(Voice::Answer &a) {
  active();
  if (!a.ok) { if (a.pcm) free(a.pcm); tmp(X_SAD, 2600); look(0, .5f, 1500); say(a.say, 4200); snd(S_SAD); return; }
  String head = a.heard.length() ? (a.heard.length() > 60 ? a.heard.substring(0, 57) + "..." : a.heard) : cfg.name;
  foundText = a.found;
  openRead(head, a.say, cfg.eye, "");
  if (!reading) { if (a.pcm) free(a.pcm); return; }
  answering = true; ringT = .5f;
  tmp(moodX(a.mood), 2200);
  hadAudio = a.pcm && a.n;
  talkStart = millis();
  talkDur = hadAudio ? (uint32_t)(a.n / 16) : (uint32_t)(nLines * 1500 + 1500);
  talkEnd = 0;
  if (hadAudio) { Voice::setState(Voice::V_TALK); Sound::playPcm(a.pcm, a.n); } else { Voice::setState(Voice::V_IDLE); snd(S_CHIRP); }
  // what the brain asked this screen to do
  int from = 0;
  while (from < (int)a.acts.length()) {
    int c = a.acts.indexOf(',', from); if (c < 0) c = a.acts.length();
    String t = a.acts.substring(from, c); from = c + 1;
    if (t == "hearts") hearts(cfg.ring, 8);
    else if (t == "dance") { hop(14); squash(1); }
    else if (t == "hug") { squash(-1.2f); blush = 1; }
    else if (t == "tickle") { blush = .8f; snd(S_PURR); }
  }
}

/* ---------------- clock (swipe up) ---------------- */
static uint32_t clockU = 0;

/* ---------------- habits: small random things a creature does ---------------- */
static void habit() {
  int k = esp_random() % 11;
  switch (k) {
    case 0: look(-.9f, frand(-.3f, .3f), 900); break;                                       // look around
    case 1: look(.9f, frand(-.4f, .2f), 900); break;
    case 2: blinkT = millis(); doubleBlink = true; break;                                     // double blink
    case 3: tmp(X_TALL, 700); snd(S_YAWN); break;                                          // yawn
    case 4: tmp(X_SQUEEZE, 450); hop(10); say("אפצ'י!", 1400); snd(S_SNEEZE); break;         // sneeze
    case 5: winkU[esp_random() % 2] = millis() + 380; tmp(X_MISCHIEF, 1100); break;          // mischief wink
    case 6: tmp(X_SKEPTIC, 1600); look(.5f, -.6f, 1600); break;                              // curious / thinking
    case 7: if (!fly) { fly = true; fx = MID + frand(-150, 150); fy = MID - 160; fvx = frand(-90, 90); fvy = 60; flyU = millis() + 5500; } break;
    case 8: tmp(X_HAPPY, 1800); hop(5); break;                                               // just happy
    case 9: squash(1.2f); tmp(X_WIDE, 500); break;                                           // stretch
    default: look(0, .8f, 1200); tmp(X_SLEEPY, 1200); break;                                // looks down, a little bored
  }
  nextHabit = millis() + (uint32_t)frand(14000, 42000);
}

/* The face sits on a ball (same as ball() in look.js): looking sideways turns it, so the eye near the rim slides out and gets narrow
   while the other comes to the middle. side = -1 / 1, 0 = middle of the face. Returns x, y offsets and the width factor. */
struct BallP { float x, y, w; };
static BallP ballAt(int side) {
  const float R = 190;
  float lon = asinf(side * 92 / R), a = lon + 1.1f * tanhf(.95f * gx);
  a = constrain(a, -1.36f, 1.36f);
  return { R * sinf(a), R * sinf(.44f * tanhf(.9f * gy)), fmaxf(.2f, cosf(a) / cosf(lon)) };
}

/* ---------------- public: input ---------------- */
static bool onEye(int x, int y) {
  for (int i = 0; i < 2; i++) {
    BallP b = ballAt(i ? 1 : -1);
    float ex = MID + b.x, ey = MID + b.y + hy;
    if (fabsf(x - ex) < 54 * b.w + 12 && fabsf(y - ey) < 74) return true;
  }
  return false;
}
static int eyeAt(int x) { return x < MID ? 0 : 1; }
void touch(TouchEv e) {
  if (e == T_NONE) return;
  bool wasAsleep = life == ASLEEP;
  active();
  if (wasAsleep && e != T_LONG) { tmp(X_SLEEPY, 1400); blinkT = millis(); return; }
  if (Voice::state() == Voice::V_LISTEN && !listenHold && e == T_TAP) { Voice::cancel(); tmp(X_HAPPY, 800); return; }
  if (e == T_RELEASE && listenHold) {
    listenHold = false;
    if (Voice::holdEnd()) { look(.6f, -.7f, 1200); tmp(X_SKEPTIC, 900); snd(S_POP); }
    else heartToFriends();
    return;
  }
  if (answering) {
    if (e == T_TAP) { endAnswer(false); return; }
    if (e == T_LONG) { endAnswer(false); listenHold = true; Voice::holdStart(); return; }
  }
  if (reading) {
    rLast = millis();
    if (e == T_TAP || e == T_SWIPE_U) { if (page + 1 < pages()) { page++; rLineT = millis(); } else closeRead(); return; }
    if (e == T_SWIPE_D && page > 0) { page--; rLineT = millis(); return; }
    if (e == T_LONG && !rFrom.length()) { closeRead(); listenHold = true; Voice::holdStart(); return; }   // his own findings: hold = ask more
    if (e == T_LONG) { St::sendHeart(rFrom); hearts(cfg.ring, 6); snd(S_HEART); say("שלחתי לב בחזרה"); closeRead(); return; }
    if (e == T_SWIPE_L || e == T_SWIPE_R) { closeRead(); return; }
    return;
  }
  if (clockU && e == T_TAP) { clockU = 0; return; }
  switch (e) {
    case T_TAP:
      if (onEye(In::tx, In::ty)) { winkU[eyeAt(In::tx)] = millis() + 520; tmp(X_SQUINT, 500); hop(5); snd(S_POP); }
      else { tmp(X_SQUINT, 900); hop(9); snd(S_CHIRP); }
      look((In::tx - MID) / 200.f, (In::ty - MID) / 200.f, 900);
      break;
    case T_DOUBLE: tmp(X_LOVE, 1800); hop(8); snd(S_HEART); break;
    case T_LONG:   // hold and talk to him; holding without a word = a heart to friends (on release)
      if (St::paired && Voice::available()) { listenHold = true; Voice::holdStart(); look(-.55f, -.55f, 2000); snd(S_CHIRP); }
      else heartToFriends();
      break;
    case T_RUB: tmp(X_HAPPY, 2500); blush = 1; snd(S_PURR); break;
    case T_SWIPE_U: clockU = millis() + 7000; break;
    case T_SWIPE_D:
      quiet = !quiet;
      Sound::mute(quiet);
      say(quiet ? "שקט. בלי צלילים" : "הצלילים חזרו", 2200);
      tmp(quiet ? X_SLEEPY : X_HAPPY, 1200);
      break;
    case T_SWIPE_L: look(-1, 0, 900); squash(.6f); break;
    case T_SWIPE_R: look(1, 0, 900); squash(.6f); break;
    default: break;
  }
}
static void heartToFriends() {
  if (St::paired) { St::sendHeart(""); hearts(cfg.ring, 8); tmp(X_LOVE, 1600); snd(S_HEART); say("שולח לב לחברים"); }
  else say("עוד לא חיברו אותי לאפליקציה", 3000);
}
void button(bool down) {   // BOOT button: push to talk
  if (down) { if (answering) endAnswer(false); if (!listenHold && St::paired && Voice::available()) { listenHold = true; Voice::holdStart(); look(-.55f, -.55f, 2000); snd(S_CHIRP); active(); } }
  else if (listenHold) { listenHold = false; if (Voice::holdEnd()) { look(.6f, -.7f, 1200); tmp(X_SKEPTIC, 900); } }
}
void motion(MotionEv e) {
  if (e == M_NONE) return;
  active();
  switch (e) {
    case M_SHAKE: tmp(X_DIZZY, 2600); shakeA = 12; snd(S_DIZZY); break;
    case M_FLIP: isFlipped = true; tmp(X_SURPRISED, 700); snd(S_SURPRISE); say("הפכו אותי!", 2500); break;
    case M_UNFLIP: isFlipped = false; tmp(X_HAPPY, 1500); hop(10); say("אוף, תודה", 1800); break;
    case M_BUMP: tmp(X_SURPRISED, 600); blinkT = millis(); hop(6); break;
    default: break;
  }
}
void event(const Event &e) {
  bool wasAsleep = life == ASLEEP;
  active();
  if (wasAsleep && night()) wakeU = millis() + 60000;
  String n = e.name;
  switch (e.type) {
    case E_MSG: case E_FOOD:
      if (answering) endAnswer(false);
      tmp(X_SURPRISED, 700); look(0, -.8f, 700); snd(S_MEOW);
      openRead(n, e.text, e.color, e.from);
      break;
    case E_HEART: tmp(X_LOVE, 3400); hearts(e.color, 10); snd(S_HEART); say("לב מ" + n, 3000); ringCol = e.color; ringT = .8f; ringPulse = true; break;
    case E_HUG: tmp(X_HAPPY, 3200); blush = 1; squash(-1.2f); snd(S_PURR); say("חיבוק מ" + n, 3000); break;
    case E_PAT: tmp(X_SQUINT, 2200); blush = .7f; snd(S_PURR); say(n + " מלטף/ת אותי", 2600); break;
    case E_FACE: tmp(X_MISCHIEF, 2000); snd(S_BOING); say(n + " עושה לי פרצופים", 2600); break;
    case E_POOP: tmp(X_SURPRISED, 600); snd(S_BOING); say("הפתעה מ" + n + "...", 3000); tmpU = millis() + 600; break;
    case E_FIVE: tmp(X_WIDE, 500); hop(14); snd(S_BOING); say("כיף! היי פייב מ" + n, 3000); break;
    case E_VISIT: case E_INVITE:
      visitU = millis() + 6000; visitCol = e.color; look(1, 0, 2500); tmp(X_HAPPY, 2600); snd(S_HAPPY);
      say(e.type == E_VISIT ? n + " בא/ה לבקר" : n + " מזמין/ה אותי לבקר", 3200);
      break;
    case E_IMG: openRead(n, "שלח/ה לך תמונה. רואים אותה באפליקציה", e.color, e.from); snd(S_MEOW); break;
    case E_VOICE: openRead(n, "שלח/ה לך הודעה קולית. שומעים אותה באפליקציה", e.color, e.from); snd(S_MEOW); break;
    case E_SENT: say("הלב נשלח", 1800); break;
  }
}

/* ---------------- behaviour ---------------- */
static uint32_t lastMs = 0;
void begin() { lastActive = millis(); nextHabit = millis() + 12000; }
bool flipped() { return isFlipped; }
bool asleep() { return life == ASLEEP; }
uint8_t wantBrightness() {
  if (St::updating) return 200;
  if (life == ASLEEP) return night() ? 18 : 40;
  if (life == DROWSY) return 130;
  return night() ? 120 : 215;
}
void update(float dt) {
  uint32_t ms = millis();
  if (St::cfg.ver != cfgVer) {
    xSemaphoreTake(St::lock, portMAX_DELAY); cfg = St::cfg; cfgVer = cfg.ver; xSemaphoreGive(St::lock);
    Sound::volume(cfg.volume);
  }
  // presence radar (optional)
  if (In::presenceKnown()) {
    if (In::present()) {
      if (absentSince && ms - absentSince > 180000) wasAway = true;
      absentSince = 0;
      if (wasAway) {
        wasAway = false; active();
        int m = minuteOfDay();
        struct tm t; int day = (St::timeOk && getLocalTime(&t, 0)) ? t.tm_yday + 1 : 0;
        if (m >= 300 && m < 720 && day && greetDay != (uint32_t)day) { greetDay = day; say(cfg.ownerName.length() ? "בוקר טוב, " + cfg.ownerName + "!" : "בוקר טוב!", 3500); }
        else say(cfg.ownerName.length() ? "היי " + cfg.ownerName + "!" : "היי!", 2200);
        tmp(X_HAPPY, 2200); hop(14); snd(S_HAPPY);
      } else if (life != ASLEEP || !night()) lastActive = ms;
    } else if (!absentSince) absentSince = ms;
  }
  // talking
  {
    Voice::Answer a;
    if (Voice::take(a)) gotAnswer(a);
    Voice::VS vs = Voice::state();
    if (vs == Voice::V_LISTEN) { active(); if (ms > gazeHoldU) look(-.55f, -.55f, 400); }
    if (vs == Voice::V_THINK) { active(); look(.55f + .1f * sinf(ms / 300.f), -.7f, 400); if (ms > tmpU) tmp(X_SKEPTIC, 600); }
    if (answering) {
      active(); rLast = ms;
      uint32_t el = ms - talkStart;
      int pg = pages() > 1 ? min(pages() - 1, (int)((uint64_t)el * pages() / max((uint32_t)1, talkDur))) : 0;
      if (pg > page) { page = pg; rLineT = ms; }
      bool over = hadAudio ? (!Sound::talking() && el > 600) : el > talkDur;
      if (over && !talkEnd) { talkEnd = ms; if (Voice::state() == Voice::V_TALK) Voice::setState(Voice::V_IDLE); }
      if (talkEnd && ms - talkEnd > (uint32_t)(pages() > 1 ? 3500 : 2500)) endAnswer(true);
      if (hadAudio && Sound::talking()) { float lv = Sound::level(); if (lv > .35f && chance(.08f)) hop(lv * 3); }
    }
  }
  // awake -> drowsy -> asleep
  uint32_t idle = ms - lastActive, sleepMs = max(2, cfg.sleepAfter) * 60000UL;
  if (In::presenceKnown() && absentSince && ms - absentSince > 300000) sleepMs = min(sleepMs, (uint32_t)300000);
  Life want = AWAKE;
  if (night() && ms > wakeU) want = idle > 20000 ? ASLEEP : DROWSY;
  else if (idle > sleepMs + 60000) want = ASLEEP;
  else if (idle > sleepMs) want = DROWSY;
  if (reading || clockU > ms || Voice::state() != Voice::V_IDLE) want = AWAKE;
  if (want != life) {
    if (want == ASLEEP && life != ASLEEP) { snd(S_YAWN); for (int i = 0; i < 3; i++) spawn(PK_Z, MID + 90 + i * 20, MID - 60 - i * 30, 12, -14, 3 + i, 22, cfg.eye); }
    life = want;
  }
  baseX = life == ASLEEP ? X_ASLEEP : life == DROWSY ? X_SLEEPY : X_NEUTRAL;
  if (life == ASLEEP && St::updateReady) St::wantUpdate = true;

  // habits
  if (life == AWAKE && !reading && ms > nextHabit && ms > tmpU && !In::down) habit();
  if (life == DROWSY && ms > nextHabit) { tmp(X_TALL, 700); snd(S_YAWN); nextHabit = ms + (uint32_t)frand(20000, 40000); }
  if (life == ASLEEP && ms > nextHabit) { spawn(PK_Z, MID + 110, MID - 70, 10, -16, 3.5f, frand(18, 26), cfg.eye); nextHabit = ms + 2600; }

  // gaze: follow the finger, the fly, the reading line, or saccades
  if (In::down && !reading) { tgx = constrain((In::tx - MID) / 170.f, -1.f, 1.f); tgy = constrain((In::ty - MID) / 170.f, -1.f, 1.f); gazeHoldU = ms + 600; }
  else if (fly) { tgx = constrain((fx - MID) / 170.f, -1.f, 1.f); tgy = constrain((fy - MID) / 170.f, -1.f, 1.f); }
  else if (reading) {
    int lp = min(PER_PAGE, nLines - page * PER_PAGE);
    float q = (ms - rLineT) / 1400.f;
    int li = min((int)q, lp - 1);
    float f = q - (int)q;
    if (q >= lp) { tgx = 0; tgy = .2f; } else { tgx = .7f - 1.4f * f; tgy = -.2f + .5f * li / max(1, lp - 1); }
  } else if (ms > gazeHoldU && ms > nextSacc) {
    if (life == AWAKE) { tgx = chance(.45f) ? 0 : frand(-.75f, .75f); tgy = chance(.5f) ? 0 : frand(-.5f, .5f); }
    else { tgx *= .5f; tgy = .3f; }
    nextSacc = ms + (uint32_t)frand(900, 3800);
  }
  float k = 1 - expf(-dt * (In::down || fly || reading ? 12 : 9));
  gx += (tgx + In::tiltX * .6f - gx) * k;
  gy += (tgy + In::tiltY * .6f - gy) * k;
  gx = constrain(gx, -1.3f, 1.3f); gy = constrain(gy, -1.2f, 1.2f);

  // blinking
  if (life == AWAKE && ms > nextBlink) { blinkT = ms; doubleBlink = chance(.18f); nextBlink = ms + (uint32_t)frand(2200, 6000); }
  if (life == DROWSY && ms > nextBlink) { blinkT = ms; nextBlink = ms + (uint32_t)frand(1500, 3000); }

  // springs
  hv += (-hy * 160 - hv * 11) * dt; hy += hv * dt;
  sv += (-sq * 140 - sv * 9) * dt; sq += sv * dt;
  shakeA *= expf(-dt * 3);
  blush = fmaxf(0, blush - dt * .35f);

  // expression per eye
  X x = showX();
  for (int i = 0; i < 2; i++) {
    Ex t = PRE[x];
    if (x == X_SKEPTIC && i == 1) { t.top = .38f; t.tilt = .2f; }
    if (ms < winkU[i]) { t.top = .5f; t.bot = .5f; t.h = .6f; }
    float kk = 1 - expf(-dt * 13);
    cur[i].top += (t.top - cur[i].top) * kk; cur[i].tilt += (t.tilt - cur[i].tilt) * kk; cur[i].bot += (t.bot - cur[i].bot) * kk;
    cur[i].h += (t.h - cur[i].h) * kk; cur[i].w += (t.w - cur[i].w) * kk;
  }

  // particles
  for (int i = 0; i < pn;) {
    P &p = ps[i];
    p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.k == PK_Z) p.vx = 12 + 10 * sinf(p.t * 2);
    if (p.t >= p.life) { ps[i] = ps[--pn]; continue; }
    i++;
  }
  // the fly
  if (fly) {
    fvx += frand(-600, 600) * dt; fvy += frand(-600, 600) * dt;
    fvx = constrain(fvx, -160.f, 160.f); fvy = constrain(fvy, -160.f, 160.f);
    fx += fvx * dt; fy += fvy * dt;
    float dx = fx - MID, dy = fy - MID, d = sqrtf(dx * dx + dy * dy);
    if (d > 190) { fvx -= dx / d * 200 * dt * 10; fvy -= dy / d * 200 * dt * 10; }
    if (ms > flyU) { fly = false; tmp(chance(.5f) ? X_HAPPY : X_SURPRISED, 900); hop(10); snd(S_POP); say(chance(.5f) ? "תפסתי!" : "כמעט...", 1500); }
  }
  // ring
  ringA += (ringT - ringA) * (1 - expf(-dt * 3));
  if (ringPulse && ringT > 0 && ms > tmpU) ringT = 0;
  if (reading && ms - rLast > 60000) closeRead();
}

/* ---------------- drawing ---------------- */
static void eyeShape(float x, float y, float w, float h, float r, const Ex &e, int side, uint16_t col, uint8_t a) {
  r = fminf(r, fminf(w, h) / 2);
  float hw = w / 2, hh = h / 2;
  int X0 = max(0, (int)(x - hw - 2)), X1 = min(SCR - 1, (int)(x + hw + 2));
  int Y0 = max(0, (int)(y - hh - 2)), Y1 = min(SCR - 1, (int)(y + hh + 2));
  bool lidT = e.top > .01f || fabsf(e.tilt) > .01f, lidB = e.bot > .01f;
  float yt = y - hh + e.top * h, kk = e.tilt * h * .45f;
  float xi = x - side * (hw + 8), xo = x + side * (hw + 8);
  float ey = y + hh + h * (.55f - e.bot), rx = w * .85f, ry = h * .55f, rm = fminf(rx, ry);
  for (int py = Y0; py <= Y1; py++) {
    float fy = py + .5f - y;
    float qy = fabsf(fy) - (hh - r);
    for (int px = X0; px <= X1; px++) {
      float fx = px + .5f - x;
      float qx = fabsf(fx) - (hw - r);
      float ox = fmaxf(qx, 0), oy = fmaxf(qy, 0);
      float d = sqrtf(ox * ox + oy * oy) + fminf(fmaxf(qx, qy), 0) - r;
      float c = .5f - d;
      if (c <= 0) continue;
      if (c > 1) c = 1;
      if (lidT) {
        float ly = (yt + kk) + (-2 * kk) * ((px + .5f) - xi) / (xo - xi);
        float kt = (py + .5f) - ly + .5f;
        if (kt <= 0) continue;
        if (kt < 1) c *= kt;
      }
      if (lidB) {
        float ux = (px + .5f - x) / rx, uy = (py + .5f - ey) / ry;
        float de = (sqrtf(ux * ux + uy * uy) - 1) * rm + .5f;
        if (de <= 0) continue;
        if (de < 1) c *= de;
      }
      G::plot(px, py, col, (uint8_t)(c * a));
    }
  }
}
static void spiral(float x, float y, float s, float t, uint16_t col) {
  float px = x, py = y;
  for (int i = 1; i < 40; i++) {
    float a = i * .42f + t * 6, r = i * s / 40;
    float nx = x + cosf(a) * r, ny = y + sinf(a) * r;
    G::capsule(px, py, nx, ny, 7, col);
    px = nx; py = ny;
  }
}
static void face(float cx, float cy, float s, uint16_t col, float bl) {
  X x = showX();
  float t = now_s();
  for (int i = 0; i < 2; i++) {
    int side = i ? 1 : -1;
    const Ex &e = cur[i];
    BallP b = ballAt(side);
    float w = 108 * s * e.w * b.w, h0 = 132 * s * e.h;
    float h = h0 * fmaxf(.06f, 1 - bl * .94f);
    float ex = cx + b.x * s, ey = cy + b.y * s;
    if (x == X_LOVE && millis() < tmpU) { G::heart(ex, ey + 6 * s, fminf(w, h0) * .72f * (1 + .06f * sinf(t * 7)), G::rgb(255, 110, 160)); continue; }
    if (x == X_DIZZY && millis() < tmpU) { spiral(ex, ey, 52 * s, t * side, col); continue; }
    if (e.top > .93f) { G::arc(ex, ey - h0 * .25f, fminf(w, 150) * .42f, .25f * PI, .75f * PI, 9 * s + 1, col); continue; }
    eyeShape(ex, ey, w, h, 38 * s, e, side, col, 255);
  }
  if (blush > .02f) for (int i = 0; i < 2; i++) G::circle(cx + ((i ? 1 : -1) * 118 + ballAt(0).x * .5f) * s, cy + 92 * s + gy * 30 * s, 22 * s, G::rgb(255, 120, 160), (uint8_t)(blush * 110));
}
static float blinkNow() {
  uint32_t ms = millis();
  if (!blinkT) return 0;
  float q = (ms - blinkT) / 75.f;
  float v = q < 1 ? q : q < 2 ? 2 - q : 0;
  if (q >= 2 && doubleBlink && q < 3.2f) v = 0;
  else if (doubleBlink && q >= 3.2f && q < 5.2f) { float r = q - 3.2f; v = r < 1 ? r : 2 - r; }
  if (q >= (doubleBlink ? 5.2f : 2)) { blinkT = 0; doubleBlink = false; }
  return v;
}
void drawSmallEyes(float cx, float cy, float s, float lx, float ly) {
  float sgx = gx, sgy = gy;
  gx = lx; gy = ly;
  face(cx, cy, s, cfg.eye ? cfg.eye : G::rgb(159, 243, 225), blinkNow());
  gx = sgx; gy = sgy;
}
static const char *DAYS[] = {"ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת"};
static const char *MONTHS[] = {"בינואר", "בפברואר", "במרץ", "באפריל", "במאי", "ביוני", "ביולי", "באוגוסט", "בספטמבר", "באוקטובר", "בנובמבר", "בדצמבר"};
void draw() {
  uint32_t ms = millis();
  G::clear();
  uint16_t col = cfg.eye;
  float bl = blinkNow();
  float bob = sinf(now_s() * 1.7f) * (life == ASLEEP ? 5 : 3);
  float jx = shakeA > .5f ? sinf(now_s() * 40) * shakeA : 0;
  // slow drift while asleep so the AMOLED never shows the same pixels for hours
  float drift = life == ASLEEP ? sinf(now_s() / 97) * 10 : 0;
  if (ringA > .02f) {
    float p = ringPulse ? 1 : (.65f + .35f * sinf(now_s() * 3));
    G::ring(MID, MID, 196, 233, ringCol, (uint8_t)(170 * ringA * p), true);
  }
  if (St::updating) {
    face(MID, MID - 70, .55f, col, 0);
    G::arc(MID, MID, 222, -HALF_PI, -HALF_PI + TWO_PI * St::updatePct / 100.f, 10, col);
    G::text(("מתעדכן... " + String(St::updatePct) + "%").c_str(), MID, MID + 60, F_TEXT, G::rgb(240, 236, 245));
    return;
  }
  if (reading) {
    float lv = answering ? Sound::level() : 0;
    face(MID, MID - 128 - lv * 10, .34f * (1 + lv * .08f), col, bl);
    G::text(rHead.c_str(), MID, MID - 82, F_SMALL, rCol);
    int a = page * PER_PAGE, b = min(nLines, a + PER_PAGE);
    for (int i = a; i < b; i++) G::text(lines[i].c_str(), MID, MID - 42 + (i - a) * 40, F_TEXT, G::rgb(244, 241, 248));
    if (pages() > 1) for (int i = 0; i < pages(); i++) G::circle(MID + (i - (pages() - 1) / 2.f) * 16, MID + 128, i == page ? 5 : 3.5f, i == page ? rCol : G::rgb(120, 115, 130));
    return;
  }
  if (clockU > ms) {
    struct tm t;
    face(MID, MID - 130, .36f, col, bl);
    if (St::timeOk && getLocalTime(&t, 0)) {
      char b[8];
      snprintf(b, sizeof b, "%02d:%02d", t.tm_hour, t.tm_min);
      G::text(b, MID, MID - 72, F_BIG, G::rgb(244, 241, 248));
      String d = String("יום ") + DAYS[t.tm_wday] + ", " + String(t.tm_mday) + " " + MONTHS[t.tm_mon];
      G::text(d.c_str(), MID, MID + 60, F_SMALL, G::rgb(200, 193, 212));
    } else G::text("עוד לא יודע מה השעה", MID, MID, F_TEXT, G::rgb(200, 193, 212));
    return;
  }
  face(MID + jx + drift, MID + hy + bob + drift * .5f, 1 + sq * .05f, col, life == ASLEEP ? 0 : bl);
  // visitor peeking from the right edge
  if (visitU > ms) {
    float q = 1 - (visitU - ms) / 6000.f, in = fminf(1, q * 4) * fminf(1, (1 - q) * 4);
    float vx = MID + 240 - 72 * in;  // peeks in from the upper right edge, above the host's eyes
    for (int i = 0; i < 2; i++) eyeShape(vx + (i ? 22 : -22), MID - 122, 32, 42, 13, PRE[X_HAPPY], i ? 1 : -1, visitCol, 255);
  }
  for (int i = 0; i < pn; i++) {
    P &p = ps[i];
    float fade = fminf(1, (p.life - p.t) * 2);
    uint8_t a = (uint8_t)(255 * fade * fminf(1, p.t * 4));
    if (p.k == PK_HEART) G::heart(p.x, p.y, p.s, p.c, a);
    else if (p.k == PK_Z) G::text("z", (int)p.x, (int)p.y, p.s > 22 ? F_TEXT : F_SMALL, p.c, a / 2);
  }
  if (fly) { G::circle(fx, fy, 5, G::rgb(230, 230, 230)); G::capsule(fx - 7, fy - 5 + 3 * sinf(now_s() * 60), fx - 1, fy - 2, 3, G::rgb(150, 150, 160)); G::capsule(fx + 7, fy - 5 - 3 * sinf(now_s() * 60), fx + 1, fy - 2, 3, G::rgb(150, 150, 160)); }
  if (toastU > ms) {
    uint8_t a = (uint8_t)(255 * fminf(1, (toastU - ms) / 400.f));
    G::text(toast.c_str(), MID, MID + 128, F_TEXT, G::rgb(244, 241, 248), a);
  }
  if (quiet && life != ASLEEP) G::circle(MID + 120, MID - 150, 6, G::rgb(255, 92, 92));
  // listening: a soft ring that breathes with your voice; thinking: three beads circling the rim
  Voice::VS vs = Voice::state();
  if (vs == Voice::V_LISTEN) {
    float lv = Voice::micLevel();
    G::ring(MID, MID, 214 - lv * 14, 233, col, (uint8_t)(60 + 150 * lv), true);
    if (toastU <= ms) G::text(listenHold ? "מקשיב..." : "עוד משהו?", MID, MID + 128, F_SMALL, G::rgb(200, 193, 212));
  } else if (vs == Voice::V_THINK) {
    float a = now_s() * 3.2f;
    for (int i = 0; i < 3; i++) G::circle(MID + cosf(a + i * .5f) * 214, MID + sinf(a + i * .5f) * 214, 7 - i * 1.5f, col, 230 - i * 60);
  }
}
}  // namespace Buddy
