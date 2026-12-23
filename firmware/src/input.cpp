#include "input.h"
#include "config.h"
#include <Wire.h>
#include "TouchDrvCSTXXX.hpp"

namespace In {
bool down = false;
int tx = MID, ty = MID;
float tiltX = 0, tiltY = 0;
static TouchDrvCST92xx tp;
static bool tpOk = false, imuOk = false;

/* ---------- QMI8658 accelerometer, direct registers ---------- */
static const uint8_t QMI = 0x6B;
static bool qw(uint8_t r, uint8_t v) { Wire.beginTransmission(QMI); Wire.write(r); Wire.write(v); return Wire.endTransmission() == 0; }
static bool qr(uint8_t r, uint8_t *b, int n) {
  Wire.beginTransmission(QMI); Wire.write(r);
  if (Wire.endTransmission(false) != 0) return false;
  if (Wire.requestFrom((int)QMI, n) != n) return false;
  for (int i = 0; i < n; i++) b[i] = Wire.read();
  return true;
}
static bool imuBegin() {
  uint8_t id = 0;
  if (!qr(0x00, &id, 1) || id != 0x05) return false;
  qw(0x02, 0x40);  // CTRL1: register address auto-increment
  qw(0x03, 0x15);  // CTRL2: accel +-4 g, ODR ~ 125 Hz
  qw(0x08, 0x01);  // CTRL7: accel on
  return true;
}
static bool accel(float &x, float &y, float &z) {
  uint8_t b[6];
  if (!qr(0x35, b, 6)) return false;
  x = (int16_t)(b[0] | b[1] << 8) / 8192.f;
  y = (int16_t)(b[2] | b[3] << 8) / 8192.f;
  z = (int16_t)(b[4] | b[5] << 8) / 8192.f;
  return true;
}

bool begin() {
  tp.setPins(PIN_TP_RST, PIN_TP_INT);
  tpOk = tp.begin(Wire, 0x5A, PIN_SDA, PIN_SCL);
  if (tpOk) { tp.setMaxCoordinates(SCR, SCR); tp.setMirrorXY(true, true); }
  imuOk = imuBegin();
  pinMode(PIN_RADAR, INPUT_PULLDOWN);
  return tpOk;
}

/* ---------- touch gestures ---------- */
static uint32_t t0 = 0, lastTap = 0, lastPoll = 0;
static int sx, sy, lx, ly;
static float path = 0;
static bool longSent = false, rubSent = false;
TouchEv touch() {
  if (!tpOk) return T_NONE;
  uint32_t now = millis();
  if (now - lastPoll < 15) return T_NONE;
  lastPoll = now;
  int16_t x[2], y[2];
  uint8_t n = tp.getPoint(x, y, 1);
  if (n) {
    int px = constrain((int)x[0], 0, SCR - 1), py = constrain((int)y[0], 0, SCR - 1);
#if ROT90
    { int vx = py, vy = SCR - 1 - px; px = vx; py = vy; }  // panel -> view (see flush)
#endif
    if (!down) { down = true; t0 = now; sx = lx = px; sy = ly = py; path = 0; longSent = rubSent = false; }
    path += sqrtf((px - lx) * (px - lx) + (py - ly) * (py - ly));
    lx = px; ly = py; tx = px; ty = py;
    int dist = abs(px - sx) + abs(py - sy);
    if (!longSent && now - t0 > 750 && dist < 24 && path < 60) { longSent = true; return T_LONG; }
    if (!rubSent && now - t0 > 1200 && path > 500) { rubSent = true; return T_RUB; }
    return T_NONE;
  }
  if (!down) return T_NONE;
  down = false;
  uint32_t dur = now - t0;
  int dx = lx - sx, dy = ly - sy;
  if (longSent || rubSent) return T_RELEASE;
  if (dur < 700 && (abs(dx) > 70 || abs(dy) > 70)) {
    if (abs(dx) > abs(dy)) return dx < 0 ? T_SWIPE_L : T_SWIPE_R;
    return dy < 0 ? T_SWIPE_U : T_SWIPE_D;
  }
  if (dur < 450 && abs(dx) + abs(dy) < 40) {
    tx = sx; ty = sy;
    if (now - lastTap < 330) { lastTap = 0; return T_DOUBLE; }
    lastTap = now;
    return T_TAP;
  }
  return T_RELEASE;
}

/* ---------- motion ---------- */
static float bx = 0, by = 0, bz = 0;   // resting gravity (slow average)
static bool haveBase = false, flipped = false;
static float shakeE = 0;
static uint32_t lastImu = 0, flipSince = 0, lastBump = 0, baseFrom = 0;
MotionEv motion() {
  if (!imuOk) return M_NONE;
  uint32_t now = millis();
  if (now - lastImu < 20) return M_NONE;
  lastImu = now;
  float x, y, z;
  if (!accel(x, y, z)) return M_NONE;
  float m = sqrtf(x * x + y * y + z * z);
  if (!haveBase) { bx = x; by = y; bz = z; haveBase = true; baseFrom = now; return M_NONE; }
  float dev = fabsf(m - 1.0f);
  shakeE = shakeE * 0.9f + dev * 0.1f;
  float dot = (x * bx + y * by + z * bz) / (m * sqrtf(bx * bx + by * by + bz * bz) + 1e-3f);
  bool calm = dev < 0.08f;
  if (calm && !flipped) {  // follows slow changes, so wherever it rests becomes "normal"
    float k = (now - baseFrom < 5000) ? 0.05f : 0.002f;
    bx += (x - bx) * k; by += (y - by) * k; bz += (z - bz) * k;
  }
  // lean: sideways component of gravity relative to the rest pose (screen x = sensor y on this board; sign checked on hardware)
#if ROT90
  tiltX = tiltX * 0.85f + constrain((x - bx) * -2.0f, -1.f, 1.f) * 0.15f;
  tiltY = tiltY * 0.85f + constrain((y - by) * -2.0f, -1.f, 1.f) * 0.15f;
#else
  tiltX = tiltX * 0.85f + constrain((y - by) * 2.0f, -1.f, 1.f) * 0.15f;
  tiltY = tiltY * 0.85f + constrain((x - bx) * -2.0f, -1.f, 1.f) * 0.15f;
#endif
  if (shakeE > 0.45f) { shakeE = 0; return M_SHAKE; }
  if (!flipped && dot < -0.5f && calm) {
    if (!flipSince) flipSince = now;
    if (now - flipSince > 400) { flipped = true; flipSince = 0; return M_FLIP; }
  } else if (flipped && dot > 0.6f && calm) { flipped = false; return M_UNFLIP; }
  else flipSince = 0;
  if (dev > 0.6f && now - lastBump > 1500) { lastBump = now; return M_BUMP; }
  return M_NONE;
}

/* ---------- presence radar (LD2410C OUT on GPIO18), optional ---------- */
static bool seen = false;
bool presenceKnown() { if (digitalRead(PIN_RADAR)) seen = true; return seen; }
bool present() { bool p = digitalRead(PIN_RADAR); if (p) seen = true; return p; }
}  // namespace In
