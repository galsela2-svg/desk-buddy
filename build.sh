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
for f in motion.js motion-debug.js look.js figure.js noodle-data.js noodle.js eyegames.js games.js scenes.js jelly.js anim.js anim-data.js lottie_light_canvas.min.js voice.js radio.js news.js side.js; do cp "$SRC/shared/$f" docs/; done
cp "$SRC"/shared/icons/*.png docs/icons/
cp "$SRC/shared/google-bridge.gs" docs/google-bridge.txt
cp server/notify/index.ts docs/notify.txt; cp server/telegram/index.ts docs/telegram.txt; cp server/reminders.sql docs/reminders.txt; cp server/watch/index.ts docs/watch.txt; cp server/buddy/index.ts docs/buddy.txt
cp pwa/home.html docs/home.html
cp pwa/buddy.html pwa/buddy.webmanifest pwa/screen.js pwa/screenlink.js pwa/watchlink.js pwa/watch.html pwa/pikoro.wp2app pwa/qr.js docs/
cp pwa/*.png pwa/manifest.webmanifest pwa/supabase.js pwa/server.js pwa/cloud.js pwa/brain.js pwa/otp.js pwa/live.js pwa/wide.js pwa/settings-layout.js pwa/config.js docs/
cp pwa/cams.js pwa/packs.js pwa/nightscreen.js docs/; mkdir -p docs/vendor && cp pwa/vendor/* docs/vendor/
cp pwa/flash.html pwa/round.html docs/; cp -r pwa/ewt docs/ewt
cp -r pwa/eink docs/eink; cp pwa/einklink.js docs/; cp server/eink/index.ts docs/eink.txt
# Round-screen firmware (built by .github/workflows/firmware.yml into firmware/dist/): flash page manifest + update file
if [ -f firmware/dist/pikoro.bin ]; then
  mkdir -p docs/firmware && cp firmware/dist/bootloader.bin firmware/dist/partitions.bin firmware/dist/boot_app0.bin firmware/dist/pikoro.bin docs/firmware/
  FWV=$(python3 -c "import json;print(json.load(open('firmware/dist/version.json'))['version'])")
  cat > docs/firmware/manifest.json <<JSON
{"name":"Pikoro","version":"$FWV","new_install_prompt_erase":true,"new_install_improv_wait_time":20,
 "builds":[{"chipFamily":"ESP32-S3","parts":[{"path":"bootloader.bin","offset":0},{"path":"partitions.bin","offset":32768},{"path":"boot_app0.bin","offset":57344},{"path":"pikoro.bin","offset":65536}]}]}
JSON
fi
# Pikoro's brain (brain/, runs on Gal's server): plan data from the buddy itself, zipped for Termux, updates itself from brain-version.txt
node tools/brain_data.js "$SRC/simulator/index.html" brain/plan_data.json
python3 - "$SRC" <<'PY2'
import sys,re,json,zipfile,hashlib,os
c=open('pwa/config.js').read();cfg={'url':re.search(r"url:'([^']+)'",c).group(1),'key':re.search(r"key:'([^']+)'",c).group(1),'site':'https://galsela2-svg.github.io/desk-buddy/'}
files={'pikoro_brain.py':open('brain/pikoro_brain.py','rb').read(),'ask.py':open('brain/ask.py','rb').read(),'speech.py':open('brain/speech.py','rb').read(),'packs.py':open('brain/packs.py','rb').read(),'aesgcm.py':open('brain/aesgcm.py','rb').read(),'dashboard.py':open('brain/dashboard.py','rb').read(),'dashboard.html':open('brain/dashboard.html','rb').read(),'eink.py':open('brain/eink.py','rb').read(),'eink_font.json':open('brain/eink_font.json','rb').read(),'plan_data.json':open('brain/plan_data.json','rb').read(),'start.sh':open('brain/start.sh','rb').read(),'stop.sh':open('brain/stop.sh','rb').read(),
 'README.md':open('brain/README.md','rb').read(),'SOUL.md':open(os.path.join(sys.argv[1],'shared/SOUL.md'),'rb').read(),'config.json':json.dumps(cfg).encode()}
v=hashlib.sha256(b''.join(files[k] for k in sorted(files))).hexdigest()[:10];files['version.txt']=v.encode()
with zipfile.ZipFile('docs/brain.zip','w',zipfile.ZIP_DEFLATED) as z:
  for k in sorted(files):
    zi=zipfile.ZipInfo(k,(2020,1,1,0,0,0));zi.external_attr=0o755<<16 if k.endswith('.sh') else 0o644<<16;zi.compress_type=zipfile.ZIP_DEFLATED;z.writestr(zi,files[k])
open('docs/brain-version.txt','w').write(v+'\n');print('brain',v)
PY2
VER=$(cat docs/*.html docs/*.js | sha256sum | cut -c1-12)
sed "s/__VERSION__/$VER/" pwa/sw.js > docs/sw.js
# Inject the install tags right after <title> in both pages.
python3 - "$VER" <<'PY'
import sys,re
head=open('pwa/head.html').read()+open('pwa/splash-links.html').read()
srv='<script src="config.js"></script>\n<script src="supabase.js"></script>\n<script src="server.js"></script>\n<script src="cloud.js"></script>\n<script src="brain.js"></script>\n<script src="otp.js"></script>\n<script src="live.js"></script>\n'
for p in ('docs/index.html','docs/sim.html','docs/home.html','docs/buddy.html'):
    if p.endswith('buddy.html'):
        s=open(p,encoding='utf-8').read()
        for js in ('brain.js','otp.js','screen.js','cams.js','nightscreen.js','packs.js','voice.js','radio.js','news.js'):s=s.replace('src="'+js+'"','src="'+js+'?v='+sys.argv[1]+'"')
        open(p,'w',encoding='utf-8').write(s);continue
    s=open(p,encoding='utf-8').read()
    extra=head+(srv if not p.endswith('sim.html') else '')+('<script src="wide.js"></script>\n<script src="cams.js"></script>\n<script src="nightscreen.js"></script>\n<script src="packs.js"></script>\n<script src="qr.js"></script>\n<script src="screenlink.js"></script>\n<script src="watchlink.js"></script>\n<script src="einklink.js"></script>\n<script src="settings-layout.js"></script>\n' if p.endswith('index.html') else '')
    s=re.sub(r'(</title>)',lambda m:m.group(1)+'\n'+extra,s,count=1)
    s=s.replace('src="voice.js"','src="voice.js?v='+sys.argv[1]+'"').replace('src="radio.js"','src="radio.js?v='+sys.argv[1]+'"').replace('src="news.js"','src="news.js?v='+sys.argv[1]+'"').replace('src="side.js"','src="side.js?v='+sys.argv[1]+'"')  # bust HTTP/SW cache for the voice module
    for js in ('motion.js','look.js','figure.js','noodle.js','noodle-data.js','eyegames.js','games.js','scenes.js','jelly.js','anim.js','cloud.js','server.js','brain.js','otp.js','live.js','wide.js','cams.js','nightscreen.js','packs.js','screenlink.js','watchlink.js','einklink.js','settings-layout.js'):
        s=s.replace('src="'+js+'"','src="'+js+'?v='+sys.argv[1]+'"')
    s=s.replace('content="width=device-width, initial-scale=1"','content="width=device-width, initial-scale=1, viewport-fit=cover"',1)
    if 'theme-color' not in s: s=s.replace('</title>','</title>\n<meta name="theme-color" content="#0E0D12">',1)
    if p.endswith('sim.html'):
        # buddy screen (screen.js): ?ns=scr gives the embedded buddy its own storage, so an app on the same device is never touched
        s=s.replace('<head>','<head>\n<script>(function(){var m=/[?&]ns=(\\w+)/.exec(location.search);if(!m)return;var p=m[1]+":",S=Storage.prototype,g=S.getItem,t=S.setItem,r=S.removeItem;S.getItem=function(k){return g.call(this,p+k)};S.setItem=function(k,v){return t.call(this,p+k,v)};S.removeItem=function(k){return r.call(this,p+k)}})()</script>',1)
    open(p,'w',encoding='utf-8').write(s)
PY
touch docs/.nojekyll
echo "built docs/ version $VER"
