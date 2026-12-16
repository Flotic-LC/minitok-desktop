#!/bin/bash
# Extract the built AppImage and assert the linux node-pty native is inside.
# Run: wsl.exe -d Ubuntu -u root -- bash <this-file>
set -euo pipefail

PROJ="$(cd "$(dirname "$0")/.." && pwd)"
OUT_DIR="${OUT_DIR:-release-linux}"
IMG="$PROJ/$OUT_DIR/minitok-Setup-0.2.0.AppImage"

test -f "$IMG" || { echo "[appimage-check] missing $IMG"; exit 2; }
cd "$PROJ/release-linux"

rm -rf squashfs-root
"$IMG" --appimage-extract >/dev/null 2>&1 || { echo "[appimage-check] extract failed"; exit 3; }

PTY="squashfs-root/resources/app.asar.unpacked/node_modules/node-pty"
for loc in "build/Release/pty.node" "prebuilds/linux-x64/pty.node"; do
  test -f "$PTY/$loc" || { echo "[appimage-check] MISSING $PTY/$loc"; exit 4; }
  file "$PTY/$loc" | grep -q "ELF 64-bit" || { echo "[appimage-check] not ELF: $loc"; exit 5; }
  echo "[appimage-check] OK $loc ($(stat -c %s "$PTY/$loc") bytes)"
done

test -f squashfs-root/resources/app-icon.ico && echo "[appimage-check] OK app-icon.ico"
test -d squashfs-root/resources/application-icons && echo "[appimage-check] OK application-icons ($(ls squashfs-root/resources/application-icons | wc -l) files)"
echo "[appimage-check] PAYLOAD_OK"
