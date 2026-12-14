# Pikoro's brain

One Pikoro, every screen a projection of it. This small program runs on Gal's server (the old Android, in Termux,
next to assistant-server) and decides what Pikoro does: habits and scenes (one random seed for all screens), the day
plan (30 built-in plans, Sunday-Thursday, arrival until 15:45; with `GEMINI_KEY=` in `.env`, Gemini writes the
greeting and thoughts once a day), sleep/awake/focus and touches from one screen reaching all the others.

It only talks outward, to the same Supabase the screens use, so it needs no open port and no Tailscale on the screens.
If it stops, the screens notice within 2 minutes and live on their own again.

Install (Termux), once:

    mkdir -p ~/pikoro-brain
    cd ~/pikoro-brain
    curl -L -o brain.zip https://galsela2-svg.github.io/desk-buddy/brain.zip
    unzip -o brain.zip
    python pikoro_brain.py pair ABC123-123456
    bash start.sh

The code comes from the app: Settings > מסכים > להפוך מסך לבאדי. Updates install themselves (checked every 3 hours).
`python pikoro_brain.py status` shows the buddy, mode and today's plan; the log is `data/brain.log`.

Protocol: see the top of `pikoro_brain.py` and `pwa/brain.js`. Python standard library only.
