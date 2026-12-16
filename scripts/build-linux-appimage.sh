#!/bin/bash
# Build the Linux AppImage inside WSL (provides mksquashfs + linux electron sanity).
# Run: wsl.exe -d Ubuntu -u root -- bash <this-file>
set -euo pipefail

NODE_BIN="${NODE_BIN:-/usr/local/bin/node}"
PROJ="$(cd "$(dirname "$0")/.." && pwd)"
ELECTRON_DIST="${ELECTRON_DIST:-/mnt/c/Users/J1/AppData/Local/Temp/electron-dist-linux}"
OUT_DIR="${OUT_DIR:-release-linux}"
LOG="${LOG:-/mnt/c/Users/J1/AppData/Local/Temp/mtk-linux-appimage-build.log}"

echo "[wsl-build] node=$("$NODE_BIN" -v) ($("$NODE_BIN" -p 'process.platform'))"
echo "[wsl-build] proj=$PROJ"
test -x "$ELECTRON_DIST/electron" || { echo "[wsl-build] electronDist missing: $ELECTRON_DIST"; exit 2; }

echo "[wsl-build] building linux node-pty native"
WORK=/mnt/c/Users/J1/AppData/Local/Temp/pty-upstream bash "$PROJ/scripts/build-node-pty-linux.sh"
mkdir -p "$PROJ/scripts/native/linux-x64"
cp /mnt/c/Users/J1/AppData/Local/Temp/pty-upstream/pty.node "$PROJ/scripts/native/linux-x64/pty.node"

cd "$PROJ"
set +e
"$NODE_BIN" ../minitok-desktop/node_modules/electron-builder/cli.js \
  --linux AppImage --x64 \
  -c.electronDist="$ELECTRON_DIST" \
  -c.directories.output="$OUT_DIR" >"$LOG" 2>&1
rc=$?
set -e
echo "EXIT=$rc" >>"$LOG"
echo "[wsl-build] exit=$rc log=$LOG"
tail -n 25 "$LOG"
exit $rc
