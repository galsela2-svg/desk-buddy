//! Pikoro on the wrist: one more screen of the same Pikoro (desk-buddy).
//! The eyes take the owner's colour and style from the buddy app, mirror what the buddy does on its other screens
//! (asleep, focused, the faces it makes), and friends' buddies come over with hearts, hugs, high fives, messages.
//! The crown opens a little menu to send a heart, a hug or a high five back; a tap on the eyes pets it.
//! The link goes through FMC Companion on the phone to the buddy server (link.rs). Without it, Pikoro still lives on
//! the watch on its own. Also a page next to the watch face (long press its row in Apps, then "Add page").
#![cfg_attr(any(target_os = "none", wp2_sim), no_main, cfg_attr(target_os = "none", no_std))]

#[cfg_attr(not(any(target_os = "none", wp2_sim)), allow(dead_code))]
mod bar;
#[cfg_attr(not(any(target_os = "none", wp2_sim)), allow(dead_code))]
mod face;
#[cfg_attr(not(any(target_os = "none", wp2_sim)), allow(dead_code))]
mod link;

#[cfg(not(any(target_os = "none", wp2_sim)))]
fn main() {}

#[cfg(any(target_os = "none", wp2_sim))]
mod device {
    use crate::bar::{self, Bar};
    use crate::face::{self, Face, Mood, Visit};
    use crate::link::{Kind, Link, Mode, SAVED_LEN, Saved};
    use cmf_wp2_app::{Api, BUTTON, CROWN, MSG_MAX, PAUSE, RESUME, TOUCH_DOWN};
    use cmf_wp2_ui::color::Rgb;
    use cmf_wp2_ui::haptic::{self, Motor};
    use core::ptr::addr_of_mut;

    cmf_wp2_app::entry!(main);
    cmf_wp2_app::app_icon!();
    cmf_wp2_app::app_features!(cmf_wp2_app::PAGE);

    const FRAME_MS: u32 = 33;
    const MENU_MS: u32 = 4000;

    static mut LINK: Link = Link::new();

    fn clock(api: &Api) -> (u8, u8) {
        api.time().map_or((12, 0), |t| (t.hour, t.minute))
    }
    fn night(h: u8) -> bool {
        !(6..22).contains(&h)
    }
    fn rgb(c: (u8, u8, u8)) -> Rgb {
        Rgb(c.0, c.1, c.2)
    }
    fn visit_of(k: Kind) -> u8 {
        match k {
            Kind::Heart => face::V_HEART,
            Kind::Hug | Kind::Pat => face::V_HUG,
            Kind::Five => face::V_FIVE,
            Kind::Msg => face::V_MSG,
            Kind::Poop => face::V_POOP,
            Kind::Food => face::V_FOOD,
            Kind::Visit => face::V_HELLO,
        }
    }
    fn mirror(m: Mode) -> Option<Mood> {
        match m {
            Mode::Unknown => None,
            Mode::Sleep => Some(Mood::Asleep),
            Mode::Focus => Some(Mood::Focus),
            Mode::Away | Mode::Awake => Some(Mood::Neutral),
        }
    }
    fn save(api: &Api, l: &mut Link) {
        if l.dirty {
            let mut b = [0u8; SAVED_LEN];
            l.saved.encode(&mut b);
            api.save(&b);
            l.dirty = false;
        }
    }

