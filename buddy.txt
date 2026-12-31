// Supabase Edge Function "buddy" (Verify JWT off; it checks the user's token itself). Deploy:
//   supabase functions deploy buddy --no-verify-jwt --project-ref zxxqsrasgarioncpvgde
//
// Spotify for every Pikoro screen (Gal 2026-12-14: "wherever I play Spotify, Pikoro should know"):
//   Spotify refresh tokens are single-use, so ONE place keeps the owner's sign-in: here. The phone app hands its
//   refresh token over once (spsave) and from then on asks here for access tokens (sptoken). Buddy screens ask
//   "what's playing for my owner?" (spnow); the answer is cached 4 s so many screens cost one Spotify call.
//   Spotify's "currently playing" covers the whole account: phone app, computer, car, speaker.
// Own group code (Gal 2026-12-14): mkgroup makes a group with a code you pick; recode renames your current group
//   (members, data, watch links and screens move along); where tells an old code's new name.
// SMS codes on the buddy (Gal 2026-12-14: "every SMS from StoreNext, show the number big on Pikoro"):
//   the phone app asks for a personal link once (smskey). An iPhone Shortcuts automation ("when I get a message from
//   StoreNext") POSTs the message to  .../functions/v1/buddy?sms=TOKEN . We pull the code out of the text and write it,
//   encrypted with a key made from TOKEN, to docs coll 'otp' id <owner uid> in the owner's groups. Only the owner's own
//   screens hold TOKEN (vault 'buddySms1'), so friends in the group can't read it. smsoff turns the link off.
// Tuya cameras on Pikoro (Gal 2026-12-21: "watch my Tuya cameras from Pikoro, anywhere"):
//   Keys pasted in the app (camkeys) or secrets TUYA_ID + TUYA_SECRET (Access ID/Secret of a Tuya IoT cloud project linked to Gal's Smart Life / Tuya app),
//   TUYA_HOST (optional, default openapi.tuyaeu.com = Central Europe). The project needs the free "IoT Video Live Stream"
//   service. camlist = the cameras; camstream = a fresh HLS link for one camera (Tuya's link lives a few minutes), plus a
//   relay link through this function (GET ?cam=...) for browsers that Tuya's video server blocks (CORS).
//   Only the cameras' owner may watch: the first person who asks for the list becomes the owner (camforget resets),
//   plus invisible buddy screens of a group the owner is in (same rule as the Spotify remote).
// Storage: group 'buddy-private' (service role only, no members): coll 'sp' id uid, coll 'fwd' id OLDCODE,
//   coll 'sms' id sha256(TOKEN) {uid}, coll 'smsu' id uid {h}, coll 'cam' id 'owner' {uid}.
import { createClient } from 'npm:@supabase/supabase-js@2';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const PRIV = 'buddy-private';
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
type Obj = Record<string, unknown>;

async function put(grp: string, coll: string, id: string, data: Obj) {
  const r = await admin.from('docs').upsert({ grp, coll, id, data, at: Date.now(), updated_at: new Date().toISOString() });
  if (r.error) throw new Error(r.error.message);
}
async function get(grp: string, coll: string, id: string): Promise<Obj | null> {
  const r = await admin.from('docs').select('data').eq('grp', grp).eq('coll', coll).eq('id', id).maybeSingle();
  return (r.data && (r.data.data as Obj)) || null;
}
async function member(grp: string, uid: string) {
  const r = await admin.from('group_members').select('user_id').eq('grp', grp).eq('user_id', uid).maybeSingle();
  return !!r.data;
}
let privReady = false;
async function priv() {
  if (privReady) return;
  await admin.from('groups').upsert({ code: PRIV }, { onConflict: 'code', ignoreDuplicates: true });
  privReady = true;
}

