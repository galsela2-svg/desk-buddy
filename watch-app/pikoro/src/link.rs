//! The link to the real Pikoro: through FMC Companion on the phone (http.get) to the buddy server's "watch"
//! function, which answers in short ASCII lines (see desk-buddy server/watch/index.ts). Pure, so host tests run it.

use companion_rpc::{self as rpc, Call, Got, RECORD_MAX};

pub const HOST: &str = "https://zxxqsrasgarioncpvgde.supabase.co/functions/v1/watch";
pub const BODY_MAX: usize = 2048;
pub const KEY_LEN: usize = 20;
/// Every 15 s while the app is on screen.
pub const POLL_MS: u32 = 15_000;

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Kind {
    Heart,
    Hug,
    Five,
    Msg,
    Poop,
    Food,
    Visit,
    Pat,
}

impl Kind {
    fn parse(s: &str) -> Option<Kind> {
        Some(match s {
            "heart" => Kind::Heart,
            "hug" => Kind::Hug,
            "five" => Kind::Five,
            "msg" => Kind::Msg,
            "poop" => Kind::Poop,
            "food" => Kind::Food,
            "visit" => Kind::Visit,
            "pat" => Kind::Pat,
            _ => return None,
        })
    }
    pub fn send_name(self) -> &'static str {
        match self {
            Kind::Hug => "hug",
            Kind::Five => "five",
            _ => "heart",
        }
    }
}

#[derive(Clone, Copy, PartialEq, Debug)]
pub struct Arrival {
    pub kind: Kind,
    /// sender's eye colour
    pub rgb: (u8, u8, u8),
}

/// What the other screens say the buddy is doing.
#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Mode {
    Unknown,
    Awake,
    Sleep,
    Focus,
    Away,
}

/// Persistent part (saved on the watch, 4 KiB max).
#[derive(Clone, Copy, PartialEq, Debug)]
pub struct Saved {
    pub key: [u8; KEY_LEN],
    pub code: [u8; 6],
    pub since: u64,
    pub eye: (u8, u8, u8),
    pub style: u8,
}

pub const SAVED_LEN: usize = 4 + KEY_LEN + 6 + 8 + 3 + 1;
const MAGIC: &[u8; 4] = b"PK01";

impl Saved {
    pub const fn new() -> Saved {
        Saved { key: [0; KEY_LEN], code: [0; 6], since: 0, eye: (159, 243, 225), style: 0 }
    }
    pub fn paired(&self) -> bool {
        self.key[0] != 0
    }
    pub fn encode(&self, out: &mut [u8; SAVED_LEN]) {
        out[..4].copy_from_slice(MAGIC);
        out[4..24].copy_from_slice(&self.key);
        out[24..30].copy_from_slice(&self.code);
        out[30..38].copy_from_slice(&self.since.to_le_bytes());
        out[38] = self.eye.0;
        out[39] = self.eye.1;
        out[40] = self.eye.2;
        out[41] = self.style;
    }
    pub fn decode(b: &[u8]) -> Option<Saved> {
        if b.len() < SAVED_LEN || &b[..4] != MAGIC {
            return None;
        }
        let mut s = Saved::new();
        s.key.copy_from_slice(&b[4..24]);
        s.code.copy_from_slice(&b[24..30]);
        s.since = u64::from_le_bytes(b[30..38].try_into().ok()?);
        s.eye = (b[38], b[39], b[40]);
        s.style = b[41];
        if !s.key.iter().all(|c| *c == 0 || c.is_ascii_alphanumeric()) || !s.code.iter().all(|c| c.is_ascii_alphanumeric()) {
            return None;
        }
        Some(s)
    }
}

/// What one answer changed.
#[derive(Default, Clone, Copy, Debug)]
pub struct News {
    pub look: bool,
    pub mode: Option<Mode>,
    pub face_changed: bool,
    pub arrivals: usize,
    pub paired_now: bool,
    pub unpaired: bool,
}

