#include "voice.h"
#include "sound.h"
#include "adpcm.h"

namespace Voice {
static const int RATE = 16000, MAXS = RATE * 12;   // up to 12 s a question
static int16_t *rec = nullptr;
static volatile size_t recN = 0;
static volatile VS st = V_IDLE;
static volatile bool recOn = false, hold = false, speech = false, done = false;
static volatile uint32_t autoUntil = 0;
static volatile float lvl = 0;
static uint8_t *outBuf = nullptr;
static size_t outBytes = 0;
static Answer ans;
static bool haveAns = false;
static SemaphoreHandle_t mx;

static void finish() {   // recording ended: encode and hand to the network task, or give up
  recOn = false;
  size_t n = recN;
  if (!speech || n < RATE / 3) { st = V_IDLE; return; }
  // trim the silent tail (auto mode waits ~0.9 s of quiet)
  size_t bytes = (n + 1) / 2;
  uint8_t *b = (uint8_t *)ps_malloc(bytes);
  if (!b) { st = V_IDLE; return; }
  Adpcm::encode(rec, n, b);
  xSemaphoreTake(mx, portMAX_DELAY);
  if (outBuf) free(outBuf);
  outBuf = b; outBytes = bytes;
  xSemaphoreGive(mx);
  st = V_THINK;
}
static void task(void *) {
  static int16_t chunk[320];   // 20 ms
  float noise = 300, sm = 0;
  uint32_t quietMs = 0, speechMs = 0;
  for (;;) {
    if (!recOn) { vTaskDelay(pdMS_TO_TICKS(15)); continue; }
    if (Sound::talking()) { vTaskDelay(pdMS_TO_TICKS(20)); continue; }   // never listen to himself
    if (!Sound::mic(chunk, 320)) { vTaskDelay(pdMS_TO_TICKS(20)); continue; }
    float e = 0;
    for (int i = 0; i < 320; i++) e += (float)chunk[i] * chunk[i];
    e = sqrtf(e / 320);
    sm = sm * .7f + e * .3f;
    lvl = fminf(1, sm / 3000.f);
    bool loud = sm > noise * 3.2f + 250;
    if (!loud) noise = noise * .98f + sm * .02f;   // follows the room
    if (recN == 0 && !speech) speechMs = quietMs = 0;
    if (loud) { speechMs += 20; quietMs = 0; if (speechMs >= 120) speech = true; } else quietMs += 20;
    // keep a short pre-roll before speech starts in hands-free mode (the first syllable)
    if (!hold && !speech) {
      size_t keep = RATE / 3;
      if (recN + 320 > keep) { memmove(rec, rec + 320, (recN - 320) * 2); recN -= 320; }
    }
    if (recN + 320 <= MAXS) { memcpy(rec + recN, chunk, 640); recN += 320; }
    bool full = recN + 320 > MAXS;
    if (hold) { if (full) { hold = false; finish(); } continue; }
    if (speech && (quietMs > 900 || full)) { finish(); continue; }
    if (!speech && millis() > autoUntil) { recOn = false; st = V_IDLE; }
  }
}
void begin() {
  mx = xSemaphoreCreateMutex();
  rec = (int16_t *)ps_malloc(MAXS * 2);
  if (rec) xTaskCreatePinnedToCore(task, "mic", 4096, nullptr, 3, nullptr, 0);
}
bool available() { return rec && Sound::micOk(); }
static void start(bool h) {
  if (!available() || st == V_THINK) return;
  Sound::stopPcm();
  recN = 0; speech = false; hold = h; lvl = 0;
  st = V_LISTEN; recOn = true;
}
void holdStart() { start(true); }
bool holdEnd() {
  if (!hold || st != V_LISTEN) return st == V_THINK;
  hold = false;
  if (!speech) { recOn = false; st = V_IDLE; return false; }
  vTaskDelay(pdMS_TO_TICKS(250));   // the last word
  finish();
  return st == V_THINK;
}
void followUp(uint32_t ms) { if (st == V_IDLE) { autoUntil = millis() + ms; start(false); } }
void cancel() { recOn = false; hold = false; if (st == V_LISTEN) st = V_IDLE; }
VS state() { return st; }
void setState(VS s) { st = s; }
float micLevel() { return lvl; }
bool heardSpeech() { return speech; }
bool pending(uint8_t *&b, size_t &n) {
  xSemaphoreTake(mx, portMAX_DELAY);
  bool r = outBuf != nullptr;
  if (r) { b = outBuf; n = outBytes; outBuf = nullptr; outBytes = 0; }
  xSemaphoreGive(mx);
  return r;
}
void answer(const Answer &a) {
  xSemaphoreTake(mx, portMAX_DELAY);
  if (haveAns && ans.pcm) free(ans.pcm);
  ans = a; haveAns = true;
  xSemaphoreGive(mx);
}
bool take(Answer &a) {
  if (!haveAns) return false;
  xSemaphoreTake(mx, portMAX_DELAY);
  a = ans; ans = Answer(); haveAns = false;
  xSemaphoreGive(mx);
  return true;
}
}  // namespace Voice
