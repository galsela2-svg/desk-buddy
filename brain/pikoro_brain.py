#!/usr/bin/env python3
"""Pikoro's brain: one Pikoro, every screen a projection of it (Gal 2026-12-14).

Runs on Gal's server (the old Android, Termux), next to assistant-server. Python standard library only.
It talks only outward, to the same Supabase the screens already use, so office screens, the wife's buddy,
the round ESP32 screens and the watch need no Tailscale and no open port at home.

What it decides (and every screen then shows the same):
  - when Pikoro does a habit or plays a scene, with one random seed for all screens
  - the day plan: one of the 30 built-in plans (like the simulator), from arrival until 15:45, Sunday-Thursday;
    with GEMINI_KEY in .env, Gemini writes the morning greeting and the day's thoughts (one call a day, free tier)
  - sleep / awake / focus: what the owner does on one screen reaches all the others
  - touches: a pet or a tap on one screen makes the others react too
If the brain stops, the screens notice within 2 minutes and live on their own again, like before.

Docs it writes (Supabase table docs, the buddy's group):  coll 'brain', id '<owner>_<brain uid>'
  {v, at, ver, mode:'awake'|'sleep'|'focus', end, day:{mood,face}, acts:[{n,at,do,what,seed,dev,lead,...}]}
Docs it reads:  coll 'brainin', id '<owner>_<device uid>'  {owner, dev, at, ev:[{n,k,at,what,end}]}   (pwa/brain.js)
                coll 'prof' (the phone's settings: name, owner name, owner gender)

Usage:
  python pikoro_brain.py pair ABC123-123456     # code from the app: Settings > מסכים > להפוך מסך לבאדי
  python pikoro_brain.py                        # run (start.sh runs it in the background)
  python pikoro_brain.py status
"""
import base64, datetime, hashlib, hmac, io, json, os, random, sys, threading, time, urllib.error, urllib.parse, urllib.request, zipfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import aesgcm  # noqa: E402
from ask import Thinker  # noqa: E402
import collections  # noqa: E402
import dashboard  # noqa: E402
import eink  # noqa: E402
import speech  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, 'data')
STATE_F = os.path.join(DATA, 'brain.json')
CFG = json.load(open(os.path.join(HERE, 'config.json'), encoding='utf-8'))
PD = json.load(open(os.path.join(HERE, 'plan_data.json'), encoding='utf-8'))
VER = (open(os.path.join(HERE, 'version.txt')).read().strip() if os.path.exists(os.path.join(HERE, 'version.txt')) else 'dev')


def log(*a):
    line = ' '.join(str(x) for x in a)
    print(time.strftime('%Y-%m-%d %H:%M:%S'), line, flush=True)
    try:
        dashboard.note(time.strftime('%H:%M:%S ') + line)
    except Exception:
        pass


def env(name):
    if os.environ.get(name):
        return os.environ[name]
    for p in (os.path.join(HERE, '.env'), os.path.expanduser('~/assistant-server/.env')):  # also the home server's keys
        if not os.path.exists(p):
            continue
        for line in open(p, encoding='utf-8'):
            k, _, v = line.strip().partition('=')
            if k.strip() in (name, 'export ' + name) and v.strip():
                return v.strip().strip('"').strip("'")
    return ''


def load_state():
    try:
        return json.load(open(STATE_F, encoding='utf-8'))
    except Exception:
        return {'auth': {}, 'buddies': []}


def save_state(st):
    os.makedirs(DATA, exist_ok=True)
    tmp = STATE_F + '.tmp'
    json.dump(st, open(tmp, 'w', encoding='utf-8'), ensure_ascii=False)
    os.replace(tmp, STATE_F)


