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
// Storage: group 'buddy-private' (service role only, no members): coll 'sp' id uid, coll 'fwd' id OLDCODE.
import { createClient } from 'npm:@supabase/supabase-js@2';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const PRIV = 'buddy-private';
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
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

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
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
        return json({ ok: true, ...(await spNow(owner)) });
      }
      case 'mkgroup': return await mkgroup(uid, b);
      case 'recode': return await recode(uid, b);
      case 'where': return await where(String(b.g || ''));
    }
    return json({ ok: false, err: 'op' }, 400);
  } catch (e) {
    const m = String((e as Error).message || e);
    return json({ ok: false, err: m === 'signin' ? 'signin' : m.slice(0, 120) }, m === 'signin' ? 200 : 500);
  }
});
