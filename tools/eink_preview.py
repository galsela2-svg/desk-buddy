#!/usr/bin/env python3
"""Preview pictures of every e-ink mode with made-up meetings (no real calendar data).
Usage: TZ=Asia/Jerusalem python3 tools/eink_preview.py OUTDIR"""
import datetime, os, random, sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'brain'))
import eink  # noqa: E402

out = sys.argv[1] if len(sys.argv) > 1 else '/tmp/eink'
os.makedirs(out, exist_ok=True)
now = datetime.datetime(2026, 12, 15, 10, 20)
random.seed(4)
ms = lambda d, h, mi=0: datetime.datetime.combine(d, datetime.time(h, mi)).timestamp() * 1000
T = datetime.date(2026, 12, 15)
mine = ['ישיבת צוות', 'סטטוס שבועי', 'פגישה עם דנה', 'ראיון עבודה', 'רופא שיניים', 'סקירת תקציב', 'Zoom עם הספק', 'הדרכה', 'שיחה עם רון', 'תכנון רבעון']
hers = ['חוג של נועה', 'אסיפת הורים', 'פילאטיס', 'ארוחה אצל ההורים', 'יוגה']
fam = ['טיסה לאילת', 'ספר ליונתן']
ev = []
for k in range(-14, 30):
    d = T + datetime.timedelta(days=k)
    if d.month != 12 and k > 0 and d.day > 10:
        continue
    if d.weekday() in (4, 5):
        if random.random() < .5:
            ev.append({'t': random.choice(hers), 's': ms(d, 10), 'e': ms(d, 11), 'st': 1})
        continue
    for _ in range(random.randint(0, 3)):
        h = random.choice([8, 9, 10, 11, 13, 14, 15])
        ev.append({'t': random.choice(mine), 's': ms(d, h, random.choice([0, 30])), 'e': ms(d, h + 1), 'st': 0})
    if random.random() < .35:
        ev.append({'t': random.choice(hers), 's': ms(d, 17, 30), 'e': ms(d, 18, 30), 'st': 1})
ev = [e for e in ev if datetime.datetime.fromtimestamp(e['s'] / 1000).date() != T]
ev += [
    {'t': 'סטטוס שבועי', 's': ms(T, 9), 'e': ms(T, 9, 45), 'st': 0},
    {'t': 'פגישה עם דנה על הפרויקט החדש', 's': ms(T, 10), 'e': ms(T, 11), 'st': 0},
    {'t': 'Zoom עם הספק', 's': ms(T, 13, 30), 'e': ms(T, 14, 15), 'st': 0},
    {'t': 'חוג של נועה', 's': ms(T, 16, 30), 'e': ms(T, 17, 30), 'st': 1},
    {'t': 'דנה', 's': ms(T, 0), 'e': ms(T + datetime.timedelta(days=1), 0), 'all': True, 'st': 0, 'bd': True},
    {'t': 'טיסה לאילת', 's': ms(T + datetime.timedelta(days=9), 0), 'e': ms(T + datetime.timedelta(days=12), 0), 'all': True, 'st': 2},
    {'t': 'ספר ליונתן', 's': ms(T + datetime.timedelta(days=2), 16), 'e': ms(T + datetime.timedelta(days=2), 16, 30), 'st': 2},
]
for e in ev:
    e.setdefault('all', False)
    e.setdefault('bd', False)
tasks = ['להתקשר לחברת הביטוח', 'לשלוח הצעת מחיר ללקוח', 'לקנות מתנה לדנה', 'להזמין תור למוסך', 'לסיים את המצגת לרבעון הבא כולל הנתונים של נובמבר', 'לחדש דרכון']
m = eink.Model(now, ev, tasks, {'mx': 19, 'mn': 11, 'rain': 60, 'kind': 'rain'}, [(1, 'המשפחה'), (2, 'יומן משותף')], 80)
days = int(os.environ.get('DAYS') or 7)
m.days = days
gray = bool(os.environ.get('GRAY'))
for mode in ('month', 'agenda', 'tasks', 'week', 'week2', 'today'):
    cv = eink.render(m, mode, gray)
    open(os.path.join(out, 'eink-%s%s%s.png' % (mode, '' if days == 7 else '-%d' % days, '-g' if gray else '')), 'wb').write(cv.png())
    if gray:
        open(os.path.join(out, '%s-g.png' % mode), 'wb').write(cv.png2())
        continue
    b = cv.bmp()
    open(os.path.join(out, '%s.bmp' % mode), 'wb').write(b)
    assert len(b) == 48062, len(b)
    print(mode, 'ok')
