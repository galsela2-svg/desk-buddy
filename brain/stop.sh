#!/data/data/com.termux/files/usr/bin/bash
cd "$(dirname "$0")"
if [ -f data/brain.pid ]; then kill "$(cat data/brain.pid)" 2>/dev/null && echo "Stopped"; rm -f data/brain.pid; else echo "Not running"; fi
