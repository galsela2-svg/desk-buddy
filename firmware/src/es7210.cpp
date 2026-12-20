// ES7210 microphone ADC. Register values from Espressif's es7210 driver (esp-bsp, Apache-2.0):
// Copyright 2022 Espressif Systems (Shanghai) CO LTD, SPDX-License-Identifier: Apache-2.0
#include "es7210.h"
#include <Wire.h>

namespace ES7210 {
static uint8_t A = 0;
static bool w(uint8_t r, uint8_t v) {
  Wire.beginTransmission(A);
  Wire.write(r);
  Wire.write(v);
  return Wire.endTransmission() == 0;
}
void gain(int db) {
  if (!A) return;
  uint8_t g = (uint8_t)constrain(db / 3, 0, 12) | 0x10;   // 0 = 0 dB ... 10 = 30 dB, 12 = 37.5 dB
  for (uint8_t r = 0x43; r <= 0x46; r++) w(r, g);
}
bool begin(int gainDb) {
  for (uint8_t a = 0x40; a <= 0x43 && !A; a++) {   // AD0/AD1 straps pick one of four addresses
    Wire.beginTransmission(a);
    if (Wire.endTransmission() == 0) A = a;
  }
  if (!A) return false;
  bool ok = w(0x00, 0xFF) && w(0x00, 0x32);        // software reset
  w(0x09, 0x30); w(0x0A, 0x30);                    // power-up timing
  w(0x23, 0x2A); w(0x22, 0x0A); w(0x21, 0x2A); w(0x20, 0x0A);  // high-pass filters
  w(0x11, 0x60); w(0x12, 0x00);                    // standard I2S, 16 bit, no TDM
  w(0x40, 0xC3);                                   // analog power, VMID
  w(0x41, 0x70); w(0x42, 0x70);                    // mic bias 2.87 V
  gain(gainDb);
  for (uint8_t r = 0x47; r <= 0x4A; r++) w(r, 0x08);  // mic 1-4 power
  // 16 kHz from MCLK 4.096 MHz (table row 4096000/16000): osr 0x20, adc_div 1, doubler 1, dll 1, lrck 0x0100
  w(0x07, 0x20); w(0x02, 0x01 | (1 << 6) | (1 << 7)); w(0x04, 0x01); w(0x05, 0x00);
  w(0x06, 0x04);                                   // DLL power down
  w(0x4B, 0x0F); w(0x4C, 0x0F);                    // mic bias, ADC and PGA on
  w(0x00, 0x71); w(0x00, 0x41);                    // enable
  return ok;
}
}  // namespace ES7210
