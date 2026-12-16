#!/bin/bash
# Inject linux-x64 native binaries into the packaged linux-unpacked output.
# Host node_modules stays win32; only the packaged copy is patched.
# Run: wsl.exe -d Ubuntu -u root -- bash <this-file>
set -euo pipefail

PROJ="$(cd "$(dirname "$0")/.." && pwd)"
UNPACKED="$PROJ/release-linux/linux-unpacked"
PTY_SRC="${PTY_SRC:-/tmp/pty-upstream/pty.node}"

test -d "$UNPACKED/resources" || { echo "[patch-linux] missing $UNPACKED"; exit 2; }
test -f "$PTY_SRC" || { echo "[patch-linux] missing pty binary $PTY_SRC"; exit 3; }

PTY_DIR="$UNPACKED/resources/app.asar.unpacked/node_modules/node-pty"
test -d "$PTY_DIR" || { echo "[patch-linux] node-pty not unpacked at $PTY_DIR"; ls "$UNPACKED/resources/app.asar.unpacked/node_modules" 2>/dev/null | head; exit 4; }

cp "$PTY_SRC" "$PTY_DIR/build/Release/pty.node"
mkdir -p "$PTY_DIR/prebuilds/linux-x64"
cp "$PTY_SRC" "$PTY_DIR/prebuilds/linux-x64/pty.node"

echo "[patch-linux] pty.node injected:"
ls -la "$PTY_DIR/build/Release/pty.node" "$PTY_DIR/prebuilds/linux-x64/pty.node"
file "$PTY_DIR/build/Release/pty.node" 2>/dev/null || true
