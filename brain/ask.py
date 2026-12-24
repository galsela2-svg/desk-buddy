"""Pikoro thinks here (Gal 2026-12-14: "the server is his brain; Pikoro on other devices always turns to the server
for actions; the server has Pikoro with all the connections").

A device (pwa/brain.js) writes docs coll 'brainask' id '<owner>_<device>' = {id, q, at}.
The brain answers in its own doc coll 'brainans' id 'ans_<owner>_<device>' = {id, at, say, mood, dev:[{name,args}]}.
'dev' are the things only that screen can do (play radio there, start a timer there, a reminder, Spotify, a dance);
everything else (Gemini, calendar, mail, birthdays, weather, smart home, friends, lists, memory, web search) runs here,
with the connections from the phone app's encrypted vault (the phone stays the one place to set them).
Same tools and prompt as shared/voice.js (aiTools), so Pikoro sounds the same wherever you talk to him.
"""
import datetime, json, re, threading, time, urllib.error, urllib.parse, urllib.request

import packs

GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models/%s:generateContent'
MODELS = ('gemini-flash-latest', 'gemini-2.5-flash', 'gemini-flash-lite-latest', 'gemini-2.0-flash')
EMO = re.compile('[\U0001F000-\U0001FAFF☀-➿️‍]')


def no_emo(t):
    return EMO.sub('', str(t or '')).strip()


def S(t, **p):
    return {'type': 'object', 'properties': p, 'required': t}


