// Supabase Edge Function "eink" (Verify JWT off: the panel sends no Supabase token). Deploy:
//   supabase functions deploy eink --no-verify-jwt --project-ref zxxqsrasgarioncpvgde
//
// The e-ink calendar (Gal 2026-12-15): a TRMNL 7.5" kit (Seeed XIAO ESP32-S3 PLUS, 800x480, 1 bit) runs the official
// TRMNL firmware with its server set to  https://<project>.supabase.co/functions/v1/eink  (captive portal:
// Advanced Settings > Server). The firmware speaks the TRMNL "BYOS" protocol:
//   GET  .../api/setup    header ID = MAC                     -> {status:200, api_key, friendly_id, image_url}
//   GET  .../api/display  headers ID, Access-Token, Battery-Voltage, RSSI, FW-Version
//                                                            -> {status:0, image_url, filename, refresh_rate}
//   POST .../api/log
// A new panel shows a 6-digit code; the phone app (pwa/einklink.js) links it with op 'link' and gets a render key
// (rk) that travels to Pikoro's brain inside the encrypted vault (buddyEink1). The brain draws the calendar
// (brain/eink.py) and posts it with op 'img'. The panel only ever downloads that picture, with its own key.
// The filename is the picture's hash, so an unchanged calendar costs the panel no redraw.
// Storage: group 'eink-private' (service role only): coll 'dev' id MAC, coll 'code' id code, coll 'img' id MAC.
// Rows have at = null, so cleanup_old() never removes a panel.
import { createClient } from 'npm:@supabase/supabase-js@2';

