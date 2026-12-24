// Desk buddy Telegram bridge (Supabase Edge Function "telegram", Verify JWT OFF).
// Text your buddy in Telegram: "תזכיר לי ב-3 להתקשר", "מה יש לי היום ביומן", "תשלח לב לכולם".
//
// Secret (Supabase > Edge Functions > Secrets):  TG_TOKEN = the token BotFather gives you.
// One-time: open  https://<project>.supabase.co/functions/v1/telegram?setup=1  in a browser.
//
// POST (from Telegram, with our secret header)  incoming messages
// POST {op:'pair'}   (app, signed in)  -> {code, bot}  then the app opens t.me/<bot>?start=CODE
// POST {op:'reply', id, text} (app)    sends the buddy's answer back to Telegram
// POST {op:'status'} / {op:'unlink'} (app)
//
// Storage (docs table): group 'tg-links' (service role only): coll 'tglink' id CODE {grp,uid,at}, coll 'tgchat' id CHAT {grp,uid}.
// Owner's group: coll 'tg' id 'u_'+uid {name}, coll 'cmd' id 'tg_'+update_id {text,to,at,via:'tg',done}.
import { createClient } from 'npm:@supabase/supabase-js@2';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const TOKEN = Deno.env.get('TG_TOKEN') || '';
const LINKS = 'tg-links';
const API = (m: string) => `https://api.telegram.org/bot${TOKEN}/${m}`;
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

let SECRET = '';
async function secret() {
  if (!SECRET) {
    const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('buddy:' + TOKEN)));
    SECRET = [...h].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 48);
  }
  return SECRET;
}
const tg = (m: string, body: unknown) =>
  fetch(API(m), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json()).catch(() => null);
const send = (chat: string | number, text: string) => tg('sendMessage', { chat_id: chat, text: text.slice(0, 4000) });

let BOT = '';
async function botName() {
  if (!BOT) { const r = await tg('getMe', {}); BOT = r?.result?.username || ''; }
  return BOT;
}

const getDoc = async (grp: string, coll: string, id: string) =>
  (await admin.from('docs').select('data').eq('grp', grp).eq('coll', coll).eq('id', id).maybeSingle()).data?.data ?? null;
const putDoc = (grp: string, coll: string, id: string, data: unknown) =>
  admin.from('docs').upsert({ grp, coll, id, data, at: Date.now(), updated_at: new Date().toISOString() });
const ensureLinks = () => admin.from('groups').upsert({ code: LINKS }, { onConflict: 'code', ignoreDuplicates: true });

async function who(req: Request) {
  const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const { data } = await admin.auth.getUser(jwt);
  const uid = data?.user?.id;
  if (!uid) return null;
  const m = await admin.from('group_members').select('grp').eq('user_id', uid).not('grp', 'in', `(${LINKS},wa-links)`).limit(1).maybeSingle();
  return m.data ? { uid, grp: m.data.grp as string } : null;
}

