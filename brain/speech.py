"""Pikoro's voice for the round screen (firmware/src/voice.cpp). Gal 2026-12-20: "build everything, like Muse".

In:  the device records 16 kHz mono and sends it as IMA ADPCM (4 bits a sample), base64. adpcm_decode() + wav()
     turn it into a WAV that Gemini hears directly (no separate speech-to-text step).
Out: tts() makes 16 kHz mono speech for the answer, in the voice chosen in the phone app (settings > voice):
       'g:<Name>'  Gemini TTS (free tier is small, so it falls back)
       'w:<id>'    Google Translate Hebrew voice, the app's default; needs ffmpeg in Termux (pkg install ffmpeg)
     and adpcm_encode() packs it the same way for the trip back. No voice possible = the screen shows captions.
Pure Python stdlib, like the rest of the brain.
"""
import array, base64, io, json, re, shutil, struct, subprocess, sys, urllib.parse, urllib.request, wave

IDX = [-1, -1, -1, -1, 2, 4, 6, 8, -1, -1, -1, -1, 2, 4, 6, 8]
STEP = [7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97,
        107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166,
        1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493,
        10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767]
RATE = 16000
WVOX = {'he': (1.0, True), 'soft': (.9, True), 'cute': (1.12, False), 'tiny': (1.25, False)}  # same as voice.js WVOX
UA = 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Mobile Safari/537.36'


def adpcm_decode(data):
    out = array.array('h', bytes(len(data) * 4))
    pred, idx, o = 0, 0, 0
    for b in data:
        for c in (b & 15, b >> 4):
            step = STEP[idx]
            d = step >> 3
            if c & 4:
                d += step
            if c & 2:
                d += step >> 1
            if c & 1:
                d += step >> 2
            pred = pred - d if c & 8 else pred + d
            pred = -32768 if pred < -32768 else 32767 if pred > 32767 else pred
            idx += IDX[c]
            idx = 0 if idx < 0 else 88 if idx > 88 else idx
            out[o] = pred
            o += 1
    return out


