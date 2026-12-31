// Desk buddy on the wrist (Supabase Edge Function "watch", Verify JWT OFF).
// The CMF Watch Pro 2 app "pikoro" reaches the internet only through FMC Companion on the phone (http.get, https,
// answers of at most 2048 bytes, URL of at most 123 bytes). So this function answers in short ASCII lines.
//
// Pairing: the watch shows a 6-letter code and asks GET ?p=CODE every few seconds. The owner types the code in the
// buddy app (watch.html), which POSTs {op:'pair', code, grp} with their sign-in token. We then hand the watch its own
// key once: "P1 <key>". The watch keeps the key and from then on asks GET ?k=KEY&s=SINCE[&a=heart|hug|five].
//
// Answer to ?k= :
//   OK <now ms, base 36>
//   L <my eye colour rrggbb> <my ring colour rrggbb> <eye style>
//   S <mode> <face>        (what the buddy does on its other screens, if seen in the last 10 minutes)
//   E <at ms base 36> <kind> <sender eye colour rrggbb>      (newest last, at most 6, only for me, only after SINCE)
// Unknown key: "X". Kinds: heart hug five msg poop food visit pat.
//
// Storage (docs table): group 'watch-links' (service role only): coll 'wpair' id CODE {grp,uid,key,at},
// coll 'wkey' id KEY {grp,uid,at}. Sending from the watch adds a normal 'msgs' doc {from,to:['all'],at,kind,via:'watch'}.
import { createClient } from 'npm:@supabase/supabase-js@2';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const LINKS = 'watch-links';
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};
const text = (b: string, status = 200) => new Response(b, { status, headers: { ...cors, 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const hex = (v: unknown, d: string) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.slice(1).toLowerCase() : d);
const KINDS = new Set(['heart', 'hug', 'five', 'msg', 'poop', 'food', 'visit', 'pat']);
const SEND = new Set(['heart', 'hug', 'five']);

async function put(grp: string, coll: string, id: string, data: Record<string, unknown>, by?: string) {
  const at = Date.now();
  const r = await admin.from('docs').upsert({ grp, coll, id, data, at, ...(by ? { created_by: by } : {}), updated_at: new Date().toISOString() });
  if (r.error) throw new Error(r.error.message);
}
async function get(grp: string, coll: string, id: string) {
  const r = await admin.from('docs').select('data').eq('grp', grp).eq('coll', coll).eq('id', id).maybeSingle();
  return (r.data && (r.data.data as Record<string, unknown>)) || null;
}
const rand = (n: number) => {
  const a = crypto.getRandomValues(new Uint8Array(n));
  return [...a].map((b) => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
};

async function pair(req: Request) {
  const jwt = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  const u = jwt ? await admin.auth.getUser(jwt) : null;
  const uid = u && u.data && u.data.user && u.data.user.id;
  if (!uid) return json({ ok: false, err: 'signin' }, 401);
  let b: Record<string, unknown> = {};
  try { b = await req.json(); } catch { /* empty */ }
  const code = String(b.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const grp = String(b.grp || '').toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(code)) return json({ ok: false, err: 'code' }, 400);
  const m = await admin.from('group_members').select('user_id').eq('grp', grp).eq('user_id', uid).maybeSingle();
  if (!m.data) return json({ ok: false, err: 'group' }, 403);
  const key = rand(20);
  await admin.from('groups').upsert({ code: LINKS }, { onConflict: 'code', ignoreDuplicates: true });
  await put(LINKS, 'wkey', key, { grp, uid, at: Date.now() });
  await put(LINKS, 'wpair', code, { grp, uid, key, at: Date.now() });
  return json({ ok: true });
}

async function poll(code: string) {
  code = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const p = await get(LINKS, 'wpair', code);
  if (!p || Date.now() - Number(p.at) > 15 * 60e3) return text('P0');
  await admin.from('docs').delete().eq('grp', LINKS).eq('coll', 'wpair').eq('id', code);
  return text('P1 ' + p.key);
}

async function state(key: string, since: number, act: string) {
  const k = await get(LINKS, 'wkey', key.replace(/[^a-z0-9]/g, ''));
  if (!k) return text('X');
  const grp = String(k.grp), uid = String(k.uid), now = Date.now();
  if (SEND.has(act)) {
    await put(grp, 'msgs', 'w' + now.toString(36) + rand(4), { from: uid, to: ['all'], at: now, kind: act, via: 'watch' }, uid);
  }
  const looks = await admin.from('docs').select('id,data').eq('grp', grp).eq('coll', 'look');
  const look: Record<string, Record<string, unknown>> = {};
  for (const r of looks.data || []) look[r.id] = (r.data || {}) as Record<string, unknown>;
  const mine = look[uid] || {};
  const st = String(mine.st || 'soft').replace(/[^a-zA-Z0-9]/g, '').slice(0, 12) || 'soft';
  const lines = ['OK ' + now.toString(36), 'L ' + hex(mine.eye, '9ff3e1') + ' ' + hex(mine.ring, hex(mine.eye, 'ffd34d')) + ' ' + st];
  // what the buddy is doing right now on its other screens (live.js writes coll 'state' id uid)
  const s = await get(grp, 'state', uid);
  if (s && now - Number(s.at) < 10 * 60e3) {
    const w = (v: unknown) => String(v || '-').replace(/[^a-zA-Z]/g, '').slice(0, 12) || '-';
    lines.push('S ' + w(s.mode) + ' ' + w(s.face));
  }
  const from = Math.max(since || 0, now - 30 * 60e3);
  const ev: { at: number; kind: string; c: string }[] = [];
  for (const coll of ['msgs', 'live']) {
    const r = await admin.from('docs').select('data,at').eq('grp', grp).eq('coll', coll).gt('at', from).order('at', { ascending: false }).limit(12);
    for (const x of r.data || []) {
      const d = (x.data || {}) as Record<string, unknown>;
      const to = Array.isArray(d.to) ? d.to : [];
      if (d.from === uid || !(to.includes(uid) || to.includes('all'))) continue;
      let kind = String(coll === 'msgs' ? d.kind : d.k);
      if (coll === 'msgs' && (kind === 'text' || kind === 'quick' || kind === 'img' || kind === 'voice')) kind = 'msg';
      if (!KINDS.has(kind)) continue;
      const fl = look[String(d.from)] || {};
      ev.push({ at: Number(d.at) || Number(x.at), kind, c: hex(fl.eye, 'ffd34d') });
    }
  }
  ev.sort((a, b) => a.at - b.at);
  for (const e of ev.slice(-6)) lines.push('E ' + e.at.toString(36) + ' ' + e.kind + ' ' + e.c);
  return text(lines.join('\n'));
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    if (req.method === 'POST') return await pair(req);
    const u = new URL(req.url);
    const p = u.searchParams.get('p');
    if (p) return await poll(p);
    const k = u.searchParams.get('k');
    if (k) return await state(k, parseInt(u.searchParams.get('s') || '0', 36) || 0, u.searchParams.get('a') || '');
    return text('pikoro watch');
  } catch (e) {
    return text('ERR ' + String(e).slice(0, 80), 500);
  }
});
