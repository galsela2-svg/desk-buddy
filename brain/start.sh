#!/data/data/com.termux/files/usr/bin/bash
# Starts Pikoro's brain in the background (Termux). Log: data/brain.log
cd "$(dirname "$0")"
mkdir -p data
if [ -f data/brain.pid ] && kill -0 "$(cat data/brain.pid)" 2>/dev/null; then echo "Already running (pid $(cat data/brain.pid))"; exit 0; fi
command -v termux-wake-lock >/dev/null && termux-wake-lock
nohup python pikoro_brain.py >> data/brain.log 2>&1 &
echo $! > data/brain.pid
sleep 3
tail -3 data/brain.log
