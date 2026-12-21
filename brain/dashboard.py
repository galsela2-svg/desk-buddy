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
    t0 = time.time()
    try:
        urllib.request.urlopen('http://127.0.0.1:8765/', timeout=2).read(64)
        _sys['a'] = True
    except urllib.error.HTTPError:
        _sys['a'] = True
    except Exception:
        _sys['a'] = False
    _sys['a_ms'] = round((time.time() - t0) * 1000) if _sys['a'] else None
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
    try:
        up = int(float(open('/proc/uptime').read().split()[0]))
    except Exception:
        up = None
    ms = sorted(NET['ms'])
    return {'phone_up': up, 'net_ms': ms[len(ms) // 2] if ms else None, 'net_fail': sum(1 for t in NET['fail'] if time.time() - t < 3600),
            'cpu': _cpu['pct'], 'a_ms': _sys.get('a_ms'), 'aproc': _assistant_proc(),
            'mem_total': m.get('MemTotal'), 'mem_avail': m.get('MemAvailable'), 'rss': _rss(), 'disk': disk, 'load': load,
            'battery': _battery(), 'assistant': _assistant_up(), 'uptime': int(time.time() - STARTED)}


HIST = {k: collections.deque(maxlen=120) for k in ('ram', 'rss', 'cpu', 'net', 'arss')}  # one sample a minute = 2 hours
NET = {'ms': collections.deque(maxlen=60), 'fail': collections.deque(maxlen=200)}


def net(ms, ok):
    """Every call to Supabase reports how long it took (pikoro_brain.Supa)."""
    NET['ms'].append(ms)
    if not ok:
        NET['fail'].append(time.time())


def _cpu_ticks():
    try:
        f = open('/proc/self/stat').read().rsplit(')', 1)[1].split()
        return int(f[11]) + int(f[12])
    except Exception:
        return None


_cpu = {'t': time.time(), 'k': _cpu_ticks(), 'pct': None}


def _cpu_pct():
    k, t = _cpu_ticks(), time.time()
    if k is not None and _cpu['k'] is not None and t > _cpu['t']:
        _cpu['pct'] = round(100.0 * (k - _cpu['k']) / os.sysconf('SC_CLK_TCK') / (t - _cpu['t']), 1)
    _cpu['t'], _cpu['k'] = t, k
    return _cpu['pct']


def _assistant_proc():
    """Gal's assistant-server (python server.py in ~/assistant-server): its memory, how long it runs, its last log line."""
    if time.time() - _sys.get('p_at', 0) < 60:
        return _sys.get('p')
    _sys['p_at'] = time.time()
    out = {}
    try:
        for pid in os.listdir('/proc'):
            if not pid.isdigit():
                continue
            try:
                cmd = open('/proc/%s/cmdline' % pid, 'rb').read().replace(b'\0', b' ').decode('utf-8', 'replace')
            except Exception:
                continue
            if 'server.py' in cmd and 'pikoro' not in cmd:
                try:
                    cwd = os.readlink('/proc/%s/cwd' % pid)
                except Exception:
                    cwd = ''
                if 'assistant' not in cwd + cmd:
                    continue
                for line in open('/proc/%s/status' % pid):
                    if line.startswith('VmRSS:'):
                        out['rss'] = int(line.split()[1]) * 1024
                out['since'] = int(os.stat('/proc/%s' % pid).st_ctime)
                out['pid'] = int(pid)
                break
    except Exception:
        pass
    try:
        lp = os.path.expanduser('~/assistant-server/data/server.log')
        with open(lp, 'rb') as f:
            f.seek(max(0, os.path.getsize(lp) - 600))
            lines = [l for l in f.read().decode('utf-8', 'replace').splitlines() if l.strip()]
        out['last'] = lines[-1][-160:] if lines else ''
    except Exception:
        pass
    _sys['p'] = out
    return out


def _sampler():
    while True:
        try:
            m = _meminfo()
            if m.get('MemTotal'):
                HIST['ram'].append(round(100 * (m['MemTotal'] - m.get('MemAvailable', 0)) / m['MemTotal'], 1))
            r = _rss()
            if r:
                HIST['rss'].append(round(r / 1e6, 1))
            c = _cpu_pct()
            if c is not None:
                HIST['cpu'].append(c)
            if NET['ms']:
                HIST['net'].append(round(sorted(NET['ms'])[len(NET['ms']) // 2]))
            a = _assistant_proc() or {}
            if a.get('rss'):
                HIST['arss'].append(round(a['rss'] / 1e6, 1))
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
            # the Pikoro app (https://galsela2-svg.github.io) shows this page inside it and checks /state (Chrome local-network rules)
            self.send_header('Access-Control-Allow-Origin', '*')
            self.send_header('Access-Control-Allow-Private-Network', 'true')
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def do_OPTIONS(self):
            self.send_response(204)
            self.send_header('Access-Control-Allow-Origin', '*')
            self.send_header('Access-Control-Allow-Methods', 'GET, OPTIONS')
            self.send_header('Access-Control-Allow-Headers', '*')
            self.send_header('Access-Control-Allow-Private-Network', 'true')
            self.send_header('Content-Length', '0')
            self.end_headers()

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
