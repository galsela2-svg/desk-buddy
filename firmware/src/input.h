// Touch gestures, motion (QMI8658) and the optional presence radar.
#pragma once
#include <Arduino.h>
enum TouchEv : uint8_t { T_NONE, T_TAP, T_DOUBLE, T_LONG, T_SWIPE_L, T_SWIPE_R, T_SWIPE_U, T_SWIPE_D, T_RUB, T_RELEASE };
enum MotionEv : uint8_t { M_NONE, M_SHAKE, M_FLIP, M_UNFLIP, M_BUMP };
namespace In {
bool begin();                 // after Wire.begin
TouchEv touch();              // call every frame
extern bool down;             // a finger is on the screen
extern int tx, ty;            // where (screen pixels), tap position for T_TAP
MotionEv motion();            // call every frame
extern float tiltX, tiltY;    // -1..1 lean relative to the resting position
bool presenceKnown();         // radar wired and ever saw someone
bool present();
}
