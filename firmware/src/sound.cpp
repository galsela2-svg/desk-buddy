#include "sound.h"
#include "config.h"
#include <ESP_I2S.h>
#include "es7210.h"
extern "C" {
#include "es8311.h"
}

namespace Sound {
static I2SClass i2s;
static QueueHandle_t q = nullptr;
static volatile int vol = 55;
static volatile bool muted = false;
static const int RATE = 16000;
static bool micReady = false;
struct Clip { int16_t *pcm; size_t n; };
static QueueHandle_t cq = nullptr;
static volatile bool clipStop = false, clipOn = false;
static volatile float lvl = 0;

struct Tone { float f0, f1, ms, amp; uint8_t wave; float vib; };  // wave 0 sine, 1 soft square, 2 noise
static void render(const Tone &t) {
  static int16_t buf[256 * 2];
  int total = (int)(RATE * t.ms / 1000);
  float ph = 0;
  uint32_t rnd = 12345;
  float lp = 0;
  for (int i = 0; i < total;) {
    int n = min(256, total - i);
    for (int k = 0; k < n; k++, i++) {
      float q = (float)i / total;
      float f = t.f0 + (t.f1 - t.f0) * q;
      if (t.vib > 0) f *= 1 + 0.04f * sinf(i * TWO_PI * t.vib / RATE);
      ph += TWO_PI * f / RATE;
      if (ph > TWO_PI) ph -= TWO_PI;
      float env = fminf(1, q * 25) * fminf(1, (1 - q) * 8);  // quick attack, soft release
      float s;
      if (t.wave == 0) s = sinf(ph);
      else if (t.wave == 1) s = tanhf(3 * sinf(ph)) * 0.7f;
      else { rnd = rnd * 1103515245 + 12345; float w = ((rnd >> 16) & 0x7fff) / 16384.f - 1; lp += (w - lp) * 0.08f; s = lp * 3 * (0.6f + 0.4f * sinf(i * TWO_PI * 24 / RATE)); }
      int16_t v = (int16_t)(s * env * t.amp * 9000 * vol / 100);
      buf[k * 2] = buf[k * 2 + 1] = v;
    }
    i2s.write((uint8_t *)buf, n * 4);
  }
}
static void seq(std::initializer_list<Tone> ts) { for (auto &t : ts) render(t); }
static void playClip(const Clip &c) {
  static int16_t buf[256 * 2];
  clipOn = true; clipStop = false;
  float g = 1.4f * vol / 55.f;
  for (size_t i = 0; i < c.n && !clipStop && !muted;) {
    size_t n = min((size_t)256, c.n - i);
    float e = 0;
    for (size_t k = 0; k < n; k++, i++) {
      float f = 1;
      if (i < 160) f = i / 160.f;                       // no click at the start
      if (c.n - i < 320) f = (c.n - i) / 320.f;         // fade out, never a hard cut
      int v = (int)(c.pcm[i] * g * f);
      v = constrain(v, -32767, 32767);
      buf[k * 2] = buf[k * 2 + 1] = (int16_t)v;
      e += (float)v * v;
    }
    lvl = lvl * .6f + .4f * fminf(1, sqrtf(e / n) / 6000.f);
    i2s.write((uint8_t *)buf, n * 4);
  }
  free(c.pcm);
  lvl = 0; clipOn = false;
}
static void task(void *) {
  Snd s;
  Clip c;
  for (;;) {
    if (cq && xQueueReceive(cq, &c, 0) == pdTRUE) { playClip(c); continue; }
    if (xQueueReceive(q, &s, pdMS_TO_TICKS(30)) != pdTRUE) continue;
    if (muted || vol <= 0) continue;
    switch (s) {
      case S_CHIRP: seq({{1400, 2200, 70, .7f, 0, 0}, {2000, 2600, 60, .6f, 0, 0}}); break;
      case S_HAPPY: seq({{900, 1300, 90, .7f, 0, 0}, {1300, 1700, 90, .7f, 0, 0}, {1700, 2300, 120, .7f, 0, 0}}); break;
      case S_PURR: seq({{0, 0, 900, .5f, 2, 0}}); break;
      case S_MEOW: seq({{600, 950, 180, .8f, 1, 6}, {950, 520, 320, .8f, 1, 6}}); break;
      case S_POP: seq({{500, 1800, 45, .8f, 0, 0}}); break;
      case S_YAWN: seq({{700, 420, 700, .6f, 0, 4}}); break;
      case S_SURPRISE: seq({{700, 1900, 160, .8f, 0, 0}}); break;
      case S_BOING: seq({{300, 900, 120, .8f, 0, 12}, {900, 400, 160, .6f, 0, 12}}); break;
      case S_HEART: seq({{1046, 1046, 110, .6f, 0, 0}, {1318, 1318, 110, .6f, 0, 0}, {1568, 1568, 200, .6f, 0, 5}}); break;
      case S_SNEEZE: seq({{900, 1200, 260, .5f, 0, 0}, {0, 0, 140, .9f, 2, 0}}); break;
      case S_DIZZY: seq({{1200, 500, 300, .6f, 0, 9}, {500, 1100, 300, .6f, 0, 9}}); break;
      case S_SAD: seq({{700, 450, 450, .6f, 0, 5}}); break;
    }
    // a short silence so the amplifier does not click
    static int16_t z[256 * 2] = {0};
    i2s.write((uint8_t *)z, sizeof(z));
  }
}
bool begin() {
  pinMode(PIN_PA, OUTPUT);
  digitalWrite(PIN_PA, HIGH);
  i2s.setPins(PIN_I2S_BCLK, PIN_I2S_WS, PIN_I2S_DOUT, PIN_I2S_DIN, PIN_I2S_MCLK);
  if (!i2s.begin(I2S_MODE_STD, RATE, I2S_DATA_BIT_WIDTH_16BIT, I2S_SLOT_MODE_STEREO, I2S_STD_SLOT_BOTH)) return false;
  es8311_handle_t h = es8311_create(0, ES8311_ADDRRES_0);
  if (!h) return false;
  const es8311_clock_config_t clk = {.mclk_inverted = false, .sclk_inverted = false, .mclk_from_mclk_pin = true,
                                     .mclk_frequency = RATE * 256, .sample_frequency = RATE};
  if (es8311_init(h, &clk, ES8311_RESOLUTION_16, ES8311_RESOLUTION_16) != ESP_OK) return false;
  es8311_sample_frequency_config(h, clk.mclk_frequency, clk.sample_frequency);
  es8311_voice_volume_set(h, 75, nullptr);
  micReady = ES7210::begin(30);
  q = xQueueCreate(6, sizeof(Snd));
  cq = xQueueCreate(2, sizeof(Clip));
  xTaskCreatePinnedToCore(task, "snd", 4096, nullptr, 2, nullptr, 0);
  return true;
}
void play(Snd s) { if (q && !muted && !clipOn) xQueueSend(q, &s, 0); }
void playPcm(int16_t *pcm, size_t n) {
  Clip c = {pcm, n};
  if (!cq || muted || xQueueSend(cq, &c, 0) != pdTRUE) { free(pcm); return; }
  clipOn = true;
}
void stopPcm() { clipStop = true; Clip c; while (cq && xQueueReceive(cq, &c, 0) == pdTRUE) free(c.pcm); }
bool talking() { return clipOn; }
float level() { return lvl; }
bool micOk() { return micReady; }
bool mic(int16_t *out, size_t n) {
  if (!micReady) return false;
  static int16_t st[512 * 2];
  static int side = -1;                     // which channel has the voice: picked once from the first second
  static float eL = 0, eR = 0;
  static uint32_t seen = 0;
  for (size_t i = 0; i < n;) {
    size_t k = min((size_t)512, n - i);
    size_t got = i2s.readBytes((char *)st, k * 4);
    if (got < k * 4) return false;
    for (size_t j = 0; j < k; j++) {
      int16_t l = st[j * 2], r = st[j * 2 + 1];
      if (side < 0) { eL += fabsf(l); eR += fabsf(r); if (++seen > RATE) side = eR > eL * 1.5f ? 1 : 0; }
      out[i + j] = side == 1 ? r : side == 0 ? l : (int16_t)((l + r) / 2);
    }
    i += k;
  }
  return true;
}
void volume(int v) { vol = constrain(v, 0, 100); }
void mute(bool m) { muted = m; }
}  // namespace Sound
