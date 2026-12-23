// Pikoro firmware: board pins and fixed settings.
#pragma once
#ifndef FW_VERSION
#define FW_VERSION "dev"
#endif

// Waveshare ESP32-S3-Touch-AMOLED-1.75 (SKU 31261), see Waveshare HARDWARE_REFERENCE.md
#define PIN_LCD_CS 12
#define PIN_LCD_SCK 38
#define PIN_LCD_D0 4
#define PIN_LCD_D1 5
#define PIN_LCD_D2 6
#define PIN_LCD_D3 7
#define PIN_LCD_RST 39
#define PIN_TP_RST 40
#define PIN_TP_INT 11
#define PIN_SDA 15
#define PIN_SCL 14
#define PIN_I2S_MCLK 42
#define PIN_I2S_BCLK 9
#define PIN_I2S_WS 45
#define PIN_I2S_DOUT 8
#define PIN_I2S_DIN 10
#define PIN_PA 46
#define PIN_RADAR 18   // LD2410C OUT (optional), header pin 7
#define PIN_BOOT 0

#define SCR 466
#define MID 233

// Server (same Supabase project as the phone app, pwa/config.js). The key is the public "publishable" one.
#define SB_URL "https://zxxqsrasgarioncpvgde.supabase.co"
#define SB_KEY "sb_publishable_CkzdFby5eDdNek3wd_MSKw_7ibyx4DZ"
// Updates: the site publishes firmware/manifest.json + firmware/pikoro.bin
#define SITE_URL "https://galsela2-svg.github.io/desk-buddy/"
#define TZ_ISRAEL "IST-2IDT,M3.4.4/26,M10.5.0"

// Gal 2026-12-23: the new case holds the board with its USB socket at the bottom (it was upright with USB on the left),
// so the picture is turned 90 degrees at flush, and touch / tilt are turned the same way.
#define ROT90 1