const SUPA = Deno.env.get('SUPABASE_URL')!;
const admin = createClient(SUPA, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const PRIV = 'eink-private';
const BASE = SUPA.replace(/\/+$/, '') + '/functions/v1/eink';
const SITE = 'https://galsela2-svg.github.io/desk-buddy/eink/';
// Pictures go to the panel from public Storage (path holds the panel's secret key), not from this function:
// the factory firmware (1.5.x) needs a Content-Length header and the body right after the headers,
// which a function's streamed answer doesn't give ("WiFi connected, TRMNL content malformed", Gal 2026-12-31).
const BUCKET = 'eink';
const pub = (path: string) => `${SUPA.replace(/\/+$/, '')}/storage/v1/object/public/${BUCKET}/${path}`;
async function store(path: string, b: Uint8Array, old?: unknown) {
  const r = await admin.storage.from(BUCKET).upload(path, b, { contentType: b[0] === 0x89 ? 'image/png' : 'image/bmp', upsert: true, cacheControl: '3600' });
  if (r.error) throw new Error('storage: ' + r.error.message);
  if (old && old !== path) await admin.storage.from(BUCKET).remove([String(old)]).catch(() => {});
  return pub(path);
}
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const isPng = (b: Uint8Array) => b.length > 24 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
const bmpResp = (b: Uint8Array) => new Response(b, { headers: { 'Content-Type': isPng(b) ? 'image/png' : 'image/bmp', 'Cache-Control': 'no-store', 'Content-Length': String(b.length) } });
type Obj = Record<string, unknown>;

let ready = false;
async function init() {
  if (ready) return;
  await admin.from('groups').upsert({ code: PRIV }, { onConflict: 'code', ignoreDuplicates: true });
  await admin.storage.createBucket(BUCKET, { public: true }).catch(() => {}); // fails harmlessly when it exists
  ready = true;
}
async function put(coll: string, id: string, data: Obj) {
  const r = await admin.from('docs').upsert({ grp: PRIV, coll, id, data, at: null, updated_at: new Date().toISOString() });
  if (r.error) throw new Error(r.error.message);
}
async function get(coll: string, id: string): Promise<Obj | null> {
  const r = await admin.from('docs').select('data').eq('grp', PRIV).eq('coll', coll).eq('id', id).maybeSingle();
  return (r.data && (r.data.data as Obj)) || null;
}
async function del(coll: string, id: string) {
  await admin.from('docs').delete().eq('grp', PRIV).eq('coll', coll).eq('id', id);
}
const rnd = (n: number) => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');
const macOf = (s: string | null) => String(s || '').toUpperCase().replace(/[^0-9A-F:]/g, '').slice(0, 17);

async function newCode(mac: string): Promise<string> {
  for (let i = 0; i < 20; i++) {
    const c = String(100000 + Math.floor(Math.random() * 900000));
    if (!(await get('code', c))) { await put('code', c, { mac, at: Date.now() }); return c; }
  }
  throw new Error('no code');
}

/* ---------- the panel ---------- */
async function setup(req: Request) {
  const mac = macOf(req.headers.get('ID'));
  if (!mac) return json({ status: 404, message: 'no ID' }, 200);
  let d = await get('dev', mac);
  if (d && d.code) await del('code', String(d.code));
  // A panel that asks to be set up again gets a new key and must be linked again in the app,
  // so knowing a panel's MAC address is never enough to read its calendar.
  d = { key: rnd(24), code: await newCode(mac), fw: req.headers.get('FW-Version') || '', made: Date.now() };
  await put('dev', mac, d);
  return json({ status: 200, api_key: d.key, friendly_id: d.code, image_url: SITE + 'pair.bmp', message: 'Pikoro e-ink' });
}

function nightLeft(night: boolean): number {
  if (!night) return 0;
  const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(new Date());
  const h = Number(p.find(x => x.type === 'hour')!.value), m = Number(p.find(x => x.type === 'minute')!.value);
  if (h >= 6 && h < 22) return 0;
  const mins = h >= 22 ? (24 - h) * 60 - m + 6 * 60 : 6 * 60 - (h * 60 + m);
  return mins * 60 + 120; // wake at about 06:02
}

async function display(req: Request) {
  const mac = macOf(req.headers.get('ID')), tok = String(req.headers.get('Access-Token') || '');
  const d = mac ? await get('dev', mac) : null;
  if (!d || !tok || d.key !== tok) return json({ status: 500, message: 'unknown panel, set up again' }); // firmware forgets its key and calls /api/setup
  const bat = Number(req.headers.get('Battery-Voltage')) || 0;
  const info = { seen: Date.now(), bat: bat || d.bat || 0, rssi: Number(req.headers.get('RSSI')) || 0, fw: req.headers.get('FW-Version') || d.fw || '' };
  if (!d.grp) {
    let code = String(d.code || '');
    if (!code || !(await get('code', code))) code = await newCode(mac);
    let url = `${BASE}/screen?d=${encodeURIComponent(mac)}&k=${d.key}`, pp = d.pp;
    try { if (d.ppc !== code || !d.pp) { pp = `${d.key}/pair-${code}.bmp`; await store(String(pp), await pairScreen(code), d.pp); } url = pub(String(pp)); } catch (_) { /* keep the function URL */ }
    await put('dev', mac, { ...d, ...info, code, pp, ppc: code });
    return json({ status: 0, image_url: url, filename: 'pair-' + code, refresh_rate: 30, update_firmware: false, reset_firmware: false, special_function: 'none' });
  }
  await put('dev', mac, { ...d, ...info });
  const im = await get('img', mac);
  if (!im || !im.h) return json({ status: 0, image_url: SITE + 'wait.bmp', filename: 'wait-1', refresh_rate: 60, update_firmware: false, reset_firmware: false, special_function: 'none' });
  const every = Math.max(5, Number(im.every) || 15) * 60;
  return json({ status: 0, image_url: im.url ? String(im.url) : `${BASE}/img?d=${encodeURIComponent(mac)}&k=${d.key}&h=${im.h}`, filename: 'cal-' + im.h,
    refresh_rate: nightLeft(!!im.night) || every, update_firmware: false, reset_firmware: false, special_function: 'none' });
}

const b64d = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0));
let tpl: { bmp: Uint8Array; dig: { box: number[]; g: Record<string, [number, number, number, number, string[]]> } } | null = null;
async function pairScreen(code: string): Promise<Uint8Array> {
  if (!tpl) {
    const [b, j] = await Promise.all([fetch(SITE + 'pair.bmp').then(r => r.arrayBuffer()), fetch(SITE + 'digits.json').then(r => r.json())]);
    tpl = { bmp: new Uint8Array(b), dig: j };
  }
  const out = tpl.bmp.slice();
  const [bx, by, bw, bh] = tpl.dig.box;
  const G = tpl.dig.g;
  const gap = 6, wTot = [...code].reduce((a, ch) => a + G[ch][0], 0) + gap * (code.length - 1);
  let x = Math.round(bx + (bw - wTot) / 2);
  const top = Math.round(by + (bh - 96) / 2) - 8;
  const black = (px: number, py: number) => { // BMP rows are bottom-up, 100 bytes each, bit 0 = black (palette[0])
    if (px < 0 || px >= 800 || py < 0 || py >= 480) return;
    const i = 62 + (479 - py) * 100 + (px >> 3);
    out[i] &= ~(0x80 >> (px & 7));
  };
  for (const ch of code) {
    const [adv, ox, oy, , rows] = G[ch];
    rows.forEach((hex, ry) => { let v = BigInt('0x' + hex), bit = 0; while (v) { if (v & 1n) black(x + ox + bit, top + oy + ry); v >>= 1n; bit++; } });
    x += adv + gap;
  }
  return out;
}

