//! Pikoro's eyes: a small living creature on the round 466×466 screen.
//! Pure logic and drawing (no Api), so `cargo test` runs it on the computer.
//! Expression numbers come from the buddy screen (desk-buddy sim.html `P`), so the watch and the desk buddy
//! make the same faces. Integers only: the watch has no FPU.

use cmf_wp2_ui::color::Rgb;
use cmf_wp2_ui::draw::{disc, rrect};
use cmf_wp2_ui::motion::{ease_out, isqrt, lerp};
use cmf_wp2_ui::{C, ONE, Surface};

pub const BLACK: Rgb = Rgb(0, 0, 0);
/// The buddy's default eye colour, #9ff3e1.
pub const EYE: Rgb = Rgb(159, 243, 225);

/// w, h, r in px; top, tilt, bot in ‰ (as the sim's 0..1 values × 1000).
#[derive(Clone, Copy, PartialEq, Debug)]
pub struct Shape {
    pub w: i32,
    pub h: i32,
    pub r: i32,
    pub top: i32,
    pub tilt: i32,
    pub bot: i32,
}

const fn sh(w: i32, h: i32, r: i32, top: i32, tilt: i32, bot: i32) -> Shape {
    Shape { w, h, r, top, tilt, bot }
}

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Mood {
    Neutral,
    Happy,
    Sad,
    Mischief,
    Surprised,
    Sleepy,
    Focus,
    Squeeze,
    Excited,
    Worried,
    /// special looks, not lid shapes
    Love,
    Asleep,
    Bliss,
}

impl Mood {
    pub fn shape(self) -> Shape {
        match self {
            Mood::Neutral => sh(100, 132, 38, 0, 0, 60),
            Mood::Happy => sh(104, 112, 40, 0, 0, 420),
            Mood::Sad => sh(94, 104, 34, 260, -500, 0),
            Mood::Mischief => sh(100, 100, 30, 300, 450, 180),
            Mood::Surprised => sh(118, 142, 58, 0, 0, 0),
            Mood::Sleepy => sh(100, 112, 36, 560, -100, 0),
            Mood::Focus => sh(106, 84, 26, 200, 120, 0),
            Mood::Squeeze => sh(106, 100, 30, 420, 350, 300),
            Mood::Excited => sh(108, 126, 44, 0, 0, 300),
            Mood::Worried => sh(92, 110, 36, 120, -300, 80),
            Mood::Love | Mood::Bliss => sh(104, 112, 40, 0, 0, 420),
            Mood::Asleep => sh(100, 112, 36, 1000, 0, 0),
        }
    }
}

/// xorshift32: the watch has no random source, seeded from the clock.
pub struct Rng(u32);

impl Rng {
    pub fn new(seed: u32) -> Rng {
        Rng(seed | 1)
    }
    pub fn next(&mut self) -> u32 {
        let mut x = self.0;
        x ^= x << 13;
        x ^= x >> 17;
        x ^= x << 5;
        self.0 = x;
        x
    }
    /// lo..=hi
    pub fn range(&mut self, lo: i32, hi: i32) -> i32 {
        lo + (self.next() % ((hi - lo + 1) as u32)) as i32
    }
}

fn after(now: u32, t: u32) -> bool {
    (now.wrapping_sub(t) as i32) >= 0
}

/// What the eyes look like at one moment: everything `draw` needs.
#[derive(Clone, Copy, PartialEq, Debug)]
pub struct Look {
    pub shape: Shape,
    pub mood: Mood,
    /// gaze in ‰, -1000..1000
    pub gx: i32,
    pub gy: i32,
    /// 0 open .. ONE closed
    pub blink: i32,
    /// right eye closed (a wink)
    pub wink: bool,
    /// heart / bliss pulse 0..ONE
    pub pulse: i32,
    /// sleeping "z" count 0..=3
    pub zs: u8,
    pub style: u8,
    /// visitor and how far its visit is, 0..ONE
    pub visit: Option<(Visit, i32)>,
}

