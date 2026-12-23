// Shared state between the screen (core 1) and the network task (core 0).
#pragma once
#include <Arduino.h>

// Settings that come from the owner's phone app (docs coll 'prof', buddyCfg1). Defaults = the app's defaults.
struct Cfg {
  String name = "פיקורו";
  String ownerName = "";
  char ownerG = 'm';
  uint16_t eye = 0x9F9C;      // #9ff3e1
  uint16_t ring = 0xFE89;     // #ffd34d, message ring
  bool sound = true;
  int volume = 55;
  int quietFrom = 22 * 60, quietTo = 8 * 60;   // minutes of the day
  int workFrom = 9 * 60, workTo = 18 * 60;
  int sleepAfter = 30;                         // minutes without anyone before it dozes off
  uint32_t ver = 0;                            // bumps on every change
};

enum EvType : uint8_t { E_MSG, E_HEART, E_HUG, E_POOP, E_FIVE, E_VISIT, E_PAT, E_FACE, E_IMG, E_FOOD, E_VOICE, E_INVITE, E_SENT };
struct Event {
  EvType type;
  String text;      // message text (E_MSG, E_FOOD)
  String name;      // sender's name
  String from;      // sender's uid
  uint16_t color;   // sender's colour (ring)
};

enum NetState : uint8_t { N_BOOT, N_SETUP_AP, N_CONNECTING, N_ONLINE };

namespace St {
extern volatile NetState net;
extern volatile bool paired, timeOk, updating, updateReady;
extern volatile int updatePct;
extern String apName, ip, pairMsg, wifiMsg;  // wifiMsg: why Wi-Fi failed, shown on screen
extern Cfg cfg;
extern SemaphoreHandle_t lock;          // guards cfg + strings above
void push(const Event &e);              // network task -> screen
bool pop(Event &e);                     // screen side
// screen -> network task requests
void sendHeart(const String &toUid);    // "" = everyone
extern volatile bool wantUpdate;        // screen says: now is a good moment to update
}
