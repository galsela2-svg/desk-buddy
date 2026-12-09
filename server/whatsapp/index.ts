// Desk buddy WhatsApp bridge (Supabase Edge Function "whatsapp", Verify JWT OFF).
// Lets an owner text their buddy on WhatsApp ("תזכיר לי ב-3...", "קבע פגישה מחר ב-10", "תשלח לב לנועה").
//
// Secrets (Supabase > Edge Functions > Secrets):
//   WA_TOKEN       Meta access token (permanent System User token)
//   WA_PHONE_ID    Phone number ID from WhatsApp > API Setup
//   WA_VERIFY      any word you choose; the same word goes into Meta's webhook "Verify token"
//   WA_APP_SECRET  (optional, recommended) Meta App secret, to check that calls really come from Meta
//
// GET  ?hub.mode=subscribe&hub.verify_token=..&hub.challenge=..   Meta webhook check
// POST (from Meta)                     incoming WhatsApp messages
// POST {op:'pair'}   (app, signed in)  -> {code}  one-time code; the owner sends "חיבור CODE" on WhatsApp
// POST {op:'reply', id, text} (app)    sends the buddy's answer to a command back to WhatsApp
// POST {op:'status'} (app)             -> {linked}
//
// Storage: docs rows in the owner's group. coll 'walink' id CODE (pairing, 15 min),
// coll 'wa' id 'u_'+uid {num} and coll 'wanum' id NUM {grp, uid} (link), coll 'cmd' id wamid {text, to, at, wa, done}.
import { createClient } from 'npm:@supabase/supabase-js@2';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const TOKEN = Deno.env.get('WA_TOKEN') || '';
const PHONE_ID = Deno.env.get('WA_PHONE_ID') || '';
const VERIFY = Deno.env.get('WA_VERIFY') || '';
const APP_SECRET = Deno.env.get('WA_APP_SECRET') || '';
const LINKS = 'wa-links'; // pseudo group that holds number -> owner links (service role only)
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