pub struct Face {
    rng: Rng,
    from: Shape,
    to: Shape,
    t0: u32,
    mood: Mood,
    /// the mood we go back to when a reaction ends
    base: Mood,
    mood_until: Option<u32>,
    gx: (i32, i32, u32),
    gy: (i32, i32, u32),
    gaze_until: Option<u32>,
    blink_t0: Option<u32>,
    double_blink: bool,
    next_blink: u32,
    next_sacc: u32,
    next_habit: u32,
    wink_until: Option<u32>,
    look_seq: u8,
    taps: [u32; 3],
    crowns: u32,
    crown_t: u32,
    pub night: bool,
    last_shown: Option<Look>,
    born: u32,
    /// eye shape family from the owner's settings: 0 soft, 1 round, 2 pill, 3 dots, 4 square
    pub style: u8,
    /// a friend's buddy visiting with something
    visit: Option<(Visit, u32)>,
    /// mirrored from the buddy's other screens: None = no link, use the clock
    mirror: Option<Mood>,
    /// awake for a while after opening, even when the buddy sleeps
    awake_until: u32,
}

#[derive(Clone, Copy, PartialEq, Debug)]
pub struct Visit {
    pub what: u8,
    pub col: Rgb,
}

/// what a visitor brings (Visit.what)
pub const V_HEART: u8 = 0;
pub const V_HUG: u8 = 1;
pub const V_FIVE: u8 = 2;
pub const V_MSG: u8 = 3;
pub const V_POOP: u8 = 4;
pub const V_FOOD: u8 = 5;
pub const V_HELLO: u8 = 6;
pub const VISIT_MS: u32 = 4200;

const MOOD_MS: u32 = 220;
const GAZE_MS: u32 = 140;
const BLINK_MS: u32 = 170;

impl Face {
    pub fn new(now: u32, seed: u32, night: bool) -> Face {
        let mut rng = Rng::new(seed);
        let base = if night { Mood::Sleepy } else { Mood::Neutral };
        // wake-up: start closed and open into the base look
        let closed = Mood::Asleep.shape();
        let mut f = Face {
            from: closed,
            to: base.shape(),
            t0: now,
            mood: base,
            base,
            mood_until: None,
            gx: (0, 0, now),
            gy: (0, 0, now),
            gaze_until: None,
            blink_t0: None,
            double_blink: false,
            next_blink: now + 1500,
            next_sacc: now + rng.range(900, 2500) as u32,
            next_habit: now + rng.range(9000, 16000) as u32,
            wink_until: None,
            look_seq: 0,
            taps: [0; 3],
            crowns: 0,
            crown_t: 0,
            night,
            last_shown: None,
            born: now,
            style: 0,
            visit: None,
            mirror: None,
            awake_until: now.wrapping_add(30_000),
            rng,
        };
        if night {
            f.from = closed;
        }
        f
    }

    fn rest(&self, now: u32) -> Mood {
        let m = self.mirror.unwrap_or(if self.night { Mood::Asleep } else { Mood::Neutral });
        // just opened (or touched): awake, a bit sleepy, even when the buddy sleeps
        if m == Mood::Asleep && !after(now, self.awake_until) { Mood::Sleepy } else { m }
    }

    /// The buddy's state on its other screens: sleep, focus, awake; None when the link is gone.
    pub fn set_mirror(&mut self, m: Option<Mood>, now: u32) {
        if self.mirror == m {
            return;
        }
        self.mirror = m;
        self.base = self.rest(now);
        if self.mood_until.is_none() {
            let b = self.base;
            self.set_mood(b, now, None);
        }
    }

    /// The buddy just made this face on another screen: make it here too.
    pub fn show_face(&mut self, name: &str, now: u32) {
        let m = match name {
            "happy" => Mood::Happy,
            "sad" => Mood::Sad,
            "mischief" => Mood::Mischief,
            "surprised" => Mood::Surprised,
            "sleepy" => Mood::Sleepy,
            "focus" | "skeptic" => Mood::Focus,
            "squeeze" => Mood::Squeeze,
            "excited" => Mood::Excited,
            "worried" | "confused" => Mood::Worried,
            "angry" => Mood::Mischief,
            "love" => Mood::Love,
            _ => return,
        };
        self.set_mood(m, now, Some(3000));
    }

