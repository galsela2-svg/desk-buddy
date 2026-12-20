// ES7210 microphone ADC on the Waveshare board (the two microphones). Register setup follows Espressif's
// es7210 driver (esp-bsp components/es7210, Apache-2.0), written here for Arduino's Wire.
#pragma once
#include <Arduino.h>
namespace ES7210 {
bool begin(int gainDb = 30);   // after Wire.begin; MCLK 4.096 MHz, 16 kHz, I2S 16 bit (two mics on one data line, left/right)
void gain(int db);             // 0..37 dB in 3 dB steps
}
