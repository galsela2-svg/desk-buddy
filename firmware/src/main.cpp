// Pikoro, the desk buddy, on the Waveshare ESP32-S3-Touch-AMOLED-1.75.
// Screen loop on core 1; network, sound and the flash page's Wi-Fi setup (Improv) run on core 0.
#include <Arduino.h>
#include <Wire.h>
#include <WiFi.h>
#include "config.h"
#include "gfx.h"
#include "input.h"
#include "sound.h"
#include "net.h"
#include "stream.h"
#include "state.h"
#include "buddy.h"
#include "voice.h"
#include "font_data.h"
extern "C" {
#include "qrcodegen.h"
}
namespace Improv { void begin(); }

static void qr(const String &text, int cx, int cy, int size) {
  static uint8_t buf[qrcodegen_BUFFER_LEN_FOR_VERSION(8)], tmp[qrcodegen_BUFFER_LEN_FOR_VERSION(8)];
  if (!qrcodegen_encodeText(text.c_str(), tmp, buf, qrcodegen_Ecc_LOW, 1, 8, qrcodegen_Mask_AUTO, true)) return;
  int n = qrcodegen_getSize(buf), m = size / (n + 4), w = m * (n + 4);
  int x0 = cx - w / 2, y0 = cy - w / 2;
  G::rect(x0, y0, w, w, 0xFFFF);
  for (int y = 0; y < n; y++)
    for (int x = 0; x < n; x++)
      if (qrcodegen_getModule(buf, x, y)) G::rect(x0 + (x + 2) * m, y0 + (y + 2) * m, m, m, 0);
}

// Setup screens: small eyes on top look at a QR code, text below.
static void setupScreen(const String &qrText, const char *l1, const char *l2, const String &l3) {
  G::clear();
  Buddy::drawSmallEyes(MID, 70, .3f, 0, .9f);
  qr(qrText, MID, MID - 14, 260);
  uint16_t w = G::rgb(244, 241, 248), d = G::rgb(190, 183, 202);
  G::text(l1, MID, MID + 124, F_SMALL, w);
  if (G::textW(l3.c_str(), F_SMALL) > 300) {  // a long status message takes the two lower lines
    String L[2];
    int n = G::wrap(l3.c_str(), F_SMALL, 300, L, 2);
    for (int i = 0; i < n; i++) G::text(L[i].c_str(), MID, MID + 150 + i * 26, F_SMALL, G::rgb(255, 211, 77));
  } else {
    G::text(l2, MID, MID + 150, F_SMALL, d);
    G::text(l3.c_str(), MID, MID + 176, F_SMALL, d);
  }
}

static float now_arc() { return millis() / 400.f; }
static bool showSetupWhileUnpaired = true;
static uint32_t playUntil = 0;

void setup() {
  Serial.begin(115200);
  Improv::begin();
  Wire.begin(PIN_SDA, PIN_SCL, 400000);
  if (!G::begin()) { for (;;) delay(1000); }
  In::begin();
  Sound::begin();
  Voice::begin();
  pinMode(PIN_BOOT, INPUT_PULLUP);
  Net::begin();
  Live::begin();
  Buddy::begin();
  Sound::play(S_HAPPY);
}

void loop() {
  static uint32_t last = millis();
  uint32_t ms = millis();
  float dt = (ms - last) / 1000.f;
  if (dt > .1f) dt = .1f;
  last = ms;

  TouchEv te = In::touch();
  MotionEv me = In::motion();
  Event e;
  while (St::pop(e)) Buddy::event(e);

  NetState ns = St::net;
  bool setupAP = ns == N_SETUP_AP && !WiFi.isConnected();
  bool needPair = ns == N_ONLINE && !St::paired && showSetupWhileUnpaired;
  if ((setupAP || needPair) && te == T_TAP) { playUntil = ms + 60000; te = T_NONE; }  // a tap = play with him for a minute
  bool play = ms < playUntil;

  static bool btn = false;
  bool b = digitalRead(PIN_BOOT) == LOW;
  if (b != btn) { btn = b; Buddy::button(b); }
  if (Live::active()) {  // the phone draws Pikoro; we only show its picture and send touches back
    Live::touch(te);
    if (!Live::show()) delay(1);
    G::brightness(200);
    return;
  }
  Buddy::touch(te);
  Buddy::motion(me);
  Buddy::update(dt);

  if (setupAP && !play) {
    String wm;
    xSemaphoreTake(St::lock, portMAX_DELAY); wm = St::wifiMsg; xSemaphoreGive(St::lock);
    if (wm.startsWith("*")) wm = wm.substring(1);
    setupScreen("WIFI:T:nopass;S:" + St::apName + ";;", "סורקים כדי לחבר אותי ל-Wi-Fi", "(או בטלפון: הגדרות, Wi-Fi, הרשת)", wm.length() ? wm : St::apName);
    G::brightness(200);
  } else if (needPair && !play) {
    String ip;
    xSemaphoreTake(St::lock, portMAX_DELAY); ip = St::ip; xSemaphoreGive(St::lock);
    String pm;
    xSemaphoreTake(St::lock, portMAX_DELAY); pm = St::pairMsg; xSemaphoreGive(St::lock);
    setupScreen("http://" + ip + "/", "סורקים כדי לחבר אותי לאפליקציה", "או בדף ההתקנה במחשב, דרך הכבל", pm.length() ? pm : ip);
    G::brightness(200);
  } else {
    Buddy::draw();
    {  // first minute online: show where the live page is, so the phone can open it
      static uint32_t onlineAt = 0;
      if (ns != N_ONLINE) onlineAt = 0;
      else if (!onlineAt) onlineAt = ms;
      if (onlineAt && ms - onlineAt < 60000 && St::paired) {
        String ip;
        xSemaphoreTake(St::lock, portMAX_DELAY); ip = St::ip; xSemaphoreGive(St::lock);
        G::text(("http://" + ip + "/stream").c_str(), MID, 392, F_SMALL, G::rgb(150, 160, 170));
      }
    }
    if (ns != N_ONLINE && ns != N_BOOT) {  // not online: say why, under the eyes
      String wm;
      xSemaphoreTake(St::lock, portMAX_DELAY); wm = St::wifiMsg; xSemaphoreGive(St::lock);
    if (wm.startsWith("*")) wm = wm.substring(1);
      String L[2];
      int n = wm.length() ? G::wrap(wm.c_str(), F_SMALL, 320, L, 2) : 0;
      for (int i = 0; i < n; i++) G::text(L[i].c_str(), MID, 350 + i * 28, F_SMALL, G::rgb(255, 210, 90));
    }
    if (ns != N_ONLINE && ns != N_BOOT && !Buddy::asleep()) G::arc(MID, MID, 226, now_arc(), now_arc() + 1.2f, 6, G::rgb(120, 115, 130));
    G::brightness(Buddy::wantBrightness());
  }
  if (Buddy::flipped()) {  // upside down: turn the picture 180 degrees
    uint16_t *a = G::fb, *b = G::fb + SCR * SCR - 1;
    while (a < b) { uint16_t t = *a; *a++ = *b; *b-- = t; }
  }
  G::flush();
  Live::localFrame();
  int spent = millis() - ms;
  if (spent < 30) delay(30 - spent);
}
