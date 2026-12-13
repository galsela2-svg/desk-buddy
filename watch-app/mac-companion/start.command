#!/bin/zsh
# Pikoro on the watch through this Mac: the real Pikoro in a hidden Chrome, and the Bluetooth link to the watch.
# Double-click (or run in Terminal, which has the Bluetooth permission). Keep the window open.
cd ~/pikoro-mac-companion
WATCH=5FF8F191-5175-E530-986C-F9BDC0E679FB
if ! curl -s -o /dev/null http://127.0.0.1:9333/json/version; then
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --remote-debugging-port=9333 \
    --user-data-dir=$HOME/pikoro-mac-companion/chrome-profile --no-first-run --window-size=466,466 \
    --autoplay-policy=no-user-gesture-required "https://galsela2-svg.github.io/desk-buddy/buddy.html" > chrome.log 2>&1 &
  sleep 5
fi
if ! curl -s -o /dev/null http://127.0.0.1:9334/state; then
  node screen.mjs > screen.log 2>&1 &
  sleep 2
fi
~/.local/bin/uv run --project ~/cmf-watch-sdk python -u companion.py $WATCH 2>&1 | tee -a ~/pikoro-companion.log
