// Anti-aliased bitmap fonts (4 bits per pixel), made by tools/make_font.py.
#pragma once
#include <stdint.h>
struct Glyph { uint16_t cp; uint32_t off; uint8_t w, h; int8_t xo, yo; uint8_t adv; };
struct Font { const Glyph *g; uint16_t n; const uint8_t *bm; uint8_t lineH, ascent; };
