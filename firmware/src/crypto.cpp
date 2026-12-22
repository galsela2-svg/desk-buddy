// Small self-contained crypto for the vault key (no dependence on the mbedtls version the Arduino core ships).
// SHA-256 (FIPS 180-4), HMAC (RFC 2104), PBKDF2 (RFC 8018), AES-256 encrypt (FIPS 197), GCM decrypt (SP 800-38D), base64.
#include "crypto.h"
#include <string.h>
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"

namespace Crypto {
/* ---------- SHA-256 ---------- */
static const uint32_t K[64] = {
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2};
static inline uint32_t ror(uint32_t x, int n) { return (x >> n) | (x << (32 - n)); }
static void compress(uint32_t h[8], const uint8_t *p) {
  uint32_t w[64];
  for (int i = 0; i < 16; i++) w[i] = (uint32_t)p[i * 4] << 24 | (uint32_t)p[i * 4 + 1] << 16 | (uint32_t)p[i * 4 + 2] << 8 | p[i * 4 + 3];
  for (int i = 16; i < 64; i++) {
    uint32_t s0 = ror(w[i - 15], 7) ^ ror(w[i - 15], 18) ^ (w[i - 15] >> 3), s1 = ror(w[i - 2], 17) ^ ror(w[i - 2], 19) ^ (w[i - 2] >> 10);
    w[i] = w[i - 16] + s0 + w[i - 7] + s1;
  }
  uint32_t a = h[0], b = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], hh = h[7];
  for (int i = 0; i < 64; i++) {
    uint32_t t1 = hh + (ror(e, 6) ^ ror(e, 11) ^ ror(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i];
    uint32_t t2 = (ror(a, 2) ^ ror(a, 13) ^ ror(a, 22)) + ((a & b) ^ (a & c) ^ (b & c));
    hh = g; g = f; f = e; e = d + t1; d = c; c = b; b = a; a = t1 + t2;
  }
  h[0] += a; h[1] += b; h[2] += c; h[3] += d; h[4] += e; h[5] += f; h[6] += g; h[7] += hh;
}
struct Sha { uint32_t h[8]; uint8_t buf[64]; size_t n; uint64_t len; };
static void shaInit(Sha &s) {
  static const uint32_t H0[8] = {0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19};
  memcpy(s.h, H0, 32); s.n = 0; s.len = 0;
}
static void shaAdd(Sha &s, const uint8_t *d, size_t n) {
  s.len += n;
  while (n) {
    size_t k = 64 - s.n < n ? 64 - s.n : n;
    memcpy(s.buf + s.n, d, k); s.n += k; d += k; n -= k;
    if (s.n == 64) { compress(s.h, s.buf); s.n = 0; }
  }
}
static void shaEnd(Sha &s, uint8_t out[32]) {
  uint64_t bits = s.len * 8;
  uint8_t pad = 0x80, z = 0;
  shaAdd(s, &pad, 1);
  while (s.n != 56) shaAdd(s, &z, 1);
  uint8_t L[8];
  for (int i = 0; i < 8; i++) L[i] = bits >> (56 - i * 8);
  shaAdd(s, L, 8);
  for (int i = 0; i < 8; i++) { out[i * 4] = s.h[i] >> 24; out[i * 4 + 1] = s.h[i] >> 16; out[i * 4 + 2] = s.h[i] >> 8; out[i * 4 + 3] = s.h[i]; }
}
void sha256(const uint8_t *d, size_t n, uint8_t out[32]) { Sha s; shaInit(s); shaAdd(s, d, n); shaEnd(s, out); }

/* ---------- HMAC-SHA256 + PBKDF2 ---------- */
struct Hmac { Sha in, out; };
static void hmacKey(Hmac &m, const uint8_t *key, size_t kn) {
  uint8_t k[64] = {0}, ip[64], op[64];
  if (kn > 64) sha256(key, kn, k); else memcpy(k, key, kn);
  for (int i = 0; i < 64; i++) { ip[i] = k[i] ^ 0x36; op[i] = k[i] ^ 0x5c; }
  shaInit(m.in); shaAdd(m.in, ip, 64);
  shaInit(m.out); shaAdd(m.out, op, 64);
}
static void hmacRun(const Hmac &base, const uint8_t *d, size_t n, uint8_t out[32]) {
  Hmac m = base;
  uint8_t t[32];
  shaAdd(m.in, d, n); shaEnd(m.in, t);
  shaAdd(m.out, t, 32); shaEnd(m.out, out);
}
void hmac256(const uint8_t *key, size_t kn, const uint8_t *d, size_t n, uint8_t out[32]) { Hmac m; hmacKey(m, key, kn); hmacRun(m, d, n, out); }
void pbkdf2(const uint8_t *pw, size_t pn, const uint8_t *salt, size_t sn, uint32_t iters, uint8_t out[32]) {
  Hmac m;
  hmacKey(m, pw, pn);   // the padded key states are reused: two compressions per round instead of four
  uint8_t s1[96], u[32];
  if (sn > 92) sn = 92;
  memcpy(s1, salt, sn);
  s1[sn] = 0; s1[sn + 1] = 0; s1[sn + 2] = 0; s1[sn + 3] = 1;
  hmacRun(m, s1, sn + 4, u);
  memcpy(out, u, 32);
  for (uint32_t i = 1; i < iters; i++) {
    hmacRun(m, u, 32, u);
    for (int j = 0; j < 32; j++) out[j] ^= u[j];
    if ((i & 2047) == 0) vTaskDelay(1);  // let the idle task run, or the task watchdog restarts the board (150000 rounds take seconds)
  }
}

/* ---------- AES-256 (encrypt direction only: GCM needs nothing else) ---------- */
static uint8_t SB[256];
static void sbox() {
  if (SB[0]) return;
  uint8_t p = 1, q = 1;
  do {
    p = p ^ (p << 1) ^ (p & 0x80 ? 0x1B : 0);
    q ^= q << 1; q ^= q << 2; q ^= q << 4; if (q & 0x80) q ^= 0x09;
    uint8_t x = q ^ (q << 1 | q >> 7) ^ (q << 2 | q >> 6) ^ (q << 3 | q >> 5) ^ (q << 4 | q >> 4);
    SB[p] = x ^ 0x63;
  } while (p != 1);
  SB[0] = 0x63;
}
static inline uint8_t xt(uint8_t x) { return (x << 1) ^ (x & 0x80 ? 0x1B : 0); }
struct Aes { uint8_t rk[240]; };
static void aesKey(Aes &a, const uint8_t key[32]) {
  sbox();
  memcpy(a.rk, key, 32);
  uint8_t rc = 1;
  for (int i = 8; i < 60; i++) {
    uint8_t t[4];
    memcpy(t, a.rk + (i - 1) * 4, 4);
    if (i % 8 == 0) { uint8_t x = t[0]; t[0] = SB[t[1]] ^ rc; t[1] = SB[t[2]]; t[2] = SB[t[3]]; t[3] = SB[x]; rc = xt(rc); }
    else if (i % 8 == 4) for (int j = 0; j < 4; j++) t[j] = SB[t[j]];
    for (int j = 0; j < 4; j++) a.rk[i * 4 + j] = a.rk[(i - 8) * 4 + j] ^ t[j];
  }
}
static void aesBlock(const Aes &a, const uint8_t in[16], uint8_t out[16]) {
  uint8_t s[16];
  for (int i = 0; i < 16; i++) s[i] = in[i] ^ a.rk[i];
  for (int r = 1; r <= 14; r++) {
    uint8_t t[16];
    for (int i = 0; i < 16; i++) t[i] = SB[s[(i + 4 * (i % 4)) % 16]];   // sub bytes + shift rows (column-major)
    if (r < 14)
      for (int c = 0; c < 4; c++) {
        uint8_t *m = t + c * 4, a0 = m[0], a1 = m[1], a2 = m[2], a3 = m[3], x = a0 ^ a1 ^ a2 ^ a3;
        m[0] ^= x ^ xt(a0 ^ a1); m[1] ^= x ^ xt(a1 ^ a2); m[2] ^= x ^ xt(a2 ^ a3); m[3] ^= x ^ xt(a3 ^ a0);
      }
    for (int i = 0; i < 16; i++) s[i] = t[i] ^ a.rk[r * 16 + i];
  }
  memcpy(out, s, 16);
}

/* ---------- GCM ---------- */
static void gmul(uint8_t x[16], const uint8_t h[16]) {
  uint8_t z[16] = {0}, v[16];
  memcpy(v, h, 16);
  for (int i = 0; i < 128; i++) {
    if (x[i / 8] & (0x80 >> (i % 8))) for (int j = 0; j < 16; j++) z[j] ^= v[j];
    bool lsb = v[15] & 1;
    for (int j = 15; j > 0; j--) v[j] = (v[j] >> 1) | (v[j - 1] << 7);
    v[0] >>= 1;
    if (lsb) v[0] ^= 0xE1;
  }
  memcpy(x, z, 16);
}
bool gcmDecrypt(const uint8_t key[32], const uint8_t iv[12], const uint8_t *ct, size_t n, const uint8_t tag[16], uint8_t *out) {
  Aes a;
  aesKey(a, key);
  uint8_t H[16] = {0}, J[16], ks[16], S[16] = {0};
  aesBlock(a, H, H);
  memcpy(J, iv, 12); J[12] = 0; J[13] = 0; J[14] = 0; J[15] = 1;
  for (size_t i = 0; i < n; i += 16) {   // GHASH over the ciphertext
    for (size_t j = 0; j < 16 && i + j < n; j++) S[j] ^= ct[i + j];
    gmul(S, H);
  }
  uint64_t bits = (uint64_t)n * 8;
  for (int j = 0; j < 8; j++) S[8 + j] ^= bits >> (56 - j * 8);
  gmul(S, H);
  aesBlock(a, J, ks);
  uint8_t diff = 0;
  for (int j = 0; j < 16; j++) diff |= (S[j] ^ ks[j]) ^ tag[j];
  if (diff) return false;
  uint8_t C[16];
  memcpy(C, J, 16);
  for (size_t i = 0; i < n; i += 16) {
    for (int j = 15; j >= 12; j--) if (++C[j]) break;
    aesBlock(a, C, ks);
    for (size_t j = 0; j < 16 && i + j < n; j++) out[i + j] = ct[i + j] ^ ks[j];
  }
  return true;
}

/* ---------- base64 ---------- */
static const char *B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
size_t b64len(size_t n) { return (n + 2) / 3 * 4; }
size_t b64enc(const uint8_t *d, size_t n, char *out, bool url) {
  size_t o = 0;
  for (size_t i = 0; i < n; i += 3) {
    uint32_t v = d[i] << 16 | (i + 1 < n ? d[i + 1] << 8 : 0) | (i + 2 < n ? d[i + 2] : 0);
    out[o++] = B64[v >> 18 & 63]; out[o++] = B64[v >> 12 & 63];
    out[o++] = i + 1 < n ? B64[v >> 6 & 63] : '=';
    out[o++] = i + 2 < n ? B64[v & 63] : '=';
  }
  if (url) {
    while (o && out[o - 1] == '=') o--;
    for (size_t i = 0; i < o; i++) out[i] = out[i] == '+' ? '-' : out[i] == '/' ? '_' : out[i];
  }
  out[o] = 0;
  return o;
}
size_t b64dec(const char *s, size_t n, uint8_t *out, size_t cap) {   // standard or url-safe, padding optional
  uint32_t v = 0;
  int bits = 0;
  size_t o = 0;
  for (size_t i = 0; i < n; i++) {
    char c = s[i];
    int x = c >= 'A' && c <= 'Z' ? c - 'A' : c >= 'a' && c <= 'z' ? c - 'a' + 26 : c >= '0' && c <= '9' ? c - '0' + 52 : (c == '+' || c == '-') ? 62 : (c == '/' || c == '_') ? 63 : -1;
    if (x < 0) continue;
    v = v << 6 | x; bits += 6;
    if (bits >= 8) { bits -= 8; if (o >= cap) return 0; out[o++] = v >> bits & 255; }
  }
  return o;
}
}  // namespace Crypto