pub struct Link {
    pub saved: Saved,
    pub dirty: bool,
    call: Call,
    ids: u8,
    body: [u8; BODY_MAX],
    body_len: usize,
    http_code: u16,
    /// a reaction to send with the next request
    pub outbox: Option<Kind>,
    sending: Option<Kind>,
    pub mode: Mode,
    pub face: [u8; 12],
    pub arrivals: [Option<Arrival>; 6],
    /// FMC Companion asked the owner to allow the web request
    pub ask: bool,
    /// the phone did not answer the last request
    pub silent: bool,
    pub ok_once: bool,
}

fn hexb(b: &[u8]) -> Option<u8> {
    let d = |c: u8| (c as char).to_digit(16).map(|v| v as u8);
    Some(d(b[0])? << 4 | d(b[1])?)
}
fn rgb(s: &str) -> Option<(u8, u8, u8)> {
    let b = s.as_bytes();
    if b.len() != 6 {
        return None;
    }
    Some((hexb(&b[0..2])?, hexb(&b[2..4])?, hexb(&b[4..6])?))
}
fn b36(s: &str) -> Option<u64> {
    let mut v: u64 = 0;
    if s.is_empty() || s.len() > 12 {
        return None;
    }
    for c in s.bytes() {
        let d = (c as char).to_digit(36)? as u64;
        v = v.checked_mul(36)?.checked_add(d)?;
    }
    Some(v)
}
fn put_b36(mut v: u64, out: &mut [u8]) -> usize {
    let mut tmp = [0u8; 14];
    let mut n = 0;
    loop {
        tmp[n] = b"0123456789abcdefghijklmnopqrstuvwxyz"[(v % 36) as usize];
        n += 1;
        v /= 36;
        if v == 0 {
            break;
        }
    }
    for i in 0..n {
        out[i] = tmp[n - 1 - i];
    }
    n
}

/// Eye styles the watch can draw, by the app's style id: 0 soft, 1 round, 2 pill, 3 dots, 4 square.
pub fn style_id(s: &str) -> u8 {
    match s {
        "round" | "button" | "anime" | "iris" | "human" | "owl" | "frog" | "cyclops" => 1,
        "pill" | "tall" | "bunny" => 2,
        "dots" | "fly" | "spider" => 3,
        "square" | "pixel" | "led" | "crt" | "scanner" | "visor" => 4,
        _ => 0,
    }
}

impl Link {
    pub const fn new() -> Link {
        Link {
            saved: Saved::new(),
            dirty: false,
            call: Call::new(30_000),
            ids: 0,
            body: [0; BODY_MAX],
            body_len: 0,
            http_code: 0,
            outbox: None,
            sending: None,
            mode: Mode::Unknown,
            face: [0; 12],
            arrivals: [None; 6],
            ask: false,
            silent: false,
            ok_once: false,
        }
    }