STR, NUM = {'type': 'string'}, {'type': 'number'}
TOOLS = [
    {'name': 'set_reminder', 'description': 'Remind the owner later. when_hebrew is how a person would say the time in Hebrew, e.g. "ב-15:30", "מחר ב-9:00", "בעוד 20 דקות".', 'parameters': S(['text', 'when_hebrew'], text=STR, when_hebrew=STR)},
    {'name': 'add_task', 'description': 'Add a to-do task (synced to Google Tasks).', 'parameters': S(['text'], text=STR)},
    {'name': 'add_calendar_event', 'description': 'Add an event to Google Calendar. start_iso in local time, e.g. 2026-12-10T12:00.', 'parameters': S(['title', 'start_iso'], title=STR, start_iso=STR, minutes=NUM)},
    {'name': 'get_calendar', 'description': 'Read calendar events between two local ISO times, optionally only titles containing query. Use for questions about meetings, free time, past vacations, counts.', 'parameters': S(['from_iso', 'to_iso'], from_iso=STR, to_iso=STR, query=STR)},
    {'name': 'delete_calendar_event', 'description': 'Delete one event from Google Calendar. Call get_calendar first to get its start_iso and exact title.', 'parameters': S(['title', 'start_iso'], title=STR, start_iso=STR)},
    {'name': 'move_calendar_event', 'description': 'Move (reschedule) one Google Calendar event to a new start time. Call get_calendar first to get its current start_iso and exact title. Keeps its length unless minutes is given.', 'parameters': S(['title', 'start_iso', 'new_start_iso'], title=STR, start_iso=STR, new_start_iso=STR, minutes=NUM)},
    {'name': 'change_calendar_event_length', 'description': 'Change how long one Google Calendar event is (shorten or lengthen, e.g. from an hour to half an hour), keeping its start. minutes = the new total length. Call get_calendar first to get its start_iso and exact title.', 'parameters': S(['title', 'start_iso', 'minutes'], title=STR, start_iso=STR, minutes=NUM)},
    {'name': 'get_birthdays', 'description': "Birthdays from the owner's Google Calendar for the next year (events with a balloon). heb=1 means a Hebrew-calendar birthday. Use for any question about birthdays.", 'parameters': {'type': 'object', 'properties': {}}},
    {'name': 'get_emails', 'description': 'Short summary of unread or matching emails (Gmail search syntax optional).', 'parameters': {'type': 'object', 'properties': {'gmail_query': STR}}},
    {'name': 'get_packages', 'description': "Open packages and deliveries found in the owner's mail: state, shop, pickup place, address and pickup number. Use for any question about packages or deliveries.", 'parameters': {'type': 'object', 'properties': {}}},
    {'name': 'get_weather', 'description': "Current weather and today's forecast for the owner's city.", 'parameters': {'type': 'object', 'properties': {}}},
    {'name': 'spotify', 'description': 'Control or read Spotify.', 'parameters': S(['action'], action={'type': 'string', 'enum': ['now', 'play', 'pause', 'next', 'previous']})},
    {'name': 'radio', 'description': 'Live Israeli radio on the buddy. action play (station optional: גלגלצ, גלי צה"ל, כאן 88, כאן גימל, אקו 99, רדיוס 100, רדיו תל אביב, נוסטלגי, שנות ה-90, קול המוזיקה, כאן ב, 103FM), stop, next, now.', 'parameters': S(['action'], action={'type': 'string', 'enum': ['play', 'stop', 'next', 'now']}, station=STR)},
    {'name': 'send_to_friend', 'description': 'Send something to a friend in the group. friend = a name, or "כולם". kind: text, heart, hug, five, food (lunch invite, time HH:MM).', 'parameters': S(['friend', 'kind'], friend=STR, kind={'type': 'string', 'enum': ['text', 'heart', 'hug', 'five', 'food']}, text=STR, time=STR)},
    {'name': 'list_add', 'description': 'Add items to a named list (e.g. קניות).', 'parameters': S(['list', 'items'], list=STR, items={'type': 'array', 'items': STR})},
    {'name': 'list_get', 'description': 'Read a named list.', 'parameters': S(['list'], list=STR)},
    {'name': 'remember', 'description': 'Save a lasting fact about the owner. If it is about another person, give person.', 'parameters': S(['fact'], fact=STR, person=STR, birthday_ddmm=STR)},
    {'name': 'timer', 'description': 'Start a countdown timer.', 'parameters': S(['minutes'], minutes=NUM, label=STR)},
    {'name': 'smart_home', 'description': 'Control the home in plain Hebrew: lights, air conditioner, TV, scenes ("תדליק מזגן בסלון על 23").', 'parameters': S(['command'], command=STR)},
    {'name': 'buddy_action', 'description': 'Make the buddy itself do something on its screen.', 'parameters': S(['act'], act={'type': 'string', 'enum': ['dance', 'hearts', 'hug', 'tickle', 'sleep', 'wake', 'focus', 'blob']})},
    {'name': 'web_search', 'description': 'Search the web like a personal assistant and get a detailed answer with sources: tickets (shows, concerts, matches, flights), what is on and when, prices, deals, products, restaurants, opening hours, news, scores, any fresh fact. Write the query in full, with city, dates and what to compare. The details and links are sent to the owner\'s phone by Telegram.', 'parameters': S(['query'], query=STR)},
]
DEVICE = {'set_reminder', 'add_task', 'timer', 'radio', 'buddy_action'}  # done by the screen that asked


def screen_text(t, cap=700):
    """Search findings for a small round screen: no markdown, no links, one short line per option."""
    t = re.sub(r'\[([^\]]+)\]\([^)]+\)', r'\1', str(t or ''))
    t = re.sub(r'https?://\S+', '', t)
    t = re.sub(r'[*_#`>]+', '', t)
    lines = [re.sub(r'^\s*(?:[-•·]|\d+[.)])\s*', '', l).strip() for l in t.splitlines()]
    out = '\n'.join(l for l in lines if l)
    if len(out) > cap:
        cut = out.rfind('\n', 0, cap)
        out = out[:cut if cut > cap // 2 else cap].rstrip() + '...'
    return out


def iso_ms(s):
    try:
        return int(datetime.datetime.fromisoformat(str(s)[:19]).timestamp() * 1000)
    except Exception:
        return 0


def ms_iso(ms):
    return datetime.datetime.fromtimestamp(ms / 1000).strftime('%Y-%m-%dT%H:%M')


def http_json(url, body=None, headers=None, timeout=15):
    h = {'Content-Type': 'application/json'}
    h.update(headers or {})
    req = urllib.request.Request(url, data=json.dumps(body).encode() if body is not None else None, headers=h,
                                 method='POST' if body is not None else 'GET')
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read() or b'null')


