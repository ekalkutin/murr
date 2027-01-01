#!/usr/bin/env bash
# Copies the prototype to a machine with nvm and restarts signaling and daemon there.
set -euo pipefail

readonly host=${1:?Usage: deploy.sh user@host}
cd "$(dirname "$0")"

tar -czf - package.json src | ssh "$host" '
  set -e
  mkdir -p ~/murr-webrtc && cd ~/murr-webrtc
  tar -xzf -
  . ~/.nvm/nvm.sh
  npm install --omit=dev --no-audit --no-fund --no-package-lock

  for name in signaling daemon; do
    if [ -f $name.pid ]; then kill "$(cat $name.pid)" 2>/dev/null || true; fi
  done
  sleep 1
  DAEMON_ID=agents
  export DAEMON_ID
  for name in signaling daemon; do
    setsid nohup node src/$name.ts >$name.log 2>&1 </dev/null &
    echo $! >$name.pid
  done
  sleep 2
  cat signaling.log daemon.log
'
