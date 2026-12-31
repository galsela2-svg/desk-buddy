"""The e-ink calendar (Gal 2026-12-15): Pikoro's brain draws Gal's Google Calendar as a black-and-white picture
for the TRMNL 7.5" e-ink kit (Seeed XIAO ESP32-S3 PLUS, 800x480, 1 bit) and hands it to the Supabase function
`eink`, which the panel asks every few minutes (it runs the official TRMNL firmware, pointed at our server).

Python standard library only (Termux). Text comes from brain/eink_font.json (Liberation Sans rendered with
monochrome hinting by tools/make_eink_font.py), so letters are crisp on e-ink, with no gray edges.

Modes (picked in the app: Settings > לוח שנה E-Ink, saved in the phone's vault as buddyEink1):
  month   the whole month, events written in every day
  agenda  the month on the left, today / tomorrow / the rest of the week on the right
  tasks   open tasks on the right, the month on the left
  week    this week, seven columns, every meeting with its time
  today   one big day: date, weather, next meeting, tasks, and a timeline of the day
  auto    changes by itself: workdays = agenda, evenings = week, weekend = month

Gal's own calendars are solid black with white text; other calendars (the wife's, shared ones) are outlined,
outlined with stripes, or dashed, and the legend at the bottom names them.
The picture only changes when something on it changes (no clock on it), so the panel redraws rarely.
"""
import aesgcm, base64, datetime, hashlib, json, os, struct, threading, time, urllib.parse, urllib.request, zlib

HERE = os.path.dirname(os.path.abspath(__file__))
W, H = 800, 480
LEVEL = (255, 0, 170, 85)  # pixel value -> gray: white, black, light gray, dark gray
DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת']
DAYS1 = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳']
MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר']
MODES = ('month', 'agenda', 'tasks', 'week', 'week2', 'today', 'auto')

# ---------------------------------------------------------------- fonts
_FONTS = None


def font(name):
    global _FONTS
    if _FONTS is None:
        raw = json.load(open(os.path.join(HERE, 'eink_font.json'), encoding='utf-8'))
        _FONTS = {}
        for k, f in raw.items():
            g = {ch: (v[0], v[1], v[2], [int(r, 16) for r in v[4]]) for ch, v in f['g'].items()}
            _FONTS[k] = {'asc': f['asc'], 'desc': f['desc'], 'g': g}
    return _FONTS[name]


# ---------------------------------------------------------------- right-to-left text
MIRROR = {'(': ')', ')': '(', '[': ']', ']': '[', '<': '>', '>': '<', '{': '}', '}': '{'}


def _cls(ch):
    o = ord(ch)
    if 0x590 <= o <= 0x5ff:
        return 'R'
    if ch.isalnum():
        return 'L'
    return 'N'


def visual(s):
    """Logical text -> the order its letters are drawn left to right, in a right-to-left paragraph."""
    if not s:
        return s
    runs = []
    for i, ch in enumerate(s):
        c = _cls(ch)
        if c == 'N' and ch in '%°' and i and s[i - 1].isdigit():
            c = 'L'  # 60% and 19° stay with their number
        elif c == 'N' and ch == '+' and i + 1 < len(s) and s[i + 1].isdigit():
            c = 'L'
        if runs and runs[-1][0] == c:
            runs[-1][1].append(ch)
        else:
            runs.append([c, [ch]])
    if all(r[0] != 'R' for r in runs):
        return s  # all Latin / digits: left to right as is
    for i, r in enumerate(runs):
        if r[0] == 'N':
            p = runs[i - 1][0] if i > 0 else 'R'
            n = runs[i + 1][0] if i + 1 < len(runs) else 'R'
            r[0] = p if p == n and p != 'N' else 'R'
    merged = []
    for c, chs in runs:
        if merged and merged[-1][0] == c:
            merged[-1][1].extend(chs)
        else:
            merged.append([c, list(chs)])
    out = []
    for c, chs in reversed(merged):
        out.append(''.join(chs) if c == 'L' else ''.join(MIRROR.get(x, x) for x in reversed(chs)))
    return ''.join(out)


def clean(t):
    """Keep what the font can draw (emoji and odd symbols go), squeeze spaces."""
    g = font('r15')['g']
    t = ''.join(ch if ch in g else ' ' for ch in str(t or '').replace('\n', ' ').replace('‏', '').replace('‎', ''))
    return ' '.join(t.split())


