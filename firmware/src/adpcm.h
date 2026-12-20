// IMA ADPCM (4 bits a sample), so a voice question or answer is a quarter of the size on the way to the brain
// and back. Low nibble first, predictor and step index start at 0. Same code in brain/speech.py.
#pragma once
#include <Arduino.h>
namespace Adpcm {
void encode(const int16_t *in, size_t n, uint8_t *out);        // out: (n+1)/2 bytes
void decode(const uint8_t *in, size_t bytes, int16_t *out);    // out: bytes*2 samples
}