def adpcm_encode(pcm):
    out = bytearray((len(pcm) + 1) // 2)
    pred, idx = 0, 0
    for i, x in enumerate(pcm):
        step = STEP[idx]
        diff = x - pred
        c = 0
        if diff < 0:
            c, diff = 8, -diff
        if diff >= step:
            c |= 4
            diff -= step
        if diff >= step >> 1:
            c |= 2
            diff -= step >> 1
        if diff >= step >> 2:
            c |= 1
        d = step >> 3
        if c & 4:
            d += step
        if c & 2:
            d += step >> 1
        if c & 1:
            d += step >> 2
        pred = pred - d if c & 8 else pred + d
        pred = -32768 if pred < -32768 else 32767 if pred > 32767 else pred
        idx += IDX[c]
        idx = 0 if idx < 0 else 88 if idx > 88 else idx
        if i & 1:
            out[i >> 1] |= c << 4
        else:
            out[i >> 1] = c
    return bytes(out)


def wav(pcm, rate=RATE):
    b = io.BytesIO()
    with wave.open(b, 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(pcm.tobytes() if sys.byteorder == 'little' else _swap(pcm))
    return b.getvalue()


def _swap(pcm):
    a = array.array('h', pcm)
    a.byteswap()
    return a.tobytes()


def from_device(b64):
    """base64 IMA ADPCM from the device -> {'mimeType','data'} for Gemini, and the length in seconds."""
    pcm = adpcm_decode(base64.b64decode(b64))
    # gentle gain so a quiet room or a far voice still reaches Gemini clearly
    peak = max(1, max(abs(min(pcm)), abs(max(pcm)))) if len(pcm) else 1
    if peak < 12000:
        g = min(6.0, 20000 / peak)
        pcm = array.array('h', (max(-32767, min(32767, int(x * g))) for x in pcm))
    return {'mimeType': 'audio/wav', 'data': base64.b64encode(wav(pcm)).decode()}, len(pcm) / RATE


def resample(pcm, src, dst=RATE):
    if src == dst:
        return pcm
    n = int(len(pcm) * dst / src)
    out = array.array('h', bytes(n * 2))
    r = src / dst
    last = len(pcm) - 1
    for i in range(n):
        p = i * r
        j = int(p)
        f = p - j
        a = pcm[j]
        b = pcm[j + 1] if j < last else a
        out[i] = int(a + (b - a) * f)
    return out


def chunks(text, n=180):
    out, cur = [], ''
    for part in re.split(r'(?<=[.!?,;:])\s+', text.strip()):
        while len(part) > n:
            cut = part.rfind(' ', 0, n)
            cut = cut if cut > 40 else n
            out.append((cur + ' ' + part[:cut]).strip()) if cur else out.append(part[:cut])
            cur, part = '', part[cut:].strip()
        if len(cur) + len(part) + 1 > n:
            out.append(cur)
            cur = part
        else:
            cur = (cur + ' ' + part).strip()
    if cur:
        out.append(cur)
    return [c for c in out if c]


def have_ffmpeg():
    return bool(shutil.which('ffmpeg'))


def web_voice(text, vid, log=print):
    """Google Translate's Hebrew voice (free, no key, like the app's default), MP3 -> 16 kHz PCM through ffmpeg."""
    if not have_ffmpeg():
        return None
    mp3 = b''
    for c in chunks(text):
        u = 'https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=iw&q=' + urllib.parse.quote(c)
        with urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': UA}), timeout=12) as r:
            mp3 += r.read()
    rate, keep = WVOX.get(vid, WVOX['he'])
    af = []
    if abs(rate - 1) > .01:
        af = ['-af', 'atempo=%.2f' % rate if keep else 'asetrate=%d,aresample=%d' % (int(24000 * rate), RATE)]
    p = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', 'pipe:0'] + af + ['-f', 's16le', '-ac', '1', '-ar', str(RATE), 'pipe:1'],
                       input=mp3, capture_output=True, timeout=30)
    if p.returncode or not p.stdout:
        log('ffmpeg:', p.stderr.decode('utf-8', 'replace')[:160])
        return None
    a = array.array('h')
    a.frombytes(p.stdout)
    if sys.byteorder != 'little':
        a.byteswap()
    return a


def gemini_voice(text, name, key, timeout=25):
    u = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent'
    body = {'contents': [{'parts': [{'text': 'אמור בעברית, בקול חמים ושובב של יצור קטן: ' + text}]}],
            'generationConfig': {'responseModalities': ['AUDIO'], 'speechConfig': {'voiceConfig': {'prebuiltVoiceConfig': {'voiceName': name or 'Leda'}}}}}
    req = urllib.request.Request(u, data=json.dumps(body).encode(), headers={'Content-Type': 'application/json', 'x-goog-api-key': key})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        j = json.loads(r.read())
    for p in j['candidates'][0]['content']['parts']:
        d = p.get('inlineData') or {}
        if d.get('data'):
            m = re.search(r'rate=(\d+)', d.get('mimeType') or '')
            a = array.array('h')
            a.frombytes(base64.b64decode(d['data']))
            if sys.byteorder != 'little':
                a.byteswap()
            return resample(a, int(m.group(1)) if m else 24000)
    return None


def tts(text, V, log=print):
    """Answer text -> base64 IMA ADPCM for the device, or None (captions only).
    V = the phone's buddyVoice1. On the round screen he speaks unless the app is set to text only ('text'):
    Gal 2026-12-20 wants Muse-style spoken answers there, so the app's default 'creature' style speaks too."""
    text = re.sub(r'\[[a-z]+\]\s*', '', str(text or '')).strip()
    if not text or V.get('style') == 'text':
        return None
    vv = str(V.get('voice') or 'w:he')
    order = []
    if vv.startswith('g:') and V.get('key'):
        order = [('g', vv[2:]), ('w', 'he')]
    else:
        order = [('w', vv[2:] if vv.startswith('w:') else 'he')] + ([('g', 'Leda')] if V.get('key') else [])
    for kind, vid in order:
        try:
            pcm = web_voice(text, vid, log) if kind == 'w' else gemini_voice(text, vid, V.get('key'))
            if pcm and len(pcm) > RATE // 4:
                return base64.b64encode(adpcm_encode(pcm[:RATE * 40])).decode()
        except Exception as e:
            log('voice', kind, str(e)[:120])
    return None
