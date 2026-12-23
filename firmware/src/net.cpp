// Wi-Fi (saved networks, setup hotspot + page), the buddy server (Supabase REST, same protocol as the
// app's buddy screens, pwa/screen.js), clock (NTP) and updates over the air.
#include "net.h"
#include "state.h"
#include "config.h"
#include "gfx.h"
#include <WiFi.h>
#include <WebServer.h>
#include <esp_wifi.h>
#include "stream.h"
#include <DNSServer.h>
#include <ESPmDNS.h>
#include <Preferences.h>
#include <HTTPClient.h>
#include <NetworkClientSecure.h>
#include <HTTPUpdate.h>
#include <ArduinoJson.h>
#include <deque>
#include "voice.h"
#include "adpcm.h"
#include "crypto.h"

/* ---------------- shared state ---------------- */
namespace St {
volatile NetState net = N_BOOT;
volatile bool paired = false, timeOk = false, updating = false, updateReady = false, wantUpdate = false;
volatile int updatePct = 0;
String apName, ip, pairMsg, wifiMsg;
Cfg cfg;
SemaphoreHandle_t lock = nullptr;
static QueueHandle_t evq = nullptr;
static std::deque<String> outHearts;
void push(const Event &e) { Event *p = new Event(e); if (xQueueSend(evq, &p, 0) != pdTRUE) delete p; }
bool pop(Event &e) { Event *p; if (xQueueReceive(evq, &p, 0) != pdTRUE) return false; e = *p; delete p; return true; }
void sendHeart(const String &to) { xSemaphoreTake(lock, portMAX_DELAY); if (outHearts.size() < 4) outHearts.push_back(to.length() ? to : "all"); xSemaphoreGive(lock); }
}

