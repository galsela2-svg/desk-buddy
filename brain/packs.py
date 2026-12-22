"""Packages from the owner's mail, for the brain (same rules as pwa/packs.js; tools/packs_test.sh checks that they agree)."""
import datetime, re, time

DAY = 86400000
Q = ('newer_than:45d -category:promotions -from:wolt {from:postil.co.il from:israelpost.co.il from:gaashwd.com from:ydm.co.il '
     'from:chita-il.com from:orders.temu.com from:hfd.co.il subject:משלוח subject:חבילה subject:החבילה subject:נשלחה subject:shipped '
     'subject:delivered subject:"out for delivery" subject:package subject:parcel subject:tracking}')
POSTQ = [('{"בדרכו לארץ" "בדרכו לישראל"}', 'בדרכו לארץ'), ('"הגיע לארץ"', 'הגיע לארץ'), ('"ממתין"', 'ממתין'), ('"תודה שאספת"', 'תודה שאספת')]
I, A = re.I, re.ASCII
ST = [
    ('done', re.compile(r'תודה שאספת|נמסרה? בהצלחה|נמסרה? ל(?:ידי|ך|יעד)|(?:המשלוח|החבילה|[A-Z]{2,3}\d{8,12}[A-Z0-9]{0,2}) נאס(?:ף|פה)|(?:was|been|were) delivered|order delivered|package delivered|^\s*delivered\b', I | A)),
    ('ret', re.compile(r'הוחזרה? (?:מנקוד|לשולח|אל השולח)|returned to (?:the )?sender', I | A)),
    ('wait', re.compile(r'ממתי(?:ן|נה) (?:לך )?ב|ממתין$|מחכה לך ב|עדיין לא אספת|לא נאס(?:ף|פה)|ניתן לאסוף|מוכ(?:ן|נה) לאיסוף|waiting (?:for you|for pick|to be picked)|ready for pick ?-?up', I | A)),
    ('out', re.compile(r'out[- ]for[- ]delivery|צפוי להגיע אליך (?:במהלך )?היום|שליח.{0,60}בדרך אליך|יצאה? לחלוקה', I | A)),
    ('il', re.compile(r'הגיעה? ל(?:ארץ|ישראל)|cleared customs|נסרקה? לחברת ההפצה', I | A)),
    ('way', re.compile(r'בדרכ[וה] ל(?:ארץ|ישראל)')),
    ('ship', re.compile(r'נשלחה|יצאה? לדרך|(?:has|have) (?:been )?shipped|order shipped|^\s*shipped\b|(?:is )?on (?:its|the) way', I | A))]
KEEP = {'wait': 21, 'out': 2, 'il': 25, 'way': 45, 'ship': 16, 'ret': 10}
SHOPS = [(n, re.compile(r, I | A)) for n, r in (
    ('Temu', r'temu|טמו'), ('AliExpress', r'ali ?express|עלי ?אקספרס|אלי ?אקספרס'), ('Amazon', r'amazon|אמזון'), ('Shein', r'shein|שיין'),
    ('iHerb', r'iherb|אייהרב'), ('eBay', r'ebay|איביי'), ('Next', r'\bnext\b|נקסט'))]
CARRIER = re.compile(r'israel ?post|postil|דואר ישראל|gaash|ydm|cheetah|chita|hfd|dhl|ups|fedex|no-?reply|admin@', I)
TRACK = r'\b[A-Z]{2,3}\d{8,12}[A-Z0-9]{0,2}'
ORD = ['wait', 'out', 'il', 'way', 'ship', 'ret']
MEANS = {'wait': 'waiting for pickup', 'out': 'out for delivery', 'il': 'in Israel, on its way', 'way': 'on its way from abroad', 'ship': 'shipped', 'ret': 'returned from the pickup point'}


def clean(s):
    s = re.sub(r'https?://\S+', ' ', str(s or ''))
    s = re.sub('[\u00ad\u034f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]', '', s)
    s = re.sub(r'[<>\[\]()®]', ' ', s)
    s = re.sub(r'(?:\?\s+){3,}', ' ', s)
    return re.sub(r'\s+', ' ', s).strip()


def ids(t):
    L = re.findall(TRACK + r'\b', t, A) + re.findall(r'\bPO-\d{3}-\d{10,}\b', t, A) + re.findall(r'\b\d{3}-\d{7}-\d{7}\b', t, A)
    L += ['#' + x for x in re.findall(r'#(\d{3,10})\b', t, A)] + re.findall(r'שמספר[הו] (\d{6,12})', t, A)
    return list(dict.fromkeys(L))


