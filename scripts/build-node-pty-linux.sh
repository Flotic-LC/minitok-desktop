#!/bin/bash
# Build a linux-x64 pty.node for node-pty 1.1.0 (NAPI, ABI-safe for Electron).
# Run: wsl.exe -d Ubuntu -u root -- bash <this-file>
set -euo pipefail

# linux node first: node-gyp spawns `node -p ...` from PATH; the WSL default
# /usr/local/bin/node is a symlink to Windows node.exe and breaks gyp.
export PATH="/usr/bin:$PATH"

WORK="${WORK:-/tmp/pty-upstream}"
GYP="/mnt/c/Program Files/nodejs/node_modules/npm/node_modules/node-gyp/bin/node-gyp.js"
HOST_PTY="/mnt/c/Users/J1/Documents/Qoder/2026-12-14/807ff4e3/minitok-desktop-0.2.0/node_modules/node-pty"

rm -rf "$WORK"
mkdir -p "$WORK"
cd "$WORK"

echo "[pty-linux] fetching node-pty@1.1.0 tarball"
curl -fsSL https://registry.npmjs.org/node-pty/-/node-pty-1.1.0.tgz -o pty.tgz
tar xzf pty.tgz
cd package

# host node-addon-api copy is pruned (no package.json) — fetch from registry
curl -fsSL https://registry.npmjs.org/node-addon-api/-/node-addon-api-7.1.0.tgz -o naa.tgz
mkdir -p node_modules/node-addon-api
tar xzf naa.tgz -C node_modules/node-addon-api --strip-components=1
node -p "require('node-addon-api').targets || 'no-targets-field'"

test -f binding.gyp || { echo "[pty-linux] binding.gyp missing"; exit 2; }

echo "[pty-linux] node-gyp rebuild"
/usr/bin/node "$GYP" rebuild

BIN="$(find build -name '*.node' | head -1)"
test -n "$BIN" || { echo "[pty-linux] no .node produced"; exit 3; }
cp "$BIN" "$WORK/pty.node"
echo "[pty-linux] OK -> $WORK/pty.node"
/usr/bin/node -e "const p=require('path');console.log('size',require('fs').statSync(p.join(process.argv[1])).size)" "$WORK/pty.node"
