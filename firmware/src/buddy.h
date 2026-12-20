// Pikoro himself: the eyes, his moods, habits and reactions (ported in spirit from the app's simulator).
#pragma once
#include <Arduino.h>
#include "input.h"
#include "state.h"

namespace Buddy {
void begin();
void touch(TouchEv e);
void motion(MotionEv e);
void button(bool down);         // BOOT button held = push to talk
void event(const Event &e);
void update(float dt);          // behaviour, once per frame
void draw();                    // into the frame buffer
void drawSmallEyes(float cx, float cy, float s, float gx, float gy);  // for setup screens
bool flipped();                 // upside down: the screen is turned 180 degrees
bool asleep();
uint8_t wantBrightness();
}