def one(m):
    sub, raw = clean(m.get('sub')), clean(m['txt'] if m.get('txt') is not None else m.get('snip'))
    t = sub + ' \n ' + raw
    if not re.search(r'משלוח|חביל|הזמנ|package|parcel|order|shipment|delivery', t, I):
        return None
    st = next((k for k, r in ST if r.search(sub) or r.search(raw)), '')
    if not st:
        return None
    o = {'ids': ids(t), 'st': st, 'at': int(m.get('at') or 0), 'from': clean(m.get('from')), 'shop': '', 'place': '', 'addr': '', 'shelf': ''}
    sh = next((n for n, r in SHOPS if r.search(o['from'] + ' ' + t)), '')
    o['shop'] = sh or (o['from'][:30] if o['from'] and not CARRIER.search(o['from']) else '')
    if st == 'wait':
        p = re.search(r'ממתי(?:ן|נה) (?:לך )?ב\s*(.{2,110}?)(?:\.(?:\s|$)|\s+למידע|\s+לתשומת|\s+לחץ|$)', raw)
        if p:
            a = re.split(r'\s*בית עסק\s*', p.group(1))
            o['place'] = a[0].strip()
            if len(a) > 1:
                o['addr'] = re.sub(r'^רחוב\s+', '', a[1]).strip()
        s = re.search(TRACK + r"\s+([א-ת]['׳]?\s?\d{1,5}|\d{1,6})\s+ש?נשלח", raw, A)
        if s:
            o['shelf'] = s.group(1)
    return o


def parse(mails, now=None, gone=None):
    now, gone = now or int(time.time() * 1000), gone or {}
    P = []
    for e in sorted(filter(None, map(one, mails or [])), key=lambda x: x['at']):
        if not e['ids']:
            same = [p for p in P if e['from'] in p['froms'] and p['st'] != 'done' and e['at'] - p['at'] < 14 * DAY]
            if e['st'] == 'done':
                for p in same:
                    p.update(st='done', at=e['at'])
            elif not same and e['st'] == 'out':
                P.append(dict(e, ids=['@%d' % e['at']], froms=[e['from']]))
            elif len(same) == 1:
                same[0].update(st=e['st'], at=e['at'])
            continue
        if e['st'] == 'wait':
            e['since'] = e['at']
        hit = [p for p in P if set(p['ids']) & set(e['ids'])]
        if not hit:
            P.append(dict(e, froms=[e['from']]))
            continue
        p = hit[0]
        for h in hit[1:]:
            p['ids'] += [i for i in h['ids'] if i not in p['ids']]
            p['froms'] += [f for f in h['froms'] if f not in p['froms']]
            p['shop'] = p['shop'] or h['shop']
            P = [x for x in P if x is not h]
        p['ids'] += [i for i in e['ids'] if i not in p['ids']]
        if e['from'] not in p['froms']:
            p['froms'].append(e['from'])
        if p['st'] == 'done' and e['st'] != 'done':
            continue
        if e['st'] == 'wait':
            p['since'] = p.get('since') if p['st'] == 'wait' and p.get('since') else e['at']  # reminders keep the first day
        p.update(st=e['st'], at=e['at'])
        for k in ('place', 'addr', 'shelf'):
            p[k] = e[k] or p[k]
        p['shop'] = p['shop'] or e['shop']
    L = [p for p in P if p['st'] != 'done' and now - p['at'] < KEEP[p['st']] * DAY and not any((gone.get(i) or 0) >= p['at'] for i in p['ids'])]
    L.sort(key=lambda p: (ORD.index(p['st']), -p['at']))
    return [{'id': (p['ids'] or [''])[0], **{k: p[k] for k in ('ids', 'st', 'at', 'shop', 'place', 'addr', 'shelf')}, 'since': (p.get('since') or p['at']) if p['st'] == 'wait' else 0} for p in L]


def read(gcall, gone=None):
    """gcall = Thinker.gcall. Returns what the get_packages tool gives Gemini."""
    M = gcall('mail', q=Q, n=40, full=1).get('mail') or []
    if M and all(m.get('txt') is None for m in M):  # older bridge: no mail text, so search for the post's fixed phrases
        for q, t in POSTQ:
            M = M + [dict(m, txt=t) for m in gcall('mail', q='from:postil.co.il newer_than:45d ' + q, n=25).get('mail') or []]
    return [{'state': MEANS[p['st']], 'last_update': datetime.datetime.fromtimestamp(p['at'] / 1000).strftime('%Y-%m-%d'),
             **({'waiting_since': datetime.datetime.fromtimestamp(p['since'] / 1000).strftime('%Y-%m-%d')} if p['since'] else {}),
             **{k: v for k, v in (('shop', p['shop']), ('pickup_place', p['place']), ('address', p['addr']), ('pickup_number', p['shelf'])) if v}} for p in parse(M, gone=gone)]