# ---------------------------------------------------------------- Supabase (REST, no SDK)
class Supa:
    def __init__(self, st):
        self.st = st
        self.url = CFG['url'].rstrip('/')
        self.key = CFG['key']

    def _http(self, method, path, body=None, token=True, prefer=None):
        h = {'apikey': self.key, 'Content-Type': 'application/json'}
        if token:
            h['Authorization'] = 'Bearer ' + self.token()
        if prefer:
            h['Prefer'] = prefer
        data = json.dumps(body).encode() if body is not None else None
        req = urllib.request.Request(self.url + path, data=data, method=method, headers=h)
        t0 = time.time()
        try:
            with urllib.request.urlopen(req, timeout=20) as r:
                raw = r.read()
                dashboard.net(round((time.time() - t0) * 1000), True)
                return r.status, (json.loads(raw) if raw else None)
        except urllib.error.URLError as e:
            if not isinstance(e, urllib.error.HTTPError):
                dashboard.net(round((time.time() - t0) * 1000), False)
                raise
            dashboard.net(round((time.time() - t0) * 1000), e.code < 500)
            raw = e.read()
            try:
                return e.code, json.loads(raw)
            except Exception:
                return e.code, raw.decode('utf-8', 'replace')[:300]

    def token(self):
        a = self.st['auth']
        if a.get('access') and a.get('exp', 0) - 120 > time.time():
            return a['access']
        if a.get('refresh'):
            s, j = self._http('POST', '/auth/v1/token?grant_type=refresh_token', {'refresh_token': a['refresh']}, token=False)
            if s == 200 and isinstance(j, dict) and j.get('access_token'):
                self._keep(j)
                return a['access']
            log('token refresh failed', s, j)
            if s not in (400, 401, 403):
                raise IOError('auth server unreachable')
        s, j = self._http('POST', '/auth/v1/signup', {'data': {}}, token=False)
        if s != 200 or not isinstance(j, dict) or not j.get('access_token'):
            raise IOError('anonymous sign-in failed: %s %s' % (s, j))
        self._keep(j)
        log('signed in as a new device', self.st['auth']['uid'])
        return self.st['auth']['access']

    def _keep(self, j):
        self.st['auth'] = {'access': j['access_token'], 'refresh': j['refresh_token'],
                           'exp': time.time() + int(j.get('expires_in') or 3600), 'uid': j['user']['id']}
        save_state(self.st)

    @property
    def uid(self):
        self.token()
        return self.st['auth']['uid']

    def rpc(self, fn, args):
        return self._http('POST', '/rest/v1/rpc/' + fn, args)

    def select(self, grp, coll, id_eq=None, id_like=None, extra=''):
        q = {'select': 'id,data,at,created_by', 'grp': 'eq.' + grp, 'coll': 'eq.' + coll}
        if id_eq:
            q['id'] = 'eq.' + id_eq
        if id_like:
            q['id'] = 'like.' + id_like
        s, j = self._http('GET', '/rest/v1/docs?' + urllib.parse.urlencode(q) + extra)
        if s != 200 or not isinstance(j, list):
            raise IOError('select %s: %s %s' % (coll, s, j))
        return j

    def put(self, grp, coll, id_, data):
        at = int(data.get('at') or time.time() * 1000)
        row = {'grp': grp, 'coll': coll, 'id': id_, 'data': data, 'at': at, 'created_by': self.uid,
               'updated_at': datetime.datetime.now(datetime.timezone.utc).isoformat()}
        s, j = self._http('POST', '/rest/v1/docs', row, prefer='resolution=merge-duplicates,return=minimal')
        if s not in (200, 201, 204):
            raise IOError('put %s: %s %s' % (coll, s, j))


def b64u(b):
    return base64.urlsafe_b64encode(b).decode().rstrip('=')


def ub64(t):
    return base64.urlsafe_b64decode(t + '=' * (-len(t) % 4))


# ---------------------------------------------------------------- pairing (same code as a buddy screen, pwa/screen.js)
def pair(code):
    st = load_state()
    sb = Supa(st)
    cs = code.upper().replace(' ', '')
    if '-' not in cs:
        sys.exit('The code looks like ABC123-123456 (from the app: Settings > מסכים > להפוך מסך לבאדי)')
    g, c = cs.split('-', 1)
    s, ok = sb.rpc('join_group', {'g': g, 'my_name': 'המוח של פיקורו'})
    if s != 200 or not ok:
        sys.exit('Could not join group %s (%s %s)' % (g, s, ok))
    rows = sb.select(g, 'link', id_eq=c)
    d = rows and rows[0].get('data')
    if not d or not d.get('bid') or d.get('exp', 0) < time.time() * 1000:
        sys.exit('The code is wrong or expired (10 minutes). Ask the app for a new one.')
    owner = rows[0]['created_by']
    nb = {'grp': g, 'bid': d['bid'], 'owner': owner}
    if d.get('kw'):  # the phone's vault key, wrapped with a key made from this code (pwa/cloud.js makeCode)
        try:
            ck = hashlib.pbkdf2_hmac('sha256', (g + '-' + c).encode(), ('buddy-vault:' + g).encode(), 150000, 32)
            nb['vk'] = b64u(aesgcm.decrypt(ck, ub64(d['kw']['iv']), ub64(d['kw']['ct'])))
            print('Got the key to the phone\'s connections (Gemini, Google, home...)')
        except Exception as e:
            print('Could not open the connections key:', e)
    else:
        print('Note: this code has no connections key. Make a new code in the app to give the brain the connections.')
    st['buddies'] = [b for b in st['buddies'] if b['owner'] != owner] + [nb]
    save_state(st)
    print('Paired. This brain now runs the buddy of', owner, 'in group', g)
    print('Start it with:  bash start.sh')