class Thinker:
    """One buddy's thinking. b = the Buddy (pikoro_brain.py): b.conn (phone's buddyConn1), b.voice (buddyVoice1),
    b.pmem (phone's buddyMem1), b.prof (settings), b.m['smem'] (what the server itself remembers), b.sb, b.grp, b.owner."""

    def __init__(self, b, log):
        self.b, self.log = b, log
        self.dev = []
        self.found = None
        self.music_cache = None

    # ---------------------------------------------------------------- context
    @property
    def smem(self):
        m = self.b.m.setdefault('smem', {})
        for k, v in (('facts', []), ('lists', {}), ('people', {}), ('log', [])):
            m.setdefault(k, v)
        return m

    def fem(self):
        return (self.b.prof.get('ownerG') or 'm') == 'f'

    def g(self, m, f):
        return f if self.fem() else m

    def sys(self, q):
        p, V, pm, sm = self.b.prof, self.b.voice, self.b.pmem, self.smem
        name = (p.get('name') or 'פיקורו').strip()
        own = (p.get('ownerName') or '').strip() or self.g('החבר שלי', 'החברה שלי')
        facts = [f.get('t') for f in (pm.get('facts') or []) if isinstance(f, dict) and not f.get('ask')][-12:] + sm['facts'][-12:]
        lists = dict(pm.get('lists') or {})
        for k, v in sm['lists'].items():
            lists[k] = list(lists.get(k) or []) + [x for x in v if x not in (lists.get(k) or [])]
        tasks = [t.get('t') for t in (pm.get('tasks') or []) if isinstance(t, dict) and not t.get('done')]
        tone = {'playful': 'שובב ומשועשע', 'calm': 'רגוע ומתוק', 'drama': 'דרמטי ומוגזם'}.get(V.get('tone'), 'שובב')
        people = dict(pm.get('people') or {})
        people.update(sm['people'])
        pk = [k for k in people if k in q]
        s = ('אתה %s, יצור קטן וחי שגר בתוך מסך עגול על השולחן של %s. אתה לא עוזר וירטואלי ולא אפליקציה.\n'
             'דבר עברית מדוברת, קצרה מאוד: משפט אחד או שניים, עד 18 מילים. מצחיק, שובב וקצת דרמטי. בלי אימוג\'ים בכלל. בלי רשימות. אסור "איך אוכל לעזור" או "כמובן".\n'
             'פנה אל %s בלשון %s בלבד, בלי צורות כפולות. אל תזכיר שתייה, מים או מתיחות.\n'
             'סגנון: %s.\nדברים שאתה זוכר על %s: %s.\n') % (
            name, own, own, 'נקבה' if self.fem() else 'זכר', tone, own, ' | '.join(facts) or 'עוד כלום')
        if lists:
            s += 'רשימות: ' + ' | '.join('%s: %s' % (k, ', '.join(v)) for k, v in lists.items()) + '.\n'
        s += 'משימות פתוחות: %s.\n' % (' | '.join(tasks) or 'אין')
        if pk:
            s += 'מה שאתה יודע על אנשים שהוזכרו: ' + ' | '.join('%s: %s' % (k, '; '.join((people[k].get('facts') or [])[-6:])) for k in pk) + '\n'
        now = datetime.datetime.now()
        days = ['שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת', 'ראשון']
        s += 'עכשיו: יום %s %s, השעה %s. סוף יום העבודה %s.\n' % (days[now.weekday()], now.strftime('%d/%m/%Y'), now.strftime('%H:%M'), p.get('homeAt') or '15:45')
        s += ('כשמבקשים לחפש משהו באינטרנט (כרטיסים, מחירים, מה יש, מתי פתוח, חדשות), השתמש ב-web_search ואל תענה מהזיכרון. '
              'אחרי חיפוש מותר עד 35 מילים: העיקר (מה, מתי, כמה עולה, איפה קונים) ואז שהפרטים והקישורים נשלחו לטלפון. אל תקריא קישורים.\n')
        s += 'על חבילות ענה לפי get_packages בלבד, עד 35 מילים: קודם מה שמחכה לאיסוף, עם המקום והמספר.\n'
        s += ('יש לך כלים. כשמבקשים ממך לעשות משהו, השתמש בכלים (אפשר כמה ברצף) ואל תמציא שעשית. אחרי הכלים ענה בקצרה בעברית מה עשית.\n'
              'אם הרגש משתנה באמצע התשובה, אפשר לשים לפני משפט תגית רגש באנגלית בסוגריים מרובעים, למשל [surprised] או [glee], עד 2 תגיות.\n'
              'בסוף החזר JSON בלבד: {"say":"...","mood":"happy|love|mischief|surprised|sad|focus|sleepy|neutral"}')
        return s

    # ---------------------------------------------------------------- Google (Apps Script bridge, same as voice.js gcall)
    def gcall(self, op, **o):
        X = self.b.conn
        if not X.get('gUrl') or not X.get('gKey'):
            raise IOError('google not connected')
        if op in ('events', 'range', 'delEvent', 'moveEvent') and isinstance(X.get('cals'), list) and X['cals'] and 'cals' not in o:
            o['cals'] = X['cals']
        req = urllib.request.Request(X['gUrl'], data=json.dumps(dict(op=op, key=X['gKey'], **o)).encode(),
                                     headers={'Content-Type': 'text/plain;charset=utf-8'})
        with urllib.request.urlopen(req, timeout=25) as r:
            j = json.loads(r.read())
        if isinstance(j, dict) and j.get('error'):
            raise IOError(j['error'])
        return j

    def weather(self):
        city = (self.b.prof.get('city') or 'קבוצת יבנה').strip()
        lat, lon = 31.81, 34.72
        if 'יבנה' not in city:
            g = http_json('https://geocoding-api.open-meteo.com/v1/search?count=1&language=he&name=' + urllib.parse.quote(city))
            if g.get('results'):
                lat, lon = g['results'][0]['latitude'], g['results'][0]['longitude']
        w = http_json('https://api.open-meteo.com/v1/forecast?latitude=%s&longitude=%s&current=temperature_2m,precipitation,weather_code'
                      '&daily=temperature_2m_max,precipitation_probability_max&timezone=auto&forecast_days=1' % (lat, lon))
        T, code = round(w['current']['temperature_2m']), w['current']['weather_code']
        mx, pp = round(w['daily']['temperature_2m_max'][0]), w['daily']['precipitation_probability_max'][0]
        sky = 'סערה' if code >= 95 else 'גשם' if code >= 61 or w['current']['precipitation'] > 0 else 'ערפל' if code >= 45 else 'מעונן' if code >= 2 else 'שמש'
        return '%s: %d מעלות, %s. היום עד %d, סיכוי לגשם %s%%.' % (city, T, sky, mx, pp)

    def home(self, t):
        R = [r for r in (self.b.conn.get('homeR') or []) if isinstance(r, dict) and r.get('say') and r.get('dev')]
        hit = next((r for r in R if r['say'] in t), None) or next((r for r in R if all(w in t for w in r['say'].split())), None)
        if not hit:
            return {'ok': 0, 'error': 'no matching home command', 'known': [r['say'] for r in R]}
        dev = hit['dev']
        url = dev if re.match(r'^https?:', dev, re.I) else ('https://api-v3.voicemonkey.io/trigger?' + urllib.parse.urlencode(
            {'token': self.b.conn.get('vmToken') or '', 'device': dev}))
        try:
            urllib.request.urlopen(url, timeout=15).read()
            return {'ok': 1, 'did': hit['say']}
        except Exception:
            return {'ok': 0, 'error': 'home trigger failed'}

    def friends(self):
        sb, grp = self.b.sb, self.b.grp
        mem = {r['id'] for r in sb.select(grp, 'members')}
        s, rows = sb._http('GET', '/rest/v1/group_members?' + urllib.parse.urlencode({'select': 'user_id,name', 'grp': 'eq.' + grp}))
        names = {r['user_id']: r.get('name') or '' for r in (rows if isinstance(rows, list) else [])}
        return [{'id': i, 'n': names.get(i) or 'חבר/ה'} for i in mem if i != self.b.owner]

    def send(self, to, kind, extra):
        at = int(time.time() * 1000)
        mid = '%x%s' % (at, hex(int(time.time() * 1e6) % 0xFFFFFF)[2:])
        d = {'from': self.b.owner, 'to': to, 'at': at, 'kind': kind}
        d.update(extra)
        self.b.sb.put(self.b.grp, 'msgs', mid, d)
        try:
            self.b.sb._http('POST', '/functions/v1/notify', {'op': 'send', 'grp': self.b.grp, 'to': to, 'kind': kind, 'text': extra.get('text')})
        except Exception:
            pass

    # ---------------------------------------------------------------- tools
    def tool(self, n, a):
        a = a or {}
        try:
            if n in DEVICE:
                self.dev.append({'name': n, 'args': a})
                return {'ok': 1, 'note': 'done on the screen'}
            if n == 'spotify':
                if a.get('action') == 'now':
                    rows = self.b.sb.select(self.b.grp, 'music', id_eq=self.b.owner)
                    d = rows and rows[0].get('data') or {}
                    if d.get('on') and (d.get('until') or 0) > time.time() * 1000:
                        return {'playing': True, 'song': d.get('title'), 'artist': d.get('artist')}
                    return {'playing': False}
                self.dev.append({'name': n, 'args': a})
                return {'ok': 1}
            if n == 'add_calendar_event':
                s = iso_ms(a.get('start_iso'))
                if not s:
                    return {'ok': 0, 'error': 'bad time'}
                self.gcall('addEvent', title=a.get('title'), start=s, end=s + int(a.get('minutes') or 60) * 60000)
                return {'ok': 1}
            if n == 'get_calendar':
                j = self.gcall('range', **{'from': iso_ms(a.get('from_iso')), 'to': iso_ms(a.get('to_iso')), 'q': a.get('query') or ''})
                return {'total': j.get('total'), 'events': [{'title': e.get('t'), 'start_iso': ms_iso(e['s']), 'allDay': bool(e.get('all'))} for e in (j.get('events') or [])[-25:]]}
            if n == 'delete_calendar_event':
                st = iso_ms(a.get('start_iso'))
                if not st:
                    return {'ok': 0, 'error': 'bad time'}
                self.gcall('delEvent', s=st, t=a.get('title') or '')
                return {'ok': 1}
            if n == 'move_calendar_event':
                st, ns = iso_ms(a.get('start_iso')), iso_ms(a.get('new_start_iso'))
                if st and not ns and a.get('minutes'):
                    ns = st
                if not st or not ns:
                    return {'ok': 0, 'error': 'bad time'}
                self.gcall('moveEvent', s=st, t=a.get('title') or '', newStart=ns, newEnd=ns + int(a['minutes']) * 60000 if a.get('minutes') else 0)
                return {'ok': 1}
            if n == 'change_calendar_event_length':
                st = iso_ms(a.get('start_iso'))
                try:
                    mn = float(a.get('minutes') or 0)
                except (TypeError, ValueError):
                    mn = 0
                if not st or mn <= 0:
                    return {'ok': 0, 'error': 'bad time'}
                self.gcall('moveEvent', s=st, t=a.get('title') or '', newStart=st, newEnd=st + int(mn * 60000))
                return {'ok': 1}
            if n == 'get_birthdays':
                d0 = datetime.datetime.combine(datetime.date.today(), datetime.time())
                out = []
                for i in range(4):
                    f = int((d0 + datetime.timedelta(days=92 * i)).timestamp() * 1000)
                    j = self.gcall('range', **{'from': f, 'to': f + 92 * 86400000, 'q': '🎈'})
                    out += [{'name': no_emo(e.get('t')), 'date': ms_iso(e['s'])[:10]} for e in j.get('events') or []]
                return {'birthdays': out[:60]}
            if n == 'get_emails':
                j = self.gcall('mail', q=a.get('gmail_query') or '')
                return {'mail': [{'from': m.get('from'), 'subject': m.get('sub'), 'snippet': m.get('snip'), 'important': bool(m.get('imp'))} for m in j.get('mail') or []]}
            if n == 'get_packages':
                return {'packages': packs.read(self.gcall, self.b.pmem.get('packDone'))}
            if n == 'get_weather':
                return {'text': self.weather()}
            if n == 'send_to_friend':
                F = self.friends()
                fr = a.get('friend') or ''
                if re.search('כולם|כל ה', fr):
                    to = ['all']
                else:
                    p = next((p for p in F if p['n'] and p['n'] in fr), None) or next((p for p in F if fr and fr in p['n']), None)
                    if not p:
                        return {'ok': 0, 'error': 'no such friend', 'friends': [p['n'] for p in F]}
                    to = [p['id']]
                k = a.get('kind') or 'text'
                self.send(to, k, {'text': no_emo(a.get('text'))} if k == 'text' else {'time': a.get('time') or '12:30'} if k == 'food' else {})
                return {'ok': 1}
            if n == 'list_add':
                k = re.sub('^ה', '', str(a.get('list') or 'קניות')).strip()
                L = self.smem['lists'].setdefault(k, [])
                L += [no_emo(x) for x in a.get('items') or []]
                return {'ok': 1, 'list': L}
            if n == 'list_get':
                k = re.sub('^ה', '', str(a.get('list') or '')).strip()
                return {'items': list((self.b.pmem.get('lists') or {}).get(k) or []) + self.smem['lists'].get(k, [])}
            if n == 'remember':
                if a.get('person'):
                    P = self.smem['people'].setdefault(a['person'].strip(), {'facts': []})
                    P['facts'].append(no_emo(a.get('fact')))
                    if a.get('birthday_ddmm'):
                        P['bd'] = a['birthday_ddmm']
                else:
                    self.smem['facts'] = (self.smem['facts'] + [no_emo(a.get('fact'))])[-60:]
                return {'ok': 1}
            if n == 'smart_home':
                return self.home(str(a.get('command') or ''))
            if n == 'web_search':
                return self.search(a.get('query') or '')
        except Exception as e:
            return {'ok': 0, 'error': str(e)[:120]}
        return {'ok': 0, 'error': 'unknown tool'}

    # ---------------------------------------------------------------- models
    def gemini(self, body, timeout=20):
        key = self.b.voice.get('key')
        if not key:
            raise IOError('no Gemini key')
        last = None
        for m in MODELS:
            if self.b.m.get('gq', {}).get(m, 0) > time.time():
                continue
            bd = json.loads(json.dumps(body))
            gc = bd.setdefault('generationConfig', {})
            if m.startswith('gemini-2.5'):
                gc['thinkingConfig'] = {'thinkingBudget': 0}
            elif not m.startswith('gemini-2'):
                gc['thinkingConfig'] = {'thinkingLevel': 'minimal'}
            for attempt in range(2):
                try:
                    return http_json(GEMINI_URL % m, bd,
                                     {'x-goog-api-key': key}, timeout)
                except urllib.error.HTTPError as e:
                    txt = e.read().decode('utf-8', 'replace')[:200]
                    last = '%s %s' % (e.code, txt)
                    if e.code == 400 and 'thinking' in txt.lower() and 'thinkingConfig' in gc:
                        del gc['thinkingConfig']
                        continue
                    if e.code == 429:
                        self.b.m.setdefault('gq', {})[m] = time.time() + 60
                    break
                except Exception as e:
                    last = str(e)
                    break
        raise IOError('Gemini: %s' % last)

    def search(self, q):
        """Muse-style web answers (Gal 2026-12-20: "search the internet, for example tickets, and give me answers").
        Gemini searches Google (and reads the pages it finds when the model can), returns the findings + sources.
        The spoken answer stays short; the full details and links go to the owner's Telegram (self.found)."""
        today = datetime.date.today().strftime('%d/%m/%Y')
        prompt = ('חפש באינטרנט וענה בעברית: %s\n'
                  'היום %s. הבעלים גר/ה בישראל, אלא אם נאמר אחרת.\n'
                  'אם זה על כרטיסים, הופעות, הצגות, משחקים, טיסות, מלונות, מוצרים או מחירים: עד 5 אפשרויות, שורה לכל אחת: '
                  'מה, תאריך ושעה, מקום, מחיר, איפה קונים (שם האתר). כתוב אם אזל או נמכר. '
                  'אל תמציא מחיר, תאריך או זמינות: רק מה שמצאת, ואם לא מצאת תגיד. בסוף שורה אחת: מה הכי כדאי ולמה.\n'
                  'אחרת: תשובה עניינית בכמה שורות.') % (q, today)
        body = {'contents': [{'role': 'user', 'parts': [{'text': prompt}]}], 'generationConfig': {'temperature': .3, 'maxOutputTokens': 1200}}
        j = None
        for tools in ([{'google_search': {}}, {'url_context': {}}], [{'google_search': {}}]):
            try:
                j = self.gemini(dict(body, tools=tools), 40)
                break
            except Exception as e:
                self.log('search', str(e)[:120])
        if not j:
            return {'ok': 0, 'error': 'search failed'}
        c = (j.get('candidates') or [{}])[0]
        text = no_emo(''.join(p.get('text', '') for p in (c.get('content') or {}).get('parts') or []))[:2500]
        links, seen = [], set()
        for ch in (c.get('groundingMetadata') or {}).get('groundingChunks') or []:
            w = ch.get('web') or {}
            if w.get('uri') and w.get('title') not in seen:
                seen.add(w.get('title'))
                links.append({'t': w.get('title') or 'מקור', 'u': w['uri']})
        self.found = {'q': q, 'text': text, 'links': links[:6], 'at': int(time.time() * 1000), 'screen': screen_text(text)}
        return {'answer': text[:1500], 'sources': [l['t'] for l in links[:6]], 'sent_to_phone': bool(self.b.owner)}

    def tell_found(self, f):
        """Details + links of the last web search: saved (docs coll 'found', newest 20) and sent to Telegram."""
        if not f or not f.get('text'):
            return
        name = (self.b.prof.get('name') or 'פיקורו').strip()
        msg = '%s חיפש: %s\n\n%s' % (name, f['q'], f['text'])
        if f['links']:
            msg += '\n\nמקורות:\n' + '\n'.join('%s\n%s' % (l['t'], l['u']) for l in f['links'])
        try:
            rows = self.b.sb.select(self.b.grp, 'found', id_eq=self.b.owner)
            old = ((rows[0].get('data') or {}).get('items') if rows else None) or []
            self.b.sb.put(self.b.grp, 'found', self.b.owner, {'items': ([f] + old)[:20], 'at': f['at']})
        except Exception as e:
            self.log('found save', str(e)[:120])
        try:
            self.b.sb._http('POST', '/functions/v1/telegram', {'op': 'tell', 'to': self.b.owner, 'text': msg})
        except Exception as e:
            self.log('telegram tell', str(e)[:120])

    def backup(self, q, sys):
        V = self.b.voice
        for url, k, model in ((('https://api.groq.com/openai/v1/chat/completions', V.get('groqKey'), 'llama-3.3-70b-versatile')),
                              (('https://openrouter.ai/api/v1/chat/completions', V.get('orKey'), 'meta-llama/llama-3.3-70b-instruct:free'))):
            if not k:
                continue
            try:
                msgs = [{'role': 'system', 'content': sys}]
                for l in self.smem['log'][-4:]:
                    msgs += [{'role': 'user', 'content': l['q']}, {'role': 'assistant', 'content': json.dumps({'say': l['a']}, ensure_ascii=False)}]
                j = http_json(url, {'model': model, 'temperature': .9, 'max_tokens': 250, 'response_format': {'type': 'json_object'},
                                    'messages': msgs + [{'role': 'user', 'content': q}]}, {'Authorization': 'Bearer ' + k}, 20)
                o = self.parse(j['choices'][0]['message']['content'])
                if o.get('say'):
                    return o
            except Exception as e:
                self.log('backup', model, str(e)[:120])
        return None

    @staticmethod
    def parse(txt):
        m = re.search(r'\{[\s\S]*\}', txt or '')
        try:
            return json.loads(m.group(0) if m else txt)
        except Exception:
            return {'say': re.sub(r'```(?:json)?', '', txt or '').strip()}

    # ---------------------------------------------------------------- one question
    def ask(self, q, img=None, voice=None):
        """voice = {'mimeType':'audio/wav','data':...} from the round screen: Gemini hears it, answers, and says what it heard."""
        self.dev = []
        self.found = None
        sys = self.sys(q or '')
        if voice:
            sys += ('\nהפעם דיברו אליך בקול: ההקלטה המצורפת היא מה שאמרו לך עכשיו, כנראה בעברית. ענה למה שנאמר בה. '
                    'הוסף ל-JSON שדה "heard" עם המילים שאמרו, בדיוק כפי ששמעת. אם לא שמעת דיבור ברור, ענה שלא שמעת טוב ובקש לחזור.')
        C = []
        for l in self.smem['log'][-4:]:
            C += [{'role': 'user', 'parts': [{'text': l['q']}]}, {'role': 'model', 'parts': [{'text': json.dumps({'say': l['a']}, ensure_ascii=False)}]}]
        if voice:
            C.append({'role': 'user', 'parts': [{'inlineData': voice}, {'text': '(הקלטה קולית)'}]})
        else:
            C.append({'role': 'user', 'parts': ([{'inlineData': img}] if img else []) + [{'text': q}]})
        out = None
        try:
            for turn in range(5):
                j = self.gemini({'systemInstruction': {'parts': [{'text': sys}]}, 'contents': C, 'tools': [{'functionDeclarations': TOOLS}],
                                 'generationConfig': {'temperature': .7, 'maxOutputTokens': 500}})
                parts = ((j.get('candidates') or [{}])[0].get('content') or {}).get('parts') or []
                calls = [p for p in parts if p.get('functionCall')]
                if not calls:
                    o = self.parse(''.join(p.get('text', '') for p in parts))
                    out = {'say': no_emo(o.get('say')), 'mood': o.get('mood'), 'heard': no_emo(o.get('heard'))[:300]} if o.get('say') else None
                    break
                C.append({'role': 'model', 'parts': parts})
                res = []
                for p in calls:
                    fc = p['functionCall']
                    r = self.tool(fc['name'], fc.get('args'))
                    self.log('tool', fc['name'], json.dumps(fc.get('args'), ensure_ascii=False)[:120], '->', json.dumps(r, ensure_ascii=False)[:120])
                    res.append({'functionResponse': {'name': fc['name'], 'response': {'result': r}}})
                C.append({'role': 'user', 'parts': res})
        except Exception as e:
            self.log('ask:', str(e)[:200])
        if not out and not voice:
            out = self.backup(q, sys)
        if not out:
            return None
        out['say'] = no_emo(out['say'])
        if self.found:
            threading.Thread(target=self.tell_found, args=(self.found,), daemon=True).start()
            out['found'] = {'text': self.found.get('screen') or '', 'links': self.found['links'][:5]}  # shown on the screen that asked (Gal 2026-12-21)
            self.found = None
        self.smem['log'] = (self.smem['log'] + [{'q': q or out.get('heard') or '(בקול)', 'a': out['say'], 'at': int(time.time() * 1000)}])[-60:]
        out['dev'] = self.dev
        return out