    /// A friend's buddy comes over with something.
    pub fn arrive(&mut self, v: Visit, now: u32) {
        self.visit = Some((v, now));
        self.awake_until = now.wrapping_add(30_000);
        let (m, ms) = match v.what {
            V_HEART => (Mood::Love, 3600),
            V_HUG => (Mood::Bliss, 3600),
            V_FIVE => (Mood::Excited, 3000),
            V_POOP => (Mood::Surprised, 1500),
            V_FOOD => (Mood::Happy, 3000),
            _ => (Mood::Excited, 2500),
        };
        self.set_mood(m, now, Some(ms));
        self.look_at(700, 0, now, Some(1400));
    }

    pub fn visiting(&self) -> bool {
        self.visit.is_some()
    }

    pub fn mood(&self) -> Mood {
        self.mood
    }

    fn set_mood(&mut self, m: Mood, now: u32, hold_ms: Option<u32>) {
        self.from = self.shape(now);
        self.to = m.shape();
        self.t0 = now;
        self.mood = m;
        self.mood_until = hold_ms.map(|ms| now.wrapping_add(ms));
    }

    fn look_at(&mut self, gx: i32, gy: i32, now: u32, hold_ms: Option<u32>) {
        self.gx = (self.gaze_now(self.gx, now), gx.clamp(-1000, 1000), now);
        self.gy = (self.gaze_now(self.gy, now), gy.clamp(-1000, 1000), now);
        self.gaze_until = hold_ms.map(|ms| now.wrapping_add(ms));
    }

    fn gaze_now(&self, g: (i32, i32, u32), now: u32) -> i32 {
        let u = (now.wrapping_sub(g.2) as i32 * ONE / GAZE_MS as i32).clamp(0, ONE);
        lerp(g.0, g.1, ease_out(u))
    }

    fn shape(&self, now: u32) -> Shape {
        let u = ease_out((now.wrapping_sub(self.t0) as i32 * ONE / MOOD_MS as i32).clamp(0, ONE));
        let (a, b) = (self.from, self.to);
        sh(
            lerp(a.w, b.w, u),
            lerp(a.h, b.h, u),
            lerp(a.r, b.r, u),
            lerp(a.top, b.top, u),
            lerp(a.tilt, b.tilt, u),
            lerp(a.bot, b.bot, u),
        )
    }

    pub fn set_night(&mut self, night: bool, now: u32) {
        if night == self.night {
            return;
        }
        self.night = night;
        self.base = self.rest(now);
        if self.mood_until.is_none() {
            let b = self.base;
            self.set_mood(b, now, None);
        }
    }

    /// The face came back into view after `away_ms`: a greeting when it was a while.
    pub fn shown_again(&mut self, now: u32, away_ms: u32) {
        self.last_shown = None;
        if self.night {
            return;
        }
        if away_ms > 60_000 {
            self.set_mood(Mood::Excited, now, Some(1400));
            self.look_at(0, 120, now, Some(1400));
        } else {
            self.blink_t0 = Some(now);
        }
    }

    /// A tap at (x, y). Returns the haptic to play: 0 none, 1 tick, 2 double.
    pub fn tap(&mut self, x: i32, y: i32, now: u32) -> u8 {
        self.taps = [self.taps[1], self.taps[2], now];
        self.awake_until = now.wrapping_add(30_000);
        if self.mood == Mood::Asleep {
            self.set_mood(Mood::Surprised, now, Some(700));
            self.look_at(0, 0, now, None);
            return 1;
        }
        let quick = self.taps[0] != 0 && now.wrapping_sub(self.taps[0]) < 1600;
        if quick {
            self.taps = [0; 3];
            self.set_mood(Mood::Love, now, Some(2600));
            self.look_at(0, 0, now, None);
            return 2;
        }
        // poke an eye: it winces
        let on_eye = (y - C).abs() < 80 && ((x - (C - 86)).abs() < 60 || (x - (C + 86)).abs() < 60);
        if on_eye {
            self.set_mood(Mood::Squeeze, now, Some(900));
            self.look_at(0, 0, now, None);
            return 1;
        }
        let m = if self.rng.range(0, 3) == 0 { Mood::Bliss } else { Mood::Happy };
        self.set_mood(m, now, Some(1500));
        // glance toward the finger
        self.look_at((x - C) * 1000 / C, (y - C) * 1000 / C, now, Some(900));
        1
    }

