# Pikoro on the watch through the Mac

The real Pikoro runs on the Mac and the watch is its window (Gal 2026-12-13: "the watch is another screen of Pikoro").

- `screen.mjs`: `buddy.html`, paired once as Gal's buddy screen, in a hidden Chrome (profile in `chrome-profile/`),
  driven over the DevTools protocol. A local service on 127.0.0.1:9334 reports what Pikoro does, draws Hebrew lines
  as 1-bit pictures (the watch has no Hebrew font) and runs menu choices through the buddy's own `menuAct`,
  `openPicker` and `tap`, as if tapped on the buddy screen.
- `companion.py`: the Bluetooth side (wp2apps channel, run from Terminal, which has the Bluetooth permission).
  Answers pikoro's FMC Companion `http.get` to the buddy server's `watch` function only, and the pikoro messages:
  watch → Mac `PKA<hi|quick|focus|five|snap|lunch HHMM|send I>`; Mac → watch `PKS<mode> <face>`, `PKN<count>`,
  `PKL<line><row><rows><bits>` (lines of 304 x 28).
- `start.command`: starts all three. Needs the iPhone's Bluetooth off while it runs.