# ---------------------------------------------------------------- the day plan (port of the simulator's makePlanFromDays)
def hm(m):
    return '%02d:%02d' % (m // 60, m % 60)


def make_plan(arr, recent):
    days = PD['DAYS']
    idx = random.randrange(len(days))
    for _ in range(50):
        if idx not in recent:
            break
        idx = random.randrange(len(days))
    name, face, quirk, W = days[idx]
    md = next((m for m in PD['MOODS_D'] if m['f'] == face), PD['MOODS_D'][0])
    ev, used = [], []

    def add(m, o):
        m = int(round(m / 5.0) * 5)
        if any(abs(u - m) < 10 for u in used):
            return False
        used.append(m)
        ev.append(dict(at=m, **o))
        return True

    R = random.uniform
    add(arr, {'do': 'mood', 'txt': 'arrived'})
    if random.random() < .75:
        add(arr + R(15, 70), {'do': 'fb', 'what': random.choice(PD['MORNING'])})
    add(945, {'do': 'home'})
    add(690 if W.get('lunchEarly') else R(735, 765), {'do': 'lunch'})
    pool = [k for k, n in W.items() if k != 'lunchEarly' for _ in range(n)]
    joints = [j for j in PD['JN'] if j != 'plot']  # Gal 2026-12-14: no whispered secrets between buddies
    last, count, tries = '', 12 + random.randrange(5), 0
    while count > 0 and tries < 300 and pool:
        tries += 1
        k = random.choice(pool)
        if k == last:
            continue
        t = R(arr + 10, 935)
        if k == 'nap':
            t = R(780, 870)
        if k in ('joint', 'visit'):
            t = R(600, 900)
        if k == 'nap':
            o = {'do': 'nap', 'min': 20}
        elif k == 'joint':
            o = {'do': 'joint', 'what': random.choice(joints)}
        elif k == 'visit':
            o = {'do': 'visit', 'what': random.choice(['stayOut', 'stayIn'])}
        elif k == 'thought':
            e, txt = random.choice(PD['THOUGHTS'])
            o = {'do': 'thought', 'emoji': e, 'txt': txt}
        elif k == 'stretch':
            o = {'do': 'stretch'}
        elif k == 'back':
            g = random.choice(['back', 'dance', 'stretch', 'shrug', 'cheer'])
            o = {'do': 'back'} if g == 'back' else {'do': 'fb', 'what': g}
        else:
            o = {'do': 'habit', 'what': k}
        if add(t, o):
            count -= 1
            last = k
    ev.sort(key=lambda e: e['at'])
    return {'date': datetime.date.today().isoformat(), 'src': 'built-in %d/30' % (idx + 1), 'idx': idx, 'mood': name,
            'face': face, 'greeting': random.choice(md['g']), 'quirk': quirk, 'arrive': arr, 'events': ev}


def gemini_touch(plan, prof):
    """One call a day: Gemini writes the greeting and the day's thoughts in Pikoro's voice. Any failure = keep built-in."""
    key = env('GEMINI_KEY')
    if not key:
        return plan
    soul = ''
    sp = os.path.join(HERE, 'SOUL.md')
    if os.path.exists(sp):
        soul = open(sp, encoding='utf-8').read()
    g = prof.get('ownerG') or 'm'
    soul = soul.replace('{name}', prof.get('name') or 'פיקורו').replace('{owner}', prof.get('ownerName') or 'גל') \
               .replace('{owner_g}', g).replace('{kind}', 'בלוב')
    n_th = sum(1 for e in plan['events'] if e['do'] == 'thought')
    prompt = ('היום %s. האופי של היום: %s (%s). החזר JSON בלבד: {"greeting": "שורת בוקר קצרה לבעלים", '
              '"thoughts": [%d מחשבות קצרות, כל אחת עד 8 מילים, בלי אימוג\'י]}. לשון %s, בלי צורות כפולות.') % (
        plan['date'], plan['mood'], plan['quirk'], max(n_th, 2), 'נקבה' if g == 'f' else 'זכר')
    body = {'systemInstruction': {'parts': [{'text': soul}]}, 'contents': [{'role': 'user', 'parts': [{'text': prompt}]}],
            'generationConfig': {'responseMimeType': 'application/json', 'temperature': 1.0}}
    for model in ('gemini-flash-latest', 'gemini-2.5-flash', 'gemini-flash-lite-latest'):
        try:
            req = urllib.request.Request(
                'https://generativelanguage.googleapis.com/v1beta/models/%s:generateContent' % model,
                data=json.dumps(body).encode(), headers={'Content-Type': 'application/json', 'x-goog-api-key': key})
            with urllib.request.urlopen(req, timeout=40) as r:
                j = json.loads(r.read())
            out = json.loads(j['candidates'][0]['content']['parts'][0]['text'])
            if isinstance(out.get('greeting'), str) and out['greeting'].strip():
                plan['greeting'] = out['greeting'].strip()[:90]
            th = [t.strip()[:60] for t in out.get('thoughts') or [] if isinstance(t, str) and t.strip()]
            for e in plan['events']:
                if e['do'] == 'thought' and th:
                    e['txt'] = th.pop(0)
            plan['src'] += ' + Gemini (%s)' % model
            log('Gemini wrote today\'s lines with', model)
            return plan
        except Exception as e:
            log('Gemini', model, 'failed:', str(e)[:200])
    return plan


# ---------------------------------------------------------------- one buddy's brain
class Buddy:
    def __init__(self, sb, cfg, mem):
        self.sb, self.grp, self.owner = sb, cfg['grp'], cfg['owner']
        self.m = mem  # persisted part of this buddy's state (in brain.json)
        self.m.setdefault('mode', 'awake')
        self.m.setdefault('end', 0)
        self.m.setdefault('seen', {})
        self.m.setdefault('recent', [])
        self.acts = []
        self.n = int(time.time() * 1000)
        self.next_habit = time.time() + random.uniform(8, 16)
        self.next_scene = time.time() + random.uniform(40, 75)
        self.t_in = self.t_prof = self.t_beat = 0
        self.dirty = True
        self.prof = {}
        self.mine = {self.owner}  # the owner's devices: every uid that writes this buddy's vault (holds its key), see pull_vault
        self.last_dev, self.last_dev_t = None, 0
        self.wake_at = 0
        self.vk = cfg.get('vk')
        self.bid = cfg['bid']
        self.conn, self.voice, self.pmem, self.vault = {}, {}, {}, {}
        self.t_vault = self.t_ask = 0
        self.t_muse = 0
        self.muse_hb = 0  # last Muse heartbeat (epoch ms), 0 = never seen
        self.muse_primary = False
        self.vault_at = 0
        self.think = Thinker(self, log)
        self.asking = False
        self.m.setdefault('asked', {})
        self.screens = {}  # dev -> {label, last, what} for the server's screen
        self.history = collections.deque(maxlen=20)
        self.beat_ok = 0
        self.err = None
        self.eink = eink.Job(self, log)  # the e-ink calendar panel(s), see eink.py

    # ---- out
    def act(self, do, **o):
        self.n = max(self.n + 1, int(time.time() * 1000))
        a = {'n': self.n, 'at': int(time.time() * 1000), 'do': do, 'seed': random.getrandbits(31) or 1}
        if do not in ('echo', 'mode'):
            a['go'] = a['at'] + 3500  # screens poll every 2.5 s: all of them start it together, 3.5 s from now
        a.update({k: v for k, v in o.items() if v is not None})
        self.acts = (self.acts + [a])[-10:]
        self.history.append({'at': a['at'], 'do': do, 'what': o.get('what') or o.get('txt') or ''})
        hrs = self.m.setdefault('hours', {})
        today = datetime.date.today().isoformat()
        if hrs.get('d') != today:
            hrs.clear()
            hrs.update({'d': today, 'n': [0] * 24})
        hrs['n'][datetime.datetime.now().hour] += 1
        self.dirty = True
        return a

    def lead(self):
        return self.last_dev if self.last_dev and time.time() - self.last_dev_t < 600 else None

    def beat(self):
        d = {'v': 1, 'at': int(time.time() * 1000), 'ver': VER, 'mode': self.m['mode'], 'end': int(self.m.get('end') or 0),
             'acts': [a for a in self.acts if time.time() * 1000 - a['at'] < 30000]}
        p = self.m.get('plan')
        if p and p.get('date') == datetime.date.today().isoformat():
            d['day'] = {'face': p['face']}
        for o in self.owners():  # every phone of this buddy looks for its own heartbeat (Gal 2026-12-31: new phone saw no brain)
            self.sb.put(self.grp, 'brain', o + '_' + self.sb.uid, d)
        self.beat_ok = time.time()
        self.dirty = False
        self.t_beat = time.time()

    def owners(self):
        return [self.owner] + sorted(x for x in self.mine if x and x != self.owner)

    def rows_of(self, coll):
        rows = []
        for o in self.owners():
            for r in self.sb.select(self.grp, coll, id_like=o + '_*'):
                r['_own'] = o
                rows.append(r)
        return rows

    def ans_id(self, dev):
        return 'ans_' + (getattr(self, 'own_of', {}).get(dev) or self.owner) + '_' + dev

    # ---- in
    def read_inputs(self):
        rows = self.rows_of('brainin')
        now_ms = time.time() * 1000
        for r in rows:
            d = r.get('data') or {}
            dev = d.get('dev') or r['created_by']
            if r['created_by'] != dev:
                continue
            if time.time() * 1000 - (d.get('at') or 0) < 86400000:
                sc = self.screens.setdefault(dev, {})
                sc.update({'label': d.get('label') or ('הטלפון' if dev in self.mine else 'מסך'), 'last': max(sc.get('last', 0), d.get('at') or 0)})
            seen = self.m['seen'].get(dev, 0)
            for e in sorted(d.get('ev') or [], key=lambda e: e.get('n', 0)):
                n = e.get('n', 0)
                if n <= seen:
                    continue
                seen = n
                if now_ms - (e.get('at') or 0) > 60000:
                    continue
                self.on_input(dev, e)
            self.m['seen'][dev] = seen

    def on_input(self, dev, e):
        k = e.get('k')
        if k == 'hello':
            return
        self.last_dev, self.last_dev_t = dev, time.time()
        self.arrive_check()
        if k in ('tap', 'pet'):
            self.act('echo', what=k, dev=dev)
        elif k == 'mode':
            w = e.get('what')
            if w not in ('awake', 'sleep', 'focus'):
                return
            end = int(e.get('end') or 0) if w == 'focus' else 0
            if w == self.m['mode'] and end == self.m.get('end'):
                return
            self.m['mode'], self.m['end'] = w, end
            self.act('mode', what='idle' if w == 'awake' else w, end=end or None, dev=dev)
            log('mode ->', w, 'from', dev[:8])
            if w == 'awake':
                self.next_habit = time.time() + random.uniform(6, 12)

    # ---- the day
    def arrive_check(self):
        """The first touch of a workday (Sunday-Thursday, from 06:00) is the arrival: today's plan starts now."""
        now = datetime.datetime.now()
        if now.weekday() in (4, 5):  # Friday, Saturday
            return
        p = self.m.get('plan')
        if p and p.get('date') == now.date().isoformat():
            return
        nm = now.hour * 60 + now.minute
        if nm < 360 or nm > 900:
            return
        self.start_day(nm)

    def visit_ok(self, e):
        # Gal 2026-12-20: the visit settings hold for the day plan too
        pr = self.prof or {}
        fr = pr.get('friends') if isinstance(pr.get('friends'), list) else []
        all_off = bool(fr) and all(isinstance(f, dict) and f.get('visit') is False for f in fr)
        w = e.get('what')
        if e['do'] == 'visit':
            return pr.get('goVisit' if w == 'stayOut' else 'hostVisit') is not False and not all_off
        if e['do'] == 'joint' and w in ('run', 'tag', 'visit'):
            return pr.get('goVisit') is not False and not all_off
        return True

    def start_day(self, arr):
        plan = make_plan(arr, self.m['recent'])
        plan['events'] = [e for e in plan['events'] if self.visit_ok(e)]
        self.m['recent'] = ([plan['idx']] + self.m['recent'])[:7]
        plan = gemini_touch(plan, self.prof)
        for e in plan['events']:
            if e['do'] == 'mood':
                e['face'], e['greeting'] = plan['face'], plan['greeting']
        self.m['plan'] = plan
        log('day plan:', plan['src'], plan['mood'], '| arrival', hm(arr), '|', len(plan['events']), 'events')

    def run_plan(self):
        now = datetime.datetime.now()
        p = self.m.get('plan')
        if not p or p.get('date') != now.date().isoformat():
            # no touch yet today: by 09:05 the day starts anyway
            if now.weekday() not in (4, 5) and 545 <= now.hour * 60 + now.minute <= 900:
                self.start_day(now.hour * 60 + now.minute)
            return
        nm = now.hour * 60 + now.minute
        for e in p['events']:
            if e.get('done') or e['at'] > nm:
                continue
            e['done'] = 1
            if nm - e['at'] > 30 or not self.visit_ok(e):
                continue
            if self.m['mode'] != 'awake' and e['do'] != 'mood':
                continue
            o = {k: v for k, v in e.items() if k not in ('at', 'done', 'do')}
            self.act(e['do'], plan=1, lead=self.lead(), **o)
            log('plan', hm(e['at']), e['do'], e.get('what') or e.get('txt') or '')
            if e['do'] == 'nap':
                self.wake_at = time.time() + 60 * int(e.get('min') or 20)
            break

    def life(self):
        t = time.time()
        if self.wake_at and t > self.wake_at:
            self.wake_at = 0
            self.act('mode', what='idle')
        if self.m['mode'] == 'focus' and self.m.get('end') and t * 1000 > self.m['end']:
            self.m['mode'], self.m['end'] = 'awake', 0
            self.dirty = True
        if self.m['mode'] != 'awake' or self.wake_at:
            return
        now = datetime.datetime.now()
        nm = now.hour * 60 + now.minute
        if nm >= 1320 or nm < 360:  # night: the screens sleep by the clock, no habits
            return
        if t > self.next_habit:
            self.next_habit = t + random.uniform(12, 26)
            self.act('habit', idle=1 if t - self.last_dev_t > 90 else None)
        if t > self.next_scene:
            self.next_scene = t + random.uniform(40, 75)
            self.act('scene', lead=self.lead())

    def pull_prof(self):
        rows = self.sb.select(self.grp, 'prof', id_like='*')
        rows = [r for r in rows if (r.get('data') or {}).get('snap')]
        rows.sort(key=lambda r: r['at'], reverse=True)
        for r in rows:
            if r['created_by'] in self.mine or (r.get('data') or {}).get('dev') in self.mine:
                try:
                    c = json.loads(r['data']['snap'].get('buddyCfg1') or '{}')
                    self.prof = {k: c.get(k) for k in ('name', 'ownerName', 'ownerG', 'city', 'homeAt', 'goVisit', 'hostVisit', 'friends')}
                except Exception:
                    pass
                try:
                    self.pmem = json.loads(r['data']['snap'].get('buddyMem1') or '{}') or {}
                except Exception:
                    pass
                return

    # ---- connections: the phone app's encrypted vault (pwa/cloud.js), opened with the key from pairing
    def pull_vault(self):
        if not self.vk:
            return
        rows = self.sb.select(self.grp, 'vault', id_like=self.bid + '_*')
        # Gal 2026-12-31: a phone that joined later is a device of the same buddy, not a friend; its settings count too
        self.mine = {self.owner} | {r['created_by'] for r in rows if str(r.get('id', '')).endswith('_' + str(r.get('created_by')))}
        rows.sort(key=lambda r: r['at'] or 0, reverse=True)
        if not rows or (rows[0]['at'] or 0) <= self.vault_at:
            return
        d = rows[0]['data']
        o = json.loads(aesgcm.decrypt(ub64(self.vk), ub64(d['iv']), ub64(d['ct'])).decode())
        # Gal 2026-12-31: another device of the buddy writes vault rows without the e-ink settings; keep them from the
        # newest row that has them, or the panel stops being drawn
        if not o.get('buddyEink1'):
            for r in rows[1:12]:
                try:
                    dd = r['data']
                    oo = json.loads(aesgcm.decrypt(ub64(self.vk), ub64(dd['iv']), ub64(dd['ct'])).decode())
                except Exception:
                    continue
                if oo.get('buddyEink1'):
                    o['buddyEink1'] = oo['buddyEink1']
                    break
            else:
                if (self.vault or {}).get('buddyEink1'):
                    o['buddyEink1'] = self.vault['buddyEink1']
        self.vault = o
        self.conn = json.loads(o.get('buddyConn1') or '{}') or {}
        self.voice = json.loads(o.get('buddyVoice1') or '{}') or {}
        self.vault_at = rows[0]['at'] or 0
        have = [n for n, ok in (('Gemini', self.voice.get('key')), ('Google', self.conn.get('gUrl')), ('home', self.conn.get('homeR')),
                                ('Groq', self.voice.get('groqKey')), ('OpenRouter', self.voice.get('orKey'))) if ok]
        log('connections from the phone:', ', '.join(have) or 'none yet')
        if self.voice.get('key') and not env('GEMINI_KEY'):
            os.environ['GEMINI_KEY'] = self.voice['key']  # the daily plan uses the same key

    # ---- questions and requests from any screen: Pikoro thinks here, the screen only does the screen things
    def read_asks(self):
        if self.asking:
            return
        rows = self.rows_of('brainask')
        for r in rows:
            d = r.get('data') or {}
            dev = r['created_by']
            if not hasattr(self, 'own_of'):
                self.own_of = {}
            self.own_of[dev] = r['_own']
            rid = str(d.get('id') or '')
            if not rid or self.m['asked'].get(dev) == rid or time.time() * 1000 - (d.get('at') or 0) > 30000:
                continue
            upd = is_update_word(d.get('q'))
            if self.muse_primary and not upd:
                continue  # Muse answers screen asks while it is primary; brain answers only as fallback
            self.m['asked'][dev] = rid
            sc = self.screens.setdefault(dev, {})
            sc.update({'label': d.get('label') or sc.get('label') or 'מסך', 'last': d.get('at') or 0})
            q = str(d.get('q') or '')[:600]
            audio = d.get('audio') if isinstance(d.get('audio'), str) else None
            if audio and q != '~voice:' + hashlib.sha256(audio.encode()).hexdigest()[:32]:
                audio = None  # the signature covers the recording through this hash
            if q.startswith('~voice:') and not audio:
                continue
            want = b64u(hmac.new(ub64(self.vk), (rid + '|' + q).encode(), hashlib.sha256).digest()) if self.vk else None
            if not want or not hmac.compare_digest(want, str(d.get('sig') or '')):
                log('ignored a request that is not signed with this buddy\'s key, from', dev[:8])
                try:
                    self.sb.put(self.grp, 'brainans', self.ans_id(dev), {'id': rid, 'at': int(time.time() * 1000), 'none': 1})
                except Exception:
                    pass
                continue
            self.last_dev, self.last_dev_t = dev, time.time()
            self.asking = True
            if upd:
                threading.Thread(target=self.update_now, args=(dev, rid), daemon=True).start()
                return
            threading.Thread(target=self.answer, args=(dev, rid, q, d.get('img'), audio), daemon=True).start()
            return

    def answer(self, dev, rid, q, img, audio=None):
        try:
            V = self.voice
            voice = None
            if audio:  # the round screen: a spoken question (IMA ADPCM), Gemini hears it directly
                voice, secs = speech.from_device(audio)
                log('asked by voice: %.1f s' % secs)
            else:
                log('asked:', q[:80])
            if voice:
                o = self.think.ask(None, None, voice) if V.get('key') else None
            else:
                o = self.think.ask(q, img if isinstance(img, dict) else None) if V.get('key') or V.get('groqKey') or V.get('orKey') else None
            d = {'id': rid, 'at': int(time.time() * 1000)}
            if o:
                d.update({'say': o['say'], 'mood': o.get('mood'), 'dev': o.get('dev') or []})
                if o.get('heard'):
                    d['heard'] = o['heard']
                if o.get('found') and o['found'].get('text'):
                    d['found'] = o['found']
                if voice:
                    au = speech.tts(o['say'], V, log)
                    if au:
                        d.update({'audio': au, 'rate': 16000, 'enc': 'ima'})
                    elif V.get('style') != 'text' and not speech.have_ffmpeg():
                        log('to hear him on the round screen: pkg install ffmpeg (in Termux)')
                log('said:', o['say'][:80], '| screen does:', [x['name'] for x in o.get('dev') or []])
            else:
                d['none'] = 1  # the screen answers by itself (no key / all models failed)
            self.sb.put(self.grp, 'brainans', self.ans_id(dev), d)
        except Exception as e:
            log('answer failed:', str(e)[:200])
        finally:
            self.asking = False

    def update_now(self, dev, rid):
        """Gal 2026-12-31: saying or typing "עדכון" to Pikoro does what `python pikoro_brain.py update` + restart did in Termux."""
        global RESTART
        try:
            log('asked to update now')
            ok = check_update()
            say = 'התעדכנתי, אני מתחיל מחדש. עוד חצי דקה אני חוזר.' if ok else 'כבר יש לי את הגרסה הכי חדשה (%s).' % VER
            self.sb.put(self.grp, 'brainans', self.ans_id(dev), {'id': rid, 'at': int(time.time() * 1000), 'say': say, 'mood': 'happy', 'dev': []})
            if ok:
                RESTART = True
        except Exception as e:
            log('update on request failed:', str(e)[:200])
        finally:
            self.asking = False

    def state(self):
        p, sm, pm = self.prof, self.think.smem, self.pmem
        V, X = self.voice, self.conn
        conn = [{'n': n, 'on': bool(ok)} for n, ok in (('Gemini', V.get('key')), ('Groq', V.get('groqKey')), ('OpenRouter', V.get('orKey')),
                                                       ('יומן ומיילים', X.get('gUrl')), ('בית חכם', X.get('homeR')), ('ספוטיפיי', X.get('spId')))]
        blocked = [m for m, t in (self.m.get('gq') or {}).items() if t > time.time()]
        return {'name': p.get('name') or 'פיקורו', 'owner': p.get('ownerName') or '', 'mode': self.m['mode'], 'end': self.m.get('end') or 0,
                'beat': int(self.beat_ok * 1000), 'primary': 'muse' if self.muse_primary else 'brain', 'muse_hb': self.muse_hb, 'err': self.err, 'vault': bool(self.vk), 'conn': conn, 'gblocked': blocked,
                'screens': sorted(({'label': v.get('label'), 'last': v.get('last'), 'me': k == self.owner} for k, v in self.screens.items()), key=lambda x: -(x['last'] or 0)),
                'talk': sm['log'][-6:], 'acts': list(self.history)[-12:],
                'hours': (self.m.get('hours') or {}).get('n') if (self.m.get('hours') or {}).get('d') == datetime.date.today().isoformat() else [0] * 24,
                'talks_today': sum(1 for l in sm['log'] if datetime.date.fromtimestamp((l.get('at') or 0) / 1000) == datetime.date.today()),
                'mem': {'facts': sm['facts'][-15:], 'phone_facts': [f.get('t') for f in (pm.get('facts') or []) if isinstance(f, dict) and not f.get('ask')][-15:],
                        'lists': {k: list((pm.get('lists') or {}).get(k) or []) + [x for x in sm['lists'].get(k, []) if x not in ((pm.get('lists') or {}).get(k) or [])]
                                  for k in set(pm.get('lists') or {}) | set(sm['lists'])},
                        'people': {k: (v.get('facts') or [])[-3:] for k, v in list((pm.get('people') or {}).items()) + list(sm['people'].items())},
                        'tasks': [t.get('t') for t in (pm.get('tasks') or []) if isinstance(t, dict) and not t.get('done')][:10]}}

    def check_muse(self):
        """Muse (main brain) writes coll 'muse' heartbeat every 10 min. Fresh (<15 min) = Muse primary,
        this brain is backup. Stale/missing = this brain takes over. Detection + logging only for now:
        nothing is suppressed until Muse actually handles asks, so Pikoro never goes silent."""
        rows = self.sb.select(self.grp, 'muse')
        hb = 0
        for r in rows:
            d = r.get('data') or {}
            hb = max(hb, int(d.get('heartbeat') or r.get('at') or 0))
        primary = bool(hb) and time.time() * 1000 - hb < 15 * 60 * 1000
        if primary != self.muse_primary:
            log('Muse is primary, brain is backup' if primary else 'Muse stale, brain taking over')
        self.muse_hb, self.muse_primary = hb, primary
        self.m['muse_primary'] = primary
        self.m['muse_hb'] = hb

    def tick(self):
        t = time.time()
        if t - self.t_muse > 60:
            self.t_muse = t
            try:
                self.check_muse()
            except Exception as e:
                log('muse check', e)
        if t - self.t_prof > 300:
            self.t_prof = t
            try:
                self.pull_prof()
            except Exception as e:
                log('prof', e)
        if t - self.t_vault > 120:
            self.t_vault = t
            try:
                self.pull_vault()
            except Exception as e:
                log('vault', e)
        if t - self.t_ask > 1:
            self.t_ask = t
            self.read_asks()
        if t - self.t_in > 2.5:
            self.t_in = t
            self.read_inputs()
        self.run_plan()
        self.life()
        try:
            self.eink.tick()
        except Exception as e:
            log('eink', e)
        if self.dirty or t - self.t_beat > 20:
            self.beat()


# ---------------------------------------------------------------- self update (the site has the newest brain)
RESTART = False
UPDATE_WORDS = ('עדכון', 'תתעדכן', 'תעדכן', 'תעדכן את עצמך', 'עדכן', 'עדכן את עצמך', 'update')


def is_update_word(q):
    t = str(q or '').strip().strip('!?.,׳"\' ').strip()
    for w in ('פיקורו', 'פיקורו,'):
        if t.startswith(w + ' '):
            t = t[len(w) + 1:].strip()
    return t.lower() in UPDATE_WORDS


def check_update():
    site = CFG.get('site')
    if not site:
        return False
    try:
        with urllib.request.urlopen(site + 'brain-version.txt?t=%d' % time.time(), timeout=20) as r:
            v = r.read().decode().strip()
        if not v or v == VER:
            return False
        with urllib.request.urlopen(site + 'brain.zip?v=' + v, timeout=60) as r:
            z = zipfile.ZipFile(io.BytesIO(r.read()))
        for n in z.namelist():
            if '/' in n or n.startswith('.') or n in ('.env',):
                continue
            open(os.path.join(HERE, n), 'wb').write(z.read(n))
        log('updated from', VER, 'to', v, '- restarting')
        return True
    except Exception as e:
        log('update check failed:', str(e)[:200])
        return False


def follow_groups(sb, st, buddies=None):
    """A group whose code was changed in the app (buddy function 'recode') lives on under a new code; the old code
    leaves a forward. Without this the brain keeps writing to the old code and every write is refused (Gal 2026-12-31:
    HZKTAHEV became GALSELA on 2026-12-21 and the e-ink panel stopped)."""
    moved = False
    for i, b in enumerate(st['buddies']):
        try:
            s, j = sb._http('POST', '/functions/v1/buddy', {'op': 'where', 'g': b['grp']})
        except Exception as e:
            log('group check', b['grp'], str(e)[:120])
            continue
        nc = isinstance(j, dict) and j.get('code')
        if s == 200 and nc and nc != b['grp']:
            log('group', b['grp'], 'is now', nc, '- following it')
            b['grp'] = nc
            if buddies:
                buddies[i].grp = nc
            moved = True
    if moved:
        save_state(st)
    return moved


def run():
    st = load_state()
    if not st['buddies']:
        sys.exit('Not paired yet:  python pikoro_brain.py pair ABC123-123456')
    sb = Supa(st)
    log('Pikoro brain', VER, 'starting,', len(st['buddies']), 'buddy(s)')
    st.setdefault('mem', {})
    follow_groups(sb, st)
    buddies = [Buddy(sb, b, st['mem'].setdefault(b['owner'], {})) for b in st['buddies']]
    dashboard.start(lambda: {'ver': VER, 'now': int(time.time() * 1000), 'device': st['auth'].get('uid'), 'buddies': [b.state() for b in buddies]})
    log('screen: open http://localhost:%d in Chrome on this phone' % dashboard.PORT)
    t_save = t_upd = time.time()
    t_follow = 0
    backoff = 0
    while True:
        try:
            for b in buddies:
                b.tick()
                b.err = None
            backoff = 0
        except Exception as e:
            for b in buddies:
                b.err = str(e)[:200]
            if 'row-level security' in str(e) and time.time() - t_follow > 300:
                t_follow = time.time()
                follow_groups(sb, st, buddies)
            backoff = min(60, backoff * 2 or 5)
            log('error:', str(e)[:300], '- retry in', backoff, 's')
            time.sleep(backoff)
        if time.time() - t_save > 30:
            t_save = time.time()
            save_state(st)
        if RESTART:
            save_state(st)
            time.sleep(3)  # let the answer reach the screen
            os.execv(sys.executable, [sys.executable] + sys.argv)
        if time.time() - t_upd > 3 * 3600:
            t_upd = time.time()
            if check_update():
                save_state(st)
                os.execv(sys.executable, [sys.executable] + sys.argv)
        time.sleep(1)


def status():
    st = load_state()
    print('version', VER)
    print('device', st.get('auth', {}).get('uid'))
    for b in st['buddies']:
        m = st.get('mem', {}).get(b['owner'], {})
        p = m.get('plan') or {}
        print('buddy of', b['owner'], 'group', b['grp'], '| mode', m.get('mode'), '| plan', p.get('date'), p.get('src'), p.get('mood'), '| primary', 'muse' if m.get('muse_primary') else 'brain', '| muse heartbeat', m.get('muse_hb') or 'never')


if __name__ == '__main__':
    a = sys.argv[1:]
    if a[:1] == ['pair'] and len(a) > 1:
        pair(a[1])
    elif a[:1] == ['status']:
        status()
    elif a[:1] == ['update']:
        print('updated' if check_update() else 'no update')
    else:
        run()