    /// One crown detent: the eyes follow the crown; spun hard, they get dizzy-surprised.
    pub fn crown(&mut self, delta: i32, now: u32) {
        if now.wrapping_sub(self.crown_t) > 1500 {
            self.crowns = 0;
        }
        self.crown_t = now;
        self.crowns += 1;
        self.awake_until = now.wrapping_add(30_000);
        if self.mood == Mood::Asleep {
            self.set_mood(Mood::Sleepy, now, Some(2500));
        }
        let g = self.gx.1 + delta * 220;
        self.look_at(g, self.gy.1, now, Some(1800));
        if self.crowns > 10 {
            self.crowns = 0;
            self.set_mood(Mood::Surprised, now, Some(1000));
        }
    }

    fn habit(&mut self, now: u32, hour: u8) {
        let sleepy_time = hour >= 15 || hour < 8;
        let pick = self.rng.range(0, 99);
        match pick {
            0..=19 => {
                // look around: one side, then the other
                self.look_seq = 2;
                let s = if self.rng.range(0, 1) == 0 { -1 } else { 1 };
                let gy = self.rng.range(-200, 150);
                self.look_at(s * 850, gy, now, Some(700));
            }
            20..=31 => {
                let s = if self.rng.range(0, 1) == 0 { -1 } else { 1 };
                self.set_mood(Mood::Mischief, now, Some(1900));
                self.look_at(s * 600, 200, now, Some(1900));
            }
            32..=41 => self.set_mood(Mood::Happy, now, Some(1600)),
            42..=49 => {
                self.set_mood(Mood::Surprised, now, Some(800));
                let gx = self.rng.range(-500, 500);
                self.look_at(gx, -500, now, Some(800));
            }
            50..=59 if sleepy_time => self.set_mood(Mood::Sleepy, now, Some(2600)),
            50..=59 => self.set_mood(Mood::Focus, now, Some(2000)),
            60..=67 => {
                self.wink_until = Some(now.wrapping_add(650));
                self.set_mood(Mood::Happy, now, Some(800));
            }
            68..=73 => {
                self.set_mood(Mood::Worried, now, Some(1400));
                let gx = self.rng.range(-700, 700);
                self.look_at(gx, 300, now, Some(1400));
            }
            74..=78 => self.set_mood(Mood::Love, now, Some(1800)),
            79..=84 => self.set_mood(Mood::Bliss, now, Some(1500)),
            _ => {
                // just a slow blink at you
                self.double_blink = true;
                self.blink_t0 = Some(now);
            }
        }
    }