/* ---------- Spotify ---------- */
async function spRefresh(uid: string, s: Obj): Promise<Obj> {
  const body = new URLSearchParams({ grant_type: 'refresh_token', refresh_token: String(s.ref), client_id: String(s.cid) });
  const r = await fetch('https://accounts.spotify.com/api/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body });
  const j = await r.json().catch(() => ({}));
  if (!j.access_token) {
    // another instance may have just used (and rotated) the same refresh token
    const again = await get(PRIV, 'sp', uid);
    if (again && Number(again.exp) > Date.now() + 30e3) return again;
    if (j.error === 'invalid_grant') {
      await admin.from('docs').delete().eq('grp', PRIV).eq('coll', 'sp').eq('id', uid);
      throw new Error('signin');
    }
    throw new Error('spotify ' + (j.error || r.status));
  }
  const n: Obj = { ...s, tok: j.access_token, exp: Date.now() + (Number(j.expires_in || 3600) - 60) * 1000, ref: j.refresh_token || s.ref, sc: j.scope || s.sc || '' };
  await put(PRIV, 'sp', uid, n);
  return n;
}
async function spTok(uid: string): Promise<Obj | null> {
  const s = await get(PRIV, 'sp', uid);
  if (!s || !s.ref) return null;
  if (Number(s.exp) > Date.now() + 30e3 && s.tok) return s;
  return await spRefresh(uid, s);
}
/* saved-songs heart (Gal 2026-12-14: the heart on screens). Needs scope user-library-read/modify */
const LIKED = new Map<string, number>();
async function spLib(s: Obj, method: string, id: string): Promise<Response> {
  const u = 'spotify:track:' + id;
  let r = await fetch('https://api.spotify.com/v1/me/library' + (method === 'GET' ? '/contains' : '') + '?uris=' + encodeURIComponent(u), { method, headers: { Authorization: 'Bearer ' + s.tok } });
  if (r.status === 404 || r.status === 410) r = await fetch('https://api.spotify.com/v1/me/tracks' + (method === 'GET' ? '/contains' : '') + '?ids=' + id, { method, headers: { Authorization: 'Bearer ' + s.tok } });
  return r;
}
async function spHas(s: Obj, id: string): Promise<number> {
  if (LIKED.has(id)) return LIKED.get(id)!;
  const r = await spLib(s, 'GET', id);
  if (!r.ok) return -1;
  const a = await r.json().catch(() => null);
  const v = Array.isArray(a) && a[0] ? 1 : 0;
  LIKED.set(id, v);
  return v;
}
async function spLike(s: Obj, id: string): Promise<Obj> {
  if (!/^[A-Za-z0-9]{10,40}$/.test(id)) return { ok: false, err: 'nosong' };
  const was = await spHas(s, id);
  const v = was === 1 ? 0 : 1;
  const r = await spLib(s, v ? 'PUT' : 'DELETE', id);
  if (r.status === 401 || r.status === 403) return { ok: false, err: 'scope' };
  if (!r.ok) return { ok: false, err: 'x' };
  LIKED.set(id, v);
  return { ok: true, liked: v };
}
const NOW = new Map<string, { at: number; v: Obj }>();
async function spNow(owner: string): Promise<Obj> {
  const c = NOW.get(owner);
  if (c && Date.now() - c.at < 4000) return c.v;
  const s = await spTok(owner);
  if (!s) return { on: 0, none: 1 };
  const r = await fetch('https://api.spotify.com/v1/me/player/currently-playing', { headers: { Authorization: 'Bearer ' + s.tok } });
  let v: Obj = { on: 0 };
  if (r.status === 200) {
    const j = await r.json().catch(() => null);
    const it = j && j.item;
    if (j && j.is_playing && it) {
      v = {
        on: 1, id: it.id || '', title: String(it.name || '').slice(0, 80),
        artist: ((it.artists || it.show && [it.show] || []) as { name: string }[]).map((a) => a.name).join(', ').slice(0, 80),
        dur: Number(it.duration_ms) || 0, prog: Number(j.progress_ms) || 0,
        dev: String((j.device && j.device.name) || '').slice(0, 40),
      };
    }
  }
  NOW.set(owner, { at: Date.now(), v });
  return v;
}

/* ---------- own group code ---------- */
const okCode = (c: string) => /^[A-Z0-9]{4,12}$/.test(c);
const clean = (v: unknown) => String(v || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
async function taken(c: string) {
  if (c === PRIV || c === 'WATCH-LINKS') return true;
  const r = await admin.from('groups').select('code').eq('code', c).maybeSingle();
  return !!r.data;
}
async function mkgroup(uid: string, b: Obj) {
  const code = clean(b.code);
  if (!okCode(code)) return json({ ok: false, err: 'code' }, 400);
  if (await taken(code)) return json({ ok: false, err: 'taken' }, 409);
  const g = await admin.from('groups').insert({ code, created_by: uid });
  if (g.error) return json({ ok: false, err: 'taken' }, 409);
  await admin.from('group_members').insert({ grp: code, user_id: uid, name: String(b.name || '').slice(0, 40) });
  return json({ ok: true, code });
}
async function recode(uid: string, b: Obj) {
  const from = clean(b.from), to = clean(b.code);
  if (!okCode(to)) return json({ ok: false, err: 'code' }, 400);
  if (!(await member(from, uid))) return json({ ok: false, err: 'group' }, 403);
  if (from === to) return json({ ok: true, code: to });
  if (await taken(to)) return json({ ok: false, err: 'taken' }, 409);
  const g = await admin.from('groups').insert({ code: to, created_by: uid });
  if (g.error) return json({ ok: false, err: 'taken' }, 409);
  for (const t of ['group_members', 'docs', 'push_subs']) {
    const r = await admin.from(t).update({ grp: to }).eq('grp', from);
    if (r.error) return json({ ok: false, err: t + ': ' + r.error.message }, 500);
  }
  // watch links and pairing codes keep the group inside their data
  const wl = await admin.from('docs').select('coll,id,data').eq('grp', 'watch-links');
  for (const x of wl.data || []) {
    const d = (x.data || {}) as Obj;
    if (d.grp === from) await admin.from('docs').update({ data: { ...d, grp: to } }).eq('grp', 'watch-links').eq('coll', x.coll).eq('id', x.id);
  }
  await priv();
  await put(PRIV, 'fwd', from, { to, by: uid });
  await admin.from('groups').delete().eq('code', from);
  return json({ ok: true, code: to });
}
async function where(g: string) {
  let c = clean(g);
  for (let i = 0; i < 5; i++) {
    const f = await get(PRIV, 'fwd', c);
    if (!f) break;
    c = String(f.to);
  }
  return json({ ok: true, code: c === clean(g) ? null : c });
}

/* ---------- SMS codes ---------- */
const PRIVATE_GROUPS = new Set([PRIV, 'tg-links', 'wa-links', 'watch-links']);
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const sha = async (t: string) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)));
const b64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b as ArrayBuffer))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function smsKey(uid: string) {
  const old = await get(PRIV, 'smsu', uid);
  if (old && old.h) await admin.from('docs').delete().eq('grp', PRIV).eq('coll', 'sms').eq('id', String(old.h));
  const tok = b64(crypto.getRandomValues(new Uint8Array(24)));
  const h = await sha(tok);
  await put(PRIV, 'sms', h, { uid });
  await put(PRIV, 'smsu', uid, { h });
  return tok;
}
async function smsOff(uid: string) {
  const old = await get(PRIV, 'smsu', uid);
  if (old && old.h) await admin.from('docs').delete().eq('grp', PRIV).eq('coll', 'sms').eq('id', String(old.h));
  await admin.from('docs').delete().eq('grp', PRIV).eq('coll', 'smsu').eq('id', uid);
}
/* the code in a message: digits right after a "code" word first, else the first 4-8 digit number */
function findCode(t: string) {
  const s = t.replace(/[\u200e\u200f\u202a-\u202e]/g, '');
  const m = s.match(/(?:קוד|code|סיסמ|password|pin)[^\d]{0,40}?(\d(?:[ -]?\d){3,7})(?!\d)/i) || s.match(/(?<!\d)(\d{4,8})(?!\d)/);
  return m ? m[1].replace(/\D/g, '') : '';
}
async function smsText(req: Request, u: URL) {
  if (u.searchParams.get('m')) return u.searchParams.get('m')!;
  const raw = await req.text().catch(() => '');
  if (!raw) return '';
  try {
    const j = JSON.parse(raw);
    if (typeof j === 'string') return j;
    if (j && typeof j === 'object') return String(j.m ?? j.text ?? j.message ?? j.body ?? j.content ?? Object.values(j).join(' '));
  } catch { /* not JSON */ }
  if (/^[\w%.-]+=/.test(raw)) { const f = new URLSearchParams(raw); return f.get('m') || f.get('text') || [...f.values()].join(' '); }
  return raw;
}
async function smsIn(req: Request, u: URL) {
  const tok = String(u.searchParams.get('sms') || '');
  const link = tok.length >= 20 ? await get(PRIV, 'sms', await sha(tok)) : null;
  if (!link) return json({ ok: false, err: 'link' }, 404);
  const text = (await smsText(req, u)).slice(0, 600);
  const isPack = /משלוח|חביל|parcel|package|shipment/i.test(text) && !/קוד אימות|verification code/i.test(text);
  const code = isPack ? '' : findCode(text);
  if (!code && !isPack) return json({ ok: false, err: 'nocode' });
  const from = String(u.searchParams.get('from') || '').slice(0, 30);
  const key = await crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', new TextEncoder().encode('pikoro-sms:' + tok)), 'AES-GCM', false, ['encrypt', 'decrypt']);
  const at = Date.now(), iv = crypto.getRandomValues(new Uint8Array(12));
  const uid = String(link.uid);
  const gm = await admin.from('group_members').select('grp').eq('user_id', uid);
  // package SMS (Gal 2026-12-22): kept as text (last 10, encrypted the same way) next to the code, doc id '<uid>_pk'; pwa/packs.js decides what it means
  let body: Obj = { code, from, at };
  if (isPack) {
    let old: unknown[] = [];
    for (const g of gm.data || []) {
      const d = PRIVATE_GROUPS.has(g.grp) ? null : await get(g.grp, 'otp', uid + '_pk');
      if (!d || !d.ct) continue;
      const un = (t: unknown) => Uint8Array.from(atob(String(t).replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
      try { old = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un(d.iv) }, key, un(d.ct)))).sms || []; break; } catch { /* an older link's key */ }
    }
    body = { sms: [...old, { t: text.slice(0, 400), from, at }].slice(-10) };
  }
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(body)));
  let n = 0;
  for (const g of gm.data || []) {
    if (PRIVATE_GROUPS.has(g.grp)) continue;
    await put(g.grp, 'otp', isPack ? uid + '_pk' : uid, { iv: b64(iv), ct: b64(ct), at });
    n++;
  }
  return json({ ok: n > 0, groups: n });
}