/* ---------- the app and the brain ---------- */
async function userOf(req: Request): Promise<string | null> {
  const t = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (!t) return null;
  const r = await admin.auth.getUser(t);
  return r.data?.user?.id || null;
}
async function member(grp: string, uid: string) {
  const r = await admin.from('group_members').select('user_id').eq('grp', grp).eq('user_id', uid).maybeSingle();
  return !!r.data;
}
async function byRk(b: Obj): Promise<[string, Obj] | null> {
  const mac = macOf(String(b.dev || ''));
  const d = mac ? await get('dev', mac) : null;
  if (!d || !d.grp || !d.rk || d.rk !== b.rk) return null;
  return [mac, d];
}

async function api(req: Request, b: Obj) {
  switch (b.op) {
    case 'link': {
      const uid = await userOf(req);
      if (!uid) return json({ error: 'signin' }, 401);
      const grp = String(b.grp || '');
      if (!grp || !(await member(grp, uid))) return json({ error: 'group' }, 403);
      const code = String(b.code || '').replace(/\D/g, '');
      const c = code.length === 6 ? await get('code', code) : null;
      if (!c || Date.now() - Number(c.at || 0) > 7 * 864e5) return json({ error: 'code' }, 404);
      const mac = String(c.mac);
      const d = await get('dev', mac);
      if (!d) return json({ error: 'code' }, 404);
      const rk = rnd(32);
      await put('dev', mac, { ...d, grp, owner: uid, rk, code: '', linked: Date.now() });
      await del('code', code);
      await del('img', mac);
      return json({ ok: true, dev: mac, rk });
    }
    case 'unlink': {
      const uid = await userOf(req);
      const mac = macOf(String(b.dev || ''));
      const d = mac ? await get('dev', mac) : null;
      const hit = await byRk(b);
      if (!d || (!hit && (!uid || d.owner !== uid))) return json({ error: 'not yours' }, 403);
      await put('dev', mac, { key: d.key, fw: d.fw, made: d.made, code: '' });
      await del('img', mac);
      return json({ ok: true });
    }
    case 'status': {
      const L = Array.isArray(b.devs) ? (b.devs as Obj[]).slice(0, 8) : [];
      const out = [];
      for (const x of L) {
        const hit = await byRk(x);
        if (!hit) { out.push({ id: x.dev, ok: false }); continue; }
        const [mac, d] = hit, im = await get('img', mac);
        out.push({ id: mac, ok: true, seen: d.seen || 0, bat: d.bat || 0, rssi: d.rssi || 0, fw: d.fw || '', drawn: im ? im.at : 0 });
      }
      return json({ ok: true, devs: out });
    }
    case 'peek': {
      const hit = await byRk(b);
      if (!hit) return json({ error: 'not yours' }, 403);
      const im = await get('img', hit[0]);
      return json({ ok: true, img: im ? im.b64 : null, at: im ? im.at : 0 });
    }
    case 'img': {
      const hit = await byRk(b);
      if (!hit) return json({ error: 'not yours' }, 403);
      const s = String(b.img || '');
      // 1-bit BMP ('Qk' = "BM"), or in gray mode a 2-bit grayscale PNG ('iVBOR' = "\x89PNG", firmware 1.6+)
      if (s.length > 200000 || !(s.startsWith('Qk') || s.startsWith('iVBOR'))) return json({ error: 'bad image' }, 400);
      const bytes = b64d(s);
      if (s.startsWith('Qk') ? bytes.length !== 48062 : !(isPng(bytes) && new DataView(bytes.buffer).getUint32(16) === 800 &&
        new DataView(bytes.buffer).getUint32(20) === 480 && bytes[24] === 2 && bytes[25] === 0)) return json({ error: 'bad size' }, 400);
      const [mac, d] = hit, old = await get('img', mac), hh = String(b.h || '').replace(/[^0-9a-f]/g, '').slice(0, 16) || 'x';
      let url = '', path = '';
      if (!String(mac).startsWith('5E:')) { // real panels only; the app's simulator reads b64
        path = `${d.key}/cal-${hh}.${bytes[0] === 0x89 ? 'png' : 'bmp'}`;
        try { url = await store(path, bytes, old && old.path); } catch (_) { path = ''; }
      }
      await put('img', mac, { url, path, b64: s, h: String(b.h || '').replace(/[^0-9a-f]/g, '').slice(0, 16) || 'x', every: Number(b.every) || 15, night: b.night ? 1 : 0, at: Date.now() });
      // Mirrored panels (Gal 2026-12-31): a real panel with mirrorGrp shows what any panel of that group was last given,
      // so a panel linked from another phone still gets this Pikoro's calendar.
      try {
        const mr = await admin.from('docs').select('id,data').eq('grp', PRIV).eq('coll', 'dev').eq('data->>mirrorGrp', String(d.grp));
        for (const row of mr.data || []) {
          const mm = String(row.id), md = row.data as Obj;
          if (mm === mac || mm.startsWith('5E:') || !md || !md.key) continue;
          const mo = await get('img', mm), mp = `${md.key}/cal-${hh}.${bytes[0] === 0x89 ? 'png' : 'bmp'}`;
          let mu = '';
          try { mu = await store(mp, bytes, mo && mo.path); } catch (_) { continue; }
          await put('img', mm, { url: mu, path: mp, b64: s, h: hh, every: Number(b.every) || 15, night: b.night ? 1 : 0, at: Date.now() });
        }
      } catch (_) { /* mirrors are best effort */ }
      return json({ ok: true, bat: d.bat || 0, seen: d.seen || 0 });
    }
    default: return json({ error: 'unknown op' }, 400);
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    await init();
    const u = new URL(req.url), p = u.pathname.replace(/\/+$/, '');
    if (p.endsWith('/api/setup')) return await setup(req);
    if (p.endsWith('/api/display')) return await display(req);
    if (p.endsWith('/api/log')) {
      const mac = macOf(req.headers.get('ID')), d = mac ? await get('dev', mac) : null;
      if (d && d.key === req.headers.get('Access-Token')) await put('dev', mac, { ...d, log: (await req.text()).slice(0, 3000), logAt: Date.now() });
      return json({ status: 200 });
    }
    if (p.endsWith('/screen') || p.endsWith('/img')) {
      const mac = macOf(u.searchParams.get('d')), d = mac ? await get('dev', mac) : null;
      if (!d || d.key !== u.searchParams.get('k')) return new Response('no', { status: 404 });
      if (p.endsWith('/screen')) return bmpResp(await pairScreen(String(d.code || '------')));
      const im = await get('img', mac);
      if (!im) return new Response('no', { status: 404 });
      return bmpResp(b64d(String(im.b64)));
    }
    if (req.method === 'POST') return await api(req, await req.json().catch(() => ({})));
    return json({ ok: true, hello: 'pikoro eink' });
  } catch (e) {
    return json({ error: String((e as Error)?.message || e) }, 500);
  }
});