    /// Advance time. Returns the look to draw now.
    pub fn update(&mut self, now: u32, hour: u8) -> Look {
        if let Some((_, t)) = self.visit
            && now.wrapping_sub(t) > VISIT_MS
        {
            self.visit = None;
        }
        let rest = self.rest(now);
        if rest != self.base {
            self.base = rest;
            if self.mood_until.is_none() {
                self.set_mood(rest, now, None);
            }
        }
        if let Some(t) = self.mood_until
            && after(now, t)
        {
            self.mood_until = None;
            let b = self.base;
            self.set_mood(b, now, None);
        }
        if let Some(t) = self.gaze_until
            && after(now, t)
        {
            self.gaze_until = None;
            if self.look_seq == 2 {
                self.look_seq = 1;
                let g = -self.gx.1;
                self.look_at(g, self.gy.1, now, Some(700));
            } else {
                self.look_seq = 0;
                self.look_at(0, 0, now, None);
            }
        }
        if let Some(t) = self.wink_until
            && after(now, t)
        {
            self.wink_until = None;
        }
        let awake = self.mood != Mood::Asleep;
        if awake && after(now, self.next_blink) {
            self.blink_t0 = Some(now);
            self.double_blink = self.rng.range(0, 6) == 0;
            self.next_blink = now.wrapping_add(self.rng.range(2200, 6500) as u32);
        }
        if awake && self.gaze_until.is_none() && after(now, self.next_sacc) {
            let (x, y) = (self.rng.range(-550, 550), self.rng.range(-350, 300));
            let hold = self.rng.range(500, 1600) as u32;
            if self.rng.range(0, 2) == 0 {
                self.look_at(0, 0, now, None);
            } else {
                self.look_at(x, y, now, Some(hold));
            }
            self.next_sacc = now.wrapping_add(self.rng.range(1200, 3800) as u32);
        }
        if self.mood_until.is_none() && after(now, self.next_habit) {
            if awake {
                self.habit(now, hour);
            }
            self.next_habit = now.wrapping_add(self.rng.range(14000, 32000) as u32);
        }
        let mut blink = 0;
        if let Some(t) = self.blink_t0 {
            let e = now.wrapping_sub(t);
            let total = if self.double_blink { BLINK_MS * 2 + 60 } else { BLINK_MS };
            if e >= total {
                self.blink_t0 = None;
                self.double_blink = false;
            } else {
                let e = if e >= BLINK_MS + 60 { e - BLINK_MS - 60 } else { e.min(BLINK_MS) };
                let half = BLINK_MS as i32 / 2;
                let k = e as i32;
                blink = if k < half { k * ONE / half } else { (BLINK_MS as i32 - k).max(0) * ONE / half };
            }
        }
        let pulse = cmf_wp2_ui::motion::wave(now, 700);
        let zs = if self.mood == Mood::Asleep { ((now.wrapping_sub(self.born) / 900) % 4) as u8 } else { 0 };
        Look {
            shape: self.shape(now),
            mood: self.mood,
            gx: self.gaze_now(self.gx, now),
            gy: self.gaze_now(self.gy, now),
            blink,
            wink: self.wink_until.is_some(),
            pulse,
            zs,
            style: self.style,
            visit: self.visit.map(|(v, t)| (v, (now.wrapping_sub(t) as i32 * ONE / VISIT_MS as i32).clamp(0, ONE))),
        }
    }

    /// True while something moves, so the loop draws at frame rate; otherwise it sleeps until `next_due`.
    pub fn animating(&self, now: u32) -> bool {
        now.wrapping_sub(self.t0) < MOOD_MS + 20
            || now.wrapping_sub(self.gx.2) < GAZE_MS + 20
            || self.blink_t0.is_some()
            || matches!(self.mood, Mood::Love)
            || self.visit.is_some()
    }

    /// Milliseconds until the next scheduled change.
    pub fn next_due(&self, now: u32) -> u32 {
        let mut d = 1000u32.min(self.awake_until.wrapping_sub(now).min(1000));
        for t in [Some(self.next_blink), Some(self.next_sacc), Some(self.next_habit), self.mood_until, self.gaze_until, self.wink_until]
            .into_iter()
            .flatten()
        {
            let w = t.wrapping_sub(now) as i32;
            d = d.min(w.max(0) as u32);
        }
        d
    }

    /// Was this look already on screen?
    pub fn same_as_shown(&self, l: &Look) -> bool {
        self.last_shown.as_ref() == Some(l)
    }
    pub fn mark_shown(&mut self, l: Look) {
        self.last_shown = Some(l);
    }
    pub fn forget_shown(&mut self) {
        self.last_shown = None;
    }
}

/// The region `draw` may paint: eyes with gaze, glow, hearts and the sleep z's.
pub const AREA: (i32, i32, i32, i32) = (24, 110, 442, 244);

