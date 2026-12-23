#include "gfx.h"
#include "config.h"
#include <Arduino_GFX_Library.h>
#include <vector>

namespace G {
uint16_t *fb = nullptr;
static Arduino_DataBus *bus = nullptr;
static Arduino_CO5300 *lcd = nullptr;

bool begin() {
  bus = new Arduino_ESP32QSPI(PIN_LCD_CS, PIN_LCD_SCK, PIN_LCD_D0, PIN_LCD_D1, PIN_LCD_D2, PIN_LCD_D3);
  lcd = new Arduino_CO5300(bus, PIN_LCD_RST, 0, SCR, SCR, 6, 0, 0, 0);
  if (!lcd->begin()) return false;
  lcd->fillScreen(0);
  lcd->setBrightness(200);
  fb = (uint16_t *)heap_caps_malloc(SCR * SCR * 2, MALLOC_CAP_SPIRAM | MALLOC_CAP_8BIT);
  if (!fb) return false;
  clear();
  return true;
}
#if ROT90
static uint16_t *rb = nullptr;  // turned copy of the frame
void flush() {
  if (!rb) rb = (uint16_t *)heap_caps_malloc(SCR * SCR * 2, MALLOC_CAP_SPIRAM | MALLOC_CAP_8BIT);
  if (!rb) { lcd->draw16bitRGBBitmap(0, 0, fb, SCR, SCR); return; }
  // view (x,y) -> panel (SCR-1-y, x), in 16x16 tiles so PSRAM reads stay in cache
  for (int by = 0; by < SCR; by += 16)
    for (int bx = 0; bx < SCR; bx += 16) {
      int ey = min(by + 16, SCR), ex = min(bx + 16, SCR);
      for (int y = by; y < ey; y++) {
        const uint16_t *src = fb + y * SCR;
        int px = SCR - 1 - y;
        for (int x = bx; x < ex; x++) rb[x * SCR + px] = src[x];
      }
    }
  lcd->draw16bitRGBBitmap(0, 0, rb, SCR, SCR);
}
#else
void flush() { lcd->draw16bitRGBBitmap(0, 0, fb, SCR, SCR); }
#endif
void brightness(uint8_t b) {
  static int last = -1;
  if (b == last) return;
  last = b;
  lcd->setBrightness(b);
}
void clear(uint16_t c) {
  if (c == 0) { memset(fb, 0, SCR * SCR * 2); return; }
  for (int i = 0; i < SCR * SCR; i++) fb[i] = c;
}

uint16_t hex(const char *s, uint16_t d) {
  if (!s || s[0] != '#' || strlen(s) < 7) return d;
  long v = strtol(s + 1, nullptr, 16);
  return rgb((v >> 16) & 255, (v >> 8) & 255, v & 255);
}
uint16_t mix(uint16_t a, uint16_t b, uint8_t t) {
  if (t == 0) return a;
  if (t == 255) return b;
  int ar = a >> 11, ag = (a >> 5) & 63, ab = a & 31, br = b >> 11, bg = (b >> 5) & 63, bb = b & 31;
  int r = ar + (((br - ar) * t) >> 8), g = ag + (((bg - ag) * t) >> 8), bl = ab + (((bb - ab) * t) >> 8);
  return (r << 11) | (g << 5) | bl;
}
uint16_t dim(uint16_t c, uint8_t k) { return mix(0, c, k); }
void plot(int x, int y, uint16_t c, uint8_t a) {
  if ((unsigned)x >= SCR || (unsigned)y >= SCR || !a) return;
  uint16_t &p = fb[y * SCR + x];
  p = (a == 255) ? c : mix(p, c, a);
}
void rect(int x, int y, int w, int h, uint16_t c) {
  int x0 = max(0, x), y0 = max(0, y), x1 = min(SCR, x + w), y1 = min(SCR, y + h);
  for (int yy = y0; yy < y1; yy++) for (int xx = x0; xx < x1; xx++) fb[yy * SCR + xx] = c;
}
static inline uint8_t cov(float d, uint8_t a) {  // d = signed distance (negative inside)
  float k = 0.5f - d;
  if (k <= 0) return 0;
  if (k >= 1) return a;
  return (uint8_t)(k * a);
}
#define BOX(x0, y0, x1, y1)                                   \
  int X0 = max(0, (int)floorf(x0)), Y0 = max(0, (int)floorf(y0)); \
  int X1 = min(SCR - 1, (int)ceilf(x1)), Y1 = min(SCR - 1, (int)ceilf(y1));

void circle(float cx, float cy, float r, uint16_t c, uint8_t a) {
  if (r <= 0) return;
  BOX(cx - r - 1, cy - r - 1, cx + r + 1, cy + r + 1)
  for (int y = Y0; y <= Y1; y++) {
    float dy = y + .5f - cy;
    for (int x = X0; x <= X1; x++) {
      float dx = x + .5f - cx;
      plot(x, y, c, cov(sqrtf(dx * dx + dy * dy) - r, a));
    }
  }
}
void ring(float cx, float cy, float r0, float r1, uint16_t c, uint8_t a, bool soft) {
  BOX(cx - r1 - 1, cy - r1 - 1, cx + r1 + 1, cy + r1 + 1)
  float mid = (r0 + r1) / 2, hw = (r1 - r0) / 2;
  for (int y = Y0; y <= Y1; y++) {
    float dy = y + .5f - cy;
    for (int x = X0; x <= X1; x++) {
      float dx = x + .5f - cx, d = sqrtf(dx * dx + dy * dy);
      if (d < r0 - 1 || d > r1 + 1) continue;
      if (soft) {  // glow: brightest at the outer edge, fading inwards
        float t = (d - r0) / (r1 - r0);
        if (t < 0 || t > 1.02f) continue;
        t = t > 1 ? 1 : t;
        plot(x, y, c, (uint8_t)(a * t * t));
      } else plot(x, y, c, cov(fabsf(d - mid) - hw, a));
    }
  }
}
static float angNorm(float a) { while (a < 0) a += TWO_PI; while (a >= TWO_PI) a -= TWO_PI; return a; }
void arc(float cx, float cy, float R, float a0, float a1, float th, uint16_t c, uint8_t a) {
  if (a1 - a0 >= TWO_PI - 0.01f) { ring(cx, cy, R - th / 2, R + th / 2, c, a); return; }
  float span = a1 - a0, s0 = angNorm(a0);
  float r = R + th / 2 + 1;
  BOX(cx - r, cy - r, cx + r, cy + r)
  float ex0 = cx + cosf(a0) * R, ey0 = cy + sinf(a0) * R, ex1 = cx + cosf(a1) * R, ey1 = cy + sinf(a1) * R;
  for (int y = Y0; y <= Y1; y++) {
    float dy = y + .5f - cy;
    for (int x = X0; x <= X1; x++) {
      float dx = x + .5f - cx, d = sqrtf(dx * dx + dy * dy);
      if (fabsf(d - R) > th / 2 + 1) continue;
      float an = angNorm(atan2f(dy, dx) - s0), dist;
      if (an <= span) dist = fabsf(d - R) - th / 2;
      else {  // round caps
        float px = x + .5f, py = y + .5f;
        float d0 = sqrtf((px - ex0) * (px - ex0) + (py - ey0) * (py - ey0));
        float d1 = sqrtf((px - ex1) * (px - ex1) + (py - ey1) * (py - ey1));
        dist = fminf(d0, d1) - th / 2;
      }
      plot(x, y, c, cov(dist, a));
    }
  }
}
void capsule(float x0, float y0, float x1, float y1, float th, uint16_t c, uint8_t a) {
  float r = th / 2;
  BOX(fminf(x0, x1) - r - 1, fminf(y0, y1) - r - 1, fmaxf(x0, x1) + r + 1, fmaxf(y0, y1) + r + 1)
  float vx = x1 - x0, vy = y1 - y0, L2 = vx * vx + vy * vy;
  for (int y = Y0; y <= Y1; y++)
    for (int x = X0; x <= X1; x++) {
      float px = x + .5f - x0, py = y + .5f - y0;
      float t = L2 > 0 ? fmaxf(0, fminf(1, (px * vx + py * vy) / L2)) : 0;
      float ddx = px - vx * t, ddy = py - vy * t;
      plot(x, y, c, cov(sqrtf(ddx * ddx + ddy * ddy) - r, a));
    }
}
void heart(float cx, float cy, float s, uint16_t c, uint8_t a) {
  // implicit heart, 2x2 supersampled
  BOX(cx - s, cy - s, cx + s, cy + s)
  for (int y = Y0; y <= Y1; y++)
    for (int x = X0; x <= X1; x++) {
      int n = 0;
      for (int k = 0; k < 4; k++) {
        float u = (x + .25f + .5f * (k & 1) - cx) / (s * .62f), v = -(y + .25f + .5f * (k >> 1) - cy) / (s * .62f) + .15f;
        float q = u * u + v * v - 1;
        if (q * q * q - u * u * v * v * v <= 0) n++;
      }
      if (n) plot(x, y, c, (uint8_t)(a * n / 4));
    }
}

/* ---------------- text ---------------- */
static std::vector<uint16_t> decode(const char *s) {
  std::vector<uint16_t> v;
  const uint8_t *p = (const uint8_t *)s;
  while (*p) {
    uint32_t c = *p++;
    if (c >= 0xF0) { c = 0xFFFD; for (int i = 0; i < 3 && *p; i++) p++; }
    else if (c >= 0xE0) { uint32_t c1 = *p ? *p++ & 63 : 0, c2 = *p ? *p++ & 63 : 0; c = ((c & 15) << 12) | (c1 << 6) | c2; }
    else if (c >= 0xC0) { uint32_t c1 = *p ? *p++ & 63 : 0; c = ((c & 31) << 6) | c1; }
    if (c >= 0x0591 && c <= 0x05C7) continue;  // Hebrew vowel points: dropped
    if (c == 0x200E || c == 0x200F) continue;   // direction marks
    v.push_back((uint16_t)(c > 0xFFFF ? 0xFFFD : c));
  }
  return v;
}
static const Glyph *glyph(const Font &f, uint16_t cp) {
  int lo = 0, hi = f.n - 1;
  while (lo <= hi) {
    int m = (lo + hi) / 2;
    if (f.g[m].cp == cp) return &f.g[m];
    if (f.g[m].cp < cp) lo = m + 1; else hi = m - 1;
  }
  return nullptr;
}
static const Glyph *glyphOr(const Font &f, uint16_t cp) {
  const Glyph *g = glyph(f, cp);
  if (!g) g = glyph(f, cp == 0x05F3 ? '\'' : cp == 0x05F4 ? '"' : '?');
  return g;
}
static bool isHeb(uint16_t c) { return c >= 0x0590 && c <= 0x05FF; }
static bool isLtr(uint16_t c) { return (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9'); }
static uint16_t mirror(uint16_t c) {
  switch (c) { case '(': return ')'; case ')': return '('; case '[': return ']'; case ']': return '[';
    case '<': return '>'; case '>': return '<'; case '{': return '}'; case '}': return '{'; }
  return c;
}
// logical -> visual (left to right) for one line
static std::vector<uint16_t> visual(const std::vector<uint16_t> &L) {
  bool anyHeb = false;
  for (auto c : L) if (isHeb(c)) { anyHeb = true; break; }
  if (!anyHeb) return L;
  int n = L.size();
  std::vector<uint8_t> ltr(n, 0);
  for (int i = 0; i < n; i++) ltr[i] = isLtr(L[i]);
  // neutrals between two LTR characters join the LTR run ("12:30", "Hello world")
  for (int i = 0; i < n; i++) {
    if (ltr[i] || isHeb(L[i])) continue;
    int a = i - 1; while (a >= 0 && !ltr[a] && !isHeb(L[a])) a--;
    int b = i + 1; while (b < n && !ltr[b] && !isHeb(L[b])) b++;
    if (a >= 0 && b < n && ltr[a] && ltr[b]) ltr[i] = 1;
  }
  std::vector<uint16_t> out;
  out.reserve(n);
  int i = n - 1;
  while (i >= 0) {
    if (ltr[i]) {
      int j = i; while (j >= 0 && ltr[j]) j--;
      for (int k = j + 1; k <= i; k++) out.push_back(L[k]);
      i = j;
    } else out.push_back(mirror(L[i--]));
  }
  return out;
}
static int widthOf(const std::vector<uint16_t> &v, const Font &f) {
  int w = 0;
  for (auto c : v) { const Glyph *g = glyphOr(f, c); if (g) w += g->adv; }
  return w;
}
int textW(const char *s, const Font &f) { return widthOf(decode(s), f); }
void text(const char *s, int cx, int y, const Font &f, uint16_t col, uint8_t a) {
  auto v = visual(decode(s));
  int x = cx - widthOf(v, f) / 2;
  for (auto cp : v) {
    const Glyph *g = glyphOr(f, cp);
    if (!g) continue;
    const uint8_t *bm = f.bm + g->off;
    int bw = (g->w + 1) / 2;
    for (int yy = 0; yy < g->h; yy++)
      for (int xx = 0; xx < g->w; xx++) {
        uint8_t b = bm[yy * bw + xx / 2];
        uint8_t v4 = (xx & 1) ? (b & 15) : (b >> 4);
        if (v4) plot(x + g->xo + xx, y + g->yo + yy, col, (uint8_t)((v4 * 17 * a) / 255));
      }
    x += g->adv;
  }
}
static String enc(const std::vector<uint16_t> &v, int a, int b) {
  String s;
  for (int i = a; i < b; i++) {
    uint16_t c = v[i];
    if (c < 0x80) s += (char)c;
    else if (c < 0x800) { s += (char)(0xC0 | (c >> 6)); s += (char)(0x80 | (c & 63)); }
    else { s += (char)(0xE0 | (c >> 12)); s += (char)(0x80 | ((c >> 6) & 63)); s += (char)(0x80 | (c & 63)); }
  }
  return s;
}
int wrap(const char *s, const Font &f, int maxW, String *out, int maxLines) {
  auto v = decode(s);
  int n = v.size(), start = 0, lines = 0;
  while (start < n && lines < maxLines) {
    while (start < n && v[start] == ' ') start++;
    if (start >= n) break;
    int w = 0, lastSpace = -1, i = start;
    for (; i < n; i++) {
      if (v[i] == '\n') break;
      const Glyph *g = glyphOr(f, v[i]);
      int gw = g ? g->adv : 0;
      if (w + gw > maxW && i > start) break;
      if (v[i] == ' ') lastSpace = i;
      w += gw;
    }
    int end = i;
    if (i < n && v[i] != '\n' && lastSpace > start) end = lastSpace;
    out[lines++] = enc(v, start, end);
    start = (end < n && (v[end] == '\n' || v[end] == ' ')) ? end + 1 : end;
  }
  if (start < n && lines == maxLines && lines > 0) out[lines - 1] += "…";
  return lines;
}
}  // namespace G
