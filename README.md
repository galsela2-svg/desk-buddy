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