/* ---------- Tuya cameras ---------- */
// keys: Supabase secrets, or (Gal 2026-12-22: easier) pasted once in the app's camera card (op camkeys, owner only)
let TUYA_ID = Deno.env.get('TUYA_ID') || '', TUYA_SECRET = Deno.env.get('TUYA_SECRET') || '';
let TUYA_HOST = (Deno.env.get('TUYA_HOST') || 'openapi.tuyaeu.com').replace(/^https?:\/\//, '').replace(/\/.*$/, '');
const ENV_KEYS = !!(TUYA_ID && TUYA_SECRET);
let KEYS_AT = 0;
async function tuyaKeys() {
  if (ENV_KEYS || Date.now() - KEYS_AT < 60000) return;
  KEYS_AT = Date.now();
  const k = await get(PRIV, 'cam', 'keys');
  if (k && k.id && k.secret) {
    if (k.id !== TUYA_ID || k.secret !== TUYA_SECRET) TT = { tok: '', exp: 0 };
    TUYA_ID = String(k.id); TUYA_SECRET = String(k.secret);
    if (k.host) TUYA_HOST = String(k.host);
  }
}
const RELAY_BASE = (Deno.env.get('SUPABASE_URL') || '').replace(/\/+$/, '') + '/functions/v1/buddy';
const RELAY_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || 'x';
const enc = new TextEncoder();
const sha256 = async (t: string) => hex(await crypto.subtle.digest('SHA-256', enc.encode(t)));
async function hmac(key: string, t: string) {
  const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, enc.encode(t)));
}
let TT = { tok: '', exp: 0 };
async function tuya(method: string, path: string, body?: Obj, noTok = false): Promise<Obj> {
  if (!TUYA_ID || !TUYA_SECRET) throw new Error('notuya');
  if (!noTok && Date.now() > TT.exp - 60000) {
    const r = await tuya('GET', '/v1.0/token?grant_type=1', undefined, true);
    if (!r.success) { TT = { tok: '', exp: 0 }; throw new Error('tuya ' + (r.code || '') + ' ' + (r.msg || '')); }
    const x = r.result as Obj;
    TT = { tok: String(x.access_token), exp: Date.now() + Number(x.expire_time || 3600) * 1000 };
  }
  // Tuya's signature: HMAC-SHA256(client_id + access_token + t + nonce + METHOD\nsha256(body)\n\npath?sorted-query)
  const [p0, q0] = path.split('?');
  const q = q0 ? q0.split('&').sort().join('&') : '';
  const b = body ? JSON.stringify(body) : '';
  const t = String(Date.now()), nonce = crypto.randomUUID().replace(/-/g, '');
  const sts = method + '\n' + (await sha256(b)) + '\n\n' + p0 + (q ? '?' + q : '');
  const tok = noTok ? '' : TT.tok;
  const sign = (await hmac(TUYA_SECRET, TUYA_ID + tok + t + nonce + sts)).toUpperCase();
  const h: Record<string, string> = { client_id: TUYA_ID, sign, t, nonce, sign_method: 'HMAC-SHA256', 'Content-Type': 'application/json' };
  if (tok) h.access_token = tok;
  const r = await fetch('https://' + TUYA_HOST + p0 + (q ? '?' + q : ''), { method, headers: h, body: b || undefined });
  const j = await r.json().catch(() => ({ success: false, msg: 'http ' + r.status }));
  if (!j.success && /token/i.test(String(j.msg || '')) && !noTok) TT = { tok: '', exp: 0 };
  return j as Obj;
}
const CAM_CATS = new Set(['sp', 'dghsxj', 'sp_wnq', 'sxt', 'ipc']);
async function camList() {
  const out: Obj[] = [];
  let key = '', raw: Obj[] = [];
  for (let i = 0; i < 5; i++) {
    const r = await tuya('GET', '/v1.0/iot-01/associated-users/devices?size=100' + (key ? '&last_row_key=' + encodeURIComponent(key) : ''));
    if (!r.success) throw new Error('tuya ' + (r.code || '') + ' ' + (r.msg || ''));
    const x = (r.result || {}) as Obj;
    raw = raw.concat((x.devices || []) as Obj[]);
    if (!x.has_more || !x.last_row_key) break;
    key = String(x.last_row_key);
  }
  for (const d of raw) {
    const cat = String(d.category || '');
    if (CAM_CATS.has(cat) || /cam|מצלמ|ipc/i.test(String(d.name || '') + ' ' + String(d.product_name || '')))
      out.push({ id: d.id, name: String(d.name || d.product_name || 'מצלמה'), online: !!d.online, cat });
  }
  return { cams: out, all: raw.length };
}
async function relaySig(host: string, exp: number) { return (await hmac(RELAY_KEY, 'cam|' + host + '|' + exp)).slice(0, 32); }
async function relayUrl(base: string, u: string, exp: number) {
  const host = new URL(u).host;
  return base + '?cam=' + encodeURIComponent(u) + '&e=' + exp + '&s=' + (await relaySig(host, exp));
}
async function camOwner(uid: string, grp: string, claim: boolean): Promise<string | null> {
  const o = await get(PRIV, 'cam', 'owner');
  if (!o || !o.uid) { if (!claim) return null; await put(PRIV, 'cam', 'owner', { uid }); return uid; }
  const owner = String(o.uid);
  if (uid === owner) return owner;
  // an invisible buddy screen of a group the owner is in
  if (grp && (await member(grp, uid)) && (await member(grp, owner)) && !(await get(grp, 'members', uid))) return owner;
  return null;
}
async function camRelay(url: URL) {
  const u = url.searchParams.get('cam') || '', exp = Number(url.searchParams.get('e') || 0), s = url.searchParams.get('s') || '';
  let t: URL;
  try { t = new URL(u); } catch { return new Response('bad', { status: 400, headers: cors }); }
  if (t.protocol !== 'https:' || !exp || Date.now() > exp || s !== (await relaySig(t.host, exp))) return new Response('expired', { status: 403, headers: cors });
  const r = await fetch(t.href);
  const ct = r.headers.get('content-type') || '';
  const base = RELAY_BASE;
  const buf = new Uint8Array(await r.arrayBuffer());
  const head = new TextDecoder().decode(buf.slice(0, 16)).replace(/^\uFEFF/, '').trimStart();
  if (head.startsWith('#EXTM3U') || /mpegurl/i.test(ct)) {
    // playlist (found by its first line, Tuya's links don't always say m3u8): send every link inside it through this relay too
    const txt = new TextDecoder().decode(buf);
    const lines = await Promise.all(txt.split('\n').map(async (ln) => {
      const l = ln.trim();
      if (!l) return ln;
      if (l.startsWith('#')) {
        const m = l.match(/URI="([^"]+)"/);
        if (!m) return ln;
        return l.replace(m[0], 'URI="' + (await relayUrl(base, new URL(m[1], t).href, exp)) + '"');
      }
      return relayUrl(base, new URL(l, t).href, exp);
    }));
    return new Response(lines.join('\n'), { status: r.status, headers: { ...cors, 'Content-Type': 'application/vnd.apple.mpegurl', 'Cache-Control': 'no-store' } });
  }
  return new Response(buf, { status: r.status, headers: { ...cors, 'Content-Type': ct || 'video/mp2t', 'Cache-Control': 'no-store' } });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const url = new URL(req.url);
    if (url.searchParams.has('sms')) { await priv(); return await smsIn(req, url); }
    if (url.searchParams.has('cam')) return await camRelay(url);
    const jwt = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
    const u = jwt ? await admin.auth.getUser(jwt) : null;
    const uid = u && u.data && u.data.user && u.data.user.id;
    if (!uid) return json({ ok: false, err: 'signin' }, 401);
    let b: Obj = {};
    try { b = await req.json(); } catch { /* empty */ }
    await priv();
    switch (b.op) {
      case 'spsave': {
        const ref = String(b.ref || ''), cid = String(b.cid || '').replace(/[^0-9a-fA-F]/g, '');
        if (!ref || cid.length !== 32) return json({ ok: false, err: 'args' }, 400);
        const s = await spRefresh(uid, { ref, cid });
        return json({ ok: true, tok: s.tok, exp: s.exp, sc: s.sc });
      }
      case 'sptoken': {
        const s = await spTok(uid);
        return s ? json({ ok: true, tok: s.tok, exp: s.exp, sc: s.sc }) : json({ ok: false, err: 'nosp' });
      }
      case 'spdel':
        await admin.from('docs').delete().eq('grp', PRIV).eq('coll', 'sp').eq('id', uid);
        return json({ ok: true });
      case 'spnow': {
        const grp = clean(b.grp), owner = String(b.owner || uid);
        if (!(await member(grp, uid)) || !(await member(grp, owner))) return json({ ok: false, err: 'group' }, 403);
        const v = await spNow(owner);
        if (v.on && v.id && b.liked) { const s = await spTok(owner); if (s) v.liked = await spHas(s, String(v.id)); }
        return json({ ok: true, ...v });
      }
      case 'sptokfor': {
        // fast path for buddy screens (Gal 2026-12-14: buttons were slow): the owner's short-lived access token, so the
        // screen talks to Spotify directly. Same rule as spctl: only the owner or an invisible screen of the group.
        const grp = clean(b.grp), owner = String(b.owner || uid);
        if (!(await member(grp, uid)) || !(await member(grp, owner))) return json({ ok: false, err: 'group' }, 403);
        if (uid !== owner && (await get(grp, 'members', uid))) return json({ ok: false, err: 'owner' }, 403);
        const s = await spTok(owner);
        return s ? json({ ok: true, tok: s.tok, exp: s.exp }) : json({ ok: false, err: 'nosp' });
      }
      case 'spctl': {
        // the Spotify remote on a buddy screen (Gal 2026-12-14). Only the owner or an invisible screen of the group
        // (screens have no 'members' doc) may press play/pause/next/prev on the owner's Spotify.
        const grp = clean(b.grp), owner = String(b.owner || uid), k = String(b.k || '');
        if (!(await member(grp, uid)) || !(await member(grp, owner))) return json({ ok: false, err: 'group' }, 403);
        if (uid !== owner && (await get(grp, 'members', uid))) return json({ ok: false, err: 'owner' }, 403);
        const s = await spTok(owner);
        if (!s) return json({ ok: false, err: 'nosp' });
        let path = '', method = 'POST';
        if (k === 'next') path = '/next';
        else if (k === 'prev') path = '/previous';
        else if (k === 'toggle') { const n = await spNow(owner); path = n.on ? '/pause' : '/play'; method = 'PUT'; }
        else if (k === 'like') return json(await spLike(s, String(b.id || '') || String((await spNow(owner)).id || '')));
        else return json({ ok: false, err: 'k' }, 400);
        const r = await fetch('https://api.spotify.com/v1/me/player' + path, { method, headers: { Authorization: 'Bearer ' + s.tok } });
        NOW.delete(owner);
        if (r.status === 403) return json({ ok: false, err: 'premium' });
        return json({ ok: r.status < 300 });
      }
      case 'camkeys': {
        const id = String(b.id || '').trim(), sec = String(b.secret || '').trim();
        let host = String(b.host || '').trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
        if (!/^[A-Za-z0-9]{10,64}$/.test(id) || !/^[A-Za-z0-9]{16,128}$/.test(sec)) return json({ ok: false, err: 'keys' }, 400);
        if (host && !/^openapi[a-z0-9-]*\.tuya[a-z]*\.com$/.test(host)) return json({ ok: false, err: 'host' }, 400);
        const o = await get(PRIV, 'cam', 'owner');
        if (o && o.uid && String(o.uid) !== uid) return json({ ok: false, err: 'owner' }, 403);
        if (!o || !o.uid) await put(PRIV, 'cam', 'owner', { uid });
        await put(PRIV, 'cam', 'keys', { id, secret: sec, host: host || '' });
        KEYS_AT = 0;
        return json({ ok: true });
      }
      case 'camlist': {
        await tuyaKeys();
        if (!TUYA_ID) return json({ ok: false, err: 'notuya' });
        const owner = await camOwner(uid, clean(b.grp), !!b.claim);
        if (!owner) return json({ ok: false, err: 'owner' }, 403);
        const L = await camList();
        return json({ ok: true, mine: owner === uid, ...L });
      }
      case 'camstream': {
        await tuyaKeys();
        const owner = await camOwner(uid, clean(b.grp), false);
        if (!owner) return json({ ok: false, err: 'owner' }, 403);
        const id = String(b.id || '').replace(/[^A-Za-z0-9_-]/g, '');
        if (!id) return json({ ok: false, err: 'args' }, 400);
        const r = await tuya('POST', '/v1.0/devices/' + id + '/stream/actions/allocate', { type: 'hls' });
        if (!r.success) return json({ ok: false, err: 'tuya', code: r.code, msg: r.msg });
        const u = String(((r.result || {}) as Obj).url || '');
        if (!/^https:\/\//.test(u)) return json({ ok: false, err: 'nourl' });
        const exp = Date.now() + 2 * 3600 * 1000;
        return json({ ok: true, url: u, relay: await relayUrl(RELAY_BASE, u, exp) });
      }
      case 'camstatus': {
        // Gal 2026-12-24: frames arrive but are black. The camera's own switches (privacy mode, sleep...) tell why
        await tuyaKeys();
        const owner = await camOwner(uid, clean(b.grp), false);
        if (!owner) return json({ ok: false, err: 'owner' }, 403);
        const id = String(b.id || '').replace(/[^A-Za-z0-9_-]/g, '');
        const r = await tuya('GET', '/v1.0/devices/' + id + '/status');
        if (!r.success) return json({ ok: false, err: 'tuya', code: r.code, msg: r.msg });
        const st: Obj = {};
        for (const x of (r.result || []) as Obj[]) {
          const v = x.value;
          if (typeof v === 'boolean' || typeof v === 'number' || (typeof v === 'string' && v.length <= 24)) st[String(x.code)] = v;
        }
        return json({ ok: true, st });
      }
      case 'camprivacy': {
        // the person tapped "turn privacy mode off" in the viewer: only this one switch, only off
        await tuyaKeys();
        const owner = await camOwner(uid, clean(b.grp), false);
        if (!owner) return json({ ok: false, err: 'owner' }, 403);
        const id = String(b.id || '').replace(/[^A-Za-z0-9_-]/g, '');
        const r = await tuya('POST', '/v1.0/devices/' + id + '/commands', { commands: [{ code: 'basic_private', value: false }] });
        return json({ ok: !!r.success, code: r.code, msg: r.msg });
      }
      case 'camforget': {
        const o = await get(PRIV, 'cam', 'owner');
        if (o && o.uid && String(o.uid) !== uid) return json({ ok: false, err: 'owner' }, 403);
        await admin.from('docs').delete().eq('grp', PRIV).eq('coll', 'cam').eq('id', 'owner');
        return json({ ok: true });
      }
      case 'mkgroup': return await mkgroup(uid, b);
      case 'recode': return await recode(uid, b);
      case 'where': return await where(String(b.g || ''));
      case 'smskey': return json({ ok: true, tok: await smsKey(uid) });
      case 'smsoff': await smsOff(uid); return json({ ok: true });
    }
    return json({ ok: false, err: 'op' }, 400);
  } catch (e) {
    const m = String((e as Error).message || e);
    return json({ ok: false, err: m === 'signin' ? 'signin' : m.slice(0, 120) }, m === 'signin' ? 200 : 500);
  }
});