# ---------------------------------------------------------------- 1-bit canvas
class Canvas:
    def __init__(self, gray=False):
        self.p = bytearray(W * H)  # 0 white, 1 black, 2 light gray, 3 dark gray (grays only when gray is on)
        self.g = bool(gray)

    def soft(self, c=1):
        """Colour for things that should step back (past days, other months, inner grid lines): dark gray in gray mode."""
        return 3 if self.g else c

    def rect(self, x, y, w, h, c=1):
        x0, y0, x1, y1 = max(0, int(x)), max(0, int(y)), min(W, int(x + w)), min(H, int(y + h))
        if x1 <= x0 or y1 <= y0:
            return
        row = bytes([c]) * (x1 - x0)
        for yy in range(y0, y1):
            self.p[yy * W + x0:yy * W + x1] = row

    def frame(self, x, y, w, h, t=1, c=1):
        self.rect(x, y, w, t, c)
        self.rect(x, y + h - t, w, t, c)
        self.rect(x, y, t, h, c)
        self.rect(x + w - t, y, t, h, c)

    def dash(self, x, y, w, h, on=4, off=3):
        for xx in range(int(x), int(x + w), on + off):
            self.rect(xx, y, min(on, x + w - xx), 1)
            self.rect(xx, y + h - 1, min(on, x + w - xx), 1)
        for yy in range(int(y), int(y + h), on + off):
            self.rect(x, yy, 1, min(on, y + h - yy))
            self.rect(x + w - 1, yy, 1, min(on, y + h - yy))

    def hatch(self, x, y, w, h, step=4):
        x, y, w, h = int(x), int(y), int(w), int(h)
        for yy in range(y, y + h):
            for xx in range(x + ((yy - y) % step), x + w, step):
                if 0 <= xx < W and 0 <= yy < H:
                    self.p[yy * W + xx] = 1

    def dots(self, x, y, w, h, step=4):
        x, y, w, h = int(x), int(y), int(w), int(h)
        for yy in range(y, y + h, step):
            for xx in range(x + (yy // step % 2) * (step // 2), x + w, step):
                if 0 <= xx < W and 0 <= yy < H:
                    self.p[yy * W + xx] = 1

    def dither(self, x, y, w, h, step=2):
        """A gray made of black dots for the 1-bit panel: step 2 = 25%, 3 = 11%."""
        x, y, w, h = int(x), int(y), int(w), int(h)
        for yy in range(max(0, y), min(H, y + h)):
            if (yy - y) % step:
                continue
            o = ((yy - y) // step % 2) * (step // 2) if step > 2 else 0
            for xx in range(max(0, x + o), min(W, x + w), step):
                self.p[yy * W + xx] = 1

    def shade(self, x, y, w, h, level):
        """level 2 light gray, 3 dark gray: real gray in gray mode, dots on the 1-bit panel."""
        if self.g:
            self.rect(x, y, w, h, level)
        else:
            self.dither(x, y, w, h, 2 if level == 3 else 3)

    def disc(self, cx, cy, r, c=1):
        for dy in range(-r, r + 1):
            dx = int((r * r - dy * dy) ** 0.5 + 0.3)
            self.rect(cx - dx, cy + dy, 2 * dx + 1, 1, c)

    def ring(self, cx, cy, r, t=2):
        for dy in range(-r, r + 1):
            for dx in range(-r, r + 1):
                d = (dx * dx + dy * dy) ** 0.5
                if r - t < d <= r + 0.3 and 0 <= cx + dx < W and 0 <= cy + dy < H:
                    self.p[(cy + dy) * W + cx + dx] = 1

    def line(self, x0, y0, x1, y1, t=1):
        n = max(abs(x1 - x0), abs(y1 - y0), 1)
        for i in range(n + 1):
            self.rect(round(x0 + (x1 - x0) * i / n) - t // 2, round(y0 + (y1 - y0) * i / n) - t // 2, t, t)

    # ---- text
    @staticmethod
    def width(s, f):
        F = font(f)['g']
        return sum(F[ch][0] for ch in s if ch in F)

    def fit(self, s, f, maxw, ell=True):
        """Shorten logical text (with … unless ell is False) so it fits maxw pixels."""
        s = clean(s)
        if maxw is None or self.width(s, f) <= maxw:
            return s
        e = self.width('…', f) if ell else 0
        while s and self.width(s, f) + e > maxw:
            s = s[:-1]
        return s.rstrip() + ('…' if ell else '')

    def text(self, x, y, s, f, c=1, align='r', maxw=None, ell=True):
        """Draw text with its top at y. align 'r': x is the right edge (Hebrew), 'l': left edge, 'c': centre.
        Returns the drawn width."""
        s = self.fit(s, f, maxw, ell)
        v = visual(s)
        F = font(f)
        w = self.width(v, f)
        x0 = x - w if align == 'r' else x - w // 2 if align == 'c' else x
        cx = int(x0)
        for ch in v:
            g = F['g'].get(ch)
            if not g:
                continue
            adv, ox, oy, rows = g
            for ry, bits in enumerate(rows):
                if not bits:
                    continue
                yy = y + oy + ry
                if yy < 0 or yy >= H:
                    continue
                base = yy * W
                bx = cx + ox
                while bits:
                    lsb = bits & -bits
                    xx = bx + lsb.bit_length() - 1
                    if 0 <= xx < W:
                        self.p[base + xx] = c
                    bits ^= lsb
            cx += adv
        return w

    def wrap(self, s, f, maxw, lines):
        """Split text into up to `lines` lines that fit maxw (last one shortened with …)."""
        words, out, cur = clean(s).split(' '), [], ''
        for i, wd in enumerate(words):
            t = (cur + ' ' + wd).strip()
            if self.width(t, f) <= maxw or not cur:
                cur = t
            else:
                out.append(cur)
                cur = wd
                if len(out) == lines - 1:
                    cur = ' '.join(words[i:])
                    break
        out.append(cur)
        return [self.fit(l, f, maxw) for l in out[:lines] if l]

    # ---- output
    def bmp(self):
        """1-bit BMP exactly as the TRMNL firmware wants it: 800x480, palette black/white, bottom-up rows."""
        rows = []
        for y in range(H - 1, -1, -1):
            r = self.p[y * W:(y + 1) * W]
            b = bytearray(W // 8)
            for i in range(W // 8):
                v = 0
                for k in range(8):
                    v = (v << 1) | (0 if r[i * 8 + k] in (1, 3) else 1)  # bit 1 = palette[1] = white
                b[i] = v
            rows.append(bytes(b))
        data = b''.join(rows)
        head = b'BM' + struct.pack('<IHHI', 62 + len(data), 0, 0, 62)
        info = struct.pack('<IiiHHIIiiII', 40, W, H, 1, 1, 0, len(data), 2835, 2835, 2, 2)
        return head + info + b'\x00\x00\x00\x00\xff\xff\xff\x00' + data

    def png2(self):
        """2-bit grayscale PNG for the panel in gray mode (TRMNL firmware 1.6+ shows 4 shades)."""
        q = (3, 0, 2, 1)  # 0 white, 1 black, 2 light, 3 dark  ->  2-bit gray value (0 black .. 3 white)
        raw = bytearray()
        for y in range(H):
            r = self.p[y * W:(y + 1) * W]
            b = bytearray(W // 4)
            for i in range(W // 4):
                b[i] = (q[r[i * 4]] << 6) | (q[r[i * 4 + 1]] << 4) | (q[r[i * 4 + 2]] << 2) | q[r[i * 4 + 3]]
            raw += b'\x00' + b

        def chunk(t, d):
            return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
        return (b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', W, H, 2, 0, 0, 0, 0))
                + chunk(b'IDAT', zlib.compress(bytes(raw), 9)) + chunk(b'IEND', b''))

    def png(self, scale=1):
        """Grayscale PNG (for previews)."""
        raw = bytearray()
        for y in range(H):
            r = bytes(LEVEL[v] for v in self.p[y * W:(y + 1) * W])
            if scale > 1:
                r = bytes(b for b in r for _ in range(scale))
            for _ in range(scale):
                raw += b'\x00' + r

        def chunk(t, d):
            return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
        return (b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', W * scale, H * scale, 8, 0, 0, 0, 0))
                + chunk(b'IDAT', zlib.compress(bytes(raw), 9)) + chunk(b'IEND', b''))


# ---------------------------------------------------------------- small drawings
def chip(cv, x, y, w, h, style):
    """Marker for one calendar. 0 = mine (solid), 1 outline, 2 outline + stripes at the start, 3 dashed.
    Returns the text colour to use inside it and how much room the marker itself takes on the right."""
    if style == 0:
        cv.rect(x, y, w, h)
        return 0, 0
    # more calendars of mine (Gal 2026-12-31: tell them apart with grays): 4 light gray, 5 darker gray, 6 solid + white stripe,
    # 7 light gray with a dark band. On the 1-bit panel the grays are dot patterns; in gray mode real grays.
    if style == 4:
        cv.shade(x, y, w, h, 2)
        cv.frame(x, y, w, h)
        return 1, 0
    if style == 5:
        if cv.g:
            cv.rect(x, y, w, h, 3)
            return 0, 0
        cv.frame(x, y, w, h, 2)  # dense dots only in a band: text over them is hard to read
        cv.dither(x + w - 10, y + 2, 8, h - 4, 2)
        return 1, 10
    if style == 6:
        cv.rect(x, y, w, h)
        cv.rect(x + w - 6, y, 2, h, 0)
        return 0, 6
    if style == 7:
        cv.shade(x, y, w, h, 2)
        cv.frame(x, y, w, h)
        cv.rect(x + w - 7, y, 7, h)
        return 1, 7
    if cv.g and style in (1, 2):  # gray mode (Gal 2026-12-15): others' calendars are a light gray block
        cv.rect(x, y, w, h, 2)
        if style == 2:
            cv.rect(x + w - 6, y, 6, h, 3)
            return 1, 6
        return 1, 0
    if style == 3:
        cv.dash(x, y, w, h)
        return 1, 0
    cv.frame(x, y, w, h)
    if style == 2:
        cv.hatch(x + w - 7, y, 7, h, 3)
        cv.rect(x + w - 7, y, 1, h)
        return 1, 7
    return 1, 0


def mark(cv, x, y, w, h, style):
    if style == 0:
        cv.rect(x, y, w, h)
    elif style in (4, 5, 6, 7):
        chip(cv, x, y, w, h, style)
    elif cv.g and style == 1:
        cv.rect(x, y, w, h, 2)
    elif cv.g and style == 2:
        cv.rect(x, y, w, h, 3)
    elif style == 2:
        cv.frame(x, y, w, h)
        cv.hatch(x, y, w, h, 3)
    elif style == 3:
        cv.dash(x, y, w, h, 2, 2)
    else:
        cv.frame(x, y, w, h)


def balloon(cv, x, y, s=12):
    """A small balloon (birthdays), top-left at x,y."""
    r = s // 3
    cv.ring(x + s // 2, y + r + 1, r + 1, 2)
    cv.rect(x + s // 2 - 1, y + 2 * r + 2, 3, 2)
    cv.line(x + s // 2, y + 2 * r + 3, x + s // 2 - 2, y + s, 1)


def wx_icon(cv, x, y, kind, s=26):
    cx, cy = x + s // 2, y + s // 2
    if kind == 'sun':
        cv.disc(cx, cy, s // 5)
        for i in range(8):
            import math
            a = i * math.pi / 4
            cv.line(int(cx + math.cos(a) * s * .32), int(cy + math.sin(a) * s * .32), int(cx + math.cos(a) * s * .47), int(cy + math.sin(a) * s * .47), 2)
        return
    # cloud (and rain / storm under it)
    top = y + (2 if kind == 'cloud' else 0)
    cv.disc(x + s * 0.35, top + s * 0.42, s // 5)
    cv.disc(x + s * 0.6, top + s * 0.35, s // 4)
    cv.rect(x + s * 0.18, top + s * 0.42, s * 0.66, s * 0.2)
    if kind in ('rain', 'storm'):
        for i in range(3):
            cv.line(int(x + s * (0.3 + i * 0.2)), int(top + s * 0.72), int(x + s * (0.25 + i * 0.2)), int(top + s * 0.95), 2)


def battery(cv, x, y, pct):
    """Battery icon + percent, left-aligned at x. Returns the width used."""
    cv.frame(x, y, 30, 15, 2)
    cv.rect(x + 30, y + 4, 3, 7)
    cv.rect(x + 3, y + 3, max(1, round(24 * pct / 100)), 9)
    w = 38 + cv.text(x + 38, y - 2, '%d%%' % pct, 'b17', align='l')
    if pct <= 15:
        w += 8 + cv.text(x + w + 8, y - 2, 'להטעין', 'b17', align='l')
    return w


# ---------------------------------------------------------------- the data
class Model:
    """Everything the picture needs. Times are local (the server runs in Israel)."""

    def __init__(self, now, events=(), tasks=(), weather=None, cals=(), bat=None, end_of_day='15:45', days=7):
        self.now = now
        self.today = now.date()
        self.events = sorted(events, key=lambda e: (not e.get('all'), e['s']))
        self.tasks = [clean(t) for t in tasks if clean(t)]
        self.weather = weather
        self.cals = list(cals)  # [(style, name)] for the legend
        self.bat = bat  # panel battery 0-100 (in steps of 10), None = unknown
        self.eod = end_of_day
        self.days = days if days in (5, 6, 7) else 7  # 5 = Sunday-Thursday, 6 = Sunday-Friday

    def shown(self, d):
        return (d.weekday() + 1) % 7 < self.days

    def on(self, d):
        """Events that touch day d (all-day ones first)."""
        out = []
        a = datetime.datetime.combine(d, datetime.time()).timestamp() * 1000
        b = a + 86400000
        for e in self.events:
            if e['s'] < b and (e['e'] > a or (e['e'] <= e['s'] and e['s'] >= a)):
                out.append(e)
        return out

    @staticmethod
    def hm(ms):
        t = datetime.datetime.fromtimestamp(ms / 1000)
        return '%d:%02d' % (t.hour, t.minute)


def sunday_of(d):
    return d - datetime.timedelta(days=(d.weekday() + 1) % 7)


# ---------------------------------------------------------------- shared parts
def header(cv, m, title, sub=''):
    cv.text(W - 14, 7, title, 'b30')
    tw = cv.width(clean(title), 'b30')
    if sub:
        cv.text(W - 14 - tw - 16, 17, sub, 'r17')
    x = 14
    if m.bat is not None:
        x += battery(cv, x, 18, m.bat) + 18
    w = m.weather
    if w:
        wx_icon(cv, x, 10, w.get('kind', 'sun'), 28)
        x += 36
        x += cv.text(x, 14, '%d°/%d°' % (w['mx'], w['mn']), 'b20', align='l') + 8
        if w.get('rain', 0) >= 40:
            x += cv.text(x, 17, 'גשם %d%%' % w['rain'], 'r17', align='l') + 8
    cv.rect(0, 50, W, 2)


def footer(cv, m):
    y = H - 20
    cv.rect(0, y - 2, W, 1)
    x = W - 12
    items = [(0, 'שלי')] + [c for c in m.cals if c[0] != 0]
    for style, name in items[:8]:
        if x - 26 - cv.width(clean(name), 'r15') < 130:
            break  # room for the birthday mark
        mark(cv, x - 20, y + 4, 20, 11, style)
        x -= 26
        x -= cv.text(x, y + 2, name, 'r15', maxw=150) + 18
    if any(e.get('bd') for e in m.events):
        balloon(cv, x - 13, y + 3, 13)
        x -= 18
        x -= cv.text(x, y + 2, 'יום הולדת', 'r15') + 18


def event_line(cv, x_r, y, w, e, m, f='r13', fb='b13', h=16, day=None, notime=False):
    """One event as a chip in the given width: [time] title, inside its calendar's marker."""
    if e.get('bd'):
        balloon(cv, x_r - 13, y + 2, 12)
        cv.text(x_r - 16, y + (h - 15) // 2, e['t'], fb, maxw=w - 18, ell=not notime)
        return
    col, pad = chip(cv, x_r - w, y, w, h, e['st'])
    xr = x_r - 3 - pad
    starts_today = day is None or datetime.datetime.fromtimestamp(e['s'] / 1000).date() == day
    if not e.get('all') and starts_today and not notime:
        xr -= cv.text(xr, y + (h - 15) // 2, m.hm(e['s']), fb, col) + 4
    cv.text(xr, y + (h - 15) // 2, e['t'], f, col, maxw=xr - (x_r - w) - 3, ell=not notime)


def month_grid(cv, m, x0, y0, w, h, full=True):
    """The month, Sunday on the right. full: events written in each day; else small marks per event."""
    first = m.today.replace(day=1)
    start = sunday_of(first)
    nxt = (first + datetime.timedelta(days=32)).replace(day=1)
    weeks = ((nxt - start).days + 6) // 7
    if m.days < 7:  # skip a first/last row that has none of the shown days of this month
        while weeks > 1 and all((start + datetime.timedelta(days=i)).month != m.today.month for i in range(m.days)):
            start += datetime.timedelta(days=7)
            weeks -= 1
        while weeks > 1 and all((start + datetime.timedelta(days=(weeks - 1) * 7 + i)).month != m.today.month for i in range(m.days)):
            weeks -= 1
    nd = m.days
    hh = 22 if full else 20
    cw = w / nd
    for i in range(nd):
        xr = x0 + w - i * cw
        cv.text(int(xr - cw / 2), y0 + 3, DAYS[i] if full else DAYS1[i], 'b15' if full else 'b13', align='c')
    cv.rect(x0, y0 + hh, w, 1)
    rh = (h - hh) / weeks
    for r in range(1, weeks):
        cv.rect(x0, int(y0 + hh + r * rh), w, 1, cv.soft())
    for i in range(1, nd):
        cv.rect(int(x0 + w - i * cw), y0 + hh, 1, h - hh, cv.soft())
    tcell = None
    for r in range(weeks):
        for i in range(nd):
            d = start + datetime.timedelta(days=r * 7 + i)
            xr, xl = int(x0 + w - i * cw), int(x0 + w - (i + 1) * cw)
            yt, yb = int(y0 + hh + r * rh), int(y0 + hh + (r + 1) * rh)
            inside = d.month == m.today.month
            num = str(d.day)
            if d == m.today:
                tcell = (xl, yt, xr - xl + 1, yb - yt + 1)
            if not inside:
                cv.text(xr - 5, yt + 3, num, 'r13', cv.soft())
                continue
            if full:
                if d == m.today:
                    nw = cv.width(num, 'b17') + 10
                    cv.rect(xr - nw - 3, yt + 2, nw, 20)
                    cv.text(xr - 8, yt + 3, num, 'b17', 0)
                else:
                    cv.text(xr - 5, yt + 3, num, 'b17' if d >= m.today else 'r17', 1 if d >= m.today else cv.soft())
                evs = m.on(d)
                top, avail = yt + 24, yb - yt - 25
                n = max(0, int((avail + 2) // 18))
                show = evs if len(evs) <= n else evs[:max(0, n - 1)]
                for k, e in enumerate(show):
                    event_line(cv, xr - 3, top + k * 18, xr - xl - 5, e, m, day=d)
                if len(evs) > len(show):
                    cv.text(xr - 6, top + len(show) * 18 + 1, '+%d נוספים' % (len(evs) - len(show)), 'b13')
            else:
                if d == m.today:
                    cv.disc((xl + xr) // 2, yt + 13, 11)
                    cv.text((xl + xr) // 2, yt + 4, num, 'b15', 0, align='c')
                else:
                    cv.text((xl + xr) // 2, yt + 4, num, 'b15' if d >= m.today else 'r15', 1 if d >= m.today else cv.soft(), align='c')
                # the start of each title (Gal 2026-12-15: words, not little squares)
                evs = m.on(d)
                top = yt + 23
                n = max(0, int((yb - top - 1) // 16))
                show = evs if len(evs) <= n else evs[:max(0, n - 1)]
                for k, e in enumerate(show):
                    event_line(cv, xr - 2, top + k * 16, xr - xl - 3, e, m, h=15, day=d, notime=True)
                if len(evs) > len(show):
                    cv.text(xr - 4, top + len(show) * 16, '+%d' % (len(evs) - len(show)), 'b13')
    if tcell:
        cv.frame(*tcell, t=3)


def agenda(cv, m, x0, y0, w, h, sections=('today', 'tomorrow', 'week')):
    """Today / tomorrow / the rest of the week as lists, right-aligned."""
    xr = x0 + w - 10
    y = y0 + 8
    ybot = y0 + h - 4
    now_ms = m.now.timestamp() * 1000
    left = []

    def head(t, inv):
        nonlocal y
        if inv:
            cv.rect(x0 + 6, y, w - 12, 24)
            cv.text(xr - 4, y + 3, t, 'b17', 0)
        else:
            cv.text(xr, y + 3, t, 'b17')
            cv.rect(x0 + 6, y + 23, w - 12, 1)
        y += 30

    def row(e, day=None, label=None):
        nonlocal y
        if y + 22 > ybot - 22:
            left.append(e)
            return
        tx = xr
        if label:
            cv.text(tx, y + 1, label, 'b15')
            tx -= 42
        if e.get('bd'):
            balloon(cv, tx - 13, y + 3, 13)
            cv.text(tx - 18, y + 1, 'יום הולדת: ' + e['t'], 'r17', maxw=tx - 18 - x0 - 8)
            y += 24
            return
        past = not e.get('all') and e['e'] <= now_ms and day == m.today
        cur = not e.get('all') and e['s'] <= now_ms < e['e'] and day == m.today
        if cur:
            cv.rect(x0 + 6, y - 2, w - 12, 24)
        c = 0 if cur else cv.soft() if past else 1
        t = 'כל היום' if e.get('all') else m.hm(e['s'])
        cv.text(tx, y + 1, t, 'b15', c)
        tx -= 52 if not e.get('all') else cv.width(clean(t), 'b15') + 8
        if cur:
            cv.rect(tx - 12, y + 4, 12, 12, 0)
            mark(cv, tx - 11, y + 5, 10, 10, e['st'])
        else:
            mark(cv, tx - 12, y + 4, 12, 12, e['st'])
        tx -= 18
        tw = cv.text(tx, y + 1, e['t'], 'r17', c, maxw=tx - x0 - 10)
        if past:
            cv.rect(tx - tw, y + 10, tw, 1)
        y += 24

    today, tom = m.today, m.today + datetime.timedelta(days=1)
    while not m.shown(tom):
        tom += datetime.timedelta(days=1)
    if 'today' in sections:
        head('היום · %s %d.%d' % (DAYS[(today.weekday() + 1) % 7], today.day, today.month), True)
        ev = m.on(today)
        for e in ev:
            row(e, today)
        if not ev:
            cv.text(xr, y, 'אין פגישות היום', 'r17')
            y += 26
        y += 6
    if 'tomorrow' in sections and y + 60 < ybot:
        head('%s · %s %d.%d' % ('מחר' if tom == today + datetime.timedelta(days=1) else 'הבא', DAYS[(tom.weekday() + 1) % 7], tom.day, tom.month), False)
        ev = m.on(tom)
        for e in ev:
            row(e, tom)
        if not ev:  # Gal 2026-12-31: an empty day stays empty (no "פנוי")
            y += 26
        y += 6
    if 'week' in sections and y + 60 < ybot:
        head('בימים הקרובים', False)
        any_ = False
        for k in range(1, 9):
            d = tom + datetime.timedelta(days=k)
            if not m.shown(d) or (d - today).days > 8:
                continue
            for e in m.on(d):
                if datetime.datetime.fromtimestamp(e['s'] / 1000).date() < d and e.get('all'):
                    continue
                row(e, d, '%s %d' % (DAYS1[(d.weekday() + 1) % 7], d.day))
                any_ = True
        if not any_:
            cv.text(xr, y, 'שבוע רגוע', 'r17')
    if left:
        cv.rect(x0 + 6, ybot - 20, w - 12, 1)
        cv.text(xr, ybot - 17, 'ועוד %d' % len(left), 'b15')


def task_list(cv, m, x0, y0, w, h):
    xr = x0 + w - 10
    y = y0 + 8
    cv.rect(x0 + 6, y, w - 12, 26)
    cv.text(xr - 4, y + 3, 'משימות', 'b20', 0)
    if m.tasks:
        cv.text(x0 + 14, y + 5, str(len(m.tasks)), 'b17', 0, align='l')
    y += 36
    if not m.tasks:
        cv.text(xr, y + 4, 'הרשימה ריקה. כל הכבוד!', 'r17')
        return
    ybot = y0 + h - 6
    for i, t in enumerate(m.tasks):
        lines = cv.wrap(t, 'r17', w - 46, 2)
        need = 22 * len(lines) + 8
        if y + need > ybot:
            cv.text(xr, ybot - 18, 'ועוד %d משימות' % (len(m.tasks) - i), 'b15')
            break
        cv.frame(xr - 16, y + 2, 16, 16, 2)
        for k, l in enumerate(lines):
            cv.text(xr - 26, y + k * 22, l, 'r17')
        y += need
        cv.rect(xr - 4 - (w - 30), y - 5, w - 30, 1) if i < len(m.tasks) - 1 else None


def next_strip(cv, m, x0, y0, w, h):
    """One line under the small month: what's next today."""
    cv.rect(x0, y0, w, 1)
    now_ms = m.now.timestamp() * 1000
    nx = next((e for e in m.on(m.today) if not e.get('all') and not e.get('bd') and e['e'] > now_ms), None)
    xr = x0 + w - 10
    if nx:
        lab = 'עכשיו' if nx['s'] <= now_ms else 'הבא'
        xr -= cv.text(xr, y0 + 9, lab + ':', 'b17') + 8
        xr -= cv.text(xr, y0 + 9, m.hm(nx['s']), 'b17') + 8
        mark(cv, xr - 14, y0 + 12, 14, 14, nx['st'])
        xr -= 22
        cv.text(xr, y0 + 9, nx['t'], 'r17', maxw=xr - x0 - 8)
    else:
        cv.text(xr, y0 + 9, 'אין עוד פגישות היום', 'r17')


# ---------------------------------------------------------------- the modes
def draw_month(cv, m):
    header(cv, m, '%s %d' % (MONTHS[m.today.month - 1], m.today.year))
    month_grid(cv, m, 0, 52, W, H - 74, True)
    footer(cv, m)


def draw_agenda(cv, m):
    header(cv, m, '%s %d' % (MONTHS[m.today.month - 1], m.today.year))
    side = 330
    agenda(cv, m, W - side, 52, side, H - 74)
    cv.rect(W - side - 2, 52, 2, H - 74)
    month_grid(cv, m, 0, 52, W - side - 2, H - 74, False)
    footer(cv, m)


def draw_tasks(cv, m):
    header(cv, m, '%s %d' % (MONTHS[m.today.month - 1], m.today.year))
    side = 330
    task_list(cv, m, W - side, 52, side, H - 74)
    cv.rect(W - side - 2, 52, 2, H - 74)
    month_grid(cv, m, 0, 52, W - side - 2, H - 74 - 40, False)
    next_strip(cv, m, 0, H - 62, W - side - 2, 40)
    footer(cv, m)


def week_cols(cv, m, s, y0, y1, compact=False):
    """One week in day columns (Sunday on the right) between y0 and y1.
    compact: one line per meeting (start time + title), for the small next-week strip."""
    cw = W / m.days
    hh = 22 if compact else 26
    for i in range(m.days):
        d = s + datetime.timedelta(days=i)
        xr, xl = int(W - i * cw), int(W - (i + 1) * cw)
        if i:
            cv.rect(xr, y0, 1, y1 - y0)
        lab = '%s %d' % (DAYS[i], d.day)
        fl = 'b15' if compact else 'b17'
        if d == m.today:
            cv.rect(xl + 1, y0, xr - xl - 1, hh)
            cv.text((xl + xr) // 2, y0 + 3, lab, fl, 0, align='c')
        else:
            cv.text((xl + xr) // 2, y0 + 3, lab, fl if d >= m.today else fl.replace('b', 'r'), 1 if d >= m.today else cv.soft(), align='c')
        cv.rect(xl, y0 + hh, xr - xl, 1)
        y = y0 + hh + 5
        evs = m.on(d)
        bw = xr - xl - 8
        for k, ev in enumerate(evs):
            if compact:
                if y + 18 > y1 or (y + 36 > y1 and k < len(evs) - 1):
                    cv.text(xr - 6, y, '+%d' % (len(evs) - k), 'b13')
                    break
                if ev.get('bd'):
                    balloon(cv, xr - 16, y + 2, 11)
                    cv.text(xr - 19, y, ev['t'], 'b13', maxw=bw - 14)
                else:
                    col, pad = chip(cv, xl + 4, y, bw, 17, ev['st'])
                    xx = xr - 7 - pad
                    if not ev.get('all'):
                        xx -= cv.text(xx, y + 1, m.hm(ev['s']), 'b13', col) + 4
                    cv.text(xx, y + 1, ev['t'], 'r13', col, maxw=xx - xl - 6, ell=False)
                y += 19
                continue
            if ev.get('bd'):
                if y + 20 > y1:
                    break
                balloon(cv, xr - 17, y + 2, 12)
                cv.text(xr - 20, y + 1, ev['t'], 'b15', maxw=bw - 16)
                y += 21
                continue
            lines = cv.wrap(ev['t'], 'r15', bw - 10, 2)
            bh = 19 + 17 * len(lines) + 3
            if y + bh > y1 - 18 and k < len(evs) - 1 or y + bh > y1:
                cv.text(xr - 6, y + 1, '+%d נוספים' % (len(evs) - k), 'b13')
                break
            col, pad = chip(cv, xl + 4, y, bw, bh, ev['st'])
            t = 'כל היום' if ev.get('all') else '%s–%s' % (m.hm(ev['s']), m.hm(ev['e']))
            cv.text(xr - 7 - pad, y + 2, t, 'b15', col)
            for li, l in enumerate(lines):
                cv.text(xr - 7 - pad, y + 19 + li * 17, l, 'r15', col)
            y += bh + 4


def week_start(m):
    s = sunday_of(m.today)
    if not m.shown(m.today):  # weekend with Friday/Saturday hidden: the coming week
        s += datetime.timedelta(days=7)
    return s


def rng_of(s, e):
    return '%d–%d ב%s' % (s.day, e.day, MONTHS[e.month - 1]) if s.month == e.month else '%d.%d–%d.%d' % (s.day, s.month, e.day, e.month)


def draw_week(cv, m):
    s = week_start(m)
    header(cv, m, 'השבוע' if s <= m.today else 'השבוע הבא', rng_of(s, s + datetime.timedelta(days=m.days - 1)))
    week_cols(cv, m, s, 52, H - 22)
    footer(cv, m)


def draw_week2(cv, m):
    """Gal 2026-12-31: this week big, and the next week in the bottom quarter."""
    s = week_start(m)
    n = s + datetime.timedelta(days=7)
    header(cv, m, 'השבוע' if s <= m.today else 'השבוע הבא', rng_of(s, n + datetime.timedelta(days=m.days - 1)))
    split = 52 + int((H - 22 - 52) * 0.72)
    week_cols(cv, m, s, 52, split - 4)
    cv.rect(0, split - 2, W, 2)
    week_cols(cv, m, n, split + 2, H - 22, compact=True)
    footer(cv, m)


def draw_today(cv, m):
    d = m.today
    # right: the date, big
    xr = W - 20
    cv.text(xr, 10, str(d.day), 'b64')
    nw = cv.width(str(d.day), 'b64')
    cv.text(xr - nw - 14, 18, 'יום ' + DAYS[(d.weekday() + 1) % 7], 'b30')
    cv.text(xr - nw - 14, 54, '%s %d' % (MONTHS[d.month - 1], d.year), 'r20')
    if m.bat is not None:
        battery(cv, 410, 74, m.bat)
    if m.weather:
        w = m.weather
        wx_icon(cv, 410, 18, w.get('kind', 'sun'), 40)
        cv.text(456, 22, '%d°/%d°' % (w['mx'], w['mn']), 'b24', align='l')
        if w.get('rain', 0) >= 40:
            cv.text(456, 52, 'גשם %d%%' % w['rain'], 'r17', align='l')
    cv.rect(400, 92, W - 410, 2)
    # next meeting
    now_ms = m.now.timestamp() * 1000
    todays = [e for e in m.on(d) if not e.get('bd')]
    nx = next((e for e in todays if not e.get('all') and e['e'] > now_ms), None)
    y = 104
    if nx:
        cv.text(xr, y, 'עכשיו' if nx['s'] <= now_ms else 'הפגישה הבאה', 'b17')
        y += 26
        cv.text(xr, y, '%s–%s' % (m.hm(nx['s']), m.hm(nx['e'])), 'b30')
        y += 38
        for l in cv.wrap(nx['t'], 'b24', W - 430, 2):
            cv.text(xr, y, l, 'b24')
            y += 30
    else:
        cv.text(xr, y, 'אין עוד פגישות היום' if todays else 'יום בלי פגישות', 'b24')
        y += 34
    y += 6
    bds = [e for e in m.on(d) if e.get('bd')]
    for e in bds[:2]:
        balloon(cv, xr - 16, y + 3, 16)
        cv.text(xr - 24, y, 'יום הולדת ל' + e['t'], 'b20', maxw=W - 440)
        y += 28
    cv.rect(400, y + 2, W - 410, 1)
    # tasks under it
    y += 10
    cv.text(xr, y, 'משימות (%d)' % len(m.tasks) if m.tasks else 'אין משימות פתוחות', 'b17')
    y += 26
    for i, t in enumerate(m.tasks):
        if y + 22 > H - 26:
            break
        cv.frame(xr - 14, y + 3, 14, 14, 2)
        cv.text(xr - 22, y, t, 'r17', maxw=W - 450)
        y += 23
    # left: the day's timeline
    x0, x1, ty0, ty1 = 14, 386, 14, H - 34
    hours = list(range(7, 20))
    for e in todays:
        if not e.get('all'):
            a = datetime.datetime.fromtimestamp(e['s'] / 1000)
            b = datetime.datetime.fromtimestamp(e['e'] / 1000)
            if a.date() == d:
                hours = list(range(min(hours[0], a.hour), hours[-1] + 1))
            if b.date() == d:
                hours = list(range(hours[0], max(hours[-1], b.hour + (1 if b.minute else 0)) + 1))
    alld = [e for e in todays if e.get('all')]
    if alld:
        for e in alld[:2]:
            col, pad = chip(cv, x0 + 44, ty0, x1 - x0 - 44, 20, e['st'])
            cv.text(x1 - 6 - pad, ty0 + 2, e['t'], 'b15', col, maxw=x1 - x0 - 60)
            ty0 += 24
        ty0 += 4
    span = hours[-1] - hours[0]
    ph = (ty1 - ty0) / max(span, 1)
    for k, hr in enumerate(hours):
        yy = int(ty0 + k * ph)
        cv.text(x0, yy - 7, '%02d' % hr, 'r13', align='l')
        cv.dots(x0 + 26, yy, x1 - x0 - 26, 1, 3)
    if hours[0] * 60 <= m.now.hour * 60 + m.now.minute <= hours[-1] * 60:
        yy = int(ty0 + (m.now.hour + m.now.minute / 60 - hours[0]) * ph)
        cv.rect(x0 + 30, yy - 1, x1 - x0 - 30, 3)
        cv.disc(x0 + 32, yy, 5)
    base = datetime.datetime.combine(d, datetime.time(hours[0])).timestamp() * 1000
    for e in todays:
        if e.get('all'):
            continue
        ya = ty0 + max(0, (e['s'] - base) / 3600000 * ph)
        yb = ty0 + min(span, (e['e'] - base) / 3600000) * ph
        if yb - ya < 16:
            yb = ya + 16
        col, pad = chip(cv, x0 + 44, int(ya) + 1, x1 - x0 - 44, int(yb - ya) - 2, e['st'])
        lab = m.hm(e['s']) + ' ' + clean(e['t'])
        cv.text(x1 - 6 - pad, int(ya) + 2, lab, 'b15' if yb - ya >= 20 else 'b13', col, maxw=x1 - x0 - 58 - pad)
    cv.rect(398, 10, 2, H - 34)
    footer(cv, m)


DRAW = {'month': draw_month, 'agenda': draw_agenda, 'tasks': draw_tasks, 'week': draw_week, 'week2': draw_week2, 'today': draw_today}


def pick_mode(mode, now, eod='15:45'):
    if mode in DRAW:
        return mode
    # auto: workday hours = today's list next to the month; evenings = the week; Friday/Saturday = the month
    if now.weekday() in (4, 5):
        return 'month'
    h, mi = (int(x) for x in (eod or '15:45').split(':')[:2])
    if now.hour * 60 + now.minute >= h * 60 + mi + 60 or now.hour < 5:
        return 'week'
    return 'agenda'


def render(m, mode, gray=False):
    cv = Canvas(gray)
    DRAW[pick_mode(mode, m.now, m.eod)](cv, m)
    return cv


# ---------------------------------------------------------------- pulling the data (Google bridge, weather)
WMO_KIND = lambda c: 'storm' if c >= 95 else 'rain' if c >= 51 else 'cloud' if c >= 3 else 'sun'


def weather(prof):
    city = (prof.get('city') or 'קבוצת יבנה').strip()
    lat, lon = 31.81, 34.72
    if 'יבנה' not in city:
        with urllib.request.urlopen('https://geocoding-api.open-meteo.com/v1/search?count=1&language=he&name=' + urllib.parse.quote(city), timeout=15) as r:
            g = json.loads(r.read())
        if g.get('results'):
            lat, lon = g['results'][0]['latitude'], g['results'][0]['longitude']
    u = ('https://api.open-meteo.com/v1/forecast?latitude=%s&longitude=%s&daily=weather_code,temperature_2m_max,temperature_2m_min,'
         'precipitation_probability_max&timezone=auto&forecast_days=1' % (lat, lon))
    with urllib.request.urlopen(u, timeout=15) as r:
        w = json.loads(r.read())['daily']
    return {'mx': round(w['temperature_2m_max'][0]), 'mn': round(w['temperature_2m_min'][0]),
            'rain': int(w['precipitation_probability_max'][0] or 0), 'kind': WMO_KIND(int(w['weather_code'][0] or 0))}


class Job:
    """Runs inside one Buddy of the brain: draws the picture and hands it to the panels linked in the app."""

    def __init__(self, b, log):
        self.b, self.log = b, log
        self.busy = False
        self.t_last = 0
        self.last_key = ''
        self.cals = None
        self.t_cals = 0
        self.bat = {}
        self.fw = {}  # panel id -> firmware version; real grays need 1.6+ (factory 1.5.x shows only black and white)
        self.err = None
        self.quick, self.t_quick = {}, 0

    def cfg(self):
        try:
            c = json.loads(self.b.vault.get('buddyEink1') or '{}') or {}
        except Exception:
            c = {}
        # quick settings (Gal 2026-12-15: a new mode should show at once): the app also writes the look settings,
        # without keys, to docs coll 'einkcfg' id owner; read every few seconds, newer than the vault wins
        q = self.quick
        if q and (q.get('at') or 0) >= (c.get('at') or 0):
            c = dict(c, **{k: v for k, v in q.items() if k in ('mode', 'days', 'mine', 'hide', 'names', 'every', 'night', 'gray', 'at')})
        return c

    def pull_quick(self):
        if time.time() - self.t_quick < 6:
            return
        self.t_quick = time.time()
        try:
            rows = self.b.sb.select(self.b.grp, 'einkcfg')
            mine = getattr(self.b, 'mine', None) or {self.b.owner}
            rows = [r for r in rows if r.get('created_by') == r.get('id') and r.get('id') in mine]
            if rows:
                self.quick = max((r.get('data') or {} for r in rows), key=lambda d: d.get('at') or 0)
        except Exception:
            pass

    def tick(self):
        if self.b.vault.get('buddyEink1'):
            self.pull_quick()
        c = self.cfg()
        if not c or self.busy:
            return
        devs = [d for d in c.get('devs') or [] if isinstance(d, dict) and d.get('id') and d.get('rk')]
        every = max(5, int(c.get('every') or 15)) * 60
        key = json.dumps({k: v for k, v in c.items() if k not in ('at', 'devs')}, sort_keys=True) + json.dumps(c.get('devs'), sort_keys=True)
        now = datetime.datetime.now()
        night = c.get('night', 1) and (now.hour >= 22 or now.hour < 6)
        due = key != self.last_key or (time.time() - self.t_last > every and not (night and time.time() - self.t_last < 3 * 3600))
        if not due:
            return
        self.busy = True
        self.last_key = key
        self.t_last = time.time()
        threading.Thread(target=self.run, args=(c, devs), daemon=True).start()

    # ---- the simulator panel (Gal 2026-12-15: see on the phone, full screen, what the panel shows, even with no panel)
    def sim(self):
        """A virtual panel the brain links to itself, so the app's preview always has a picture.
        Its id and render key go to the app encrypted with the vault key (docs coll 'einksim', id = owner)."""
        m = self.b.m
        today = datetime.date.today().isoformat()
        if m.get('einksim') and m['einksim'].get('pub') == today:  # re-published daily (old docs are cleaned after 30 days)
            return m['einksim']
        if not self.b.vk:
            return None
        sb, url = self.b.sb, self.b.sb.url + '/functions/v1/eink'
        sim = m.get('einksim')
        if not sim:
            mac = '5E:' + ':'.join('%02X' % b for b in os.urandom(5))
            req = urllib.request.Request(url + '/api/setup', headers={'ID': mac, 'FW-Version': 'sim'})
            with urllib.request.urlopen(req, timeout=20) as r:
                code = json.loads(r.read()).get('friendly_id')
            s, j = sb._http('POST', '/functions/v1/eink', {'op': 'link', 'code': code, 'grp': self.b.grp})
            if s != 200 or not isinstance(j, dict) or not j.get('ok'):
                raise IOError('sim link: %s %s' % (s, j))
            sim = m['einksim'] = {'id': j['dev'], 'rk': j['rk']}
            self.log('eink: made the simulator panel', j['dev'])
        iv = os.urandom(12)
        ct = aesgcm.encrypt(base64.urlsafe_b64decode(self.b.vk + '=' * (-len(self.b.vk) % 4)), iv, json.dumps({'dev': sim['id'], 'rk': sim['rk']}).encode())
        b64u = lambda b: base64.urlsafe_b64encode(b).decode().rstrip('=')
        sb.put(self.b.grp, 'einksim', self.b.owner, {'iv': b64u(iv), 'ct': b64u(ct), 'at': None})
        sim['pub'] = today
        return sim

    # ---- data
    def gcall(self, op, **o):
        return self.b.think.gcall(op, **o)

    def calendars(self, c):
        if self.cals is None or time.time() - self.t_cals > 6 * 3600:
            try:
                self.cals = self.gcall('cals').get('cals') or []
            except Exception as e:
                self.log('eink: calendar list:', str(e)[:120])
                self.cals = self.cals or []
            self.t_cals = time.time()
        L = self.cals
        hide = set(c.get('hide') or [])
        named = c.get('names') or {}  # Gal 2026-12-31: a calendar he gave a name to (ניבונת) is one he wants on the panel
        if c.get('hide') is not None:  # the app saved a choice: everything not hidden shows (its "אחר" means show)
            show = [x for x in L if x['id'] not in hide]
        else:
            show = [x for x in L if (x.get('sel') or x.get('own') or x['id'] in (c.get('mine') or []) or named.get(x['id'])) and x['id'] not in hide]
        mine = set(c.get('mine') or [x['id'] for x in L if x.get('own')])
        st, k, j = {}, 0, 0
        main = next((x['id'] for x in show if x['id'] in mine and x.get('own')), None) or next((x['id'] for x in show if x['id'] in mine), None)
        for x in show:
            if x['id'] in mine:
                if x['id'] == main:
                    st[x['id']] = 0
                elif 'עבודה' in str(named.get(x['id']) or x.get('n') or ''):
                    st[x['id']] = 6  # Gal 2026-12-31: work = black with a white stripe down its right side
                else:
                    st[x['id']] = (4, 5, 7)[j % 3]
                    j += 1
            else:
                st[x['id']] = 1 + k % 3
                k += 1
        return show, st

    def events(self, frm, to, ids):
        o = {'from': int(frm), 'to': int(to)}
        if ids:
            o['cals'] = ids
        j = self.gcall('range', **o)
        evs = j.get('events') or []
        if (j.get('total') or 0) > len(evs) and to - frm > 86400000:
            mid = frm + (to - frm) // 2
            return self.events(frm, mid, ids) + self.events(mid, to, ids)
        return evs

    def gather(self, c):
        now = datetime.datetime.now()
        today = now.date()
        start = sunday_of(today.replace(day=1))
        end = max(start + datetime.timedelta(days=42), today + datetime.timedelta(days=9))
        show, st = self.calendars(c)
        ids = [x['id'] for x in show]
        frm = datetime.datetime.combine(start, datetime.time()).timestamp() * 1000
        to = datetime.datetime.combine(end, datetime.time()).timestamp() * 1000
        raw = self.events(frm, to, ids)
        seen, evs = set(), []
        for e in raw:
            k = (e.get('id'), e.get('s'), e.get('cal'))
            if k in seen:
                continue
            seen.add(k)
            t = str(e.get('t') or '')
            bd = '🎈' in t
            cal = e.get('cal')
            evs.append({'t': clean(t.replace('🎈', '')) or 'אירוע', 's': e['s'], 'e': e.get('e') or e['s'], 'all': bool(e.get('all')),
                        'st': st.get(cal, 0) if cal else 0, 'bd': bd})
        tasks = []
        try:
            tasks = [t.get('t') for t in self.gcall('tasks').get('tasks') or [] if t.get('t')]
        except Exception as e:
            self.log('eink: tasks:', str(e)[:120])
        for t in self.b.pmem.get('tasks') or []:
            if isinstance(t, dict) and not t.get('done') and not t.get('gid') and t.get('t') and t['t'] not in tasks:
                tasks.append(t['t'])
        wx = None
        try:
            wx = weather(self.b.prof)
        except Exception as e:
            self.log('eink: weather:', str(e)[:120])
        names = c.get('names') or {}
        legend = [(st[x['id']], clean(names.get(x['id']) or x.get('n') or 'יומן')) for x in show if st.get(x['id'])]
        devs = [d for d in c.get('devs') or [] if isinstance(d, dict) and d.get('id') and d.get('rk')]
        if devs and not all(self.bat.get(d['id']) and self.fw.get(d['id']) for d in devs):  # Gal 2026-12-31: battery on the first picture too
            try:
                s_, j = self.b.sb._http('POST', '/functions/v1/eink', {'op': 'status', 'devs': [{'dev': d['id'], 'rk': d['rk']} for d in devs]})
                for x in (j or {}).get('devs') or []:
                    if x.get('ok') and x.get('bat'):
                        self.bat[x['id']] = float(x['bat'])
                    if x.get('ok') and x.get('fw'):
                        self.fw[x['id']] = str(x['fw'])
            except Exception:
                pass
        vs = [v for v in self.bat.values() if v]
        bat = None
        if vs:  # Li-ion 3.3 V empty .. 4.15 V full, rounded to 10% so the picture doesn't change for every millivolt
            bat = max(0, min(100, int(round((min(vs) - 3.3) / 0.85 * 10)) * 10))
        return Model(now, evs, tasks, wx, legend, bat, self.b.prof.get('homeAt') or '15:45', int(c.get('days') or 7))

    def gray_ok(self):
        """Only send a gray PNG when every panel is known to run firmware 1.6 or newer; 1.5.x can't show it."""
        def v(s):
            try:
                return tuple(int(x) for x in str(s).split('.')[:2])
            except Exception:
                return (0, 0)
        return bool(self.fw) and all(v(f) >= (1, 6) for f in self.fw.values())

    # ---- out
    def run(self, c, devs):
        try:
            m = self.gather(c)
            cv = render(m, c.get('mode') or 'agenda', bool(c.get('gray')) and self.gray_ok())
            bmp = cv.png2() if cv.g else cv.bmp()
            h = hashlib.sha1(bmp).hexdigest()[:12]
            targets = list(devs)
            try:
                sm = self.sim()
                if sm:
                    targets.append({'id': sm['id'], 'rk': sm['rk'], 'sim': 1})
            except Exception as e:
                self.log('eink: simulator:', str(e)[:160])
            for d in targets:
                body = {'op': 'img', 'dev': d['id'], 'rk': d['rk'], 'img': base64.b64encode(bmp).decode(), 'h': h,
                        'every': max(5, int(c.get('every') or 15)), 'night': 1 if c.get('night', 1) else 0}
                s, j = self.b.sb._http('POST', '/functions/v1/eink', body)
                if s != 200 or not isinstance(j, dict) or not j.get('ok'):
                    self.log('eink: upload failed', s, str(j)[:160])
                    if d.get('sim') and isinstance(j, dict) and j.get('error') == 'not yours':
                        self.b.m.pop('einksim', None)  # unlinked: make a new one next time
                    continue
                if j.get('bat'):  # the sim target's answer carries the battery of the real panel that mirrors it
                    self.bat[d['id']] = float(j['bat'])
                if j.get('fw'):
                    self.fw[d['id']] = str(j['fw'])
            self.err = None
            self.log('eink: drew', pick_mode(c.get('mode') or 'agenda', m.now, m.eod), len(m.events), 'events', len(m.tasks), 'tasks ->', len(targets), 'panel(s)')
        except Exception as e:
            self.err = str(e)[:200]
            self.log('eink: failed:', self.err)
            self.t_last = time.time() - max(5, int(c.get('every') or 15)) * 60 + 120  # try again in 2 minutes
        finally:
            self.busy = False
