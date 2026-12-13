"""The Mac as pikoro's companion: answers the watch app's FMC Companion `http.get` requests over Bluetooth,
so Pikoro on the watch reaches the buddy server while this runs (in Terminal, which has Bluetooth permission).

Only http.get to the buddy server's "watch" function is answered; everything else gets UNAVAILABLE.
Wire format: crates/companion-rpc in github.com/cmf-tech-community/apps.
Run: uv run --project ~/cmf-watch-sdk python ~/pikoro-mac-companion/companion.py <watch address>
"""
import asyncio
import struct
import sys
import time
import base64
import json
import urllib.parse
import urllib.request

from wp2apps import channel

SCREEN = "http://127.0.0.1:9334"  # screen.mjs: the real Pikoro in a hidden Chrome
ROW_BYTES, LINE_H, ROWS_PER_MSG = 38, 28, 3

HOST = "https://zxxqsrasgarioncpvgde.supabase.co/functions/v1/watch"
HTTP_GET, CAPS = 0x40, 0x01
OK, UNAVAILABLE, TOO_LARGE = 0, 3, 5
RECORD = 121


def log(*a):
    print(time.strftime("%H:%M:%S"), *a, flush=True)


def fetch(url: str) -> tuple[int, bytes]:
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "pikoro-mac"}), timeout=7) as r:
            return r.status, r.read(4096)
    except urllib.error.HTTPError as e:
        return e.code, e.read(4096)


def answer(rid: int, status: int, records: list[bytes]) -> list[bytes]:
    if not records:
        return [b"R1A" + bytes([rid, status, 0, 0])]
    return [b"R1A" + bytes([rid, status, i, len(records)]) + r for i, r in enumerate(records)]


def screen(path: str):
    try:
        with urllib.request.urlopen(SCREEN + path, timeout=15) as r:
            return json.loads(r.read())
    except Exception as e:
        log("screen", path[:30], type(e).__name__, str(e)[:80])
        return None


def line_msgs(idx: int, text: str) -> list[bytes]:
    r = screen("/line?t=" + urllib.parse.quote(text))
    if not r:
        return []
    bits = base64.b64decode(r["bits"])
    out = []
    for row in range(0, LINE_H, ROWS_PER_MSG):
        n = min(ROWS_PER_MSG, LINE_H - row)
        out.append(b"PKL" + bytes([idx, row, n]) + bits[row * ROW_BYTES:(row + n) * ROW_BYTES])
    return out


SHOWN = {"state": None}


def from_watch(data: bytes) -> list[bytes]:
    """PKA<what> from pikoro: hi (send my state), quick (send the ready messages), or an action for the real Pikoro."""
    what = data[3:].decode("ascii", "replace")
    if what == "hi":
        st = screen("/state")
        if not st or not st.get("mode"):
            return [b"PKS"]  # only "I'm here"
        key = (st["mode"], st.get("face") or "-")
        if key == SHOWN["state"]:
            return [b"PKS"]
        SHOWN["state"] = key
        return [f"PKS{key[0]} {key[1]}".encode()[:60]]
    if what == "quick":
        q = (screen("/quick") or [])[:6]
        log("quick", len(q))
        out = [b"PKN" + bytes([len(q)])]
        for i, t in enumerate(q):
            out += line_msgs(1 + i, t)
        return out
    log("act", what)
    r = screen("/act?w=" + urllib.parse.quote(what))
    SHOWN["state"] = None
    return [b"PKN" + bytes([0])] if r is None else []


async def handle(data: bytes) -> list[bytes] | None:
    if data[:3] == b"PKA":
        return await asyncio.to_thread(from_watch, data)
    if len(data) < 5 or data[:3] != b"R1Q":
        return None
    rid, method, args = data[3], data[4], data[5:]
    if method == CAPS:
        return answer(rid, OK, [bytes([HTTP_GET])])
    if method != HTTP_GET:
        return answer(rid, UNAVAILABLE, [])
    url = args.decode("utf-8", "replace")
    if not url.startswith(HOST):
        log("refused", url[:60])
        return answer(rid, UNAVAILABLE, [])
    try:
        code, body = await asyncio.to_thread(fetch, url)
    except Exception as e:
        log("fetch failed", e)
        return answer(rid, UNAVAILABLE, [])
    if len(body) > 2048:
        return answer(rid, TOO_LARGE, [])
    log(code, url[len(HOST):][:50], len(body), "B")
    head = struct.pack("<HH", code, len(body))
    return answer(rid, OK, [head] + [body[i:i + RECORD] for i in range(0, len(body), RECORD)])


async def main(address: str):
    ch = channel.Channel(address=address, channel_key=True)
    log("waiting for pikoro on the watch ...")
    while True:
        m = await ch.recv()
        replies = await handle(m.data)
        if not replies:
            continue
        ch.slot = m.slot
        for r in replies:
            try:
                await ch.send(r)
            except Exception as e:
                log("send failed", type(e).__name__, e)
                break
        ch.slot = channel.ANY


if __name__ == "__main__":
    asyncio.run(main(sys.argv[1]))
