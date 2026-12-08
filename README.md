# Desk buddy web app

The buddy app as an installable iPhone web app (PWA), served by GitHub Pages from `docs/`.

- Sources live in the Claude project folder (`app/index.html`, `simulator/index.html`, `shared/`).
- `./build.sh` copies them into `docs/` and adds the home-screen bits (manifest, icons,
  splash screens, service worker for offline use and notifications).
- `pwa/` holds those bits; `tools/make_icons.py` redraws the icon and splash screens.

To deploy a new version: `./build.sh && git add -A && git commit -m "Update app" && git push`.
