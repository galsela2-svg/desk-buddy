#pragma once
#include <Arduino.h>
namespace Net {
void begin();                                       // starts the network task on core 0
int improvConnect(const String &ssid, const String &pass);  // 1 ok, 2 failed (blocks up to 30 s)
String localUrl();
int serialPair(const String &code);  // 0 ok, 1 bad code, 2 server, 3 group, 4 wrong/expired code, -1 no Wi-Fi, -2 timeout
}
