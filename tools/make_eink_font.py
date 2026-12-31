#!/usr/bin/env python3
"""Makes brain/eink_font.json: crisp 1-bit glyphs for the e-ink calendar (brain/eink.py).

The brain runs in Termux with the Python standard library only, so it can't rasterise fonts itself.
Here (on a machine with Pillow) we render Liberation Sans (SIL OFL, Arial metrics, well hinted, has Hebrew)
in monochrome hinting mode, which is exactly what a black-and-white e-ink panel wants: no gray edges.

Usage:  python3 tools/make_eink_font.py  [out.json]
"""
import json, sys
from PIL import ImageFont

# Gal 2026-12-31 (real panel): Liberation looked thin and pixelated. Rubik (SIL OFL, tools/fonts) at weight 500 / 700,
# rendered smooth and cut at a dark-leaning threshold, gives fuller, rounder letters on the 1-bit panel.
import os
RUBIK = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fonts', 'Rubik-wght.ttf')
FONTS = {'r': (RUBIK, 500), 'b': (RUBIK, 700)}
INK = 105  # mask value (0..255) from which a pixel is black
SIZES = {'r': [13, 15, 17, 20], 'b': [13, 15, 17, 20, 24, 30, 44, 64]}
CHARS = ''.join(chr(c) for c in range(0x20, 0x7f)) + ''.join(chr(c) for c in range(0x5d0, 0x5eb)) + '…–—•°׳״₪·’‘“”'


def glyphs(font, size):
    path, wght = font
    f = ImageFont.truetype(path, size)
    f.set_variation_by_axes([wght])
    asc, desc = f.getmetrics()
    out = {}
    for ch in CHARS:
        try:
            im, (ox, oy) = f.getmask2(ch, mode='L')
        except Exception:
            continue
        w, h = im.size
        rows = []
        for y in range(h):
            v = 0
            for x in range(w):
                if im.getpixel((x, y)) >= INK:
                    v |= 1 << x
            rows.append(format(v, 'x'))
        # trim empty rows top/bottom
        while rows and rows[0] == '0':
            rows.pop(0)
            oy += 1
        while rows and rows[-1] == '0':
            rows.pop()
        out[ch] = [round(f.getlength(ch)), ox, oy, w, rows]
    return {'asc': asc, 'desc': desc, 'g': out}


def main():
    res = {}
    for wt, sizes in SIZES.items():
        for s in sizes:
            res['%s%d' % (wt, s)] = glyphs(FONTS[wt], s)
    out = sys.argv[1] if len(sys.argv) > 1 else 'brain/eink_font.json'
    json.dump(res, open(out, 'w'), separators=(',', ':'), ensure_ascii=False)
    print(out, len(json.dumps(res)) // 1024, 'KB')


if __name__ == '__main__':
    main()