/// Paint a look. Clears `AREA` first, then draws both eyes.
pub fn draw(s: &mut impl Surface, l: &Look, col: Rgb) {
    let (ax, ay, aw, ah) = AREA;
    s.rect(ax, ay, aw, ah, 0);
    let ox = l.gx * 44 / 1000;
    let oy = l.gy * 40 / 1000;
    for side in [-1, 1] {
        let cx = C + side * 86 + ox;
        let cy = C + oy;
        match l.mood {
            Mood::Love => {
                let k = 100 * (ONE + l.pulse / 10) / ONE;
                heart(s, cx, cy + 6, k * 125 / 100, col);
                continue;
            }
            Mood::Asleep => {
                closed(s, cx, cy + 10, 78, false, col);
                continue;
            }
            Mood::Bliss => {
                closed(s, cx, cy, 78, true, col);
                continue;
            }
            _ => {}
        }
        if l.wink && side > 0 {
            closed(s, cx, cy, 78, true, col);
            continue;
        }
        eye(s, cx, cy, side, l, col);
    }
    if let Some((v, t)) = l.visit {
        visitor(s, v, t);
    }
    if l.mood == Mood::Asleep {
        let dim = col.scale(ONE * 6 / 10).rgb565();
        let zz = ["z", "z", "Z"];
        for i in 0..l.zs.min(3) as usize {
            s.text(C + 120 + i as i32 * 22, 190 - i as i32 * 26, zz[i], dim);
        }
    }
}

fn eye(s: &mut impl Surface, cx: i32, cy: i32, side: i32, l: &Look, col: Rgb) {
    let mut sh = l.shape;
    match l.style {
        1 => sh.r = sh.w.max(sh.h),
        2 => {
            sh.w = sh.w * 72 / 100;
            sh.h = sh.h * 112 / 100;
            sh.r = sh.w;
        }
        3 => {
            sh.w = sh.w * 50 / 100;
            sh.h = sh.h * 52 / 100;
            sh.r = sh.w;
        }
        4 => sh.r = 10,
        _ => {}
    }
    // the eye nearer the gaze turns away (looks narrower), as on the buddy screen
    let near = (side * l.gx).max(0);
    let w = sh.w * (1000 - 300 * near / 1000) / 1000;
    let h = (sh.h * (ONE - l.blink * 94 / 100) / ONE).max(8);
    if h < 18 {
        closed(s, cx, cy, w * 8 / 10, false, col);
        return;
    }
    let r = sh.r.min(w / 2).min(h / 2);
    let (x, y) = (cx - w / 2, cy - h / 2);
    // soft glow: two dim halos under the eye
    rrect(s, x - 9, y - 9, w + 18, h + 18, r + 9, col.scale(ONE * 12 / 100), BLACK);
    rrect(s, x - 4, y - 4, w + 8, h + 8, r + 4, col.scale(ONE * 30 / 100), BLACK);
    rrect(s, x, y, w, h, r, col, BLACK);
    // top lid: a straight line, tilted (inner end lower when tilt > 0)
    let top = sh.top.min(950);
    if top > 10 || sh.tilt.abs() > 10 {
        let yt = y + h * top / 1000;
        let k = sh.tilt * h * 45 / 100_000;
        let (xi, xo) = (cx - side * (w / 2 + 10), cx + side * (w / 2 + 10));
        // lid y at x = yt + k at xi, yt - k at xo
        let (l, r) = (cx - w / 2 - 10, cx + w / 2 + 10);
        for row in (y - 10)..(yt + k.abs() + 1) {
            // t along inner -> outer, in ‰: covered for t < t* when k > 0, t > t* when k < 0
            let (t0, t1) = if k == 0 {
                if row < yt { (0, 1000) } else { (0, 0) }
            } else {
                let ts = (yt + k - row) * 1000 / (2 * k);
                if k > 0 { (0, ts.clamp(0, 1000)) } else { (ts.clamp(0, 1000), 1000) }
            };
            if t1 <= t0 {
                continue;
            }
            let (xa, xb) = (xi + (xo - xi) * t0 / 1000, xi + (xo - xi) * t1 / 1000);
            let (a, b) = (xa.min(xb).max(l), xa.max(xb).min(r));
            if b > a {
                s.rect(a, row, b - a, 1, 0);
            }
        }
    }
    // bottom lid: a smile cut, an ellipse rising from below
    if sh.bot > 10 {
        let ey = cy + h / 2 + h * (550 - sh.bot) / 1000;
        let rx = w * 85 / 100 + 6;
        let ry = h * 55 / 100;
        for row in (cy - h / 2 - 10).max(ey - ry)..(cy + h / 2 + 10).min(ey + ry) {
            let dy = row - ey;
            let half = (rx as i64 * isqrt(((ry * ry - dy * dy).max(0)) as i32) as i64 / ry.max(1) as i64) as i32;
            if half > 0 {
                s.rect(cx - half, row, half * 2, 1, 0);
            }
        }
    }
}