namespace Net {
static Preferences pf;
static WebServer web(80);
static DNSServer dns;
static bool apOn = false, mdnsOn = false;
static String pendingCode;                 // pairing code typed on the setup page (or sent over the cable)
static volatile int pairSeq = 0, pairRes = -1;
static String newSsid, newPass;            // network typed on the setup page / sent by the flash page
static volatile bool haveNew = false;
static volatile int connectResult = 0;     // 0 none, 1 ok, 2 failed (for Improv)
static uint32_t wifiLostAt = 0;

/* ---------- saved networks (up to 4, newest first) ---------- */
static int netCount() { return pf.getInt("nN", 0); }
static String netSsid(int i) { return pf.getString(("s" + String(i)).c_str(), ""); }
static String netPass(int i) { return pf.getString(("p" + String(i)).c_str(), ""); }
static void saveNet(const String &s, const String &p) {
  std::vector<std::pair<String, String>> v{{s, p}};
  for (int i = 0; i < netCount(); i++) if (netSsid(i) != s && v.size() < 4) v.push_back({netSsid(i), netPass(i)});
  for (size_t i = 0; i < v.size(); i++) { pf.putString(("s" + String(i)).c_str(), v[i].first); pf.putString(("p" + String(i)).c_str(), v[i].second); }
  pf.putInt("nN", v.size());
}

/* ---------- HTTPS ---------- */
static NetworkClientSecure tls;
static String token, refresh, uid;
static uint32_t tokenExp = 0;
static int lastCode = 0;
static String req(const char *method, const String &url, const String &body = "", const char *prefer = nullptr, bool auth = true) {
  HTTPClient h;
  h.setReuse(true);
  h.setTimeout(9000);
  if (!h.begin(tls, url)) { lastCode = -1; return ""; }
  h.addHeader("apikey", SB_KEY);
  if (auth && token.length()) h.addHeader("Authorization", "Bearer " + token);
  if (body.length() || strcmp(method, "POST") == 0) h.addHeader("Content-Type", "application/json");
  if (prefer) h.addHeader("Prefer", prefer);
  lastCode = h.sendRequest(method, body);
  String r = lastCode > 0 ? h.getString() : "";
  h.end();
  return r;
}
static String enc(const String &s) {
  String o;
  const char *hx = "0123456789ABCDEF";
  for (uint8_t c : s) {
    if (isalnum(c) || c == '-' || c == '_' || c == '.' || c == '*' || c == '(' || c == ')' || c == ',') o += (char)c;
    else { o += '%'; o += hx[c >> 4]; o += hx[c & 15]; }
  }
  return o;
}
static uint64_t nowMs() { struct timeval tv; gettimeofday(&tv, nullptr); return (uint64_t)tv.tv_sec * 1000 + tv.tv_usec / 1000; }

/* ---------- sign in (anonymous, like the app) ---------- */
static bool session() {
  if (token.length() && millis() < tokenExp) return true;
  String r;
  if (refresh.length()) {
    r = req("POST", String(SB_URL) + "/auth/v1/token?grant_type=refresh_token", "{\"refresh_token\":\"" + refresh + "\"}", nullptr, false);
    if (lastCode != 200) { if (lastCode == 400 || lastCode == 401) { refresh = ""; } r = ""; }
  }
  if (!r.length() && !refresh.length()) {
    r = req("POST", String(SB_URL) + "/auth/v1/signup", "{\"data\":{}}", nullptr, false);
    if (lastCode != 200) return false;
  }
  if (!r.length()) return false;
  JsonDocument d;
  if (deserializeJson(d, r)) return false;
  token = d["access_token"] | "";
  refresh = d["refresh_token"] | "";
  String u = d["user"]["id"] | "";
  if (u.length() && u != uid) { uid = u; pf.putString("uid", uid); }
  int ex = d["expires_in"] | 3600;
  tokenExp = millis() + (ex - 120) * 1000UL;
  pf.putString("rt", refresh);
  return token.length() > 0;
}

/* ---------- the buddy's vault key (same as pwa/screen.js): the link doc holds it wrapped with a key made from the code.
   With it the device signs its questions to the brain, so only the owner's own screens can use the brain's connections. ---------- */
static String vk;   // base64url, 32 bytes
static String b64url(const uint8_t *b, size_t n) {
  char t[Crypto::b64len(64) + 1];
  if (n > 64) return "";
  Crypto::b64enc(b, n, t, true);
  return String(t);
}
static size_t unb64(const String &t, uint8_t *out, size_t cap) { return Crypto::b64dec(t.c_str(), t.length(), out, cap); }
static String unwrapVault(const String &code, const String &g, const String &ivB, const String &ctB) {
  if (!ivB.length() || !ctB.length()) return "";
  uint8_t key[32], iv[16], ct[64], pt[48];
  size_t ivn = unb64(ivB, iv, sizeof iv), ctn = unb64(ctB, ct, sizeof ct);
  if (ivn != 12 || ctn != 48) return "";   // 32-byte key + 16-byte tag
  String salt = "buddy-vault:" + g;
  Crypto::pbkdf2((const uint8_t *)code.c_str(), code.length(), (const uint8_t *)salt.c_str(), salt.length(), 150000, key);
  if (!Crypto::gcmDecrypt(key, iv, ct, 32, ct + 32, pt)) return "";
  return b64url(pt, 32);
}
static String hmacSig(const String &msg) {
  uint8_t k[40], out[32];
  if (unb64(vk, k, sizeof k) != 32) return "";
  Crypto::hmac256(k, 32, (const uint8_t *)msg.c_str(), msg.length(), out);
  return b64url(out, 32);
}

/* ---------- pairing (same as buddy.html: GROUP-CODE from the app's "turn a screen into the buddy") ---------- */
static String grp, bid, owner;
static String diag;  // which step failed, shown small next to the message (for fixing problems from a photo)
static int pair(String code) {  // 0 ok, 1 bad, 2 net, 3 group, 4 code
  diag = "";
  code.toUpperCase();
  code.replace(" ", "");
  String last = pf.getString("lastGrp", "");
  if (code.indexOf('-') < 0 && last.length() && code.length() >= 4 && code.length() <= 12) code = last + "-" + code;
  int dash = code.indexOf('-');
  if (dash < 4) return 1;
  String g = code.substring(0, dash), c = code.substring(dash + 1);
  for (char ch : g + c) if (!isalnum(ch)) return 1;
  if (c.length() < 4 || c.length() > 12 || g.length() > 12) return 1;
  if (!session()) { diag = "S" + String(lastCode) + " H" + String(ESP.getFreeHeap() / 1024); return 2; }
  String r = req("POST", String(SB_URL) + "/rest/v1/rpc/join_group", "{\"g\":\"" + g + "\",\"my_name\":\"מסך באדי\"}");
  if (lastCode != 200) { diag = "J" + String(lastCode) + " " + r.substring(0, 60); return 2; }
  if (r.indexOf("true") < 0) { diag = "J " + r.substring(0, 40); return 3; }
  r = req("GET", String(SB_URL) + "/rest/v1/docs?grp=eq." + g + "&coll=eq.link&id=eq." + c + "&select=data,created_by");
  if (lastCode != 200) { diag = "L" + String(lastCode) + " " + r.substring(0, 60); return 2; }
  JsonDocument d;
  if (deserializeJson(d, r) || !d.is<JsonArray>() || d.as<JsonArray>().size() == 0) { diag = "L0 " + c; return 4; }
  JsonObject row = d[0];
  String b = row["data"]["bid"] | "";
  double exp = row["data"]["exp"] | 0.0;
  if (!b.length()) return 4;
  if (St::timeOk && exp < (double)nowMs()) { diag = "E" + String((int)(((double)nowMs() - exp) / 1000)); return 4; }
  grp = g; bid = b; owner = row["created_by"] | "";
  pf.putString("pstep", "V");  // if the board restarts during the slow key step, the next boot says so
  String vkNew = unwrapVault(g + "-" + c, g, row["data"]["kw"]["iv"] | "", row["data"]["kw"]["ct"] | "");
  if (vkNew.length()) { vk = vkNew; pf.putString("vk", vk); }
  pf.putString("grp", grp); pf.putString("bid", bid); pf.putString("owner", owner); pf.putString("lastGrp", grp);
  pf.putULong64("profAt", 0);
  pf.remove("pstep");
  St::paired = true;
  return 0;
}
static void unpair() {
  if (grp.length() && session()) req("DELETE", String(SB_URL) + "/rest/v1/group_members?grp=eq." + grp + "&user_id=eq." + uid);
  grp = bid = owner = "";
  pf.remove("grp"); pf.remove("bid"); pf.remove("owner"); pf.remove("cfg"); pf.remove("vk"); vk = "";
  St::paired = false;
}

/* ---------- the owner's settings + friends ---------- */
static std::vector<String> OWN;            // the owner + their other screens/devices
struct Friend { String id, name; uint16_t col; };
static std::vector<Friend> friends;
static bool isOwn(const String &id) { for (auto &o : OWN) if (o == id) return true; return false; }
static int hm(const char *s, int d) { if (!s || strlen(s) < 4) return d; int h = atoi(s), m = atoi(strchr(s, ':') ? strchr(s, ':') + 1 : "0"); return h * 60 + m; }
static void applyCfg(const String &json) {
  JsonDocument c;
  if (deserializeJson(c, json)) return;
  xSemaphoreTake(St::lock, portMAX_DELAY);
  Cfg &k = St::cfg;
  if (c["name"].is<const char *>() && strlen(c["name"])) k.name = (const char *)c["name"];
  if (c["ownerName"].is<const char *>()) k.ownerName = (const char *)c["ownerName"];
  if (c["ownerG"].is<const char *>()) k.ownerG = ((const char *)c["ownerG"])[0] == 'f' ? 'f' : 'm';
  k.eye = G::hex(c["eye"] | "", k.eye);
  k.ring = G::hex(c["msgRing"] | "", k.ring);
  if (!c["sound"].isNull()) k.sound = c["sound"].as<bool>();
  if (!c["volume"].isNull()) k.volume = c["volume"].as<int>();
  k.quietFrom = hm(c["quietFrom"] | "", k.quietFrom);
  k.quietTo = hm(c["quietTo"] | "", k.quietTo);
  k.workFrom = hm(c["workFrom"] | "", k.workFrom);
  k.workTo = hm(c["workTo"] | "", k.workTo);
  if (!c["sleepAfter"].isNull()) k.sleepAfter = atoi(c["sleepAfter"].as<String>().c_str()) ?: 30;
  k.ver++;
  xSemaphoreGive(St::lock);
}
static void loadOwner() {
  String base = String(SB_URL) + "/rest/v1/";
  String r = req("GET", base + "docs?grp=eq." + grp + "&coll=eq.prof&id=like." + enc(bid) + "_*&order=at.desc&select=at,dev:data->>dev,cfg:data->snap->>buddyCfg1");
  if (lastCode != 200) return;
  JsonDocument pr;
  if (deserializeJson(pr, r)) return;
  String m = req("GET", base + "docs?grp=eq." + grp + "&coll=eq.members&order=at.asc&select=id,buddy:data->>buddy");
  JsonDocument mm;
  if (lastCode != 200 || deserializeJson(mm, m)) return;
  String g = req("GET", base + "group_members?grp=eq." + grp + "&select=user_id,name");
  JsonDocument gm;
  deserializeJson(gm, g);
  String l = req("GET", base + "docs?grp=eq." + grp + "&coll=eq.look&select=id,ring:data->>ring");
  JsonDocument lk;
  deserializeJson(lk, l);
  std::vector<String> own{owner};
  for (JsonObject x : pr.as<JsonArray>()) {
    String dev = x["dev"] | "";
    for (JsonObject y : mm.as<JsonArray>()) if (dev.length() && dev == (const char *)(y["id"] | "")) own.push_back(dev);
  }
  std::vector<Friend> fr;
  for (JsonObject y : mm.as<JsonArray>()) {
    String id = y["id"] | "";
    bool mine = false;
    for (auto &o : own) if (o == id) mine = true;
    if (mine) continue;
    Friend f{id, y["buddy"] | "חבר/ה", 0xFE89};
    for (JsonObject z : gm.as<JsonArray>()) if (id == (const char *)(z["user_id"] | "") && strlen(z["name"] | "")) f.name = (const char *)z["name"];
    for (JsonObject z : lk.as<JsonArray>()) if (id == (const char *)(z["id"] | "")) f.col = G::hex(z["ring"] | "", f.col);
    fr.push_back(f);
  }
  OWN = own;
  friends = fr;
  // newest settings written by a phone (not by this device)
  for (JsonObject x : pr.as<JsonArray>()) {
    String dev = x["dev"] | "";
    if (dev == uid) continue;
    uint64_t at = x["at"] | 0ULL;
    String cfg = x["cfg"] | "";
    if (at > pf.getULong64("profAt", 0) && cfg.length()) { pf.putULong64("profAt", at); pf.putString("cfg", cfg); applyCfg(cfg); }
    break;
  }
}

/* ---------- incoming: what friends send to the owner ---------- */
static std::deque<String> seen;
static bool firstPoll = true;
static uint32_t bootMs = 0;
static bool wasSeen(const String &id) { for (auto &s : seen) if (s == id) return true; seen.push_back(id); if (seen.size() > 120) seen.pop_front(); return false; }
static void poll() {
  String r = req("GET", String(SB_URL) + "/rest/v1/docs?grp=eq." + grp + "&coll=in.(msgs,live)&order=at.desc&limit=15"
                 "&select=id,coll,at,from:data->>from,to:data->to,kind:data->>kind,k:data->>k,text:data->>text,time:data->>time");
  if (lastCode != 200) return;
  JsonDocument d;
  if (deserializeJson(d, r)) return;
  uint64_t now = nowMs();
  JsonArray a = d.as<JsonArray>();
  for (int i = a.size() - 1; i >= 0; i--) {  // oldest first
    JsonObject x = a[i];
    String coll = x["coll"] | "", id = coll + (const char *)(x["id"] | "");
    if (wasSeen(id)) continue;
    String from = x["from"] | "";
    if (isOwn(from) || from == uid) continue;
    bool me = false;
    for (JsonVariant t : x["to"].as<JsonArray>()) { String s = t.as<String>(); if (s == "all" || isOwn(s)) me = true; }
    if (!me) continue;
    uint64_t at = x["at"] | 0ULL;
    uint64_t age = (St::timeOk && now > at) ? now - at : 0;
    Event e;
    e.from = from; e.color = 0xFE89; e.name = "חבר/ה";
    for (auto &f : friends) if (f.id == from) { e.name = f.name; e.color = f.col; }
    if (coll == "live") {
      if (age > 90000) continue;
      String k = x["k"] | "";
      if (k == "visit") e.type = E_VISIT; else if (k == "invite") e.type = E_INVITE;
      else if (k == "hug") e.type = E_HUG; else if (k == "pat") e.type = E_PAT; else if (k == "face") e.type = E_FACE;
      else continue;
    } else {
      if (age > (firstPoll ? 120000ULL : 1800000ULL)) continue;
      String k = x["kind"] | "";
      if (k == "poop") e.type = E_POOP; else if (k == "heart") e.type = E_HEART; else if (k == "hug") e.type = E_HUG;
      else if (k == "five") e.type = E_FIVE; else if (k == "img") e.type = E_IMG; else if (k == "voice") e.type = E_VOICE;
      else if (k == "food") { e.type = E_FOOD; e.text = String("אוכל ב-") + (const char *)(x["time"] | "") + "?"; String t = x["text"] | ""; if (t.length()) e.text += " " + t; }
      else { e.text = x["text"] | ""; if (!e.text.length()) continue; e.type = E_MSG; }
    }
    St::push(e);
  }
  firstPoll = false;
}

/* ---------- outgoing: a heart from the buddy, as the owner ---------- */
static void sendHeart(const String &to) {
  if (!grp.length() || !session()) return;
  uint64_t at = nowMs();
  String id = String((uint32_t)(at / 1000), 36) + String(esp_random() % 1000000, 36);
  String toArr = "[\"" + to + "\"]";
  String body = "{\"grp\":\"" + grp + "\",\"coll\":\"msgs\",\"id\":\"" + id + "\",\"data\":{\"from\":\"" + owner + "\",\"to\":" + toArr +
                ",\"at\":" + String((double)at, 0) + ",\"kind\":\"heart\"},\"at\":" + String((double)at, 0) + ",\"created_by\":\"" + uid + "\"}";
  req("POST", String(SB_URL) + "/rest/v1/docs", body, "resolution=merge-duplicates,return=minimal");
  if (lastCode >= 200 && lastCode < 300) {
    req("POST", String(SB_URL) + "/functions/v1/notify", "{\"op\":\"send\",\"grp\":\"" + grp + "\",\"to\":" + toArr + ",\"kind\":\"heart\"}");
    Event e; e.type = E_SENT; e.color = 0; St::push(e);
  }
}


/* ---------- talking: a recorded question goes to Pikoro's brain (brain/pikoro_brain.py), the answer comes back with speech.
   Ask = docs coll 'brainask' id '<owner>_<device>' {id, q:'~voice:<hash>', audio (IMA ADPCM 16 kHz, base64), sig};
   answer = coll 'brainans' id 'ans_<owner>_<device>' {id, say, heard, mood, dev, audio?}. ---------- */
static bool brainAlive() {
  String r = req("GET", String(SB_URL) + "/rest/v1/docs?grp=eq." + grp + "&coll=eq.brain&id=like." + enc(owner) + "_*&order=at.desc&limit=1&select=at:data->>at");
  if (lastCode != 200) return false;
  JsonDocument d;
  if (deserializeJson(d, r) || !d.is<JsonArray>() || !d.as<JsonArray>().size()) return false;
  double at = atof(d[0]["at"] | "0");
  return !St::timeOk || (double)nowMs() - at < 120000;
}
static void voiceFail(const char *t) { Voice::Answer a; a.ok = false; a.say = t; Voice::answer(a); }
static void voiceAsk(uint8_t *adpcm, size_t bytes) {
  if (!vk.length()) { free(adpcm); voiceFail("כדי לדבר איתי צריך לחבר אותי שוב לאפליקציה (קוד חדש)"); return; }
  if (!brainAlive()) { free(adpcm); voiceFail("המוח שלי בשרת לא עונה כרגע"); return; }
  size_t o = Crypto::b64len(bytes);
  char *b = (char *)ps_malloc(o + 1);
  if (!b) { free(adpcm); voiceFail("אין לי מספיק זיכרון לזה"); return; }
  o = Crypto::b64enc(adpcm, bytes, b, false);
  free(adpcm);
  uint8_t h[32];
  Crypto::sha256((const uint8_t *)b, o, h);
  char hx[33];
  for (int i = 0; i < 16; i++) sprintf(hx + i * 2, "%02x", h[i]);
  uint64_t at = nowMs();
  String id = String((uint32_t)(at / 1000), 36) + String(esp_random() % 1000000, 36);
  String q = String("~voice:") + hx;
  String sig = hmacSig(id + "|" + q);
  String docId = owner + "_" + uid, ats = String((double)at, 0);
  String body;
  body.reserve(o + 600);
  body = "{\"grp\":\"" + grp + "\",\"coll\":\"brainask\",\"id\":\"" + docId + "\",\"data\":{\"owner\":\"" + owner + "\",\"dev\":\"" + uid +
         "\",\"label\":\"המסך העגול\",\"id\":\"" + id + "\",\"q\":\"" + q + "\",\"sig\":\"" + sig + "\",\"rate\":16000,\"enc\":\"ima\",\"at\":" + ats + ",\"audio\":\"";
  body += b;
  body += "\"},\"at\":" + ats + ",\"created_by\":\"" + uid + "\"}";
  free(b);
  req("POST", String(SB_URL) + "/rest/v1/docs", body, "resolution=merge-duplicates,return=minimal");
  body = String();
  if (lastCode < 200 || lastCode >= 300) { voiceFail("לא הצלחתי לשלוח את השאלה"); return; }
  String ansUrl = String(SB_URL) + "/rest/v1/docs?grp=eq." + grp + "&coll=eq.brainans&id=eq.ans_" + enc(owner) + "_" + enc(uid);
  uint32_t t0 = millis();
  bool got = false;
  while (millis() - t0 < 40000) {   // speech takes the brain a few seconds more than text
    delay(900);
    web.handleClient();
    String r = req("GET", ansUrl + "&select=rid:data->>id");
    if (lastCode == 200 && r.indexOf(id) >= 0) { got = true; break; }
  }
  // the question's audio is no longer needed on the server
  req("POST", String(SB_URL) + "/rest/v1/docs", "{\"grp\":\"" + grp + "\",\"coll\":\"brainask\",\"id\":\"" + docId + "\",\"data\":{\"owner\":\"" + owner +
      "\",\"dev\":\"" + uid + "\",\"id\":\"" + id + "\",\"q\":\"\",\"at\":" + ats + "},\"at\":" + ats + ",\"created_by\":\"" + uid + "\"}", "resolution=merge-duplicates,return=minimal");
  if (!got) { voiceFail("חשבתי יותר מדי זמן ולא הגעתי לתשובה"); return; }
  String r = req("GET", ansUrl + "&select=data");
  JsonDocument d;
  if (lastCode != 200 || deserializeJson(d, r) || !d.is<JsonArray>() || !d.as<JsonArray>().size()) { voiceFail("התשובה לא הגיעה אליי"); return; }
  r = String();
  JsonObject x = d[0]["data"];
  Voice::Answer a;
  if (x["none"] | 0) { voiceFail("לא הצלחתי לחשוב על זה עכשיו. אולי עוד רגע"); return; }
  a.ok = true;
  a.say = x["say"] | "";
  a.heard = x["heard"] | "";
  a.mood = x["mood"] | "";
  a.found = x["found"]["text"] | "";
  a.found.replace("\n", " · ");
  for (JsonObject t : x["dev"].as<JsonArray>()) {
    String n = t["name"] | "";
    if (n == "buddy_action") { if (a.acts.length()) a.acts += ","; a.acts += (const char *)(t["args"]["act"] | ""); }
  }
  const char *au = x["audio"] | "";
  size_t al = strlen(au);
  if (al > 16) {
    size_t cap = al * 3 / 4 + 4, got2 = 0;
    uint8_t *raw = (uint8_t *)ps_malloc(cap);
    if (raw && (got2 = Crypto::b64dec(au, al, raw, cap)) > 0) {
      a.pcm = (int16_t *)ps_malloc(got2 * 4);
      if (a.pcm) { Adpcm::decode(raw, got2, a.pcm); a.n = got2 * 2; }
    }
    if (raw) free(raw);
  }
  if (!a.say.length()) a.say = "...";
  Voice::answer(a);
}

/* ---------- updates over the air ---------- */
static String newVer;
static uint32_t lastOtaCheck = 0;
static void otaCheck() {
  lastOtaCheck = millis();
  HTTPClient h;
  NetworkClientSecure c;
  c.setInsecure();
  if (!h.begin(c, String(SITE_URL) + "firmware/manifest.json?t=" + String(millis()))) return;
  if (h.GET() == 200) {
    JsonDocument d;
    if (!deserializeJson(d, h.getString())) {
      String v = d["version"] | "";
      if (v.length() && v != FW_VERSION && String(FW_VERSION) != "dev") { newVer = v; St::updateReady = true; }
    }
  }
  h.end();
}
static void otaRun() {
  St::updating = true;
  St::updatePct = 0;
  NetworkClientSecure c;
  c.setInsecure();
  httpUpdate.setFollowRedirects(HTTPC_STRICT_FOLLOW_REDIRECTS);
  httpUpdate.onProgress([](int cur, int total) { if (total > 0) St::updatePct = cur * 100 / total; });
  httpUpdate.rebootOnUpdate(true);
  httpUpdate.update(c, String(SITE_URL) + "firmware/pikoro.bin?v=" + newVer);
  St::updating = false;  // only reached when it failed
  St::updateReady = false;
}

/* ---------- the setup page (hotspot) and the local page (http://pikoro.local) ---------- */
static String esc(const String &s) { String o = s; o.replace("&", "&amp;"); o.replace("<", "&lt;"); o.replace("\"", "&quot;"); return o; }
static String scanOptions;
static void scan() {
  WiFi.disconnect(false, false);  // a background reconnect attempt makes the scan fail
  delay(50);
  int n = WiFi.scanNetworks();
  if (n < 0) { delay(300); n = WiFi.scanNetworks(); }
  std::vector<String> names;
  scanOptions = "";
  for (int i = 0; i < n; i++) {
    String s = WiFi.SSID(i);
    if (!s.length() || s == St::apName) continue;
    bool dup = false;
    for (auto &x : names) if (x == s) dup = true;
    if (dup) continue;
    names.push_back(s);
    scanOptions += "<option>" + esc(s) + "</option>";
  }
  WiFi.scanDelete();
}
static const char PAGE_HEAD[] PROGMEM = R"(<!doctype html><html dir="rtl" lang="he"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>פיקורו</title><style>body{font:17px -apple-system,system-ui,sans-serif;background:#0e0d12;color:#f4f1f8;margin:0;padding:20px}main{max-width:420px;margin:auto}
h1{font-size:24px;margin:6px 0 2px}p{color:#c9c1d4}label{display:block;margin:16px 0 6px;font-weight:600}input,select{width:100%;box-sizing:border-box;font:inherit;padding:12px;border-radius:14px;border:1px solid #3a3545;background:#1e1b25;color:#fff}
button{width:100%;margin-top:18px;font:inherit;font-weight:700;padding:14px;border:0;border-radius:16px;background:#9ff3e1;color:#07070b}.sec{background:transparent;border:1px solid #3a3545;color:#f4f1f8;font-weight:500}
.card{background:#16141c;border:1px solid #2a2633;border-radius:20px;padding:16px;margin:16px 0}.st{color:#9ff3e1}.small{font-size:14px;color:#a9a1b5}.ltr{direction:ltr;text-align:left}</style></head><body><main>)";
static String page() {
  String n, o, v;
  xSemaphoreTake(St::lock, portMAX_DELAY);
  n = St::cfg.name;
  xSemaphoreGive(St::lock);
  String s = FPSTR(PAGE_HEAD);
  s += "<h1>היי, אני " + esc(n) + "</h1>";
  if (apOn) s += "<p>בוחרים את רשת ה-Wi-Fi של המשרד, מקלידים סיסמה וזהו. אם יש כבר קוד מהאפליקציה, אפשר להקליד גם אותו.</p>";
  s += "<div class=card>";
  s += "<div>אינטרנט: <span class=st>" + String(WiFi.isConnected() ? "מחובר ל-" + esc(WiFi.SSID()) : "עוד לא מחובר") + "</span></div>";
  s += "<div>אפליקציה: <span class=st>" + String(St::paired ? "מחובר לבאדי שלך" : "עוד לא מחובר") + "</span></div>";
  if (St::pairMsg.length()) s += "<div class=st>" + esc(St::pairMsg) + "</div>";
  s += "<div class=small>גרסה " FW_VERSION "</div></div>";
  s += "<form method=post action=/save>";
  s += "<label for=s>רשת Wi-Fi</label><select id=s name=s><option value=''>" + String(WiFi.isConnected() ? "להשאיר את הרשת הנוכחית" : "בוחרים רשת") + "</option>" + scanOptions + "<option value='*'>רשת אחרת (מקלידים שם)</option></select>";
  s += "<input id=s2 name=s2 placeholder='שם הרשת' style='display:none;margin-top:8px' autocapitalize=off>";
  s += "<label for=p>סיסמת ה-Wi-Fi</label><input id=p name=p type=password autocomplete=off>";
  s += "<label for=c>קוד מהאפליקציה</label><input id=c name=c class=ltr autocapitalize=characters autocomplete=off placeholder='ABCD1234-123456'>";
  s += "<div class=small>באפליקציה: הגדרות, מסכים, להפוך מסך לבאדי. מקלידים כאן את הקוד שמופיע שם.</div>";
  s += "<button>שמירה</button></form>";
  s += "<script>s.onchange=()=>{s2.style.display=s.value=='*'?'block':'none'}</script>";
  if (!apOn) {
    s += "<form method=post action=/update><button class=sec>לבדוק עדכון עכשיו</button></form>";
    if (St::paired) s += "<form method=post action=/unpair onsubmit=\"return confirm('לנתק אותו מהאפליקציה?')\"><button class=sec>לנתק מהאפליקציה</button></form>";
    s += "<form method=post action=/restart><button class=sec>הפעלה מחדש</button></form>";
  }
  s += "</main></body></html>";
  return s;
}
static void reply(const String &msg, bool back = true) {
  String s = FPSTR(PAGE_HEAD);
  s += "<h1>" + msg + "</h1>";
  if (back) s += "<p>חוזרים לעמוד בעוד רגע...</p><script>setTimeout(()=>location='/',4000)</script>";
  s += "</main></body></html>";
  web.send(200, "text/html; charset=utf-8", s);
}
static void routes() {
  web.on("/", [] { if (apOn && !scanOptions.length()) scan(); web.send(200, "text/html; charset=utf-8", page()); });
  web.on("/save", HTTP_POST, [] {
    String s = web.arg("s"), p = web.arg("p"), c = web.arg("c");
    if (s == "*") s = web.arg("s2");
    c.trim(); s.trim();
    if (c.length()) pendingCode = c;
    if (s.length()) { newSsid = s; newPass = p; haveNew = true; }
    if (s.length()) reply("שמרתי. מתחבר ל-" + esc(s) + "... אם זה הצליח, הוא יתעורר ויראה עיניים. אפשר לסגור את הדף.", !apOn);
    else if (c.length()) {  // wait on the page for the answer (the pairing itself runs in the loop below)
      String h = FPSTR(PAGE_HEAD);
      h += "<h1 id=m>מתחבר לאפליקציה...</h1><p id=d class=small>זה לוקח כמה שניות</p><script>let n=0;const s=" + String(pairSeq) +
           ";const t=setInterval(async()=>{n++;try{const r=await(await fetch('/pairres')).json();if(r.seq!=s){clearInterval(t);m.textContent=r.msg;d.textContent=r.ok?'אפשר לסגור את הדף':'';if(!r.ok)d.innerHTML='<a href=/ style=color:#9ff3e1>לנסות שוב</a>'}}catch(e){}"
           "if(n>40){clearInterval(t);m.textContent='לא קיבלתי תשובה. מנסים שוב';d.innerHTML='<a href=/ style=color:#9ff3e1>חזרה</a>'}},1000)</script></main></body></html>";
      web.send(200, "text/html; charset=utf-8", h);
    } else reply("לא שיניתי כלום");
  });
  web.on("/pairres", [] {
    String m;
    xSemaphoreTake(St::lock, portMAX_DELAY); m = St::pairMsg; xSemaphoreGive(St::lock);
    m.replace("\"", "'");
    web.send(200, "application/json", "{\"seq\":" + String(pairSeq) + ",\"ok\":" + String(pairRes == 0 ? "true" : "false") + ",\"msg\":\"" + m + "\"}");
  });
  web.on("/stream", [] { web.send(200, "text/html; charset=utf-8", Live::page()); });
  web.on("/stats", [] { web.send(200, "text/plain", Live::stats()); });
  web.on("/update", HTTP_POST, [] { St::wantUpdate = true; lastOtaCheck = 0; reply("בודק אם יש גרסה חדשה. אם יש, הוא יתעדכן לבד תוך דקה."); });
  web.on("/unpair", HTTP_POST, [] { pendingCode = "-"; reply("מנתק..."); });
  web.on("/restart", HTTP_POST, [] { reply("מפעיל מחדש...", false); delay(500); ESP.restart(); });
  auto portal = [] {
    if (apOn) { web.sendHeader("Location", "http://192.168.4.1/"); web.send(302, "text/plain", ""); }
    else web.send(404, "text/plain", "not found");
  };
  web.on("/hotspot-detect.html", portal);
  web.on("/generate_204", portal);
  web.on("/connecttest.txt", portal);
  web.onNotFound(portal);
}
static void startAP() {
  if (apOn) return;
  scan();  // scan before the hotspot is up, when nothing else is using the radio
  WiFi.mode(WIFI_AP_STA);
  WiFi.softAP(St::apName.c_str());
  delay(100);
  dns.start(53, "*", WiFi.softAPIP());
  apOn = true;
  St::net = N_SETUP_AP;
  if (!scanOptions.length()) scan();
}
static void stopAP() {
  if (!apOn) return;
  dns.stop();
  WiFi.softAPdisconnect(true);
  WiFi.mode(WIFI_STA);
  apOn = false;
}

/* ---------- connecting ---------- */
static volatile int lastReason = 0;
static void setWifiMsg(const String &m) { xSemaphoreTake(St::lock, portMAX_DELAY); St::wifiMsg = m; xSemaphoreGive(St::lock); }
// why the last attempt failed, in words (the board only sees 2.4 GHz networks)
static void explain(const String &s, int r, bool seen) {
  String m;
  if (!seen || r == 201) m = "לא רואה את הרשת " + s + ". אולי היא רק 5GHz, או שהשם לא מדויק";
  else if (r == 15 || r == 202 || r == 204 || r == 2) m = "הסיסמה של " + s + " לא התקבלה";
  else if (r == 210 || r == 211) m = "הרשת " + s + " משתמשת באבטחה שהלוח לא מכיר";
  else if (r == 212) m = "הקליטה של " + s + " חלשה מדי כאן";
  else m = "לא הצלחתי להתחבר ל-" + s + " (" + String(r) + ")";
  setWifiMsg(m);
}
static bool userTry = false;  // the attempt is a network someone just typed: its reason wins over the saved networks' retries
static bool tryConnect(const String &s, const String &p, uint32_t ms) {
  lastReason = 0;
  WiFi.begin(s.c_str(), p.c_str());
  uint32_t t = millis();
  while (millis() - t < ms) {
    if (WiFi.status() == WL_CONNECTED) { setWifiMsg(""); return true; }
    if (apOn) { dns.processNextRequest(); }
    web.handleClient();
    delay(20);
  }
  WiFi.disconnect(false, false);
  delay(50);
  int n = WiFi.scanNetworks();
  bool seen = false;
  for (int i = 0; i < n; i++) if (WiFi.SSID(i) == s) seen = true;
  WiFi.scanDelete();
  { bool keep; xSemaphoreTake(St::lock, portMAX_DELAY); keep = St::wifiMsg.indexOf("*") == 0; xSemaphoreGive(St::lock);
    if (userTry || !keep) { explain(s, lastReason, seen); if (userTry) { xSemaphoreTake(St::lock, portMAX_DELAY); St::wifiMsg = "*" + St::wifiMsg; xSemaphoreGive(St::lock); } } }
  return false;
}
static bool connectSaved() {
  int n = netCount();
  if (!n) return false;
  int found = WiFi.scanNetworks();
  // known networks that are in the air, strongest first
  for (int i = 0; i < found; i++)
    for (int k = 0; k < n; k++)
      if (WiFi.SSID(i) == netSsid(k)) {
        String s = netSsid(k), p = netPass(k);
        WiFi.scanDelete();
        if (tryConnect(s, p, 15000)) return true;
        found = 0;
        break;
      }
  WiFi.scanDelete();
  return tryConnect(netSsid(0), netPass(0), 12000);  // hidden network or scan missed it
}
static void online() {
  St::net = N_ONLINE;
  xSemaphoreTake(St::lock, portMAX_DELAY);
  St::ip = WiFi.localIP().toString();
  xSemaphoreGive(St::lock);
  wifiLostAt = 0;
  if (!mdnsOn) { mdnsOn = MDNS.begin("pikoro"); if (mdnsOn) MDNS.addService("http", "tcp", 80); }
  configTzTime(TZ_ISRAEL, "pool.ntp.org", "time.google.com");
}

/* ---------- Improv (the flash page sends the Wi-Fi name + password over the cable) ---------- */
int improvConnect(const String &s, const String &p) {
  connectResult = 0;
  newSsid = s; newPass = p; haveNew = true;
  uint32_t t = millis();
  while (!connectResult && millis() - t < 30000) delay(50);
  return connectResult;
}
// Pairing over the USB cable (flash page): no need for the phone to reach the device on the office network.
int serialPair(const String &code) {  // 0 ok, 1..4 as pair(), -1 no Wi-Fi, -2 timeout
  if (!WiFi.isConnected()) return -1;
  int seq = pairSeq;
  pendingCode = code;
  uint32_t t = millis();
  while (pairSeq == seq && millis() - t < 30000) delay(50);
  return pairSeq == seq ? -2 : pairRes;
}
String localUrl() { return WiFi.isConnected() ? "http://" + WiFi.localIP().toString() + "/" : ""; }

static void task(void *) {
  pf.begin("pikoro", false);
  refresh = pf.getString("rt", "");
  uid = pf.getString("uid", "");
  grp = pf.getString("grp", "");
  bid = pf.getString("bid", "");
  owner = pf.getString("owner", "");
  vk = pf.getString("vk", "");
  St::paired = grp.length() && bid.length();
  { String ps = pf.getString("pstep", ""); if (ps.length()) { pf.remove("pstep"); St::pairMsg = "הלוח נכבה באמצע החיבור (" + ps + String((int)esp_reset_reason()) + "). מנסים שוב"; } }
  String c = pf.getString("cfg", "");
  if (c.length()) applyCfg(c);
  tls.setInsecure();
  tls.setHandshakeTimeout(12);
  WiFi.persistent(false);
  WiFi.mode(WIFI_STA);
  WiFi.setHostname("pikoro");
  esp_wifi_set_country_code("IL", true);  // channels 1-13
  WiFi.setMinSecurity(WIFI_AUTH_OPEN);  // guest networks: accept WPA, WPA2, WPA3 and open
  WiFi.onEvent([](WiFiEvent_t, WiFiEventInfo_t info) { lastReason = info.wifi_sta_disconnected.reason; }, ARDUINO_EVENT_WIFI_STA_DISCONNECTED);
  routes();
  web.begin();
  bootMs = millis();
  St::net = N_CONNECTING;
  if (!connectSaved()) startAP(); else online();
  uint32_t lastPoll = 0, lastOwner = 0, lastRetry = millis();
  for (;;) {
    web.handleClient();
    if (apOn) dns.processNextRequest();
    if (haveNew) {  // a network from the setup page or the flash page
      haveNew = false;
      String s = newSsid, p = newPass;
      St::net = N_CONNECTING;
      userTry = true;
      bool okNew = tryConnect(s, p, 20000);
      userTry = false;
      if (okNew) { saveNet(s, p); connectResult = 1; online(); if (apOn) { uint32_t t = millis(); while (millis() - t < 8000) { web.handleClient(); dns.processNextRequest(); delay(10); } stopAP(); } }
      else { connectResult = 2; if (netCount()) connectSaved(); if (WiFi.isConnected()) online(); else startAP(); }
    }
    if (WiFi.isConnected()) {
      if (St::net != N_ONLINE) online();
      if (!St::timeOk) { struct tm t; if (getLocalTime(&t, 10) && t.tm_year > 120) St::timeOk = true; }
      if (pendingCode.length()) {
        String code = pendingCode;
        pendingCode = "";
        if (code == "-") { unpair(); St::pairMsg = "נותק מהאפליקציה"; }
        else {
          int r = pair(code);
          const char *T[] = {"מחובר! עוד רגע הוא יכיר את החברים", "צריך את כל הקוד, עם החלק של הקבוצה: ABCD1234-1234", "אין חיבור לשרת כרגע, נסו שוב עוד רגע",
                             "לא מצאתי את הקבוצה", "הקוד לא נכון או שפג תוקפו (10 דקות). מבקשים קוד חדש באפליקציה"};
          xSemaphoreTake(St::lock, portMAX_DELAY); St::pairMsg = String(T[r]) + (diag.length() ? " (" + diag + ")" : ""); xSemaphoreGive(St::lock);
          if (r == 0) { lastOwner = 0; firstPoll = true; seen.clear(); }
          pairRes = r; pairSeq++;
        }
      }
      if (St::paired && session()) {
        if (!lastOwner || millis() - lastOwner > 60000) { lastOwner = millis(); loadOwner(); }
        if (millis() - lastPoll > 4000) { lastPoll = millis(); poll(); }
        String to;
        xSemaphoreTake(St::lock, portMAX_DELAY);
        if (!St::outHearts.empty()) { to = St::outHearts.front(); St::outHearts.pop_front(); }
        xSemaphoreGive(St::lock);
        if (to.length()) sendHeart(to);
        uint8_t *ab; size_t an;
        if (Voice::pending(ab, an)) voiceAsk(ab, an);
      }
      if (!lastOtaCheck || millis() - lastOtaCheck > 3 * 3600000UL || (St::wantUpdate && millis() - lastOtaCheck > 60000)) otaCheck();
      if (St::updateReady && (St::wantUpdate || millis() - bootMs < 120000)) { St::wantUpdate = false; otaRun(); }
    } else if (!apOn) {
      if (!wifiLostAt) wifiLostAt = millis();
      St::net = N_CONNECTING;
      if (millis() - lastRetry > 20000) { lastRetry = millis(); if (connectSaved()) online(); }
      if (millis() - wifiLostAt > 120000 && !WiFi.isConnected()) startAP();  // two minutes without Wi-Fi: open the setup hotspot
    } else if (netCount() && millis() - lastRetry > 60000) {  // setup hotspot is open, keep trying the saved networks
      lastRetry = millis();
      if (connectSaved()) { online(); stopAP(); }
    }
    delay(10);
  }
}

void begin() {
  St::lock = xSemaphoreCreateMutex();
  St::evq = xQueueCreate(12, sizeof(Event *));
  uint64_t mac = ESP.getEfuseMac();
  char n[20];
  snprintf(n, sizeof n, "Pikoro-%02X%02X", (uint8_t)(mac >> 32), (uint8_t)(mac >> 40));
  St::apName = n;
  xTaskCreatePinnedToCore(task, "net", 16384, nullptr, 1, nullptr, 0);
}
}  // namespace Net
