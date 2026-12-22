// Live picture from the phone: a page (on the phone or a computer on the same Wi-Fi) draws Pikoro exactly like the app,
// sends JPEG frames over a WebSocket (port 81), and the board only shows them and sends touches back.
#pragma once
#include <Arduino.h>
#include "input.h"
namespace Live {
void begin();                 // starts the receiving task (core 0)
bool active();                // a frame arrived in the last 1.5 s
bool show();                  // call every loop on core 1: decodes a waiting frame into the frame buffer; true if it did
void touch(TouchEv e);        // send a touch back to the page
void localFrame();            // count a frame the board drew itself (for the fps readout)
String stats();               // "fps=..;dec=..;fl=..;kb=..;loc=.."
const char *page();           // the test page served at /stream
}
