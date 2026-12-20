// Self-contained SHA-256 / HMAC / PBKDF2 / AES-256-GCM (decrypt) / base64 for the buddy's vault key.
#pragma once
#include <Arduino.h>
namespace Crypto {
void sha256(const uint8_t *d, size_t n, uint8_t out[32]);
void hmac256(const uint8_t *key, size_t kn, const uint8_t *d, size_t n, uint8_t out[32]);
void pbkdf2(const uint8_t *pw, size_t pn, const uint8_t *salt, size_t sn, uint32_t iters, uint8_t out[32]);
bool gcmDecrypt(const uint8_t key[32], const uint8_t iv[12], const uint8_t *ct, size_t n, const uint8_t tag[16], uint8_t *out);
size_t b64len(size_t n);                                           // encoded length without the 0 byte
size_t b64enc(const uint8_t *d, size_t n, char *out, bool url);    // out needs b64len(n)+1
size_t b64dec(const char *s, size_t n, uint8_t *out, size_t cap);  // 0 = too small
}
