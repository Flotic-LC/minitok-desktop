#!/bin/bash
# Boot the linux-unpacked build under WSLg with CDP enabled.
# Run: wsl.exe -d Ubuntu -u root -- bash <this-file>
set -euo pipefail

PROJ="$(cd "$(dirname "$0")/.." && pwd)"
BIN="$PROJ/${OUT_DIR:-release-linux}/linux-unpacked/minitok-desktop"
LOG="${LOG:-/mnt/c/Users/J1/AppData/Local/Temp/mtk-linux-boot.log}"
PORT="${PORT:-9562}"

test -x "$BIN" || { echo "[linux-boot] missing binary: $BIN"; exit 2; }

# fresh userData for a clean onboarding boot (root user)
rm -rf /root/.config/minitok
rm -f "$LOG"

export DISPLAY=:0

# root cannot use the setuid sandbox; --no-sandbox is required here.
nohup "$BIN" --remote-debugging-port="$PORT" --no-sandbox >"$LOG" 2>&1 &
echo "[linux-boot] pid=$!"

for i in $(seq 1 30); do
  sleep 1
  if curl -fsS "http://127.0.0.1:$PORT/json/list" >/dev/null 2>&1; then
    echo "[linux-boot] CDP ready after ${i}s"
    curl -fsS "http://127.0.0.1:$PORT/json/version"
    echo
    exit 0
  fi
done

echo "[linux-boot] CDP not ready after 30s; log tail:"
tail -40 "$LOG"
exit 4
