#!/bin/bash
# Keeps the bot running: after /restartbot (process exit) it starts again after 3 seconds.
# Stops (does not loop) when Node is too old or when the bot exits with code 78 (not configured / invalid token).
cd "$(dirname "$0")"

# Optional settings file (git-ignored): lines like RPP_STEAM_API_KEY=abc123
if [ -f .env ]; then
    set -a
    . ./.env
    set +a
fi

# Optional: SOCKS5 proxy for the Facepunch companion traffic (Cloudflare WARP through wireproxy, see COMPANION_PROXY).
# Starts wireproxy when it is installed in ~/warp and not running yet, e.g. after a reboot.
if [ -x "$HOME/warp/wireproxy" ] && ! pgrep -x wireproxy >/dev/null 2>&1; then
    (cd "$HOME/warp" && nohup ./wireproxy -c wireproxy.conf >>wireproxy.log 2>&1 &)
    sleep 2
fi

NODE_MIN_MAJOR=22
if ! command -v node >/dev/null 2>&1; then
    echo "Node.js is not installed. Install Node.js >= ${NODE_MIN_MAJOR}.12 (https://nodejs.org/en/download/)."
    exit 1
fi
NODE_MAJOR=$(node -p "process.versions.node.split('.')[0]")
if [ "$NODE_MAJOR" -lt "$NODE_MIN_MAJOR" ]; then
    echo "Node.js $(node -v) is too old, the bot needs >= ${NODE_MIN_MAJOR}.12 (discord.js v14)."
    echo "Install a newer version (https://nodejs.org/en/download/ or nvm) and run ./run.sh again."
    exit 1
fi

while true; do
    node .
    CODE=$?
    if [ "$CODE" -eq 78 ]; then
        echo "Bot not started: fix the configuration above, then run ./run.sh again."
        exit 78
    fi
    echo "Bot exited, restarting in 3s (Ctrl+C to stop)..."
    sleep 3
done