    /// A fresh 6-char pairing code from `seed` (no 0/O/1/I).
    pub fn ensure_code(&mut self, seed: u32) {
        let mut seed = (seed ^ 0xA5A5_1F2B) | 1;
        if self.saved.code[0] != 0 {
            return;
        }
        const A: &[u8] = b"ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        for i in 0..6 {
            seed ^= seed << 13;
            seed ^= seed >> 17;
            seed ^= seed << 5;
            self.saved.code[i] = A[(seed % A.len() as u32) as usize];
        }
        self.dirty = true;
    }

    pub fn code(&self) -> &str {
        core::str::from_utf8(&self.saved.code).unwrap_or("------")
    }

    pub fn start(&mut self, now: u32) {
        self.call.now(now);
    }

    pub fn send(&mut self, k: Kind, now: u32) {
        self.outbox = Some(k);
        self.call.now(now);
    }

    pub fn wait(&self, now: u32) -> u32 {
        self.call.wait(now)
    }

    /// The request to send now, if one is due.
    pub fn poll(&mut self, now: u32) -> Option<rpc::Msg> {
        let id = self.call.due(now, &mut self.ids)?;
        self.silent = self.call.silent();
        let mut url = [0u8; 123];
        let mut n = 0;
        let mut add = |s: &[u8], n: &mut usize| {
            let m = s.len().min(url.len() - *n);
            url[*n..*n + m].copy_from_slice(&s[..m]);
            *n += m;
        };
        add(HOST.as_bytes(), &mut n);
        if self.saved.paired() {
            add(b"?k=", &mut n);
            let klen = self.saved.key.iter().position(|c| *c == 0).unwrap_or(KEY_LEN);
            add(&self.saved.key[..klen], &mut n);
            add(b"&s=", &mut n);
            let mut t = [0u8; 14];
            let l = put_b36(self.saved.since, &mut t);
            add(&t[..l], &mut n);
            self.sending = self.outbox.take();
            if let Some(k) = self.sending {
                add(b"&a=", &mut n);
                add(k.send_name().as_bytes(), &mut n);
            }
        } else {
            add(b"?p=", &mut n);
            let c = self.saved.code;
            add(&c, &mut n);
        }
        self.body_len = 0;
        rpc::http_get(id, core::str::from_utf8(&url[..n]).ok()?)
    }

    /// One message from the phone. `Some(news)` once a whole answer came.
    pub fn take(&mut self, m: &[u8], now: u32) -> Option<News> {
        match self.call.take(m) {
            Got::Nothing => None,
            Got::Status(st) => {
                self.ask = st == rpc::ASK;
                if let Some(k) = self.sending.take() {
                    self.outbox.get_or_insert(k);
                }
                self.call.after(now, if self.ask { 4_000 } else { POLL_MS });
                Some(News::default())
            }
            Got::Record { index, record, last, .. } => {
                if index == 0 {
                    if record.len() >= 2 {
                        self.http_code = u16::from_le_bytes([record[0], record[1]]);
                    }
                } else {
                    let off = (index as usize - 1) * RECORD_MAX;
                    if off < BODY_MAX {
                        let n = record.len().min(BODY_MAX - off);
                        self.body[off..off + n].copy_from_slice(&record[..n]);
                        self.body_len = self.body_len.max(off + n);
                    }
                }
                if !last {
                    return None;
                }
                self.ask = false;
                self.silent = false;
                self.call.after(now, POLL_MS);
                let news = if self.http_code == 200 { self.parse() } else { News::default() };
                if self.http_code != 200
                    && let Some(k) = self.sending.take()
                {
                    self.outbox.get_or_insert(k);
                }
                self.sending = None;
                if news.paired_now {
                    self.call.now(now);
                }
                Some(news)
            }
        }
    }

    fn parse(&mut self) -> News {
        let mut news = News::default();
        let mut body = [0u8; BODY_MAX];
        let n = self.body_len;
        body[..n].copy_from_slice(&self.body[..n]);
        let Ok(text) = core::str::from_utf8(&body[..n]) else { return news };
        self.arrivals = [None; 6];
        let mut ai = 0;
        let mut newest = self.saved.since;
        let mut seen_s = false;
        for line in text.split('\n') {
            let mut w = line.split(' ');
            match w.next() {
                Some("P1") => {
                    if let Some(k) = w.next() {
                        let k = k.as_bytes();
                        if !k.is_empty() && k.len() <= KEY_LEN && k.iter().all(|c| c.is_ascii_alphanumeric()) {
                            self.saved.key = [0; KEY_LEN];
                            self.saved.key[..k.len()].copy_from_slice(k);
                            self.saved.since = 0;
                            self.dirty = true;
                            news.paired_now = true;
                        }
                    }
                }
                Some("X") => {
                    // the key was removed on the server: pair again
                    self.saved.key = [0; KEY_LEN];
                    self.saved.code = [0; 6];
                    self.dirty = true;
                    news.unpaired = true;
                }
                Some("OK") => {
                    self.ok_once = true;
                    if self.saved.since == 0
                        && let Some(t) = w.next().and_then(b36)
                    {
                        // first contact: only what comes from now on
                        newest = t;
                    }
                }
                Some("L") => {
                    if let Some(c) = w.next().and_then(rgb) {
                        let _ring = w.next();
                        let st = w.next().map_or(0, style_id);
                        if c != self.saved.eye || st != self.saved.style {
                            self.saved.eye = c;
                            self.saved.style = st;
                            self.dirty = true;
                            news.look = true;
                        }
                    }
                }
                Some("S") => {
                    seen_s = true;
                    let mode = match w.next().unwrap_or("") {
                        "sleep" => Mode::Sleep,
                        "focus" => Mode::Focus,
                        "away" | "visit" | "gone" | "out" => Mode::Away,
                        _ => Mode::Awake,
                    };
                    let f = w.next().unwrap_or("").as_bytes();
                    let mut face = [0u8; 12];
                    if f != b"-" {
                        let l = f.len().min(12);
                        face[..l].copy_from_slice(&f[..l]);
                    }
                    if face != self.face {
                        self.face = face;
                        news.face_changed = face[0] != 0;
                    }
                    if mode != self.mode {
                        self.mode = mode;
                        news.mode = Some(mode);
                    }
                }
                Some("E") => {
                    let (Some(at), Some(kind), Some(c)) = (w.next().and_then(b36), w.next().and_then(Kind::parse), w.next().and_then(rgb)) else {
                        continue;
                    };
                    if at > self.saved.since && self.saved.since != 0 && ai < 6 {
                        self.arrivals[ai] = Some(Arrival { kind, rgb: c });
                        ai += 1;
                    }
                    newest = newest.max(at);
                }
                _ => {}
            }
        }
        if self.saved.paired() && !seen_s && self.mode != Mode::Unknown {
            self.mode = Mode::Unknown;
            news.mode = Some(Mode::Unknown);
        }
        if newest != self.saved.since {
            self.saved.since = newest;
            self.dirty = true;
        }
        news.arrivals = ai;
        news
    }

    /// The face the buddy makes on its other screens, as text ("" for none).
    pub fn face(&self) -> &str {
        let l = self.face.iter().position(|c| *c == 0).unwrap_or(12);
        core::str::from_utf8(&self.face[..l]).unwrap_or("")
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn answer(l: &mut Link, body: &str, now: u32) -> News {
        let msg = l.poll(now).expect("due");
        let id = msg.as_bytes()[3];
        let mut head = [b'R', b'1', b'A', id, 0, 0, 0, 200, 0, 0, 0];
        let chunks = body.len().div_ceil(RECORD_MAX);
        let total = 1 + chunks as u8;
        head[6] = total;
        head[9] = body.len() as u8;
        head[10] = (body.len() >> 8) as u8;
        assert!(l.take(&head, now).is_none() || total == 1);
        let mut out = None;
        for (i, c) in body.as_bytes().chunks(RECORD_MAX).enumerate() {
            let mut m = [0u8; 128];
            m[..7].copy_from_slice(&[b'R', b'1', b'A', id, 0, (i + 1) as u8, total]);
            m[7..7 + c.len()].copy_from_slice(c);
            out = l.take(&m[..7 + c.len()], now);
        }
        out.expect("answered")
    }

    #[test]
    fn pairs_then_reads_state_and_arrivals() {
        let mut l = Link::new();
        l.ensure_code(1234);
        assert_eq!(l.code().len(), 6);
        l.start(0);
        let n = answer(&mut l, "P1 abcdefghjkmnpqrstu", 0);
        assert!(n.paired_now && l.saved.paired());
        let n = answer(&mut l, "OK 10\nL ff8800 ffd34d round\nS sleep -", 10);
        assert!(n.look);
        assert_eq!(l.saved.eye, (255, 136, 0));
        assert_eq!(l.saved.style, 1);
        assert_eq!(l.mode, Mode::Sleep);
        assert_eq!(l.saved.since, 36);
        l.call.now(20);
        let n = answer(&mut l, "OK 20\nL ff8800 ffd34d round\nS idle happy\nE 11 heart 7fe3ff\nE 12 hug 7fe3ff", 20);
        assert_eq!(n.arrivals, 2);
        assert_eq!(l.arrivals[0].unwrap().kind, Kind::Heart);
        assert_eq!(l.mode, Mode::Awake);
        assert_eq!(l.face(), "happy");
        let mut b = [0u8; SAVED_LEN];
        l.saved.encode(&mut b);
        assert_eq!(Saved::decode(&b), Some(l.saved));
    }
}
