// Talking with Pikoro on the device: hold a finger on him (or the BOOT button) and speak. The question goes to
// Pikoro's brain on the home server (brain/pikoro_brain.py, Gemini + all the connections, web search included),
// which answers with text and speech. After he answers he keeps listening a few seconds for a follow-up.
#pragma once
#include <Arduino.h>
namespace Voice {
enum VS : uint8_t { V_IDLE, V_LISTEN, V_THINK, V_TALK };
struct Answer {
  bool ok = false;
  String say, heard, mood, acts, found;   // found: web search findings to read on the screen after the answer   // acts: buddy actions the brain asked this screen to do, comma separated
  int16_t *pcm = nullptr;          // speech (16 kHz mono) or null = captions only; whoever takes it frees it
  size_t n = 0;
};
void begin();
bool available();                  // microphones work
void holdStart();                  // finger / button down: start listening
bool holdEnd();                    // released: true = he heard speech and is thinking; false = nothing was said
void followUp(uint32_t ms = 6000); // listen hands-free for a follow-up (stops by itself in silence)
void cancel();
VS state();
void setState(VS s);
float micLevel();                  // 0..1 while listening
bool heardSpeech();                // speech started in this listen
bool take(Answer &a);              // screen side: an answer arrived
// network side
bool pending(uint8_t *&adpcm, size_t &bytes);   // a recorded question waiting to be sent (the net task frees it)
void answer(const Answer &a);
}