async function send(to: string, text: string) {
  if (!TOKEN || !PHONE_ID) return;
  await fetch(`https://graph.facebook.com/v21.0/${PHONE_ID}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'text', text: { body: text.slice(0, 4000) } }),
  }).catch(() => {});
}

async function validSig(raw: string, sig: string | null) {
  if (!APP_SECRET) return true;
  if (!sig?.startsWith('sha256=')) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(APP_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(raw)));
  const hex = [...mac].map((b) => b.toString(16).padStart(2, '0')).join('');
  return hex === sig.slice(7);
}

// links live in docs under a group row 'wa-links' that only the service role writes
async function ensureLinksGroup() {
  await admin.from('groups').upsert({ code: LINKS }, { onConflict: 'code', ignoreDuplicates: true });
}
const getDoc = async (grp: string, coll: string, id: string) =>
  (await admin.from('docs').select('data').eq('grp', grp).eq('coll', coll).eq('id', id).maybeSingle()).data?.data ?? null;
const putDoc = (grp: string, coll: string, id: string, data: unknown) =>
  admin.from('docs').upsert({ grp, coll, id, data, at: Date.now(), updated_at: new Date().toISOString() });

async function who(req: Request) {
  const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const { data } = await admin.auth.getUser(jwt);
  const uid = data?.user?.id;
  if (!uid) return null;
  const m = await admin.from('group_members').select('grp').eq('user_id', uid).neq('grp', LINKS).limit(1).maybeSingle();
  return m.data ? { uid, grp: m.data.grp as string } : null;
}

async function incoming(num: string, wamid: string, text: string) {
  await ensureLinksGroup();
  const link = await getDoc(LINKS, 'wanum', num);
  const pair = text.match(/(?:חיבור|connect)\s*(\d{6})/i);
  if (pair) {
    const p = await getDoc(LINKS, 'walink', pair[1]);
    if (!p || Date.now() - p.at > 15 * 60e3) return send(num, 'הקוד לא תקף. יוצרים קוד חדש באפליקציה: הגדרות > קול, דיבור וזיכרון > וואטסאפ.');
    await putDoc(LINKS, 'wanum', num, { grp: p.grp, uid: p.uid });
    await putDoc(p.grp, 'wa', 'u_' + p.uid, { num: num.slice(0, -4).replace(/\d/g, '•') + num.slice(-4) });
    await admin.from('docs').delete().eq('grp', LINKS).eq('coll', 'walink').eq('id', pair[1]);
    return send(num, 'מחוברים! מעכשיו אפשר לכתוב לי פה. למשל: "תזכיר לי ב-15:00 להתקשר", "מה יש לי היום ביומן", "תשלח לב לכולם".');
  }
  if (!link) return send(num, 'היי! כדי לדבר איתי פה, פותחים את האפליקציה של הבאדי > הגדרות > קול, דיבור וזיכרון > וואטסאפ, ושולחים לי את הקוד.');
  const at = Date.now();
  await putDoc(link.grp, 'cmd', wamid, { text: text.slice(0, 500), to: link.uid, at, via: 'wa', done: 0 });
  // wait a little for the app to answer; otherwise say it got it
  for (let i = 0; i < 9; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    const d = await getDoc(link.grp, 'cmd', wamid);
    if (d?.done) return;
  }
  await send(num, 'קיבלתי. אטפל בזה ברגע שהאפליקציה שלי תהיה פתוחה.');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const u = new URL(req.url);
  if (req.method === 'GET') {
    if (u.searchParams.get('hub.mode') === 'subscribe' && VERIFY && u.searchParams.get('hub.verify_token') === VERIFY)
      return new Response(u.searchParams.get('hub.challenge') || '', { status: 200 });
    return new Response('buddy whatsapp ok', { status: 200 });
  }
  const raw = await req.text();
  let body: any = {};
  try { body = JSON.parse(raw); } catch { return json({ error: 'bad json' }, 400); }

  if (body.object === 'whatsapp_business_account') {
    if (!(await validSig(raw, req.headers.get('x-hub-signature-256')))) return json({ error: 'bad signature' }, 401);
    const jobs: Promise<unknown>[] = [];
    for (const e of body.entry || []) for (const c of e.changes || []) for (const m of c.value?.messages || []) {
      const text = m.type === 'text' ? m.text?.body : m.type === 'button' ? m.button?.text : '';
      if (text) jobs.push(incoming(m.from, m.id, text));
      else jobs.push(send(m.from, 'כרגע אני מבין רק הודעות טקסט.'));
    }
    // answer Meta fast, keep working in the background
    // @ts-ignore EdgeRuntime exists on Supabase
    if (typeof EdgeRuntime !== 'undefined') EdgeRuntime.waitUntil(Promise.all(jobs)); else await Promise.all(jobs);
    return json({ ok: 1 });
  }

  const me = await who(req);
  if (!me) return json({ error: 'not signed in or no group' }, 401);
  await ensureLinksGroup();
  if (body.op === 'pair') {
    const code = String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));
    await putDoc(LINKS, 'walink', code, { grp: me.grp, uid: me.uid, at: Date.now() });
    return json({ code });
  }
  if (body.op === 'status') return json({ linked: await getDoc(me.grp, 'wa', 'u_' + me.uid) });
  if (body.op === 'unlink') {
    const rows = await admin.from('docs').select('id,data').eq('grp', LINKS).eq('coll', 'wanum');
    for (const r of rows.data || []) if (r.data?.uid === me.uid) await admin.from('docs').delete().eq('grp', LINKS).eq('coll', 'wanum').eq('id', r.id);
    await admin.from('docs').delete().eq('grp', me.grp).eq('coll', 'wa').eq('id', 'u_' + me.uid);
    return json({ ok: 1 });
  }
  if (body.op === 'reply') {
    const id = String(body.id || '');
    const d = await getDoc(me.grp, 'cmd', id);
    if (!d || d.to !== me.uid) return json({ error: 'no such command' }, 404);
    if (d.done) return json({ ok: 1, already: 1 });
    await putDoc(me.grp, 'cmd', id, { ...d, done: 1, answer: String(body.text || '').slice(0, 2000) });
    const rows = await admin.from('docs').select('id,data').eq('grp', LINKS).eq('coll', 'wanum');
    const num = (rows.data || []).find((r) => r.data?.uid === me.uid)?.id;
    if (num && body.text) await send(num, String(body.text));
    return json({ ok: 1 });
  }
  return json({ error: 'unknown op' }, 400);
});
