// Improv Wi-Fi over the USB cable: right after installing from the site's flash page (ESP Web Tools),
// the page asks for the Wi-Fi name + password and sends them here. Spec: https://www.improv-wifi.com/serial/
#include <Arduino.h>
#include <WiFi.h>
#include "net.h"
#include "config.h"
#include "state.h"
#include "stream.h"

namespace Improv {
static void send(uint8_t type, const uint8_t *d, uint8_t n) {
  uint8_t h[9] = {'I', 'M', 'P', 'R', 'O', 'V', 1, type, n};
  uint8_t sum = 0;
  for (auto b : h) sum += b;
  for (int i = 0; i < n; i++) sum += d[i];
  Serial.write(h, 9);
  if (n) Serial.write(d, n);
  Serial.write(sum);
  Serial.write('\n');
  Serial.flush();
}
static void state(uint8_t s) { send(0x01, &s, 1); }
static void error(uint8_t e) { send(0x02, &e, 1); }
static void result(uint8_t cmd, std::initializer_list<String> strs) {
  uint8_t b[200];
  int n = 2;
  for (auto &s : strs) { int L = min((int)s.length(), 60); if (n + 1 + L > 200) break; b[n++] = L; memcpy(b + n, s.c_str(), L); n += L; }
  b[0] = cmd; b[1] = n - 2;
  send(0x04, b, n);
}
static void handle(uint8_t type, const uint8_t *d, uint8_t n) {
  if (type != 0x03 || n < 2) return;
  uint8_t cmd = d[0];
  const uint8_t *a = d + 2;
  switch (cmd) {
    case 0x01: {  // send Wi-Fi settings
      uint8_t sl = a[0];
      String ssid((const char *)a + 1, sl);
      uint8_t pl = a[1 + sl];
      String pass((const char *)a + 2 + sl, pl);
      state(0x03);  // provisioning
      if (Net::improvConnect(ssid, pass) == 1) { state(0x04); result(0x01, {Net::localUrl()}); }
      else { error(0x03); state(0x02); }
      break;
    }
    case 0x02: state(WiFi.isConnected() ? 0x04 : 0x02); if (WiFi.isConnected()) result(0x02, {Net::localUrl()}); break;
    case 0x03: result(0x03, {"Pikoro", FW_VERSION, "ESP32-S3", "Pikoro"}); break;
    case 0x04: {  // scan
      int k = WiFi.scanNetworks();
      for (int i = 0; i < k; i++) if (WiFi.SSID(i).length()) result(0x04, {WiFi.SSID(i), String(WiFi.RSSI(i)), WiFi.encryptionType(i) == WIFI_AUTH_OPEN ? "NO" : "YES"});
      WiFi.scanDelete();
      result(0x04, {});
      break;
    }
    default: error(0x02);
  }
}
// Plain text lines from the flash page: "PAIR <code>" and "STATUS" (answers start with "PIKORO:")
static void line(String l) {
  l.trim();
  if (l.startsWith("PAIR ")) {
    String code = l.substring(5);
    code.trim();
    Serial.println("PIKORO:WAIT");
    int r = Net::serialPair(code);
    const char *T[] = {"OK", "BAD", "NET", "GROUP", "CODE"};
    Serial.println(String("PIKORO:PAIR:") + (r == -1 ? "NOWIFI" : r == -2 ? "TIMEOUT" : T[r]));
    if (r > 0) { xSemaphoreTake(St::lock, portMAX_DELAY); String m = St::pairMsg; xSemaphoreGive(St::lock); Serial.println("PIKORO:MSG:" + m); }
  } else if (l == "STATUS") {
    Serial.println(String("PIKORO:STATUS:wifi=") + (WiFi.isConnected() ? WiFi.SSID() : String("-")) + ";ip=" + WiFi.localIP().toString() +
                   ";paired=" + (St::paired ? "1" : "0") + ";ver=" FW_VERSION ";" + Live::stats());
  }
}
static void task(void *) {
  uint8_t buf[256];
  int pos = 0;
  String ln;
  int mpos = 0;  // matching "PKF1", a picture frame over the cable
  for (;;) {
    Live::usbPump();
    while (Serial.available()) {
      uint8_t c = Serial.read();
      if (c == "PKF1"[mpos]) {
        if (++mpos == 4) {
          mpos = 0;
          uint8_t lb[4];
          if (Serial.readBytes(lb, 4) != 4) continue;
          size_t len = lb[0] | lb[1] << 8 | lb[2] << 16 | (size_t)lb[3] << 24, max, got = 0;
          uint8_t *b = Live::usbBuf(max);
          if (!b || len == 0 || len > max) continue;
          while (got < len) { size_t r = Serial.readBytes(b + got, len - got); if (!r) break; got += r; }
          if (got == len) Live::usbFrame(len);
          ln = "";
          pos = 0;
          continue;
        }
      } else mpos = (c == 'P') ? 1 : 0;
      if (c == '\n' || c == '\r') { if (ln.length() > 3 && !ln.startsWith("IMPROV")) line(ln); ln = ""; }
      else if (ln.length() < 120) ln += (char)c;
      if (pos < 6) { if (c == "IMPROV"[pos]) buf[pos++] = c; else pos = (c == 'I') ? (buf[0] = c, 1) : 0; continue; }
      buf[pos++] = c;
      if (pos >= 9 && pos == 9 + buf[8] + 1) {
        uint8_t sum = 0;
        for (int i = 0; i < pos - 1; i++) sum += buf[i];
        if (sum == buf[pos - 1] && buf[6] == 1) handle(buf[7], buf + 9, buf[8]);
        pos = 0;
      }
      if (pos >= (int)sizeof(buf)) pos = 0;
    }
    delay(Live::active() ? 1 : 10);
  }
}
void begin() { Serial.setTimeout(500); xTaskCreatePinnedToCore(task, "improv", 6144, nullptr, 1, nullptr, 0); }
}