/// A friend's buddy peeks in from the right edge, brings its thing, and goes.
fn visitor(s: &mut impl Surface, v: Visit, t: i32) {
    let slide = ONE / 8;
    let k = if t < slide { ease_out(t * ONE / slide) } else if t > ONE - slide { ease_out((ONE - t) * ONE / slide) } else { ONE };
    let x = 470 - 62 * k / ONE;
    let y = C - 10;
    // two small eyes of its own colour, the near one half hidden by the edge
    rrect(s, x - 30, y - 22, 22, 44, 11, v.col, BLACK);
    rrect(s, x, y - 22, 22, 44, 11, v.col, BLACK);
    if k < ONE / 2 {
        return;
    }
    // what it brings, between the two buddies, a bit up
    let (ix, iy) = (C + 40, 150);
    match v.what {
        V_HEART => heart(s, ix, iy, 46, Rgb(255, 92, 140)),
        V_HUG => {
            heart(s, ix - 14, iy, 30, Rgb(255, 160, 190));
            heart(s, ix + 18, iy + 6, 24, Rgb(255, 160, 190));
        }
        V_FIVE => {
            for (dx, dy) in [(-14, 6), (-6, -8), (4, -12), (14, -6)] {
                rrect(s, ix + dx - 4, iy + dy - 14, 9, 22, 4, Rgb(255, 211, 77), BLACK);
            }
            rrect(s, ix - 20, iy + 4, 40, 26, 12, Rgb(255, 211, 77), BLACK);
        }
        V_MSG => {
            let c = Rgb(240, 240, 240);
            rrect(s, ix - 26, iy - 16, 52, 34, 5, c, BLACK);
            for i in 0..14 {
                s.rect(ix - 24 + i * 2 - 1, iy - 14 + i, 3, 2, 0x8410);
                s.rect(ix + 22 - i * 2 - 1, iy - 14 + i, 3, 2, 0x8410);
            }
        }
        V_POOP => {
            let c = Rgb(140, 90, 50);
            disc(s, ix, iy + 10, 18, c, BLACK);
            disc(s, ix, iy - 4, 13, c, BLACK);
            disc(s, ix, iy - 15, 8, c, BLACK);
        }
        V_FOOD => {
            let c = Rgb(255, 196, 107);
            for row in 0..20 {
                let half = isqrt(28 * 28 - (row * 28 / 20) * (row * 28 / 20));
                s.rect(ix - half, iy + row, half * 2, 1, c.rgb565());
            }
            disc(s, ix - 10, iy - 2, 7, Rgb(140, 220, 120), BLACK);
            disc(s, ix + 8, iy - 4, 8, Rgb(255, 110, 90), BLACK);
        }
        _ => {}
    }
}

/// A closed eye: a thick curved line. `up` = a happy ^ arc, else a sleeping ‿ arc.
fn closed(s: &mut impl Surface, cx: i32, cy: i32, w: i32, up: bool, col: Rgb) {
    let half = w / 2;
    let depth = 16;
    let mut x = -half;
    while x <= half {
        // parabola through the ends, `depth` px at the middle
        let d = depth - depth * x * x / (half * half).max(1);
        let y = if up { cy - d + depth / 2 } else { cy + d - depth / 2 };
        disc(s, cx + x, y, 6, col, BLACK);
        x += 2;
    }
}

