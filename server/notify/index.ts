// Desk buddy push notifications (Supabase Edge Function "notify").
// Paste into Supabase > Edge Functions > Deploy a new function > Via Editor, name it: notify
//
// POST {op:'key'}                         -> {key}  the public key phones use to subscribe
// POST {op:'send', grp, to, kind, text}   -> sends a notification to the group members in `to`
//                                             (user ids, or 'all'), never to the sender.
// POST {op:'due'}                         -> called every minute by the database (reminders.sql):
//                                             "time to eat" for food invites whose agreed time has come.
// The signing keys are made on first use and kept in the push_subs table, which phones can't read.
import webpush from 'npm:web-push@3.6.7';
import { createClient } from 'npm:@supabase/supabase-js@2';

const URL_ = Deno.env.get('SUPABASE_URL')!;
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const admin = createClient(URL_, SERVICE, { auth: { persistSession: false } });
const KEYS_ROW = 'vapid-keys';
const NOBODY = '00000000-0000-0000-0000-000000000000';
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

let keys: { publicKey: string; privateKey: string } | null = null;
async function getKeys() {
  if (keys) return keys;
  const r = await admin.from('push_subs').select('sub').eq('endpoint', KEYS_ROW).maybeSingle();
  if (r.data?.sub?.publicKey) keys = r.data.sub;
  else {
    const k = webpush.generateVAPIDKeys();
    const ins = await admin.from('push_subs').insert({ endpoint: KEYS_ROW, user_id: NOBODY, sub: k });
    if (ins.error) {
      // Another call made them at the same moment: use those.
      const again = await admin.from('push_subs').select('sub').eq('endpoint', KEYS_ROW).single();
      keys = again.data!.sub;
    } else keys = k;
  }
  webpush.setVapidDetails('mailto:buddy@example.com', keys!.publicKey, keys!.privateKey);
  return keys!;
}

const LINES: Record<string, string> = {
  heart: 'שלח/ה לך לבבות',
  hug: 'שלח/ה לך חיבוק',
  five: 'שלח/ה לך כיף',
  poop: 'שלח/ה לך הפתעה',
  img: 'שלח/ה לך תמונה',
  food: 'מזמין/ה אותך לאכול',
  round: 'ביקש/ה תמונת מצב! צלם/י סלפי',
  pat: 'הבאדי שלו/ה בא ללטף את שלך',
  callOver: 'קורא/ת לבאדי שלך לבוא',
  face: 'הבאדי שלו/ה עשה פרצוף לשלך',
  voice: 'שלח/ה לך הודעה קולית',
};

async function pushTo(users: string[], payload: string) {
  if (!users.length) return 0;
  const { data: subs } = await admin.from('push_subs').select('endpoint,sub').in('user_id', users);
  let sent = 0;
  await Promise.all((subs || []).map(async (s) => {
    try {
      await webpush.sendNotification(s.sub, payload, { TTL: 3600, urgency: 'high' });
      sent++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await admin.from('push_subs').delete().eq('endpoint', s.endpoint);
    }
  }));
  return sent;
}

// Israel wall clock: date (YYYY-MM-DD) and minutes since midnight.
function il(ms: number) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, min: +p.hour * 60 + +p.minute };
}

// Food invites: when the agreed time comes, remind everyone who said yes, and the one who invited.
async function due() {
  const nowMs = Date.now(), now = il(nowMs);
  const { data: invites } = await admin.from('docs').select('grp,id,data,at')
    .eq('coll', 'msgs').eq('data->>kind', 'food').gte('at', nowMs - 20 * 3600e3);
  let sent = 0;
  for (const m of invites || []) {
    if (il(m.at).day !== now.day) continue;
    const { data: acts } = await admin.from('docs').select('data').eq('grp', m.grp).eq('coll', 'acts').like('id', m.id + '_%');
    const A = (acts || []).map((a) => a.data);
    const yes = A.filter((a) => a.k === 'food' && a.v === 'yes');
    if (!yes.length) continue;
    const tm = String((yes.find((a) => a.time) || {}).time || m.data.time || '');
    if (!/^\d\d:\d\d$/.test(tm)) continue;
    const at = +tm.slice(0, 2) * 60 + +tm.slice(3);
    if (now.min < at || now.min > at + 30) continue;
    const mark = await admin.from('docs').insert({ grp: m.grp, coll: 'sys_reminded', id: m.id, data: { at: nowMs }, at: nowMs, created_by: null });
    if (mark.error) continue; // already reminded
    const hidden = new Set(A.filter((a) => a.k === 'hide').map((a) => a.uid));
    const people = [...new Set([m.data.from, ...yes.map((a) => a.uid)])].filter((u) => u && !hidden.has(u));
    const { data: mem } = await admin.from('group_members').select('user_id,name').eq('grp', m.grp);
    const name = (u: string) => mem?.find((x) => x.user_id === u)?.name || 'חבר/ה';
    for (const u of people) {
      const others = people.filter((x) => x !== u).map(name).slice(0, 3);
      sent += await pushTo([u], JSON.stringify({
        title: 'הגיע הזמן לאכול!',
        body: `אוכל ב-${tm}` + (others.length ? ` עם ${others.join(', ')}` : ''),
        tag: 'buddy-food-' + m.id,
        url: './',
      }));
    }
  }
  return { sent };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const body = await req.json().catch(() => ({}));
    const k = await getKeys();
    if (body.op === 'key') return json({ key: k.publicKey });
    if (body.op === 'due') return json(await due());
    if (body.op !== 'send') return json({ error: 'unknown op' }, 400);

    // Who is calling?
    const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    const { data: who } = await admin.auth.getUser(jwt);
    const me = who?.user?.id;
    if (!me) return json({ error: 'not signed in' }, 401);
    const grp = String(body.grp || '');
    const { data: mem } = await admin.from('group_members').select('user_id,name').eq('grp', grp);
    if (!mem?.some((m) => m.user_id === me)) return json({ error: 'not in group' }, 403);

    const to: string[] = Array.isArray(body.to) ? body.to.map(String) : ['all'];
    const all = to.includes('all');
    const targets = mem.filter((m) => m.user_id !== me && (all || to.includes(m.user_id))).map((m) => m.user_id);
    if (!targets.length) return json({ sent: 0 });

    const sender = mem.find((m) => m.user_id === me)?.name || 'חבר/ה';
    const kind = String(body.kind || '');
    const text = kind === 'text' || kind === 'quick' ? String(body.text || '').slice(0, 140) : '';
    const payload = JSON.stringify({
      title: sender,
      body: text || LINES[kind] || 'שלח/ה לך משהו',
      tag: 'buddy-' + kind,
      url: './',
    });

    const sent = await pushTo(targets, payload);
    return json({ sent });
  } catch (e) {
    return json({ error: String((e as Error).message || e) }, 500);
  }
});
