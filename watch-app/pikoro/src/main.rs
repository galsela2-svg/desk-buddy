//! Pikoro on the wrist: the desk buddy's eyes, alive on the CMF Watch Pro 2.
//! Blinks, glances around and has little habits on its own; a tap makes it happy, three quick taps make hearts,
//! poking an eye makes it wince, the crown moves its gaze. Sleeps at night (22:00 to 06:00).
//! Also a page next to the watch face (long press on its row in Apps, then "Add page").
#![cfg_attr(any(target_os = "none", wp2_sim), no_main, cfg_attr(target_os = "none", no_std))]

#[cfg_attr(not(any(target_os = "none", wp2_sim)), allow(dead_code))]
mod face;

#[cfg(not(any(target_os = "none", wp2_sim)))]
fn main() {}

#[cfg(any(target_os = "none", wp2_sim))]
mod device {
    use crate::face::{EYE, Face, draw};
    use cmf_wp2_app::{Api, BUTTON, CROWN, PAUSE, RESUME, TOUCH_DOWN};
    use cmf_wp2_ui::haptic::{self, Motor};

    cmf_wp2_app::entry!(main);
    cmf_wp2_app::app_icon!();
    cmf_wp2_app::app_features!(cmf_wp2_app::PAGE);

    const FRAME_MS: u32 = 33;

    fn hour(api: &Api) -> u8 {
        api.time().map_or(12, |t| t.hour)
    }

    fn night(h: u8) -> bool {
        !(6..22).contains(&h)
    }

    fn main(api: &'static Api) -> i32 {
        let now = api.now();
        let seed = now ^ api.time().map_or(0x9E37_79B9, |t| (t.minute as u32) << 8 ^ (t.second as u32) << 16 ^ t.millis as u32);
        let mut h = hour(api);
        let mut face = Face::new(now, seed, night(h));
        let mut motor = Motor::new(api);
        let mut screen = api;
        api.rect(0, 0, api.width, api.height, 0);
        api.show();
        let mut hour_check = now;
        loop {
            let now = api.now();
            if now.wrapping_sub(hour_check) > 60_000 {
                hour_check = now;
                h = hour(api);
                face.set_night(night(h), now);
            }
            motor.update();
            let look = face.update(now, h);
            if !face.same_as_shown(&look) {
                draw(&mut screen, &look, EYE);
                api.show();
                face.mark_shown(look);
            }
            let mut wait = if face.animating(now) { FRAME_MS } else { face.next_due(now).clamp(FRAME_MS, 1000) };
            if let Some(m) = motor.wait() {
                wait = wait.min(m);
            }
            let Some(e) = api.event(wait) else { continue };
            let now = api.now();
            match e.kind {
                BUTTON => break,
                PAUSE => {
                    motor.off();
                    let t0 = now;
                    loop {
                        match api.event(u32::MAX).map(|e| e.kind) {
                            Some(RESUME) => break,
                            Some(BUTTON) => return 0,
                            _ => {}
                        }
                    }
                    let now = api.now();
                    h = hour(api);
                    face.set_night(night(h), now);
                    face.shown_again(now, now.wrapping_sub(t0));
                    face.forget_shown();
                }
                RESUME => face.forget_shown(),
                TOUCH_DOWN => match face.tap(e.x as i32, e.y as i32, now) {
                    1 => motor.play(haptic::TICK),
                    2 => motor.play(haptic::DOUBLE),
                    _ => {}
                },
                CROWN => face.crown(e.delta as i32, now),
                _ => {}
            }
        }
        motor.off();
        0
    }
}
