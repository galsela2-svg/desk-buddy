//! Pikoro's own menu, as on the buddy screen: a long press in the middle opens a ring of five (meal invite, focus,
//! high five, snapshot, send a ready message), with Gal's icons. The meal invite asks for a time with the crown, and
//! "send" lists the ready messages the real Pikoro (on the Mac) sends over as small text pictures, since the watch
//! has no Hebrew font. Text lines (also what Pikoro says) are 1-bit pictures of `LINE_W` x `LINE_H`.

use cmf_wp2_ui::C;
use cmf_wp2_ui::color::Rgb;
use cmf_wp2_ui::draw::{disc, ring, rrect};
use cmf_wp2_ui::text::{big, big_width, centre};

pub const BLACK: Rgb = Rgb(0, 0, 0);

/// sim.html MENU order: lunch, focus, five, snap, send
pub const ITEMS: usize = 5;
pub const NAMES: [&str; ITEMS] = ["lunch", "focus", "five", "snap", "send"];
/// ringPos(5, i, 150) around the centre of a 466 screen
pub const POS: [(i32, i32); ITEMS] = [(233, 83), (376, 187), (321, 354), (145, 354), (90, 187)];
pub const ICON: i32 = 64;
const HIT: i32 = 46;

pub const LINE_W: usize = 304;
pub const LINE_H: usize = 28;
pub const ROW_BYTES: usize = LINE_W / 8;
pub const LINE_BYTES: usize = ROW_BYTES * LINE_H;
/// line 0: what Pikoro says; 1..=6: ready messages
pub const LINES: usize = 7;
pub const QUICK_MAX: usize = 6;

pub struct Lines {
    pub px: [[u8; LINE_BYTES]; LINES],
    /// rows received per line (complete at LINE_H)
    pub rows: [u8; LINES],
    pub quick: u8,
}

impl Lines {
    pub const fn new() -> Lines {
        Lines { px: [[0; LINE_BYTES]; LINES], rows: [0; LINES], quick: 0 }
    }
    /// One "PKL" message: idx, first row, rows, then the rows' bits. True when the line is now complete.
    pub fn take(&mut self, m: &[u8]) -> Option<usize> {
        let (&idx, &row, &n) = (m.first()?, m.get(1)?, m.get(2)?);
        let (idx, row, n) = (idx as usize, row as usize, n as usize);
        if idx >= LINES || row + n > LINE_H {
            return None;
        }
        let data = m.get(3..3 + n * ROW_BYTES)?;
        if row == 0 {
            self.rows[idx] = 0;
            self.px[idx] = [0; LINE_BYTES];
        }
        self.px[idx][row * ROW_BYTES..(row + n) * ROW_BYTES].copy_from_slice(data);
        self.rows[idx] = (row + n) as u8;
        Some(idx)
    }
    pub fn ready(&self, idx: usize) -> bool {
        self.rows[idx] as usize == LINE_H
    }
}

/// One line at (x, y) in colour `c` on black, row by row.
pub fn draw_line(api: &cmf_wp2_app::Api, l: &Lines, idx: usize, x: i32, y: i32, c: u16, bg: u16) {
    let mut row = [0u16; LINE_W];
    for r in 0..LINE_H {
        let bits = &l.px[idx][r * ROW_BYTES..(r + 1) * ROW_BYTES];
        for (i, p) in row.iter_mut().enumerate() {
            *p = if bits[i / 8] & (0x80 >> (i % 8)) != 0 { c } else { bg };
        }
        api.pixels(&row, x as i16, (y + r as i32) as i16, LINE_W as u16, 1);
    }
}

pub fn draw_menu(api: &cmf_wp2_app::Api, icons: &[&cmf_wp2_app::Bitmap; ITEMS], eye: Rgb, sel: Option<usize>) {
    let mut s = api;
    s.rect(0, 0, 466, 466, 0);
    for (i, &(x, y)) in POS.iter().enumerate() {
        let c = if sel == Some(i) { Rgb(110, 230, 140) } else { eye.scale(cmf_wp2_ui::ONE * 45 / 100) };
        ring(&mut s, x, y, ICON / 2 + 6, ICON / 2 + 10, c, BLACK);
        let b = icons[i];
        api.pixels(b.px, (x - ICON / 2) as i16, (y - ICON / 2) as i16, b.w, b.h);
    }
    // the middle closes it, as on the buddy
    disc(&mut s, C, C, 34, eye.scale(cmf_wp2_ui::ONE * 30 / 100), BLACK);
    ring(&mut s, C, C, 30, 34, eye, BLACK);
}

/// The menu item under a tap: Some(Some(i)) an item, Some(None) the middle (close), None elsewhere.
pub fn hit_menu(x: i32, y: i32) -> Option<Option<usize>> {
    if (x - C) * (x - C) + (y - C) * (y - C) < 50 * 50 {
        return Some(None);
    }
    POS.iter().position(|&(px, py)| (x - px).abs() < HIT && (y - py).abs() < HIT).map(Some)
}

/// The meal invite: a time picked with the crown, in 5 minute steps.
pub fn draw_time(api: &cmf_wp2_app::Api, icons: &[&cmf_wp2_app::Bitmap; ITEMS], mins: u16, eye: Rgb) {
    let mut s = api;
    s.rect(0, 0, 466, 466, 0);
    let b = icons[0];
    api.pixels(b.px, (C - ICON / 2) as i16, 70, b.w, b.h);
    let (h, m) = ((mins / 60) as u8, (mins % 60) as u8);
    let t = [b'0' + h / 10, b'0' + h % 10, b':', b'0' + m / 10, b'0' + m % 10];
    let t = core::str::from_utf8(&t).unwrap_or("");
    let w = big_width(t, 6);
    rrect(&mut s, C - w / 2 - 24, 180, w + 48, 110, 30, eye.scale(cmf_wp2_ui::ONE * 25 / 100), BLACK);
    big(&mut s, C - w / 2, 200, t, 6, 0xFFFF);
    centre(&mut s, C, 320, "crown: time", 0x8410);
    centre(&mut s, C, 344, "tap time: send", 0x8410);
}

pub fn hit_time(x: i32, y: i32) -> bool {
    (100..366).contains(&x) && (170..300).contains(&y)
}

/// The ready messages, at most six rows.
pub fn quick_y(i: usize) -> i32 {
    62 + i as i32 * 58
}

pub fn draw_quick(api: &cmf_wp2_app::Api, l: &Lines, eye: Rgb) {
    let mut s = api;
    s.rect(0, 0, 466, 466, 0);
    let n = (l.quick as usize).min(QUICK_MAX);
    if n == 0 {
        centre(&mut s, C, 220, "...", 0xFFFF);
        return;
    }
    for i in 0..n {
        let y = quick_y(i);
        let box_c = eye.scale(cmf_wp2_ui::ONE * 22 / 100);
        rrect(&mut s, 70, y, 326, 50, 18, box_c, BLACK);
        if l.ready(1 + i) {
            draw_line(api, l, 1 + i, 81, y + 11, 0xFFFF, box_c.rgb565());
        }
    }
}

pub fn hit_quick(l: &Lines, x: i32, y: i32) -> Option<usize> {
    let n = (l.quick as usize).min(QUICK_MAX);
    if !(70..396).contains(&x) {
        return None;
    }
    (0..n).find(|&i| (quick_y(i)..quick_y(i) + 52).contains(&y))
}