pub fn heart(s: &mut impl Surface, cx: i32, cy: i32, size: i32, col: Rgb) {
    let r = size * 30 / 100;
    disc(s, cx - size * 26 / 100, cy - size * 12 / 100, r, col, BLACK);
    disc(s, cx + size * 26 / 100, cy - size * 12 / 100, r, col, BLACK);
    let (y0, y1) = (cy - size * 14 / 100, cy + size * 52 / 100);
    let w0 = size * 54 / 100;
    for row in y0..y1 {
        let half = w0 * (y1 - row) / (y1 - y0);
        s.rect(cx - half, row, half * 2, 1, col.rgb565());
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use cmf_wp2_ui::{Fb, SIZE};

    #[test]
    fn dump_moods() {
        let Ok(dir) = std::env::var("PIKORO_DUMP") else { return };
        let all = [Mood::Neutral, Mood::Happy, Mood::Sad, Mood::Mischief, Mood::Surprised, Mood::Sleepy, Mood::Focus,
            Mood::Squeeze, Mood::Excited, Mood::Worried, Mood::Love, Mood::Asleep, Mood::Bliss];
        for (i, m) in all.iter().enumerate() {
            let mut px = vec![0u16; (SIZE * SIZE) as usize];
            let mut fb = Fb::new(&mut px);
            let l = Look { shape: m.shape(), mood: *m, gx: if i % 2 == 0 { 0 } else { 500 }, gy: 0, blink: 0, wink: false, pulse: 0, zs: 3, style: 0, visit: None };
            draw(&mut fb, &l, EYE);
            let bytes: Vec<u8> = px.iter().flat_map(|v| v.to_le_bytes()).collect();
            std::fs::write(format!("{dir}/{i:02}.raw"), bytes).unwrap();
        }
    }

    #[test]
    fn wakes_up_and_blinks_without_panicking() {
        let mut f = Face::new(0, 12345, false);
        let mut px = vec![0u16; (SIZE * SIZE) as usize];
        let mut fb = Fb::new(&mut px);
        for t in (0..120_000).step_by(33) {
            let l = f.update(t, 10);
            draw(&mut fb, &l, EYE);
            if t % 5000 == 0 {
                f.tap(233, 380, t);
            }
            if t % 7000 == 0 {
                f.crown(1, t);
            }
        }
    }

    #[test]
    fn eyes_are_lit_in_the_middle() {
        let mut f = Face::new(0, 7, false);
        let mut px = vec![0u16; (SIZE * SIZE) as usize];
        let mut fb = Fb::new(&mut px);
        let l = f.update(400, 10);
        draw(&mut fb, &l, EYE);
        assert_eq!(fb.at(C - 86, C), EYE.rgb565());
        assert_eq!(fb.at(C + 86, C), EYE.rgb565());
        assert_eq!(fb.at(C, C), 0);
    }

    #[test]
    fn sleeps_at_night_and_wakes_on_tap() {
        let mut f = Face::new(0, 9, true);
        let l = f.update(500, 23);
        assert_eq!(l.mood, Mood::Sleepy);
        f.update(31_000, 23);
        assert_eq!(f.update(31_100, 23).mood, Mood::Asleep);
        f.tap(233, 233, 32_000);
        assert_eq!(f.mood(), Mood::Surprised);
        f.update(33_000, 23);
        assert_eq!(f.mood(), Mood::Sleepy);
    }

    #[test]
    fn three_quick_taps_make_hearts() {
        let mut f = Face::new(0, 3, false);
        f.tap(233, 400, 1000);
        f.tap(233, 400, 1300);
        assert_eq!(f.tap(233, 400, 1600), 2);
        assert_eq!(f.mood(), Mood::Love);
    }
}
