// Little creature sounds through the ES8311 codec and the speaker (synthesised, no files).
#pragma once
#include <Arduino.h>
enum Snd : uint8_t { S_CHIRP, S_HAPPY, S_PURR, S_MEOW, S_POP, S_YAWN, S_SURPRISE, S_BOING, S_HEART, S_SNEEZE, S_DIZZY, S_SAD };
namespace Sound {
bool begin();                 // after Wire.begin
void play(Snd s);             // queued, never blocks
void volume(int v);           // 0..100
void mute(bool m);
// Speech: a whole answer (16 kHz mono, in PSRAM). Sound owns the buffer and frees it when done.
void playPcm(int16_t *pcm, size_t n);
void stopPcm();               // hush: stop the answer now
bool talking();               // an answer is playing
float level();                // loudness of what is playing now, 0..1 (eyes bounce with it)
// Microphones (ES7210): blocking read of n mono samples at 16 kHz. false = no microphone.
bool micOk();
bool mic(int16_t *out, size_t n);
}
