#!/usr/bin/env python3
"""Fixed screens for the e-ink panel, served from the site (pwa/eink/ -> docs/eink/) and used by the Supabase
function `eink` before the brain has drawn anything:
  pair.bmp     first start: how to link it in the app, with an empty box where the function writes the code
  wait.bmp     linked, waiting for the first calendar picture
  digits.json  big digits the function draws into the box (same 1-bit glyph format as brain/eink_font.json)
Usage: python3 tools/make_eink_screens.py   (needs Pillow, only for the digits)"""
import json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'brain'))
import eink  # noqa: E402
from PIL import ImageFont  # noqa: E402

OUT = os.path.join(HERE, '..', 'pwa', 'eink')
os.makedirs(OUT, exist_ok=True)
BOX = (190, 292, 420, 120)  # x, y, w, h of the code box


def face(cv):
    """Pikoro's two eyes, small, top centre."""
    cv.disc(372, 58, 22)
    cv.disc(428, 58, 22)
    cv.disc(378, 52, 6, 0)
    cv.disc(434, 52, 6, 0)


cv = eink.Canvas()
face(cv)
cv.text(400, 96, 'שלום! אני לוח השנה של פיקורו', 'b30', align='c')
y = 150
for line in ('פותחים בטלפון את האפליקציה של פיקורו', 'נכנסים להגדרות, ואז ללוח שנה E-Ink', 'מקלידים שם את הקוד הזה:'):
    cv.text(400, y, line, 'b20', align='c')
    y += 40
x, y0, w, h = BOX
cv.frame(x, y0, w, h, 4)
cv.text(400, eink.H - 40, 'אחרי החיבור, לוח השנה שלך יופיע כאן לבד.', 'r17', align='c')
open(os.path.join(OUT, 'pair.bmp'), 'wb').write(cv.bmp())
open('/tmp/eink/pair.png', 'wb').write(cv.png())

cv = eink.Canvas()
face(cv)
cv.text(400, 110, 'מחובר!', 'b44', align='c')
cv.text(400, 180, 'עוד רגע יופיע כאן לוח השנה.', 'b24', align='c')
cv.text(400, 230, 'אם זה לוקח יותר מכמה דקות, בודקים שהמוח של פיקורו', 'r20', align='c')
cv.text(400, 260, '(הטלפון הישן בבית) פועל ושמחובר בו יומן גוגל.', 'r20', align='c')
open(os.path.join(OUT, 'wait.bmp'), 'wb').write(cv.bmp())
open('/tmp/eink/wait.png', 'wb').write(cv.png())

f = ImageFont.truetype('/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf', 96)
g = {}
for ch in '0123456789':
    im, (ox, oy) = f.getmask2(ch, mode='1')
    wd, ht = im.size
    rows = [format(sum(1 << xx for xx in range(wd) if im.getpixel((xx, yy))), 'x') for yy in range(ht)]
    g[ch] = [round(f.getlength(ch)), ox, oy, wd, rows]
json.dump({'box': BOX, 'asc': f.getmetrics()[0], 'g': g}, open(os.path.join(OUT, 'digits.json'), 'w'), separators=(',', ':'))
print('ok')
