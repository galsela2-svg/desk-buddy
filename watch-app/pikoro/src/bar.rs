//! The strip under the eyes: the clock, the pairing code, "allow on the phone", or the send menu.

use crate::face::{BLACK, heart};
use cmf_wp2_ui::color::Rgb;
use cmf_wp2_ui::draw::{ring, rrect};
use cmf_wp2_ui::text::{big, big_width, centre};
use cmf_wp2_ui::{C, Surface};

pub const TOP: i32 = 354;
pub const H: i32 = 84;

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Bar {
    Clock(u8, u8),
    Pair([u8; 6]),
    Ask,
    /// selected item 0 heart, 1 hug, 2 five
    Menu(u8),
    Sent(u8),
}

pub const ITEMS: [i32; 3] = [C - 70, C, C + 70];

pub fn draw(s: &mut impl Surface, b: Bar, eye: Rgb) {
    s.rect(70, TOP, 326, H, 0);
    let dim = eye.scale(cmf_wp2_ui::ONE * 55 / 100).rgb565();
    match b {
        Bar::Clock(h, m) => {
            let t = [b'0' + h / 10, b'0' + h % 10, b':', b'0' + m / 10, b'0' + m % 10];
            let t = core::str::from_utf8(&t).unwrap_or("");
            let w = big_width(t, 4);
            big(s, C - w / 2, TOP + 14, t, 4, dim);
        }
        Bar::Pair(code) => {
            centre(s, C, TOP, "code", 0x8410);
            let t = core::str::from_utf8(&code).unwrap_or("");
            let w = big_width(t, 4);
            big(s, C - w / 2, TOP + 22, t, 4, 0xFFFF);
        }
        Bar::Ask => {
            centre(s, C, TOP + 14, "Allow in FMC", 0xFFFF);
            centre(s, C, TOP + 36, "Companion", 0xFFFF);
        }
        Bar::Menu(sel) | Bar::Sent(sel) => {
            for (i, &x) in ITEMS.iter().enumerate() {
                let y = TOP + 34;
                if i as u8 == sel {
                    let c = if matches!(b, Bar::Sent(_)) { Rgb(110, 230, 140) } else { eye };
                    ring(s, x, y, 27, 30, c, BLACK);
                }
                icon(s, i as u8, x, y);
            }
        }
    }
}

fn icon(s: &mut impl Surface, i: u8, x: i32, y: i32) {
    match i {
        0 => heart(s, x, y - 2, 34, Rgb(255, 92, 140)),
        1 => {
            heart(s, x - 8, y - 2, 22, Rgb(255, 160, 190));
            heart(s, x + 10, y + 3, 18, Rgb(255, 160, 190));
        }
        _ => {
            let c = Rgb(255, 211, 77);
            for (dx, dy) in [(-10, 2), (-4, -7), (3, -9), (10, -5)] {
                rrect(s, x + dx - 3, y + dy - 10, 7, 16, 3, c, BLACK);
            }
            rrect(s, x - 14, y + 2, 28, 18, 8, c, BLACK);
        }
    }
}

/// The send menu item under a tap, if the menu is open.
pub fn hit(x: i32, y: i32) -> Option<u8> {
    if !(TOP..TOP + H).contains(&y) {
        return None;
    }
    ITEMS.iter().position(|&ix| (x - ix).abs() < 34).map(|i| i as u8)
}