    fn main(api: &'static Api) -> i32 {
        let link = unsafe { &mut *addr_of_mut!(LINK) };
        let mut buf = [0u8; SAVED_LEN];
        let n = api.load(&mut buf);
        if n > 0
            && let Some(s) = Saved::decode(&buf[..n as usize])
        {
            link.saved = s;
        }
        let now = api.now();
        let t = api.time();
        let seed = now ^ t.map_or(0x9E37_79B9, |t| (t.minute as u32) << 8 ^ (t.second as u32) << 16 ^ t.millis as u32);
        let (mut h, mut mi) = clock(api);
        let mut face = Face::new(now, seed, night(h));
        face.style = link.saved.style;
        link.ensure_code(seed.wrapping_mul(2_654_435_761));
        save(api, link);
        link.start(now);
        let mut motor = Motor::new(api);
        let mut screen = api;
        api.rect(0, 0, api.width, api.height, 0);
        api.show();
        let mut shown_bar: Option<Bar> = None;
        let mut menu: Option<(u8, u32)> = None;
        let mut sent: Option<(u8, u32)> = None;
        let mut queue: [Option<Visit>; 6] = [None; 6];
        let mut msg = [0u8; MSG_MAX];
        let mut eye = rgb(link.saved.eye);
        loop {
            let now = api.now();
            let (hh, mm) = clock(api);
            if (hh, mm) != (h, mi) {
                (h, mi) = (hh, mm);
                face.set_night(night(h), now);
            }
            // the phone
            while let Some(req) = link.poll(now) {
                if api.send(req.as_bytes()) < 0 {
                    break;
                }
            }
            // a friend's buddy at the door: one at a time
            if !face.visiting()
                && let Some(i) = queue.iter().position(|q| q.is_some())
            {
                let v = queue[i].take().unwrap_or(Visit { what: face::V_HELLO, col: eye });
                face.arrive(v, now);
                motor.play(haptic::DOUBLE);
            }
            motor.update();
            let look = face.update(now, h);
            if !face.same_as_shown(&look) {
                face::draw(&mut screen, &look, eye);
                api.show();
                face.mark_shown(look);
            }
            if menu.is_some_and(|(_, t)| now.wrapping_sub(t) > MENU_MS) {
                menu = None;
            }
            if sent.is_some_and(|(_, t)| now.wrapping_sub(t) > 1200) {
                sent = None;
            }
            let b = if let Some((i, _)) = sent {
                Bar::Sent(i)
            } else if let Some((i, _)) = menu {
                Bar::Menu(i)
            } else if !link.saved.paired() {
                Bar::Pair(link.saved.code)
            } else if link.ask {
                Bar::Ask
            } else {
                Bar::Clock(h, mi)
            };
            if shown_bar != Some(b) {
                bar::draw(&mut screen, b, eye);
                api.show();
                shown_bar = Some(b);
            }
            let mut wait = if face.animating(now) { FRAME_MS } else { face.next_due(now).clamp(FRAME_MS, 1000) };
            wait = wait.min(link.wait(now).max(1));
            if let Some(m) = motor.wait() {
                wait = wait.min(m);
            }
            if menu.is_some() || sent.is_some() {
                wait = wait.min(200);
            }
            let ev = api.event(wait);
            let now = api.now();
            while let Some(m) = api.recv(&mut msg) {
                let Some(news) = link.take(m, now) else { continue };
                if news.look {
                    eye = rgb(link.saved.eye);
                    face.style = link.saved.style;
                    face.forget_shown();
                    shown_bar = None;
                }
                if let Some(mode) = news.mode {
                    face.set_mirror(mirror(mode), now);
                }
                if news.face_changed {
                    face.show_face(link.face(), now);
                }
                for a in link.arrivals.iter().take(news.arrivals).flatten() {
                    if let Some(slot) = queue.iter_mut().find(|q| q.is_none()) {
                        *slot = Some(Visit { what: visit_of(a.kind), col: rgb(a.rgb) });
                    }
                }
                if news.paired_now {
                    motor.play(haptic::DONE);
                    face.show_face("excited", now);
                }
                save(api, link);
            }
            let Some(e) = ev else { continue };
            match e.kind {
                BUTTON => break,
                PAUSE => {
                    motor.off();
                    let t0 = now;
                    loop {
                        match api.event(u32::MAX).map(|e| e.kind) {
                            Some(RESUME) => break,
                            Some(BUTTON) => {
                                save(api, link);
                                return 0;
                            }
                            _ => {}
                        }
                    }
                    let now = api.now();
                    (h, mi) = clock(api);
                    face.set_night(night(h), now);
                    face.shown_again(now, now.wrapping_sub(t0));
                    face.forget_shown();
                    shown_bar = None;
                    link.start(now);
                }
                RESUME => {
                    face.forget_shown();
                    shown_bar = None;
                }
                TOUCH_DOWN => {
                    let (x, y) = (e.x as i32, e.y as i32);
                    if menu.is_some()
                        && let Some(i) = bar::hit(x, y)
                    {
                        let k = [Kind::Heart, Kind::Hug, Kind::Five][i as usize];
                        link.send(k, now);
                        menu = None;
                        sent = Some((i, now));
                        motor.play(haptic::TICK);
                        face.show_face(if i == 0 { "love" } else { "happy" }, now);
                        continue;
                    }
                    match face.tap(x, y, now) {
                        1 => motor.play(haptic::TICK),
                        2 => motor.play(haptic::DOUBLE),
                        _ => {}
                    }
                }
                CROWN => {
                    face.crown(e.delta as i32, now);
                    if link.saved.paired() {
                        let i = menu.map_or(0, |(i, _)| (i as i32 + e.delta as i32).rem_euclid(3) as u8);
                        menu = Some((i, now));
                    }
                }
                _ => {}
            }
        }
        motor.off();
        save(api, link);
        0
    }
}