async function incoming(upd: any) {
  const msg = upd.message || upd.edited_message;
  if (!msg?.chat) return;
  const chat = String(msg.chat.id), text: string = msg.text || '';
  if (!text) return send(chat, 'כרגע אני מבין רק הודעות טקסט.');
  await ensureLinks();
  const pair = text.match(/^\/start\s+(\d{6})|(?:חיבור|connect)\s*(\d{6})/i);
  if (pair) {
    const code = pair[1] || pair[2];
    const p = await getDoc(LINKS, 'tglink', code);
    if (!p || Date.now() - p.at > 15 * 60e3) return send(chat, 'הקוד לא תקף. יוצרים חדש באפליקציה: הגדרות > קול, דיבור וזיכרון > טלגרם.');
    await putDoc(LINKS, 'tgchat', chat, { grp: p.grp, uid: p.uid });
    await putDoc(p.grp, 'tg', 'u_' + p.uid, { name: msg.from?.first_name || '' });
    await admin.from('docs').delete().eq('grp', LINKS).eq('coll', 'tglink').eq('id', code);
    return send(chat, 'מחוברים! מעכשיו אפשר לכתוב לי פה. למשל: "תזכיר לי ב-15:00 להתקשר", "מה יש לי היום ביומן", "תשלח לב לכולם".');
  }
  const link = await getDoc(LINKS, 'tgchat', chat);
  if (!link) return send(chat, 'היי! כדי לדבר איתי פה, פותחים את האפליקציה של הבאדי > הגדרות > קול, דיבור וזיכרון > טלגרם, ולוחצים "חיבור לטלגרם".');
  const id = 'tg_' + upd.update_id;
  await putDoc(link.grp, 'cmd', id, { text: text.slice(0, 500), to: link.uid, at: Date.now(), via: 'tg', done: 0 });
  tg('sendChatAction', { chat_id: chat, action: 'typing' });
  for (let i = 0; i < 9; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    if ((await getDoc(link.grp, 'cmd', id))?.done) return;
  }
  await send(chat, 'קיבלתי. אטפל בזה ברגע שהאפליקציה שלי תהיה פתוחה.');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const u = new URL(req.url);
  if (req.method === 'GET') {
    if (u.searchParams.get('setup')) {
      if (!TOKEN) return new Response('חסר הסוד TG_TOKEN ב-Supabase.', { status: 200, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
      const hook = `https://${u.host}/functions/v1/telegram`;
      const r = await tg('setWebhook', { url: hook, secret_token: await secret(), allowed_updates: ['message', 'edited_message'] });
      const name = await botName();
      return new Response(r?.ok ? `מוכן! הבוט @${name} מחובר. חוזרים לאפליקציה של הבאדי ולוחצים "חיבור לטלגרם".` : 'נכשל: ' + JSON.stringify(r), { status: 200, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    }
    return new Response('buddy telegram ok', { status: 200 });
  }
  let body: any = {};
  try { body = await req.json(); } catch { return json({ error: 'bad json' }, 400); }

  if (body.update_id !== undefined) {
    if (req.headers.get('x-telegram-bot-api-secret-token') !== (await secret())) return json({ error: 'bad secret' }, 401);
    // @ts-ignore EdgeRuntime exists on Supabase
    if (typeof EdgeRuntime !== 'undefined') EdgeRuntime.waitUntil(incoming(body)); else await incoming(body);
    return json({ ok: 1 });
  }

  const me = await who(req);
  if (!me) return json({ error: 'not signed in or no group' }, 401);
  await ensureLinks();
  if (body.op === 'pair') {
    const code = String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));
    await putDoc(LINKS, 'tglink', code, { grp: me.grp, uid: me.uid, at: Date.now() });
    return json({ code, bot: await botName() });
  }
  if (body.op === 'status') return json({ linked: await getDoc(me.grp, 'tg', 'u_' + me.uid), bot: await botName() });
  const chats = async () => ((await admin.from('docs').select('id,data').eq('grp', LINKS).eq('coll', 'tgchat')).data || []).filter((r) => r.data?.uid === me.uid);
  if (body.op === 'unlink') {
    for (const r of await chats()) await admin.from('docs').delete().eq('grp', LINKS).eq('coll', 'tgchat').eq('id', r.id);
    await admin.from('docs').delete().eq('grp', me.grp).eq('coll', 'tg').eq('id', 'u_' + me.uid);
    return json({ ok: 1 });
  }
  if (body.op === 'reply') {
    const id = String(body.id || '');
    const d = await getDoc(me.grp, 'cmd', id);
    if (!d || d.to !== me.uid) return json({ error: 'no such command' }, 404);
    if (d.done) return json({ ok: 1, already: 1 });
    await putDoc(me.grp, 'cmd', id, { ...d, done: 1, answer: String(body.text || '').slice(0, 2000) });
    if (body.text) for (const r of await chats()) await send(r.id, String(body.text));
    return json({ ok: 1 });
  }
  if (body.op === 'tell') {
    // Pikoro's brain (a member of the same group) sends the owner what it found: web search details and links.
    const to = String(body.to || '');
    const m = await admin.from('group_members').select('user_id').eq('grp', me.grp).eq('user_id', to).maybeSingle();
    if (!to || !m.data) return json({ error: 'not in your group' }, 403);
    const rows = ((await admin.from('docs').select('id,data').eq('grp', LINKS).eq('coll', 'tgchat')).data || []).filter((r) => r.data?.uid === to);
    for (const r of rows) await tg('sendMessage', { chat_id: r.id, text: String(body.text || '').slice(0, 4000), disable_web_page_preview: true });
    return json({ ok: 1, sent: rows.length });
  }
  return json({ error: 'unknown op' }, 400);
});
