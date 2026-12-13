// Small anti-aliased renderer into a 466x466 RGB565 frame buffer in PSRAM, plus Hebrew text.
#pragma once
#include <Arduino.h>
#include "font.h"

namespace G {
extern uint16_t *fb;
bool begin();                       // display + frame buffer
void flush();                       // frame buffer -> screen
void brightness(uint8_t b);         // 0..255
void clear(uint16_t c = 0);

inline uint16_t rgb(uint8_t r, uint8_t g, uint8_t b) { return ((r & 0xF8) << 8) | ((g & 0xFC) << 3) | (b >> 3); }
uint16_t hex(const char *s, uint16_t dflt);          // "#9ff3e1" -> RGB565
uint16_t mix(uint16_t a, uint16_t b, uint8_t t);     // t=0 -> a, 255 -> b
uint16_t dim(uint16_t c, uint8_t k);                 // scale brightness by k/255

void plot(int x, int y, uint16_t c, uint8_t a);      // alpha blend one pixel
void rect(int x, int y, int w, int h, uint16_t c);   // solid
void circle(float cx, float cy, float r, uint16_t c, uint8_t a = 255);
void ring(float cx, float cy, float r0, float r1, uint16_t c, uint8_t a = 255, bool soft = false);
void arc(float cx, float cy, float R, float a0, float a1, float th, uint16_t c, uint8_t a = 255);  // angles in radians, 0 = right, clockwise
void capsule(float x0, float y0, float x1, float y1, float th, uint16_t c, uint8_t a = 255);
void heart(float cx, float cy, float s, uint16_t c, uint8_t a = 255);

// Text: UTF-8, Hebrew shown right-to-left, numbers and English left-to-right.
int textW(const char *utf8, const Font &f);
void text(const char *utf8, int cx, int y, const Font &f, uint16_t c, uint8_t a = 255);   // centred on cx, y = top
// Word-wraps into lines no wider than maxW (and the circle at that height). Returns lines used.
int wrap(const char *utf8, const Font &f, int maxW, String *out, int maxLines);
}
