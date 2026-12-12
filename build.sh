#!/usr/bin/env bash
# Rebuilds docs/ (the GitHub Pages site) from the project's shared folder.
# Usage: ./build.sh [SOURCE]   (SOURCE defaults to /mnt/project-files)
# Then commit and push docs/. Re-run whenever the app or shared files change.
set -euo pipefail
SRC="${1:-/mnt/project-files}"; SRC="${SRC%/}/"
cd "$(dirname "$0")"
rm -rf docs && mkdir -p docs/icons
cp "$SRC/app/index.html" docs/index.html
cp "$SRC/simulator/index.html" docs/sim.html
for f in look.js figure.js noodle-data.js noodle.js jelly.js anim.js anim-data.js lottie_light_canvas.min.js voice.js; do cp "$SRC/shared/$f" docs/; done
cp "$SRC"/shared/icons/*.png docs/icons/
cp "$SRC/shared/google-bridge.gs" docs/google-bridge.txt
cp server/notify/index.ts docs/notify.txt; cp server/telegram/index.ts docs/telegram.txt; cp server/reminders.sql docs/reminders.txt
cp pwa/home.html docs/home.html
cp pwa/*.png pwa/manifest.webmanifest pwa/supabase.js pwa/server.js pwa/cloud.js pwa/live.js pwa/wide.js pwa/config.js docs/
VER=$(cat docs/*.html docs/*.js | sha256sum | cut -c1-12)
sed "s/__VERSION__/$VER/" pwa/sw.js > docs/sw.js
# Inject the install tags right after <title> in both pages.
python3 - "$VER" <<'PY'
import sys,re
head=open('pwa/head.html').read()+open('pwa/splash-links.html').read()
srv='<script src="config.js"></script>\n<script src="supabase.js"></script>\n<script src="server.js"></script>\n<script src="cloud.js"></script>\n<script src="live.js"></script>\n'
for p in ('docs/index.html','docs/sim.html','docs/home.html'):
    s=open(p,encoding='utf-8').read()
    extra=head+(srv if not p.endswith('sim.html') else '')+('<script src="wide.js"></script>\n' if p.endswith('index.html') else '')
    s=re.sub(r'(</title>)',lambda m:m.group(1)+'\n'+extra,s,count=1)
    s=s.replace('src="voice.js"','src="voice.js?v='+sys.argv[1]+'"')  # bust HTTP/SW cache for the voice module
    for js in ('look.js','figure.js','noodle.js','noodle-data.js','jelly.js','anim.js','cloud.js','server.js','live.js','wide.js'):
        s=s.replace('src="'+js+'"','src="'+js+'?v='+sys.argv[1]+'"')
    s=s.replace('content="width=device-width, initial-scale=1"','content="width=device-width, initial-scale=1, viewport-fit=cover"',1)
    if 'theme-color' not in s: s=s.replace('</title>','</title>\n<meta name="theme-color" content="#0E0D12">',1)
    open(p,'w',encoding='utf-8').write(s)
PY
touch docs/.nojekyll
echo "built docs/ version $VER"
