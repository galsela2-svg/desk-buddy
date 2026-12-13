// Little creature sounds through the ES8311 codec and the speaker (synthesised, no files).
#pragma once
#include <Arduino.h>
enum Snd : uint8_t { S_CHIRP, S_HAPPY, S_PURR, S_MEOW, S_POP, S_YAWN, S_SURPRISE, S_BOING, S_HEART, S_SNEEZE, S_DIZZY, S_SAD };
namespace Sound {
bool begin();                 // after Wire.begin
void play(Snd s);             // queued, never blocks
void volume(int v);           // 0..100
void mute(bool m);
}
