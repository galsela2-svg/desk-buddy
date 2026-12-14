"""The brain's own screen (Gal 2026-12-14): open http://localhost:8790 in Chrome on the server phone and leave it open.
Shows what matters: is Pikoro's brain alive, the phone's memory/battery/storage, the connections, which screens talk to it,
what Pikoro was asked and answered, what he remembers, what he just did, and the log.
Light on purpose: the page asks for one small JSON every 5 s (nothing while the screen is off), no animations,
and this server only listens on the phone itself (127.0.0.1)."""
import collections, json, os, shutil, subprocess, threading, time, urllib.error, urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HERE = os.path.dirname(os.path.abspath(__file__))
PORT = 8790
LOG = collections.deque(maxlen=60)
STARTED = time.time()
_sys = {'at': 0}
_bat = {'at': 0}


def note(line):
    LOG.append(line)


def _meminfo():
    out = {}
    try:
        for line in open('/proc/meminfo'):
            k, v = line.split(':', 1)
            if k in ('MemTotal', 'MemAvailable', 'SwapTotal', 'SwapFree'):
                out[k] = int(v.split()[0]) * 1024
    except Exception:
        pass
    return out


def _rss():
    try:
        for line in open('/proc/self/status'):
            if line.startswith('VmRSS:'):
                return int(line.split()[1]) * 1024
    except Exception:
        pass
    return None


def _battery():
    """Battery every 5 minutes: the system file when Android lets us read it, else Termux:API if it is installed."""
    if time.time() - _bat['at'] < 300:
        return _bat.get('v')
    _bat['at'] = time.time()
    v = None
    try:
        v = {'pct': int(open('/sys/class/power_supply/battery/capacity').read().strip())}
        try:
            v['charging'] = open('/sys/class/power_supply/battery/status').read().strip() in ('Charging', 'Full')
        except Exception:
            pass
    except Exception:
        if shutil.which('termux-battery-status'):
            try:
                j = json.loads(subprocess.run(['termux-battery-status'], capture_output=True, timeout=8).stdout or b'{}')
                v = {'pct': j.get('percentage'), 'charging': j.get('plugged') not in (None, 'UNPLUGGED'), 'temp': j.get('temperature')}
            except Exception:
                v = None
    _bat['v'] = v
    return v


def _assistant_up():
    """Gal's other home server (assistant-server, port 8765): checked once a minute."""
    if time.time() - _sys.get('a_at', 0) < 60:
        return _sys.get('a')
    _sys['a_at'] = time.time()
    try:
        urllib.request.urlopen('http://127.0.0.1:8765/', timeout=2).read(64)
        _sys['a'] = True
    except urllib.error.HTTPError:
        _sys['a'] = True
    except Exception:
        _sys['a'] = False
    return _sys['a']


def system():
    m = _meminfo()
    try:
        du = shutil.disk_usage(HERE)
        disk = {'free': du.free, 'total': du.total}
    except Exception:
        disk = None
    try:
        load = float(open('/proc/loadavg').read().split()[0])
    except Exception:
        load = None
    return {'mem_total': m.get('MemTotal'), 'mem_avail': m.get('MemAvailable'), 'rss': _rss(), 'disk': disk, 'load': load,
            'battery': _battery(), 'assistant': _assistant_up(), 'uptime': int(time.time() - STARTED)}


HIST = {'ram': collections.deque(maxlen=120), 'rss': collections.deque(maxlen=120)}  # one sample a minute = 2 hours


def _sampler():
    while True:
        try:
            m = _meminfo()
            if m.get('MemTotal'):
                HIST['ram'].append(round(100 * (m['MemTotal'] - m.get('MemAvailable', 0)) / m['MemTotal'], 1))
            r = _rss()
            if r:
                HIST['rss'].append(round(r / 1e6, 1))
        except Exception:
            pass
        time.sleep(60)


def start(get_state):
    threading.Thread(target=_sampler, daemon=True).start()
    page = open(os.path.join(HERE, 'dashboard.html'), 'rb').read()

    class H(BaseHTTPRequestHandler):
        def log_message(self, *a):
            pass

        def _send(self, code, body, ctype):
            self.send_response(code)
            self.send_header('Content-Type', ctype)
            self.send_header('Cache-Control', 'no-store')
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self):
            if self.path.startswith('/state'):
                try:
                    s = get_state()
                    s['sys'] = system()
                    s['log'] = list(LOG)[-30:]
                    s['hist'] = {k: list(v) for k, v in HIST.items()}
                    return self._send(200, json.dumps(s, ensure_ascii=False).encode(), 'application/json; charset=utf-8')
                except Exception as e:
                    return self._send(500, json.dumps({'err': str(e)}).encode(), 'application/json')
            return self._send(200, page, 'text/html; charset=utf-8')

    try:
        srv = ThreadingHTTPServer(('127.0.0.1', PORT), H)
    except OSError as e:
        note('dashboard: port %d busy (%s)' % (PORT, e))
        return
    threading.Thread(target=srv.serve_forever, daemon=True).start()
