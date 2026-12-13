# Pikoro on the CMF Watch Pro 2

`pikoro/` is a watch app (Rust, no_std) for the community App Loader of the CMF Watch Pro 2
(board JX402, firmware 1.0.0.73). It draws the buddy's eyes with the same expression numbers as the buddy screen
(`sim.html` `P`), blinks, glances and has habits on its own, reacts to taps (happy, hearts on 3 quick taps, wince
when an eye is poked) and to the crown (gaze), and sleeps 22:00 to 06:00. It can also be a page next to the watch face.

Build (from a checkout of https://github.com/cmf-tech-community/apps, pinned SDK):

```bash
cp -r watch-app/pikoro <apps>/apps/pikoro
cd <apps> && make test APP=pikoro && make build APP=pikoro   # target/pikoro.wp2app
```

The built package is published with the site as `pikoro.wp2app` (copied from `pwa/`).
The watch first needs the patched firmware and the App Loader from https://fmc.tools/firmware (at the owner's risk).
