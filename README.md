# Desk buddy web app

The buddy app as an installable iPhone web app (PWA), served by GitHub Pages from `docs/`.

- Sources live in the Claude project folder (`app/index.html`, `simulator/index.html`, `shared/`).
- `./build.sh` copies them into `docs/` and adds the home-screen bits (manifest, icons,
  splash screens, service worker for offline use and notifications).
- `pwa/` holds those bits; `tools/make_icons.py` redraws the icon and splash screens.

To deploy a new version: `./publish.sh` (builds, commits, pushes main and the `gh-pages` branch the site is served from).

## Server (Supabase, free)
- `server/setup.sql` creates the tables, access rules and live updates. Paste it into Supabase > SQL Editor and Run (safe to re-run).
- Anonymous sign-ins must be on (Authentication > Sign In / Providers).
- `pwa/server.js` gives the app the same small database API it used inside Claude, on top of Supabase,
  and adds the "my group" card (invite link, join with code) to the friends settings page.
- `server/notify/index.ts` is the Edge Function "notify" (push notifications; JWT check turned off, it checks the caller itself).
- `server/reminders.sql` turns on the every-minute "time to eat" check (pg_cron calls notify with op due).
- `pwa/config.js` holds the project URL and publishable key (public by design).

## Round screen firmware (Waveshare ESP32-S3-Touch-AMOLED-1.75)
- Source: `firmware/` (PlatformIO, Arduino core 3). The workflow `.github/workflows/firmware.yml` builds it on every push
  that touches `firmware/src` and commits the binaries to `firmware/dist/` (on a failed build: `firmware/dist/build-log.txt`).
- `./build.sh` copies them to `docs/firmware/` and writes `manifest.json`. The site's `flash.html` installs them from Chrome
  with ESP Web Tools (vendored in `pwa/ewt/`, Apache-2.0) and sets up Wi-Fi over the cable (Improv).
- After that the device updates itself: it reads `firmware/manifest.json` every 3 hours and installs `firmware/pikoro.bin`
  while it sleeps (or within 2 minutes of being plugged in).
- Pairing is the same as the app's buddy screens (`pwa/screen.js`): the device signs in anonymously, joins the group with the
  code from "להפוך מסך לבאדי", and from then on shows what friends send to the owner. Its own page: `http://pikoro.local/`.
- Reused code: `es8311.*` (Espressif, Apache-2.0, via Waveshare's examples), `qrcodegen.*` (Project Nayuki, MIT).
  Font: Rubik (SIL OFL), converted by `firmware/tools/make_font.py`.
