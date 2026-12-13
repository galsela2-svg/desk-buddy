"""Pikoro Mac bridge: the Mac stands in for FMC Companion between the watch app "pikoro" and the buddy server.

The watch app asks the phone service `http.get` (FMC Companion miniapp RPC, "R1Q" id 0x40 url) over the stub's
BLE channel. This daemon answers it the same way the companion would ("R1A" id status index total record: first
record = HTTP code:u16 + length:u16, then the body in 121-byte chunks). Only the buddy server's "watch" function
is fetched; nothing else.

Run from a cmf-watch-sdk checkout (it uses its wp2apps.channel):
    cd ~/cmf-watch-sdk && uv run --locked python ~/pikoro_bridge.py <watch address>
Order (docs/app-guide.md "Operating rules"): iPhone Bluetooth off, start this, close the watch's "Paired" popup
once, then open pikoro on the watch.
"""
import asyncio
import ssl
import sys
import urllib.request

from wp2apps import channel

ALLOWED = "https://zxxqsrasgarioncpvgde.supabase.co/functions/v1/watch"
RECORD = 121
OK, BAD, UNAVAILABLE, TOO_LARGE = 0, 1, 3, 5


def reply(rid: int, status: int, records: list[bytes]) -> list[bytes]:
    if not records:
        return [b"R1A" + bytes([rid, status, 0, 0])]
    n = len(records)
    return [b"R1A" + bytes([rid, status, i, n]) + r for i, r in enumerate(records)]


def fetch(url: str) -> tuple[int, bytes] | None:
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "Pikoro-Mac-Bridge"})
        with urllib.request.urlopen(req, timeout=6, context=ssl.create_default_context()) as r:
            return r.status, r.read(4096)
    except urllib.error.HTTPError as e:
        return e.code, e.read(4096)
    except Exception as e:  # no network, timeout
        print("fetch failed:", e, flush=True)
        return None


def answer(data: bytes) -> list[bytes] | None:
    """The reply messages for one request from the watch, or None if it isn't one."""
    if len(data) < 5 or data[:3] != b"R1Q":
        return None
    rid, method, args = data[3], data[4], data[5:]
    if method != 0x40:
        return reply(rid, UNAVAILABLE, [])
    try:
        url = args.decode("utf-8")
    except UnicodeDecodeError:
        return reply(rid, BAD, [])
    if not (url == ALLOWED or url.startswith(ALLOWED + "?")):
        return reply(rid, BAD, [])
    got = fetch(url)
    if got is None:
        return reply(rid, UNAVAILABLE, [])
    code, body = got
    if len(body) > 2048:
        return reply(rid, TOO_LARGE, [])
    recs = [code.to_bytes(2, "little") + len(body).to_bytes(2, "little")]
    recs += [body[i:i + RECORD] for i in range(0, len(body), RECORD)]
    return reply(rid, OK, recs)


async def main(address: str):
    ch = channel.Channel(address=address, poll=0.5)
    print("Pikoro bridge: connecting to the watch...", flush=True)
    await ch.connect()
    print("Connected. Close the 'Paired' popup on the watch if it shows, then open pikoro.", flush=True)
    while True:
        try:
            m = await ch.recv()
        except Exception as e:
            print("link:", e, flush=True)
            await ch.drop()
            await asyncio.sleep(2)
            continue
        out = answer(m.data)
        if not out:
            continue
        ch.slot = m.slot
        try:
            for part in out:
                await ch.send(part)
            print("answered", m.data[5:].decode("utf-8", "replace").split("?")[1][:3] if b"?" in m.data else "", flush=True)
        except channel.NoApp:
            pass
        except Exception as e:
            print("send:", e, flush=True)
        finally:
            ch.slot = channel.ANY


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("usage: pikoro_bridge.py <watch address from `wp2apps scan --show-address`>")
    asyncio.run(main(sys.argv[1]))
