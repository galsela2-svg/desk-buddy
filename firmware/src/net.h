#pragma once
#include <Arduino.h>
namespace Net {
void begin();                                       // starts the network task on core 0
int improvConnect(const String &ssid, const String &pass);  // 1 ok, 2 failed (blocks up to 30 s)
String localUrl();
}
